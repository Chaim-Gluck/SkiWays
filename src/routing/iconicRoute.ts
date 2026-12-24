import type { IconicRouteOverview } from '../data/iconicRoutes';
import type { Preferences, ResortGraph } from '../types/domain';
import { haversineM } from '../utils/geo';
import { planWithApproach, prependApproach } from './approach';
import { resolveClosedEdgeIds } from './closures';
import { edgeCost } from './cost';
import { fastestPathsTo } from './dijkstra';
import { GraphIndex } from './graphIndex';
import { planItinerary } from './itinerary';
import type { PlanResult } from './plan';

export function planIconicRoute(
  graph: ResortGraph, preset: IconicRouteOverview, entry: string, from: string,
  prefs: Preferences, closedKeys: string[], at: Date,
): PlanResult {
  const circuit = resolvePreset(graph, preset);
  if (!circuit || !preset.routing?.entryNodes.includes(entry)) return unavailable();
  const start = circuit.ring.indexOf(entry);
  if (start < 0) return unavailable();
  if (!preset.loop && start !== 0) return unavailable();
  const stops = preset.loop ? rotateAfter(circuit.ring, start).slice(0, -1) : circuit.ring.slice(1, -1);
  const finish = preset.loop ? entry : circuit.ring.at(-1)!;
  const request = { resortId: graph.resortId, prefs, closedKeys };
  const result = planWithApproach(graph, request, from, entry, at, arrival =>
    planSignedItinerary(graph, preset, entry, finish, stops, circuit.signed, prefs, closedKeys, arrival));
  if (!result.routes.length && result.error?.key !== 'app.approach.noRoute') return unavailable();
  return { ...result, routes: result.routes.map(route => ({ ...route, signedCircuit: preset.id })) };
}

function resolvePreset(graph: ResortGraph, preset: IconicRouteOverview) {
  if (!preset.routing) return null;
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const resolved = preset.waypoints.map(point => {
    const node = nodes.get(point.nodeId);
    return node && haversineM(node.point, { ...point, ele: null }) <= 12 ? node.id : null;
  });
  const ring = resolved.filter(node => node !== null);
  if (ring.length !== resolved.length || new Set(ring).size !== ring.length) return null;
  const pistes = new Set(preset.routing.pisteWays), lifts = new Set(preset.routing.liftWays);
  const signed = new Set(graph.edges.filter(edge => !edge.synthetic && !edge.custom && !edge.offPiste
    && !edge.skeletonArm && !edge.spineDuplicate
    && (edge.kind === 'lift' ? edge.liftWayId !== undefined && lifts.has(edge.isDownload ? -edge.liftWayId : edge.liftWayId)
      : edge.srcWayId !== undefined && pistes.has(edge.srcWayId))).map(edge => edge.id));
  return { ring, signed };
}

function rotateAfter(ring: string[], i: number): string[] {
  return [...ring.slice(i + 1), ...ring.slice(0, i + 1)];
}

function planSignedItinerary(
  graph: ResortGraph, preset: IconicRouteOverview, entry: string, finish: string, stops: string[], signed: ReadonlySet<string>,
  prefs: Preferences, closedKeys: string[], at: Date,
): PlanResult {
  const result = planItinerary(graph, {
    resortId: graph.resortId, prefs, closedKeys, fromNodeId: entry, toNodeId: finish, timing: { mode: 'now' },
  }, stops, at, stops.concat(finish).map(() => signed));
  return { ...result, routes: result.routes.map(route => ({ ...route, signedCircuit: preset.id })) };
}

/** Match ground junctions and lift terminals to an ordered section of the signed circuit. */
function joinCandidates(
  graph: ResortGraph, ring: string[], signed: ReadonlySet<string>, closed: ReadonlySet<string>, prefs: Preferences, at: Date,
) {
  const next = new Map<string, Set<string>>(), prev = new Map<string, Set<string>>();
  const incomingLift = new Map<string, Set<number>>(), outgoingLift = new Map<string, Set<number>>();
  const put = <T>(map: Map<string, Set<T>>, id: string, value: T) => {
    const values = map.get(id) ?? new Set<T>();
    values.add(value);
    map.set(id, values);
  };
  for (const edge of graph.edges) {
    if (edge.kind === 'lift' && edge.liftWayId !== undefined) {
      const direction = edge.isDownload ? -edge.liftWayId : edge.liftWayId;
      put(incomingLift, edge.to, direction);
      put(outgoingLift, edge.from, direction);
    }
    if (!signed.has(edge.id) || closed.has(edge.id)
      || !edgeCost(edge.openingHours ? { ...edge, openingHours: undefined } : edge, prefs, at).allowed) continue;
    put(next, edge.from, edge.to);
    put(prev, edge.to, edge.from);
  }
  const landmarks = new Set(ring);
  const reachable = (map: Map<string, Set<string>>, from: string) => {
    const visited = new Set([from]);
    for (const node of visited) {
      if (node !== from && landmarks.has(node)) continue;
      for (const adjacent of map.get(node) ?? []) visited.add(adjacent);
    }
    return visited;
  };
  const candidates = new Map(ring.map((node, i) => [node, [rotateAfter(ring, i).slice(0, -1)]]));
  for (let i = 0; i < ring.length; i++) {
    const end = ring[(i + 1) % ring.length];
    const upstream = reachable(next, ring[i]);
    if (!upstream.has(end)) return new Map<string, string[][]>();
    const downstream = reachable(prev, end);
    for (const node of upstream) {
      if (landmarks.has(node) || !downstream.has(node) || node.startsWith('passage:')
        || [...(incomingLift.get(node) ?? [])].some(lift => outgoingLift.get(node)?.has(lift))) continue;
      const stops = candidates.get(node) ?? [];
      stops.push(rotateAfter(ring, i));
      candidates.set(node, stops);
    }
  }
  return candidates;
}

export function planNearestIconicRoute(
  graph: ResortGraph, preset: IconicRouteOverview, from: string, prefs: Preferences, closedKeys: string[], at: Date,
  atOriginOnly = false,
): PlanResult {
  const circuit = preset.loop ? resolvePreset(graph, preset) : null;
  if (!circuit) return unavailable();
  const index = new GraphIndex(graph);
  if (!index.node(from)) return { routes: [], error: { key: 'app.approach.noMatch' } };
  const closed = resolveClosedEdgeIds(graph, closedKeys);
  const candidates = joinCandidates(graph, circuit.ring, circuit.signed, closed, prefs, at);
  const request = { resortId: graph.resortId, prefs, closedKeys };
  const destinations = new Set(atOriginOnly ? (candidates.has(from) ? [from] : []) : candidates.keys());
  for (const path of fastestPathsTo(index, from, destinations, prefs, at, closed)) {
    const arrival = new Date(at.getTime() + path.totalSeconds * 1000);
    for (const stops of candidates.get(path.destination) ?? []) {
      const loop = planSignedItinerary(graph, preset, path.destination, path.destination, stops, circuit.signed, prefs, closedKeys, arrival);
      const routes = prependApproach(graph, request, path.edges, loop.routes, at)
        .map(route => ({ ...route, signedCircuit: preset.id }));
      if (routes.length) return { routes };
    }
  }
  return unavailable();
}

function unavailable(): PlanResult {
  return { routes: [], error: { key: 'app.resort.iconicNoRoute' } };
}
