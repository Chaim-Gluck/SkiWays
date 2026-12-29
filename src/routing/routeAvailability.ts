import type { GraphEdge, Preferences, ResortGraph, Route } from '../types/domain';
import { edgeCost } from './cost';
import { resolveClosedEdgeIds } from './closures';

export type ChainAvailability =
  | { allowed: true; edges: GraphEdge[] }
  | { allowed: false; reason: 'empty' | 'missing' | 'disconnected' | 'closed' | 'preferences' | 'invalid-time'; edgeId?: string };

/** Re-read current edges, rather than replaying stale edge objects or refused zero-cost legs. */
export function checkEdgeChain(
  graph: ResortGraph, prefs: Preferences, chain: readonly GraphEdge[],
  closedKeys: readonly string[] = [], start = new Date(),
): ChainAvailability {
  if (!chain.length) return { allowed: false, reason: 'empty' };
  if (!Number.isFinite(start.getTime())) return { allowed: false, reason: 'invalid-time' };
  const byId = new Map(graph.edges.map(edge => [edge.id, edge]));
  const nodes = new Set(graph.nodes.map(node => node.id));
  const closed = resolveClosedEdgeIds(graph, closedKeys);
  const edges: GraphEdge[] = [];
  let at = start.getTime();
  for (const original of chain) {
    const edge = byId.get(original.id);
    if (!edge || edge.from !== original.from || edge.to !== original.to || edge.kind !== original.kind
        || edge.srcWayId !== original.srcWayId || edge.liftType !== original.liftType
        || !nodes.has(edge.from) || !nodes.has(edge.to)) {
      return { allowed: false, reason: 'missing', edgeId: original.id };
    }
    if (edges.length && edges[edges.length - 1].to !== edge.from) {
      return { allowed: false, reason: 'disconnected', edgeId: edge.id };
    }
    if (closed.has(edge.id)) return { allowed: false, reason: 'closed', edgeId: edge.id };
    const cost = edgeCost(edge, prefs, new Date(at), 'fastest', edges.at(-1));
    if (!cost.allowed || !Number.isFinite(cost.seconds)) {
      return { allowed: false, reason: 'preferences', edgeId: edge.id };
    }
    edges.push(edge);
    at += cost.seconds * 1000;
  }
  return { allowed: true, edges };
}

export function checkRouteAvailability(
  graph: ResortGraph, prefs: Preferences, route: Route, closedKeys: readonly string[] = [], start = new Date(),
): ChainAvailability {
  const byId = new Map(graph.edges.map(edge => [edge.id, edge]));
  const chain: GraphEdge[] = [];
  for (const leg of route.legs) {
    const edge = byId.get(leg.edgeId);
    if (!edge || edge.from !== leg.fromNodeId || edge.to !== leg.toNodeId
        || edge.kind !== leg.kind || edge.liftType !== leg.liftType) {
      return { allowed: false, reason: 'missing', edgeId: leg.edgeId };
    }
    chain.push(edge);
  }
  return checkEdgeChain(graph, prefs, chain, closedKeys, start);
}

/** Unknown position checks the whole route; a reliable position excludes already-skied legs. */
export function closedRemainingEdges(route: Route, closed: ReadonlySet<string>, firstLeg = 0): string[] {
  const start = Number.isInteger(firstLeg) && firstLeg >= 0 ? firstLeg : 0;
  return [...new Set(route.legs.slice(start).filter(leg => closed.has(leg.edgeId)).map(leg => leg.edgeId))];
}

/** Does a newer report shut something these planned routes use, or withdraw an opening they relied on? */
export function reportEffect(
  routes: readonly Route[], closed: ReadonlySet<string>, confirmedOpen: ReadonlySet<string>,
): 'closed' | 'unconfirmed' | null {
  if (routes.some(route => closedRemainingEdges(route, closed).length)) return 'closed';
  return routes.some(route => route.stats.operatingStatus?.liveOpeningEdgeIds?.some(id => !confirmedOpen.has(id)))
    ? 'unconfirmed' : null;
}

/** Expiry or a refresh must not silently resume guidance over a previously blocked stretch. */
export function heldClosureEdges(
  route: Route, previous: readonly string[], blockedNow: readonly string[], firstLeg = 0,
): string[] {
  return closedRemainingEdges(route, new Set([...previous, ...blockedNow]), firstLeg);
}
