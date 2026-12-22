import type { GraphEdge, ResortGraph, Route, RouteRequest } from '../types/domain';
import { planRoutes, routeForEdges, type PlanResult } from './plan';
import { findRouteStart, graphWithRouteStart, type StartCandidate } from './routeStart';
import type { LivePosition } from '../hooks/useLiveLocation';

type ApproachRequest = Omit<RouteRequest, 'fromNodeId' | 'toNodeId' | 'timing'>;

export function resolveApproachOrigin(graph: ResortGraph, fix: LivePosition, nodeId: string) {
  const { node, candidates } = findRouteStart(graph, { ...fix, ele: null }, Math.max(12, fix.accuracy));
  if (node) return { graph, from: node.id, anchor: undefined };
  return candidates.length === 1 ? resolveApproachCandidate(graph, candidates[0], nodeId) : null;
}

export function resolveApproachCandidate(graph: ResortGraph, candidate: StartCandidate, nodeId: string) {
  if (candidate.edge.kind !== 'piste') return null;
  const anchor = { nodeId, candidate };
  const withOrigin = graphWithRouteStart(graph, anchor);
  return withOrigin ? { graph: withOrigin, from: nodeId, anchor } : null;
}

/** Route to the selected entry, then plan the main route at the actual entry ETA. */
export function planWithApproach(
  graph: ResortGraph, request: ApproachRequest, from: string, entry: string,
  at: Date, planMain: (atEntry: Date) => PlanResult,
): PlanResult {
  if (from === entry) return planMain(at);
  const approach = planRoutes(graph, { ...request, fromNodeId: from, toNodeId: entry, timing: { mode: 'now' } }, at);
  if (!approach.routes.length) return { routes: [], error: { key: 'app.approach.noRoute' } };
  const index = new Map(graph.edges.map(edge => [edge.id, edge]));
  let failure: PlanResult['error'];
  for (const prefix of approach.routes) {
    const time = prefix.legs.reduce((ms, leg) => ms + leg.durationS * 1000, at.getTime());
    const main = planMain(new Date(time));
    const edges = prefix.legs.map(leg => index.get(leg.edgeId));
    if (edges.some(edge => !edge)) continue;
    const routes = prependApproach(graph, request, edges.filter(edge => edge !== undefined), main.routes, at);
    if (routes.length) return { routes };
    failure ??= main.error;
  }
  return { routes: [], error: failure ?? { key: 'app.approach.mainUnavailable' } };
}

export function prependApproach(
  graph: ResortGraph, request: ApproachRequest, prefix: readonly GraphEdge[], main: readonly Route[], at: Date,
): Route[] {
  const entry = prefix.at(-1)?.to;
  if (!entry) return [...main];
  const index = new Map(graph.edges.map(edge => [edge.id, edge]));
  return main.flatMap(route => {
    if (route.legs[0]?.fromNodeId !== entry) return [];
    const edges = route.legs.map(leg => index.get(leg.edgeId));
    if (edges.some(edge => !edge)) return [];
    const combined = routeForEdges(graph, request.prefs, [...prefix, ...edges.filter(edge => edge !== undefined)],
      route.id, request.closedKeys, at);
    if (!combined) return [];
    return [{
      ...combined,
      objective: route.objective,
      waypoints: [
        { nodeId: entry, afterLeg: prefix.length - 1 },
        ...(route.waypoints ?? []).map(stop => ({ ...stop, afterLeg: stop.afterLeg + prefix.length })),
      ],
      ...(route.fixedDescentStart !== undefined ? { fixedDescentStart: route.fixedDescentStart + prefix.length } : {}),
    }];
  });
}
