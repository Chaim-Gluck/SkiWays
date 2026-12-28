import type { GraphEdge, GraphNode, ResortGraph } from '../types/domain.ts';
import { resolveReviewedFeature } from './reviewedFeatures.ts';
import { resolveReviewedLiftWays } from './reviewedLiftWays.ts';
import { resolveReviewedOutline } from './reviewedOutlines.ts';
import { SELLA_RESORT, type SellaPreview, type SellaRow } from './sellaStatus.ts';
import { SELLA_REVIEWED, type SellaReviewedMapping } from './sellaReviewed.ts';
import { fetchedTimestamp, romeDayEnd, sameDay, wallAt } from './statusClock.ts';
import type { TrialAssessment } from './statusTrial.ts';

export const SELLA_ROUTING_SOURCE_ID = 'south-tyrol-odh-dss-sella';
const REFRESH_ADVICE_MS = 20 * 60_000;

export type SellaReviewHold = 'not-reviewed' | 'source-changed' | 'graph-changed' | 'conflict' | 'peers-disagree';
export type SellaRoutingReason = 'no-report' | 'no-graph' | 'invalid-time' | 'future-time' | 'different-day' | 'ready';

export interface SellaRoutingAssessment extends TrialAssessment {
  reason: SellaRoutingReason;
  sourceAt: null;
  heldItems: readonly { sourceId: string; reason: SellaReviewHold }[];
  unreviewedCount: number;
  closedEdgeIds: readonly string[];
}

type Clock = Pick<SellaRoutingAssessment, 'reason' | 'fetchedAt' | 'validUntil' | 'refreshRecommended'>;
const noReport: Clock = { reason: 'no-report', fetchedAt: null, validUntil: null, refreshRecommended: false };

function assessClock(retrievedAt: string, nowMs: number): Clock {
  const fetchedAt = fetchedTimestamp(retrievedAt);
  const result: Clock = { ...noReport, reason: 'invalid-time', fetchedAt };
  if (fetchedAt === null || !Number.isFinite(new Date(nowMs).getTime())) return result;
  if (fetchedAt > nowMs) return { ...result, reason: 'future-time' };
  const observationDay = wallAt(fetchedAt);
  const validUntil = romeDayEnd(observationDay);
  if (validUntil === null) return result;
  if (nowMs >= validUntil || !sameDay(observationDay, wallAt(nowMs))) {
    return { ...result, reason: 'different-day', validUntil };
  }
  return { fetchedAt, validUntil, reason: 'ready', refreshRecommended: nowMs - fetchedAt > REFRESH_ADVICE_MS };
}

const registry = new Map(SELLA_REVIEWED.map(entry => [entry.source.id, entry]));
const isReal = (edge: GraphEdge) => !edge.synthetic && !edge.custom && !edge.offPiste && !edge.area
  && !edge.skeletonArm && !edge.spineDuplicate;

function sameSource(row: SellaRow, source: SellaReviewedMapping['source']): boolean {
  return row.sector === source.sector && row.kind === source.kind && row.name === source.name && row.ref === source.ref;
}

type Resolve = (entry: SellaReviewedMapping) => GraphEdge[] | null;
const resolvers = new WeakMap<ResortGraph, Resolve>();

/** Each match needs only its own ways, same-name pieces and the lifts, so index once per graph and reuse. */
function resolverFor(graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>): Resolve {
  const known = resolvers.get(graph);
  if (known) return known;
  const byWay = new Map<number, GraphEdge[]>();
  const byName = new Map<string, GraphEdge[]>();
  const add = <K>(index: Map<K, GraphEdge[]>, key: K | undefined, edge: GraphEdge) => {
    if (key === undefined) return;
    const group = index.get(key);
    if (group) group.push(edge); else index.set(key, [edge]);
  };
  for (const edge of graph.edges) {
    if (edge.kind === 'lift') continue;
    add(byWay, edge.srcWayId, edge);
    add(byName, (edge.sourcePisteLabel ?? edge).pisteName, edge);
  }
  const lifts = { ...graph, edges: graph.edges.filter(edge => edge.kind === 'lift') };
  const done = new Map<string, GraphEdge[] | null>();
  const resolve: Resolve = entry => {
    const cached = done.get(entry.source.id);
    if (cached !== undefined) return cached;
    const { feature } = entry;
    const scope = feature.kind !== 'piste' ? lifts : { ...graph, edges: [...new Set([
      ...feature.ways.flatMap(way => [...byWay.get(way.id) ?? [], ...way.pisteName ? byName.get(way.pisteName) ?? [] : []]),
      ...byName.get(feature.pisteName) ?? [],
      ...(entry.outlines ?? []).flatMap(outline => byWay.get(outline.id) ?? []),
    ])] };
    const edges = mappedEdges(entry, scope, nodes);
    done.set(entry.source.id, edges);
    return edges;
  };
  resolvers.set(graph, resolve);
  return resolve;
}

function mappedEdges(
  entry: SellaReviewedMapping, graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>,
): GraphEdge[] | null {
  const main = entry.feature.kind === 'lift-ways' ? resolveReviewedLiftWays(entry.feature, graph, nodes)
    : resolveReviewedFeature(entry.feature, graph, nodes);
  if (!main?.length || main.some(edge => !isReal(edge))) return null;
  const edges = [...main];
  for (const outline of entry.outlines ?? []) {
    const links = resolveReviewedOutline(outline, graph, nodes);
    if (!links) return null;
    edges.push(...links);
  }
  return edges;
}

/** Pure assessment only. The caller owns observation validity after failed refreshes and Now-only activation. */
export function assessSellaRouting(
  snapshot: SellaPreview | null, graph: ResortGraph | null, nowMs: number,
): SellaRoutingAssessment {
  const clock = snapshot ? assessClock(snapshot.retrievedAt, nowMs) : noReport;
  const empty: SellaRoutingAssessment = {
    ...clock, sourceAt: null, reviewedItems: [], heldItems: [],
    unreviewedCount: snapshot?.rows.length ?? 0, closedKeys: [], closedEdgeIds: [],
  };
  if (!snapshot) return empty;
  if (!graph || graph.resortId !== SELLA_RESORT || !graph.nodes.length || !graph.edges.length
      || new Set(graph.edges.map(edge => edge.id)).size !== graph.edges.length || graph.edges.some(edge => !edge.id)) {
    return { ...empty, reason: 'no-graph' };
  }
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  if (nodes.size !== graph.nodes.length || graph.nodes.some(node => !node.id)) return { ...empty, reason: 'no-graph' };

  const resolve = resolverFor(graph, nodes);
  const counts = new Map<string, number>();
  for (const row of snapshot.rows) counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
  const held = new Map<string, SellaReviewHold>();
  const reviewed: SellaRoutingAssessment['reviewedItems'][number][] = [];
  const owners = new Map<string, Set<string>>();
  const rows = new Map(snapshot.rows.map(row => [row.id, row]));
  const terrainKey = (id: string) => [id, ...registry.get(id)?.peers ?? []].sort().join();
  for (const row of snapshot.rows) {
    if (counts.get(row.id) !== 1) { held.set(row.id, 'conflict'); continue; }
    const entry = registry.get(row.id);
    if (!entry) { held.set(row.id, 'not-reviewed'); continue; }
    if (!sameSource(row, entry.source)) { held.set(row.id, 'source-changed'); continue; }
    const edges = resolve(entry);
    if (!edges) { held.set(row.id, 'graph-changed'); continue; }
    for (const edge of edges) owners.set(edge.id, (owners.get(edge.id) ?? new Set()).add(terrainKey(row.id)));
    if (entry.peers?.some(id => {
      const peer = rows.get(id);
      return !peer || counts.get(id) !== 1 || !sameSource(peer, registry.get(id)!.source) || peer.status !== row.status;
    })) { held.set(row.id, 'peers-disagree'); continue; }
    reviewed.push({
      sourceId: row.id, kind: entry.feature.kind === 'piste' ? 'piste' : 'lift', name: row.name,
      edgeIds: edges.map(edge => edge.id).sort(),
      state: row.status === 'closed' || row.status === 'open' ? row.status : 'unknown',
      ...(row.status === 'open' ? { canShowSharedOpen: true as const } : {}),
      ...(row.status === 'closed' ? { canShareClosureOverlay: true as const } : {}),
    });
  }
  const reviewedItems = reviewed.filter(item => {
    if (item.edgeIds.every(id => owners.get(id)!.size === 1)) return true;
    held.set(item.sourceId, 'conflict');
    return false;
  });
  const closedEdgeIds = clock.reason === 'ready'
    ? [...new Set(reviewedItems.filter(item => item.state === 'closed').flatMap(item => item.edgeIds))].sort() : [];
  return {
    ...empty, reviewedItems, closedEdgeIds, closedKeys: closedEdgeIds.map(id => `edge:${id}`),
    heldItems: [...held].map(([sourceId, reason]) => ({ sourceId, reason })),
    unreviewedCount: snapshot.rows.length - reviewedItems.length,
  };
}
