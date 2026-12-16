import type { GraphEdge } from '../types/domain';

export function isMappedSkiOutEdge(edge: GraphEdge): boolean {
  return edge.kind === 'piste' && edge.dropM <= 0 && !edge.routeStartParentId
    && !edge.synthetic && !edge.custom && !edge.offPiste && !edge.area
    && !edge.skeletonArm && !edge.spineDuplicate;
}

export function traceSkiOutPrefix(
  out: (nodeId: string) => readonly GraphEdge[], start: string, mayFollow: (edge: GraphEdge) => boolean,
) {
  const edges: GraphEdge[] = [];
  const seen = new Set([start]);
  let end = start;
  for (;;) {
    const exits = out(end);
    if (exits.length !== 1 || !isMappedSkiOutEdge(exits[0]) || !mayFollow(exits[0])) return { edges, end };
    const edge = exits[0];
    if (seen.has(edge.to)) return null;
    edges.push(edge);
    seen.add(edge.to);
    end = edge.to;
  }
}
