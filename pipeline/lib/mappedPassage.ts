import type { GraphConstants } from '../../src/config/graphConstants';
import type { GraphEdge, GraphNode, ResortGraph } from '../../src/types/domain';
import { haversineM, polylineLength3dM } from '../../src/utils/geo';
import type { NormPiste } from './normalize';
import type { RawWay } from './overpass';

export interface ReviewedPassage {
  id: string;
  mode: 'walk' | 'piste';
  fromOsmNode: number;
  toOsmNode: number;
  ways: number[];
  maxLengthM: number;
  why: string;
}

/** Re-emit exact, contiguous source ways whose station or tunnel endpoints were collapsed. */
export function preserveMappedPassages(
  graph: ResortGraph, pistes: readonly NormPiste[], raw: readonly RawWay[],
  entries: readonly ReviewedPassage[], c: GraphConstants,
) {
  const rawById = new Map(raw.map(w => [w.id, w]));
  const pistesById = new Map(pistes.map(p => [p.wayId, p]));
  const nodes = new Map(graph.nodes.map(n => [n.id, n]));
  const ids = new Set(graph.edges.map(e => e.id));
  const added: GraphEdge[] = [];
  const review: string[] = [];
  for (const entry of entries) {
    const start = nodes.get(`n${entry.fromOsmNode}`);
    const finish = nodes.get(`n${entry.toOsmNode}`);
    const fail = (why: string) => review.push(`${entry.id}: ${why}`);
    if (!start || !finish || start === finish || !entry.ways.length || new Set(entry.ways).size !== entry.ways.length
      || !(entry.maxLengthM > 0 && entry.maxLengthM <= 150)) {
      fail('missing mapped endpoints');
      continue;
    }

    const pendingNodes: GraphNode[] = [];
    const pendingEdges: GraphEdge[] = [];
    let node = start.id;
    let osmNode = entry.fromOsmNode;
    let valid = true;
    for (const [i, wayId] of entry.ways.entries()) {
      const way = rawById.get(wayId);
      const piste = pistesById.get(wayId);
      const pts = piste?.points ?? [];
      const last = pts.at(-1);
      const tags = way?.tags;
      const modeMatches = entry.mode === 'walk'
        ? tags?.['piste:type'] === 'connection' && ['footway', 'steps', 'corridor'].includes(tags.highway)
        : tags?.['piste:type'] === 'downhill' && piste?.color !== 'unknown';
      if (!way || !piste || !modeMatches || piste.area || piste.offPiste || !last
        || pts.length < 2 || pts[0].osmId !== osmNode || way.nodes.at(-1) !== last.osmId
        || tags?.oneway === '-1' || tags?.['piste:oneway'] === '-1'
        || ['no', 'private'].some(access => tags?.access === access || tags?.foot === access)) {
        valid = false;
        break;
      }
      const geometry = pts.map(({ lon, lat, ele }) => ({ lon, lat, ele }));
      const next = i === entry.ways.length - 1 ? finish.id : `passage:${entry.id}:${last.osmId}`;
      const id = `mapped-passage:${entry.id}:${wayId}`;
      if (ids.has(id) || nodes.has(next) && next !== finish.id || !(polylineLength3dM(geometry) > 0)) {
        valid = false;
        break;
      }
      if (next !== finish.id) pendingNodes.push({ id: next, kind: 'junction', point: geometry.at(-1)! });
      pendingEdges.push({
        id, from: node, to: next, srcWayId: wayId, geometry,
        kind: entry.mode === 'walk' ? 'connector' : 'piste',
        ...(entry.mode === 'walk' ? { connectorKind: 'walking' as const } : {
          color: piste.color, pisteName: piste.name, pisteRef: piste.ref,
        }),
        lengthM: polylineLength3dM(geometry),
        dropM: (last.ele ?? pts[0].ele ?? 0) - (pts[0].ele ?? last.ele ?? 0),
      });
      node = next;
      osmNode = last.osmId;
    }
    if (!valid || osmNode !== entry.toOsmNode
      || haversineM(start.point, pendingEdges[0].geometry[0]) > c.Hmerge
      || haversineM(finish.point, pendingEdges.at(-1)!.geometry.at(-1)!) > c.Hmerge
      || pendingEdges.reduce((m, e) => m + e.lengthM, 0) > entry.maxLengthM
      || (entry.mode === 'piste' && pendingEdges.reduce((m, e) => m + Math.max(0, e.dropM), 0) > c.maxTraverseClimb)) {
      fail('source ways no longer form the reviewed passage');
      continue;
    }
    for (const n of pendingNodes) nodes.set(n.id, n);
    for (const e of pendingEdges) ids.add(e.id);
    added.push(...pendingEdges);
  }
  return { graph: added.length ? { ...graph, nodes: [...nodes.values()], edges: [...graph.edges, ...added] } : graph,
    added, review };
}
