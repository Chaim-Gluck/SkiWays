import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildResortGraph } from '../pipeline/lib/buildGraph';
import { normalizeLift } from '../pipeline/lib/normalize';
import { DEFAULT_GRAPH_CONSTANTS } from '../src/config/graphConstants';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { parseIconicRoutes } from '../src/data/iconicRoutes';
import { planIconicRoute, planNearestIconicRoute } from '../src/routing/iconicRoute';
import { graphWithPisteStops } from '../src/routing/itinerary';
import { routeForNavigation } from '../src/routing/plan';
import type { ResortGraph } from '../src/types/domain';
import { haversineM } from '../src/utils/geo';

const resortId = 'sella-ronda';
const dir = new URL('../public/resorts/sella-ronda/', import.meta.url);
const data: unknown = JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8'));

test('Sellaronda has two distinct loops with landmarks in the shipped graph', () => {
  const { scope, routes } = parseIconicRoutes(data, resortId);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  assert.equal(scope, 'overview');
  assert.deepEqual(routes.map(route => route.direction), ['clockwise', 'counterclockwise']);
  assert.deepEqual(routes.map(route => route.osmRelationId), [1819421, 1819422]);
  for (const route of routes) {
    assert(route.loop);
    for (const point of route.waypoints) {
      const node = nodes.get(point.nodeId);
      assert(node, `${route.id}: missing ${point.nodeId}`);
      assert(haversineM({ ...point, ele: null }, node.point) < 1, `${route.id}: ${point.name} moved`);
    }
  }
  assert.notDeepEqual(routes[0].waypoints.map(point => point.nodeId),
    [...routes[1].waypoints].reverse().map(point => point.nodeId));
  const orangeBoardingPoints = [
    [0, 'n4281113810', 'Dantercepies I'],
    [3, 'n224065479', 'Boè'],
    [5, 'n4623231852', 'Portados'],
    [8, 'n622568643', 'Cavazes - Grohmann'],
    [9, 'n366189060', 'Senoner'],
  ] as const;
  for (const [index, nodeId, liftName] of orangeBoardingPoints) {
    assert.equal(routes[0].waypoints[index].nodeId, nodeId);
    assert(graph.edges.some(edge => edge.from === nodeId && edge.kind === 'lift'
      && !edge.isDownload && edge.liftName === liftName), `Missing Orange boarding point for ${liftName}`);
  }
});

test('the overview reader rejects invalid data, mismatched resorts, and unsafe source links', () => {
  assert.throws(() => parseIconicRoutes(null, resortId), /Invalid iconic route data/);
  assert.throws(() => parseIconicRoutes(data, 'other-resort'), /Invalid iconic route data/);
  const overview = parseIconicRoutes(data, resortId);
  assert.throws(() => parseIconicRoutes({ ...overview, winterMap: 'javascript:alert(1)' }, resortId),
    /Invalid iconic route data/);
  assert.throws(() => parseIconicRoutes({ ...overview, scope: 'navigation' }, resortId), /Invalid iconic route data/);
  assert.throws(() => parseIconicRoutes({ ...overview, routes: [{ ...overview.routes[0], osmRelationId: -1 }] }, resortId),
    /Invalid iconic route data/);
});

test('lift edges carry the original service identity for both directions', () => {
  const source = normalizeLift({
    id: 321146973, tags: { aerialway: 'gondola', name: 'Borest' }, nodes: [1638308214, 2609297154],
    geometry: [{ lon: 11.8710773, lat: 46.5481617 }, { lon: 11.8541009, lat: 46.5498197 }],
  });
  source.points[0].ele = 1543;
  source.points[1].ele = 1594;
  const built = buildResortGraph(resortId, [], [source], DEFAULT_GRAPH_CONSTANTS);
  const lifts = built.edges.filter(edge => edge.kind === 'lift');
  assert.deepEqual(lifts.map(edge => [edge.from, edge.to, edge.liftWayId]), [
    ['n1638308214', 'n2609297154', source.wayId],
    ['n2609297154', 'n1638308214', source.wayId],
  ]);
});

test('both signed circuits return to every offered entry without unsigned terrain or shortcuts', () => {
    const { routes } = parseIconicRoutes(data, resortId);
    const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
    const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
    const now = new Date('2026-12-22T08:30:00+01:00');
    for (const preset of routes) {
      assert(preset.routing);
      assert.deepEqual(preset.routing.entryNodes, preset.waypoints.map(point => point.nodeId));
      for (const entry of preset.routing.entryNodes) {
        const { routes: options } = planIconicRoute(graph, preset, entry, entry, DEFAULT_PREFERENCES, [], now);
        assert(options.length, `${preset.id} cannot start at ${entry}`);
        for (const route of options) {
          assert.equal(route.legs[0].fromNodeId, entry);
          assert.equal(route.legs.at(-1)?.toNodeId, entry);
          assert.equal(route.waypoints?.length, preset.waypoints.length - 1);
          assert.equal(routeForNavigation(graph, DEFAULT_PREFERENCES, route, [], now)?.signedCircuit, preset.id);
          for (const leg of route.legs) {
            const edge = edges.get(leg.edgeId);
            assert(edge && !edge.synthetic && !edge.custom && !edge.offPiste);
            assert(edge.kind === 'lift'
              ? preset.routing.liftWays.includes((edge.isDownload ? -1 : 1) * (edge.liftWayId ?? 0))
              : preset.routing.pisteWays.includes(edge.srcWayId ?? 0), `${preset.id}: unexpected ${edge.id}`);
          }
          if (preset.direction === 'clockwise') {
            assert(route.steps.some(step => step.label.key === 'step.walk'));
          } else {
            assert(route.legs.some(leg => leg.edgeId.startsWith('mapped-passage:lupo-bianco:')));
            assert(route.legs.some(leg => leg.edgeId.startsWith('mapped-lift-approach:')));
          }
        }
      }
    }
    const orange = routes[0];
    const orangeEntry = orange.waypoints[0].nodeId;
    assert.equal(planIconicRoute(graph, orange, orangeEntry, orangeEntry, DEFAULT_PREFERENCES, ['lift:Portados'], now).routes.length, 0);
    const viaApproach = planIconicRoute(graph, orange, orangeEntry, 'n335763982', DEFAULT_PREFERENCES, [], now).routes[0];
    assert(viaApproach);
    assert.equal(viaApproach.legs[0].fromNodeId, 'n335763982');
    assert.equal(viaApproach.waypoints?.[0].nodeId, orangeEntry);
    assert.equal(viaApproach.legs.at(-1)?.toNodeId, orangeEntry);
});

test('automatic joining starts at an unlisted signed station or at a pin already on the loop', () => {
    const { routes: [orange] } = parseIconicRoutes(data, resortId);
    const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
    const now = new Date('2026-12-22T08:30:00+01:00');
    const costabella = 'n335763982';
    assert(!orange.routing?.entryNodes.includes(costabella));
    const local = planNearestIconicRoute(graph, orange, costabella, DEFAULT_PREFERENCES, [], now).routes[0];
    assert(local);
    assert.equal(local.legs[0].fromNodeId, costabella);
    assert.equal(local.legs.at(-1)?.toNodeId, costabella);
    assert.equal(local.waypoints?.length, orange.waypoints.length);
    assert.equal(planNearestIconicRoute(graph, orange, costabella, DEFAULT_PREFERENCES, ['lift:Portados'], now).routes.length, 0);

    const edge = graph.edges.find(edge => edge.srcWayId === 135176793 && edge.kind === 'piste'
      && !edge.area && !edge.synthetic && edge.geometry.length > 6);
    assert(edge);
    const pinned = graphWithPisteStops(graph, [{ nodeId: 'pin', candidate: { edge, point: edge.geometry[3] } }]);
    assert(pinned);
    const fromPin = planNearestIconicRoute(pinned, orange, 'pin', DEFAULT_PREFERENCES, [], now, true).routes[0];
    assert(fromPin);
    assert.equal(fromPin.legs[0].fromNodeId, 'pin');
    assert.equal(fromPin.legs.at(-1)?.toNodeId, 'pin');
    assert(routeForNavigation(pinned, DEFAULT_PREFERENCES, fromPin, [], now));
});
