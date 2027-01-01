import { ListedDataError, readListedPreview, type ListedPreview, type ListedRow, type ListedState } from '../src/dev/listedStatus.ts';
import { resolveWallTime } from '../src/dev/statusClock.ts';
import { attr, elements, has, pageElements, slug, text, type Element } from './htmlTools.ts';

const AREAS = [
  { id: 'rothorn', name: 'Rothorn', tab: 3000415 }, { id: 'gornergrat', name: 'Gornergrat', tab: 3000412 },
  { id: 'glacier', name: 'Matterhorn Glacier Paradise', tab: 3000416 },
  { id: 'cervinia', name: 'Breuil-Cervinia', tab: 3000414 }, { id: 'valtournenche', name: 'Valtournenche', tab: 3000413 },
] as const;
/** The five lists the operator's own status page loads, one per area. */
export const ZERMATT_PAGES = AREAS.map(area => `https://www.matterhornparadise.ch/en/facility-tab?tab=${area.tab}&date=`);

const STATES: Record<string, ListedState> = { open: 'open', 'in preparation': 'preparation', closed: 'closed' };
const state = (node: Element | undefined): ListedState => STATES[text(node).toLowerCase()] ?? 'unknown';

/** "01.01.2027 - 08:10 h", in resort time. */
function updatedAt(all: readonly Element[], retrievedAt: string): number | null {
  const times = all.filter(node => node.tagName === 'time').flatMap(node => {
    const match = /^(\d{2})\.(\d{2})\.(\d{4}) - (\d{2}):(\d{2}) h$/.exec(text(node));
    if (!match) return [];
    const [day, month, year, hour, minute] = match.slice(1).map(Number);
    return [resolveWallTime({ year, month, day, hour, minute, second: 0 })];
  });
  return times.length && times.every(at => at !== null && at <= Date.parse(retrievedAt)) ? Math.min(...times as number[]) : null;
}

function listHtml(page: string): string {
  try {
    const { html } = JSON.parse(page) as { html?: unknown };
    if (typeof html === 'string') return html;
  } catch { /* refused below */ }
  throw new ListedDataError('Unexpected Zermatt list');
}

export function parseZermattLists(pages: readonly string[], retrievedAt: string): ListedPreview {
  const rows = new Map<string, ListedRow>();
  const updates: (number | null)[] = [];
  if (pages.length < AREAS.length) throw new ListedDataError('Incomplete Zermatt report');
  for (const [i, { id: area }] of AREAS.entries()) {
    const all = pageElements(listHtml(pages[i]));
    const found = { lift: 0, piste: 0 };
    const add = (row: ListedRow) => {
      const same = rows.get(row.id);
      if (same && same.area !== area) throw new ListedDataError('Ambiguous Zermatt row');
      rows.set(row.id, same && same.status !== row.status ? { ...row, status: 'unknown' } : row);
      found[row.kind]++;
    };
    for (const item of all.filter(node => has(node, 'facilities-collapse-item'))) {
      const inside = elements(item);
      const button = inside.find(node => /^#accordion-lifts/.test(attr(node, 'data-bs-target')));
      // Restaurants and ticket offices use the same boxes under another name.
      if (!button) continue;
      const number = /^#accordion-liftsCollapse(\d+)$/.exec(attr(button, 'data-bs-target'))?.[1];
      const name = text(inside.find(node => has(node, 'facilities-collapse-item__name')));
      if (!number || !name) throw new ListedDataError('Unexpected Zermatt lift');
      const hours = inside.filter(node => node.tagName === 'span').map(text).find(value => /^\d{2}:\d{2} - \d{2}:\d{2}$/.test(value));
      add({ id: `lift:${number}`, area, kind: 'lift', name, category: null, hours: hours ?? null,
        status: state(inside.find(node => has(node, 'facilities-collapse-item__text'))) });
    }
    for (const item of all.filter(node => has(node, 'facilities-pist-item'))) {
      const inside = elements(item);
      const number = text(inside.find(node => has(node, 'text-nowrap')));
      const title = text(inside.find(node => has(node, 'font-default-bold')));
      const category = text(inside.find(node => has(node, 'hyphenate')));
      const name = [number, title].filter(Boolean).join(' ');
      if (!name || !category) throw new ListedDataError('Unexpected Zermatt piste');
      add({ id: ['piste', area, slug(number), slug(title), slug(category)].join(':'), area, kind: 'piste', name, category, hours: null,
        status: state(inside.find(node => has(node, 'facilities-collapse-item__text'))) });
    }
    if (!found.lift || !found.piste) throw new ListedDataError('Incomplete Zermatt report');
    updates.push(updatedAt(all, retrievedAt));
  }
  const updated = updates.every(at => at !== null) ? new Date(Math.min(...updates as number[])).toISOString() : null;
  return readListedPreview({ retrievedAt, sourceUpdatedAt: updated, rows: [...rows.values()] }, AREAS);
}
