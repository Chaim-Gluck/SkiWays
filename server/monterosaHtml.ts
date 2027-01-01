import { ListedDataError, readListedPreview, type ListedPreview, type ListedRow } from '../src/dev/listedStatus.ts';
import { attr, pageElements, slug } from './htmlTools.ts';
import { monterosaHours } from './monterosaHours.ts';

const AREAS = [{ id: 'ayas', name: 'Ayas' }, { id: 'gressoney', name: 'Gressoney' }, { id: 'alagna', name: 'Alagna' }] as const;

/**
 * The resort's live ski map marks every lift and piste. It names no valley, but lists each valley's
 * lifts and then its pistes, so a lift after a piste starts the next one.
 */
export function parseMonterosaPage(html: string, retrievedAt: string, timetable = ''): ListedPreview {
  const hours = monterosaHours(timetable);
  const rows = new Map<string, ListedRow>();
  let valley = 0;
  let previous: ListedRow['kind'] = 'lift';
  for (const node of pageElements(html)) {
    const type = attr(node, 'data-type');
    // "link" marks a pass between valleys, which is neither a lift nor a piste.
    if (!attr(node, 'data-status') || (type !== 'lift' && type !== 'slope')) continue;
    const kind = type === 'lift' ? 'lift' : 'piste';
    if (kind === 'lift' && previous === 'piste') valley++;
    previous = kind;
    const name = attr(node, 'title').replace(/\s+/g, ' ').trim();
    const state = attr(node, 'data-status').trim();
    // Reserved for training or races: running, but not for the public.
    const reserved = state === 'open reserved';
    const id = `${kind}:${slug(name)}`;
    if (!AREAS[valley] || rows.has(id)) throw new ListedDataError('Unexpected Monterosa list');
    rows.set(id, {
      id, area: AREAS[valley].id, kind, name, category: null, hours: hours.get(id) ?? null,
      status: state === 'open' ? 'open' : state === 'closed' || reserved ? 'closed' : 'unknown', ...(reserved ? { reserved } : {}),
    });
  }
  if (valley !== AREAS.length - 1 || previous !== 'piste') throw new ListedDataError('Incomplete Monterosa report');
  return readListedPreview({ retrievedAt, sourceUpdatedAt: null, rows: [...rows.values()] }, AREAS);
}
