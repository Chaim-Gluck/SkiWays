export const ROME_TIME_ZONE = 'Europe/Rome';

export interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

// Keep Intl lazy so DEV-only consumers can disappear from production.
const clocks = new Map<string, Intl.DateTimeFormat>();

/** The clock on the wall at the resort. Rome's serves the whole Alps. */
export function wallAt(ms: number, timeZone = ROME_TIME_ZONE): WallTime {
  const clock = clocks.get(timeZone) ?? new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  clocks.set(timeZone, clock);
  const parts = Object.fromEntries(clock.formatToParts(ms).map(part => [part.type, part.value]));
  return {
    year: Number(parts.year), month: Number(parts.month), day: Number(parts.day),
    hour: Number(parts.hour), minute: Number(parts.minute), second: Number(parts.second),
  };
}

function wallAsUTC(time: WallTime): number {
  return Date.UTC(time.year, time.month - 1, time.day, time.hour, time.minute, time.second);
}

export function sameDay(a: WallTime, b: WallTime): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

export function resolveWallTime(time: WallTime, timeZone = ROME_TIME_ZONE): number | null {
  const naive = wallAsUTC(time);
  const date = new Date(naive);
  if (!Number.isFinite(naive) || date.getUTCFullYear() !== time.year
      || date.getUTCMonth() + 1 !== time.month || date.getUTCDate() !== time.day
      || date.getUTCHours() !== time.hour || date.getUTCMinutes() !== time.minute
      || date.getUTCSeconds() !== time.second) return null;

  // Round-trip both sides of DST: neither a spring gap nor an autumn fold is guessed.
  const offsets = new Set([-36, 0, 36].map(hours => {
    const sample = naive + hours * 3_600_000;
    return wallAsUTC(wallAt(sample, timeZone)) - sample;
  }));
  const candidates = [...offsets].map(offset => naive - offset)
    .filter(candidate => wallAsUTC(wallAt(candidate, timeZone)) === naive);
  return candidates.length === 1 ? candidates[0] : null;
}

export function romeDayEnd(day: WallTime): number | null {
  const next = new Date(Date.UTC(day.year, day.month - 1, day.day + 1));
  return resolveWallTime({
    year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate(),
    hour: 0, minute: 0, second: 0,
  });
}

export function fetchedTimestamp(raw: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(raw)) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) && new Date(ms).toISOString() === raw ? ms : null;
}
