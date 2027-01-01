import type { GraphEdge, GraphNode, LiftType, ResortGraph } from '../types/domain.ts';
import { components, edgeIsValid, geometryAgrees, referenceLine, type ReviewedLine } from './reviewedFeatures.ts';

/**
 * One operator service whose mapped form the single-lift matcher cannot express: consecutive stages,
 * a funicular split around its passing loop, a tunnel whose DEM heights reverse mid-way, an unnamed
 * lift, or parallel lifts sharing both compiled stations.
 */
export interface ReviewedLiftWays {
  kind: 'lift-ways';
  liftType: LiftType;
  /** Whether the mapped service also carries skiers down. */
  download: boolean;
  ways: readonly { id: number; name: string | null; line: ReviewedLine }[];
  /** Same-name stages that were reviewed as other records. Any further one still needs a review. */
  siblings?: readonly number[];
}

export function resolveReviewedLiftWays(
  feature: ReviewedLiftWays, graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>,
): GraphEdge[] | null {
  const pinned = new Map(feature.ways.map(way => [way.id, way]));
  const names = new Set(feature.ways.flatMap(way => way.name === null ? [] : [way.name]));
  // Override edges restore a direction on the same track but carry no way ID. Leaving them out
  // would let a route ride straight through a closed service.
  const related = graph.edges.filter(edge => edge.kind === 'lift' && !edge.custom && !edge.synthetic
    && (edge.liftWayId === undefined ? edge.liftType === feature.liftType && names.has(edge.liftName ?? '') : pinned.has(edge.liftWayId)));
  if (!related.length || related.some(edge => edge.liftType !== feature.liftType || !edgeIsValid(edge, nodes))) return null;

  const owned: GraphEdge[] = [];
  for (const way of feature.ways) {
    const parts = related.filter(edge => edge.liftWayId === way.id);
    if (!parts.length || parts.some(edge => (edge.liftName ?? null) !== way.name)
        || !geometryAgrees(parts, referenceLine(way.line), nodes)) return null;
    owned.push(...parts);
  }
  for (const edge of related) {
    if (edge.liftWayId !== undefined) continue;
    const from = nodes.get(edge.from)!.point;
    const to = nodes.get(edge.to)!.point;
    if (!feature.ways.some(way => geometryAgrees([{ ...edge, geometry: [from, ...edge.geometry, to] }],
      referenceLine(way.line), nodes, undefined, true))) return null;
    owned.push(edge);
  }
  if (components(owned).length !== 1 || owned.some(edge => edge.isDownload) !== feature.download) return null;
  // A new same-name section needs a fresh review rather than silently escaping the closure.
  if (graph.edges.some(edge => edge.kind === 'lift' && !edge.custom && !edge.synthetic && edge.liftWayId !== undefined
    && edge.liftType === feature.liftType && names.has(edge.liftName ?? '') && !pinned.has(edge.liftWayId)
    && !feature.siblings?.includes(edge.liftWayId))) return null;
  return owned;
}