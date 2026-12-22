import type { GraphConstants } from '../../src/config/graphConstants';
import type { GraphEdge, ResortGraph } from '../../src/types/domain';
import { haversineM, polylineLength3dM, projectOnPolyline } from '../../src/utils/geo';
import type { NormPiste } from './normalize';

export interface ReviewedLiftApproach {
  wayId: number;
  fromOsmNode: number;
  liftWayId: number;
  why: string;
}

export interface ReviewedPisteStart {
  wayId: number;
  fromOsmNode: number;
  why: string;
}

/** Reuse the initial mapped fragment where an elevation dip points it back at the signed entry. */
export function preserveMappedPisteStarts(
  graph: ResortGraph, pistes: readonly NormPiste[], entries: readonly ReviewedPisteStart[], c: GraphConstants,
) {
  const added: GraphEdge[] = [];
  const review: string[] = [];
  for (const { wayId, fromOsmNode } of entries) {
    const piste = pistes.find(p => p.wayId === wayId);
    const from = `n${fromOsmNode}`;
    const sourced = graph.edges.filter(e => e.srcWayId === wayId && !e.synthetic && !e.custom
      && !e.offPiste && !e.area && !e.skeletonArm);
    if (sourced.some(e => e.from === from)) continue;
    const possible = sourced.filter(e => e.kind === 'piste' && e.to === from);
    const edge = possible.length === 1 ? possible[0] : undefined;
    const first = piste?.points[0];
    if (!piste || !first || first.osmId !== fromOsmNode || piste.skeletonArm || piste.area || piste.offPiste
      || !edge || edge.color !== piste.color || edge.color === 'unknown'
      || !(-edge.dropM > 0 && -edge.dropM <= c.maxTraverseClimb && edge.lengthM <= c.snapToLineRadius)
      || !sourced.some(e => e.from === edge.from && e.to !== from)
      || !graph.nodes.some(n => n.id === from && haversineM(n.point, first) <= c.Hmerge)) {
      review.push(`w${wayId}: no bounded, mapped continuation at ${from}`);
      continue;
    }
    const line = piste.points.map(({ lon, lat, ele }) => ({ lon, lat, ele }));
    const geometry = [...edge.geometry].reverse();
    const positions = geometry.map(p => projectOnPolyline(p, line));
    const offsets = positions.map(p => p.segIdx - 1 + p.t);
    if (positions.some(p => p.dist > 1) || offsets.slice(1).some((offset, i) => offset < offsets[i])
      || offsets.at(-1)! <= offsets[0]) {
      review.push(`w${wayId}: compiled fragment no longer matches the original source direction`);
      continue;
    }
    added.push({ ...edge, id: `mapped-piste-start:${edge.id}`, from, to: edge.from, geometry,
      dropM: -edge.dropM, gradient: undefined });
  }
  return { graph: added.length ? { ...graph, edges: [...graph.edges, ...added] } : graph, added, review };
}

/** Preserve a reviewed, short mapped tail into its actual lift base, even after graph splitting. */
export function preserveMappedLiftApproaches(
  graph: ResortGraph, pistes: readonly NormPiste[], entries: readonly ReviewedLiftApproach[], c: GraphConstants,
) {
  const added: GraphEdge[] = [];
  const review: string[] = [];
  const ids = new Set(graph.edges.map(edge => edge.id));
  for (const { wayId, fromOsmNode, liftWayId } of entries) {
    const warn = (reason: string) => review.push(`w${wayId} to lift w${liftWayId}: ${reason}`);
    const piste = pistes.find(p => p.wayId === wayId);
    const start = piste?.points.findIndex(point => point.osmId === fromOsmNode) ?? -1;
    if (!piste || start < 0 || piste.area || piste.offPiste || piste.skeletonArm || piste.color === 'unknown') {
      warn('the reviewed piste or source anchor no longer matches');
      continue;
    }
    const tail = piste.points.slice(start);
    const last = tail.at(-1)!;
    const source = tail.map(p => ({ lon: p.lon, lat: p.lat, ele: null }));
    if (source.length < 2 || polylineLength3dM(source) > c.snapToLineRadius) {
      warn('the reviewed approach is no longer a short mapped tail');
      continue;
    }
    const from = `n${fromOsmNode}`, to = `n${last.osmId}`;
    if (!graph.edges.some(e => e.kind === 'lift' && !e.isDownload && e.liftWayId === liftWayId
      && e.from === to && haversineM(e.geometry[0], source.at(-1)!) <= 1)) {
      warn('the source tail no longer ends at the reviewed lift boarding node');
      continue;
    }

    // Match the source line, not proximity to another way or to an inferred station connector.
    const edges = graph.edges.filter(e => e.srcWayId === wayId && !e.synthetic && !e.custom
      && !e.offPiste && !e.area && !e.skeletonArm && (e.kind === 'piste' || e.kind === 'connector'));
    const candidates = new Map<string, { edge: GraphEdge; reverse: boolean }[]>();
    for (const edge of edges) {
      const positions = edge.geometry.map(p => projectOnPolyline(p, source));
      if (positions.length < 2 || positions.some(p => p.dist > 1)) continue;
      const offsets = positions.map(p => p.segIdx - 1 + p.t);
      const reverse = offsets[0] > offsets.at(-1)!;
      if (offsets[0] === offsets.at(-1) || offsets.slice(1).some((offset, i) =>
        reverse ? offset > offsets[i] + 1e-6 : offset < offsets[i] - 1e-6)) continue;
      const node = reverse ? edge.to : edge.from;
      const next = candidates.get(node) ?? [];
      next.push({ edge, reverse });
      candidates.set(node, next);
    }
    const chain: { edge: GraphEdge; reverse: boolean }[] = [];
    const visited = new Set<string>();
    let node = from;
    while (node !== to && !visited.has(node)) {
      visited.add(node);
      const next = candidates.get(node);
      if (!next?.length) break;
      // Prefer an existing forward half (flat portions may already be bidirectional).
      const forward = next.filter(step => !step.reverse);
      const options = forward.length ? forward : next;
      if (options.length !== 1) break;
      const step = options[0];
      chain.push(step);
      node = step.reverse ? step.edge.from : step.edge.to;
    }
    const length = chain.reduce((sum, step) => sum + step.edge.lengthM, 0);
    const rise = chain.reduce((sum, { edge, reverse }) => sum + Math.max(0, reverse ? -edge.dropM : edge.dropM), 0);
    if (node !== to || !(length > 0 && length <= c.snapToLineRadius && rise <= c.maxTraverseClimb)) {
      warn('no unambiguous bounded chain on the mapped approach');
      continue;
    }
    for (const { edge, reverse } of chain) {
      if (!reverse) continue;
      const id = `mapped-lift-approach:${edge.id}`;
      if (ids.has(id)) continue;
      ids.add(id);
      added.push({
        ...edge, id, from: edge.to, to: edge.from, geometry: [...edge.geometry].reverse(),
        // Keep piste difficulty and the existing uphill cost; this isn't an unrated shortcut.
        kind: 'piste', connectorKind: undefined, dropM: -edge.dropM, gradient: undefined,
      });
    }
  }
  return { graph: added.length ? { ...graph, edges: [...graph.edges, ...added] } : graph, added, review };
}
