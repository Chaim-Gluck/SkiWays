import { ListedDataError, readListedPreview, type ListedPreview, type ListedRow, type ListedState } from '../src/dev/listedStatus.ts';
import { attr, pageElements, slug } from './htmlTools.ts';

/** The page's own group keys, in the order the resort lists its three sectors. */
const AREAS = [
  { id: 'glaciers', name: 'Glaciers', group: 'group_130493' }, { id: 'giggijoch', name: 'Giggijoch', group: 'group_130491' },
  { id: 'gaislachkogl', name: 'Gaislachkogl', group: 'group_130492' },
] as const;

interface Item { title?: unknown; state?: unknown; text?: unknown; difficulty?: { label?: unknown } | null }
interface Card { card?: { slug?: unknown }; detail?: { data?: { groups?: Record<string, { items?: unknown }> } } }

function statusCards(html: string): Card[] {
  for (const node of pageElements(html)) {
    const data = attr(node, 'data-data');
    if (!data.includes('live-info-status:lifts')) continue;
    try {
      const items = (JSON.parse(data) as { items?: unknown }).items;
      if (Array.isArray(items)) return items as Card[];
    } catch { /* not the status block */ }
  }
  throw new ListedDataError('Missing S\u00f6lden status block');
}

/** The page embeds its lift and piste lists as one JSON attribute. It states no update time. */
export function parseSoeldenPage(html: string, retrievedAt: string): ListedPreview {
  const cards = statusCards(html);
  const rows = new Map<string, ListedRow>();
  for (const [kind, card] of [['lift', 'lifts'], ['piste', 'slopes']] as const) {
    const groups = cards.find(entry => entry.card?.slug === `live-info-status:${card}`)?.detail?.data?.groups;
    if (!groups || Object.keys(groups).length !== AREAS.length) throw new ListedDataError('Unexpected S\u00f6lden sectors');
    for (const area of AREAS) {
      const items = groups[area.group]?.items;
      if (!Array.isArray(items) || !items.length) throw new ListedDataError('Incomplete S\u00f6lden report');
      for (const item of items as Item[]) {
        const name = String(item.title ?? '').replace(/\s+/g, ' ').trim();
        const label = kind === 'piste' && typeof item.difficulty?.label === 'string' ? item.difficulty.label.trim() : '';
        const status: ListedState = item.state === 'open' || item.state === 'closed' ? item.state : 'unknown';
        const hours = /Operating time: (\d{1,2}:\d{2} - \d{1,2}:\d{2})/.exec(typeof item.text === 'string' ? item.text : '')?.[1] ?? null;
        const id = [kind, area.id, slug(name)].join(':');
        const same = rows.get(id);
        // Two pieces of piste 19 share one row name, so they count only while they agree.
        rows.set(id, { id, area: area.id, kind, name, category: label || null, hours,
          status: same && same.status !== status ? 'unknown' : status });
      }
    }
  }
  return readListedPreview({ retrievedAt, sourceUpdatedAt: null, rows: [...rows.values()] }, AREAS);
}
