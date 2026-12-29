import { ListedDataError, readListedPreview, type ListedPreview, type ListedRow, type ListedState } from '../src/dev/listedStatus.ts';
import { resolveRomeTime } from '../src/dev/statusClock.ts';
import { attr, elements, has, pageElements, slug, text, type Element } from './htmlTools.ts';

const AREAS = [
  { id: 'verbier', name: 'Verbier' }, { id: 'la-tzoumaz', name: 'La Tzoumaz' },
  { id: 'bruson', name: 'Bruson' }, { id: '4-vallees', name: '4 Vall\u00e9es' },
] as const;
const STATES: Record<string, ListedState> = { open: 'open', 'in-preparation': 'preparation', closed: 'closed' };

/** "Last update 28.12.2026 20:24", in resort time. */
function updatedAt(all: readonly Element[], retrievedAt: string): string | null {
  const labels = all.filter(node => node.tagName === 'div').map(text).filter(value => value.startsWith('Last update'));
  const match = labels.map(value => /^Last update (\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2})$/.exec(value)).find(Boolean);
  if (!match) return null;
  const [day, month, year, hour, minute] = match.slice(1).map(Number);
  const at = resolveRomeTime({ year, month, day, hour, minute, second: 0 });
  return at === null || at > Date.parse(retrievedAt) ? null : new Date(at).toISOString();
}

export function parseVerbierPage(html: string, retrievedAt: string): ListedPreview {
  const all = pageElements(html);
  const headings = new Map(all.filter(node => node.tagName === 'button').map(node => [
    attr(node, 'data-bs-target'), text(elements(node).find(child => child.tagName === 'h2')),
  ]));
  const rows = new Map<string, ListedRow>();
  const sections = new Set<string>();
  for (const list of all.filter(node => /^(facilities|slopes)\d+$/.test(attr(node, 'id')))) {
    const heading = /^(Lifts|Slopes) in (.+)$/.exec(headings.get(`#${attr(list, 'id')}`) ?? '');
    const area = AREAS.find(entry => entry.name === heading?.[2]);
    if (!heading || !area) throw new ListedDataError('Unexpected Verbier section');
    const kind = heading[1] === 'Lifts' ? 'lift' : 'piste';
    sections.add(`${kind}:${area.id}`);
    for (const item of elements(list).filter(node => node.tagName === 'section' && has(node, 'facility-item'))) {
      const inside = elements(item);
      const name = text(inside.find(node => node.tagName === 'h3'));
      const category = text(inside.find(node => has(node, 'facility-item__subtitle')));
      const states = inside.flatMap(node => Object.keys(STATES).filter(state => has(node, `icon-${state}`)));
      const hours = text(inside.find(node => has(node, 'times')));
      const row: ListedRow = {
        id: [kind, area.id, slug(name), slug(category)].join(':'), area: area.id, kind, name, category,
        status: states.length === 1 ? STATES[states[0]] : 'unknown', hours: /\d/.test(hours) ? hours : null,
      };
      const same = rows.get(row.id);
      if (same && same.name !== row.name) throw new ListedDataError('Ambiguous Verbier row');
      rows.set(row.id, same && same.status !== row.status ? { ...row, status: 'unknown' } : row);
    }
  }
  // A section that vanished means the page changed, not that its terrain did.
  if (sections.size !== AREAS.length * 2) throw new ListedDataError('Incomplete Verbier report');
  return readListedPreview({ retrievedAt, sourceUpdatedAt: updatedAt(all, retrievedAt), rows: [...rows.values()] }, AREAS);
}
