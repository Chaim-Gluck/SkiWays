import type { TextRef } from '../types/domain';

// Also runs in Android's locked-screen engine, which has no Intl: keep time zones out of this file.

/** A lift the route boards, and the moment its base closes. */
export interface ClosingStop {
  leg: number;
  name: string;
  /** Usual queue. The skier should be through it by closing time. */
  waitS: number;
  closesAt: number;
  openMin: number;
}

export interface UpcomingClosing {
  stop: ClosingStop;
  /** Time until the lift closes; negative once it has. */
  leftMs: number;
  /** Time until the skier is likely to board. */
  needMs: number;
  missed: boolean;
  /** Further lifts that would be missed too. */
  more: number;
}

/** Speak up only when less than this is to spare. */
const TIGHT_MS = 10 * 60_000;

/** The first lift ahead that would be missed, or else the one with the least time to spare. `timeS` is what remains of the whole route. */
export function upcomingClosing(
  stops: readonly ClosingStop[], legs: readonly { durationS: number }[], currentLeg: number, timeS: number, now: number,
): UpcomingClosing | null {
  let worst: UpcomingClosing | null = null;
  let missed = 0;
  for (const stop of stops) {
    if (stop.leg <= currentLeg) continue;
    let secondsTo = timeS;
    for (let i = stop.leg; i < legs.length; i++) secondsTo -= legs[i].durationS;
    const leftMs = stop.closesAt - now;
    const needMs = (Math.max(0, secondsTo) + stop.waitS) * 1000;
    const spare = leftMs - needMs;
    if (spare < 0) missed++;
    if (spare < TIGHT_MS && !worst?.missed && (!worst || spare < worst.leftMs - worst.needMs)) {
      worst = { stop, leftMs, needMs, missed: spare < 0, more: 0 };
    }
  }
  return worst && { ...worst, more: Math.max(0, missed - 1) };
}

/** Spoken once per lift, and only while there is still something to hurry for. */
export function closingCue(closing: UpcomingClosing | null): TextRef | null {
  if (!closing?.stop.name || closing.leftMs <= 0) return null;
  const minutes = Math.floor(closing.leftMs / 60_000);
  return { key: minutes > 1 ? 'nav.voice.liftCloses' : 'nav.voice.liftClosesNow', params: { name: closing.stop.name, minutes } };
}
