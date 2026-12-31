import { reportLife } from './reportLife.ts';
import { fetchedTimestamp } from './statusClock.ts';

export const SELLA_RESORT = 'sella-ronda';
export const SELLA_STATUS_PATH = '/api/sella-status';
export const SELLA_PILOT_PATH = '/__dev/sella-status';
export const SELLA_SOURCE_PAGE = 'https://tourism.api.opendatahub.com/v1/MetaData/21bfb1f4-0274-45f0-8789-211955e95e20';
export const SELLA_MAX_ITEMS = 1_000;
export const SELLA_SECTORS = [
  { id: '3/3', name: 'Alta Badia' },
  { id: '4/4a', name: 'Val Gardena' },
  { id: '4/4b', name: 'Alpe di Siusi' },
  { id: '5/5a', name: 'Val di Fassa' },
  { id: '6/6a', name: 'Arabba / Marmolada' },
] as const;

export type SellaSector = (typeof SELLA_SECTORS)[number]['id'];
export interface SellaRow {
  id: string;
  sector: SellaSector;
  kind: 'lift' | 'slope';
  name: string;
  ref: string | null;
  status: 'open' | 'closed' | 'unknown';
  recordChangedAt: string | null;
  /** Lifts only: today's hours in the published season timetable. */
  hours: string | null;
}

export interface SellaPreview {
  retrievedAt: string;
  rows: SellaRow[];
  omitted: number;
}

export class SellaDataError extends Error {}

export function sellaObject(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? { ...value } : undefined;
}

export function sellaText(value: unknown, max: number): string | null {
  if (typeof value !== 'string' || value.length > max) return null;
  return value.trim() || null;
}

export function sellaTimestamp(value: unknown): string | null {
  if (typeof value !== 'string'
      || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return null;
  const calendarDay = new Date(`${value.slice(0, 10)}T00:00:00.000Z`);
  const time = new Date(value);
  return Number.isFinite(time.getTime()) && Number.isFinite(calendarDay.getTime())
    && calendarDay.toISOString().slice(0, 10) === value.slice(0, 10) ? time.toISOString() : null;
}

export function readSellaPreview(value: unknown): SellaPreview {
  const report = sellaObject(value);
  const retrievedAt = sellaTimestamp(report?.retrievedAt);
  const omitted = report?.omitted;
  if (!retrievedAt || !Array.isArray(report?.rows) || !report.rows.length || report.rows.length > SELLA_MAX_ITEMS
      || typeof omitted !== 'number' || !Number.isSafeInteger(omitted)
      || omitted < 0 || omitted + report.rows.length > SELLA_MAX_ITEMS) {
    throw new SellaDataError('Invalid Sella status report');
  }
  const seen = new Set<string>();
  const rows = report.rows.map((value): SellaRow => {
    const row = sellaObject(value);
    const id = row?.id;
    const sector = SELLA_SECTORS.find(entry => entry.id === row?.sector)?.id;
    const name = sellaText(row?.name, 180);
    const ref = sellaText(row?.ref, 32);
    const kind = row?.kind;
    const status = row?.status;
    const recordChangedAt = sellaTimestamp(row?.recordChangedAt);
    // A server from before hours were read leaves them out.
    const hours = row?.hours == null ? null : sellaText(row.hours, 40);
    if (typeof id !== 'string' || !sector || !name || seen.has(id)
        || (kind !== 'lift' && kind !== 'slope')
        || !new RegExp(`^urn:odhactivitypoi:dss:${kind}:${sector[0]}_[0-9]{1,16}$`).test(id)
        || (row?.ref !== null && !ref) || (row?.hours != null && !hours)
        || (status !== 'open' && status !== 'closed' && status !== 'unknown')
        || (row?.recordChangedAt !== null && (!recordChangedAt || recordChangedAt > retrievedAt))) {
      throw new SellaDataError('Invalid Sella status row');
    }
    seen.add(id);
    return { id, sector, name, ref, kind, status, recordChangedAt, hours };
  });
  return { rows, retrievedAt, omitted };
}

export function sellaReportLife(snapshot: SellaPreview) {
  const observed = fetchedTimestamp(snapshot.retrievedAt);
  return observed === null ? null : reportLife(observed);
}
