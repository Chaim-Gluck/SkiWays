import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { graphWithPisteStops, planItinerary } from '../src/routing/itinerary';
import { buildRoutePath, snapToRoute } from '../src/routing/navigation';
import { findLongestRuns, planRoutes, routeForEdges, routeForNavigation } from '../src/routing/plan';
import { planWithApproach } from '../src/routing/approach';
import { descentPlanSections, descentPlanStops, unchangedDescentSections } from '../src/routing/descentPlanStops';
import { findRouteStart } from '../src/routing/routeStart';
import type { GraphEdge, GraphNode, ResortGraph, RouteRequest } from '../src/types/domain';
import { insertItineraryPoint, type OrderedPoint } from '../src/utils/itineraryPoints';

const top: GraphNode = { id: 'top', kind: 'lift_station', point: { lon: 10, lat: 46.006, ele: 1500 } };
const bottom: GraphNode = { id: 'bottom', kind: 'lift_station', point: { lon: 10, lat: 46, ele: 1200 } };
const bend = { lon: 10.001, lat: 46.003, ele: 1350 };
const piste: GraphEdge = {
  id: 'piste', from: top.id, to: bottom.id, kind: 'piste',
  geometry: [top.point, bend, bottom.point], lengthM: 730, dropM: -300, color: 'blue',
};
const lift: GraphEdge = {
  id: 'lift', from: bottom.id, to: top.id, kind: 'lift',
  geometry: [bottom.point, top.point], lengthM: 690, dropM: 300, liftType: 'gondola', rideSeconds: 240,
};
const graph: ResortGraph = {
  resortId: 'fixture', generatedAt: '', nodes: [top, bottom], edges: [piste, lift], points: [], warnings: [],
};
const now = new Date(2026, 11, 16, 11);
const request: RouteRequest = {
  resortId: 'fixture', fromNodeId: top.id, toNodeId: bottom.id, timing: { mode: 'now' },
  prefs: { ...DEFAULT_PREFERENCES, routeType: 'fastest' },
};

test('divider insertion keeps exact stop order, IDs, labels and piste anchors', () => {
  const start: OrderedPoint = { nodeId: 'pin-a', label: 'Pinned start', anchor: {
    nodeId: 'pin-a', candidate: { edge: piste, point: bend },
  } };
  const finish = { nodeId: bottom.id, label: 'Meet here' };
  const first = { id: 'via-2', nodeId: top.id } as const;
  const second = { id: 'via-5', nodeId: 'junction' } as const;
  const chosen = { nodeId: 'new' };
  const original = [start, first, second, finish];
  assert.deepEqual(insertItineraryPoint(original, 'before-start', chosen), [chosen, start, first, second, finish]);
  assert.deepEqual(insertItineraryPoint(original, 'before-via-2', chosen), [start, chosen, first, second, finish]);
  assert.deepEqual(insertItineraryPoint(original, 'before-via-5', chosen), [start, first, chosen, second, finish]);
  assert.deepEqual(insertItineraryPoint(original, 'before-destination', chosen), [start, first, second, chosen, finish]);
  assert.deepEqual(insertItineraryPoint(original, 'after-destination', chosen), [start, first, second, finish, chosen]);
  assert.equal(insertItineraryPoint(original, 'before-via-1', chosen), null);
  assert.equal(insertItineraryPoint(original, 'before-start', { nodeId: null }), null);
  assert.deepEqual(original, [start, first, second, finish]);
});

test('unselected endpoints are not promoted to stops and an in-progress lift stays first', () => {
  const empty = { nodeId: null };
  const station = { nodeId: bottom.id };
  const inLift: OrderedPoint = { nodeId: 'in-lift', anchor: {
    nodeId: 'in-lift', candidate: { edge: lift, point: { lon: 10, lat: 46.003, ele: 1350 } },
  } };
  assert.equal(insertItineraryPoint([empty, empty], 'before-start', station), null);
  assert.equal(insertItineraryPoint([empty, empty], 'after-destination', station), null);
  assert.equal(insertItineraryPoint([inLift, station], 'before-start', { nodeId: top.id }), null);
  assert.equal(insertItineraryPoint([station, station], 'before-destination', inLift), null);
  assert.equal(insertItineraryPoint([station, station], 'after-destination', inLift), null);
  assert.deepEqual(insertItineraryPoint([station, station], 'before-start', inLift), [inLift, station, station]);
});

test('ordered pins on one piste split the mapped direction and preserve parent closures', () => {
  const stop = { lon: 10.0005, lat: 46.0045, ele: null };
  const finish = { lon: 10.0005, lat: 46.0015, ele: null };
  const pinned = graphWithPisteStops(graph, [
    { nodeId: 'finish', candidate: { edge: piste, point: finish } },
    { nodeId: 'stop', candidate: { edge: piste, point: stop } },
  ]);
  assert(pinned);
  const segments = pinned.edges.filter(edge => edge.routeStartParentId === piste.id);
  assert.deepEqual(segments.map(edge => [edge.from, edge.to]), [['top', 'stop'], ['stop', 'finish'], ['finish', 'bottom']]);
  assert(segments[1].geometry.includes(bend));
  assert(Math.abs(segments.reduce((n, edge) => n + edge.lengthM, 0) - piste.lengthM) < 0.001);
  const route = planItinerary(pinned, { ...request, toNodeId: 'finish' }, ['stop'], now).routes[0];
  assert(route);
  assert.deepEqual(route.waypoints, [{ nodeId: 'stop', afterLeg: 0 }]);
  assert.equal(route.legs.at(-1)?.toNodeId, 'finish');
  assert.equal(planItinerary(pinned, { ...request, toNodeId: 'finish', closedKeys: ['edge:piste'] }, ['stop'], now).routes.length, 0);
  assert.deepEqual(routeForNavigation(pinned, request.prefs, route, [], now)?.waypoints, route.waypoints);
  assert.equal(findRouteStart(graph, { ...bottom.point, lat: 46.0015 }, 15, false).candidates.length, 0);
});

test('an itinerary can return to its start and GPS snapping can stay within the current section', () => {
  const route = planItinerary(graph, { ...request, toNodeId: top.id }, [bottom.id], now).routes[0];
  assert(route);
  assert.deepEqual(route.legs.map(leg => leg.edgeId), ['piste', 'lift']);
  const path = buildRoutePath(route, id => graph.edges.find(edge => edge.id === id)?.geometry.map(({ lon, lat }) => [lon, lat]));
  assert.equal(snapToRoute(path, top.point.lon, top.point.lat, 0, 0)?.leg, 0);
  assert.equal(snapToRoute(path, top.point.lon, top.point.lat, 1)?.leg, 1);
});

test('a constrained loop uses only the approved options in each direction and still honors ability and closures', () => {
  const easier = { ...piste, id: 'easier', color: 'green' as const, pisteName: 'Easy' };
  const harder = { ...piste, id: 'harder', color: 'red' as const, pisteName: 'Red' };
  const shortcut = { ...piste, id: 'unverified', color: 'green' as const, lengthM: 25 };
  const signed = { ...graph, edges: [easier, harder, shortcut, lift] };
  const options = { ...request, toNodeId: top.id, prefs: { ...request.prefs, maxDifficulty: 'blue' as const } };
  const approved = [new Set([easier.id, harder.id]), new Set([lift.id])];
  const result = planItinerary(signed, options, [bottom.id], now, approved);
  assert.deepEqual(result.routes.map(route => route.legs.map(leg => leg.edgeId)), [[easier.id, lift.id]]);
  assert.deepEqual(result.routes[0].waypoints, [{ nodeId: bottom.id, afterLeg: 0 }]);
  const unavailable = planItinerary(signed, { ...options, closedKeys: [`edge:${easier.id}`] }, [bottom.id], now, approved);
  assert.equal(unavailable.routes.length, 0);
  assert.equal(unavailable.error?.params?.count, 1);
});

test('the approach joins the exact descent once and skips the prefix at the entry', () => {
  const main = (arrival: Date) => {
    const replay = routeForEdges(graph, request.prefs, [piste], 'selected-run', [], arrival);
    assert(replay);
    return { routes: [{ ...replay, fixedDescentStart: 0 }] };
  };
  const combined = planWithApproach(graph, request, bottom.id, top.id, now, main).routes[0];
  assert(combined);
  assert.deepEqual(combined.legs.map(leg => leg.edgeId), [lift.id, piste.id]);
  assert.deepEqual(combined.waypoints, [{ nodeId: top.id, afterLeg: 0 }]);
  assert.equal(routeForNavigation(graph, request.prefs, combined, [], now)?.fixedDescentStart, 1);
  assert.equal(planWithApproach(graph, request, top.id, top.id, now, main).routes[0].legs.length, 1);
  assert.equal(planWithApproach(graph, { ...request, closedKeys: ['edge:lift'] }, bottom.id, top.id, now, main).error?.key,
    'app.approach.noRoute');
});

test('a longest descent exports junctions and piste transitions that can be edited with the waypoint planner', () => {
  const junction = { id: 'junction', kind: 'junction', point: { lon: 10, lat: 46.0045, ele: 1450 } } satisfies GraphNode;
  const fragment = { id: 'split', kind: 'junction', point: { lon: 10, lat: 46.003, ele: 1380 } } satisfies GraphNode;
  const transition = { id: 'transition', kind: 'junction', point: { lon: 10, lat: 46.0015, ele: 1300 } } satisfies GraphNode;
  const detour = { id: 'detour', kind: 'junction', point: { lon: 10.001, lat: 46.002, ele: 1350 } } satisfies GraphNode;
  const runEdge = (id: string, a: GraphNode, b: GraphNode, pisteRef: string): GraphEdge => ({
    ...piste, id, from: a.id, to: b.id, geometry: [a.point, b.point], lengthM: 200,
    dropM: b.point.ele! - a.point.ele!, pisteRef,
  });
  const chain = [
    runEdge('a', top, junction, '1'), runEdge('b', junction, fragment, '1'),
    runEdge('c', fragment, transition, '1'), runEdge('d', transition, bottom, '2'),
  ];
  const withBranches = { ...graph, nodes: [...graph.nodes, junction, fragment, transition, detour],
    edges: [...chain, lift, runEdge('alternate', junction, detour, '3'), runEdge('return', detour, transition, '3')] };
  const main = (arrival: Date) => {
    const replay = routeForEdges(withBranches, request.prefs, chain, 'selected-run', [], arrival);
    assert(replay);
    return { routes: [{ ...replay, fixedDescentStart: 0 }] };
  };
  const exact = main(now).routes[0];
  const stops = descentPlanStops(withBranches, exact);
  assert.deepEqual(stops, [junction.id, fragment.id, transition.id]);
  assert.deepEqual(exact.legs.map(leg => leg.edgeId), chain.map(edge => edge.id));
  const approached = planWithApproach(withBranches, request, bottom.id, top.id, now, main).routes[0];
  assert(approached);
  assert.deepEqual(descentPlanStops(withBranches, approached), [top.id, junction.id, fragment.id, transition.id]);
  const editedStops = [junction.id, detour.id, transition.id];
  const constraints = unchangedDescentSections(descentPlanSections(exact, stops), [top.id, ...editedStops, bottom.id]);
  assert.deepEqual(constraints, [new Set(['a']), null, null, new Set(['d'])]);
  const edited = planItinerary(withBranches, request, editedStops, now, constraints).routes[0];
  assert(edited);
  assert.deepEqual(edited.legs.map(leg => leg.edgeId), ['a', 'alternate', 'return', 'd']);
});

test('Madonna keeps the branch of piste 60 via the junction with 71 instead of taking 64', () => {
  const madonna: ResortGraph = JSON.parse(readFileSync(
    new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8',
  ));
  const run = findLongestRuns(madonna, DEFAULT_PREFERENCES, 1)[0];
  assert(run);
  const exact = routeForEdges(madonna, DEFAULT_PREFERENCES, run.edges, 'longest-run', [], now);
  assert(exact);
  const descent = { ...exact, fixedDescentStart: 0 };
  const stops = descentPlanStops(madonna, descent);
  const fork = 'n2661416352', junction = 'n583063801', downstream = 'n529913545';
  const between = stops.slice(stops.indexOf(fork) + 1, stops.indexOf(downstream));
  assert(between.includes(junction));
  const request: RouteRequest = { resortId: madonna.resortId, fromNodeId: fork, toNodeId: downstream,
    timing: { mode: 'now' }, prefs: { ...DEFAULT_PREFERENCES, routeType: 'fastest' } };
  const edges = new Map(madonna.edges.map(edge => [edge.id, edge]));
  const uses64 = (route: typeof exact) => route.legs.some(leg => edges.get(leg.edgeId)?.pisteRef === '64');
  assert(planRoutes(madonna, request, now).routes.some(uses64));
  const allowed = unchangedDescentSections(descentPlanSections(descent, stops), [fork, ...between, downstream]);
  const edited = planItinerary(madonna, request, between, now, allowed).routes;
  assert(edited.length);
  assert(edited.every(route => !uses64(route) && route.waypoints?.some(stop => stop.nodeId === junction)));
});

test('the approach consumes time before checking the loop’s lifts', () => {
  const closesSoon = { ...lift, openingHours: '08:30-11:01' };
  const timed = { ...graph, edges: [piste, closesSoon] };
  const at = new Date(2026, 11, 16, 11, 0, 30);
  const result = planWithApproach(timed, request, top.id, bottom.id, at, arrival =>
    planItinerary(timed, { ...request, fromNodeId: bottom.id, toNodeId: top.id }, [], arrival, [new Set([lift.id])]));
  assert.equal(result.routes.length, 0);
  assert.equal(result.error?.key, 'app.waypoints.noSegment');
});

test('the Fortini loop keeps distinct returns via pistes 50 and 54', () => {
  const madonna: ResortGraph = JSON.parse(readFileSync(
    new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8',
  ));
  const fortini = 'n8669583370';
  const waypoint = 'n603386130';
  const options: RouteRequest = {
    resortId: madonna.resortId, fromNodeId: fortini, toNodeId: fortini, timing: { mode: 'now' },
    prefs: DEFAULT_PREFERENCES,
  };
  const { routes } = planItinerary(madonna, options, [waypoint], now);
  const returns = routes.map(route => {
    const stop = route.waypoints?.[0];
    assert(stop && stop.nodeId === waypoint);
    assert.equal(route.legs[stop.afterLeg].toNodeId, waypoint);
    return route.legs.slice(stop.afterLeg + 1);
  });
  assert(returns.some(legs => legs.some(leg => leg.edgeId === 'e76')));
  const piste50 = new Set(madonna.edges.filter(edge => edge.pisteRef === '50').map(edge => edge.id));
  assert(returns.some(legs => !legs.some(leg => leg.edgeId === 'e76') && legs.some(leg => piste50.has(leg.edgeId))));
  const closed = planItinerary(madonna, { ...options, closedKeys: ['edge:e76'] }, [waypoint], now).routes;
  assert(closed.length > 0 && closed.every(route => !route.legs.some(leg => leg.edgeId === 'e76')));
});

test('a later segment cannot board a lift that closes en route to a waypoint', () => {
  const timedLift = { ...lift, openingHours: '08:30-11:01' };
  const start = new Date(2026, 11, 16, 11, 0, 30);
  const timedGraph = { ...graph, edges: [piste, timedLift] };
  const result = planItinerary(timedGraph, { ...request, toNodeId: top.id }, [bottom.id], start);
  assert.equal(result.routes.length, 0);
  assert.deepEqual(result.error, { key: 'app.waypoints.noSegment', params: { count: 2 } });
  const target = new Date(2026, 11, 16, 10, 50).toISOString();
  const back = planItinerary(timedGraph, { ...request, toNodeId: top.id, timing: { mode: 'arrive_by', time: target } },
    [bottom.id], start).routes[0];
  assert(back);
  assert.equal(back.stats.timingMode, 'arrive_by');
  assert(Math.abs(Date.parse(back.stats.arriveTime!) - Date.parse(target)) <= 2);
});
