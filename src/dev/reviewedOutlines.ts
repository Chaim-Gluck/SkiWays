import type { GraphEdge, GraphNode, ResortGraph } from '../types/domain.ts';
import { projectOnPolyline } from '../utils/geo.ts';
import { edgeIsValid, referenceLine, REVIEWED_GEOMETRY_TOLERANCE_M, type ReviewedLine } from './reviewedFeatures.ts';

/**
 * A mapped area carrying the same label as a reviewed run. The app builds spines and arms inside it,
 * so a closure that skipped them would leave a way through beside the closed centreline.
 */
export interface ReviewedOutline {
  id: number;
  name: string | null;
  ref: string | null;
  ring: ReviewedLine;
}

function inside(lon: number, lat: number, ring: ReviewedLine): boolean {
  let within = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[j];
    if ((ay > lat) !== (by > lat) && lon < (bx - ax) * (lat - ay) / (by - ay) + ax) within = !within;
  }
  return within;
}

export function resolveReviewedOutline(
  outline: ReviewedOutline, graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>,
): GraphEdge[] | null {
  const edges = graph.edges.filter(edge => edge.srcWayId === outline.id && !edge.custom);
  const ring = referenceLine(outline.ring);
  const valid = edges.length > 0 && edges.every(edge => !edge.synthetic && !edge.offPiste && edge.kind !== 'lift'
    && (edge.pisteName ?? null) === outline.name && (edge.pisteRef ?? null) === outline.ref && edgeIsValid(edge, nodes)
    && edge.geometry.every(point => inside(point.lon, point.lat, outline.ring)
      || projectOnPolyline(point, ring).dist <= REVIEWED_GEOMETRY_TOLERANCE_M));
  return valid ? edges : null;
}