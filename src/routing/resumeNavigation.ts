import type { LivePosition } from '../hooks/useLiveLocation';
import { resolveNavigationPoint, type SavedNavigation } from '../state/navigationRecovery';
import type { Preferences, ResortGraph } from '../types/domain';
import { haversineM } from '../utils/geo';
import { graphWithPisteStops, planItinerary } from './itinerary';
import { findRouteStart, graphWithRouteStart, type EdgeStart } from './routeStart';
import { planWithApproach } from './approach';
import { routeForEdges } from './plan';

export function resumeFixIssue(position: LivePosition | null, requestedAt: number, now: number) {
  if (!position || !(Math.abs(position.lon) <= 180 && Math.abs(position.lat) <= 90)) return 'locationUnavailable';
  if (!(position.accuracy > 0 && position.accuracy <= 25)) return 'locationInaccurate';
  if (!(position.ts >= requestedAt && position.ts <= now && now - position.ts <= 10_000)) return 'locationStale';
  return null;
}

export function planResumedNavigation(
  base: ResortGraph, trip: SavedNavigation, position: LivePosition, prefs: Preferences,
  closedKeys: string[], at: Date,
) {
  const to = resolveNavigationPoint(base, trip.to, 'resume-finish');
  const stops = trip.stops.slice(trip.passed).map((stop, i) => resolveNavigationPoint(base, stop, `resume-stop-${i}`));
  if (base.resortId !== trip.resortId || !to || stops.some(stop => !stop)) return { error: 'pointsChanged' as const };
  const remaining = stops.filter(stop => stop !== null);
  const point = { lon: position.lon, lat: position.lat, ele: null };
  const match = findRouteStart(base, point, Math.max(12, position.accuracy));
  const candidate = match.candidates.length === 1 && match.candidates[0].edge.kind === 'piste' ? match.candidates[0] : null;
  if (trip.fixedDescent) {
    const byId = new Map(base.edges.map(edge => [edge.id, edge]));
    const chain = trip.fixedDescent.edgeIds.flatMap(id => {
      const edge = byId.get(id);
      return edge ? [edge] : [];
    });
    const entry = chain[0]?.from;
    if (trip.fixedDescent.graphVersion !== base.generatedAt || chain.length !== trip.fixedDescent.edgeIds.length
      || !entry || chain.at(-1)?.to !== to.nodeId || remaining.length > 1
      || (remaining.length === 1 && remaining[0].nodeId !== entry)) return { error: 'pointsChanged' as const };
    const start: EdgeStart | undefined = candidate ? { nodeId: 'resumed-descent-start', candidate } : undefined;
    const from = match.node?.id ?? start?.nodeId;
    const graph = start ? graphWithRouteStart(base, start) : base;
    if (!from || !graph) return { error: 'positionUnclear' as const };
    const onDescent = remaining.length === 0;
    const first = onDescent ? chain.findIndex(edge => candidate ? edge.id === candidate.edge.id : edge.from === from) : 0;
    if (first < 0) return { error: 'positionUnclear' as const };
    const tail = chain.slice(first);
    if (onDescent && start) {
      const partial = graph.edges.find(edge => edge.from === from && edge.routeStartParentId === tail[0].id);
      if (!partial) return { error: 'positionUnclear' as const };
      tail[0] = partial;
    }
    const result = planWithApproach(graph, { resortId: base.resortId, prefs, closedKeys }, from, tail[0].from, at, arrival => {
      const route = routeForEdges(graph, prefs, tail, 'longest-run', closedKeys, arrival);
      return { routes: route ? [{ ...route, fixedDescentStart: 0 }] : [] };
    });
    if (!result.routes.length) return { error: 'noRoute' as const };
    return { graph, result, from, start, to, remaining };
  }
  const existing = candidate && [...remaining, to].find(stop => stop.anchor?.candidate.edge.id === candidate.edge.id
    && haversineM(stop.anchor.candidate.point, candidate.point) <= 1);
  const start: EdgeStart | undefined = candidate && !existing ? { nodeId: 'resume-start', candidate } : undefined;
  const from = match.node?.id ?? existing?.nodeId ?? start?.nodeId;
  if (!from) return { error: 'positionUnclear' as const };
  const anchors = [...remaining, to].flatMap(stop => stop.anchor ? [stop.anchor] : []);
  if (start) anchors.push(start);
  const graph = graphWithPisteStops(base, anchors);
  if (!graph) return { error: 'pointsChanged' as const };
  const result = planItinerary(graph, {
    resortId: base.resortId, fromNodeId: from, toNodeId: to.nodeId, prefs, closedKeys, timing: { mode: 'now' },
  }, remaining.map(stop => stop.nodeId), at);
  if (!result.routes.length) return { error: 'noRoute' as const };
  return { graph, result, from, start: start ?? existing?.anchor, to, remaining };
}
