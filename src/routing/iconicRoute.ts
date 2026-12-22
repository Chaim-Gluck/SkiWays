import type { IconicRouteOverview } from '../data/iconicRoutes';
import type { Preferences, ResortGraph } from '../types/domain';
import { haversineM } from '../utils/geo';
import { planWithApproach } from './approach';
import { planItinerary } from './itinerary';
import type { PlanResult } from './plan';

export function planIconicRoute(
  graph: ResortGraph, preset: IconicRouteOverview, entry: string, from: string,
  prefs: Preferences, closedKeys: string[], at: Date,
): PlanResult {
  if (!preset.routing || !preset.loop || !preset.routing.entryNodes.includes(entry)) return unavailable();
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  const ring = preset.waypoints.map(point => {
    const node = nodes.get(point.nodeId);
    return node && haversineM(node.point, { ...point, ele: null }) <= 12 ? node.id : null;
  });
  if (ring.some(node => node === null) || new Set(ring).size !== ring.length) return unavailable();
  const entryIndex = ring.indexOf(entry);
  if (entryIndex < 0) return unavailable();
  const stops = [...ring.slice(entryIndex + 1), ...ring.slice(0, entryIndex)].filter(node => node !== null);
  const pistes = new Set(preset.routing.pisteWays), lifts = new Set(preset.routing.liftWays);
  const signed = new Set(graph.edges.filter(edge => !edge.synthetic && !edge.custom && !edge.offPiste
    && !edge.skeletonArm && !edge.spineDuplicate
    && (edge.kind === 'lift' ? edge.liftWayId !== undefined && lifts.has(edge.isDownload ? -edge.liftWayId : edge.liftWayId)
      : edge.srcWayId !== undefined && pistes.has(edge.srcWayId))).map(edge => edge.id));
  const request = { resortId: graph.resortId, prefs, closedKeys };
  const result = planWithApproach(graph, request, from, entry, at, arrival =>
    planItinerary(graph, { ...request, fromNodeId: entry, toNodeId: entry, timing: { mode: 'now' } },
      stops, arrival, stops.concat(entry).map(() => signed)));
  if (!result.routes.length && result.error?.key !== 'app.approach.noRoute') return unavailable();
  return { ...result, routes: result.routes.map(route => ({ ...route, signedCircuit: preset.id })) };
}

function unavailable(): PlanResult {
  return { routes: [], error: { key: 'app.resort.iconicNoRoute' } };
}
