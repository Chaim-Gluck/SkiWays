import { ListedDataError, readListedPreview, type ListedPreview, type ListedRow, type ListedState } from '../src/dev/listedStatus.ts';
import { attr, elements, pageElements, text, type Element } from './htmlTools.ts';

/** The resort's own region numbers. Each region's lifts and pistes are one table request. */
const AREAS = [
  { id: 'st-anton', name: 'St. Anton', region: 164 }, { id: 'lech-zuers', name: 'Lech Z\u00fcrs', region: 4 },
  { id: 'warth-schroecken', name: 'Warth-Schr\u00f6cken', region: 327 },
] as const;
const TABLES = AREAS.flatMap(area => (['lift', 'piste'] as const).map(kind => ({ area: area.id, region: area.region, kind })));

/** The request behind the page's own "load more" button; without it only ten rows are listed. */
export const ARLBERG_PAGES = TABLES.map(({ region, kind }) => `https://www.skiarlberg.at/en/live-info/table/${kind === 'lift'
  ? 'lifts' : 'slopes'}?regionId=${region}&loadMore=1&orderState=ASC${kind === 'piste' ? '&orderDifficulty=ASC' : ''}`);

function tableRows(json: string): Element[] {
  let table: { success?: unknown; html?: unknown };
  try { table = JSON.parse(json) as typeof table; } catch { throw new ListedDataError('Unreadable Ski Arlberg table'); }
  if (table?.success !== true || typeof table.html !== 'string') throw new ListedDataError('Missing Ski Arlberg table');
  return pageElements(table.html).filter(node => node.tagName === 'tr');
}

/** Rows carry the operator's own item IDs. The tables state no update time. */
export function parseArlbergTables(tables: readonly string[], retrievedAt: string): ListedPreview {
  const rows: ListedRow[] = [];
  for (const [i, { area, kind }] of TABLES.entries()) {
    const before = rows.length;
    for (const row of tableRows(tables[i] ?? '')) {
      const inside = elements(row);
      const cell = (name: string) => inside.find(node => node.tagName === 'td' && attr(node, 'headers') === `liveInfoTable-${name}`);
      const name = cell('name');
      // The resort leaves one row unnamed.
      if (!name || !text(name)) continue;
      const item = inside.map(node => /[?&]focus=([LR]_\d+)/.exec(attr(node, 'data-facilities-map-table-link'))?.[1]).find(Boolean);
      if (!item || (kind === 'lift') !== item.startsWith('L')) throw new ListedDataError('Unexpected Ski Arlberg row');
      const state = text(cell('state')).toLowerCase();
      const status: ListedState = state === 'open' || state === 'closed' ? state : 'unknown';
      const hours = text(cell('uptime'));
      rows.push({
        id: `${kind}:${item}`, area, kind, name: text(name), status,
        category: text(cell(kind === 'lift' ? 'type' : 'difficulty')) || null, hours: /\d/.test(hours) ? hours : null,
      });
    }
    if (rows.length === before) throw new ListedDataError('Incomplete Ski Arlberg report');
  }
  return readListedPreview({ retrievedAt, sourceUpdatedAt: null, rows }, AREAS);
}
