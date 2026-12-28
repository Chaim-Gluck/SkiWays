import { ALL_LIFT_TYPES, DEFAULT_PREFERENCES } from '../config/defaults';
import { RESORTS } from '../config/resorts';
import { PISTE_COLOR_ORDER } from '../types/domain';
import { polylineLength3dM } from '../utils/geo';
import { MAX_BACKUP_BYTES, savedGroup, SAVED_GROUPS, SAVED_KEYS, type SavedGroup, type SavedRecords } from './savedStorage';
import { validateSavedPlaces } from './savedPlaces';
import { isTerrainKey, readClosureRecord, resortDate } from './closures';

const format = 'skiways-saved-data';
const colors = new Set<string>(PISTE_COLOR_ORDER);
const lifts = new Set<string>([...ALL_LIFT_TYPES, 'people_mover']);
const resortIds = new Set(RESORTS.map(resort => resort.id));
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const numberIn = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
const reference = (id: unknown): id is string => typeof id === 'string' && /^[\w.:-]{1,160}$/.test(id);

function invalid(): never {
  throw new Error('Invalid SkiWays backup data');
}

function preferences(value: unknown) {
  if (!isRecord(value)) invalid();
  const result: Record<string, unknown> = {};
  for (const [key, defaultValue] of Object.entries(DEFAULT_PREFERENCES)) {
    const next = value[key];
    if (next === undefined || key === 'speeds') continue;
    if (typeof defaultValue === 'boolean' && typeof next === 'boolean'
        || key === 'maxDifficulty' && typeof next === 'string' && (colors.has(next) || next === 'unknown')
        || key === 'preferredColors' && Array.isArray(next) && next.length <= 4 && next.every(c => colors.has(c))
        || key === 'allowedLiftTypes' && Array.isArray(next) && next.length <= lifts.size && next.every(type => lifts.has(type))
        || key === 'skillLevel' && ['cautious', 'average', 'advanced', 'expert'].includes(String(next)) && typeof next === 'string'
        || key === 'routeType' && ['balanced', 'fastest', 'fewest_lifts', 'preferred', 'longest'].includes(String(next)) && typeof next === 'string') {
      result[key] = next;
    } else invalid();
  }
  const speeds = value.speeds;
  if (speeds !== undefined) {
    if (!isRecord(speeds)) invalid();
    const byColor = speeds.skiSpeedByColor;
    if (byColor !== undefined && (!isRecord(byColor)
        || Object.entries(byColor).some(([key, n]) => !colors.has(key) || !numberIn(n, 0.1, 100)))) invalid();
    result.speeds = { ...DEFAULT_PREFERENCES.speeds, skiSpeedByColor: byColor ?? {} };
  }
  return result;
}

function coordinate(value: unknown) {
  if (!isRecord(value) || !numberIn(value.lon, -180, 180) || !numberIn(value.lat, -90, 90)
      || (value.ele !== null && !numberIn(value.ele, -500, 9000))) invalid();
  return { lon: value.lon, lat: value.lat, ele: value.ele };
}

function cleanValue(key: string, value: unknown, legacyTimestamp: number): unknown {
  switch (key) {
    case SAVED_KEYS.places: return validateSavedPlaces(value);
    case SAVED_KEYS.language: return value === 'en' || value === 'he' ? value : invalid();
    case SAVED_KEYS.theme: return value === 'dark' || value === 'light' ? value : invalid();
    case SAVED_KEYS.voice: return value === 'on' || value === 'off' ? value : invalid();
    case SAVED_KEYS.preferences: return preferences(value);
    case SAVED_KEYS.speeds: {
      if (!isRecord(value) || !isRecord(value.byColor)) invalid();
      const byColor = value.byColor;
      return { byColor: Object.fromEntries([...colors].map(color => {
        const entry = byColor[color];
        if (!isRecord(entry) || !numberIn(entry.count, 0, Number.MAX_SAFE_INTEGER) || !Number.isSafeInteger(entry.count)
            || !numberIn(entry.sum, 0, entry.count * 100)) invalid();
        return [color, { count: entry.count, sum: entry.sum }];
      })) };
    }
  }
  const match = /^skiwaze\.(closures|avoided|customNodes|customEdges)\.(.+)$/.exec(key);
  if (!match || !resortIds.has(match[2])) invalid();
  if (match[1] === 'closures') {
    const today = resortDate(match[2]);
    const legacyDay = Number.isFinite(legacyTimestamp) ? resortDate(match[2], legacyTimestamp) : '0000-00-00';
    const record = readClosureRecord(value, legacyDay);
    return record.day === today ? record : { day: today, keys: [] };
  }
  if (!Array.isArray(value) || value.length > 10_000) invalid();
  if (match[1] === 'avoided') {
    if (!value.every(isTerrainKey)) invalid();
    return [...new Set(value)];
  }
  const ids = new Set<string>();
  return value.map(item => {
    if (!isRecord(item) || !reference(item.id) || ids.has(item.id)) invalid();
    ids.add(item.id);
    if (match[1] === 'customNodes') {
      if (!/^cn-\d+-\d+$/.test(item.id) || (item.attachEdgeId !== undefined && !reference(item.attachEdgeId))) invalid();
      return { id: item.id, point: coordinate(item.point), attachEdgeId: item.attachEdgeId };
    }
    if (!/^cust-\d+-(ab|ba)$/.test(item.id) || !reference(item.from) || !reference(item.to) || item.from === item.to
        || item.custom !== true || item.synthetic !== true || !Array.isArray(item.geometry) || item.geometry.length !== 2
        || (item.kind !== 'piste' && item.kind !== 'connector')
        || (item.kind === 'piste' && (typeof item.color !== 'string' || !colors.has(item.color)))) invalid();
    const geometry = item.geometry.map(coordinate);
    const lengthM = polylineLength3dM(geometry);
    return {
      id: item.id, from: item.from, to: item.to, kind: item.kind, geometry, lengthM,
      dropM: (geometry[1].ele ?? 0) - (geometry[0].ele ?? 0),
      color: item.kind === 'piste' ? item.color : undefined,
      pisteName: item.kind === 'piste' ? 'Custom link' : undefined,
      connectorKind: item.kind === 'connector' ? 'flat_traverse' : undefined,
      synthetic: true, custom: true,
    };
  });
}

function plainPreference(key: string) {
  return key === SAVED_KEYS.theme || key === SAVED_KEYS.language || key === SAVED_KEYS.voice;
}

export interface SavedBackup {
  records: SavedRecords;
  groups: SavedGroup[];
}

export function encodeSavedBackup(records: SavedRecords): string {
  const now = Date.now();
  const data = Object.fromEntries(Object.entries(records).map(([key, raw]) => [
    key, cleanValue(key, plainPreference(key) ? raw : JSON.parse(raw), now),
  ]));
  return JSON.stringify({ format, version: 1, createdAt: new Date(now).toISOString(), data }, null, 2);
}

export function decodeSavedBackup(json: string): SavedBackup {
  if (new TextEncoder().encode(json).length > MAX_BACKUP_BYTES) invalid();
  const parsed: unknown = JSON.parse(json);
  if (!isRecord(parsed) || parsed.format !== format || parsed.version !== 1 || !isRecord(parsed.data)) invalid();
  const records: SavedRecords = {};
  const found = new Set<SavedGroup>();
  for (const [key, payload] of Object.entries(parsed.data)) {
    const group = savedGroup(key);
    if (!group) invalid();
    const value = cleanValue(key, payload, typeof parsed.createdAt === 'string' ? Date.parse(parsed.createdAt) : NaN);
    records[key] = typeof value === 'string' ? value : JSON.stringify(value);
    found.add(group);
  }
  return { records, groups: SAVED_GROUPS.filter(g => found.has(g)) };
}

function storedPrefs(raw: string | undefined): Record<string, unknown> {
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  if (!isRecord(parsed)) invalid();
  return parsed;
}

export function backupAllowsOffPiste(backup: SavedBackup) {
  return storedPrefs(backup.records[SAVED_KEYS.preferences]).allowOffPiste === true;
}

/** Apply a category at a time and keep the measured-speed opt-in with the speed samples. */
export function savedChanges(current: SavedRecords, groups: readonly SavedGroup[], backup?: SavedBackup) {
  const selected = new Set(groups);
  if (backup && groups.some(g => !backup.groups.includes(g))) invalid();
  const changes: Record<string, string | null> = {};
  for (const key of new Set([...Object.keys(current), ...Object.keys(backup?.records ?? {})])) {
    const group = savedGroup(key);
    if (group && selected.has(group)) changes[key] = backup?.records[key] ?? null;
  }
  if (selected.has('speeds') || selected.has('preferences')) {
    const own = storedPrefs(current[SAVED_KEYS.preferences]);
    const incoming = storedPrefs(backup?.records[SAVED_KEYS.preferences]);
    const settings = selected.has('preferences') ? incoming : own;
    const calibration = selected.has('speeds') ? incoming : own;
    const speedRecord = selected.has('speeds') ? backup?.records[SAVED_KEYS.speeds] : current[SAVED_KEYS.speeds];
    const measured = !!speedRecord && calibration.useMeasuredSpeeds === true;
    if (Object.keys(settings).length || measured) {
      const model = isRecord(settings.speeds) ? settings.speeds : {};
      const calibrated = isRecord(calibration.speeds) ? calibration.speeds.skiSpeedByColor : undefined;
      changes[SAVED_KEYS.preferences] = JSON.stringify({
        ...settings, useMeasuredSpeeds: measured, speeds: { ...model, skiSpeedByColor: measured ? calibrated ?? {} : {} },
      });
    } else {
      changes[SAVED_KEYS.preferences] = null;
    }
  }
  return changes;
}
