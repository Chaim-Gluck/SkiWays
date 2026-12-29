import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { GraphIndex } from '../src/routing/graphIndex';
import { fastestPathsTo, shortestPath } from '../src/routing/dijkstra';
import { planRoutes, routeForEdges } from '../src/routing/plan';
import { checkEdgeChain } from '../src/routing/routeAvailability';
import type { GraphEdge, GraphNode, ResortGraph } from '../src/types/domain';

const root = new URL('../public/resorts/', import.meta.url);
const load = (id: string): ResortGraph => JSON.parse(readFileSync(new URL(`${id}/graph.json`, root), 'utf8'));
const START = new Date('2026-12-29T09:00:00Z');
const WAIT = DEFAULT_PREFERENCES.speeds.liftWaitByType.gondola!;
const route = (graph: ResortGraph, fromNodeId: string, toNodeId: string, at = START) => {
  const { routes } = planRoutes(graph, { resortId: graph.resortId, fromNodeId, toNodeId, timing: { mode: 'now' },
    prefs: { ...DEFAULT_PREFERENCES, routeType: 'fewest_lifts' }, closedKeys: [] }, at);
  assert(routes[0]);
  return routes[0];
};

test('the Pinzolo-Campiglio Express is one ride with one wait, in both directions', () => {
  const graph = load('madonna-di-campiglio');
  const [low, mid, high] = [242496883, 223679396, 223679392].map(way => graph.edges.filter(edge => edge.liftWayId === way));
  const start = low.find(edge => !edge.isDownload)!.to;
  const end = high.find(edge => !edge.isDownload)!.to;
  for (const down of [false, true]) {
    const chain = [low, mid, high].map((edges, i) => edges.find(edge => !!edge.isDownload === (i === 0 ? !down : down))!);
    if (down) chain.reverse();
    assert.deepEqual([chain[0].from, chain[2].to], down ? [end, start] : [start, end]);
    const { stats, legs, steps } = routeForEdges(graph, DEFAULT_PREFERENCES, chain, 'ride', [], START)!;
    assert.equal(stats.liftCount, 1);
    assert.equal(stats.totalDurationS, WAIT + 220 + 430 + 210);
    assert.deepEqual(legs.map(leg => leg.durationS), down ? [WAIT + 210, 430, 220] : [WAIT + 220, 430, 210]);
    assert.equal(steps.length, 3);
  }
  // Boarding halfway still queues once.
  assert.equal(route(graph, mid.find(edge => !edge.isDownload)!.from, end).stats.totalDurationS, WAIT + 430 + 210);
});

test('coming back from Pinzolo, a skier can take Plaza instead of the first gondola section', () => {
  const graph = load('madonna-di-campiglio');
  const first = graph.edges.filter(edge => edge.liftWayId === 242496883);
  const station = first.find(edge => !edge.isDownload)!.to;
  const plazaTop = graph.edges.find(edge => edge.pisteRef === '120' && !graph.edges.some(other => other.pisteRef === '120' && other.to === edge.from))!.from;
  const brentaTop = graph.edges.find(edge => edge.pisteRef === '112' && edge.to === plazaTop)!.from;
  const end = graph.edges.find(edge => edge.liftWayId === 223679392 && !edge.isDownload)!.to;
  const firstSection = new Set(first.map(edge => edge.id));
  for (const from of [station, brentaTop]) {
    const options = (maxDifficulty: 'red' | 'black') => planRoutes(graph, { resortId: graph.resortId, fromNodeId: from, toNodeId: end, timing: { mode: 'now' },
      prefs: { ...DEFAULT_PREFERENCES, maxDifficulty }, closedKeys: [] }, START).routes
      .map(({ legs, steps, stats }) => ({ gondola: legs.some(leg => firstSection.has(leg.edgeId)), plaza: steps.some(step => step.ref === '120'), lifts: stats.liftCount }));
    const black = options('black');
    assert(black.some(({ gondola, plaza, lifts }) => !gondola && plaza && lifts === 1), from);
    assert(black.some(({ gondola, lifts }) => gondola && lifts === 1), from);
    assert(options('red').length > 0 && options('red').every(({ gondola, plaza }) => gondola && !plaza), from);
  }
});

const node = (id: string, i: number): GraphNode => ({ id, kind: 'lift_station', point: { lon: 10 + i / 100, lat: 46, ele: 1000 + i * 100 } });
const nodes = ['a', 'b', 'c', 'd'].map(node);
const lift = (id: string, from: string, to: string, extra: Partial<GraphEdge> = {}): GraphEdge => ({
  id, from, to, kind: 'lift', liftType: 'gondola', liftName: 'One', lengthM: 1000, dropM: 100, rideSeconds: 300, isDownload: false,
  geometry: [from, to].map(key => nodes.find(entry => entry.id === key)!.point), ...extra,
});
const world = (edges: GraphEdge[]): ResortGraph => ({ ...load('mount-hermon'), resortId: 'test', nodes, edges, points: [] });

test('a separate lift still has its own wait, and a mapped break in one lift does not', () => {
  const seconds = (second: Partial<GraphEdge>) => shortestPath(new GraphIndex(world([lift('1', 'a', 'b'), lift('2', 'b', 'c', second)])), 'a', 'c', DEFAULT_PREFERENCES, START)!.totalSeconds;
  assert.equal(seconds({}), 600 + WAIT);
  assert.equal(seconds({ liftName: 'Two' }), 600 + 2 * WAIT);
  assert.equal(seconds({ liftName: 'Two', liftType: 'chair_lift' }), 600 + WAIT + DEFAULT_PREFERENCES.speeds.liftWaitByType.chair_lift!);
});

test('staying aboard wins even when another way reaches the middle station sooner', () => {
  const graph = world([lift('1', 'a', 'b'), lift('2', 'b', 'c'),
    { ...lift('walk', 'a', 'b'), kind: 'connector', connectorKind: 'flat_traverse', liftType: undefined, liftName: undefined, rideSeconds: undefined, dropM: 0, lengthM: 640 }]);
  const index = new GraphIndex(graph);
  const middle = shortestPath(index, 'a', 'b', DEFAULT_PREFERENCES, START)!;
  assert.deepEqual(middle.edges.map(edge => edge.id), ['walk']);
  const best = shortestPath(index, 'a', 'c', DEFAULT_PREFERENCES, START)!;
  assert.deepEqual([best.edges.map(edge => edge.id), best.totalSeconds], [['1', '2'], 600 + WAIT]);
  const [found] = [...fastestPathsTo(index, 'a', new Set(['c']), DEFAULT_PREFERENCES, START, new Set())];
  assert.deepEqual([found.edges.map(edge => edge.id), found.totalSeconds], [['1', '2'], 600 + WAIT]);
  const closing = lift('2', 'b', 'c', { openingHours: 'Mo-Su 00:00-10:08' });
  const late = new Date(2026, 11, 29, 10, 0);
  assert.equal(checkEdgeChain(world([lift('1', 'a', 'b', { rideSeconds: 330 }), closing]), DEFAULT_PREFERENCES, [lift('1', 'a', 'b'), closing], [], late).allowed, true);
});

test('no route rides a lift away and straight back just to be aboard', () => {
  const graph = load('madonna-di-campiglio');
  const end = graph.edges.find(edge => edge.liftWayId === 223679392 && !edge.isDownload)!.to;
  for (const from of new Set(graph.edges.filter(edge => ['112', '120'].includes(edge.pisteRef ?? '')).flatMap(edge => [edge.from, edge.to]))) {
    for (const { legs } of planRoutes(graph, { resortId: graph.resortId, fromNodeId: from, toNodeId: end, timing: { mode: 'now' }, prefs: DEFAULT_PREFERENCES, closedKeys: [] }, START).routes) {
      const visited = [legs[0].fromNodeId, ...legs.map(leg => leg.toNodeId)];
      assert.equal(new Set(visited).size, visited.length, from);
    }
  }
});

test('no lift in any resort repeats its published ride time on each mapped piece', () => {
  for (const id of readdirSync(root).filter(name => !name.includes('.'))) {
    const pieces = new Map<string, GraphEdge[]>();
    for (const edge of load(id).edges) {
      if (edge.kind !== 'lift' || edge.liftWayId === undefined || !edge.rideSeconds) continue;
      const key = `${edge.liftWayId}|${!!edge.isDownload}`;
      pieces.set(key, [...pieces.get(key) ?? [], edge]);
    }
    for (const edges of pieces.values()) {
      const speeds = edges.map(edge => edge.lengthM / edge.rideSeconds!);
      assert(Math.max(...speeds) / Math.min(...speeds) < 1.1, `${id} ${edges[0].liftName}`);
    }
  }
  const rasciesa = load('sella-ronda').edges.filter(edge => /Rasciesa/.test(edge.liftName ?? '') && !edge.isDownload);
  assert(rasciesa.length > 5);
  const bottom = rasciesa.find(edge => !rasciesa.some(other => other.to === edge.from))!.from;
  const top = rasciesa.find(edge => !rasciesa.some(other => other.from === edge.to))!.to;
  const ride = route(load('sella-ronda'), bottom, top);
  assert.equal(ride.stats.liftCount, 1);
  assert(ride.stats.totalDurationS < 15 * 60, String(ride.stats.totalDurationS));
});
