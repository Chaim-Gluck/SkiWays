import { madonnaReadingAt, type MadonnaPreview, type MadonnaRow } from './madonnaStatus.ts';

/**
 * The report lists these Iconic routes beside the pistes they are made of, by the operator's own ID. Each is shut
 * when a piste on it is, so it is no closure of its own. Pistes are named by number, and by name where a number repeats.
 */
const ITINERARIES: Readonly<Record<string, { area: MadonnaRow['area']; pistes: readonly (readonly [ref: string, name?: string])[] }>> = {
  2345: { area: 'folgarida-marilleva', pistes: [['35'], ['25'], ['26'], ['23']] },
  2346: { area: 'folgarida-marilleva', pistes: [['11'], ['23']] },
  2347: { area: 'folgarida-marilleva', pistes: [['11'], ['9'], ['16'], ['32']] },
  2348: { area: 'folgarida-marilleva', pistes: [['4'], ['5'], ['1']] },
  2330: { area: 'pinzolo', pistes: [['104'], ['101'], ['110'], ['117'], ['100', 'Tulot B']] },
  2331: { area: 'pinzolo', pistes: [['104'], ['101'], ['113'], ['108'], ['100', 'Tulot A'], ['100', 'Tulot B']] },
};

/** The pistes on this route that are shut now, or null when the row is an ordinary one. */
export function closedOnItinerary(row: MadonnaRow, report: MadonnaPreview, now: number): MadonnaRow[] | null {
  const route = row.kind === 'piste' ? ITINERARIES[row.sourceId] : undefined;
  if (!route || route.area !== row.area) return null;
  return route.pistes.flatMap(([ref, name]) => report.items.filter(item => item.kind === 'piste' && item.area === route.area && item.ref === ref
    && (!name || item.name === name) && !item.missing && ['closed', 'partial'].includes(madonnaReadingAt(item, now, report.pageFetchedAt.pistes).state)));
}
