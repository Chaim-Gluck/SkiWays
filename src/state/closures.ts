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

export function resortMidnight(resortId: string, at = Date.now()): number {
  const day = resortDate(resortId, at);
  let low = at, high = at + 27 * 3600_000;
  while (high - low > 1) {
    const middle = Math.floor((low + high) / 2);
    if (resortDate(resortId, middle) === day) low = middle;
    else high = middle;
  }
  return high;
}

export function isTerrainKey(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 512 && /^(edge|lift|piste):.+$/.test(value);
}

export function readClosureRecord(value: unknown, legacyDay: string): { day: string; keys: string[] } {
  const record = Array.isArray(value) ? { day: legacyDay, keys: value } : value;
  if (!record || typeof record !== 'object' || !('day' in record) || typeof record.day !== 'string'
    || !/^\d{4}-\d{2}-\d{2}$/.test(record.day) || !('keys' in record) || !Array.isArray(record.keys)
    || record.keys.length > 10_000 || !record.keys.every(isTerrainKey)) {
    throw new Error('Invalid manual closure record');
  }
  return { day: record.day, keys: [...new Set(record.keys)] };
}

/** Stamp all pre-expiry marks at first launch, not later when each resort is visited. */
export function migrateDailyClosures(at = Date.now()) {
  try {
    for (const [key, raw] of Object.entries(savedSnapshot())) {
      if (!key.startsWith(PREFIX) || !raw.trimStart().startsWith('[')) continue;
      const resortId = key.slice(PREFIX.length);
      try {
        const record = readClosureRecord(JSON.parse(raw), resortDate(resortId, at));
        void writeSaved(key, JSON.stringify(record));
      } catch (error) {
        console.warn('Could not migrate manual closure record.', error);
      }
    }
  } catch (error) {
    console.warn('Could not read manual closures for migration.', error);
  }
}

export function loadClosures(resortId: string, at = Date.now()): string[] {
  try {
    const raw = readSaved(PREFIX + resortId);
    if (!raw) return [];
    const today = resortDate(resortId, at);
    const record = readClosureRecord(JSON.parse(raw), today);
    return record.day === today ? record.keys : [];
  } catch (error) {
    console.warn('Could not read manual closures.', error);
    return [];
  }
}

export function saveClosures(resortId: string, keys: string[], at = Date.now()) {
  return writeSaved(PREFIX + resortId, JSON.stringify({ day: resortDate(resortId, at), keys }));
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
