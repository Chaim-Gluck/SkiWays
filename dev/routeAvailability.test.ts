import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GraphEdge, Preferences, ResortGraph, RouteType } from '../src/types/domain';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { edgeClosureKeys, resolveClosedEdgeIds } from '../src/routing/closures';
import { mergeCurrentClosures } from '../src/routing/closurePolicy';
import { checkEdgeChain, closedRemainingEdges, heldClosureEdges } from '../src/routing/routeAvailability';
import { findLongestRun, findLongestRuns, planRoutes, routeForEdges, routeForNavigation } from '../src/routing/plan';
import { buildEffectiveGraph } from '../src/routing/customGraph';

const START = new Date(2026, 10, 16, 12, 0);

function fixture(): ResortGraph {
  const nodes = [
    { id: 'a', kind: 'junction' as const, point: { lon: 7.6, lat: 45.9, ele: 1210 } },
    { id: 'b', kind: 'junction' as const, point: { lon: 7.602, lat: 45.9, ele: 1206 } },
    { id: 'c', kind: 'junction' as const, point: { lon: 7.61, lat: 45.9, ele: 1100 } },
    { id: 'd', kind: 'junction' as const, point: { lon: 7.6, lat: 45.91, ele: 1200 } },
  ];
  const edge = (id: string, from: number, to: number, lengthM: number, fields: Partial<GraphEdge>): GraphEdge => ({
    id, from: nodes[from].id, to: nodes[to].id, kind: 'piste',
    geometry: [nodes[from].point, nodes[to].point],
    lengthM, dropM: nodes[to].point.ele - nodes[from].point.ele, color: 'blue', ...fields,
  });
  return {
    resortId: 'cervinia-zermatt', generatedAt: '2026-11-16T08:00:00.000Z', nodes, points: [], warnings: [],
    edges: [
      edge('ab', 0, 1, 200, { pisteName: 'First', pisteRef: '1', srcWayId: 1 }),
      edge('ba', 1, 0, 200, { kind: 'connector', connectorKind: 'flat_traverse', pisteName: 'First', pisteRef: '1', srcWayId: 1 }),
      edge('bc', 1, 2, 800, { pisteName: 'Second', pisteRef: '2', srcWayId: 2 }),
      edge('ad', 0, 3, 1000, { pisteName: 'Alternative', pisteRef: '3', srcWayId: 3 }),
      edge('dc', 3, 2, 1000, { pisteName: 'Alternative end', pisteRef: '4', srcWayId: 4 }),
    ],
  };
}

test('named piste closures include proven connector twins but not a deliberate custom connector', () => {
  const graph = fixture();
  graph.edges.push({ ...graph.edges[1], id: 'custom', custom: true, synthetic: true });
  assert.deepEqual([...resolveClosedEdgeIds(graph, ['piste:1~First'])].sort(), ['ab', 'ba']);
  assert(!edgeClosureKeys(graph.edges.at(-1)!).includes('piste:1~First'));
});

test('custom-node split descendants retain closure ownership, and replay cannot use stale parent IDs', () => {
  const graph = fixture();
  const split = buildEffectiveGraph(graph, [{
    id: 'user-split', attachEdgeId: 'ab', point: { lon: 7.601, lat: 45.9, ele: 1208 },
  }], []);
  const ids = resolveClosedEdgeIds(split, ['piste:1~First']);
  const descendants = split.edges.filter(edge => edge.id.startsWith('ceff-ab-'));
  assert.equal(descendants.length, 2);
  assert(descendants.every(edge => ids.has(edge.id)));
  assert(ids.has('ba'));
  assert.equal(routeForEdges(split, DEFAULT_PREFERENCES, [graph.edges[0]], 'stale', [], START), null);
});

test('manual decisions win, expired or arrive-by reports add no restrictions, and inputs are not mutated', () => {
  const manual = ['piste:1~First'];
  const source = { enabled: true, eligible: true, validUntil: START.getTime() + 1000, keys: ['edge:bc'] };
  assert.deepEqual(mergeCurrentClosures(manual, source, 'now', START.getTime()), ['piste:1~First', 'edge:bc']);
  assert.deepEqual(mergeCurrentClosures([], source, 'now', START.getTime()), ['edge:bc']);
  // The skier's open mark beats the report, but never the skier's own closure.
  assert.deepEqual(mergeCurrentClosures([], { ...source, opened: ['edge:bc'] }, 'now', START.getTime()), []);
  assert.deepEqual(mergeCurrentClosures(['edge:bc'], { ...source, opened: ['edge:bc'] }, 'now', START.getTime()), ['edge:bc']);
  assert.deepEqual(mergeCurrentClosures(manual, { ...source, keys: [] }, 'now', START.getTime()), manual);
  assert.deepEqual(mergeCurrentClosures(manual, source, 'arrive_by', START.getTime()), manual);
  assert.deepEqual(mergeCurrentClosures(manual, source, 'now', source.validUntil - 1), ['piste:1~First', 'edge:bc']);
  assert.deepEqual(mergeCurrentClosures(manual, source, 'now', source.validUntil), manual);
  assert.deepEqual(mergeCurrentClosures(manual, source, 'now', source.validUntil + 1), manual);
  assert.deepEqual(mergeCurrentClosures(manual, { ...source, enabled: false }, 'now', START.getTime()), manual);
  assert.deepEqual(mergeCurrentClosures(manual, { ...source, eligible: false }, 'now', START.getTime()), manual);
  assert.deepEqual(manual, ['piste:1~First']);
});

test('all A-to-B objectives and both longest surfaces honor the same closure set', () => {
  const graph = fixture();
  const closedKeys = ['piste:1~First'];
  for (const routeType of ['balanced', 'fastest', 'fewest_lifts', 'preferred', 'longest'] satisfies RouteType[]) {
    const prefs: Preferences = { ...DEFAULT_PREFERENCES, routeType };
    const result = planRoutes(graph, { resortId: graph.resortId, fromNodeId: 'a', toNodeId: 'c', timing: { mode: 'now' }, prefs, closedKeys });
    assert(result.routes.length > 0, routeType);
    assert(result.routes.every(route => route.legs.every(leg => leg.edgeId !== 'ab' && leg.edgeId !== 'ba')), routeType);
    assert(result.routes.some(route => route.legs.some(leg => leg.edgeId === 'ad')), routeType);
  }
  const runs = findLongestRuns(graph, DEFAULT_PREFERENCES, 3, closedKeys);
  assert(runs.length > 0);
  assert(runs.every(run => run.edges.every(edge => edge.id !== 'ab' && edge.id !== 'ba')));
  const single = findLongestRun(graph, DEFAULT_PREFERENCES, closedKeys);
  assert(single && single.edges.every(edge => edge.id !== 'ab' && edge.id !== 'ba'));
});

test('replay and navigation start revalidate closures, graph identity, preferences and opening hours', () => {
  const graph = fixture();
  const chain = [graph.edges[0], graph.edges[2]];
  const route = routeForEdges(graph, DEFAULT_PREFERENCES, chain, 'valid', [], START);
  assert(route && route.legs.length === 2);
  assert.equal(routeForEdges(graph, DEFAULT_PREFERENCES, chain, 'closed', ['edge:bc'], START), null);
  assert.equal(routeForNavigation(graph, DEFAULT_PREFERENCES, route, ['edge:bc'], START), null);
  assert(routeForNavigation(graph, DEFAULT_PREFERENCES, route, [], START));
  const changed: ResortGraph = { ...graph, edges: graph.edges.map(edge => edge.id === 'bc' ? { ...edge, from: 'd' } : edge) };
  assert.equal(routeForNavigation(changed, DEFAULT_PREFERENCES, route, [], START), null);
  assert.equal(checkEdgeChain(graph, DEFAULT_PREFERENCES, [graph.edges[0], graph.edges[4]], [], START).allowed, false);
  assert.equal(checkEdgeChain(graph, DEFAULT_PREFERENCES, chain, [], new Date('invalid')).allowed, false);
  const offPiste: ResortGraph = { ...graph, edges: graph.edges.map(edge => edge.id === 'bc' ? { ...edge, offPiste: true } : edge) };
  assert.equal(routeForNavigation(offPiste, DEFAULT_PREFERENCES, route, [], START), null);
  const harder: ResortGraph = { ...graph, edges: graph.edges.map(edge => edge.id === 'bc' ? { ...edge, color: 'black' as const } : edge) };
  assert.equal(routeForNavigation(harder, { ...DEFAULT_PREFERENCES, maxDifficulty: 'blue' }, route, [], START), null);
  const synthetic: ResortGraph = { ...graph, edges: graph.edges.map(edge => edge.id === 'bc' ? { ...edge, synthetic: true } : edge) };
  assert.equal(routeForNavigation(synthetic, { ...DEFAULT_PREFERENCES, avoidSyntheticBridges: true }, route, [], START), null);
  const lift: GraphEdge = { ...graph.edges[0], id: 'lift', kind: 'lift', liftName: 'Example', liftType: 'chair_lift', openingHours: '08:00-10:00' };
  const liftGraph = { ...graph, edges: [lift] };
  assert.equal(routeForEdges(liftGraph, DEFAULT_PREFERENCES, [lift], 'hours', [], START), null);
  const openLift = { ...lift, openingHours: '08:00-17:00' };
  assert.equal(routeForEdges({ ...graph, edges: [openLift] }, { ...DEFAULT_PREFERENCES, allowedLiftTypes: [] }, [openLift], 'types', [], START), null);
});

test('only remaining closed edges block navigation and expiry does not silently clear a prior block', () => {
  const graph = fixture();
  const route = routeForEdges(graph, DEFAULT_PREFERENCES, [graph.edges[0], graph.edges[2]], 'active', [], START);
  assert(route);
  assert.deepEqual(closedRemainingEdges(route, new Set(['ab']), 1), []);
  assert.deepEqual(closedRemainingEdges(route, new Set(['bc']), 1), ['bc']);
  assert.deepEqual(closedRemainingEdges(route, new Set(['ad']), 0), []);
  assert.deepEqual(heldClosureEdges(route, ['bc'], [], 0), ['bc']);
  assert.deepEqual(heldClosureEdges(route, ['bc'], [], 2), []);
  assert.deepEqual(heldClosureEdges(route, [], [], 0), []);
});
