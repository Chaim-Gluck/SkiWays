import type { LivePosition } from '../hooks/useLiveLocation';
import type { Route, TextRef } from '../types/domain';
import { haversineM } from '../utils/geo';
import { nextStep, snapToRoute, type RoutePath, type Snap } from './navigation';
import { isUsableVoiceSample, MAX_VOICE_FIX_AGE_MS, voiceCueAt } from './navigationVoice';
import type { LockedPreviewOptions, PreviewProgress } from './lockedPreview';

export type LockedReason = 'waiting' | 'guiding' | 'offRoute' | 'needsReview' | 'arrived';

export interface LockedTrip {
  id: string;
  path: RoutePath;
  steps: Route['steps'];
  unclearLegs: boolean[];
  stops: { afterLeg: number; lon: number; lat: number; name: string }[];
  language: string;
  voice: boolean;
  blocked: boolean;
  expiresAt: number | null;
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
}

export function lockedSpeechText(text: Record<string, string>, ref: TextRef): string | undefined {
  const template = text[ref.key];
  if (!template) return undefined;
  return template.replace(/\{\{(\w+)\}\}/g, (_match, key: string) => {
    const value = ref.params?.[key];
    return typeof value === 'object' ? lockedSpeechText(text, value) ?? '' : String(value ?? '');
  });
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
  return (position: LivePosition | null, now: number, blocked: boolean, expiresAt: number | null): LockedReading => {
    const report = (reason: LockedReason, snap: Snap | null, message?: TextRef): LockedReading => {
      if (!message && reason !== lastReason && (reason === 'offRoute' || reason === 'needsReview' || reason === 'waiting')) {
        message = { key: `nav.android.${reason}` };
      }
      lastReason = reason;
      return { reason, passed, snap, position, utterance: message && lockedSpeechText(trip.text, message) };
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
    if (!cue) return report('guiding', snap);
    if (cue.atLeg === Infinity && stop) return report('guiding', snap);
    lastCue = cue.atLeg;
    arrived = cue.atLeg === Infinity;
    return report(arrived ? 'arrived' : 'guiding', snap, cue.message);
  };
}
