import type { MadonnaRow } from './madonnaStatus.ts';
import type { ReviewedFeature } from './reviewedFeatures.ts';
import type { ReviewedGradeFloor } from './reviewedPisteGrades.ts';
import type { ReviewedPartialAccess, ReviewedSharedPiste, ReviewedSkiOut } from './reviewedSharedPistes.ts';
import { MADONNA_PISTE_REVIEW, MONTAGNOLI_WAY } from './madonnaPisteReview.ts';
import { MADONNA_LIFT_REVIEW } from './madonnaLiftReview.ts';

export type MadonnaSourceIdentity = Pick<MadonnaRow, 'sourceId' | 'kind' | 'area' | 'ref' | 'name' | 'sourceType'>;
export type MadonnaStaticHold = 'activity' | 'identity' | 'extent' | 'unmapped' | 'grade';

export interface MadonnaReviewedMapping {
  /** Registry service identity, not an edge id or a promise of source-id permanence. */
  sourceId: string;
  rows: readonly MadonnaSourceIdentity[];
  feature: ReviewedFeature;
  minimumGrade?: ReviewedGradeFloor['minimumGrade'];
  /** Applies a reported restriction to verified segments without implying end-to-end coverage. */
  mappedSectionsOnly?: true;
  partialOpening?: { note: string; junction: readonly [number, number]; exitRef: string; exitWay: number; lowerWay: number };
  reportedRunOut?: { note: string; joinsFrom: string; junction: readonly [number, number]; end: readonly [number, number] };
  inferredSkiOut?: ReviewedSkiOut;
  partialAccess?: ReviewedPartialAccess;
  sharedPiste?: ReviewedSharedPiste;
}

export interface MadonnaHeldMapping extends MadonnaSourceIdentity {
  reason: MadonnaStaticHold;
  why: string;
}

/**
 * Explicit 19 Nov local-trial review of the 18 Nov 169-row capture and 8 Sep shipped graph.
 * The initial review covered 53 lifts and 55 pistes; later reconciliations are imported here.
 * The two parallel Malghet Aut platters share both merged nodes. They require two distinct
 * guarded alignments and still count as mapped-layout coverage, not verified new geometry.
 * Holds cover every other captured row, including length/fragmentation, parenthesized labels
 * and unnumbered stubs. A candidate or a length ratio never promotes itself at runtime.
 *
 * The generated constants contain only reviewed identities, decisions and horizontal reference
 * geometry, reduced within 2 m. No statuses, clocks, DEM anchors or graph edge/node ids.
 */
// BEGIN GENERATED REVIEW DATA
export const MADONNA_REVIEWED_MAPPINGS: readonly MadonnaReviewedMapping[] = [
  ...MADONNA_LIFT_REVIEW,
  ...MADONNA_PISTE_REVIEW,
  {
    "sourceId": "madonna:lift:2236",
    "rows": [
      {
        "sourceId": "2236",
        "kind": "lift",
        "area": "madonna",
        "ref": "45",
        "name": "Groste' 1",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Groste' 1",
      "liftName": "Grostè 1 express",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8361424, 46.2367332],
        [10.8432709, 46.2348653],
        [10.8445528, 46.2345676],
        [10.847076, 46.2338682],
        [10.8559106, 46.231553],
        [10.8579231, 46.2310695],
        [10.861836, 46.2300148],
        [10.8625947, 46.2298359],
        [10.8637875, 46.2294888],
        [10.8761385, 46.2262519]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2237",
    "rows": [
      {
        "sourceId": "2237",
        "kind": "lift",
        "area": "madonna",
        "ref": "46",
        "name": "Groste' 2",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Groste' 2",
      "liftName": "Grostè 2 express",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8761385, 46.2262519],
        [10.9008836, 46.2151075]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2238",
    "rows": [
      {
        "sourceId": "2238",
        "kind": "lift",
        "area": "madonna",
        "ref": "47",
        "name": "Groste'",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Groste'",
      "liftName": "Grostè",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8885843, 46.2189043],
        [10.8976406, 46.2137083],
        [10.898802, 46.2129593],
        [10.900514, 46.2119681],
        [10.9021054, 46.2111328]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2218",
    "rows": [
      {
        "sourceId": "2218",
        "kind": "lift",
        "area": "madonna",
        "ref": "31",
        "name": "Pradalago",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Pradalago",
      "liftName": "Pradalago",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8255668, 46.2339822],
        [10.8225506, 46.2371274],
        [10.8129909, 46.2472386]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2220",
    "rows": [
      {
        "sourceId": "2220",
        "kind": "lift",
        "area": "madonna",
        "ref": "32",
        "name": "Fortini",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Fortini",
      "liftName": "Fortini Express",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8363083, 46.2357891],
        [10.8338379, 46.2373327],
        [10.8219616, 46.2449832],
        [10.8194743, 46.2464666],
        [10.8159959, 46.2488258],
        [10.8132099, 46.2505319]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2222",
    "rows": [
      {
        "sourceId": "2222",
        "kind": "lift",
        "area": "madonna",
        "ref": "33",
        "name": "Larici",
        "sourceType": "Ski lift"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Larici",
      "liftName": "Larici",
      "liftType": "platter",
      "download": false,
      "line": [
        [10.8259729, 46.2494454],
        [10.8212127, 46.2499514]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2225",
    "rows": [
      {
        "sourceId": "2225",
        "kind": "lift",
        "area": "madonna",
        "ref": "34",
        "name": "Zeledria",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Zeledria",
      "liftName": "Zeledria",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8259066, 46.2512038],
        [10.814546, 46.2508222]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2227",
    "rows": [
      {
        "sourceId": "2227",
        "kind": "lift",
        "area": "madonna",
        "ref": "35",
        "name": "Genziana",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Genziana",
      "liftName": "Genziana Express",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8299471, 46.2641745],
        [10.8135108, 46.2564049]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2241",
    "rows": [
      {
        "sourceId": "2241",
        "kind": "lift",
        "area": "madonna",
        "ref": "37",
        "name": "Spinale",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Spinale",
      "liftName": "Spinale Express",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8294225, 46.228409],
        [10.8477798, 46.2232375]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2231",
    "rows": [
      {
        "sourceId": "2231",
        "kind": "lift",
        "area": "madonna",
        "ref": "39",
        "name": "Nube d'Argento",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Nube d'Argento",
      "liftName": "Nube d'Argento",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8431835, 46.2410405],
        [10.8449998, 46.2345176],
        [10.8454092, 46.2334042]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2233",
    "rows": [
      {
        "sourceId": "2233",
        "kind": "lift",
        "area": "madonna",
        "ref": "40",
        "name": "Nube d'Oro",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Nube d'Oro",
      "liftName": "Nube d'Oro",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8474787, 46.2351568],
        [10.8482863, 46.2232158]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2235",
    "rows": [
      {
        "sourceId": "2235",
        "kind": "lift",
        "area": "madonna",
        "ref": "41",
        "name": "Boch",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Boch",
      "liftName": "Boch",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8622894, 46.2251222],
        [10.8536513, 46.2241327]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2239",
    "rows": [
      {
        "sourceId": "2239",
        "kind": "lift",
        "area": "madonna",
        "ref": "48",
        "name": "Rododendro",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Rododendro",
      "liftName": "Rododendro express",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8657471, 46.2287969],
        [10.8899182, 46.2170658]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2242",
    "rows": [
      {
        "sourceId": "2242",
        "kind": "lift",
        "area": "madonna",
        "ref": "49",
        "name": "Vagliana",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Vagliana",
      "liftName": "Vagliana",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8663184, 46.2290121],
        [10.8683017, 46.2358979]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2211",
    "rows": [
      {
        "sourceId": "2211",
        "kind": "lift",
        "area": "madonna",
        "ref": "55",
        "name": "5 Laghi",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "5 Laghi",
      "liftName": "5 Laghi",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8258606, 46.2303127],
        [10.8012265, 46.2262133]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2214",
    "rows": [
      {
        "sourceId": "2214",
        "kind": "lift",
        "area": "madonna",
        "ref": "56",
        "name": "Miramonti",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Miramonti",
      "liftName": "Miramonti",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.824177250000002, 46.232592],
        [10.8241337, 46.2326153],
        [10.8212893, 46.232341],
        [10.8189345, 46.2320731]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2216",
    "rows": [
      {
        "sourceId": "2216",
        "kind": "lift",
        "area": "madonna",
        "ref": "57",
        "name": "Patascoss",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Patascoss",
      "liftName": "Patascoss",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8186206, 46.2297486],
        [10.7963122, 46.2289293]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2240",
    "rows": [
      {
        "sourceId": "2240",
        "kind": "lift",
        "area": "madonna",
        "ref": "58",
        "name": "Pancugolo",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Pancugolo",
      "liftName": "Pancugolo",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8092562, 46.2306329],
        [10.8049243, 46.2320651]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:8351",
    "rows": [
      {
        "sourceId": "8351",
        "kind": "lift",
        "area": "madonna",
        "ref": "72",
        "name": "Pinzolo Campiglio express III Colarin-Patascoss",
        "sourceType": "Cabinovia"
      },
      {
        "sourceId": "2388",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "72",
        "name": "Pinzolo Campiglio express III Colarin-Patascoss",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Pinzolo Campiglio express III Colarin-Patascoss",
      "liftName": "Colarin-Patascoss - Pinzolo Campiglio express III",
      "liftWayId": 223679392,
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.82188825, 46.218791100000004],
        [10.8201939, 46.2210903],
        [10.8151423, 46.2281236]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2384",
    "rows": [
      {
        "sourceId": "2384",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "60",
        "name": "Tulot - Malga Cioca",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Tulot - Malga Cioca",
      "liftName": "Tulot - Malga Cioca",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.7708217, 46.1762952],
        [10.8003177, 46.173686950000004]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2375",
    "rows": [
      {
        "sourceId": "2375",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "61",
        "name": "Pinzolo - Pra Rodont",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Pinzolo - Pra Rodont",
      "liftName": "Pinzolo - Prà Rodont",
      "liftWayId": 27242879,
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.7657124, 46.1635157],
        [10.7833546, 46.1666449],
        [10.7852193, 46.1669914],
        [10.78622, 46.1671817]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2376",
    "rows": [
      {
        "sourceId": "2376",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "62",
        "name": "Pra' Rodont - Doss del Sabion",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Pra' Rodont - Doss del Sabion",
      "liftName": "Prà Rodont - Doss del Sabion",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.7853747, 46.1674319],
        [10.8063032, 46.1673608]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2386",
    "rows": [
      {
        "sourceId": "2386",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "63",
        "name": "Tapis Roulant Biancaneve",
        "sourceType": "Tapis roulant"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Tapis Roulant Biancaneve",
      "liftName": "Biancaneve",
      "liftType": "magic_carpet",
      "download": false,
      "line": [
        [10.786818, 46.1656742],
        [10.7869275, 46.16648],
        [10.78688315, 46.1664836]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2381",
    "rows": [
      {
        "sourceId": "2381",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "63",
        "name": "Tapis Roulant - Fiocco di neve",
        "sourceType": "Tapis roulant"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Tapis Roulant - Fiocco di neve",
      "liftName": "Fiocco di neve",
      "liftType": "magic_carpet",
      "download": false,
      "line": [
        [10.7859086, 46.1688027],
        [10.7855427, 46.1677103]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2378",
    "rows": [
      {
        "sourceId": "2378",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "64",
        "name": "Fossadei - Malga Cioca",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Fossadei - Malga Cioca",
      "liftName": "Fossadei - Malga Cioca",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.7867805, 46.1690937],
        [10.7980778, 46.1705428]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2379",
    "rows": [
      {
        "sourceId": "2379",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "65",
        "name": "Malga Cioca - Zapel",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Malga Cioca - Zapel",
      "liftName": "Malga Cioca - Zapel",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.7965175, 46.1770278],
        [10.7997445, 46.176166],
        [10.8024909, 46.1753775],
        [10.8068144, 46.1741986],
        [10.80799, 46.1739058]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2380",
    "rows": [
      {
        "sourceId": "2380",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "66",
        "name": "Grual - Zapel",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Grual - Zapel",
      "liftName": "Grual - Zapel",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8125521, 46.1725841],
        [10.811477, 46.1729098],
        [10.8084649, 46.1737338],
        [10.80799, 46.1739058]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2377",
    "rows": [
      {
        "sourceId": "2377",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "67",
        "name": "Malga Grual - Doss del Sabion",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Malga Grual - Doss del Sabion",
      "liftName": "Malga Grual - Doss del Sabion",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.81383, 46.1779871],
        [10.8065358, 46.167552]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2382",
    "rows": [
      {
        "sourceId": "2382",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "68",
        "name": "Grual - Monte Grual",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Grual - Monte Grual",
      "liftName": "Grual - Monte Grual",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8135217, 46.1729955],
        [10.817199, 46.175078]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2383",
    "rows": [
      {
        "sourceId": "2383",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "69",
        "name": "Puza dai Fo' - Monte Grual",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Puza dai Fo' - Monte Grual",
      "liftName": "Puza dai Fò - Monte Grual",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8164226, 46.1874665],
        [10.8170948, 46.1753713]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2385",
    "rows": [
      {
        "sourceId": "2385",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "70",
        "name": "Pinzolo Campiglio express I Puza dai Fo-Plaza",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Pinzolo Campiglio express I Puza dai Fo-Plaza",
      "liftName": "Plaza-Puza dai Fò - Pinzolo Campiglio express I",
      "liftWayId": 242496883,
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.819759000000001, 46.1977254],
        [10.8185355, 46.1932247],
        [10.8170483, 46.1877007]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2387",
    "rows": [
      {
        "sourceId": "2387",
        "kind": "lift",
        "area": "pinzolo",
        "ref": "71",
        "name": "Pinzolo Campiglio express II Plaza-Colarin",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Pinzolo Campiglio express II Plaza-Colarin",
      "liftName": "Colarin-Plaza - Pinzolo Campiglio express II",
      "liftWayId": 223679396,
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.819759000000001, 46.1977254],
        [10.8213814, 46.2142116],
        [10.82188825, 46.218791100000004]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2389",
    "rows": [
      {
        "sourceId": "2389",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "1",
        "name": "Folgarida",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Folgarida",
      "liftName": "Folgarida",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.858904, 46.3033098],
        [10.8577238, 46.3012906],
        [10.8561502, 46.298794],
        [10.8512062, 46.2906484]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2390",
    "rows": [
      {
        "sourceId": "2390",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "2",
        "name": "Belvedere",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Belvedere",
      "liftName": "Belvedere",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.866966900000001, 46.2988296],
        [10.8669212, 46.2988473],
        [10.864157, 46.2973306],
        [10.8559947, 46.2929782],
        [10.8545502, 46.2921494],
        [10.8525947, 46.2911036],
        [10.8520709, 46.2908851],
        [10.8516932, 46.2906726]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2391",
    "rows": [
      {
        "sourceId": "2391",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "3",
        "name": "Spolverino",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Spolverino",
      "liftName": "Spolverino",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.851601800000001, 46.2899768],
        [10.851646, 46.2899324],
        [10.837608, 46.2855707]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2392",
    "rows": [
      {
        "sourceId": "2392",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "4",
        "name": "Brenzi",
        "sourceType": "Seggiovia 6"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Brenzi",
      "liftName": "Brenzi",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8465721, 46.2874362],
        [10.8377514, 46.2853391]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2393",
    "rows": [
      {
        "sourceId": "2393",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "5",
        "name": "Vigo",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Vigo",
      "liftName": "Vigo",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8377162, 46.2788192],
        [10.8277465, 46.2755425],
        [10.827708999999999, 46.275508599999995]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2394",
    "rows": [
      {
        "sourceId": "2394",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "6",
        "name": "Malghette",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Malghette",
      "liftName": "Malghette",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8305223, 46.2641996],
        [10.8273718, 46.2746903]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2395",
    "rows": [
      {
        "sourceId": "2395",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "7",
        "name": "Orso Bruno",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Orso Bruno",
      "liftName": "Orso Bruno",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8193466, 46.2870475],
        [10.8219152, 46.2830945],
        [10.8269501, 46.2751667]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2396",
    "rows": [
      {
        "sourceId": "2396",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "8",
        "name": "Bamby",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Bamby",
      "liftName": "Bamby",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.851601800000001, 46.2899768],
        [10.8515576, 46.2900212],
        [10.8472961, 46.2886761]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2360",
    "rows": [
      {
        "sourceId": "2360",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "12",
        "name": "Marilleva 900",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Marilleva 900",
      "liftName": "Marilleva 900",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8125409, 46.3140473],
        [10.8097624, 46.3013875]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2361",
    "rows": [
      {
        "sourceId": "2361",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "13",
        "name": "Ometto",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Ometto",
      "liftName": "Ometto",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8185989, 46.2878661],
        [10.8189744, 46.2743005]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2362",
    "rows": [
      {
        "sourceId": "2362",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "14",
        "name": "Albare'",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Albare'",
      "liftName": "Albaré",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8117047, 46.3044109],
        [10.8119064, 46.3030098],
        [10.8119701, 46.3021564]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2363",
    "rows": [
      {
        "sourceId": "2363",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "15",
        "name": "Biancaneve",
        "sourceType": "Ski lift"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Biancaneve",
      "liftName": "Biancaneve",
      "liftType": "platter",
      "download": false,
      "line": [
        [10.8083033, 46.3014682],
        [10.8093756, 46.2989056]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2364",
    "rows": [
      {
        "sourceId": "2364",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "16",
        "name": "Marilleva",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Marilleva",
      "liftName": "Marilleva",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8118601, 46.3014316],
        [10.8129835, 46.2902393]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2365",
    "rows": [
      {
        "sourceId": "2365",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "18",
        "name": "Doss della Pesa",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Doss della Pesa",
      "liftName": "Doss della Pesa",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8201861, 46.2896764],
        [10.8168788, 46.2831848],
        [10.81528655, 46.279961549999996]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2366",
    "rows": [
      {
        "sourceId": "2366",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "19",
        "name": "Doss della Pesa",
        "sourceType": "Ski lift"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Doss della Pesa",
      "liftName": "Doss della Pesa",
      "liftType": "platter",
      "download": false,
      "line": [
        [10.8170281, 46.2831889],
        [10.8156352, 46.280338]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2367",
    "rows": [
      {
        "sourceId": "2367",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "20",
        "name": "Panciana",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Panciana",
      "liftName": "Panciana",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8120985, 46.3019523],
        [10.8130612, 46.3003819],
        [10.8134121, 46.2996327],
        [10.8143408, 46.2978781],
        [10.820865, 46.286022]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2368",
    "rows": [
      {
        "sourceId": "2368",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "21",
        "name": "Sghirlat",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Sghirlat",
      "liftName": "Sghirlat",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8222017, 46.2864658],
        [10.8250601, 46.2825862]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2369",
    "rows": [
      {
        "sourceId": "2369",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "22",
        "name": "Mastellina",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Mastellina",
      "liftName": "Mastellina",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.83268, 46.2877115],
        [10.8318568, 46.2798213]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2370",
    "rows": [
      {
        "sourceId": "2370",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "23",
        "name": "Bassetta",
        "sourceType": "Seggiovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Bassetta",
      "liftName": "Bassetta",
      "liftType": "chair_lift",
      "download": false,
      "line": [
        [10.8374626, 46.2798575],
        [10.837216, 46.2848839]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2372",
    "rows": [
      {
        "sourceId": "2372",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "25",
        "name": "Daolasa 1",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Daolasa 1",
      "liftName": "Daolasa 1",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8362018, 46.3191792],
        [10.8363146, 46.3167396],
        [10.8366448, 46.3045488],
        [10.8367528, 46.3030373]
      ]
    }
  },
  {
    "sourceId": "madonna:lift:2373",
    "rows": [
      {
        "sourceId": "2373",
        "kind": "lift",
        "area": "folgarida-marilleva",
        "ref": "26",
        "name": "Daolasa 2",
        "sourceType": "Cabinovia"
      }
    ],
    "feature": {
      "kind": "lift",
      "name": "Daolasa 2",
      "liftName": "Daolasa 2",
      "liftType": "gondola",
      "download": true,
      "line": [
        [10.8367528, 46.3030373],
        [10.8358562, 46.2983846],
        [10.8353536, 46.2962696],
        [10.8343278, 46.2907229],
        [10.83233465, 46.280652149999995]
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2265",
    "rows": [
      {
        "sourceId": "2265",
        "kind": "piste",
        "area": "madonna",
        "ref": "60",
        "name": "Graffer",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "60",
      "pisteName": "Graffer",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 329126626,
          "line": [
            [10.9021054, 46.2111328],
            [10.9022824, 46.2110292],
            [10.9024099, 46.2110626],
            [10.9024622, 46.2111415],
            [10.9024684, 46.211312],
            [10.9023184, 46.2120512],
            [10.9015051, 46.2139018],
            [10.9012276, 46.2141741],
            [10.9002193, 46.2144542],
            [10.8998653, 46.2145114],
            [10.8983744, 46.2148517],
            [10.8975255, 46.2151463],
            [10.895655, 46.2160961],
            [10.8948304, 46.2166995],
            [10.8943297, 46.2169851],
            [10.8938348, 46.2172096],
            [10.8930087, 46.2178555],
            [10.8922977, 46.2182798],
            [10.8919157, 46.2184104],
            [10.8915831, 46.2184846],
            [10.8901066, 46.2187333],
            [10.8893997, 46.2187906],
            [10.8889344, 46.2190073],
            [10.8884785, 46.2195619],
            [10.887938, 46.2204425],
            [10.887537, 46.2209473],
            [10.8869281, 46.2215281],
            [10.8859944, 46.2221714],
            [10.8847016, 46.2229748],
            [10.8841118, 46.2231973],
            [10.8825991, 46.2235026],
            [10.8821095, 46.2236315],
            [10.880649, 46.2241966],
            [10.8780742, 46.2250075],
            [10.8765306, 46.2254566],
            [10.8759281, 46.2255413],
            [10.8744813, 46.2256125],
            [10.8730061, 46.2255419],
            [10.872205, 46.2256106],
            [10.8714397, 46.225773],
            [10.8708402, 46.2260077],
            [10.8697969, 46.2262137],
            [10.8690733, 46.2262392],
            [10.8680226, 46.2259882],
            [10.8670761, 46.2258035],
            [10.8657538, 46.2259414],
            [10.8654182, 46.225939],
            [10.86344, 46.2254742],
            [10.8629086, 46.2254031],
            [10.8625093, 46.2252998],
            [10.8622894, 46.2251222],
            [10.862115, 46.2253341],
            [10.8621786, 46.225576],
            [10.8623618, 46.22585],
            [10.862512, 46.2261988],
            [10.862627, 46.2263448],
            [10.8628231, 46.226466],
            [10.863322, 46.2266256],
            [10.8637619, 46.226852],
            [10.8641857, 46.2273753],
            [10.8643171, 46.2274513],
            [10.8646386, 46.2275565],
            [10.8651379, 46.2278744],
            [10.8654544, 46.228034],
            [10.8656797, 46.2282696],
            [10.865851, 46.2283692],
            [10.8663822, 46.2284916],
            [10.8664897, 46.2285424],
            [10.8665997, 46.2286574],
            [10.8665863, 46.2287502],
            [10.8664807, 46.2288303],
            [10.8662577, 46.2289209],
            [10.8660412, 46.2289558],
            [10.8659211, 46.2289153],
            [10.8657535, 46.2289116],
            [10.8656609, 46.2288467],
            [10.8657471, 46.2287969]
          ]
        },
        {
          "id": 395878128,
          "line": [
            [10.8899182, 46.2170658],
            [10.8901286, 46.2170416],
            [10.890323, 46.2177814],
            [10.8898648, 46.2181168],
            [10.8896093, 46.2184011],
            [10.8893997, 46.2187906],
            [10.8885214, 46.2192084],
            [10.8884034, 46.2191731],
            [10.8883846, 46.2191026],
            [10.8884248, 46.2190117],
            [10.8885843, 46.2189043]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2263",
    "reportedRunOut": {
      "note": "aperto solo il tratto finale",
      "joinsFrom": "madonna:piste:2264",
      "junction": [10.826892, 46.2601029],
      "end": [10.830792, 46.263874]
    },
    "rows": [
      {
        "sourceId": "2263",
        "kind": "piste",
        "area": "madonna",
        "ref": "45",
        "name": "Genziana",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "45",
      "pisteName": "Genziana",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 107050432,
          "line": [
            [10.8135108, 46.2564049],
            [10.8134785, 46.2562919],
            [10.8136797, 46.2562214],
            [10.8138835, 46.2562066],
            [10.8143692, 46.2563217],
            [10.8152466, 46.256844],
            [10.8158952, 46.2575901],
            [10.816555, 46.2580537],
            [10.8168071, 46.258139],
            [10.8173865, 46.2580129],
            [10.8179337, 46.2577533],
            [10.8185245, 46.257647],
            [10.8193164, 46.2579453],
            [10.8215917, 46.2591819],
            [10.823446, 46.2595288],
            [10.82453, 46.2595702],
            [10.8253586, 46.2596837],
            [10.826892, 46.2601029],
            [10.8274782, 46.2606614],
            [10.8275078, 46.2607313],
            [10.8274904, 46.2609418],
            [10.8275975, 46.2610556],
            [10.8278986, 46.2611827],
            [10.8283425, 46.2612867],
            [10.8286647, 46.2615478],
            [10.8289078, 46.2619118],
            [10.8294899, 46.2623255],
            [10.8297968, 46.2625898],
            [10.8303341, 46.2633585],
            [10.830792, 46.263874]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2264",
    "rows": [
      {
        "sourceId": "2264",
        "kind": "piste",
        "area": "madonna",
        "ref": "46",
        "name": "Genziana bassa",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "46",
      "pisteName": "Genziana bassa",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 395885488,
          "line": [
            [10.8203365, 46.2529915],
            [10.8219999, 46.2528609],
            [10.8224038, 46.2528781],
            [10.822759, 46.2530037],
            [10.8231192, 46.2532348],
            [10.8234952, 46.2537209],
            [10.8235956, 46.2539351],
            [10.8237495, 46.2545976],
            [10.8239034, 46.2574619],
            [10.8245392, 46.2581244],
            [10.8249273, 46.2584255],
            [10.8255764, 46.2588338],
            [10.8259847, 46.2591951],
            [10.8263795, 46.2594896],
            [10.8266806, 46.2597974],
            [10.826892, 46.2601029]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2262",
    "rows": [
      {
        "sourceId": "2262",
        "kind": "piste",
        "area": "madonna",
        "ref": "47",
        "name": "Variante Genziana",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "47",
      "pisteName": "Variante Genziana",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 395885496,
          "line": [
            [10.8185245, 46.257647],
            [10.8190543, 46.2573607],
            [10.8195726, 46.256859],
            [10.8202352, 46.2566132],
            [10.8213921, 46.2564133],
            [10.8223476, 46.2564245],
            [10.8233443, 46.2566042],
            [10.8238526, 46.256861]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2261",
    "inferredSkiOut": {
      "ownerSourceId": "madonna:piste:2263",
      "liftSourceId": "madonna:lift:2227",
      "branchAt": [10.8152466, 46.256844],
      "ownerPartialNote": "aperto solo il tratto finale"
    },
    "rows": [
      {
        "sourceId": "2261",
        "kind": "piste",
        "area": "madonna",
        "ref": "48",
        "name": "Fiocco di neve",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "48",
      "pisteName": "Fiocco di neve",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 42690042,
          "line": [
            [10.8152466, 46.256844],
            [10.8159918, 46.2567556],
            [10.8164916, 46.2565533],
            [10.8166167, 46.2564254],
            [10.8167133, 46.2557467],
            [10.8168313, 46.2554722],
            [10.8170176, 46.2551583],
            [10.817475, 46.2546325],
            [10.8178773, 46.2542964],
            [10.8182783, 46.2541521],
            [10.8190628, 46.2536829],
            [10.8203365, 46.2529915],
            [10.8209963, 46.2527308],
            [10.821688, 46.25251],
            [10.8225712, 46.2523371],
            [10.8228798, 46.2523518],
            [10.823529, 46.2521605],
            [10.8241728, 46.2518845],
            [10.8248006, 46.2517153],
            [10.8250666, 46.2515865],
            [10.825487, 46.2514467],
            [10.8263752, 46.2514284],
            [10.8262888, 46.2512602],
            [10.8261439, 46.2512157],
            [10.8259066, 46.2512038]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2260",
    "rows": [
      {
        "sourceId": "2260",
        "kind": "piste",
        "area": "madonna",
        "ref": "49",
        "name": "Zeledria",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "49",
      "pisteName": "Zeledria",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 47296788,
          "line": [
            [10.813313, 46.2507139],
            [10.8135774, 46.2509839],
            [10.8142446, 46.251423],
            [10.8144101, 46.2514761],
            [10.8154311, 46.2515861],
            [10.8158996, 46.2517066],
            [10.8167628, 46.2520196],
            [10.8170392, 46.2520531],
            [10.8174522, 46.2520412],
            [10.8177245, 46.2520652],
            [10.8179072, 46.2521148],
            [10.819781, 46.2528577],
            [10.8203365, 46.2529915],
            [10.8219999, 46.2528609],
            [10.8224038, 46.2528781],
            [10.8239006, 46.2530365],
            [10.8248591, 46.2532281],
            [10.8253527, 46.2532652],
            [10.8257174, 46.2530278],
            [10.8258569, 46.2524417],
            [10.8262586, 46.2518902],
            [10.8263752, 46.2514284],
            [10.8262888, 46.2512602],
            [10.8261439, 46.2512157],
            [10.8259066, 46.2512038]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2259",
    "rows": [
      {
        "sourceId": "2259",
        "kind": "piste",
        "area": "madonna",
        "ref": "51",
        "name": "Larici",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "51",
      "pisteName": "Larici",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 395885470,
          "line": [
            [10.8212127, 46.2499514],
            [10.8235869, 46.249998],
            [10.8241524, 46.2498269],
            [10.8248593, 46.2497658],
            [10.8259729, 46.2494454],
            [10.8253645, 46.2489686],
            [10.8251895, 46.248504]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2276",
    "rows": [
      {
        "sourceId": "2276",
        "kind": "piste",
        "area": "madonna",
        "ref": "52",
        "name": "Pradalago provetti",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "52",
      "pisteName": "Pradalago provetti",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 395885476,
          "line": [
            [10.8212127, 46.2499514],
            [10.8218614, 46.2496353],
            [10.8237457, 46.2494428],
            [10.8250814, 46.2485969],
            [10.8264976, 46.2473801],
            [10.8273291, 46.2465268],
            [10.8275521, 46.2462355],
            [10.8276349, 46.2457181],
            [10.8279407, 46.245362],
            [10.8285576, 46.2450949],
            [10.8287591, 46.2447813],
            [10.8294705, 46.2428922],
            [10.8300082, 46.2424226],
            [10.8307576, 46.2416585]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2275",
    "rows": [
      {
        "sourceId": "2275",
        "kind": "piste",
        "area": "madonna",
        "ref": "53",
        "name": "Pradalago diretta",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "53",
      "pisteName": "Pradalago diretta",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 27109443,
          "line": [
            [10.8197145, 46.249608],
            [10.8206868, 46.2487363],
            [10.8222661, 46.2472214],
            [10.8225562, 46.2463994],
            [10.8227885, 46.2459536],
            [10.8229709, 46.2458349],
            [10.8238345, 46.245481],
            [10.8241725, 46.2452524],
            [10.8245223, 46.2446268],
            [10.8249849, 46.2440821],
            [10.8253473, 46.2438686],
            [10.8256779, 46.2438018],
            [10.826714, 46.2439983],
            [10.8272356, 46.2440207],
            [10.8275894, 46.2439785],
            [10.8280671, 46.2437759],
            [10.8294705, 46.2428922]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2291",
    "rows": [
      {
        "sourceId": "2291",
        "kind": "piste",
        "area": "madonna",
        "ref": "54",
        "name": "Malga Zeledria - Fortini",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "54",
      "pisteName": "Malga Zeledria - Fortini",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 47296787,
          "line": [
            [10.8318249, 46.2468664],
            [10.8323747, 46.2464544],
            [10.8327073, 46.246076],
            [10.8332125, 46.2452318],
            [10.8336523, 46.2448979],
            [10.8343927, 46.2444713],
            [10.8348487, 46.2441337],
            [10.835486, 46.2441135],
            [10.8367038, 46.2443435],
            [10.8368442, 46.2443414],
            [10.8369076, 46.2442915],
            [10.8369344, 46.2437536],
            [10.836854, 46.2434494],
            [10.836635, 46.2428759],
            [10.8364097, 46.2425198],
            [10.835782, 46.2410506],
            [10.8355487, 46.2397844],
            [10.8354065, 46.2393513],
            [10.835073, 46.2386447],
            [10.8349338, 46.2380793],
            [10.8348783, 46.2375277],
            [10.8345539, 46.2370885]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2266",
    "rows": [
      {
        "sourceId": "2266",
        "kind": "piste",
        "area": "madonna",
        "ref": "61",
        "name": "Corna rossa",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "61",
      "pisteName": "Corna Rossa",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 42447772,
          "line": [
            [10.9021054, 46.2111328],
            [10.9022543, 46.2109011],
            [10.9021322, 46.2108194],
            [10.9019835, 46.2108524],
            [10.901544, 46.2111212],
            [10.8986532, 46.2125851],
            [10.8953965, 46.2143966],
            [10.8946998, 46.2149138],
            [10.8940327, 46.2152928],
            [10.8928907, 46.2156061],
            [10.8916153, 46.2159086],
            [10.8910708, 46.2161069],
            [10.8908187, 46.2163272],
            [10.8906049, 46.2166658],
            [10.8899182, 46.2170658]
          ]
        },
        {
          "id": 573304986,
          "line": [
            [10.8906049, 46.2166658],
            [10.890323, 46.2177814]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2277",
    "rows": [
      {
        "sourceId": "2277",
        "kind": "piste",
        "area": "madonna",
        "ref": "63",
        "name": "Cima Groste'",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "63",
      "pisteName": "Cima Grostè",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 329126625,
          "line": [
            [10.9024684, 46.211312],
            [10.8985274, 46.2137434],
            [10.8964675, 46.2148867],
            [10.8950942, 46.2158221],
            [10.8930557, 46.2171138],
            [10.8913606, 46.2178265],
            [10.8893997, 46.2187906]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2278",
    "rows": [
      {
        "sourceId": "2278",
        "kind": "piste",
        "area": "madonna",
        "ref": "64",
        "name": "Lame",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "64",
      "pisteName": "Lame",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 260621236,
          "line": [
            [10.8744813, 46.2256125],
            [10.8733387, 46.2259057],
            [10.872827, 46.2261279],
            [10.871771, 46.2267925],
            [10.8704581, 46.2280618],
            [10.8697283, 46.2288221],
            [10.869298, 46.2289747],
            [10.8687959, 46.2296111],
            [10.8684504, 46.2297652],
            [10.8680889, 46.2298221],
            [10.8676779, 46.2297874],
            [10.8672496, 46.2296825],
            [10.8670235, 46.2295759],
            [10.8667338, 46.2293804],
            [10.8664807, 46.2288303]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2279",
    "rows": [
      {
        "sourceId": "2279",
        "kind": "piste",
        "area": "madonna",
        "ref": "65",
        "name": "Vagliana",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "65",
      "pisteName": "Vagliana",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 329122981,
          "line": [
            [10.8683017, 46.2358979],
            [10.8684288, 46.2359442],
            [10.8686318, 46.2358671],
            [10.8687548, 46.2357321],
            [10.8692084, 46.235524],
            [10.8692899, 46.235401],
            [10.8692769, 46.2352653],
            [10.8692276, 46.2351121],
            [10.8690242, 46.2349193],
            [10.8688115, 46.2348611],
            [10.8680302, 46.2347548],
            [10.867815, 46.2346305],
            [10.8676641, 46.2344654],
            [10.8675581, 46.2339905],
            [10.8676546, 46.2331184],
            [10.8677217, 46.2328568],
            [10.8677459, 46.232328],
            [10.867162, 46.2309317],
            [10.8669268, 46.2299769],
            [10.8667338, 46.2293804],
            [10.8664807, 46.2288303],
            [10.8663489, 46.22892],
            [10.8663184, 46.2290121]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2280",
    "rows": [
      {
        "sourceId": "2280",
        "kind": "piste",
        "area": "madonna",
        "ref": "66",
        "name": "Pozza vecia",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "66",
      "pisteName": "Pozza vecia",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 329650898,
          "line": [
            [10.8660412, 46.2289558],
            [10.8655364, 46.229461],
            [10.8653524, 46.2296204],
            [10.8651671, 46.2297166],
            [10.8643439, 46.2297874],
            [10.8639416, 46.2297095],
            [10.8627963, 46.2297076],
            [10.8618629, 46.2298652],
            [10.861007, 46.2302154],
            [10.8605111, 46.2309638],
            [10.8600456, 46.231857],
            [10.8590843, 46.2324454],
            [10.8582271, 46.2334065],
            [10.8573192, 46.2336058],
            [10.8570058, 46.2337414],
            [10.8563612, 46.2341342],
            [10.8558172, 46.2343294],
            [10.8550608, 46.2345112],
            [10.8539966, 46.2349896],
            [10.8523488, 46.2361265],
            [10.8520889, 46.2362552],
            [10.8519521, 46.2362719],
            [10.8516222, 46.2362274],
            [10.8511931, 46.2363702],
            [10.8505198, 46.236489],
            [10.8500736, 46.2368641],
            [10.849691, 46.2371086],
            [10.8489105, 46.2384332],
            [10.848425, 46.2388673],
            [10.8470062, 46.2396755],
            [10.8464012, 46.2398252],
            [10.8443384, 46.2398479],
            [10.8436481, 46.2397122],
            [10.8428983, 46.239243],
            [10.8423498, 46.2390695],
            [10.8419904, 46.2390139],
            [10.8416244, 46.238808],
            [10.8413386, 46.2387375],
            [10.84096, 46.2387375],
            [10.8403232, 46.2388794],
            [10.8385638, 46.2388674],
            [10.8373709, 46.2384184]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2282",
    "rows": [
      {
        "sourceId": "2282",
        "kind": "piste",
        "area": "madonna",
        "ref": "71",
        "name": "Boch",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "71",
      "pisteName": "Boch",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 45791958,
          "line": [
            [10.8497227, 46.2230861],
            [10.8505193, 46.2232653],
            [10.8541405, 46.223302],
            [10.8550876, 46.223241],
            [10.8557028, 46.2230829],
            [10.8559366, 46.2230702],
            [10.8564988, 46.2233227],
            [10.8568364, 46.223601],
            [10.8571261, 46.2241131],
            [10.8572388, 46.2242282],
            [10.8574185, 46.2243231],
            [10.8578664, 46.2243989],
            [10.8584615, 46.2244446],
            [10.8588025, 46.2245149],
            [10.8591968, 46.2247069],
            [10.8597721, 46.2249036],
            [10.8601226, 46.2250731],
            [10.8617641, 46.2251762],
            [10.8622894, 46.2251222]
          ]
        },
        {
          "id": 47405288,
          "line": [
            [10.8536513, 46.2241327],
            [10.8535038, 46.2240101],
            [10.8534877, 46.2238403],
            [10.8536903, 46.2233868],
            [10.8538082, 46.2233347],
            [10.8541405, 46.223302]
          ],
          "connectorOnly": true
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2293",
    "rows": [
      {
        "sourceId": "2293",
        "kind": "piste",
        "area": "madonna",
        "ref": "72",
        "name": "Variante Boch",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "72",
      "pisteName": "Variante Boch",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 395862326,
          "line": [
            [10.8536513, 46.2241327],
            [10.853477, 46.2242561],
            [10.8536713, 46.2243539],
            [10.8542969, 46.2243628],
            [10.8555503, 46.2245403],
            [10.8567803, 46.2248428],
            [10.8596849, 46.225156],
            [10.8601226, 46.2250731]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2283",
    "partialOpening": {
      "note": "Aperta fino al bivio con la pista Fortini (n.77)",
      "junction": [10.8409923, 46.2343314],
      "exitRef": "77",
      "exitWay": 329650900,
      "lowerWay": 107042562
    },
    "rows": [
      {
        "sourceId": "2283",
        "kind": "piste",
        "area": "madonna",
        "ref": "73",
        "name": "Spinale diretta",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "73",
      "pisteName": "Spinale diretta",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 47405274,
          "line": [
            [10.8536513, 46.2241327],
            [10.8526796, 46.2240107],
            [10.8520147, 46.2240829],
            [10.8511993, 46.2243501],
            [10.8500266, 46.2246318]
          ]
        },
        {
          "id": 107042562,
          "line": [
            [10.8409923, 46.2343314],
            [10.8403576, 46.2341078],
            [10.8396062, 46.2339663],
            [10.8390748, 46.2339955],
            [10.8383947, 46.2342233],
            [10.8375535, 46.2346274],
            [10.8367655, 46.2348044],
            [10.8363659, 46.2347428],
            [10.8342463, 46.2338686],
            [10.8318494, 46.2326255]
          ]
        },
        {
          "id": 1595274693,
          "line": [
            [10.8481169, 46.223134],
            [10.8483309, 46.2230657],
            [10.8483982, 46.2230442],
            [10.8485933, 46.2230245],
            [10.8492672, 46.2230146],
            [10.8497227, 46.2230861]
          ]
        },
        {
          "id": 662349293,
          "line": [
            [10.8497227, 46.2230861],
            [10.8501983, 46.2233254],
            [10.8504128, 46.2237708],
            [10.8500266, 46.2246318],
            [10.8491285, 46.2254751],
            [10.848373, 46.2264544],
            [10.8483982, 46.2269559],
            [10.8484195, 46.2272721],
            [10.8502902, 46.2280081],
            [10.8505277, 46.2282363],
            [10.8507263, 46.2284979],
            [10.8507675, 46.2291542],
            [10.850721, 46.2294609],
            [10.8504394, 46.2297336],
            [10.8502364, 46.2298796],
            [10.8495341, 46.2301891],
            [10.8488099, 46.2303452],
            [10.8475315, 46.2312162],
            [10.8469123, 46.2317653],
            [10.8457562, 46.2324796],
            [10.8451554, 46.2331235],
            [10.844855, 46.2333238],
            [10.843535, 46.2340309],
            [10.8427173, 46.2342404],
            [10.8421648, 46.2343368],
            [10.8415961, 46.2343739],
            [10.8409923, 46.2343314]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2284",
    "rows": [
      {
        "sourceId": "2284",
        "kind": "piste",
        "area": "madonna",
        "ref": "74",
        "name": "Nube d'oro",
        "sourceType": "Pista nera"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "74",
      "pisteName": "Nube d'oro",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 329650902,
          "line": [
            [10.8485933, 46.2230245],
            [10.8487643, 46.2230925],
            [10.8488904, 46.2231853],
            [10.8489717, 46.2240582],
            [10.8487146, 46.2253759],
            [10.848373, 46.2264544],
            [10.8484195, 46.2272721],
            [10.8483381, 46.2280763],
            [10.8478939, 46.2293607],
            [10.8472609, 46.2299284],
            [10.846956, 46.2306942],
            [10.8460403, 46.2322837]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2285",
    "rows": [
      {
        "sourceId": "2285",
        "kind": "piste",
        "area": "madonna",
        "ref": "75",
        "name": "Variante Marchi",
        "sourceType": "Pista nera"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "75",
      "pisteName": "Variante marchi",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 329650903,
          "line": [
            [10.8502902, 46.2280081],
            [10.8491501, 46.2285133],
            [10.8485259, 46.2295147],
            [10.8477813, 46.2301437],
            [10.8475292, 46.2305927],
            [10.8475315, 46.2312162]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2288",
    "rows": [
      {
        "sourceId": "2288",
        "kind": "piste",
        "area": "madonna",
        "ref": "78",
        "name": "Skiweg Fortini",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "78",
      "pisteName": "Skiweg Fortini",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 395878129,
          "line": [
            [10.8456377, 46.2378046],
            [10.8443192, 46.2376359],
            [10.8439801, 46.2376615],
            [10.8434769, 46.2378108],
            [10.842633, 46.2381507],
            [10.842312, 46.2383174],
            [10.8407578, 46.2384629],
            [10.8402883, 46.2386559],
            [10.8399814, 46.2386447],
            [10.839194, 46.2385297],
            [10.838128, 46.2383071],
            [10.8378744, 46.238142],
            [10.8375847, 46.237617],
            [10.8374023, 46.2369862],
            [10.8371947, 46.2366792]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2289",
    "rows": [
      {
        "sourceId": "2289",
        "kind": "piste",
        "area": "madonna",
        "ref": "79",
        "name": "Grotte",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "79",
      "pisteName": "Grotte",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 562244357,
          "line": [
            [10.8371947, 46.2366792],
            [10.836234, 46.2363848],
            [10.835736, 46.236114],
            [10.8354136, 46.2360066],
            [10.8348772, 46.2354407],
            [10.8344521, 46.2351254],
            [10.8344454, 46.2349305],
            [10.8343502, 46.2348267],
            [10.8339626, 46.2348044],
            [10.8331954, 46.2345632],
            [10.8331311, 46.2344945],
            [10.833123, 46.2342589],
            [10.8330506, 46.2342014],
            [10.8324283, 46.233834],
            [10.8320072, 46.2336411],
            [10.8318718, 46.2334909],
            [10.8317881, 46.233295],
            [10.8317758, 46.2330901],
            [10.8318409, 46.2329101],
            [10.8318494, 46.2326255],
            [10.8316696, 46.2321938],
            [10.8312716, 46.231491],
            [10.8307359, 46.2311363],
            [10.8306003, 46.2309447],
            [10.8308401, 46.2305031],
            [10.8308244, 46.2301752],
            [10.8304475, 46.2293658],
            [10.830372, 46.2290485],
            [10.8301164, 46.2288678],
            [10.8295345, 46.2286404],
            [10.8294225, 46.228409]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2320",
    "rows": [
      {
        "sourceId": "2320",
        "kind": "piste",
        "area": "madonna",
        "ref": "80",
        "name": "Gendarme",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "80",
      "pisteName": "Gendarme",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 47405293,
          "line": [
            [10.8502364, 46.2298796],
            [10.8505171, 46.2304517],
            [10.8504534, 46.2309658],
            [10.8502317, 46.2312746],
            [10.849826, 46.231505],
            [10.8493969, 46.2320097],
            [10.8494067, 46.232296],
            [10.8497876, 46.2327635],
            [10.8498412, 46.2329787],
            [10.8498037, 46.2331828],
            [10.8495998, 46.2334166],
            [10.8493969, 46.2335237],
            [10.8487201, 46.2337765],
            [10.8481899, 46.2341099],
            [10.847733, 46.2344741],
            [10.8474953, 46.2349617]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2319",
    "rows": [
      {
        "sourceId": "2319",
        "kind": "piste",
        "area": "madonna",
        "ref": "81",
        "name": "Montagnoli",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "81",
      "pisteName": "Montagnoli",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [MONTAGNOLI_WAY]
    }
  },
  {
    "sourceId": "madonna:piste:2269",
    "rows": [
      {
        "sourceId": "2269",
        "kind": "piste",
        "area": "madonna",
        "ref": "88",
        "name": "Fis 3-TRE",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "88",
      "pisteName": "Fis 3 TRE",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 462723807,
          "line": [
            [10.7963122, 46.2289293],
            [10.7961863, 46.2289636],
            [10.7961595, 46.2290193],
            [10.7961675, 46.2290582],
            [10.7962507, 46.2290972],
            [10.7972002, 46.2293996],
            [10.7976887, 46.2295105],
            [10.7981258, 46.229761],
            [10.7986084, 46.2299693],
            [10.79896, 46.2300598],
            [10.7994479, 46.230114],
            [10.7998961, 46.2300894],
            [10.8001614, 46.2300064],
            [10.8003116, 46.2298654],
            [10.8004755, 46.2296367],
            [10.8006067, 46.2292887],
            [10.8009875, 46.229177],
            [10.801253, 46.2291825],
            [10.8017331, 46.2292642],
            [10.8019638, 46.2293273],
            [10.8025807, 46.2295907],
            [10.8028758, 46.2296835],
            [10.803265, 46.2297258],
            [10.8036, 46.2297188],
            [10.8038211, 46.2296659],
            [10.8043579, 46.2294123],
            [10.804866, 46.2287929],
            [10.8053328, 46.228365],
            [10.8063119, 46.2282711],
            [10.8082431, 46.2281523],
            [10.8095735, 46.2282711],
            [10.8111614, 46.2281523],
            [10.8142513, 46.2290133],
            [10.8152824, 46.2292716],
            [10.8172577, 46.2294028],
            [10.8188594, 46.229673]
          ]
        },
        {
          "id": 462723809,
          "line": [
            [10.8006067, 46.2292887],
            [10.8008641, 46.2284849],
            [10.8010655, 46.2280448],
            [10.8021133, 46.2272496]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2295",
    "partialAccess": {
      "note": "tratto finale chiuso",
      "onwardSourceId": "madonna:piste:2308",
      "from": [10.8053328, 46.228365],
      "junction": [10.8101563, 46.2306597]
    },
    "rows": [
      {
        "sourceId": "2295",
        "kind": "piste",
        "area": "madonna",
        "ref": "89",
        "name": "Nambino",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "89",
      "pisteName": "Nambino",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 462723812,
          "line": [
            [10.8049243, 46.2320651],
            [10.8051798, 46.2312655],
            [10.8051128, 46.2304409],
            [10.8043579, 46.2294123],
            [10.804866, 46.2287929],
            [10.8053328, 46.228365],
            [10.8059855, 46.2285591],
            [10.8098262, 46.2304143],
            [10.8101563, 46.2306597],
            [10.811785, 46.2315643],
            [10.8151571, 46.2329565]
          ]
        },
        {
          "id": 662335512,
          "line": [
            [10.8151571, 46.2329565],
            [10.8159887, 46.23332]
          ]
        },
        {
          "id": 662335513,
          "line": [
            [10.8159887, 46.23332],
            [10.8165214, 46.2336756],
            [10.8168179, 46.2341773]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2306",
    "rows": [
      {
        "sourceId": "2306",
        "kind": "piste",
        "area": "madonna",
        "ref": "90",
        "name": "Pancugolo",
        "sourceType": "Pista nera"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "90",
      "pisteName": "Pancugolo",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 462723811,
          "line": [
            [10.8049243, 46.2320651],
            [10.8062921, 46.2322939],
            [10.8083845, 46.2319904],
            [10.8088571, 46.231769],
            [10.8094645, 46.2311383],
            [10.8101563, 46.2306597]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2271",
    "rows": [
      {
        "sourceId": "2271",
        "kind": "piste",
        "area": "madonna",
        "ref": "93",
        "name": "Centenario",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "93",
      "pisteName": "Centenario",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 462723810,
          "line": [
            [10.8188594, 46.229673],
            [10.8194223, 46.2297002],
            [10.8207527, 46.229433],
            [10.8212221, 46.2294238],
            [10.8216114, 46.2294888],
            [10.8246982, 46.2306539],
            [10.8249825, 46.2307077],
            [10.8254463, 46.2306975]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2305",
    "rows": [
      {
        "sourceId": "2305",
        "kind": "piste",
        "area": "pinzolo",
        "ref": "107",
        "name": "Cioca 1",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "107",
      "pisteName": "Cioca 1",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 286101785,
          "line": [
            [10.80799, 46.1739058],
            [10.8075288, 46.1745105],
            [10.807532, 46.1752139],
            [10.8079084, 46.1758],
            [10.8081783, 46.1760822],
            [10.8088196, 46.1771419],
            [10.8079451, 46.1776819],
            [10.8071362, 46.1775708],
            [10.8067281, 46.1784186],
            [10.8063054, 46.1785599],
            [10.8058681, 46.1785548],
            [10.8051612, 46.1788576],
            [10.8044398, 46.1789484],
            [10.803507, 46.178681],
            [10.8027683, 46.1779677],
            [10.802013, 46.1771167],
            [10.8009855, 46.176708],
            [10.8000163, 46.1765869],
            [10.7991527, 46.1767883],
            [10.7983766, 46.1772227],
            [10.7980122, 46.1773438],
            [10.7970065, 46.177475],
            [10.7966349, 46.1774702],
            [10.7963555, 46.1771279],
            [10.7965175, 46.1770278]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2311",
    "rows": [
      {
        "sourceId": "2311",
        "kind": "piste",
        "area": "pinzolo",
        "ref": "108",
        "name": "Cioca 2",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "108",
      "pisteName": "Cioca 2",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 243640147,
          "line": [
            [10.80799, 46.1739058],
            [10.8073095, 46.1737127],
            [10.8065829, 46.1734201],
            [10.8061552, 46.1731774],
            [10.80581, 46.1727706],
            [10.8054132, 46.1725351],
            [10.8048927, 46.1720998],
            [10.8033726, 46.1714895],
            [10.8026126, 46.1710325],
            [10.802173, 46.1710937],
            [10.801399, 46.1713218],
            [10.8002579, 46.1717438],
            [10.7997758, 46.1721033],
            [10.7995645, 46.1725886],
            [10.7996212, 46.1730632],
            [10.7987096, 46.1740492]
          ]
        },
        {
          "id": 1390568908,
          "line": [
            [10.7987096, 46.1740492],
            [10.7986899, 46.1749872],
            [10.7985952, 46.1756483],
            [10.7987191, 46.1766878],
            [10.7983766, 46.1772227]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2313",
    "rows": [
      {
        "sourceId": "2313",
        "kind": "piste",
        "area": "pinzolo",
        "ref": "110",
        "name": "Campo scuola",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "110",
      "pisteName": "Campo Scuola",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 1133477541,
          "line": [
            [10.7855427, 46.1677103],
            [10.7858955, 46.1677251],
            [10.786155, 46.1678983],
            [10.7863068, 46.1681673],
            [10.7863807, 46.1685197],
            [10.7862458, 46.1687211],
            [10.7859086, 46.1688027]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:8634",
    "rows": [
      {
        "sourceId": "8634",
        "kind": "piste",
        "area": "pinzolo",
        "ref": "120",
        "name": "Plaza",
        "sourceType": "Pista nera"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "120",
      "pisteName": "Plaza",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 1561504846,
          "line": [
            [10.8170197, 46.1853768],
            [10.8170647, 46.1854513],
            [10.817088, 46.1856309],
            [10.8170266, 46.1862394],
            [10.8170531, 46.1871165],
            [10.8170864, 46.187296],
            [10.8171769, 46.1874521],
            [10.8174924, 46.187762],
            [10.8178359, 46.188184],
            [10.8180671, 46.1883563],
            [10.818361, 46.1885234],
            [10.8186237, 46.1886295],
            [10.8189506, 46.188719],
            [10.8199603, 46.1888823],
            [10.820581, 46.1890391],
            [10.820942, 46.1891893],
            [10.8212767, 46.1894122],
            [10.8214067, 46.1895448],
            [10.8214826, 46.1896786],
            [10.8216602, 46.1902607],
            [10.821755, 46.1907318],
            [10.822174, 46.1916476],
            [10.8221658, 46.1918052],
            [10.8218219, 46.1928907],
            [10.8216409, 46.1940118],
            [10.8215878, 46.1941493],
            [10.8214127, 46.1943117],
            [10.8207057, 46.1947413],
            [10.8203936, 46.1949837],
            [10.8202239, 46.1951888],
            [10.8200112, 46.1956197],
            [10.8198859, 46.1958017],
            [10.8191003, 46.1964879],
            [10.8189016, 46.1967161],
            [10.8189073, 46.1968253],
            [10.8191892, 46.1971411],
            [10.8193662, 46.1975314],
            [10.8194923, 46.1976557],
            [10.8196063, 46.1977003]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2315",
    "rows": [
      {
        "sourceId": "2315",
        "kind": "piste",
        "area": "pinzolo",
        "ref": "112",
        "name": "Brenta",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "112",
      "pisteName": "Brenta",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 245637626,
          "line": [
            [10.8164226, 46.1874665],
            [10.8164316, 46.1875965],
            [10.8163512, 46.1876448],
            [10.8161956, 46.1876373],
            [10.8160937, 46.1875779],
            [10.816083, 46.1873732],
            [10.8161446, 46.187063],
            [10.8165979, 46.1862887],
            [10.8168796, 46.186033],
            [10.8169842, 46.1857539],
            [10.8172174, 46.1837566],
            [10.8172035, 46.1818223],
            [10.8174748, 46.181048],
            [10.8182266, 46.1776069],
            [10.8181175, 46.1765724],
            [10.8179498, 46.1762306],
            [10.8171736, 46.1752153]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2316",
    "rows": [
      {
        "sourceId": "2316",
        "kind": "piste",
        "area": "pinzolo",
        "ref": "113",
        "name": "Variante Rododendro - Cioca 2",
        "sourceType": "Pista nera"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "113",
      "pisteName": "Variante Rododendro - Cioca 2",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 462110484,
          "line": [
            [10.8038329, 46.1693299],
            [10.8038773, 46.169708],
            [10.8038621, 46.1699515],
            [10.8035661, 46.1704234],
            [10.8033138, 46.1707124],
            [10.8030343, 46.1708906],
            [10.8026126, 46.1710325]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2317",
    "rows": [
      {
        "sourceId": "2317",
        "kind": "piste",
        "area": "pinzolo",
        "ref": "114",
        "name": "Skiweg Fossadei - Rododendro",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "114",
      "pisteName": "Skiweg Fossadei - Rododendro",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 462152249,
          "line": [
            [10.7978327, 46.1711448],
            [10.7976904, 46.1710974],
            [10.7972689, 46.1708212],
            [10.7962251, 46.169339]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2318",
    "rows": [
      {
        "sourceId": "2318",
        "kind": "piste",
        "area": "pinzolo",
        "ref": "115",
        "name": "Variante Rododendro - Fossadei",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "115",
      "pisteName": "Variante Rododendro - Fossadei",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 462110489,
          "line": [
            [10.7922426, 46.166551],
            [10.7919431, 46.1671743],
            [10.7917883, 46.1676546],
            [10.7917233, 46.1682065],
            [10.7911965, 46.1689961]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2332",
    "rows": [
      {
        "sourceId": "2332",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "2",
        "name": "Azzurra",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "2",
      "pisteName": "Azzurra",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 50847861,
          "line": [
            [10.8500996, 46.2896645],
            [10.8508842, 46.2897068],
            [10.851782, 46.2898153],
            [10.8527261, 46.2901118],
            [10.8534703, 46.2906056],
            [10.8537015, 46.2906838],
            [10.8541141, 46.2906804],
            [10.8546036, 46.2906241],
            [10.8550516, 46.2904659],
            [10.8553961, 46.2904721],
            [10.8558145, 46.2908817],
            [10.8559885, 46.2909646],
            [10.85619, 46.2910096],
            [10.8563354, 46.2909822],
            [10.8564904, 46.2908613],
            [10.8566072, 46.2906326],
            [10.8567304, 46.2897448],
            [10.85662, 46.2890442],
            [10.8562571, 46.2881701],
            [10.8562678, 46.2880571],
            [10.856331, 46.2879766],
            [10.8565129, 46.2879588],
            [10.8568057, 46.2880363],
            [10.8576184, 46.2885104],
            [10.8587889, 46.2889944],
            [10.8597606, 46.2896131],
            [10.8599102, 46.2897771],
            [10.8600217, 46.2900525],
            [10.8600122, 46.2903757],
            [10.8599747, 46.2906119],
            [10.8594262, 46.2920577],
            [10.8592841, 46.2926914],
            [10.8592504, 46.2929705],
            [10.8593613, 46.2934234],
            [10.8605452, 46.2952498],
            [10.8613176, 46.2959407],
            [10.8617445, 46.2963983],
            [10.8621426, 46.2969731],
            [10.8624835, 46.2977559],
            [10.8625574, 46.2980775],
            [10.8627963, 46.2986909],
            [10.8633689, 46.3004345]
          ]
        },
        {
          "id": 662741262,
          "line": [
            [10.8633689, 46.3004345],
            [10.8635181, 46.3008784]
          ]
        },
        {
          "id": 662741263,
          "line": [
            [10.8635181, 46.3008784],
            [10.8636114, 46.3014697],
            [10.8635882, 46.3017699],
            [10.8632008, 46.3023597],
            [10.8630139, 46.3025326],
            [10.8626701, 46.3026976],
            [10.8616747, 46.3029547],
            [10.8608474, 46.3029484],
            [10.8603126, 46.3029747],
            [10.8595149, 46.303189],
            [10.8593953, 46.3032594],
            [10.85924, 46.3033017],
            [10.8592532, 46.3034793]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2336",
    "rows": [
      {
        "sourceId": "2336",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "6",
        "name": "Malghetto",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "6",
      "pisteName": "Malghetto",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 10039585,
          "line": [
            [10.8372565, 46.2852302],
            [10.8374159, 46.2856326],
            [10.8375125, 46.285754],
            [10.8378676, 46.2859264],
            [10.8381884, 46.2861312],
            [10.8387619, 46.286732],
            [10.8385067, 46.2871103],
            [10.8383579, 46.2874057],
            [10.8383415, 46.2877052],
            [10.8383936, 46.2879403],
            [10.8384773, 46.2881001],
            [10.8388011, 46.2883349],
            [10.8392027, 46.288471],
            [10.839875, 46.2886114],
            [10.8401611, 46.2887484],
            [10.8405119, 46.2889979],
            [10.8409073, 46.2891798],
            [10.8412279, 46.2892473],
            [10.8412823, 46.2892952],
            [10.841284, 46.2893682],
            [10.840983, 46.2894523],
            [10.8408711, 46.2895372],
            [10.8408964, 46.2896512],
            [10.8410901, 46.2896974],
            [10.8415356, 46.2896259],
            [10.8431009, 46.290048],
            [10.8441484, 46.2905863],
            [10.84445, 46.2906871],
            [10.8448243, 46.2906608],
            [10.8451098, 46.290676],
            [10.8454585, 46.2907612],
            [10.8458568, 46.2907806],
            [10.8468574, 46.2905678],
            [10.8474571, 46.2899527],
            [10.8476751, 46.2894593],
            [10.8479705, 46.2892708],
            [10.8483646, 46.2892683]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2337",
    "rows": [
      {
        "sourceId": "2337",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "7",
        "name": "Panoramica",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "7",
      "pisteName": "Panoramica",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 50844775,
          "line": [
            [10.8374626, 46.2798575],
            [10.8372585, 46.279602],
            [10.8365905, 46.2794374],
            [10.8360918, 46.2793906],
            [10.8350193, 46.2793863],
            [10.8345927, 46.2794365],
            [10.8325725, 46.2798121],
            [10.8327188, 46.2800525],
            [10.8330888, 46.2802749],
            [10.8331525, 46.2803627],
            [10.8344128, 46.2808954],
            [10.8357445, 46.2816592],
            [10.8360402, 46.2821172],
            [10.836148, 46.2825797],
            [10.8361016, 46.283691],
            [10.8361431, 46.2841112],
            [10.8363658, 46.2845519],
            [10.8372565, 46.2852302]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2338",
    "rows": [
      {
        "sourceId": "2338",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "8",
        "name": "Brenzi",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "8",
      "pisteName": "Brenzi",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 50844352,
          "line": [
            [10.8378676, 46.2859264],
            [10.8385109, 46.2858808],
            [10.8399358, 46.2862313],
            [10.8405057, 46.2861852],
            [10.8410954, 46.2859951],
            [10.8413901, 46.2859881],
            [10.8416659, 46.2860274],
            [10.8419394, 46.2861257],
            [10.8422709, 46.2863111],
            [10.842441, 46.2863092],
            [10.8426546, 46.2862667],
            [10.8436373, 46.2854518],
            [10.8442007, 46.2850806],
            [10.8444652, 46.2849314],
            [10.8446807, 46.2849394],
            [10.8449558, 46.2850478],
            [10.8454717, 46.2855333],
            [10.8465461, 46.2862396],
            [10.8465985, 46.2866289],
            [10.8465721, 46.2874362]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2340",
    "rows": [
      {
        "sourceId": "2340",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "10",
        "name": "Malghette",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "10",
      "pisteName": "Malghette",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 50845485,
          "line": [
            [10.8279492, 46.2743264],
            [10.828008, 46.2741],
            [10.828201, 46.273911],
            [10.828708, 46.27353],
            [10.829171, 46.273264],
            [10.8298359, 46.2729983],
            [10.831114, 46.272726],
            [10.8316769, 46.2726717],
            [10.8323674, 46.2724184],
            [10.832627, 46.272197],
            [10.8334155, 46.270799],
            [10.8334815, 46.2705433],
            [10.83341, 46.270224],
            [10.833172, 46.270009],
            [10.8325205, 46.2688776],
            [10.83173, 46.268496],
            [10.831443, 46.26828],
            [10.831193, 46.267958],
            [10.830988, 46.267525],
            [10.830884, 46.266892],
            [10.830927, 46.266764],
            [10.831131, 46.266504],
            [10.831459, 46.266117],
            [10.831699, 46.265918],
            [10.832471, 46.265606],
            [10.832745, 46.265411],
            [10.832868, 46.265058],
            [10.832869, 46.264784],
            [10.832723, 46.264586],
            [10.832278, 46.264324],
            [10.831564, 46.264061],
            [10.830792, 46.263874]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2341",
    "rows": [
      {
        "sourceId": "2341",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "11",
        "name": "Orso Bruno",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "11",
      "pisteName": "Orso Bruno",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 42689120,
          "line": [
            [10.827708999999999, 46.275508599999995],
            [10.8276715, 46.2754747],
            [10.8270551, 46.2753398],
            [10.8268609, 46.27533],
            [10.8267013, 46.2752427],
            [10.826495, 46.2750574],
            [10.8262196, 46.2743628],
            [10.8259469, 46.2741484],
            [10.8250485, 46.2738241],
            [10.8242099, 46.273683],
            [10.8238962, 46.2737388],
            [10.8237152, 46.273911],
            [10.8235243, 46.2743485],
            [10.824185, 46.2761431],
            [10.824347, 46.2767109],
            [10.8244444, 46.2774066],
            [10.8245475, 46.2778144],
            [10.8246816, 46.2781258],
            [10.8245582, 46.2786663],
            [10.8236922, 46.279589],
            [10.8229955, 46.280144],
            [10.8229172, 46.2804219],
            [10.8228849, 46.2809816],
            [10.8226297, 46.281457],
            [10.8222192, 46.2818891],
            [10.8210766, 46.283288],
            [10.8206904, 46.2838895],
            [10.8197622, 46.2868043],
            [10.8196074, 46.2871247],
            [10.8193466, 46.2870475]
          ]
        },
        {
          "id": 1494325810,
          "line": [
            [10.8193466, 46.2870475],
            [10.819602, 46.2876697],
            [10.8203312, 46.2883454],
            [10.8204428, 46.2885868],
            [10.8204566, 46.2893944]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2342",
    "rows": [
      {
        "sourceId": "2342",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "12",
        "name": "Busa del Vigo",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "12",
      "pisteName": "Busa del Vigo",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      // The split follows piste 7 between the two mapped pieces; 12 does not own 7.
      "components": [[50844773], [1595269873]],
      "ways": [
        {
          "id": 50844773,
          "line": [
            [10.8276715, 46.2754747],
            [10.8274821, 46.2753957],
            [10.827601, 46.2752455],
            [10.8278456, 46.2745649],
            [10.8278841, 46.2744578],
            [10.8279492, 46.2743264],
            [10.8287223, 46.2744643],
            [10.8295047, 46.2746936],
            [10.8307571, 46.2754191],
            [10.8344259, 46.2771036],
            [10.8358035, 46.2775663],
            [10.8360922, 46.2778452],
            [10.8361461, 46.2780869],
            [10.8360219, 46.2785758],
            [10.8357686, 46.2790923],
            [10.8358186, 46.2792467],
            [10.8360918, 46.2793906]
          ]
        },
        {
          "id": 1595269873,
          "line": [
            [10.8365905, 46.2794374],
            [10.8367455, 46.2793765],
            [10.8371437, 46.2792202],
            [10.8375249, 46.2790095],
            [10.8377045, 46.2788577],
            [10.8377162, 46.2788192]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2354",
    "rows": [
      {
        "sourceId": "2354",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "18",
        "name": "Skiweg Malghet Aut",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "18",
      "pisteName": "Skiweg Malghet Aut",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 107057302,
          "line": [
            [10.8325725, 46.2798121],
            [10.8328964, 46.279978],
            [10.8338792, 46.2802597],
            [10.834953, 46.2804862],
            [10.8359402, 46.2805799],
            [10.8371722, 46.2808988],
            [10.8375299, 46.2811338],
            [10.8377551, 46.281476],
            [10.8383211, 46.2816899],
            [10.8384901, 46.281816],
            [10.8386115, 46.2819806],
            [10.838672, 46.2826458],
            [10.8387637, 46.2828318],
            [10.8389032, 46.2829541],
            [10.8391982, 46.2829986],
            [10.840019, 46.2830339],
            [10.8406091, 46.2830987],
            [10.8408395, 46.2831587],
            [10.8409685, 46.2833564],
            [10.8411607, 46.2839347],
            [10.8412904, 46.2840237],
            [10.8421057, 46.2841794],
            [10.8423466, 46.2842726],
            [10.8427267, 46.2846057],
            [10.8428674, 46.2846517],
            [10.8432054, 46.284678],
            [10.8439047, 46.2846334],
            [10.8444688, 46.2846817],
            [10.8447711, 46.2848187],
            [10.8449558, 46.2850478],
            [10.8449918, 46.2853472],
            [10.8448437, 46.2863931],
            [10.8448094, 46.2869505],
            [10.8449158, 46.287243],
            [10.8453737, 46.2878627],
            [10.8459599, 46.2883163],
            [10.8470912, 46.2887871]
          ]
        },
        {
          "id": 1592837222,
          "line": [[10.8468987, 46.2875202], [10.8464482, 46.2877874], [10.8459599, 46.2883163]]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2357",
    "rows": [
      {
        "sourceId": "2357",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "21",
        "name": "Doss della Pesa facile",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "21",
      "pisteName": "Doss della Pesa facile",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 107041754,
          "line": [
            [10.815034, 46.2796725],
            [10.8155386, 46.2808787],
            [10.8157447, 46.2814938],
            [10.8158842, 46.2821203],
            [10.8163368, 46.2827899],
            [10.8170281, 46.2831889]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2358",
    "rows": [
      {
        "sourceId": "2358",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "22",
        "name": "Sghirlat",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "22",
      "pisteName": "Sghirlat",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 307890418,
          "line": [
            [10.8239648, 46.2827274],
            [10.8234259, 46.2829654],
            [10.8224412, 46.2838073],
            [10.8219641, 46.2844211],
            [10.821839, 46.2848211],
            [10.8217611, 46.28507],
            [10.8217369, 46.2854933],
            [10.8217207, 46.2857773]
          ]
        },
        {
          "id": 1595270904,
          "line": [
            [10.8217207, 46.2857773],
            [10.8219881, 46.2864693],
            [10.8222017, 46.2864658]
          ]
        },
        {
          "id": 907693541,
          "line": [
            [10.8250601, 46.2825862],
            [10.8248826, 46.2824217],
            [10.8244185, 46.2826117],
            [10.8239648, 46.2827274]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2245",
    "rows": [
      {
        "sourceId": "2245",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "23",
        "name": "Panciana",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "23",
      "pisteName": "Panciana",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 1595270903,
          "connectorOnly": true,
          "line": [[10.8208938, 46.2857789], [10.8212954, 46.2857541], [10.8213214, 46.2857555], [10.8217207, 46.2857773]]
        },
        {
          "id": 107041759,
          "line": [
            [10.8217207, 46.2857773],
            [10.8216283, 46.2864487],
            [10.8215724, 46.2869711],
            [10.8214404, 46.287572],
            [10.8213641, 46.2880465],
            [10.8204566, 46.2893944],
            [10.8203075, 46.2897974],
            [10.8198711, 46.289912],
            [10.8183782, 46.2899882],
            [10.8180249, 46.2901051],
            [10.8179006, 46.2902922],
            [10.8176815, 46.2912987],
            [10.8178172, 46.2923175],
            [10.8181765, 46.2930991],
            [10.8181858, 46.2936006],
            [10.8179905, 46.2943142],
            [10.8157061, 46.2963502],
            [10.814133, 46.2979761],
            [10.8131671, 46.2987668],
            [10.8122018, 46.2993363],
            [10.8119792, 46.2995549],
            [10.8118301, 46.2998965],
            [10.8116114, 46.3012657],
            [10.8119149, 46.3017682]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2246",
    "rows": [
      {
        "sourceId": "2246",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "24",
        "name": "Skiweg Panciana",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "24",
      "pisteName": "Skiweg Panciana",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 320340816,
          "line": [
            [10.8136865, 46.2900157],
            [10.8140225, 46.2899919],
            [10.8144891, 46.2898036],
            [10.8149844, 46.28971],
            [10.8154802, 46.2895417],
            [10.816148, 46.2890177],
            [10.8164319, 46.2887548],
            [10.8167522, 46.2885582],
            [10.8170952, 46.2884159],
            [10.8180387, 46.2881538],
            [10.8183549, 46.2881073],
            [10.8187008, 46.2879741],
            [10.8191514, 46.2875622],
            [10.8193466, 46.2870475]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2247",
    "rows": [
      {
        "sourceId": "2247",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "25",
        "name": "Orti",
        "sourceType": "Pista nera"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "25",
      "pisteName": "Orti",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 319980590,
          "line": [
            [10.8146022, 46.2845423],
            [10.8137641, 46.2860217],
            [10.8139661, 46.2867855],
            [10.8138621, 46.287603],
            [10.8139413, 46.2882791],
            [10.8138769, 46.2891168],
            [10.813688, 46.2896495],
            [10.8136865, 46.2900157],
            [10.8135579, 46.2903516],
            [10.8131248, 46.2908227]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2249",
    "rows": [
      {
        "sourceId": "2249",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "27",
        "name": "Biancaneve",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "27",
      "pisteName": "Biancaneve",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 320372929,
          "line": [
            [10.8093756, 46.2989056],
            [10.809525, 46.2993907],
            [10.8091896, 46.2999731],
            [10.8089993, 46.3005513],
            [10.8086445, 46.3009828],
            [10.8086727, 46.3011525],
            [10.8084202, 46.3014994],
            [10.8083033, 46.3014682]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2250",
    "rows": [
      {
        "sourceId": "2250",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "28",
        "name": "Skiweg Albare'",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "28",
      "pisteName": "Skiweg Albarè",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 320373174,
          "line": [
            [10.8086727, 46.3011525],
            [10.8083346, 46.3021847],
            [10.8081647, 46.3033526],
            [10.8086506, 46.3034747],
            [10.8089028, 46.3036009]
          ]
        },
        {
          "id": 1510316976,
          "line": [
            [10.8091315, 46.3037139],
            [10.8099632, 46.3040209],
            [10.8115367, 46.3043928],
            [10.8117047, 46.3044109]
          ]
        },
        {
          "id": 1510316977,
          "line": [
            [10.8089028, 46.3036009],
            [10.8091315, 46.3037139]
          ],
          "connectorOnly": true
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2251",
    "rows": [
      {
        "sourceId": "2251",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "29",
        "name": "Ometto 1",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "29",
      "pisteName": "Ometto 1",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 107041755,
          "line": [
            [10.8189744, 46.2743005],
            [10.8187606, 46.2744014],
            [10.8186609, 46.2747421],
            [10.8187642, 46.2755511],
            [10.8199013, 46.2755448],
            [10.820294, 46.2754611],
            [10.8205859, 46.2755118],
            [10.8212621, 46.2760067],
            [10.8217157, 46.2767324],
            [10.8222023, 46.2773757],
            [10.8228126, 46.2783159],
            [10.8223003, 46.2792371],
            [10.8220804, 46.279914],
            [10.821559, 46.2807324]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2252",
    "rows": [
      {
        "sourceId": "2252",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "30",
        "name": "Ometto 2",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "30",
      "pisteName": "Ometto 2",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 107041750,
          "line": [
            [10.8187642, 46.2755511],
            [10.8183179, 46.2755118],
            [10.8177298, 46.2755686],
            [10.8173364, 46.2757758],
            [10.8170643, 46.2761716],
            [10.8171129, 46.2765178],
            [10.8173034, 46.2769386],
            [10.8178642, 46.2774747],
            [10.8199838, 46.2787448],
            [10.821559, 46.2807324],
            [10.8218443, 46.2812525],
            [10.8222647, 46.2814048],
            [10.8222192, 46.2818891]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2258",
    "rows": [
      {
        "sourceId": "2258",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "34",
        "name": "Bamby",
        "sourceType": "Pista blu"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "34",
      "pisteName": "Bamby",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 320770620,
          "line": [
            [10.8472961, 46.2886761],
            [10.8471215, 46.2886798],
            [10.8470912, 46.2887871],
            [10.8471859, 46.2889195],
            [10.8483646, 46.2892683],
            [10.8493773, 46.2894374],
            [10.8500996, 46.2896645],
            [10.8512655, 46.2902033],
            [10.851476, 46.2902182],
            [10.8516088, 46.2901793],
            [10.8516249, 46.2900968],
            [10.8515576, 46.2900212],
            [10.851601800000001, 46.2899768]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2296",
    "rows": [
      {
        "sourceId": "2296",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "36",
        "name": "Skiweg Mastellissima",
        "sourceType": "Pista rossa"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "36",
      "pisteName": "Skiweg Mastellissima",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 329656434,
          "line": [
            [10.8203075, 46.2897974],
            [10.8200915, 46.2902691],
            [10.8200217, 46.2905512],
            [10.8200204, 46.2908687],
            [10.8201912, 46.2915805],
            [10.8205676, 46.2924515],
            [10.8206481, 46.2927777],
            [10.8206829, 46.2930464],
            [10.8205891, 46.2935079],
            [10.8206427, 46.2936562],
            [10.8209002, 46.2938452],
            [10.8217156, 46.2942381],
            [10.8222393, 46.2944558],
            [10.8233142, 46.2947978],
            [10.8237306, 46.294831],
            [10.8242583, 46.2948126],
            [10.8252937, 46.2946903],
            [10.8262861, 46.2946792],
            [10.8266938, 46.2947496],
            [10.8271862, 46.2949068],
            [10.8276486, 46.295187],
            [10.8281745, 46.2956315],
            [10.8295584, 46.296121],
            [10.8313072, 46.296929],
            [10.832798, 46.2974559],
            [10.8341659, 46.2977691],
            [10.8353037, 46.2979631],
            [10.8368642, 46.2980675],
            [10.8376908, 46.2980928],
            [10.838833, 46.2979637]
          ]
        }
      ]
    }
  },
  {
    "sourceId": "madonna:piste:2307",
    "rows": [
      {
        "sourceId": "2307",
        "kind": "piste",
        "area": "folgarida-marilleva",
        "ref": "37",
        "name": "Little Grizzly",
        "sourceType": "Pista nera"
      }
    ],
    "feature": {
      "kind": "piste",
      "pisteRef": "37",
      "pisteName": "Little Grizzly",
      "guardUnnumbered": true,
      "exclusiveRef": true,
      "ways": [
        {
          "id": 462302621,
          "line": [
            [10.827708999999999, 46.275508599999995],
            [10.8276715, 46.2754747],
            [10.8273286, 46.275631],
            [10.8269972, 46.2762016],
            [10.8254385, 46.2783791],
            [10.8243545, 46.2804409],
            [10.8242583, 46.2813859],
            [10.8241618, 46.2818494],
            [10.8238882, 46.2819457],
            [10.8236682, 46.2819754],
            [10.8217728, 46.2824356]
          ]
        }
      ]
    }
  }
];

export const MADONNA_REVIEW_HOLDS: readonly MadonnaHeldMapping[] = [
  {
    "sourceId": "4035",
    "kind": "lift",
    "area": "madonna",
    "ref": "ccm",
    "name": "Carlo Magno",
    "sourceType": "Ski lift",
    "reason": "unmapped",
    "why": "Carlo Magno has no located named graph service."
  },
  {
    "sourceId": "8239",
    "kind": "lift",
    "area": "pinzolo",
    "ref": "FZL",
    "name": "Forest Zip Line Pra' Rodont",
    "sourceType": "Forest Zip Line",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2267",
    "kind": "piste",
    "area": "madonna",
    "ref": "62",
    "name": "Ursus Snowpark",
    "sourceType": "Snowpark",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2309",
    "kind": "piste",
    "area": "madonna",
    "ref": "SL",
    "name": "Pista Slittino Fevri",
    "sourceType": "Slittino",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2349",
    "kind": "piste",
    "area": "madonna",
    "ref": "",
    "name": "Mini Ursus Snowpark",
    "sourceType": "Snowpark",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2325",
    "kind": "piste",
    "area": "pinzolo",
    "ref": "116",
    "name": "Brenta Snowpark",
    "sourceType": "Snowpark",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2331",
    "kind": "piste",
    "area": "pinzolo",
    "ref": "",
    "name": "Dolomitica Star",
    "sourceType": "Percorso",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2330",
    "kind": "piste",
    "area": "pinzolo",
    "ref": "",
    "name": "DoloMitica Tour",
    "sourceType": "Percorso",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2322",
    "kind": "piste",
    "area": "folgarida-marilleva",
    "ref": "FPD",
    "name": "Family Park Daolasa",
    "sourceType": "Family Park",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2321",
    "kind": "piste",
    "area": "folgarida-marilleva",
    "ref": "FPF",
    "name": "Family Park Folgarida",
    "sourceType": "Family Park",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2323",
    "kind": "piste",
    "area": "folgarida-marilleva",
    "ref": "FPM",
    "name": "Family Park Marilleva",
    "sourceType": "Family Park",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2324",
    "kind": "piste",
    "area": "folgarida-marilleva",
    "ref": "FUN",
    "name": "Fun Park Marilleva",
    "sourceType": "Fun",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  },
  {
    "sourceId": "2345",
    "kind": "piste",
    "area": "folgarida-marilleva",
    "ref": "A",
    "name": "Doss della Pesa - Orti - M1400",
    "sourceType": "Pista nera",
    "reason": "activity",
    "why": "The published Piste Cult itinerary combines runs and has no independent piste closure target."
  },
  {
    "sourceId": "2346",
    "kind": "piste",
    "area": "folgarida-marilleva",
    "ref": "B",
    "name": "M.Vigo - Marilleva 1400",
    "sourceType": "Pista rossa",
    "reason": "activity",
    "why": "The published Piste Cult itinerary combines runs and has no independent piste closure target."
  },
  {
    "sourceId": "2347",
    "kind": "piste",
    "area": "folgarida-marilleva",
    "ref": "C",
    "name": "M.Vigo - Mastellissima",
    "sourceType": "Pista rossa",
    "reason": "activity",
    "why": "The published Piste Cult itinerary combines runs and has no independent piste closure target."
  },
  {
    "sourceId": "2348",
    "kind": "piste",
    "area": "folgarida-marilleva",
    "ref": "D",
    "name": "M. Spolverino - Folgarida",
    "sourceType": "Pista nera",
    "reason": "activity",
    "why": "The published Piste Cult itinerary combines runs and has no independent piste closure target."
  },
  {
    "sourceId": "2350",
    "kind": "piste",
    "area": "folgarida-marilleva",
    "ref": "",
    "name": "Snowpark Marilleva",
    "sourceType": "Snowpark",
    "reason": "activity",
    "why": "Activity, park or itinerary status is not an individually established alpine feature."
  }
];
