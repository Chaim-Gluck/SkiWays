import { openingTime, reportLife } from './reportLife.ts';
import { fetchedTimestamp, ROME_TIME_ZONE, sameDay, wallAt } from './statusClock.ts';

/** Status read from an operator's public list. Each resort adds only a page reader and a reviewed registry. */
export type ListedState = 'open' | 'preparation' | 'closed' | 'unknown';
export interface ListedRow {
  id: string;
  area: string;
  kind: 'lift' | 'piste';
  name: string;
  /** The operator's own type or grade label, if it gives one. Part of the row's identity. */
  category: string | null;
  status: ListedState;
  /** Reported closed because it is kept for training or races. */
  reserved?: true;
  /** Shut only because the day is over. Says nothing about tomorrow, so the status is unknown. */
  night?: true;
  hours: string | null;
}

export type ListedAreas = readonly { readonly id: string; readonly name: string }[];

export interface ListedPreview {
  retrievedAt: string;
  /** The operator's own report time, when the page states one. */
  sourceUpdatedAt: string | null;
  rows: ListedRow[];
}

export const LISTED_STATUS_PATH = '/api/resort-status/';
export const LISTED_PILOT_PATH = '/__dev/resort-status/';
export const LISTED_MAX_ROWS = 600;

export class ListedDataError extends Error {}

const text = (value: unknown, max: number): value is string =>
  typeof value === 'string' && value === value.trim() && value.length > 0 && value.length <= max;

export function readListedPreview(value: unknown, areas: ListedAreas): ListedPreview {
  const report = value as Partial<ListedPreview> | null;
  const retrieved = typeof report?.retrievedAt === 'string' ? fetchedTimestamp(report.retrievedAt) : null;
  const updated = report?.sourceUpdatedAt === null ? null
    : typeof report?.sourceUpdatedAt === 'string' ? fetchedTimestamp(report.sourceUpdatedAt) : undefined;
  if (!report || retrieved === null || updated === undefined || (updated !== null && updated > retrieved)
      || !Array.isArray(report.rows) || !report.rows.length || report.rows.length > LISTED_MAX_ROWS) {
    throw new ListedDataError('Invalid resort status report');
  }
  const known = new Set(areas.map(area => area.id));
  const seen = new Set<string>();
  const rows = report.rows.map((row: Partial<ListedRow> | null): ListedRow => {
    if (!row || !text(row.id, 240) || seen.has(row.id) || !row.area || !known.has(row.area)
        || (row.kind !== 'lift' && row.kind !== 'piste') || !text(row.name, 180) || (row.category !== null && !text(row.category, 80))
        || (row.status !== 'open' && row.status !== 'preparation' && row.status !== 'closed' && row.status !== 'unknown')
        || (row.hours !== null && !text(row.hours, 40))
        || (row.reserved !== undefined && (row.reserved !== true || row.status !== 'closed'))
        || (row.night !== undefined && (row.night !== true || row.status !== 'unknown'))) throw new ListedDataError('Invalid resort status row');
    seen.add(row.id);
    const { id, area, kind, name, category, status, hours, reserved, night } = row as ListedRow;
    return { id, area, kind, name, category, status, hours, ...(reserved ? { reserved } : {}), ...(night ? { night } : {}) };
  });
  return { retrievedAt: report.retrievedAt!, sourceUpdatedAt: report.sourceUpdatedAt!, rows };
}

/**
 * Counted on the resort's own clock; the Alps share Rome's. A page the operator hasn't
 * updated since the last ski day counts from its own update time, so it is already overdue.
 */
export function listedReportLife(snapshot: ListedPreview, timeZone = ROME_TIME_ZONE) {
  const retrieved = fetchedTimestamp(snapshot.retrievedAt);
  if (retrieved === null) return null;
  const opening = openingTime(snapshot.rows.filter(row => row.kind === 'lift').map(row => row.hours));
  const life = reportLife(retrieved, opening, timeZone);
  const updated = snapshot.sourceUpdatedAt === null ? null : fetchedTimestamp(snapshot.sourceUpdatedAt);
  // An update from this same morning, before opening, is still today's report.
  if (!life || updated === null || sameDay(wallAt(updated, timeZone), wallAt(retrieved, timeZone))) return life;
  return reportLife(updated, opening, timeZone);
}
