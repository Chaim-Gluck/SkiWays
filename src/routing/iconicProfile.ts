import { DEFAULT_PREFERENCES } from '../config/defaults';
import type { IconicRouteOverview } from '../data/iconicRoutes';
import { PISTE_COLOR_ORDER, type ResortGraph } from '../types/domain';
import { resolveClosedEdgeIds } from './closures';
import { planIconicRoute } from './iconicRoute';

/** The marked route from its first entry, whatever the hour or the skier's settings. */
function referenceRoute(graph: ResortGraph, preset: IconicRouteOverview, closedKeys: readonly string[] = []) {
  const entry = preset.routing?.entryNodes[0];
  if (!entry) return undefined;
  const reference = {
    ...graph,
    edges: graph.edges.map(edge => edge.openingHours ? { ...edge, openingHours: undefined } : edge),
  };
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'black' as const, avoidSyntheticBridges: true };
  return planIconicRoute(reference, preset, entry, entry, prefs, [...closedKeys], new Date(0)).routes[0];
}

/** What is shut on this route now, in its order. Empty while a marked alternative still gets round it. */
export function closedOnIconicRoute(graph: ResortGraph, preset: IconicRouteOverview, closedKeys: readonly string[]): string[] {
  const closed = resolveClosedEdgeIds(graph, [...closedKeys]);
  const shut = closed.size ? referenceRoute(graph, preset)?.legs.filter(leg => closed.has(leg.edgeId)) : undefined;
  if (!shut?.length || referenceRoute(graph, preset, closedKeys)?.legs.length) return [];
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  const parts = shut.map(({ edgeId }) => {
    const edge = edges.get(edgeId);
    return { ref: edge?.pisteRef, name: edge?.kind === 'lift' ? edge.liftName : edge?.pisteName };
  });
  // One piste can be mapped partly without its number, but the same name with two numbers is two pistes.
  const numbered = new Set(parts.filter(part => part.ref).map(part => part.name));
  return [...new Set(parts.filter(part => part.ref || (part.name && !numbered.has(part.name)))
    .map(({ ref, name }) => [ref, name].filter(Boolean).join(' \u00b7 ')))];
}

/** Reference measurements only. The actual trip still uses the skier's settings and closures. */
export function measureIconicProfile(graph: ResortGraph, preset: IconicRouteOverview) {
  const entry = preset.routing?.entryNodes[0];
  if (!entry) return null;
  const route = referenceRoute(graph, preset);
  if (!route?.legs.length) return null;

  const startM = graph.nodes.find(node => node.id === entry)?.point.ele ?? null;
  const finishId = route.legs.at(-1)?.toNodeId;
  const finishM = graph.nodes.find(node => node.id === finishId)?.point.ele ?? null;
  const liftM = Math.round(route.legs.reduce((sum, leg) => sum + (leg.kind === 'lift' ? leg.distanceM : 0), 0));
  const colors = PISTE_COLOR_ORDER
    .map(color => ({ color, distanceM: route.stats.colorBreakdownM[color] ?? 0 }))
    .filter(part => part.distanceM > 0);
  return {
    startM,
    finishM,
    netM: startM === null || finishM === null ? null : Math.round(finishM - startM),
    distanceM: route.stats.totalDistanceM,
    ascentM: route.stats.ascentM,
    descentM: route.stats.descentM,
    liftM,
    colors,
  };
}
