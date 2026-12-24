import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { preserveMappedPisteJunctions } from '../pipeline/lib/mappedPisteJunction';
import { loadOverrides } from '../pipeline/lib/overrides';
import type { RawWay } from '../pipeline/lib/overpass';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { DEFAULT_GRAPH_CONSTANTS } from '../src/config/graphConstants';
import { parseIconicRoutes } from '../src/data/iconicRoutes';
import { planIconicRoute } from '../src/routing/iconicRoute';
import { planRoutes } from '../src/routing/plan';
import type { GraphEdge, ResortGraph } from '../src/types/domain';

const dir = new URL('../public/resorts/passo-tonale/', import.meta.url);
const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
const { routes } = parseIconicRoutes(JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8')), graph.resortId);
const entries = loadOverrides(graph.resortId, fileURLToPath(new URL('../pipeline/overrides/', import.meta.url)))
  ?.reviewedPisteJunctions;
assert(entries?.length === 1);

const summit = 'n5630570200', junction = 'n10647087002', endOf39 = 'n13103171648';
const entrance = 'n734260654', gondola = 'n5630570204', sozzine = 'n663551016';
const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'black' as const };
const at = new Date('2026-12-24T09:00:00+01:00');
const byId = new Map(graph.edges.map(e => [e.id, e]));

test('ordinary routes ski through the mapped entrance to Paradiso or reach the real gondola station', () => {
  const plan = (toNodeId: string) => planRoutes(graph, {
    resortId: graph.resortId, fromNodeId: summit, toNodeId, prefs, closedKeys: [], timing: { mode: 'now' },
  }, at).routes.map(route => route.legs.map(leg => byId.get(leg.edgeId)!));

  const toValbione = plan('n2171183924');
  assert(toValbione.length);
  for (const edges of toValbione) {
    const i = edges.findIndex(e => e.from === endOf39);
    assert(i >= 0);
    assert.deepEqual(edges.slice(i, i + 4).map(e => [e.srcWayId, e.to]), [
      [225908937, junction], [225908937, 'n1491470263'], [1143699300, entrance], [59204388, 'sn5630570204'],
    ]);
    assert(edges.slice(i, i + 4).every(e => !e.synthetic && e.kind !== 'lift'));
  }
  const toGondola = plan(gondola);
  assert(toGondola.length);
  for (const edges of toGondola) {
    assert(edges.every(e => !e.synthetic && e.kind !== 'lift'));
    assert.equal(edges.at(-1)?.srcWayId, 1132928054);
    assert.equal(edges.at(-1)?.to, gondola);
  }
  assert(graph.edges.some(e => e.from === gondola && e.kind === 'lift' && e.isDownload));
});

test('the Presena Iconic descent reaches Sozzine without a lift or inferred link', () => {
  const route = routes.find(r => r.id === 'presena-to-sozzine');
  assert(route);
  const options = planIconicRoute(graph, route, summit, summit, { ...prefs, avoidSyntheticBridges: true }, [], at).routes;
  assert(options.length);
  for (const option of options) {
    const edges = option.legs.map(leg => byId.get(leg.edgeId)!);
    assert.equal(edges[0].from, summit);
    assert.equal(edges.at(-1)?.to, sozzine);
    assert(edges.every(e => e.srcWayId && e.kind !== 'lift' && !e.synthetic));
    assert(edges.some(e => e.from === entrance && e.srcWayId === 59204388));
    assert.equal(edges.at(-1)?.srcWayId, 206990317);
    assert.equal(Math.round(edges.reduce((m, e) => m + e.lengthM, 0) / 10), 905);
  }
});

test('the junction rule restores source direction and retracts bypasses only with matching evidence', () => {
  const restored = graph.edges.find(e => e.srcWayId === 225908937 && e.from === endOf39 && e.to === junction);
  assert(restored);
  const reverse = { ...restored, from: junction, to: endOf39, geometry: [...restored.geometry].reverse(),
    dropM: -restored.dropM };
  const duplicate = { ...reverse, id: 'duplicate', srcWayId: 59204384 };
  const shortcut: GraphEdge = { id: 'shortcut', from: endOf39, to: 'sn5630570204', kind: 'connector',
    geometry: [restored.geometry[0], graph.nodes.find(n => n.id === 'sn5630570204')!.point],
    lengthM: 131, dropM: -16, synthetic: true };
  const input = { ...graph, edges: [...graph.edges.map(e => e === restored ? reverse : e), duplicate, shortcut] };
  const source: RawWay = { id: 225908937, nodes: [13103171648, 13103171649],
    tags: { 'piste:type': 'downhill', 'piste:oneway': 'yes' },
    geometry: [{ lon: 10.580818, lat: 46.2382388 }, { lon: 10.5808076, lat: 46.238353 }] };
  const result = preserveMappedPisteJunctions(input, [source], entries, DEFAULT_GRAPH_CONSTANTS);
  assert.deepEqual(result.review, []);
  assert.deepEqual(result.applied, [{ wayId: 225908937, from: endOf39, to: junction, removed: 2 }]);
  const corrected = result.graph.edges.find(e => e.id === restored.id);
  assert.deepEqual(corrected?.geometry, restored.geometry);
  assert.equal(corrected?.dropM, restored.dropM);
  assert.equal(preserveMappedPisteJunctions(result.graph, [source], entries, DEFAULT_GRAPH_CONSTANTS).graph, result.graph);

  for (const changed of [
    { ...source, tags: { ...source.tags, 'piste:oneway': 'no' } },
    { ...source, geometry: [source.geometry[0], { lon: 10.58082, lat: 46.238353 }] },
  ]) {
    const result = preserveMappedPisteJunctions(input, [changed], entries, DEFAULT_GRAPH_CONSTANTS);
    assert.equal(result.graph, input);
    assert.equal(result.review.length, 1);
  }
});

test('Pra Rodont blocks the uphill crossing and preserves the mapped Campo Scuola exit', () => {
  const madonna: ResortGraph = JSON.parse(readFileSync(
    new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8',
  ));
  const carpet = 'n3337261213', runOut = 'n298988044', junction = 'n13728451216';
  const between = (a: string, b: string) => madonna.edges.filter(e =>
    e.from === a && e.to === b || e.from === b && e.to === a);
  assert.deepEqual(between(carpet, runOut).map(e => [e.from, e.to, e.srcWayId, e.kind]), [
    [runOut, carpet, 1595283690, 'piste'],
  ]);
  assert.deepEqual(between(carpet, junction).map(e => [e.from, e.to, e.srcWayId, e.kind, e.color]), [
    [carpet, junction, 1133477541, 'piste', 'blue'],
  ]);
  const route = planRoutes(madonna, {
    resortId: madonna.resortId, fromNodeId: carpet, toNodeId: 'n10567892028',
    prefs: { ...prefs, maxDifficulty: 'blue', avoidSyntheticBridges: true }, timing: { mode: 'now' },
  }, at).routes;
  assert(route.some(r => r.legs.map(l => l.toNodeId).join(',') === `${junction},n10567892028`));
});
