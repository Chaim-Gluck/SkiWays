import type { GraphEdge, GraphNode, ResortGraph, Route, RouteRequest } from '../types/domain';
import { polylineLength3dM, projectOnPolyline } from '../utils/geo';
import { planRoutes, routeForEdges, routeTerrainKey, type PlanResult } from './plan';
import { makeRouteComparator } from './ranking';
import type { EdgeStart } from './routeStart';
import { resolveClosedEdgeIds } from './closures';

/** Split only the selected directed piste, keeping its restrictions on every piece. */
export function graphWithPisteStops(graph: ResortGraph, stops: readonly EdgeStart[]): ResortGraph | null {
  if (!stops.length) return graph;
  const nodes = [...graph.nodes];
  const nodeIds = new Set(nodes.map(node => node.id));
  const byEdge = new Map<string, EdgeStart[]>();
  const parents = new Map(graph.edges.map(edge => [edge.id, edge]));
  for (const stop of stops) {
    const saved = stop.candidate.edge;
    const edge = parents.get(saved.id);
    if (!edge || edge.kind !== 'piste' || edge.from !== saved.from || edge.to !== saved.to || edge.synthetic
      || edge.custom || edge.offPiste || edge.area || edge.skeletonArm || nodeIds.has(stop.nodeId)) return null;
    nodeIds.add(stop.nodeId);
    const list = byEdge.get(edge.id) ?? [];
    list.push(stop);
    byEdge.set(edge.id, list);
  }
  const edges: GraphEdge[] = [];
  for (const edge of graph.edges) {
    const stopsHere = byEdge.get(edge.id);
    if (!stopsHere) {
      edges.push(edge);
      continue;
    }
    const cuts = stopsHere.map(stop => ({ id: stop.nodeId, ...projectOnPolyline(stop.candidate.point, edge.geometry) }))
      .sort((a, b) => a.segIdx + a.t - b.segIdx - b.t);
    if (cuts.some(cut => cut.dist > 1)) return null;
    const length = polylineLength3dM(edge.geometry);
    let from = edge.from;
    let position = 0;
    let point = edge.geometry[0];
    for (const cut of [...cuts, {
      id: edge.to, segIdx: edge.geometry.length - 1, t: 1, point: edge.geometry.at(-1)!,
    }]) {
      const end = cut.segIdx - 1 + cut.t;
      const geometry = [point, ...edge.geometry.slice(Math.floor(position) + 1, Math.ceil(end)), cut.point];
      const part = polylineLength3dM(geometry);
      if (!(end > position && part > 0.1 && length > 0)) return null;
      if (cut.id !== edge.to) nodes.push({ id: cut.id, point: cut.point, kind: 'junction' } satisfies GraphNode);
      edges.push({
        ...edge, id: `route-piece:${edge.id}:${from}:${cut.id}`, from, to: cut.id, geometry,
        lengthM: edge.lengthM * part / length,
        dropM: point.ele != null && cut.point.ele != null ? cut.point.ele - point.ele : edge.dropM * part / length,
        routeStartParentId: edge.routeStartParentId ?? edge.id,
      });
      from = cut.id;
      position = end;
      point = cut.point;
    }
  }
  return { ...graph, nodes, edges };
}

export function planItinerary(
  graph: ResortGraph, request: RouteRequest, via: readonly string[], now = new Date(),
  allowedBySegment?: readonly (ReadonlySet<string> | null)[],
): PlanResult {
  if (allowedBySegment && allowedBySegment.length !== via.length + 1) {
    return { routes: [], error: { key: 'app.waypoints.invalid' } };
  }
  if (!via.length && !allowedBySegment) return planRoutes(graph, request, now);
  const points = [request.fromNodeId, ...via, request.toNodeId];
  const arriveBy = request.timing.mode === 'arrive_by';
  const target = request.timing.time ? new Date(request.timing.time) : null;
  if (arriveBy && (!target || !Number.isFinite(target.getTime()))) return { routes: [], error: { key: 'app.waypoints.invalid' } };
  const fixedTime = arriveBy ? target! : now;
  const mode = request.prefs.routeType;
  const objective = mode === 'longest' ? 'longest_ab' : mode === 'fewest_lifts' || mode === 'preferred' ? mode : 'fastest';
  const compare = makeRouteComparator(objective, request.prefs);
  const edgeIndex = new Map(graph.edges.map(edge => [edge.id, edge]));
  const closed = allowedBySegment ? resolveClosedEdgeIds(graph, request.closedKeys ?? []) : null;
  interface Candidate {
    timeMs: number;
    sections: GraphEdge[][];
    route: Route | null;
  }
  let candidates: Candidate[] = [{ timeMs: fixedTime.getTime(), sections: [], route: null }];
  for (let i = 0; i < points.length - 1; i++) {
    const segment = arriveBy ? points.length - 2 - i : i;
    const from = points[segment], to = points[segment + 1];
    if (from === to && segment === 0 && !arriveBy) {
      // Re-routing can start exactly at the first remaining waypoint.
      candidates = candidates.map(candidate => ({ ...candidate, sections: [[], ...candidate.sections] }));
      continue;
    }
    if (from === to) return { routes: [], error: { key: 'app.waypoints.invalid' } };
    const allowed = allowedBySegment?.[segment];
    if (allowedBySegment && allowed === undefined) return { routes: [], error: { key: 'app.waypoints.invalid' } };
    const segmentGraph = allowed && closed
      ? { ...graph, edges: graph.edges.filter(edge => allowed.has(edge.id) && !closed.has(edge.id)) }
      : graph;
    const expanded: (Candidate & { route: Route })[] = [];
    const segmentOptions = new Map<number, Route[]>();
    for (const candidate of candidates) {
      const time = new Date(candidate.timeMs);
      let options = segmentOptions.get(time.getTime());
      if (!options) {
        options = planRoutes(segmentGraph, {
          ...request, fromNodeId: from, toNodeId: to,
          timing: arriveBy ? { mode: 'arrive_by', time: time.toISOString() } : { mode: 'now' },
        }, time).routes;
        segmentOptions.set(time.getTime(), options);
      }
      for (const option of options) {
        const chain = option.legs.map(leg => edgeIndex.get(leg.edgeId));
        if (chain.some(edge => !edge)) return { routes: [], error: { key: 'app.waypoints.invalid' } };
        const section = chain.filter(edge => edge !== undefined);
        const sections = arriveBy ? [section, ...candidate.sections] : [...candidate.sections, section];
        const timeMs = candidate.timeMs + option.legs.reduce((s, leg) => s + leg.durationS, 0) * 1000 * (arriveBy ? -1 : 1);
        const route = routeForEdges(graph, request.prefs, sections.flat(), 'itinerary', request.closedKeys,
          arriveBy ? new Date(timeMs) : fixedTime);
        if (route) expanded.push({ timeMs, sections, route });
      }
    }
    if (!expanded.length) return { routes: [], error: { key: 'app.waypoints.noSegment', params: { count: segment + 1 } } };
    // Keep distinct full paths while bounding work independently of the number of stops.
    const seen = new Set<string>();
    candidates = expanded.sort((a, b) => compare(a.route, b.route)).filter(candidate => {
      const key = routeTerrainKey(candidate.route, edgeIndex);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    }).slice(0, 4);
  }
  const routes = candidates.slice(0, 3).flatMap(({ route, sections }, index) => {
    if (!route) return [];
    route.id = `itinerary-${index + 1}`;
    route.objective = objective;
    route.stats.timingMode = request.timing.mode;
    let afterLeg = -1;
    route.waypoints = via.flatMap((nodeId, i) => {
      afterLeg += sections[i].length;
      return afterLeg >= 0 ? [{ nodeId, afterLeg }] : [];
    });
    return [route];
  });
  return { routes };
}
