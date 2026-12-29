import { ListedDataError, readListedPreview, type ListedPreview, type ListedRow } from '../src/dev/listedStatus.ts';
import { attr, elements, has, pageElements, text } from './htmlTools.ts';

const AREAS = [
  { id: 'temu', name: 'Tem\u00f9' }, { id: 'ponte-di-legno', name: 'Ponte di Legno' },
  { id: 'passo-tonale', name: 'Passo Tonale' }, { id: 'presena', name: 'Ghiacciaio Presena' },
] as const;

/** One page lists lifts, the other pistes. Both carry the operator's own item IDs and no update time. */
export function parseTonalePages(lifts: string, pistes: string, retrievedAt: string): ListedPreview {
  const rows: ListedRow[] = [];
  for (const [kind, html] of [['lift', lifts], ['piste', pistes]] as const) {
    const sections = pageElements(html).filter(node => node.tagName === 'section' && has(node, 'pagina-live-overview__location'));
    const seen = new Set<string>();
    for (const section of sections) {
      const inside = elements(section);
      const area = AREAS.find(entry => entry.name === text(inside.find(node => node.tagName === 'h3')));
      if (!area || seen.has(area.id)) throw new ListedDataError('Unexpected Tonale section');
      seen.add(area.id);
      for (const item of inside.filter(node => node.tagName === 'tr' && attr(node, 'data-live-item-id'))) {
        const open = has(item, 'is-open');
        rows.push({
          id: `${kind}:${attr(item, 'data-live-item-id')}`, area: area.id, kind, category: null, hours: null,
          name: text(elements(item).find(node => attr(node, 'data-label') === 'Name')),
          status: open === has(item, 'is-closed') ? 'unknown' : open ? 'open' : 'closed',
        });
      }
    }
    if (seen.size !== AREAS.length) throw new ListedDataError('Incomplete Tonale report');
  }
  return readListedPreview({ retrievedAt, sourceUpdatedAt: null, rows }, AREAS);
}
