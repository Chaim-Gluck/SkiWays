import { resolveWallTime, ROME_TIME_ZONE, sameDay, wallAt, type WallTime } from './statusClock.ts';

/**
 * How long an operator report counts. A ski day runs from one opening to the next, not midnight to
 * midnight: a piste closed at 23:59 is still closed at 00:01. Every resort with live status uses this.
 */
export interface ReportLife {
  /** The next opening. The report is current until then, and a new one is due from then on. */
  freshUntil: number;
  /** One opening later. Until then an overdue report stands in, if no newer one could be fetched. */
  validUntil: number;
}

export interface OpeningTime { hour: number; minute: number }
export const DEFAULT_OPENING: OpeningTime = { hour: 8, minute: 30 };

const openingOn = (day: WallTime, offset: number, { hour, minute }: OpeningTime, timeZone: string) => {
  const date = new Date(Date.UTC(day.year, day.month - 1, day.day + offset));
  return resolveWallTime({
    year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate(), hour, minute, second: 0,
  }, timeZone);
};

export function reportLife(observedAt: number, opening: OpeningTime = DEFAULT_OPENING, timeZone = ROME_TIME_ZONE): ReportLife | null {
  if (!Number.isFinite(observedAt)) return null;
  const day = wallAt(observedAt, timeZone);
  const today = openingOn(day, 0, opening, timeZone);
  if (today === null) return null;
  const first = observedAt < today ? 0 : 1;
  const freshUntil = openingOn(day, first, opening, timeZone);
  const validUntil = openingOn(day, first + 1, opening, timeZone);
  return freshUntil === null || validUntil === null ? null : { freshUntil, validUntil };
}

const SETTLED_HOUR = 10;
const SETTLED_FOR_MS = 3 * 60 * 60_000;

/**
 * May a route search use this report without asking for a newer one? By 10:00 the morning's openings
 * are settled, so a later report from today serves for hours. Starting navigation checks again anyway.
 */
export function settledReport(fetchedAt: number | null, now: number, timeZone = ROME_TIME_ZONE): boolean {
  if (fetchedAt === null || !Number.isFinite(fetchedAt) || fetchedAt > now || now - fetchedAt >= SETTLED_FOR_MS) return false;
  const fetched = wallAt(fetchedAt, timeZone);
  return fetched.hour >= SETTLED_HOUR && sameDay(fetched, wallAt(now, timeZone));
}

/** The first opening after now. Until then today's closures hold; what opens after it isn't known yet. */
export const nextOpening = (life: ReportLife, now: number) => now < life.freshUntil ? life.freshUntil : life.validUntil;

/**
 * The resort's usual lift opening, from its published hours. The middle value, because one early
 * village gondola doesn't open the mountain. Too few or implausible hours fall back to 08:30.
 */
export function openingTime(hours: readonly (string | null)[]): OpeningTime {
  const starts = hours.flatMap(value => {
    const match = /^(\d{1,2})[:.](\d{2})/.exec(value ?? '');
    return match ? [Number(match[1]) * 60 + Number(match[2])] : [];
  }).sort((a, b) => a - b);
  const middle = starts[Math.floor(starts.length / 2)];
  return starts.length < 5 || middle < 7 * 60 || middle > 10 * 60 + 30
    ? DEFAULT_OPENING : { hour: Math.floor(middle / 60), minute: middle % 60 };
}
