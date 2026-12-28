import type { LivePosition } from '../hooks/useLiveLocation';
import type { DisplayStep, TextRef } from '../types/domain';
import type { nextStep, Snap } from './navigation';

export const MAX_VOICE_FIX_AGE_MS = 5_000;

export interface VoiceSample {
  position: LivePosition;
  snap: Snap;
  step: ReturnType<typeof nextStep>;
  remainingM: number;
  /** Provenance at the approach and at the actual step boundary, not the whole grouped step. */
  uncertainApproach: boolean;
  uncertainNext: boolean;
  previewJump?: boolean;
}

export interface VoiceCue {
  /** The leg at the transition, or Infinity for arrival. Never repeat an earlier cue. */
  atLeg: number;
  message: TextRef;
}

export function isUsableVoiceSample(sample: VoiceSample, now: number, visibleSince: number): boolean {
  const { position: { accuracy, ts, heading, speed }, snap } = sample;
  if (!(ts >= visibleSince && ts <= now && now - ts < MAX_VOICE_FIX_AGE_MS
    && accuracy > 0 && accuracy <= 25 && snap.offM <= Math.max(12, accuracy))) return false;
  if (heading != null && Number.isFinite(heading) && speed != null && speed >= 3) {
    const delta = Math.abs(((heading - snap.bearing + 540) % 360) - 180);
    if (delta > 75) return false;
  }
  return true;
}

export function plainStepName(value: string | undefined): string {
  // DisplayStep names may be wrapped in bidi isolates for on-screen Hebrew.
  return value?.replace(/[\u2066-\u2069]/g, '').trim() ?? '';
}

export function stepAction(step: DisplayStep): TextRef {
  const name = plainStepName(step.name);
  if (step.kind === 'lift') {
    if (step.alreadyOnLift) return { key: 'nav.voice.stayOnLift' };
    const lift = name ? 'lift' : 'unnamedLift';
    return { key: `nav.voice.${lift}${step.isDownload ? 'Down' : ''}`, params: { name } };
  }
  if (step.kind === 'piste') {
    const ref = plainStepName(step.ref);
    const piste = ref && name && ref.toLowerCase() !== name.toLowerCase() ? `${ref}, ${name}` : ref || name;
    return { key: piste ? 'nav.voice.piste' : 'nav.voice.unnamedPiste', params: { piste } };
  }
  return { key: 'nav.voice.connector' };
}

export function maneuverLeadM(speed: number): number {
  return Math.min(200, Math.max(45, speed * 9));
}

export function voiceCueAt(
  sample: VoiceSample, lastCue = -1, trigger: 'progress' | 'preview-progress' | 'preview-jump' = 'progress',
): VoiceCue | null {
  const { position, snap, step: { current, next, distToNextM, turn }, remainingM, uncertainApproach, uncertainNext } = sample;
  const jumped = trigger === 'preview-jump';
  const live = trigger === 'progress';
  if (!current || (!jumped && lastCue === Infinity)) return null;

  if (!next && position.accuracy <= 15 && remainingM + snap.offM <= 18) {
    if (!jumped || remainingM === 0) return { atLeg: Infinity, message: { key: 'nav.voice.arrived' } };
  }
  if (jumped && !next) {
    return { atLeg: current.toLeg, message: { key: 'nav.voice.destinationAhead' } };
  }
  const speed = position.speed != null && Number.isFinite(position.speed) && position.speed >= 0
    ? position.speed : current.kind === 'piste' ? 10 : 4;
  // Leave time to hear the cue before the junction. Don't guess a direction inside GPS noise
  // or ask for a last-second turn after a missed update.
  const leadM = maneuverLeadM(speed);
  const tooLateM = Math.max(12, position.accuracy, speed * 3);
  if (next && (jumped || distToNextM <= leadM)) {
    if (!jumped && (next.fromLeg <= lastCue || distToNextM <= tooLateM)) return null;
    if (live && uncertainNext) {
      return { atLeg: next.fromLeg, message: { key: 'nav.voice.unverifiedAhead' } };
    }
    const action = stepAction(next);
    const meters = jumped && distToNextM < 10
      ? Math.max(1, Math.round(distToNextM)) : Math.round(distToNextM / 10) * 10;
    if (current.kind === 'lift' && next.kind !== 'lift') {
      return { atLeg: next.fromLeg, message: { key: 'nav.voice.afterLift', params: { action } } };
    }
    const direction = current.kind !== 'lift' && next.kind !== 'lift'
      && (!live || !uncertainApproach)
      && (turn === 'left' || turn === 'right') ? turn : 'ahead';
    return { atLeg: next.fromLeg, message: { key: `nav.voice.${direction}`, params: { meters, action } } };
  }
  if ((!live || !uncertainApproach) && lastCue < 0 && current.fromLeg === 0 && snap.s <= 20 && (position.speed == null || speed <= 4)) {
    return { atLeg: 0, message: stepAction(current) };
  }
  return null;
}

export function chooseLocalVoice(voices: SpeechSynthesisVoice[], language: string): SpeechSynthesisVoice | undefined {
  const candidates = voices.filter((voice) => {
    const base = voice.lang.toLowerCase().split(/[-_]/)[0];
    return voice.localService && (base === language || (language === 'he' && base === 'iw'));
  });
  return candidates.find((voice) => voice.default) ?? candidates[0];
}
