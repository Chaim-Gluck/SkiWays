import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildResortGraph } from '../pipeline/lib/buildGraph';
import { normalizeLift } from '../pipeline/lib/normalize';
import { dropReviewedSnapShortcuts } from '../pipeline/lib/stationAccess';
import { DEFAULT_GRAPH_CONSTANTS } from '../src/config/graphConstants';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { parseIconicRoutes } from '../src/data/iconicRoutes';
import { planIconicRoute, planNearestIconicRoute } from '../src/routing/iconicRoute';
import { measureIconicProfile } from '../src/routing/iconicProfile';
import { graphWithPisteStops } from '../src/routing/itinerary';
import { routeForNavigation } from '../src/routing/plan';
import type { GraphEdge, GraphNode, Preferences, ResortGraph } from '../src/types/domain';
import { haversineM } from '../src/utils/geo';

const resortId = 'sella-ronda';
const dir = new URL('../public/resorts/sella-ronda/', import.meta.url);
const data: unknown = JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8'));

test('Sellaronda has two distinct loops with landmarks in the shipped graph', () => {
  const { scope, routes: catalog } = parseIconicRoutes(data, resortId);
  const routes = catalog.filter(route => route.loop);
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

test('all listed presets are navigable on their reviewed geometry', () => {
  const root = new URL('../public/resorts/', import.meta.url);
  const index: { id: string }[] = JSON.parse(readFileSync(new URL('index.json', root), 'utf8'));
  const at = new Date('2026-12-22T09:00:00+01:00');
  const withoutPresets: string[] = [];
  const listed: string[] = [];
  for (const { id } of index) {
    const catalog = new URL(`${id}/iconic-routes.json`, root);
    if (!existsSync(catalog)) {
      withoutPresets.push(id);
      continue;
    }
    const graph: ResortGraph = JSON.parse(readFileSync(new URL(`${id}/graph.json`, root), 'utf8'));
    const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
    const nodes = new Map(graph.nodes.map(node => [node.id, node]));
    const overview = parseIconicRoutes(JSON.parse(readFileSync(catalog, 'utf8')), id);
    const presets = overview.routes.filter(preset => preset.routing !== undefined);
    assert(presets.length, `${id} has no navigable preset`);
    for (const preset of presets) {
      listed.push(preset.id);
      const { routing, waypoints } = preset;
      assert(routing);
      for (const point of waypoints) {
        const node = nodes.get(point.nodeId);
        assert(node && haversineM({ ...point, ele: null }, node.point) < 1,
          `${id}/${preset.id}: missing or moved waypoint ${point.name}`);
      }
      const start = routing.entryNodes[0], finish = preset.loop ? start : waypoints.at(-1)!.nodeId;
      const profile = measureIconicProfile(graph, preset);
      assert(profile && profile.distanceM > 0 && profile.descentM > 0 && profile.colors.length, `${id}/${preset.id}: missing profile`);
      assert.equal(profile.startM, nodes.get(start)?.point.ele);
      assert.equal(profile.finishM, nodes.get(finish)?.point.ele);
      assert.equal(profile.liftM > 0, routing.liftWays.length > 0);
      if (preset.loop) {
        assert.equal(profile.netM, 0);
        assert(profile.ascentM > 0, 'A circuit can have ascent despite zero net elevation change');
      }
      if (preset.id === 'spinale-direttissima') {
        assert.equal(profile.ascentM, 0);
        assert.equal(profile.descentM, 580);
        assert.deepEqual(profile.colors.map(part => part.color), ['black']);
      }
      const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'black' as const, avoidSyntheticBridges: true };
      const { routes } = planIconicRoute(graph, preset, start, start, prefs, [], at);
      assert(routes.length, `${id}/${preset.id} does not route`);
      for (const route of routes) {
        assert.equal(route.legs[0]?.fromNodeId, start);
        assert.equal(route.legs.at(-1)?.toNodeId, finish);
        if (!preset.loop) {
          assert.deepEqual((route.waypoints ?? []).map(stop => stop.nodeId), waypoints.slice(1, -1).map(w => w.nodeId));
        }
        assert(routeForNavigation(graph, prefs, route, [], at), `${id}/${preset.id} cannot start navigation`);
        for (const leg of route.legs) {
          const edge = edges.get(leg.edgeId);
          assert(edge && !edge.synthetic && !edge.custom && !edge.offPiste && !edge.skeletonArm && !edge.spineDuplicate);
          assert(edge.kind === 'lift'
            ? routing.liftWays.includes((edge.isDownload ? -1 : 1) * (edge.liftWayId ?? 0))
            : routing.pisteWays.includes(edge.srcWayId ?? 0), `${id}/${preset.id}: unexpected ${leg.edgeId}`);
        }
      }
    }
  }
  assert.deepEqual(withoutPresets.sort(), ['gudauri', 'mount-hermon']);
  assert.equal(listed.length, 54);
  for (const locale of ['en', 'he']) {
    const { iconicDetails: { reasons } } = JSON.parse(readFileSync(new URL(`../src/locales/${locale}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(Object.keys(reasons).sort(), [...listed].sort(), `${locale}: why-it's-iconic descriptions`);
    assert(Object.values(reasons).every(value => typeof value === 'string' && value.trim()));
  }
});

test('Klein Matterhorn reaches Zermatt on the mapped 83 branch, without lifts or inferred links', () => {
  const dir = new URL('../public/resorts/cervinia-zermatt/', import.meta.url);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const byId = new Map(graph.edges.map(edge => [edge.id, edge]));
  const { routes } = parseIconicRoutes(JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8')), graph.resortId);
  const preset = routes.find(route => route.id === 'klein-matterhorn-to-zermatt');
  assert(preset);
  assert.equal(preset.name, 'Klein Matterhorn → Zermatt');
  const start = 'n253338732';
  const at = new Date('2026-12-24T12:00:00+01:00');
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'black' as const };
  for (const avoidSyntheticBridges of [false, true]) {
    const { routes: planned } = planIconicRoute(graph, preset, start, start, { ...prefs, avoidSyntheticBridges }, [], at);
    assert(planned.length);
    for (const route of planned) {
      const edges = route.legs.map(leg => byId.get(leg.edgeId)!);
      assert.equal(edges[0].from, start);
      assert.equal(edges.at(-1)?.to, 'n253323900');
      assert(edges.every(edge => edge.kind !== 'lift' && !edge.synthetic && edge.pisteRef !== '84'));
      assert.deepEqual([...new Set(edges.map(edge => edge.pisteRef).filter(Boolean))],
        ['85', '86', '85.1', '85a', '83', '81', '73', '71', '66', '65', '63', '64', '62', '50']);
    }
  }
  assert.equal(planIconicRoute(graph, preset, start, start, prefs, ['piste:83~Plateau Rosa'], at).routes.length, 0);
});

test('Plateau Rosa to Valtournenche uses Du Col and ends on the marked valley piste', () => {
  const dir = new URL('../public/resorts/cervinia-zermatt/', import.meta.url);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const { routes } = parseIconicRoutes(JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8')), graph.resortId);
  const preset = routes.find(route => route.id === 'plateau-rosa-to-valtournenche');
  assert(preset);
  const start = preset.waypoints[0].nodeId;
  const at = new Date('2026-12-22T09:00:00+01:00');
  const planned = planIconicRoute(graph, preset, start, start, DEFAULT_PREFERENCES, [], at).routes;
  assert(planned.length);
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  for (const route of planned) {
    assert.equal(route.legs.at(-1)?.toNodeId, 'n1109870526');
    assert.deepEqual(route.legs.filter(leg => leg.kind === 'lift').map(leg => edges.get(leg.edgeId)?.liftWayId), [30833740]);
  }
  assert.equal(planIconicRoute(graph, preset, start, start, DEFAULT_PREFERENCES, ['lift:Du Col'], at).routes.length, 0);
});

test('Sölden glacier-to-valley includes the mapped piste 6 link after Rettenbachtal', () => {
  const dir = new URL('../public/resorts/soelden/', import.meta.url);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const { routes } = parseIconicRoutes(JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8')), graph.resortId);
  const preset = routes.find(route => route.id === 'schwarze-schneid-to-soelden');
  assert(preset);
  const start = preset.waypoints[0].nodeId, at = new Date('2026-12-22T09:00:00+01:00');
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'blue' as const, avoidSyntheticBridges: true };
  const options = planIconicRoute(graph, preset, start, start, prefs, [], at).routes;
  assert(options.length);
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  for (const route of options) {
    const refs = route.legs.map(leg => edges.get(leg.edgeId)?.pisteRef);
    const ret = refs.indexOf('30'), link = refs.indexOf('6'), valley = refs.indexOf('7a');
    assert(ret >= 0 && link > ret && valley > link);
    assert.equal(route.legs.at(-1)?.toNodeId, 'n341999443');
    assert(route.legs.every(leg => leg.kind !== 'lift'));
  }
});

test('Les 2 Alpes classics follow the mapped routes to their intended finishes', () => {
  const dir = new URL('../public/resorts/les-deux-alpes/', import.meta.url);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  const { routes } = parseIconicRoutes(JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8')), graph.resortId);
  const at = new Date('2026-12-22T09:00:00+01:00');
  for (const [id, finish, ways] of [
    ['vallons-du-diable', 'n6063279600', [660937147, 643786947, 643786940]],
    ['balade-du-jandri', 'n13089238417', [644350142, 1421709516, 1421709515, 644350141]],
    ['lauze-to-mont-de-lans', 'n336368107', [67354931, 30483269, 23425167, 219275197, 219409066, 30483380]],
  ] as const) {
    const preset = routes.find(route => route.id === id);
    assert(preset);
    const start = preset.waypoints[0].nodeId;
    const planned = planIconicRoute(graph, preset, start, start, DEFAULT_PREFERENCES, [], at).routes;
    assert(planned.length, id);
    for (const route of planned) {
      assert.equal(route.legs.at(-1)?.toNodeId, finish);
      assert(route.legs.every(leg => leg.kind !== 'lift'));
      const actual = route.legs.map(leg => edges.get(leg.edgeId)?.srcWayId);
      let index = -1;
      for (const way of ways) {
        index = actual.indexOf(way, index + 1);
        assert(index >= 0, `${id}: missing or out-of-order way ${way}`);
      }
    }
  }
  const vallons = routes.find(route => route.id === 'vallons-du-diable')!;
  const entry = vallons.waypoints[0].nodeId;
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'red' as const, avoidSyntheticBridges: true };
  const plans = planIconicRoute(graph, vallons, entry, entry, prefs, [], at).routes;
  assert(plans.length);
  for (const plan of plans) {
    const terrain = plan.legs.map(leg => edges.get(leg.edgeId)!);
    assert.deepEqual([...new Set(terrain.map(edge => edge.srcWayId))], [660937147, 643786947, 643786940]);
    assert.deepEqual([...new Set(terrain.map(edge => edge.color))], ['red', 'blue']);
  }
});

test('Dolomitica E follows Rododendro and the mapped Prà Rodont link to Tulot B', () => {
  const dir = new URL('../public/resorts/madonna-di-campiglio/', import.meta.url);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  const { routes } = parseIconicRoutes(JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8')), graph.resortId);
  const preset = routes.find(route => route.id === 'piste-cult-e-dolomitica-tour');
  assert(preset);
  const start = 'n298987929';
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'black' as const, avoidSyntheticBridges: true };
  const at = new Date('2026-12-24T09:00:00+01:00');
  const planned = planIconicRoute(graph, preset, start, start, prefs, [], at).routes;
  assert(planned.length);
  for (const route of planned) {
    const chain = route.legs.map(leg => edges.get(leg.edgeId)!);
    assert.equal(chain[0].from, start);
    assert.equal(chain.at(-1)?.to, 'n2510199361');
    assert(chain.every(edge => edge.kind !== 'lift' && !edge.synthetic));
    assert.deepEqual([...new Set(chain.map(edge => edge.srcWayId))],
      [286101749, 27242909, 286101766, 1595283688, 1133477541, 1229015048, 243640146, 1353356436]);
  }
  for (const closure of ['piste:101~Rododendro', 'piste:110~Campo Scuola', 'piste:117~Variante Tulot', 'piste:100~Tulot']) {
    assert.equal(planIconicRoute(graph, preset, start, start, prefs, [closure], at).routes.length, 0, closure);
  }
  assert.equal(planIconicRoute(graph, preset, start, start, { ...prefs, maxDifficulty: 'red' }, [], at).routes.length, 0);
});

test('Dolomitica F takes 113 and Cioca 2 into Tulot A/B, not the Tour or Plaza alignment', () => {
  const dir = new URL('../public/resorts/madonna-di-campiglio/', import.meta.url);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  const { routes } = parseIconicRoutes(JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8')), graph.resortId);
  const preset = routes.find(route => route.id === 'piste-cult-f-dolomitica-star');
  assert(preset);
  const start = 'n298987929';
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'black' as const, avoidSyntheticBridges: true };
  const at = new Date('2026-12-24T09:00:00+01:00');
  const plan = (closed: string[], preferences: Preferences = prefs) =>
    planIconicRoute(graph, preset, start, start, preferences, closed, at).routes;
  const planned = plan(['piste:117~Variante Tulot']);
  assert(planned.length);
  for (const route of planned) {
    const chain = route.legs.map(leg => edges.get(leg.edgeId)!);
    assert.equal(chain[0].from, start);
    assert.equal(chain.at(-1)?.to, 'n2510199361');
    assert(chain.every(edge => edge.kind !== 'lift' && !edge.synthetic));
    assert.deepEqual([...new Set(chain.map(edge => edge.srcWayId))],
      [286101749, 27242909, 462110484, 243640147, 243640142, 1353356436]);
  }
  for (const closure of ['piste:113~Variante Rododendro - Cioca 2', 'piste:108~Cioca 2', 'piste:100~Tulot']) {
    assert.equal(plan([closure]).length, 0, closure);
  }
  assert.equal(plan([], { ...prefs, maxDifficulty: 'red' }).length, 0);
});

test('Abricotine stays on the blue piste and ends at the La Lécherette merge', () => {
  const dir = new URL('../public/resorts/portes-du-soleil/', import.meta.url);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  const { routes } = parseIconicRoutes(JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8')), graph.resortId);
  const preset = routes.find(route => route.id === 'abricotine');
  assert(preset);
  const start = 'n1625515260';
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'blue' as const, avoidSyntheticBridges: true };
  const at = new Date('2026-12-24T09:00:00+01:00');
  const { routes: planned } = planIconicRoute(graph, preset, start, start, prefs, [], at);
  assert(planned.length);
  for (const route of planned) {
    const chain = route.legs.map(leg => edges.get(leg.edgeId)!);
    assert.equal(chain[0].from, start);
    assert.equal(chain.at(-1)?.to, 'n3358488303');
    assert(chain.every(edge => edge.kind !== 'lift' && edge.color === 'blue'
      && edge.pisteName === 'Abricotine' && edge.srcWayId !== 420887311 && !edge.synthetic));
  }
});

test('Face de Bellevarde follows the mapped Verte and Fontaine Froide crossing', () => {
  const dir = new URL('../public/resorts/tignes-val-disere/', import.meta.url);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const nodes = new Map(graph.nodes.map(n => [n.id, n.point]));
  const byId = new Map(graph.edges.map(e => [e.id, e]));
  const { routes } = parseIconicRoutes(JSON.parse(readFileSync(new URL('iconic-routes.json', dir), 'utf8')), graph.resortId);
  const preset = routes.find(route => route.id === 'face-de-bellevarde');
  assert(preset);
  const start = 'n2374893332', upper = 'n3491457678', lower = 'n3491457674';
  const anchor = 'n1040079849', snap = 'sn1040079849';
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'black' as const };
  const at = new Date('2026-12-24T12:00:00+01:00');
  const plan = (closed: string[]) => planIconicRoute(graph, preset, start, start, prefs, closed, at).routes;
  const planned = plan([]);
  assert(planned.length);
  for (const route of planned) {
    const edges = route.legs.map(leg => byId.get(leg.edgeId)!);
    assert.equal(edges.at(-1)?.to, 'n2196398908');
    assert(edges.every(e => !e.synthetic && e.kind !== 'lift'));
    assert.deepEqual([...new Set(edges.map(e => e.srcWayId))], [228825845, 330486957, 211927508, 342118175]);
  }
  assert.equal(plan(['piste:Fontaine Froide']).length, 0);
  assert(graph.edges.some(e => e.from === anchor && e.to === snap && e.synthetic === false));
  const shortcut = (from: string, to: string): GraphEdge => ({
    id: `fixture:${from}:${to}`, from, to, kind: 'connector', synthetic: true,
    geometry: [nodes.get(from)!, nodes.get(to)!], lengthM: 22, dropM: 0,
  });
  const entry = { anchorOsmNode: 1040079849, snappedWayId: 342118612, otherOsmNodes: [3491457678, 3491457674], why: 'fixture' };
  const bypasses = [shortcut(upper, snap), shortcut(snap, lower), shortcut(lower, snap)];
  const input = { ...graph, edges: [...graph.edges, ...bypasses] };
  const clean = dropReviewedSnapShortcuts(graph, [entry]);
  assert.deepEqual(clean.review, []);
  assert.equal(clean.graph, graph, 'the compiled graph must not still contain any of these shortcuts');
  const removed = dropReviewedSnapShortcuts(input, [entry]);
  assert.deepEqual(removed.review, []);
  assert.deepEqual(removed.dropped, bypasses);
  assert.deepEqual(removed.graph.edges, graph.edges);
  const stale = dropReviewedSnapShortcuts(input, [{ ...entry, snappedWayId: 211927508 }]);
  assert.equal(stale.graph, input);
  assert.equal(stale.review.length, 1);
});

test('a point-to-point classic can prepend an approach but cannot take an unreviewed shortcut', () => {
  const node = (id: string, lon: number, ele: number): GraphNode => ({
    id, kind: 'junction', point: { lon, lat: 46, ele },
  });
  const origin = node('origin', 10, 1700);
  const start = node('start', 10.001, 1650);
  const middle = node('middle', 10.002, 1560);
  const finish = node('finish', 10.003, 1500);
  const edge = (id: string, from: GraphNode, to: GraphNode, srcWayId: number, lengthM: number): GraphEdge => ({
    id, kind: 'piste', from: from.id, to: to.id, geometry: [from.point, to.point],
    dropM: to.point.ele! - from.point.ele!, color: 'blue', srcWayId, lengthM,
  });
  const graph: ResortGraph = {
    resortId: 'fixture', generatedAt: '', nodes: [origin, start, middle, finish], points: [], warnings: [],
    edges: [edge('approach', origin, start, 1, 200), edge('first', start, middle, 2, 200),
      edge('last', middle, finish, 2, 200), edge('shortcut', start, finish, 3, 10)],
  };
  const waypoint = (n: GraphNode) => ({ nodeId: n.id, name: n.id, lon: n.point.lon, lat: n.point.lat });
  const overview = {
    resortId: graph.resortId, name: 'Test mountain', scope: 'overview', winterMap: 'https://example.com/map',
    routes: [{
      id: 'classic', name: 'Classic', source: 'https://example.com/classic', direction: 'descent',
      loop: false, waypoints: [waypoint(start), waypoint(finish)],
      routing: { pisteWays: [2], liftWays: [], entryNodes: [start.id] },
    }],
  };
  assert.throws(() => parseIconicRoutes({ ...overview, routes: [{ ...overview.routes[0], routing: {
    ...overview.routes[0].routing, entryNodes: [finish.id],
  } }] }, graph.resortId), /Invalid iconic route data/);
  const [preset] = parseIconicRoutes(overview, graph.resortId).routes;
  const at = new Date('2026-12-22T08:30:00+01:00');
  const prefs = DEFAULT_PREFERENCES;
  const direct = planIconicRoute(graph, preset, start.id, start.id, prefs, [], at).routes;
  assert.deepEqual(direct.map(route => route.legs.map(leg => leg.edgeId)), [['first', 'last']]);
  const joined = planIconicRoute(graph, preset, start.id, origin.id, prefs, [], at).routes[0];
  assert.deepEqual(joined.legs.map(leg => leg.edgeId), ['approach', 'first', 'last']);
  assert.deepEqual(joined.waypoints, [{ nodeId: start.id, afterLeg: 0 }]);
  assert.equal(routeForNavigation(graph, prefs, joined, [], at)?.signedCircuit, preset.id);
  assert.equal(planIconicRoute(graph, preset, start.id, origin.id, prefs, ['edge:last'], at).routes.length, 0);
  assert.equal(planNearestIconicRoute(graph, preset, middle.id, prefs, [], at).routes.length, 0);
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
    const { routes: catalog } = parseIconicRoutes(data, resortId);
    const routes = catalog.filter(route => route.loop);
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
