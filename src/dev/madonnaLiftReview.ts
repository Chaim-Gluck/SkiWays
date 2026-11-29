import type { MadonnaReviewedMapping } from './madonnaReviewedMappings.ts';
import type { ReviewedLine } from './reviewedFeatures.ts';

// OSM 42445777 (ref 9) and 42445776 (ref 10) share the compiled station nodes,
// not the physical lines. A reported closure restricts only the matching old line;
// this does not model the operator's subsequently announced SX extension.
const MALGHET_AUT_1: ReviewedLine = [[10.8471032, 46.2891465], [10.8438297, 46.2898735]];
const MALGHET_AUT_2: ReviewedLine = [[10.847093, 46.289103], [10.8438063, 46.2898348]];

export const MADONNA_LIFT_REVIEW: readonly MadonnaReviewedMapping[] = [
  {
    sourceId: 'madonna:lift:2397',
    rows: [{ sourceId: '2397', kind: 'lift', area: 'folgarida-marilleva', ref: '9', name: 'Malghet Aut 1', sourceType: 'Ski lift' }],
    mappedSectionsOnly: true,
    feature: {
      kind: 'lift', name: 'Malghet Aut 1', liftName: 'Malghet Aut - 1', liftType: 'platter',
      line: MALGHET_AUT_1, download: false,
      sharedStationsWith: { name: 'Malghet Aut - 2', line: MALGHET_AUT_2 },
    },
  },
  {
    sourceId: 'madonna:lift:2398',
    rows: [{ sourceId: '2398', kind: 'lift', area: 'folgarida-marilleva', ref: '10', name: 'Malghet Aut 2', sourceType: 'Ski lift' }],
    mappedSectionsOnly: true,
    feature: {
      kind: 'lift', name: 'Malghet Aut 2', liftName: 'Malghet Aut - 2', liftType: 'platter',
      line: MALGHET_AUT_2, download: false,
      sharedStationsWith: { name: 'Malghet Aut - 1', line: MALGHET_AUT_1 },
    },
  },
  {
    // OSM way 168515230 v7: Spinale II (alt_name Spinale 2), chair_lift, ref 38.
    // Both stations match the shipped lift; the operator's 18 Nov 2026 row calls it Fevri.
    sourceId: 'madonna:lift:2229',
    rows: [
      { sourceId: '2229', kind: 'lift', area: 'madonna', ref: '38', name: 'Fevri', sourceType: 'Seggiovia' },
    ],
    feature: {
      kind: 'lift',
      name: 'Fevri',
      liftName: 'Spinale II',
      liftType: 'chair_lift',
      download: false,
      line: [
        [10.8353843, 46.2257034],
        [10.8474267, 46.2231646],
      ],
    },
  },
];
