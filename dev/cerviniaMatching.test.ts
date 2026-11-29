import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GraphEdge, ResortGraph } from '../src/types/domain.ts';
import { buildPilotMapCatalog, matchPilotRow } from '../src/dev/cerviniaMatching.ts';
import { parseCerviniaReport } from '../src/dev/cerviniaStatus.ts';

function fixtureGraph(): ResortGraph {
  const nodes = Array.from({ length: 24 }, (_, index) => ({
    id: `n${index}`, kind: 'junction' as const,
    point: { lon: 7.6 + index * 0.001, lat: 45.9 + index * 0.001, ele: 2_000 + index * 50 },
  }));
  const edge = (id: string, from: number, to: number, values: Partial<GraphEdge> & Pick<GraphEdge, 'kind'>): GraphEdge => ({
    id, from: `n${from}`, to: `n${to}`, geometry: [nodes[from].point, nodes[to].point],
    lengthM: 100, dropM: nodes[to].point.ele - nodes[from].point.ele, ...values,
  });
  return {
    resortId: 'cervinia-zermatt', generatedAt: '2026-11-11T00:00:00.000Z', nodes, points: [], warnings: [],
    edges: [
      edge('chair', 0, 1, { kind: 'lift', liftName: 'Plan Maison', liftType: 'chair_lift' }),
      edge('cable', 2, 3, { kind: 'lift', liftName: 'Plan Maison', liftType: 'cable_car' }),
      edge('cable-down', 3, 2, { kind: 'lift', liftName: 'Plan Maison', liftType: 'cable_car', isDownload: true }),
      edge('gondola', 4, 5, { kind: 'lift', liftName: 'Plan Maison', liftType: 'gondola' }),
      edge('gondola-down', 5, 4, { kind: 'lift', liftName: 'Plan Maison', liftType: 'gondola', isDownload: true }),
      edge('carpet', 6, 7, { kind: 'lift', liftName: 'Plan Maison', liftType: 'magic_carpet' }),
      edge('rosa-1', 8, 9, { kind: 'lift', liftName: 'Plateau Rosa 1', liftType: 't_bar' }),
      edge('rosa-2', 10, 11, { kind: 'lift', liftName: 'Plateau Rosa 2', liftType: 't_bar' }),
      edge('rosa-3', 12, 13, { kind: 'lift', liftName: 'Plateau Rosa 3', liftType: 't_bar' }),
      edge('fornet', 14, 15, { kind: 'lift', liftName: 'Fornet', liftType: 'chair_lift' }),
      edge('piste-72', 16, 17, { kind: 'piste', pisteRef: '72', pisteName: 'Furggsattel', srcWayId: 100 }),
      edge('piste-72-reverse', 17, 16, { kind: 'connector', pisteRef: '72', pisteName: 'Furggsattel', srcWayId: 100 }),
      edge('piste-6-easy', 18, 19, { kind: 'piste', pisteRef: '6', pisteName: 'Easy Run', srcWayId: 101 }),
      edge('piste-6-canalino', 20, 21, { kind: 'piste', pisteRef: '6', pisteName: 'Canalino', srcWayId: 102 }),
      edge('piste-6-0', 22, 23, { kind: 'piste', pisteRef: '6.0', pisteName: 'Fornet 1', srcWayId: 103 }),
    ],
  };
}

function source(name: string, kind: 'lift' | 'piste', sourceType: string, sector?: string) {
  return parseCerviniaReport({
    all: [{
      ETATS: {
        SECTEUR: {
          '@attributes': { nom: sector ?? (kind === 'lift' ? 'CERVINIA IMPIANTI' : 'CERVINIA PISTE') },
          [kind === 'lift' ? 'REMONTEE' : 'PISTE']: { '@attributes': { nom: name, type: sourceType, etat: 'F' } },
        },
      },
    }],
  }, '2026-11-11T10:00:00.000Z').items[0];
}

test('same-name Plan Maison services are separated by type and connected station chain', () => {
  const catalog = buildPilotMapCatalog(fixtureGraph());
  const exact = matchPilotRow(source('Plan Maison', 'lift', 'TSD'), catalog);
  assert.equal(exact.state, 'exact');
  assert.equal(exact.candidates.length, 1);
  assert.equal(exact.candidates[0].liftType, 'chair_lift');
  assert.equal(exact.candidates[0].edgeCount, 1);
  assert(exact.candidates[0].warnings.includes('sharedLiftName'));
  const cable = matchPilotRow(source('FU Breuil-Plan Maison', 'lift', 'TPH'), catalog);
  const gondola = matchPilotRow(source('TC Breuil-Plan Maison', 'lift', 'TC'), catalog);
  assert.equal(cable.state, 'review');
  assert.equal(cable.reason, 'alias');
  assert.equal(cable.candidates[0].liftType, 'cable_car');
  assert.equal(cable.candidates[0].edgeCount, 2);
  assert.equal(gondola.state, 'review');
  assert.equal(gondola.candidates[0].liftType, 'gondola');
  assert.equal(gondola.candidates[0].edgeCount, 2);
  assert.notEqual(cable.candidates[0].id, gondola.candidates[0].id);
});

test('aliases are review-only, scope/type-sensitive, and do not turn into generic fuzzy matching', () => {
  const catalog = buildPilotMapCatalog(fixtureGraph());
  assert.equal(matchPilotRow(source('FU Breuil-Plan Maison', 'lift', 'TPH', 'ZERMATT'), catalog).state, 'unmatched');
  assert.equal(matchPilotRow(source('FU Breuil-Plan Maison', 'lift', 'TC'), catalog).state, 'unmatched');
  assert.equal(matchPilotRow(source('Fronet', 'lift', 'TSD'), catalog).state, 'unmatched');
  assert.equal(matchPilotRow(source('CERVINIA', 'lift', 'TPH'), catalog).state, 'unmatched');
});

test('numbered lifts and piste refs preserve their stage/decimal distinctions', () => {
  const catalog = buildPilotMapCatalog(fixtureGraph());
  const first = matchPilotRow(source('Plateau Rosa 1', 'lift', 'TK', 'ZERMATT'), catalog);
  const second = matchPilotRow(source('Plateau Rosa 2', 'lift', 'TK', 'ZERMATT'), catalog);
  assert.equal(first.state, 'exact');
  assert.equal(second.state, 'exact');
  assert.notEqual(first.candidates[0].id, second.candidates[0].id);
  const piste = matchPilotRow(source('6.0 Fornet 1', 'piste', 'A'), catalog);
  assert.equal(piste.state, 'exact');
  assert.equal(piste.candidates[0].ref, '6.0');
  const reused = matchPilotRow(source('6 Plan Maison', 'piste', 'A'), catalog);
  assert.equal(reused.state, 'ambiguous');
  assert.equal(reused.reason, 'numberOnly');
  assert.deepEqual(reused.candidates.map(row => row.name).sort(), ['Canalino', 'Easy Run']);
});

test('piste-derived connectors stay in candidate details and no closure is applied', () => {
  const graph = fixtureGraph();
  const row = source('72 Furggsattel', 'piste', 'A', 'ZERMATT');
  const before = JSON.stringify({ graph, row });
  const catalog = buildPilotMapCatalog(graph);
  const match = matchPilotRow(row, catalog);
  assert.equal(match.state, 'exact');
  assert.equal(match.candidates[0].edgeCount, 2);
  assert.equal(match.candidates[0].connectorCount, 1);
  assert.equal(JSON.stringify({ graph, row }), before);
  assert.deepEqual(matchPilotRow({ ...row, rawStates: ['O'] }, catalog), match);
  assert.deepEqual(matchPilotRow({ ...row, rawStates: [] }, catalog), match);
});

test('same-type disconnected lifts are ambiguous instead of arbitrarily selecting one', () => {
  const graph = fixtureGraph();
  graph.edges.push({ ...graph.edges[0], id: 'second-chair', from: 'n14', to: 'n15' });
  const match = matchPilotRow(source('Plan Maison', 'lift', 'TSD'), buildPilotMapCatalog(graph));
  assert.equal(match.state, 'ambiguous');
  assert.equal(match.candidates.length, 2);
});

test('type disagreement and unknown source types require review', () => {
  const catalog = buildPilotMapCatalog(fixtureGraph());
  const wrong = matchPilotRow(source('Fornet', 'lift', 'TC'), catalog);
  assert.equal(wrong.state, 'review');
  assert.equal(wrong.reason, 'typeMismatch');
  const unknown = matchPilotRow(source('Fornet', 'lift', 'NEW'), catalog);
  assert.equal(unknown.state, 'review');
  assert.equal(unknown.reason, 'unknownType');
});

test('synthetic/custom names cannot create a match and non-alpine activities are explicit', () => {
  const graph = fixtureGraph();
  graph.edges.push(
    { ...graph.edges[0], id: 'synthetic', liftName: 'Invented', synthetic: true },
    { ...graph.edges[0], id: 'custom', liftName: 'Custom', custom: true },
  );
  const catalog = buildPilotMapCatalog(graph);
  assert.equal(matchPilotRow(source('Invented', 'lift', 'TSD'), catalog).state, 'unmatched');
  assert.equal(matchPilotRow(source('Custom', 'lift', 'TSD'), catalog).state, 'unmatched');
  assert.equal(matchPilotRow(source('72 Furggsattel', 'piste', 'SN'), catalog).state, 'notApplicable');
});

test('fragmented, connector-only and skeleton representations do not masquerade as complete matches', () => {
  const graph = fixtureGraph();
  const piste = graph.edges.find(edge => edge.id === 'piste-72')!;
  graph.edges.push(
    { ...piste, id: 'fragment', from: 'n18', to: 'n19' },
    { ...piste, id: 'different-way-connector', kind: 'connector', srcWayId: 999 },
    { ...piste, id: 'area', area: true },
    { ...piste, id: 'connector-only', kind: 'connector', pisteRef: '40', pisteName: 'Traverse' },
  );
  const catalog = buildPilotMapCatalog(graph);
  const match = matchPilotRow(source('72 Furggsattel', 'piste', 'A'), catalog);
  assert.equal(match.state, 'review');
  assert.equal(match.reason, 'extent');
  assert(match.candidates[0].warnings.includes('fragmented'));
  assert(match.candidates[0].warnings.includes('connectorOwnership'));
  assert(match.candidates[0].warnings.includes('plumbing'));
  const connector = matchPilotRow(source('40 Traverse', 'piste', 'A'), catalog);
  assert.equal(connector.state, 'review');
  assert(connector.candidates[0].warnings.includes('connectorOnly'));
});

test('relabeling/reordering graph edges does not change the physical candidates', () => {
  const graph = fixtureGraph();
  const catalog = buildPilotMapCatalog(graph);
  const reordered = {
    ...graph, nodes: [...graph.nodes].reverse(),
    edges: [...graph.edges].reverse().map((edge, index) => ({ ...edge, id: `renumbered-${index}` })),
  };
  assert.deepEqual(buildPilotMapCatalog(reordered), catalog);
});

test('missing, wrong-resort or invalid graph data has an explicit unavailable result', () => {
  const row = source('Plan Maison', 'lift', 'TSD');
  assert.equal(matchPilotRow(row, buildPilotMapCatalog(null)).state, 'unavailable');
  assert.equal(matchPilotRow(row, buildPilotMapCatalog({ ...fixtureGraph(), resortId: 'another-resort' })).state, 'unavailable');
  const broken = fixtureGraph();
  broken.edges[0].from = 'missing-node';
  assert.equal(matchPilotRow(row, buildPilotMapCatalog(broken)).state, 'unavailable');
});
