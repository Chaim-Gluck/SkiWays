import { lockedEtaAtMs, lockedSpeechText, wristManeuver, type LockedReading, type LockedTrip } from './lockedNavigation';
import { nextStep, posAtS, remainingStats, stepTransitions } from './navigation';
import { voiceCueAt } from './navigationVoice';
import { nextPreviewSkip, previewPace, type PreviewLeg } from './previewPlayback';

export type PreviewCommand = 'play' | 'pause' | 'reset' | 'skip' | 'pace';
export interface PreviewProgress {
  s: number;
  playing: boolean;
  lastCue: number | null; // null means the arrival cue was already issued
  skipBoundary?: number;
}
export interface LockedPreviewOptions {
  legs: PreviewLeg[];
  trueMps: Parameters<typeof previewPace>[2];
  progress: PreviewProgress;
  action: 'play' | 'skip';
  factor: number;
}

export function createLockedPreview(trip: LockedTrip, options: LockedPreviewOptions) {
  const { path } = trip;
  const transitions = stepTransitions(trip, path);
  let { s, lastCue } = options.progress;
  let skipBoundary = options.progress.skipBoundary;
  let playing = false;
  let factor = options.factor;
  let initial: PreviewCommand | undefined = options.action;
  let passed = trip.stops.filter(stop => path.legEndS[stop.afterLeg] <= s).length;
  return (deltaMs: number, now: number, blocked: boolean, voice: boolean,
    command?: PreviewCommand, nextFactor?: number): LockedReading => {
    command ??= initial;
    initial = undefined;
    if (nextFactor === 0.6 || nextFactor === 1 || nextFactor === 1.8) factor = nextFactor;
    if (command === 'reset') {
      s = 0;
      passed = 0;
      lastCue = -1;
      skipBoundary = undefined;
    }
    if (blocked || command === 'pause' || command === 'reset') playing = false;
    else if (command === 'play') playing = s < path.totalM;

    const jump = !blocked && command === 'skip' ? nextPreviewSkip(transitions, s, true, skipBoundary) : null;
    const previous = posAtS(path, s);
    if (!previous) throw new Error('Preview has no route position');
    const pace = previewPace(options.legs[previous.leg], remainingStats(options, path, previous), options.trueMps);
    const advance = pace.advanceMps * factor;
    if (jump) {
      s = jump.target;
      skipBoundary = jump.boundary;
    }
    else if (playing && !command) s = Math.min(path.totalM, s + advance * Math.min(deltaMs, 1000) / 1000);
    if (s >= path.totalM) playing = false;

    const snap = posAtS(path, s)!;
    const position = {
      lon: snap.lon, lat: snap.lat, ts: now, accuracy: 5, heading: snap.bearing,
      speed: playing ? pace.displayMps * factor : 0,
    };
    const step = nextStep(trip, path, snap);
    let utterance: string | undefined;
    const nextStop = trip.stops[passed];
    while (passed < trip.stops.length && s >= path.legEndS[trip.stops[passed].afterLeg]) passed++;
    if (voice && !blocked && (playing || jump || (!command && s >= path.totalM))) {
      const sample = {
        position: { ...position, speed: command === 'play' && s === 0 ? 0 : advance }, snap, step,
        remainingM: path.totalM - s, uncertainApproach: !!trip.unclearLegs[snap.leg]
          || !!trip.unclearLegs[step.current?.toLeg ?? snap.leg], uncertainNext: !!trip.unclearLegs[step.next?.fromLeg ?? -1],
      };
      const cue = voiceCueAt(sample, lastCue ?? Infinity, jump ? 'preview-jump' : 'preview-progress');
      if (cue) {
        lastCue = Number.isFinite(cue.atLeg) ? cue.atLeg : null;
        utterance = lockedSpeechText(trip.text, cue.message);
      } else if (nextStop && trip.stops[passed] !== nextStop && !jump) {
        utterance = lockedSpeechText(trip.text, { key: 'nav.android.waypointReached', params: { name: nextStop.name } });
      }
    }
    return {
      reason: blocked ? 'needsReview' : s >= path.totalM ? 'arrived' : 'guiding', passed, position, snap, utterance,
      wrist: !blocked && s < path.totalM ? wristManeuver(trip, snap, advance, 3000, playing || !!jump) : undefined,
      etaAtMs: !blocked && s < path.totalM ? lockedEtaAtMs(path, snap, now, options.legs) : undefined,
      playback: { s, playing, lastCue, ...(skipBoundary !== undefined && { skipBoundary }) },
    };
  };
}
