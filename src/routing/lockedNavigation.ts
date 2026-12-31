import type { LivePosition } from '../hooks/useLiveLocation';
import type { PisteColor, Route, TextRef } from '../types/domain';
import { haversineM } from '../utils/geo';
import { nextStep, remainingStats, snapToRoute, type RoutePath, type Snap } from './navigation';
import { isUsableVoiceSample, maneuverLeadM, MAX_VOICE_FIX_AGE_MS, plainStepName, stepAction, voiceCueAt } from './navigationVoice';
import { closingCue, upcomingClosing, type ClosingStop } from './closingAhead';
import type { LockedPreviewOptions, PreviewProgress } from './lockedPreview';

export type LockedReason = 'waiting' | 'guiding' | 'offRoute' | 'needsReview' | 'arrived';

export interface LockedTrip {
  id: string;
  path: RoutePath;
  steps: Route['steps'];
  legKinds?: Route['legs'][number]['kind'][];
  legs?: readonly { durationS: number }[];
  unclearLegs: boolean[];
  stops: { afterLeg: number; lon: number; lat: number; name: string }[];
  language: string;
  voice: boolean;
  blocked: boolean;
  expiresAt: number | null;
  /** Lifts with known hours, so a tight one is also announced with the screen off. */
  closings?: readonly ClosingStop[];
  preview?: LockedPreviewOptions;
  text: Record<string, string>;
}

export interface LockedReading {
  reason: LockedReason;
  passed: number;
  snap: Snap | null;
  position: LivePosition | null;
  utterance?: string;
  playback?: PreviewProgress;
  wrist?: WristManeuver;
  etaAtMs?: number;
}

interface WristManeuver {
  atLeg: number;
  meters: number;
  icon: 'left' | 'right' | 'straight' | 'lift' | 'riding' | 'liftExit' | 'finish' | 'ahead' | 'check';
  pisteColor?: PisteColor;
  instruction: string;
  actionLabel?: string;
  terrainLabel?: string;
  alert: boolean;
  validForMs: number;
}

export function lockedSpeechText(text: Record<string, string>, ref: TextRef): string | undefined {
  return lockedText(text, ref, false);
}

function lockedText(text: Record<string, string>, ref: TextRef, asLabel: boolean): string | undefined {
  let template = text[ref.key];
  if (!template) return undefined;
  // Strip sentence punctuation before interpolation so mapped names stay intact.
  if (asLabel && template.endsWith('.') && !template.endsWith('..')) template = template.slice(0, -1);
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const value = ref.params?.[key];
    return typeof value === 'object' ? lockedText(text, value, asLabel) ?? '' : String(value ?? '');
  });
}

export function wristManeuver(trip: LockedTrip, snap: Snap, speed: number | null, validForMs: number,
  moving = true): WristManeuver | undefined {
  if (validForMs <= 0) return undefined;
  const { current, next, turn, distToNextM } = nextStep(trip, trip.path, snap);
  if (!current) return undefined;
  const onLift = current.kind === 'lift' && (!trip.legKinds || trip.legKinds[snap.leg] === 'lift');
  let liftEndLeg = current.toLeg;
  while (onLift && trip.legKinds && trip.legKinds[liftEndLeg] !== 'lift' && liftEndLeg > snap.leg) liftEndLeg--;
  const distanceToStation = Math.max(0, trip.path.legEndS[liftEndLeg] - snap.s);
  const leadM = maneuverLeadM(speed ?? (current.kind === 'piste' ? 10 : 4));
  // A grouped step can include a short inferred link far beyond the skier's current leg.
  const unclearLeg = trip.unclearLegs.findIndex((unclear, leg) =>
    unclear && leg >= snap.leg && leg <= (next?.fromLeg ?? current.toLeg));
  const distanceToUnclear = unclearLeg < 0 ? Infinity : Math.max(0, trip.path.legStartS[unclearLeg] - snap.s);
  const warn = distanceToUnclear <= leadM;
  const nextUnclear = !!next && !!trip.unclearLegs[next.fromLeg];
  const riding = onLift && distanceToStation > leadM;
  const meters = Math.ceil(warn ? distanceToUnclear : onLift ? distanceToStation : distToNextM);
  // The boarding reminder can buzz without endorsing the final connector. Keep showing its warning.
  const boardingAfterConnector = !onLift && next?.kind === 'lift' && !nextUnclear
    && unclearLeg >= snap.leg && unclearLeg === current.toLeg && trip.legKinds?.[unclearLeg] === 'connector';
  const alertMeters = boardingAfterConnector ? Math.ceil(distToNextM) : meters;
  const action = nextUnclear ? onLift ? { key: 'nav.watch.checkMap' } : stepAction(current)
    : next ? stepAction(next) : { key: 'nav.voice.destinationAhead' };
  const message: TextRef = warn ? { key: 'nav.watch.checkMap' }
    : riding ? { key: 'nav.voice.stayOnLift' }
      : onLift ? { key: 'nav.voice.afterLift', params: { action } } : action;
  const instruction = lockedText(trip.text, message, true);
  if (!instruction) return undefined;
  const target = warn || (onLift && !riding && nextUnclear) ? undefined
    : riding || nextUnclear ? current : next;
  const name = plainStepName(target?.name);
  const ref = target?.kind === 'piste' ? plainStepName(target.ref) : '';
  const terrainLabel = target?.kind === 'piste' && ref && name && ref.toLowerCase() !== name.toLowerCase()
    ? `${ref} \u00b7 ${name}` : target?.kind === 'piste' || target?.kind === 'lift' ? name || ref : '';
  const icon = warn ? 'check' : riding ? 'riding' : onLift ? 'liftExit' : nextUnclear ? 'ahead'
    : !next ? 'finish' : next.kind === 'lift' ? 'lift' : unclearLeg >= 0 ? 'ahead' : turn;
  const turnLabel = target?.kind === 'piste' && (icon === 'left' || icon === 'right') ? trip.text[`nav.watch.${icon}`] : undefined;
  const actionKey = riding ? 'stayOnLift' : onLift ? (target?.kind === 'lift' ? 'transferLift' : 'exitLift')
    : target?.kind === 'piste' ? 'followPiste' : target?.isDownload ? 'takeLiftDown' : 'takeLift';
  const actionLabel = terrainLabel ? turnLabel ?? trip.text[`nav.watch.${actionKey}`] : undefined;
  return {
    atLeg: next?.fromLeg ?? current.toLeg + 1,
    meters,
    icon,
    pisteColor: !warn && !riding && !nextUnclear && next?.kind === 'piste' ? next.color ?? 'unknown' : undefined,
    instruction,
    actionLabel,
    terrainLabel: actionLabel ? terrainLabel : undefined,
    alert: moving && !riding && !!next && (unclearLeg < 0 || boardingAfterConnector)
      && alertMeters > 12 && alertMeters <= leadM,
    validForMs,
  };
}

export function lockedEtaAtMs(path: RoutePath, snap: Snap, now: number, legs?: LockedTrip['legs']): number | undefined {
  if (!legs || legs.length !== path.legEndS.length) return undefined;
  const { timeS } = remainingStats({ legs }, path, snap);
  return Number.isFinite(timeS) && timeS >= 0 ? Math.round(now + timeS * 1000) : undefined;
}

/** Evaluated by Android independently of the WebView, with only the planned route and live fix. */
export function createLockedNavigator(trip: LockedTrip) {
  let passed = 0;
  let lastCue = -1;
  let lastReason: LockedReason = 'waiting';
  let lastFixTime = -1;
  let lastSnap: Snap | null = null;
  let lastSnapAt = 0;
  let arrived = false;
  const announced = new Set<number>();
  return (position: LivePosition | null, now: number, blocked: boolean, expiresAt: number | null): LockedReading => {
    const report = (reason: LockedReason, snap: Snap | null, message?: TextRef): LockedReading => {
      if (!message && reason !== lastReason && (reason === 'offRoute' || reason === 'needsReview' || reason === 'waiting')) {
        message = { key: `nav.android.${reason}` };
      }
      lastReason = reason;
      const wrist = reason === 'guiding' && snap && position
        ? wristManeuver(trip, snap, position.speed, Math.min(MAX_VOICE_FIX_AGE_MS - (now - position.ts),
          expiresAt === null ? Infinity : expiresAt - now)) : undefined;
      const etaAtMs = reason === 'guiding' && snap ? lockedEtaAtMs(trip.path, snap, now, trip.legs) : undefined;
      return { reason, passed, snap, position, wrist, etaAtMs, utterance: message && lockedSpeechText(trip.text, message) };
    };
    if (arrived) return report('arrived', lastSnap);
    if (blocked || (expiresAt !== null && now >= expiresAt)) return report('needsReview', null);
    if (!position || !(position.ts <= now && now - position.ts < MAX_VOICE_FIX_AGE_MS
      && position.accuracy > 0 && position.accuracy <= 25
      && Math.abs(position.lat) <= 90 && Math.abs(position.lon) <= 180)) return report('waiting', null);
    const firstLeg = passed ? trip.stops[passed - 1].afterLeg + 1 : 0;
    const stop = trip.stops[passed];
    const snap = snapToRoute(trip.path, position.lon, position.lat, firstLeg, stop?.afterLeg);
    if (!snap || snap.offM > Math.max(30, position.accuracy + 20)) return report('offRoute', null);
    const step = nextStep({ steps: trip.steps }, trip.path, snap);
    const sample = {
      position, snap, step, remainingM: Math.max(0, trip.path.totalM - snap.s),
      uncertainApproach: !!trip.unclearLegs[snap.leg] || !!trip.unclearLegs[step.current?.toLeg ?? snap.leg],
      uncertainNext: !!trip.unclearLegs[step.next?.fromLeg ?? -1],
    };
    if (!isUsableVoiceSample(sample, now, 0)) return report('waiting', null);
    if (lastSnap && Math.abs(snap.s - lastSnap.s) > 60 + 35 * Math.max(0, position.ts - lastSnapAt) / 1000) {
      return report('offRoute', null);
    }
    if (position.ts <= lastFixTime) return report('guiding', lastSnap);
    lastFixTime = position.ts;
    lastSnapAt = position.ts;
    lastSnap = snap;
    if (stop && snap.leg === stop.afterLeg && haversineM({ ...position, ele: null }, { ...stop, ele: null })
      <= Math.max(12, position.accuracy)) {
      passed++;
      return report('guiding', snap, { key: 'nav.android.waypointReached', params: { name: stop.name } });
    }
    const cue = voiceCueAt(sample, lastCue);
    if (!cue) {
      const ahead = trip.closings && trip.legs && upcomingClosing(trip.closings, trip.legs, snap.leg,
        remainingStats({ legs: trip.legs }, trip.path, snap).timeS, now);
      const message = ahead && !announced.has(ahead.stop.leg) ? closingCue(ahead) : null;
      if (!ahead || !message) return report('guiding', snap);
      announced.add(ahead.stop.leg);
      return report('guiding', snap, message);
    }
    if (cue.atLeg === Infinity && stop) return report('guiding', snap);
    lastCue = cue.atLeg;
    arrived = cue.atLeg === Infinity;
    return report(arrived ? 'arrived' : 'guiding', snap, cue.message);
  };
}
