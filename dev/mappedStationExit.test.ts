import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { preserveMappedStationExits } from '../pipeline/lib/mappedStationExit';
import { normalizePiste } from '../pipeline/lib/normalize';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { DEFAULT_GRAPH_CONSTANTS as constants } from '../src/config/graphConstants';
import { routeForEdges } from '../src/routing/plan';
import type { GraphEdge, ResortGraph } from '../src/types/domain';

const dir = new URL('../public/resorts/madonna-di-campiglio/', import.meta.url);
const shipped: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
const source = {
  id: 907693544,
  tags: { oneway: 'yes', 'piste:type': 'downhill', 'piste:difficulty': 'easy' },
  nodes: [1096349618, 8428553625, 2412869845, 3268489161],
  geometry: [
    { lon: 10.8129835, lat: 46.2902393 },
    { lon: 10.813047, lat: 46.2900402 },
    { lon: 10.8132528, lat: 46.2900142 },
    { lon: 10.8136865, lat: 46.2900157 },
  ],
};

const correct = shipped.edges.find(edge => edge.srcWayId === source.id)!;
const reverse: GraphEdge = {
  ...correct, from: correct.to, to: correct.from, dropM: -correct.dropM, geometry: [...correct.geometry].reverse(),
};
const before = { ...shipped, edges: shipped.edges.map(edge => edge.id === reverse.id ? reverse : edge) };

test('piste 24 is reachable from Marilleva on the original mapped eastbound line', () => {
  assert.equal(correct.from, 'n1096349618');
  assert.equal(correct.to, 'n3268489161');
  assert.deepEqual(correct.geometry.map(({ lon, lat }) => ({ lon, lat })), source.geometry);
  const { graph, corrected } = preserveMappedStationExits(before, [normalizePiste(source)], constants);
  assert.deepEqual(corrected, [correct]);
  assert.deepEqual(graph, shipped);

  const next = graph.edges.find(edge => edge.from === correct.to && edge.pisteRef === '24')!;
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'blue' as const, avoidSyntheticBridges: true };
  const route = routeForEdges(graph, prefs, [correct, next]);
  assert(route && route.legs[0].durationS > 0);
  assert.equal(routeForEdges(graph, prefs, [reverse]), null);
  assert.equal(routeForEdges(graph, prefs, [correct, next], 'closed', [`edge:${correct.id}`]), null);
  const geo = JSON.parse(readFileSync(new URL('geo.json', dir), 'utf8'));
  const line = JSON.stringify(source.geometry.map(p => [p.lon, p.lat]));
  assert(geo.features.some((f: { geometry: { type: string; coordinates: unknown } }) =>
    f.geometry.type === 'LineString' && JSON.stringify(f.geometry.coordinates) === line));
});

test('station orientation is left alone without explicit one-way evidence or a safe onward piste', () => {
  const untagged = normalizePiste({ ...source, tags: { ...source.tags, oneway: 'no' } });
  assert.equal(preserveMappedStationExits(before, [untagged], constants).graph, before);
  const piste = normalizePiste(source);
  for (const graph of [
    { ...before, edges: before.edges.filter(edge => edge.from !== reverse.from || edge.pisteRef !== '24') },
    { ...before, edges: before.edges.map(edge => edge.id === reverse.id ? { ...edge, dropM: -9 } : edge) },
  ]) {
    const result = preserveMappedStationExits(graph, [piste], constants);
    assert.equal(result.graph, graph);
    assert.match(result.review[0], /no safe automatic correction/);
  }
});
