import type { GeoPoint, GraphEdge, GraphNode, LiftType, ResortGraph } from '../types/domain.ts';
import { haversineM, projectOnPolyline, projectOnSegment } from '../utils/geo.ts';

export type ReviewedLine = readonly (readonly [lon: number, lat: number])[];

export type ReviewedFeature =
  | { kind: 'lift'; name: string; liftType: LiftType; line: ReviewedLine;
      /** Null pins a lift the map leaves unnamed, by its type and exact line alone. */
      liftName?: string | null;
      /** When reviewed explicitly, every chain segment must retain this download provision. */
      download?: boolean;
      /** Require the exact mapped lift rather than accepting a relabelled nearby lift. */
      liftWayId?: number;
      /** Further pieces that meet the first at a station instead of continuing it, one line per mapped edge. */
      branches?: readonly ReviewedLine[];
      /** Close parallel lifts can be indistinguishable at the normal 15 m tolerance. */
      exactAlignment?: boolean }
  | { kind: 'piste'; pisteRef: string; pisteName: string;
      /** A new unnumbered same-name way needs a fresh whole-feature review too. */
      guardUnnumbered?: boolean;
      /** Decline new same-ref labels where the reviewed ref had no other owners. Never ref-match. */
      exclusiveRef?: boolean;
      /** Exact grouping for independently reviewed pieces with no verified connection. */
      components?: readonly (readonly number[])[];
      /** Same-label pieces outside this match: its area outlines, or ways reviewed as another record's. */
      outlines?: readonly number[];
      /** Reviewed run whose merged junction node sits just beyond the default drift limit. */
      toleranceM?: number;
      /** The run is a marked itinerary, which the map keeps apart from groomed pistes. */
      offPiste?: true;
      ways: readonly {
        id: number; line: ReviewedLine; pisteName?: string | null; pisteRef?: string | null; connectorOnly?: boolean;
        /** Validate the adjacent mapped piece without assigning its status to this source item. */
        excluded?: boolean;
        /** Only include the connected part of this way after the reviewed junction. */
        after?: readonly [number, number];
      }[] };

// Fixed horizontal drift tripwire: the builder merges endpoints within 12 m. Never anchor DEM heights.
export const REVIEWED_GEOMETRY_TOLERANCE_M = 15;
const TOLERANCE_M = REVIEWED_GEOMETRY_TOLERANCE_M;

function pointIsValid(point: GeoPoint): boolean {
  return !!point && Number.isFinite(point.lon) && Number.isFinite(point.lat)
    && Math.abs(point.lon) <= 180 && Math.abs(point.lat) <= 90;
}

export function edgeIsValid(edge: GraphEdge, nodes: ReadonlyMap<string, GraphNode>, tolerance = TOLERANCE_M): boolean {
  const from = nodes.get(edge.from)?.point;
  const to = nodes.get(edge.to)?.point;
  return !!from && !!to && edge.from !== edge.to && pointIsValid(from) && pointIsValid(to)
    && Array.isArray(edge.geometry) && edge.geometry.length >= 2 && edge.geometry.every(pointIsValid)
    && haversineM(from, edge.geometry[0]) <= tolerance
    && haversineM(to, edge.geometry[edge.geometry.length - 1]) <= tolerance;
}

export function referenceLine(line: ReviewedLine): GeoPoint[] {
  return line.map(([lon, lat]) => ({ lon, lat, ele: null }));
}

function* samples(line: GeoPoint[]): Generator<GeoPoint> {
  yield line[0];
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1];
    const b = line[i];
    // Sparse geometry must not cut across a reviewed bend.
    const steps = Math.max(1, Math.ceil(haversineM(a, b) / 10));
    for (let step = 1; step <= steps; step++) {
      const t = step / steps;
      yield { lon: a.lon + (b.lon - a.lon) * t, lat: a.lat + (b.lat - a.lat) * t, ele: null };
    }
  }
}

/** Whether any segment lies within reach; consecutive samples usually match the segment last used. */
function nearLine(point: GeoPoint, line: GeoPoint[], tolerance: number, last: { segment: number }): boolean {
  const count = line.length - 1;
  for (let i = 0; i < count; i++) {
    const segment = (last.segment + i) % count;
    if (projectOnSegment(point, line[segment], line[segment + 1]).dist <= tolerance) {
      last.segment = segment;
      return true;
    }
  }
  return false;
}

export function geometryAgrees(edges: GraphEdge[], line: GeoPoint[], nodes: ReadonlyMap<string, GraphNode>,
  tolerance = TOLERANCE_M, /** Accept edges covering only part of the line. */ within = false): boolean {
  const last = { segment: 0 };
  for (const edge of edges) {
    for (const point of [nodes.get(edge.from)!.point, nodes.get(edge.to)!.point, ...edge.geometry]) {
      if (!nearLine(point, line, tolerance, last)) return false;
    }
    for (const point of samples(edge.geometry)) {
      if (!nearLine(point, line, tolerance, last)) return false;
    }
  }
  if (within) return true;
  // The reverse check catches truncation, not just displacement.
  const reached = edges.map(edge => ({ edge, last: { segment: 0 } }));
  for (const point of samples(line)) {
    const hit = reached.findIndex(({ edge, last }) => nearLine(point, edge.geometry, tolerance, last));
    if (hit < 0) return false;
    if (hit > 0) reached.unshift(...reached.splice(hit, 1));
  }
  return true;
}

export function components(edges: GraphEdge[]): GraphEdge[][] {
  const incident = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    for (const node of [edge.from, edge.to]) {
      const group = incident.get(node) ?? [];
      group.push(edge);
      incident.set(node, group);
    }
  }
  const remaining = new Set(edges);
  const result: GraphEdge[][] = [];
  for (const first of edges) {
    if (!remaining.delete(first)) continue;
    const group = [first];
    for (let i = 0; i < group.length; i++) {
      for (const node of [group[i].from, group[i].to]) {
        for (const edge of incident.get(node)!) {
          if (remaining.delete(edge)) group.push(edge);
        }
      }
    }
    result.push(group);
  }
  return result;
}

function pairKey(from: string, to: string): string {
  return JSON.stringify([from, to].sort());
}

function liftChainAgrees(
  edges: GraphEdge[], line: GeoPoint[], nodes: ReadonlyMap<string, GraphNode>, download?: boolean,
): boolean {
  const neighbours = new Map<string, Set<string>>();
  const pairs = new Map<string, GraphEdge[]>();
  for (const edge of edges) {
    for (const [from, to] of [[edge.from, edge.to], [edge.to, edge.from]]) {
      const next = neighbours.get(from) ?? new Set<string>();
      next.add(to);
      neighbours.set(from, next);
    }
    const key = pairKey(edge.from, edge.to);
    const pair = pairs.get(key) ?? [];
    pair.push(edge);
    pairs.set(key, pair);
  }
  const terminals = [...neighbours.keys()].filter(id => neighbours.get(id)!.size === 1);
  if (terminals.length !== 2 || [...neighbours.values()].some(next => next.size > 2)) return false;
  const start = terminals.find(id => haversineM(nodes.get(id)!.point, line[0]) <= TOLERANCE_M);
  const end = terminals.find(id => haversineM(nodes.get(id)!.point, line[line.length - 1]) <= TOLERANCE_M);
  if (!start || !end || start === end) return false;

  let previous: string | undefined;
  let current = start;
  while (current !== end) {
    const next = [...neighbours.get(current)!].find(id => id !== previous)!;
    const pair = pairs.get(pairKey(current, next))!;
    const up = pair.filter(edge => !edge.isDownload);
    const down = pair.filter(edge => edge.isDownload);
    if (up.length !== 1 || down.length > 1 || up[0].from !== current || up[0].to !== next
        || down.some(edge => edge.from !== next || edge.to !== current)
        || (download !== undefined && down.length !== Number(download))) return false;
    previous = current;
    current = next;
  }
  return geometryAgrees(edges, line, nodes);
}

/** Every mapped edge must be one of the reviewed pieces, in its reviewed direction, and none may be missing. */
function branchesAgree(
  edges: GraphEdge[], lines: readonly GeoPoint[][], nodes: ReadonlyMap<string, GraphNode>, download?: boolean,
): boolean {
  const up = edges.filter(edge => !edge.isDownload);
  const down = edges.filter(edge => edge.isDownload);
  const same = (edge: GraphEdge, line: GeoPoint[]) => haversineM(nodes.get(edge.from)!.point, line[0]) <= TOLERANCE_M
    && haversineM(nodes.get(edge.to)!.point, line[line.length - 1]) <= TOLERANCE_M && geometryAgrees([edge], line, nodes);
  return up.length === lines.length && up.every(edge => lines.some(line => same(edge, line)))
    && lines.every(line => up.some(edge => same(edge, line)))
    && down.every(edge => up.some(other => other.from === edge.to && other.to === edge.from))
    && (download === undefined || down.length === (download ? up.length : 0));
}

function liftEdges(
  mapping: Extract<ReviewedFeature, { kind: 'lift' }>,
  graph: ResortGraph,
  nodes: ReadonlyMap<string, GraphNode>,
): GraphEdge[] | null {
  const candidates = graph.edges.filter(edge => !edge.custom && !edge.synthetic
    && edge.kind === 'lift' && (edge.liftName ?? null) === (mapping.liftName === undefined ? mapping.name : mapping.liftName) && edge.liftType === mapping.liftType);
  if (candidates.some(edge => !edgeIsValid(edge, nodes))) return null;
  const line = referenceLine(mapping.line);
  const lines = [line, ...(mapping.branches ?? []).map(referenceLine)];
  const nearby = components(candidates).filter(group => group.some(edge =>
    edge.geometry.some(point => projectOnPolyline(point, line).dist <= TOLERANCE_M)
    || line.some(point => projectOnPolyline(point, edge.geometry).dist <= TOLERANCE_M)));
  if (nearby.length !== 1 || !(mapping.branches ? branchesAgree(nearby[0], lines, nodes, mapping.download)
    : liftChainAgrees(nearby[0], line, nodes, mapping.download))) return null;

  const owned = new Set(nearby[0]);
  const serviceNodes = new Set(nearby[0].flatMap(edge => [edge.from, edge.to]));
  // A renamed twin must not silently escape. Other lift types are distinct services.
  const neighbours = graph.edges.filter(edge => !edge.custom && !edge.synthetic && edge.kind === 'lift'
      && edge.liftType === mapping.liftType && serviceNodes.has(edge.from) && serviceNodes.has(edge.to)
      && !owned.has(edge));
  if (neighbours.length) return null;
  if (mapping.liftWayId !== undefined) {
    const mapped = graph.edges.filter(edge => edge.kind === 'lift' && !edge.custom && !edge.synthetic
      && edge.liftWayId === mapping.liftWayId);
    if (mapped.length !== owned.size || mapped.some(edge => !owned.has(edge))) return null;
  }
  if (mapping.exactAlignment) {
    // Check the cable itself; compiled station nodes can be snapped to a nearby lift.
    const [edge] = nearby[0];
    if (nearby[0].length !== 1 || edge.isDownload
      || haversineM(edge.geometry[0], line[0]) > 1
      || haversineM(edge.geometry.at(-1)!, line.at(-1)!) > 1
      || [...samples(edge.geometry)].some(point => projectOnPolyline(point, line).dist > 1)
      || [...samples(line)].some(point => projectOnPolyline(point, edge.geometry).dist > 1)) return null;
  }
  return nearby[0];
}

function pisteEdges(
  mapping: Extract<ReviewedFeature, { kind: 'piste' }>,
  graph: ResortGraph,
  nodes: ReadonlyMap<string, GraphNode>,
): GraphEdge[] | null {
  const tolerance = mapping.toleranceM ?? TOLERANCE_M;
  const ways = new Set(mapping.ways.map(way => way.id));
  const expectedNames = new Map(mapping.ways.map(way => [
    way.id, way.pisteName === undefined ? mapping.pisteName : way.pisteName,
  ]));
  const expectedRefs = new Map(mapping.ways.map(way => [
    way.id, way.pisteRef === undefined ? mapping.pisteRef : way.pisteRef,
  ]));
  const names = new Set([...expectedNames.values()].filter(name => name !== null));
  const relatedRefs = new Set([mapping.pisteRef, ...expectedRefs.values()].filter(ref => ref !== null));
  if (graph.edges.some(edge => {
    const { pisteRef, pisteName } = edge.sourcePisteLabel ?? edge;
    return !edge.custom && !edge.synthetic
      && ((names.has(pisteName ?? '') && (relatedRefs.has(pisteRef ?? '') || (mapping.guardUnnumbered && !pisteRef)))
        || (mapping.exclusiveRef && pisteRef === mapping.pisteRef))
      && (edge.srcWayId === undefined || (!ways.has(edge.srcWayId) && !mapping.outlines?.includes(edge.srcWayId)));
  })) return null;
  const edges = graph.edges.filter(edge => !edge.custom && edge.srcWayId !== undefined && ways.has(edge.srcWayId));
  if (edges.some(edge => {
    const { pisteRef, pisteName } = edge.sourcePisteLabel ?? edge;
    return edge.synthetic || edge.area || edge.skeletonArm || edge.spineDuplicate || !!edge.offPiste !== !!mapping.offPiste
      || (edge.kind !== 'piste' && edge.kind !== 'connector')
      || (pisteName ?? null) !== expectedNames.get(edge.srcWayId!)
      || (pisteRef ?? null) !== expectedRefs.get(edge.srcWayId!)
      || !edgeIsValid(edge, nodes, tolerance);
  })) return null;
  const actual = components(edges);
  if (mapping.components) {
    const signature = (groups: readonly (readonly number[])[]) => groups
      .map(group => [...new Set(group)].sort((a, b) => a - b).join(',')).sort().join(';');
    if (signature(actual.map(group => group.map(edge => edge.srcWayId!))) !== signature(mapping.components)) return null;
  } else if (actual.length !== 1) return null;

  const owned: GraphEdge[] = [];
  for (const way of mapping.ways) {
    const parts = edges.filter(edge => edge.srcWayId === way.id);
    if (!parts.length || components(parts).length !== 1) return null;
    if (way.connectorOnly
      ? parts.some(edge => edge.kind !== 'connector')
      : !parts.some(edge => edge.kind === 'piste')) return null;
    const line = referenceLine(way.line);
    const ends = [...new Set(parts.flatMap(edge => [edge.from, edge.to]))].map(id => nodes.get(id)!.point);
    if (![line[0], line[line.length - 1]].every(anchor => ends.some(point => haversineM(point, anchor) <= tolerance))
        || !geometryAgrees(parts, line, nodes, tolerance)) return null;
    if (way.excluded) continue;
    if (!way.after) {
      owned.push(...parts);
      continue;
    }
    const [lon, lat] = way.after;
    const ids = [...new Set(parts.flatMap(edge => [edge.from, edge.to]))];
    const candidates = ids.filter(id => haversineM(nodes.get(id)!.point, { lon, lat, ele: null }) <= 1);
    if (candidates.length !== 1) return null;
    const junction = candidates[0];
    // At the cut use only the single downhill continuation. Reverse traversal of the
    // selected pieces inherits the closure, but cannot select the upper inlet.
    const first = parts.filter(edge => edge.kind === 'piste' && edge.from === junction);
    if (first.length !== 1) return null;
    const remaining = new Set([first[0]]);
    const reachable = new Set([first[0].to]);
    const queue = [first[0].to];
    for (let i = 0; i < queue.length; i++) {
      const current = queue[i];
      for (const edge of parts) {
        const next = edge.from === current ? edge.to : edge.to === current ? edge.from : null;
        if (next === null) continue;
        remaining.add(edge);
        if (next !== junction && !reachable.has(next)) { reachable.add(next); queue.push(next); }
      }
    }
    const exits = [...remaining].filter(edge => edge.from === junction || edge.to === junction);
    if (exits.some(edge => edge !== first[0] &&
        (edge.kind !== 'connector' || edge.from !== first[0].to || edge.to !== junction))) return null;
    owned.push(...remaining);
  }
  // Effective-graph split descendants keep provenance; user-authored custom edges do not.
  // The full set was checked for connectivity above; a reviewed shared link may connect owned pieces.
  return owned.length ? owned : null;
}

/** Source-neutral physical ownership only; callers own source identity, state and clock policy. */
export function resolveReviewedFeature(
  mapping: ReviewedFeature, graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>,
): GraphEdge[] | null {
  return mapping.kind === 'lift' ? liftEdges(mapping, graph, nodes) : pisteEdges(mapping, graph, nodes);
}
