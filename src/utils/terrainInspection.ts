import type { GraphEdge, GeoPoint } from '../types/domain';
import { edgeClosureKeys, liftClosureKey, pisteClosureKey } from '../routing/closures';
import { haversineM } from './geo';

export interface TerrainHit {
  kind: 'piste' | 'lift';
  name?: string;
  ref?: string;
}

export interface TerrainSelection {
  key: string;
  edge: GraphEdge;
  edges: GraphEdge[];
}

export interface TerrainTap {
  hits: TerrainHit[];
  point: Pick<GeoPoint, 'lon' | 'lat'>;
  pixel: { x: number; y: number };
  project: (point: Pick<GeoPoint, 'lon' | 'lat'>) => { x: number; y: number };
}

export const TERRAIN_MIN_ZOOM = 11.5;
export const TERRAIN_TAP_RADIUS = 13;

function segmentDistance(p: TerrainTap['pixel'], a: TerrainTap['pixel'], b: TerrainTap['pixel']) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dot = dx * dx + dy * dy;
  const f = dot ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / dot)) : 0;
  return Math.hypot(p.x - a.x - dx * f, p.y - a.y - dy * f);
}

export function terrainKey(edge: GraphEdge): string {
  return (edge.kind === 'lift' ? liftClosureKey(edge) : pisteClosureKey(edge)) ?? `edge:${edge.id}`;
}

function inspectable(edge: GraphEdge) {
  return !edge.synthetic && !edge.custom && !edge.area
    && (edge.kind === 'piste' || (edge.kind === 'lift' && !edge.isDownload));
}

export function terrainCandidates(edges: readonly GraphEdge[], tap: TerrainTap): TerrainSelection[] {
  const candidates = new Map<string, { edge: GraphEdge; distance: number }>();
  for (const edge of edges) {
    if (!inspectable(edge) || !tap.hits.some(hit => hit.kind === edge.kind
      && (hit.kind === 'lift' ? hit.name === (edge.liftName || undefined)
        : hit.name === (edge.pisteName || undefined) && hit.ref === (edge.pisteRef || undefined)))) continue;
    let distance = Infinity;
    let previous: TerrainTap['pixel'] | undefined;
    for (const point of edge.geometry) {
      const pixel = tap.project(point);
      if (previous) distance = Math.min(distance, segmentDistance(tap.pixel, previous, pixel));
      previous = pixel;
    }
    if (distance > TERRAIN_TAP_RADIUS) continue;
    const key = terrainKey(edge);
    if (!candidates.has(key) || distance < candidates.get(key)!.distance) candidates.set(key, { edge, distance });
  }
  return [...candidates].sort((a, b) => a[1].distance - b[1].distance)
    .map(([key, { edge }]) => ({ key, edge, edges: edges.filter(item => inspectable(item) && terrainKey(item) === key) }));
}

export function terrainName(edge: GraphEdge): string | undefined {
  const name = edge.kind === 'lift' ? edge.liftName : edge.pisteName;
  const ref = edge.kind === 'lift' ? edge.liftRef : edge.pisteRef;
  return [...new Set([ref?.trim(), name?.trim()].filter(Boolean))].join(' \u00b7 ') || undefined;
}

function terrainChain(edges: GraphEdge[]) {
  const incoming = new Map(edges.map(edge => [edge.to, edge]));
  const outgoing = new Map(edges.map(edge => [edge.from, edge]));
  const start = edges.filter(edge => !incoming.has(edge.from));
  const chain: GraphEdge[] = [];
  if (incoming.size === edges.length && outgoing.size === edges.length && start.length === 1) {
    let edge: GraphEdge | undefined = start[0];
    while (edge && chain.length < edges.length) {
      chain.push(edge);
      edge = outgoing.get(edge.to);
    }
  }
  return chain.length > 0 && chain.length === edges.length ? chain : undefined;
}

export function terrainMetrics(selection: TerrainSelection) {
  const chain = terrainChain(selection.edges);
  const edges = chain ?? [selection.edge];
  return {
    full: !!chain, lengthM: edges.reduce((sum, edge) => sum + edge.lengthM, 0),
    start: edges[0].geometry[0]?.ele,
    finish: edges.at(-1)?.geometry.at(-1)?.ele,
    rideSeconds: edges.every(edge => edge.rideSeconds != null)
      ? edges.reduce((sum, edge) => sum + (edge.rideSeconds ?? 0), 0) : undefined,
  };
}

/** Put an avoid label on mapped geometry, and never over a closure. */
export function avoidedTerrainLabels(edges: readonly GraphEdge[], keys: readonly string[], closed: ReadonlySet<string>) {
  const groups = new Map<string, GraphEdge[]>();
  const wanted = new Set(keys);
  for (const edge of edges) {
    if (!inspectable(edge)) continue;
    for (const key of edgeClosureKeys(edge)) {
      if (!wanted.has(key)) continue;
      const group = groups.get(key);
      if (group) group.push(edge);
      else groups.set(key, [edge]);
    }
  }
  return [...groups.values()].flatMap(group => {
    if (group.some(edge => closed.has(edge.id))) return [];
    const longest = group.reduce((a, b) => a.lengthM >= b.lengthM ? a : b);
    const points = terrainChain(group)?.flatMap(edge => edge.geometry) ?? longest.geometry;
    const legs = points.slice(1).map((point, index) => haversineM(points[index], point));
    let left = legs.reduce((sum, distance) => sum + distance, 0) / 2;
    for (let index = 0; index < legs.length; index++) {
      const distance = legs[index];
      if (distance && left <= distance) {
        const a = points[index], b = points[index + 1], f = left / distance;
        return [{ kind: longest.kind, point: [a.lon + (b.lon - a.lon) * f, a.lat + (b.lat - a.lat) * f] as [number, number] }];
      }
      left -= distance;
    }
    return [];
  });
}
