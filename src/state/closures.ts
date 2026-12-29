import { getResort } from '../config/resorts';
import { readSaved, savedSnapshot, writeSaved } from './savedStorage';

const PREFIX = 'skiwaze.closures.';
const formatters = new Map<string, Intl.DateTimeFormat>();

export function resortDate(resortId: string, at = Date.now()): string {
  const zone = getResort(resortId)?.timezone ?? 'UTC';
  let formatter = formatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
    formatters.set(zone, formatter);
  }
  return formatter.format(at);
}

export interface OpeningClock { hour: number; minute: number }

/** That clock time at the resort on the day after `day` (YYYY-MM-DD). */
function openingAfter(resortId: string, day: string, { hour, minute }: OpeningClock): number {
  const [year, month, date] = day.split('-').map(Number);
  const wall = Date.UTC(year, month - 1, date + 1, hour, minute);
  const zone = getResort(resortId)?.timezone ?? 'UTC';
  const offset = (at: number) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(at).map(part => [part.type, Number(part.value)]));
    return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute) - at;
  };
  return wall - offset(wall - offset(wall));
}

const DEFAULT_CLOCK: OpeningClock = { hour: 8, minute: 30 };

/** The resort's opening time of day, taken from the next opening its report gives. */
export function openingClock(resortId: string, nextOpening: number | null | undefined): OpeningClock {
  if (nextOpening == null || !Number.isFinite(nextOpening)) return DEFAULT_CLOCK;
  const [hour, minute] = new Intl.DateTimeFormat('en-GB', {
    timeZone: getResort(resortId)?.timezone ?? 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(nextOpening).split(':').map(Number);
  return { hour, minute };
}

/** A mark lasts until the resort opens the next day, like the operator's own report. */
export const nextDayOpening = (resortId: string, at = Date.now(), opening = DEFAULT_CLOCK) =>
  openingAfter(resortId, resortDate(resortId, at), opening);

export function isTerrainKey(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 512 && /^(edge|lift|piste):.+$/.test(value);
}

/** The skier's own marks, each with the moment it ends. `opened` holds only pieces the resort reports closed. */
export interface ManualMarks { closed: Readonly<Record<string, number>>; opened: Readonly<Record<string, number>> }
export const NO_MARKS: ManualMarks = { closed: {}, opened: {} };

const MAX_MARKS = 10_000;

export function activeMarks(marks: ManualMarks, at: number): ManualMarks {
  const active = (record: Readonly<Record<string, number>>) => Object.fromEntries(Object.entries(record).filter(([, until]) => at < until));
  return { closed: active(marks.closed), opened: active(marks.opened) };
}

export const nextMarkExpiry = ({ closed, opened }: ManualMarks): number | null => {
  const ends = [...Object.values(closed), ...Object.values(opened)];
  return ends.length ? Math.min(...ends) : null;
};

/** Only what still counts at `at`. Older versions saved one day for all closures, or no day at all. */
export function readMarks(value: unknown, resortId: string, at: number, undatedDay = resortDate(resortId, at)): ManualMarks {
  const isRecord = (item: unknown): item is Record<string, unknown> => !!item && typeof item === 'object' && !Array.isArray(item);
  const invalid = (): never => { throw new Error('Invalid manual closure record'); };
  // Nothing lasts longer than a mark made now could.
  const latest = openingAfter(resortId, resortDate(resortId, at), { hour: 12, minute: 0 });
  if (isRecord(value) && value.version === 2) {
    const read = (record: unknown, allowed: (key: string) => boolean) => {
      if (!isRecord(record)) return invalid();
      const entries = Object.entries(record);
      if (entries.length > MAX_MARKS || !entries.every(([key, until]) => isTerrainKey(key) && allowed(key)
        && typeof until === 'number' && Number.isFinite(until))) return invalid();
      return Object.fromEntries(entries.map(([key, until]) => [key, Math.min(until as number, latest)]));
    };
    return activeMarks({ closed: read(value.closed, () => true), opened: read(value.opened, key => key.startsWith('edge:')) }, at);
  }
  const old = Array.isArray(value) ? { day: undatedDay, keys: value as unknown[] } : value;
  if (!isRecord(old) || typeof old.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(old.day)
    || !Array.isArray(old.keys) || old.keys.length > MAX_MARKS || !old.keys.every(isTerrainKey)) return invalid();
  const until = Math.min(openingAfter(resortId, old.day, DEFAULT_CLOCK), latest);
  return activeMarks({ closed: Object.fromEntries((old.keys as string[]).map(key => [key, until])), opened: {} }, at);
}

export const markRecord = (marks: ManualMarks) => ({ version: 2, closed: marks.closed, opened: marks.opened });

/** Stamp all pre-expiry marks at first launch, not later when each resort is visited. */
export function migrateDailyClosures(at = Date.now()) {
  try {
    for (const [key, raw] of Object.entries(savedSnapshot())) {
      if (!key.startsWith(PREFIX) || !raw.trimStart().startsWith('[')) continue;
      try {
        void writeSaved(key, JSON.stringify(markRecord(readMarks(JSON.parse(raw), key.slice(PREFIX.length), at))));
      } catch (error) {
        console.warn('Could not migrate manual closure record.', error);
      }
    }
  } catch (error) {
    console.warn('Could not read manual closures for migration.', error);
  }
}

export function loadMarks(resortId: string, at = Date.now()): ManualMarks {
  try {
    const raw = readSaved(PREFIX + resortId);
    return raw ? readMarks(JSON.parse(raw), resortId, at) : NO_MARKS;
  } catch (error) {
    console.warn('Could not read manual closures.', error);
    return NO_MARKS;
  }
}

export function saveMarks(resortId: string, marks: ManualMarks) {
  return writeSaved(PREFIX + resortId, JSON.stringify(markRecord(marks)));
}

const avoidedKey = (resortId: string) => `skiwaze.avoided.${resortId}`;

export function loadAvoidedTerrain(resortId: string): string[] {
  try {
    const raw = readSaved(avoidedKey(resortId));
    const keys: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(keys) || !keys.every(isTerrainKey)) throw new Error('Invalid avoided terrain record');
    return [...new Set(keys)];
  } catch (error) {
    console.warn('Could not read avoided terrain.', error);
    return [];
  }
}

export function saveAvoidedTerrain(resortId: string, keys: string[]) {
  return writeSaved(avoidedKey(resortId), JSON.stringify(keys));
}
