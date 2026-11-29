import type { LiftType } from '../types/domain.ts';
import { requestStatusPreview } from './statusRequest.ts';
export { PilotRequestError, type PilotRequestErrorCode } from './statusRequest.ts';

export const CERVINIA_PILOT_PATH = '/__dev/cervinia-status';
export const CERVINIA_SOURCE_URL = 'https://cervinia-data.devtherocks.it/piste';
export const CERVINIA_SOURCE_PAGE = 'https://www.cervinia.it/en/impianti';
export const CERVINIA_TIMETABLE_URL = 'https://cervinia-api.devtherocks.it/en/wp-json/therocks/v1/api/options';
export const PILOT_REFRESH_INTERVAL_MS = 60_000;
const MAX_RECORDS = 2_000;

interface PilotItem {
  id: string;
  kind: 'lift' | 'piste';
  sector: string;
  name: string;
  sourceType: string;
}

export type PilotState = 'open' | 'closed' | 'expected' | 'outOfService' | 'unknown';
export type PilotIssue = 'missing' | 'conflict' | 'unrecognized' | null;
export interface PilotHours {
  state: 'reported' | 'unknown' | 'ambiguous' | 'unavailable';
  opening: string | null;
  closing: string | null;
}
export interface PilotRow extends PilotItem {
  rawStates: string[];
  notes: string[];
  hours: PilotHours | null;
}
export interface CerviniaPreview {
  version: 3;
  fetchedAt: string;
  sourceTime: string | null;
  reportedCounts: { lifts: number; pistes: number };
  timetable: {
    state: 'available' | 'unavailable';
    fetchedAt: string | null;
    note: string | null;
    areas: { key: string; season: string | null }[];
  };
  items: PilotRow[];
}

export class CerviniaDataError extends Error {
  constructor(field: string) {
    super(`Invalid Cervinia status data: ${field}`);
    this.name = 'CerviniaDataError';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (!isRecord(value)) throw new CerviniaDataError(field);
  return value;
}

function text(value: unknown, field: string, limit = 160): string {
  if (typeof value !== 'string' || value.length > limit || !value.trim()) throw new CerviniaDataError(field);
  return value.trim();
}

function optionalText(value: unknown, field: string, limit = 1_000): string | null {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.length > limit) throw new CerviniaDataError(field);
  return value.trim() || null;
}

/** CMS caveats are HTML fragments; keep text only and never inject upstream markup. */
function cmsNote(value: unknown, field: string): string | null {
  const raw = optionalText(value, field, 4_000);
  if (!raw) return null;
  const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#039': "'", '#39': "'" };
  return raw.replace(/<[^>]*>/g, ' ')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#039|#39);/g, (_match, name: string) => entities[name])
    .replace(/\s+/g, ' ').trim() || null;
}

function unknownHours(state: 'unknown' | 'ambiguous' | 'unavailable'): PilotHours {
  return { state, opening: null, closing: null };
}

function timetableArea(sector: string): string | null {
  switch (sector) {
    case 'CERVINIA IMPIANTI':
    case 'CERVINIA PISTE': return 'cervinia';
    case 'ZERMATT': return 'zermatt';
    case 'VALTOURNENCHE': return 'valtournenche';
    case 'CHAMOIS': return 'chamois';
    case 'TORGNON': return 'torgnon';
    default: return null;
  }
}

export function pilotSeason(preview: CerviniaPreview, sector: string): string | null {
  return preview.timetable.areas.find(area => area.key === timetableArea(sector))?.season ?? null;
}

function records(value: unknown, field: string): unknown[] {
  if (value === undefined) return [];
  if (Array.isArray(value)) {
    if (value.length > MAX_RECORDS) throw new CerviniaDataError(field);
    return value;
  }
  return [record(value, field)];
}

function fetchedTime(value: unknown): string {
  const result = text(value, 'fetchedAt', 32);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(result) || !Number.isFinite(Date.parse(result))) {
    throw new CerviniaDataError('fetchedAt');
  }
  return result;
}

function identity(item: Pick<PilotItem, 'sector' | 'kind' | 'name' | 'sourceType'>): string {
  return JSON.stringify([item.sector, item.kind, item.name, item.sourceType]);
}

export function pilotLiftType(row: PilotRow): LiftType | undefined {
  if (row.kind !== 'lift') return undefined;
  switch (row.sourceType) {
    case 'TPH': return 'cable_car';
    case 'TC': return 'gondola';
    case 'TS':
    case 'TSD': return 'chair_lift';
    case 'TR': return 'magic_carpet';
    default: return undefined;
  }
}

export function groupPilotRows(items: PilotRow[]): { name: string; items: PilotRow[] }[] {
  const areas = new Map<string, PilotRow[]>();
  for (const row of items) {
    const name = row.sector === 'CERVINIA IMPIANTI' || row.sector === 'CERVINIA PISTE'
      ? 'Breuil-Cervinia'
      : row.sector === 'ZERMATT' ? 'Zermatt' : row.sector;
    const group = areas.get(name) ?? [];
    group.push(row);
    areas.set(name, group);
  }
  return [...areas].map(([name, rows]) => ({ name, items: rows }))
    .sort((a, b) => Number(b.name === 'Breuil-Cervinia') - Number(a.name === 'Breuil-Cervinia'));
}

/** Missing on a later refresh means unknown, not "still open" or "now closed". */
export function retainMissingRows(next: CerviniaPreview, previous: CerviniaPreview | null): CerviniaPreview {
  if (!previous || previous.version !== 3) return next;
  const reported = new Set(next.items.map(row => row.id));
  // Keep the immediately preceding report's missing rows, not an unbounded history of renames.
  const missing = previous.items.filter(row => row.rawStates.length > 0 && !reported.has(row.id))
    .map(row => ({
      ...row, rawStates: [], notes: [],
      hours: row.kind === 'lift' ? unknownHours(next.timetable.state === 'available' ? 'unknown' : 'unavailable') : null,
    }));
  return { ...next, items: [...next.items, ...missing] };
}

export function pilotReading(row: Pick<PilotRow, 'rawStates'>): { state: PilotState; issue: PilotIssue } {
  if (!row.rawStates.length) return { state: 'unknown', issue: 'missing' };
  if (row.rawStates.length > 1) return { state: 'unknown', issue: 'conflict' };
  switch (row.rawStates[0]) {
    case 'O': return { state: 'open', issue: null };
    case 'F': return { state: 'closed', issue: null };
    case 'P': return { state: 'expected', issue: null };
    case 'HP': return { state: 'outOfService', issue: null };
    default: return { state: 'unknown', issue: 'unrecognized' };
  }
}

export function parseCerviniaReport(value: unknown, fetchedAt: string): CerviniaPreview {
  const root = record(value, 'root');
  if (!Array.isArray(root.all) || root.all.length !== 1) throw new CerviniaDataError('all');
  const report = record(root.all[0], 'all[0]');
  const states = record(report.ETATS, 'ETATS');
  if (states.SECTEUR === undefined) throw new CerviniaDataError('SECTEUR');
  const sourceTime = report.DATEINFO == null ? null : text(report.DATEINFO, 'DATEINFO', 64);
  const byIdentity = new Map<string, PilotRow>();
  const reportedCounts = { lifts: 0, pistes: 0 };
  let totalRecords = 0;
  for (const value of records(states.SECTEUR, 'SECTEUR')) {
    const sector = record(value, 'sector');
    const sectorName = text(record(sector['@attributes'], 'sector attributes').nom, 'sector name');
    for (const [field, kind] of [['REMONTEE', 'lift'], ['PISTE', 'piste']] as const) {
      for (const value of records(sector[field], field)) {
        if (++totalRecords > MAX_RECORDS) throw new CerviniaDataError('record limit');
        const attrs = record(record(value, field)['@attributes'], `${field} attributes`);
        const name = text(attrs.nom, 'item name');
        const sourceType = text(attrs.type, 'item type', 24);
        const rawState = text(attrs.etat, 'item state', 24);
        const note = optionalText(attrs.msg, 'item note');
        if (kind === 'lift') reportedCounts.lifts++;
        if (kind === 'piste') reportedCounts.pistes++;
        const key = identity({ sector: sectorName, kind, name, sourceType });
        const known = byIdentity.get(key);
        if (known) {
          if (!known.rawStates.includes(rawState)) known.rawStates.push(rawState);
          if (note && !known.notes.includes(note)) known.notes.push(note);
        } else {
          byIdentity.set(key, {
            id: key, kind, sector: sectorName, name, sourceType, rawStates: [rawState],
            notes: note ? [note] : [], hours: kind === 'lift' ? unknownHours('unavailable') : null,
          });
        }
      }
    }
  }
  return {
    version: 3, fetchedAt: fetchedTime(fetchedAt), sourceTime, reportedCounts,
    timetable: { state: 'unavailable', fetchedAt: null, note: null, areas: [] },
    items: [...byIdentity.values()].map(item => ({ ...item, rawStates: item.rawStates.sort() })),
  };
}

export function applyCerviniaTimetable(preview: CerviniaPreview, value: unknown, fetchedAt: string): CerviniaPreview {
  const facilities = record(record(value, 'timetable root').impianti, 'timetable facilities');
  const areas = record(facilities.orari, 'timetable areas');
  if (Object.keys(areas).length > 20) throw new CerviniaDataError('timetable area limit');
  const entries = new Map<string, PilotHours[]>();
  const seasons: CerviniaPreview['timetable']['areas'] = [];
  let total = 0;
  for (const [areaKey, value] of Object.entries(areas)) {
    const area = record(value, 'timetable area');
    seasons.push({ key: text(areaKey, 'timetable area key'), season: cmsNote(area.apertura_stagionale_descrizione, 'season') });
    const rows = area.orari_impianti_singoli;
    // An empty CMS repeater is represented as false; it supplies no per-lift hours.
    for (const value of records(rows === false || rows === null ? [] : rows, 'timetable rows')) {
      if (++total > MAX_RECORDS) throw new CerviniaDataError('timetable record limit');
      const row = record(value, 'timetable row');
      const name = text(row.nome, 'timetable name');
      const opening = optionalText(row.orario_apertura, 'opening time');
      const closing = optionalText(row.orario_chiusura, 'closing time');
      const hours: PilotHours = { state: opening || closing ? 'reported' : 'unknown', opening, closing };
      const key = JSON.stringify([areaKey, name]);
      const known = entries.get(key) ?? [];
      if (!known.some(item => item.opening === opening && item.closing === closing)) known.push(hours);
      entries.set(key, known);
    }
  }
  const nameCounts = new Map<string, number>();
  for (const row of preview.items) {
    if (row.kind !== 'lift') continue;
    const key = JSON.stringify([timetableArea(row.sector), row.name]);
    nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
  }
  return {
    ...preview,
    timetable: {
      state: 'available', fetchedAt: fetchedTime(fetchedAt),
      note: cmsNote(facilities.note, 'timetable note'), areas: seasons,
    },
    items: preview.items.map(row => {
      if (row.kind !== 'lift') return row;
      const area = timetableArea(row.sector);
      const key = JSON.stringify([area, row.name]);
      const matches = area ? entries.get(key) ?? [] : [];
      // Unlike the status feed, the timetable has no type/id. Never match a reused name.
      const hours = !matches.length ? unknownHours('unknown')
        : matches.length > 1 || nameCounts.get(key) !== 1 ? unknownHours('ambiguous')
          : matches[0];
      return { ...row, hours };
    }),
  };
}

function readHours(value: unknown): PilotHours {
  const data = record(value, 'hours');
  const state = data.state;
  if (state !== 'reported' && state !== 'unknown' && state !== 'ambiguous' && state !== 'unavailable') {
    throw new CerviniaDataError('hours state');
  }
  const opening = optionalText(data.opening, 'hours opening');
  const closing = optionalText(data.closing, 'hours closing');
  if ((state === 'reported') !== (opening !== null || closing !== null)) throw new CerviniaDataError('hours values');
  return { state, opening, closing };
}

/** Validate the local endpoint too; an HTML fallback must never look like an empty report. */
export function readCerviniaPreview(value: unknown): CerviniaPreview {
  const data = record(value, 'preview');
  if (data.version !== 3 || !Array.isArray(data.items) || data.items.length > MAX_RECORDS) {
    throw new CerviniaDataError('preview version/items');
  }
  const sourceTimetable = record(data.timetable, 'timetable');
  const timetableState = sourceTimetable.state;
  if ((timetableState !== 'available' && timetableState !== 'unavailable')
      || !Array.isArray(sourceTimetable.areas) || sourceTimetable.areas.length > 20) {
    throw new CerviniaDataError('timetable state/areas');
  }
  const timetable: CerviniaPreview['timetable'] = {
    state: timetableState,
    fetchedAt: timetableState === 'available' ? fetchedTime(sourceTimetable.fetchedAt) : null,
    note: optionalText(sourceTimetable.note, 'timetable note', 4_000),
    areas: sourceTimetable.areas.map(value => {
      const area = record(value, 'timetable area');
      return { key: text(area.key, 'timetable area key'), season: optionalText(area.season, 'season', 4_000) };
    }),
  };
  if (timetableState === 'unavailable'
      && (sourceTimetable.fetchedAt !== null || timetable.note !== null || timetable.areas.length)) {
    throw new CerviniaDataError('unavailable timetable metadata');
  }
  const counts = record(data.reportedCounts, 'reportedCounts');
  const lifts = counts.lifts;
  const pistes = counts.pistes;
  if (typeof lifts !== 'number' || typeof pistes !== 'number'
      || !Number.isSafeInteger(lifts) || !Number.isSafeInteger(pistes)
      || lifts < 0 || pistes < 0 || lifts + pistes > MAX_RECORDS) {
    throw new CerviniaDataError('reportedCounts');
  }
  const ids = new Set<string>();
  const items = data.items.map(value => {
    const row = record(value, 'preview row');
    const kind = row.kind;
    if ((kind !== 'lift' && kind !== 'piste') || !Array.isArray(row.rawStates)
        || row.rawStates.length === 0 || row.rawStates.length > MAX_RECORDS
        || !Array.isArray(row.notes) || row.notes.length > MAX_RECORDS) {
      throw new CerviniaDataError('preview row kind/states');
    }
    const item: PilotRow = {
      id: text(row.id, 'preview row id', 512), kind,
      sector: text(row.sector, 'preview row sector'),
      name: text(row.name, 'preview row name'),
      sourceType: text(row.sourceType, 'preview row type', 24),
      rawStates: [...new Set(row.rawStates.map(state => text(state, 'rawState', 24)))].sort(),
      notes: row.notes.map(note => text(note, 'row note', 1_000)),
      hours: kind === 'lift' ? readHours(row.hours) : null,
    };
    if (kind === 'piste' && row.hours !== null) throw new CerviniaDataError('piste hours');
    if (item.hours && ((timetable.state === 'unavailable') !== (item.hours.state === 'unavailable'))) {
      throw new CerviniaDataError('hours availability');
    }
    if (item.id !== identity(item) || ids.has(item.id)) throw new CerviniaDataError('preview row identity');
    ids.add(item.id);
    return item;
  });
  if ((items.length === 0) !== (lifts + pistes === 0)
      || items.filter(row => row.kind === 'lift').length > lifts
      || items.filter(row => row.kind === 'piste').length > pistes) {
    throw new CerviniaDataError('preview inventory');
  }
  return {
    version: 3, fetchedAt: fetchedTime(data.fetchedAt),
    sourceTime: data.sourceTime === null ? null : text(data.sourceTime, 'sourceTime', 64),
    reportedCounts: { lifts, pistes }, timetable,
    items,
  };
}

export async function requestCerviniaPreview(signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<CerviniaPreview> {
  return requestStatusPreview(
    CERVINIA_PILOT_PATH, signal, readCerviniaPreview, error => error instanceof CerviniaDataError, fetcher,
  );
}
