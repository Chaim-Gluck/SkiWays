import { DEFAULT_PREFERENCES } from '../config/defaults';
import type { IconicRouteOverview } from '../data/iconicRoutes';
import { PISTE_COLOR_ORDER, type ResortGraph } from '../types/domain';
import { planIconicRoute } from './iconicRoute';

/** Reference measurements only. The actual trip still uses the skier's settings and closures. */
export function measureIconicProfile(graph: ResortGraph, preset: IconicRouteOverview) {
  const entry = preset.routing?.entryNodes[0];
  if (!entry) return null;
  const reference = {
    ...graph,
    edges: graph.edges.map(edge => edge.openingHours ? { ...edge, openingHours: undefined } : edge),
  };
  const prefs = { ...DEFAULT_PREFERENCES, avoidSyntheticBridges: true };
  const [route] = planIconicRoute(reference, preset, entry, entry, prefs, [], new Date(0)).routes;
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
