import type { GeoPoint, GraphEdge, GraphNode, ResortGraph } from '../types/domain';
import { haversineM, polylineLength3dM, projectOnPolyline } from '../utils/geo';
import { nearestNode } from '../utils/nearest';

export interface StartCandidate {
  edge: GraphEdge;
  point: GeoPoint;
}

export interface EdgeStart {
  nodeId: string;
  candidate: StartCandidate;
}

export type TapDistancePx = (point: Pick<GeoPoint, 'lon' | 'lat'>) => number;

const NODE_TAP_RADIUS_PX = 28;
const NODE_TAP_MAX_M = 60;
const PISTE_TAP_MARGIN_PX = 4;
const PISTE_PIN_ENDPOINT_M = 0.11;

export function findRouteStart(graph: ResortGraph, point: GeoPoint, radiusM: number, allowLift = true, tapDistancePx?: TapDistancePx) {
  const nearby: Array<StartCandidate & { distance: number }> = [];
  const internalLiftNode = (node: GraphNode) => node.kind !== 'lift_station' && graph.edges.some(edge =>
    edge.kind === 'lift' && (edge.from === node.id || edge.to === node.id));
  for (const edge of graph.edges) {
    if (!supportsStart(edge) || (!allowLift && edge.kind === 'lift')) continue;
    const projection = projectOnPolyline(point, edge.geometry);
    if (projection.dist > radiusM) continue;
    // At high zoom a deliberate piste pin can be closer than the GPS endpoint tolerance.
    const endpointM = tapDistancePx && edge.kind === 'piste' ? PISTE_PIN_ENDPOINT_M : 3;
    if (haversineM(projection.point, edge.geometry[edge.geometry.length - 1]) < endpointM) continue;
    const atBeginning = haversineM(projection.point, edge.geometry[0]) < endpointM;
    if (atBeginning && (edge.kind !== 'lift' || graph.nodes.find(n => n.id === edge.from)?.kind === 'lift_station')) continue;
    if (edge.kind === 'lift' && !remainingLiftEdges(graph, edge)) continue;
    nearby.push({ edge, point: projection.point, distance: projection.dist });
  }
  nearby.sort((a, b) => a.distance - b.distance || a.edge.id.localeCompare(b.edge.id));
  const best = nearby[0];
  if (tapDistancePx) {
    let node: GraphNode | null = null;
    let nodePx = Infinity;
    for (const candidate of graph.nodes) {
      // The node hit area is independent of the smaller search radius for mid-edge pins.
      if (haversineM(point, candidate.point) > NODE_TAP_MAX_M) continue;
      const px = tapDistancePx(candidate.point);
      if (px <= NODE_TAP_RADIUS_PX && px < nodePx && !internalLiftNode(candidate)) {
        node = candidate;
        nodePx = px;
      }
    }
    if (node) {
      let linkedPx = nodePx;
      let otherPx = Infinity;
      for (const hit of nearby) {
        if (hit.edge.kind !== 'piste') continue;
        const px = tapDistancePx(hit.point);
        if (hit.edge.from === node.id || hit.edge.to === node.id) linkedPx = Math.min(linkedPx, px);
        else otherPx = Math.min(otherPx, px);
      }
      if (!(otherPx <= PISTE_TAP_MARGIN_PX && otherPx + PISTE_TAP_MARGIN_PX < linkedPx)) {
        return { node, candidates: [] };
      }
    }
  } else {
    const node = nearestNode(graph, point.lon, point.lat);
    const nodeDist = node ? haversineM(point, node.point) : Infinity;
    const internal = node !== null && internalLiftNode(node);
    if (!best || (!internal && nodeDist <= 8 && nodeDist <= best.distance + 4)) {
      return { node: !internal && nodeDist <= radiusM ? node : null, candidates: [] };
    }
  }
  // Nearby candidates are choices, not connections between their lines.
  return { node: null, candidates: best ? nearby.filter(hit => hit.distance <= best.distance + 8) : [] };
}

function supportsStart(edge: GraphEdge) {
  return (edge.kind === 'piste' || edge.kind === 'lift') && edge.geometry.length >= 2
    && !edge.routeStartParentId && !edge.synthetic && !edge.custom && !edge.offPiste
    && !edge.area && !edge.skeletonArm;
}

/** Reopen a deliberately selected piste without re-running nearest-node selection. */
export function matchPisteAnchor(edge: GraphEdge, point: GeoPoint): StartCandidate | null {
  if (edge.kind !== 'piste' || !supportsStart(edge)) return null;
  const cut = projectOnPolyline(point, edge.geometry);
  if (cut.dist > 2 || haversineM(cut.point, edge.geometry[0]) < PISTE_PIN_ENDPOINT_M
    || haversineM(cut.point, edge.geometry.at(-1)!) < PISTE_PIN_ENDPOINT_M) return null;
  return { edge, point: cut.point };
}

function remainingLiftEdges(graph: ResortGraph, first: GraphEdge): GraphEdge[] | null {
  const chain = [first];
  const seen = new Set([first.from]);
  let current = first;
  for (;;) {
    if (seen.has(current.to)) return null;
    if (graph.nodes.find(node => node.id === current.to)?.kind === 'lift_station') return chain;
    seen.add(current.to);
    if (!current.liftName) return null;
    const next = graph.edges.filter(edge => edge.from === current.to && edge.kind === 'lift'
      && edge.liftName === current.liftName && edge.liftType === current.liftType
      && !!edge.isDownload === !!current.isDownload && supportsStart(edge));
    if (next.length !== 1) return null;
    current = next[0];
    chain.push(current);
  }
}

export function graphWithRouteStart(graph: ResortGraph, start: EdgeStart): ResortGraph | null {
  const { candidate, nodeId } = start;
  const parent = graph.edges.find(edge => edge.id === candidate.edge.id);
  if (!parent || !supportsStart(parent) || parent.from !== candidate.edge.from || parent.to !== candidate.edge.to
    || parent.kind !== candidate.edge.kind || graph.nodes.some(node => node.id === nodeId)) return null;
  const cut = projectOnPolyline(candidate.point, parent.geometry);
  if (cut.dist > 1) return null;
  const geometry = [cut.point, ...parent.geometry.slice(cut.segIdx + (cut.t === 1 ? 1 : 0))];
  const fullLength = polylineLength3dM(parent.geometry);
  const fraction = polylineLength3dM(geometry) / fullLength;
  const internalLiftStart = parent.kind === 'lift' && graph.nodes.find(node => node.id === parent.from)?.kind !== 'lift_station';
  if (!(fraction > 0 && (fraction < 1 || (fraction === 1 && internalLiftStart)))) return null;
  const chain = parent.kind === 'lift' ? remainingLiftEdges(graph, parent) : [parent];
  if (!chain) return null;
  const nodes: GraphNode[] = [{ id: nodeId, point: cut.point, kind: 'junction' }];
  const edges = chain.map((source, i): GraphEdge => {
    const from = i === 0 ? nodeId : `${nodeId}:via:${i}`;
    const to = i === chain.length - 1 ? source.to : `${nodeId}:via:${i + 1}`;
    const line = i === 0 ? geometry : source.geometry;
    const scale = i === 0 ? fraction : 1;
    if (to !== source.to) nodes.push({ id: to, point: line[line.length - 1], kind: 'junction' });
    const startEle = line[0].ele;
    const endEle = line[line.length - 1].ele;
    return {
      ...source, id: `${nodeId}:${source.id}`, from, to, geometry: line,
      lengthM: source.lengthM * scale,
      dropM: i === 0 && endEle != null && startEle != null ? endEle - startEle : source.dropM * scale,
      rideSeconds: source.rideSeconds == null ? undefined : source.rideSeconds * scale,
      routeStartParentId: source.id,
    };
  });
  // Only the confirmed ride can use its private continuation; interior split nodes are not exits.
  return { ...graph, nodes: [...graph.nodes, ...nodes], edges: [...graph.edges, ...edges] };
}
