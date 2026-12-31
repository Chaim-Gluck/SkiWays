import type { GraphEdge, GraphNode, ResortGraph } from '../types/domain.ts';
import { resolveReviewedFeature, type ReviewedFeature } from './reviewedFeatures.ts';
import { resolveReviewedLiftWays, type ReviewedLiftWays } from './reviewedLiftWays.ts';
import { resolveReviewedOutline, type ReviewedOutline } from './reviewedOutlines.ts';
import { sharedOpenParts } from './sharedParts.ts';
import type { TrialAssessment } from './statusTrial.ts';

/** One operator record pinned to the exact mapped terrain it describes. */
export interface ReviewedEntry {
  source: { readonly id: string };
  feature: ReviewedFeature | ReviewedLiftWays;
  /** Further mapped pieces of the same service or run. All must resolve, or none applies. */
  parts?: readonly ReviewedFeature[];
  /** Mapped areas with the run's own label; their app-built links close with it. */
  outlines?: readonly ReviewedOutline[];
  /** Other records for this same terrain. The match applies only while all of them agree. */
  peers?: readonly string[];
}

export type ReviewHold = 'not-reviewed' | 'source-changed' | 'graph-changed' | 'conflict' | 'peers-disagree';
/** Not open yet is as unusable as closed. */
const shut = (status: string) => status === 'closed' || status === 'preparation';
type Resolve = (entry: ReviewedEntry) => GraphEdge[] | null;

const isReal = (edge: GraphEdge) => !edge.synthetic && !edge.custom && !edge.area && !edge.skeletonArm && !edge.spineDuplicate;
const mayBeOffPiste = (feature: ReviewedEntry['feature']) => feature.kind === 'piste' && !!feature.offPiste;

function mappedEdges(
  entry: ReviewedEntry, graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>,
): GraphEdge[] | null {
  const edges: GraphEdge[] = [];
  for (const feature of [entry.feature, ...entry.parts ?? []]) {
    const main = feature.kind === 'lift-ways' ? resolveReviewedLiftWays(feature, graph, nodes)
      : resolveReviewedFeature(feature, graph, nodes);
    if (!main?.length || main.some(edge => !isReal(edge) || (edge.offPiste && !mayBeOffPiste(feature)))) return null;
    edges.push(...main);
  }
  for (const outline of entry.outlines ?? []) {
    const links = resolveReviewedOutline(outline, graph, nodes);
    if (!links) return null;
    edges.push(...links);
  }
  return edges;
}

const resolvers = new WeakMap<ResortGraph, Resolve>();

/** Each match needs only its own ways, same-name pieces and the lifts, so index once per graph and reuse. */
function resolverFor(graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>): Resolve {
  const known = resolvers.get(graph);
  if (known) return known;
  const byWay = new Map<number, GraphEdge[]>();
  const byName = new Map<string, GraphEdge[]>();
  const byRef = new Map<string, GraphEdge[]>();
  const add = <K>(index: Map<K, GraphEdge[]>, key: K | undefined, edge: GraphEdge) => {
    if (key === undefined) return;
    const group = index.get(key);
    if (group) group.push(edge); else index.set(key, [edge]);
  };
  for (const edge of graph.edges) {
    if (edge.kind === 'lift') continue;
    add(byWay, edge.srcWayId, edge);
    add(byName, (edge.sourcePisteLabel ?? edge).pisteName, edge);
    add(byRef, (edge.sourcePisteLabel ?? edge).pisteRef, edge);
  }
  const lifts = graph.edges.filter(edge => edge.kind === 'lift');
  const done = new Map<string, GraphEdge[] | null>();
  const resolve: Resolve = entry => {
    const cached = done.get(entry.source.id);
    if (cached !== undefined) return cached;
    const scope = new Set<GraphEdge>();
    const include = (edges: readonly GraphEdge[] | undefined) => edges?.forEach(edge => scope.add(edge));
    for (const feature of [entry.feature, ...entry.parts ?? []]) {
      if (feature.kind !== 'piste') { include(lifts); continue; }
      include(byName.get(feature.pisteName));
      if (feature.exclusiveRef) include(byRef.get(feature.pisteRef));
      for (const way of feature.ways) {
        include(byWay.get(way.id));
        if (way.pisteName) include(byName.get(way.pisteName));
      }
    }
    for (const outline of entry.outlines ?? []) include(byWay.get(outline.id));
    const edges = mappedEdges(entry, { ...graph, edges: [...scope] }, nodes);
    done.set(entry.source.id, edges);
    return edges;
  };
  resolvers.set(graph, resolve);
  return resolve;
}

export interface ReviewedAssessment {
  reviewedItems: TrialAssessment['reviewedItems'];
  heldItems: readonly { sourceId: string; reason: ReviewHold }[];
  closedEdgeIds: readonly string[];
  closedKeys: readonly string[];
  unreviewedCount: number;
}

/**
 * Apply a reviewed registry to one report. Null means the graph itself is unusable. The caller owns
 * source identity and observation time: `current` says whether this report may close anything now.
 */
export function assessReviewedRows<R extends { id: string; name: string; status: string; reserved?: unknown; hours?: string | null }, E extends ReviewedEntry>(
  sourceRows: readonly R[], graph: ResortGraph | null, resortId: string, registry: ReadonlyMap<string, E>,
  sameSource: (row: R, source: E['source']) => boolean, current: boolean,
): ReviewedAssessment | null {
  if (!graph || graph.resortId !== resortId || !graph.nodes.length || !graph.edges.length
      || new Set(graph.edges.map(edge => edge.id)).size !== graph.edges.length || graph.edges.some(edge => !edge.id)) return null;
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  if (nodes.size !== graph.nodes.length || graph.nodes.some(node => !node.id)) return null;

  const resolve = resolverFor(graph, nodes);
  const counts = new Map<string, number>();
  for (const row of sourceRows) counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
  const held = new Map<string, ReviewHold>();
  const reviewed: TrialAssessment['reviewedItems'][number][] = [];
  const owners = new Map<string, Set<string>>();
  const rows = new Map(sourceRows.map(row => [row.id, row]));
  const terrainKey = (id: string) => [id, ...registry.get(id)?.peers ?? []].sort().join();
  for (const row of sourceRows) {
    if (counts.get(row.id) !== 1) { held.set(row.id, 'conflict'); continue; }
    const entry = registry.get(row.id);
    if (!entry) { held.set(row.id, 'not-reviewed'); continue; }
    if (!sameSource(row, entry.source)) { held.set(row.id, 'source-changed'); continue; }
    const edges = resolve(entry);
    if (!edges) { held.set(row.id, 'graph-changed'); continue; }
    for (const edge of edges) owners.set(edge.id, (owners.get(edge.id) ?? new Set()).add(terrainKey(row.id)));
    if (entry.peers?.some(id => {
      const peer = rows.get(id);
      return !peer || counts.get(id) !== 1 || !sameSource(peer, registry.get(id)!.source)
        || (peer.status !== row.status && !(shut(peer.status) && shut(row.status)));
    })) { held.set(row.id, 'peers-disagree'); continue; }
    reviewed.push({
      sourceId: row.id, kind: entry.feature.kind === 'piste' ? 'piste' : 'lift', name: row.name,
      edgeIds: edges.map(edge => edge.id).sort(),
      state: row.status === 'closed' || row.status === 'preparation' || row.status === 'open' ? row.status : 'unknown',
      ...(row.hours && entry.feature.kind !== 'piste' ? { hours: row.hours } : {}),
      ...(row.status === 'open' ? { canShowSharedOpen: true as const } : {}),
      ...(shut(row.status) ? { canShareClosureOverlay: true as const } : {}),
    });
  }
  const matchedItems = reviewed.filter(item => {
    if (item.edgeIds.every(id => owners.get(id)!.size === 1)) return true;
    held.set(item.sourceId, 'conflict');
    return false;
  });
  const closed = new Set(current ? matchedItems.filter(item => shut(item.state)).flatMap(item => item.edgeIds) : []);
  const shared = closed.size ? sharedOpenParts(graph, matchedItems.map(item => ({
    ...item, open: item.state === 'open',
    // Terrain kept for training or a race is shut to the public whatever joins it.
    blanket: item.state === 'closed' && !rows.get(item.sourceId)?.reserved,
  })), closed) : new Map<string, string[]>();
  const reviewedItems = matchedItems.map(item => {
    const open = shared.get(item.sourceId);
    if (!open) return item;
    for (const id of open) closed.delete(id);
    return { ...item, inferredPisteAccessEdgeIds: open };
  });
  const closedEdgeIds = [...closed].sort();
  return {
    reviewedItems, closedEdgeIds, closedKeys: closedEdgeIds.map(id => `edge:${id}`),
    heldItems: [...held].map(([sourceId, reason]) => ({ sourceId, reason })),
    unreviewedCount: sourceRows.length - reviewedItems.length,
  };
}
