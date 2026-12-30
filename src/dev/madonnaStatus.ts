import { openingTime, reportLife } from './reportLife.ts';
import { fetchedTimestamp, resolveRomeTime, wallAt } from './statusClock.ts';
import { requestStatusPreview } from './statusRequest.ts';

export const MADONNA_PILOT_PATH = '/__dev/madonna-status';
export const MADONNA_STATUS_PATH = '/api/madonna-status';
export const MADONNA_STATUS_RESORT = 'madonna-di-campiglio';
export const MADONNA_LIFTS_URL = 'https://www.ski.it/it/live/impianti-aperti';
export const MADONNA_PISTES_URL = 'https://www.ski.it/it/live/piste';
export const MADONNA_MAX_RECORDS = 2_000;
const REFRESH_ADVICE_MS = 20 * 60_000;

export type MadonnaArea = 'madonna' | 'pinzolo' | 'folgarida-marilleva';

export interface MadonnaRow {
  id: string;
  sourceId: string;
  kind: 'lift' | 'piste';
  area: MadonnaArea;
  ref: string;
  name: string;
  sourceType: string;
  rawStatus: string;
  rawCode: string | null;
  hours: string | null;
  period: string | null;
  lengthM: number | null;
  dropM: number | null;
  note?: string;
  missing?: boolean;
}

export interface MadonnaPreview {
  version: 1;
  sourceUpdatedAt: null;
  fetchedAt: string;
  pageFetchedAt: { lifts: string; pistes: string };
  items: MadonnaRow[];
}

export class MadonnaDataError extends Error {
  constructor(field: string) {
    super(`Invalid Madonna status data: ${field}`);
    this.name = 'MadonnaDataError';
  }
}

function record(value: unknown, keys: readonly string[], field: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !keys.includes(key))) throw new MadonnaDataError(field);
  return value as Record<string, unknown>;
}

function text(value: unknown, field: string, limit: number, empty = false): string {
  if (typeof value !== 'string' || value.length > limit || value !== value.trim()
      || (!empty && !value) || [...value].some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) {
    throw new MadonnaDataError(field);
  }
  return value;
}

function nullableText(value: unknown, field: string, limit: number): string | null {
  return value === null ? null : text(value, field, limit);
}

function metric(value: unknown, field: string, max: number): number | null {
  if (value === null) return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > max) {
    throw new MadonnaDataError(field);
  }
  return value;
}

function time(value: unknown, field: string): string {
  if (typeof value !== 'string' || fetchedTimestamp(value) === null) throw new MadonnaDataError(field);
  return value;
}

/** Transport validation is independent of the current clock; assessment qualifies the observation. */
export function readMadonnaPreview(value: unknown): MadonnaPreview {
  const data = record(value, ['version', 'sourceUpdatedAt', 'fetchedAt', 'pageFetchedAt', 'items'], 'preview');
  if (data.version !== 1 || data.sourceUpdatedAt !== null || !Array.isArray(data.items)
      || !data.items.length || data.items.length > MADONNA_MAX_RECORDS) throw new MadonnaDataError('version/items/source clock');
  const pages = record(data.pageFetchedAt, ['lifts', 'pistes'], 'page clocks');
  const pageFetchedAt = { lifts: time(pages.lifts, 'lifts clock'), pistes: time(pages.pistes, 'pistes clock') };
  const fetchedAt = time(data.fetchedAt, 'fetchedAt');
  if (fetchedAt !== [pageFetchedAt.lifts, pageFetchedAt.pistes].sort()[1]) {
    throw new MadonnaDataError('snapshot clock must be the last page retrieval');
  }
  const ids = new Set<string>();
  const items = data.items.map(value => {
    const row = record(value, [
      'id', 'sourceId', 'kind', 'area', 'ref', 'name', 'sourceType', 'rawStatus', 'rawCode',
      'hours', 'period', 'lengthM', 'dropM', 'note', 'missing',
    ], 'row');
    const { kind, area } = row;
    if ((kind !== 'lift' && kind !== 'piste')
        || (area !== 'madonna' && area !== 'pinzolo' && area !== 'folgarida-marilleva')
        || (row.missing !== undefined && typeof row.missing !== 'boolean')) throw new MadonnaDataError('row kind/area/missing');
    const item: MadonnaRow = {
      id: text(row.id, 'id', 512), sourceId: text(row.sourceId, 'sourceId', 160), kind, area,
      ref: text(row.ref, 'ref', 160, true), name: text(row.name, 'name', 300),
      sourceType: text(row.sourceType, 'sourceType', 160),
      rawStatus: text(row.rawStatus, 'rawStatus', 300, true),
      rawCode: nullableText(row.rawCode, 'rawCode', 64),
      hours: nullableText(row.hours, 'hours', 1_000), period: nullableText(row.period, 'period', 1_000),
      lengthM: metric(row.lengthM, 'lengthM', 1_000_000), dropM: metric(row.dropM, 'dropM', 50_000),
      ...(row.note === undefined ? {} : { note: text(row.note, 'operator note', 1_000) }),
      ...(row.missing === undefined ? {} : { missing: row.missing }),
    };
    if (item.id !== JSON.stringify([kind, item.sourceId]) || ids.has(item.id)) throw new MadonnaDataError('row identity');
    if ((kind === 'piste' && item.hours !== null)
        || (kind === 'lift' && (item.lengthM !== null || item.dropM !== null))) throw new MadonnaDataError('row kind fields');
    if (item.missing && (item.rawStatus !== '' || item.rawCode !== null || item.hours !== null || item.period !== null
        || item.note !== undefined)) {
      throw new MadonnaDataError('missing row retained a previous observation');
    }
    if (item.hours && /^00:00(?::00)?\s*[-\u2013\u2014]\s*00:00(?::00)?$/.test(item.hours)) {
      throw new MadonnaDataError('zero hours must be unknown');
    }
    ids.add(item.id);
    return item;
  });
  return { version: 1, sourceUpdatedAt: null, fetchedAt, pageFetchedAt, items };
}

export function requestMadonnaPreview(signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<MadonnaPreview> {
  return requestStatusPreview(
    MADONNA_PILOT_PATH, signal, readMadonnaPreview, error => error instanceof MadonnaDataError, fetcher,
  );
}

export function requestManagedMadonnaStatus(signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<MadonnaPreview> {
  return requestStatusPreview(
    MADONNA_STATUS_PATH, signal, readMadonnaPreview, error => error instanceof MadonnaDataError, fetcher, 'GET',
  );
}

export function retainMissingMadonnaRows(next: MadonnaPreview, previous: MadonnaPreview | null): MadonnaPreview {
  if (!previous) return next;
  const reported = new Set(next.items.map(row => row.id));
  const missing = previous.items.filter(row => !row.missing && !reported.has(row.id)).map(row => {
    const retained = { ...row, missing: true, rawStatus: '', rawCode: null, hours: null, period: null };
    delete retained.note;
    return retained;
  });
  if (next.items.length + missing.length > MADONNA_MAX_RECORDS) throw new MadonnaDataError('retained record limit');
  return { ...next, items: [...next.items, ...missing] };
}

export function madonnaReading(row: MadonnaRow): {
  state: 'open' | 'closed' | 'partial' | 'unknown'; issue: 'missing' | 'unrecognized' | 'conflict' | null;
} {
  if (row.missing) return { state: 'unknown', issue: 'missing' };
  const label = row.rawStatus.trim().toLowerCase();
  // Use explicit labels; numeric codes alone do not describe the extent of an opening.
  if (label === 'aperto') {
    if (row.rawCode === '0') return { state: 'unknown', issue: 'conflict' };
    const limited = /\b(?:parzialmente apert[oa]|apert[oa] (?:fino (?:al|alla|all')|solo|parzialmente)|(?:tratto|parte) [^.!?]{1,60} chius[oa])\b/i.test(row.note ?? '');
    return { state: limited ? 'partial' : 'open', issue: null };
  }
  if (/^(?:parzialmente apert[oa]|apert[oa] parzialmente)$/.test(label)) {
    return row.rawCode === '0' ? { state: 'unknown', issue: 'conflict' } : { state: 'partial', issue: null };
  }
  if (label === 'chiuso') return { state: 'closed', issue: null };
  return { state: 'unknown', issue: 'unrecognized' };
}

const TRAINING_NOTE = new RegExp(String.raw`^(\d{1,2})/(\d{1,2})(?:\s+(\d{1,2})[.:](\d{2})\s*[-\u2013]\s*(\d{1,2})[.:](\d{2}))?`
  + String.raw`\s+(?:(?:parte|tratto)\s+(alta|iniziale|bassa|finale)\s+)?chius[oa]\s+per\s+(allenament[oi]|gar[ae])$`, 'i');

/** "30/12 7.30-13.30 PARTE BASSA CHIUSA PER ALLENAMENTO": the day may be ahead, and no hours means all day. */
export function trainingNote(row: MadonnaRow, retrievedAt: string) {
  if (row.kind !== 'piste' || !row.note || row.missing) return null;
  const match = TRAINING_NOTE.exec(row.note.trim());
  const retrieved = fetchedTimestamp(retrievedAt);
  if (!match || retrieved === null) return null;
  const [day, month] = [Number(match[1]), Number(match[2])];
  const allDay = match[3] === undefined;
  const at = (year: number, hour: number, minute: number, second = 0) => resolveRomeTime({ year, month, day, hour, minute, second });
  // The note has no year, and the season crosses New Year.
  const { year } = wallAt(retrieved);
  const nearest = [year - 1, year, year + 1].flatMap(option => {
    const noon = at(option, 12, 0);
    return noon === null ? [] : [{ option, distance: Math.abs(noon - retrieved) }];
  }).sort((x, y) => x.distance - y.distance)[0]?.option;
  if (nearest === undefined) return null;
  const start = allDay ? at(nearest, 0, 0) : at(nearest, Number(match[3]), Number(match[4]));
  const end = allDay ? at(nearest, 23, 59, 59) : at(nearest, Number(match[5]), Number(match[6]));
  if (start === null || end === null || start >= end) return null;
  const part = match[7]?.toLowerCase();
  return { start, end, allDay, race: /^gar/i.test(match[8]), part: !part ? null : part === 'alta' || part === 'iniziale' ? 'upper' as const : 'lower' as const };
}

/** The row as it stands now. Outside its hours a training note says nothing; inside them it is a closure. */
export function settleTraining(row: MadonnaRow, nowMs: number, retrievedAt: string): MadonnaRow {
  const training = trainingNote(row, retrievedAt);
  if (!training) return row;
  const { note: _note, ...plain } = row;
  if (nowMs < training.start || nowMs >= training.end || madonnaReading(plain).state === 'unknown') return plain;
  return training.part ? { ...plain, note: training.part === 'lower' ? 'tratto finale chiuso' : 'tratto iniziale chiuso' }
    : { ...plain, rawStatus: 'Chiuso', rawCode: '0' };
}

export function madonnaReadingAt(row: MadonnaRow, nowMs: number, retrievedAt: string) {
  return madonnaReading(settleTraining(row, nowMs, retrievedAt));
}

export function madonnaReportLife(snapshot: MadonnaPreview) {
  const lifts = fetchedTimestamp(snapshot.pageFetchedAt.lifts);
  const pistes = fetchedTimestamp(snapshot.pageFetchedAt.pistes);
  return lifts === null || pistes === null ? null
    : reportLife(Math.min(lifts, pistes), openingTime(snapshot.items.filter(row => row.kind === 'lift').map(row => row.hours)));
}

export function assessMadonnaObservation(snapshot: MadonnaPreview | null, nowMs: number): {
  reason: 'ready' | 'no-report' | 'invalid-time' | 'future-time' | 'different-day';
  validUntil: number | null;
  refreshRecommended: boolean;
} {
  if (!snapshot) return { reason: 'no-report', validUntil: null, refreshRecommended: false };
  const invalid = { reason: 'invalid-time', validUntil: null, refreshRecommended: false } as const;
  const lifts = fetchedTimestamp(snapshot.pageFetchedAt.lifts);
  const pistes = fetchedTimestamp(snapshot.pageFetchedAt.pistes);
  const fetchedAt = fetchedTimestamp(snapshot.fetchedAt);
  if (lifts === null || pistes === null || fetchedAt === null || fetchedAt !== Math.max(lifts, pistes)
      || snapshot.sourceUpdatedAt !== null || !Number.isFinite(nowMs)
      || !Number.isFinite(new Date(nowMs).getTime())) return invalid;
  const life = madonnaReportLife(snapshot);
  if (!life) return invalid;
  const stale = { validUntil: life.validUntil, refreshRecommended: false };
  if (fetchedAt > nowMs) return { ...stale, reason: 'future-time' };
  if (nowMs >= life.validUntil) return { ...stale, reason: 'different-day' };
  return {
    reason: 'ready', validUntil: life.validUntil,
    refreshRecommended: nowMs >= life.freshUntil || nowMs - Math.min(lifts, pistes) > REFRESH_ADVICE_MS,
  };
}
