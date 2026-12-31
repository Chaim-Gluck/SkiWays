import en from '../locales/en.json';
import he from '../locales/he.json';
import type { GraphEdge, GraphNode, Route } from '../types/domain';
import { buildRoutePath } from '../routing/navigation';
import type { ClosingStop } from '../routing/closingAhead';
import type { LockedTrip } from '../routing/lockedNavigation';

export function createLockedTrip(
  route: Route, edges: ReadonlyMap<string, GraphEdge>, nodes: ReadonlyMap<string, GraphNode>,
  language: string, voice: boolean, expiresAt: number | null, closings: readonly ClosingStop[] = [],
): LockedTrip | null {
  if (route.legs.some(leg => (edges.get(leg.edgeId)?.geometry.length ?? 0) < 2)) return null;
  const path = buildRoutePath(route, id => edges.get(id)?.geometry.map(p => [p.lon, p.lat]));
  const stops = (route.waypoints ?? []).flatMap(stop => {
    const node = nodes.get(stop.nodeId);
    return node ? [{ afterLeg: stop.afterLeg, lon: node.point.lon, lat: node.point.lat, name: node.name ?? '' }] : [];
  });
  if (!path.totalM || stops.length !== (route.waypoints?.length ?? 0)) return null;
  const catalog = language === 'he' ? he : en;
  const text: Record<string, string> = {};
  for (const [key, value] of Object.entries(catalog.nav.voice)) text[`nav.voice.${key}`] = value;
  for (const [key, value] of Object.entries(catalog.nav.watch)) text[`nav.watch.${key}`] = value;
  for (const [key, value] of Object.entries(catalog.nav.android)) {
    if (typeof value === 'string') text[`nav.android.${key}`] = value;
  }
  for (const [key, value] of Object.entries(catalog.nav.android.notification)) text[`nav.android.notification.${key}`] = value;
  const knownOpenings = new Set(route.stats.operatingStatus?.liveOpeningEdgeIds);
  return {
    id: crypto.randomUUID(), path, steps: route.steps, legKinds: route.legs.map(leg => leg.kind),
    legs: route.legs.map(({ durationS }) => ({ durationS })),
    stops, voice, language, blocked: false, expiresAt, text, closings,
    unclearLegs: route.legs.map(leg => {
      const edge = edges.get(leg.edgeId);
      return !edge || !!(edge.synthetic || edge.custom || edge.offPiste) || knownOpenings.has(edge.routeStartParentId ?? edge.id);
    }),
  };
}
