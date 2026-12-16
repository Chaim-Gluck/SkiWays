import type { GraphEdge, ResortGraph } from '../../src/types/domain';
import type { GraphConstants } from '../../src/config/graphConstants';
import type { NormPiste } from './normalize';
import { stationConnectivity } from './stationAccess';

/** Reconcile compiled direction with a short, explicitly one-way mapped station exit. */
export function preserveMappedStationExits(graph: ResortGraph, pistes: readonly NormPiste[], c: GraphConstants) {
  const mapped = new Map(pistes.filter(piste => piste.onewayForward && !piste.name && !piste.ref
    && !piste.area && !piste.offPiste && !piste.skeletonArm && piste.color !== 'unknown').map(piste => [piste.wayId, piste]));
  const byWay = new Map<number, GraphEdge[]>();
  const outgoing = new Map<string, GraphEdge[]>();
  const tops = new Set<string>();
  for (const edge of graph.edges) {
    (outgoing.get(edge.from) ?? outgoing.set(edge.from, []).get(edge.from)!).push(edge);
    if (edge.srcWayId != null && mapped.has(edge.srcWayId)) {
      (byWay.get(edge.srcWayId) ?? byWay.set(edge.srcWayId, []).get(edge.srcWayId)!).push(edge);
    }
    if (edge.kind === 'lift' && !edge.isDownload && edge.dropM > 0) tops.add(edge.to);
  }
  const stations = new Set(graph.nodes.filter(node => node.kind === 'lift_station').map(node => node.id));
  const corrected: GraphEdge[] = [];
  const review: string[] = [];
  let result = graph;
  for (const [wayId, edges] of byWay) {
    if (edges.length !== 1) continue;
    const [edge] = edges;
    const { points, color } = mapped.get(wayId)!;
    if (edge.kind !== 'piste' || edge.synthetic || edge.custom || edge.area || edge.skeletonArm || edge.spineDuplicate
      || edge.offPiste || edge.color !== color || !tops.has(edge.to) || !stations.has(edge.to)
      || edge.geometry.length !== points.length || !edge.geometry.every((p, i) => {
        const source = points[points.length - 1 - i];
        return p.lon === source.lon && p.lat === source.lat;
      })) continue;
    const topExits = outgoing.get(edge.to) ?? [];
    const next = outgoing.get(edge.from) ?? [];
    if (topExits.some(e => e.kind === 'lift') || edge.lengthM > c.liftSkiOutRadius
      || !(edge.dropM < 0 && -edge.dropM <= c.maxTraverseClimb)
      || !next.some(e => e.id !== edge.id && e.kind === 'piste' && e.color === color && e.dropM < 0
        && (e.pisteName || e.pisteRef) && !e.synthetic && !e.custom && !e.area && !e.offPiste && !e.skeletonArm && !e.spineDuplicate)) {
      review.push(`w${wayId} (${edge.id}): station exit disagrees with its mapped direction; no safe automatic correction`);
      continue;
    }
    const reversed: GraphEdge = {
      ...edge, from: edge.to, to: edge.from, geometry: [...edge.geometry].reverse(), dropM: -edge.dropM,
      ...(edge.gradient == null ? {} : { gradient: -edge.gradient }),
    };
    const trial = { ...result, edges: result.edges.map(e => e.id === edge.id ? reversed : e) };
    const before = stationConnectivity(result);
    const after = stationConnectivity(trial);
    if ([...before.fwd].some(id => !after.fwd.has(id)) || [...before.back].some(id => !after.back.has(id))) {
      review.push(`w${wayId} (${edge.id}): following the mapped direction would sever lift access elsewhere`);
      continue;
    }
    result = trial;
    corrected.push(reversed);
  }
  return { graph: result, corrected, review };
}
