import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { resolveClosedEdgeIds } from '../src/routing/closures';
import { edgeCost } from '../src/routing/cost';
import { planRoutes, routeForNavigation } from '../src/routing/plan';
import { findRouteStart, graphWithRouteStart, type TapDistancePx } from '../src/routing/routeStart';
import { haversineM } from '../src/utils/geo';
import { pointNameForNode } from '../src/utils/pointNames';
import type { GraphEdge, GraphNode, ResortGraph } from '../src/types/domain';

const a: GraphNode = { id: 'a', kind: 'lift_station', point: { lon: 10, lat: 46, ele: 1200 } };
const b: GraphNode = { id: 'b', kind: 'lift_station', point: { lon: 10, lat: 46.002, ele: 1400 } };
const cut = { lon: 10, lat: 46.001, ele: null };
const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'red' as const, routeType: 'fastest' as const };
const start = new Date(2026, 11, 16, 12);

function edge(id: string, from: GraphNode, to: GraphNode, props: Partial<GraphEdge> = {}): GraphEdge {
  return {
    id, from: from.id, to: to.id, geometry: [from.point, to.point], lengthM: 300,
    dropM: to.point.ele! - from.point.ele!, kind: 'piste', pisteName: 'Main', pisteRef: '45', color: 'red', ...props,
  };
}

function graph(nodes: GraphNode[], edges: GraphEdge[]): ResortGraph {
  return { resortId: 'fixture', generatedAt: '', nodes, edges, points: [], warnings: [] };
}

function tapScale(tap: GraphNode['point'], pixelsPerM = 1): TapDistancePx {
  return point => haversineM(tap, { ...point, ele: null }) * pixelsPerM;
}

test('map pins on named stations and piste endpoints can use the same point name as search', () => {
  const resort: ResortGraph = JSON.parse(readFileSync(new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8'));
  for (const name of ['Fortini Express (bottom)', '49 Zeledria (top)']) {
    const point = resort.points.find(item => item.name.startsWith(name));
    assert.ok(point);
    const node = resort.nodes.find(item => item.id === point.nodeId);
    assert.ok(node);
    assert.equal(node.name, undefined);
    for (const allowLift of [true, false]) {
      const match = findRouteStart(resort, node.point, 32, allowLift, tapScale(node.point, 4));
      assert.equal(match.node?.id, node.id);
      assert.equal(pointNameForNode(resort.points, match.node!.id), point.name);
    }
  }
  assert.equal(pointNameForNode(resort.points, 'unmapped-node'), undefined);
});

test('map taps prefer an endpoint within 28 pixels and 60 m without changing GPS matching', () => {
  const base = graph([a, b], [edge('run', b, a)]);
  const tap = { ...a.point, lat: a.point.lat + 0.00012 };
  const nodeM = haversineM(tap, a.point);
  const near = tapScale(tap, 27.9 / nodeM);
  const far = tapScale(tap, 28.1 / nodeM);

  for (const allowLift of [true, false]) {
    assert.equal(findRouteStart(base, tap, 32, allowLift, near).node?.id, a.id);
    const precise = findRouteStart(base, tap, 32, allowLift, far);
    assert.equal(precise.node, null);
    assert.equal(precise.candidates[0]?.point.lat, tap.lat);
  }
  assert.equal(findRouteStart(base, tap, 32).candidates[0]?.edge.id, 'run');

  // Node snapping still works at lower zoom, beyond the 32 m mid-edge search.
  const insideCap = { ...a.point, lat: a.point.lat + 0.00053 };
  assert.equal(findRouteStart(base, insideCap, 32, false, tapScale(insideCap, 0.4)).node?.id, a.id);

  const beyondCap = { ...a.point, lat: a.point.lat + 0.00055 };
  const zoomedOut = tapScale(beyondCap, 0.4);
  const capped = findRouteStart(base, beyondCap, 32, false, zoomedOut);
  assert.equal(capped.node, null);
  assert.equal(capped.candidates[0]?.point.lat, beyondCap.lat);

  const closeTap = { ...a.point, lat: a.point.lat + 0.000014 };
  const zoomedIn = tapScale(closeTap, 20);
  const closePin = findRouteStart(base, closeTap, 32, false, zoomedIn);
  assert.equal(closePin.node, null);
  assert.equal(closePin.candidates[0]?.point.lat, closeTap.lat);
});

test('a precise tap on a different piste is not captured by a nearby station', () => {
  const parallelA = { ...a, id: 'parallel-a', point: { ...a.point, lon: 10.0005, lat: 45.9993 } };
  const parallelB = { ...b, id: 'parallel-b', point: { ...b.point, lon: 10.0005 } };
  const base = graph([a, b, parallelA, parallelB], [edge('run', b, a), edge('parallel', parallelB, parallelA)]);
  const tap = { ...parallelA.point, lat: 46.00007 };
  const result = findRouteStart(base, tap, 32, false, tapScale(tap, 0.5));
  assert.equal(result.node, null);
  assert.deepEqual(result.candidates.map(c => c.edge.id), ['parallel']);
});

test('a mid-piste origin follows the remaining one-way geometry and inherits closures and difficulty', () => {
  const piste = edge('run', b, a);
  const base = graph([a, b], [piste]);
  const chosen = findRouteStart(base, cut, 30);
  assert.equal(chosen.node, null);
  assert.equal(chosen.candidates.length, 1);
  const planned = graphWithRouteStart(base, { nodeId: 'pin', candidate: chosen.candidates[0] });
  assert(planned);
  assert.equal(base.edges.length, 1);
  const suffix = planned.edges.at(-1)!;
  assert.equal(suffix.to, a.id);
  assert.equal(suffix.geometry[0].lat, cut.lat);
  assert(Math.abs(suffix.lengthM - 150) < 0.1);
  assert(!planned.edges.some(e => e.to === 'pin'));
  const request = { resortId: base.resortId, fromNodeId: 'pin', toNodeId: a.id, timing: { mode: 'now' as const }, prefs };
  const route = planRoutes(planned, request).routes[0];
  assert(route);
  for (const key of ['edge:run', 'piste:45~Main']) {
    assert(resolveClosedEdgeIds(planned, [key]).has(suffix.id));
    assert.equal(planRoutes(planned, { ...request, closedKeys: [key] }).routes.length, 0);
    assert.equal(routeForNavigation(planned, prefs, route, [key], start), null);
  }
  assert.equal(planRoutes(planned, { ...request, toNodeId: b.id }).routes.length, 0);
  assert.equal(planRoutes(planned, { ...request, prefs: { ...prefs, maxDifficulty: 'blue' } }).routes.length, 0);
  assert.equal(findRouteStart(base, b.point, 30).node?.id, b.id);
  assert.equal(findRouteStart(base, { ...cut, lon: 11 }, 30).candidates.length, 0);
});

test('coincident slopes and lifts are distinct choices, including both mapped lift directions', () => {
  const up = edge('up', a, b, { kind: 'lift', liftName: 'Gondola', liftType: 'gondola', rideSeconds: 240 });
  const down = edge('down', b, a, { ...up, id: 'down', from: b.id, to: a.id, isDownload: true, geometry: [b.point, a.point] });
  const piste = edge('piste', b, a);
  const base = graph([a, b], [up, down, piste, edge('fake', b, a, { synthetic: true })]);
  const chosen = findRouteStart(base, cut, 30);
  assert.deepEqual(chosen.candidates.map(c => c.edge.id).sort(), ['down', 'piste', 'up']);
  const candidate = chosen.candidates.find(c => c.edge.id === 'up')!;
  const planned = graphWithRouteStart(base, { nodeId: 'pin', candidate })!;
  const suffix = planned.edges.at(-1)!;
  assert.equal(suffix.to, b.id);
  assert(Math.abs(edgeCost(suffix, prefs, start).seconds - 120) < 0.1);
  assert(edgeCost(up, prefs, start).seconds > 240);
  assert.equal(edgeCost(suffix, { ...prefs, allowedLiftTypes: [] }, start).allowed, false);
  assert(resolveClosedEdgeIds(planned, ['lift:Gondola']).has(suffix.id));
});

test('an onboard route cannot leave at an internal lift split and inherits each parent restriction', () => {
  const middle: GraphNode = { id: 'middle', kind: 'junction', point: { lon: 10, lat: 46.001, ele: 1300 } };
  const fields: Partial<GraphEdge> = { kind: 'lift', liftName: 'Gondola', liftType: 'gondola', rideSeconds: 120 };
  const first = edge('first', a, middle, fields);
  const second = edge('second', middle, b, fields);
  const unsafeExit = edge('exit', middle, a);
  const base = graph([a, middle, b], [first, second, unsafeExit]);
  assert.equal(findRouteStart(base, middle.point, 32, true, tapScale(middle.point)).node, null);
  const chosen = findRouteStart(base, { ...cut, lat: 46.0005 }, 30).candidates.find(c => c.edge.kind === 'lift');
  assert(chosen);
  const planned = graphWithRouteStart(base, { nodeId: 'pin', candidate: chosen });
  assert(planned);
  const routeFromPin = (toNodeId: string, closedKeys: string[] = []) => planRoutes(planned, {
    resortId: base.resortId, fromNodeId: 'pin', toNodeId, timing: { mode: 'now' }, prefs, closedKeys,
  }).routes[0];
  const route = routeFromPin(b.id);
  assert(route);
  assert(Math.abs(route.stats.totalDurationS - 180) < 0.1);
  assert.equal(route.steps[0].alreadyOnLift, true);
  assert(!routeFromPin(middle.id));
  assert(!routeFromPin(a.id));
  assert(!routeFromPin(b.id, ['edge:second']));
  assert.equal(findRouteStart(graph([a, middle, b], [first]), { ...cut, lat: 46.0005 }, 30).candidates.length, 0);
});
