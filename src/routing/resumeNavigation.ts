import type { LivePosition } from '../hooks/useLiveLocation';
import { resolveNavigationPoint, type SavedNavigation } from '../state/navigationRecovery';
import type { Preferences, ResortGraph } from '../types/domain';
import { haversineM } from '../utils/geo';
import { graphWithPisteStops, planItinerary } from './itinerary';
import { findRouteStart, type EdgeStart } from './routeStart';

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
