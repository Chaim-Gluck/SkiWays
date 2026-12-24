import { CERVINIA_REVIEWED_EXPANSION } from './cerviniaReviewedExpansion.ts';
import type { ReviewedFeature } from './reviewedFeatures.ts';
export { REVIEWED_GEOMETRY_TOLERANCE_M, type ReviewedLine } from './reviewedFeatures.ts';

interface SourceIdentity {
  sector: string;
  name: string;
  sourceType: string;
}

export type CerviniaReviewedMapping = SourceIdentity & ReviewedFeature;

/**
 * Local-trial review only, not the heuristic match catalogue or permission to publish source data.
 * Coordinates were checked against the shipped cervinia-zermatt graph on 2026-11-16.
 * Lines start/end at reviewed terminal nodes; piste interiors follow the reviewed source geometry.
 * Initial lift lines are straight terminal chords; later reviews retain intermediate points where needed.
 *
 * A fixed 15 m HORIZONTAL tolerance accommodates the builder's 12 m endpoint merge plus rounding:
 * Fornet's terminal node is already ~10.8 m from its geometry endpoint. This is a drift tripwire,
 * not a search radius or evidence of ownership. Names/types and, for pistes, every source way must
 * also agree. Elevations are deliberately not anchors: a DEM correction does not move a service.
 * Keep this fixed on rebuilds; larger moves, renamed services and new source ways need new review.
 */
export const CERVINIA_REVIEWED_MAPPINGS: readonly CerviniaReviewedMapping[] = [
  {
    sector: 'CERVINIA IMPIANTI', kind: 'lift', name: 'Bontadini', sourceType: 'TSD',
    liftType: 'chair_lift', line: [[7.6950197, 45.9479524], [7.708477, 45.9448843]],
  },
  {
    sector: 'CERVINIA IMPIANTI', kind: 'lift', name: 'Fornet', sourceType: 'TSD',
    liftType: 'chair_lift', line: [[7.6843977, 45.9446928], [7.69536439721391, 45.947550107654756]],
  },
  {
    sector: 'CERVINIA IMPIANTI', kind: 'lift', name: 'Cime Bianche Laghi', sourceType: 'TC',
    liftType: 'gondola', line: [[7.6558052, 45.9409779], [7.6802476, 45.9300505]],
  },
  {
    sector: 'CERVINIA IMPIANTI', kind: 'lift', name: 'Plan Maison', sourceType: 'TSD',
    liftType: 'chair_lift', line: [[7.6564531, 45.941745], [7.6847874, 45.9452222]],
  },
  {
    sector: 'ZERMATT', kind: 'lift', name: 'Plateau Rosa 1', sourceType: 'TK',
    liftType: 't_bar', line: [[7.7163004, 45.9364078], [7.7218606, 45.9236427]],
  },
  {
    sector: 'ZERMATT', kind: 'lift', name: 'Plateau Rosa 2', sourceType: 'TK',
    liftType: 't_bar', line: [[7.7159522, 45.9363028], [7.720952, 45.923591]],
  },
  {
    sector: 'ZERMATT', kind: 'lift', name: 'Plateau Rosa 3', sourceType: 'TK',
    liftType: 't_bar', line: [[7.7156328, 45.9363698], [7.7177811, 45.9306788]],
  },
  {
    sector: 'ZERMATT', kind: 'piste', name: '72 Furggsattel', sourceType: 'A',
    pisteRef: '72', pisteName: 'Furggsattel',
    ways: [{
      id: 58069456,
      line: [
        [7.704321, 45.950733], [7.704530845442374, 45.95067959010298],
        [7.7045367, 45.9506781], [7.7046446, 45.9506821], [7.7047332, 45.9507092],
        [7.7048126, 45.9507487], [7.7050343, 45.9509921], [7.7051109, 45.9511473],
        [7.7054007, 45.9513652], [7.7100837, 45.9562083], [7.7139495, 45.9604734],
        [7.7155636, 45.9614991], [7.7177066, 45.9629659],
      ],
    }],
  },
  {
    sector: 'ZERMATT', kind: 'piste', name: '73 Gandegg', sourceType: 'A',
    pisteRef: '73', pisteName: 'Gandegg',
    ways: [{
      id: 57372032,
      line: [
        [7.7116432, 45.9457954], [7.7123416, 45.9465761], [7.7138002, 45.9478745],
        [7.7146207, 45.9504176], [7.7154911, 45.9534361], [7.7155332, 45.9540397],
        [7.7155011, 45.954322], [7.7154236, 45.9548252], [7.7154525, 45.9550787],
        [7.7161938, 45.9577648], [7.7164485, 45.9586875], [7.7170739, 45.9602537],
        [7.7172963, 45.9613147], [7.7177066, 45.9629659],
      ],
    }],
  },
  {
    sector: 'CERVINIA PISTE', kind: 'piste', name: '6.0 Fornet 1', sourceType: 'A',
    pisteRef: '6.0', pisteName: 'Fornet 1',
    ways: [
      {
        id: 28531546,
        line: [
          [7.6946027, 45.9484083], [7.6943754, 45.9484137], [7.69414, 45.9484345],
          [7.6937374, 45.9484451], [7.6927615, 45.9483066], [7.6900998, 45.9475694],
          [7.6891049, 45.9471942], [7.6885318, 45.946911], [7.687142, 45.9458549],
          [7.6866498, 45.9456881], [7.6866294522316565, 45.94568175899366],
          [7.686372681805468, 45.945601741230874], [7.686074437586452, 45.94550879892625],
          [7.6859294643358105, 45.94546362902048], [7.685566, 45.9453504],
          [7.685480793544727, 45.9452932794782], [7.685440778139353, 45.945266454036066],
          [7.6852696, 45.9451517], [7.68519153445821, 45.94520372928559],
        ],
      },
      {
        id: 44333270,
        line: [
          [7.686639626115828, 45.94568492949683], [7.6866498, 45.9456881],
          [7.6858551, 45.9456318], [7.68538025848866, 45.94568279702392],
          [7.6850292, 45.9457205], [7.68505279380383, 45.945729127803496],
        ],
      },
    ],
  },
  ...CERVINIA_REVIEWED_EXPANSION,
];
