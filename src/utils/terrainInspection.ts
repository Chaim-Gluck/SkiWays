import type { GraphEdge, GeoPoint } from '../types/domain';
import { DEFAULT_PREFERENCES } from '../config/defaults';
import { liftRide } from '../routing/cost';
import { edgeClosureKeys, liftClosureKey, pisteClosureKey } from '../routing/closures';
import { haversineM } from './geo';

export interface TerrainHit {
  kind: 'piste' | 'lift';
  name?: string;
  ref?: string;
}

export interface TerrainSelection {
  key: string;
  /** The piece that was tapped. */
  edge: GraphEdge;
  /** Every mapped piece with this name. */
  edges: GraphEdge[];
  /** One way from top to bottom through the tapped piece. The card measures exactly this. */
  line: GraphEdge[];
}

export interface TerrainTap {
  hits: TerrainHit[];
  point: Pick<GeoPoint, 'lon' | 'lat'>;
  pixel: { x: number; y: number };
  project: (point: Pick<GeoPoint, 'lon' | 'lat'>) => { x: number; y: number };
}

export const TERRAIN_MIN_ZOOM = 11.5;
export const TERRAIN_TAP_RADIUS = 13;
/** Where a tap from too far out lands: names and direction arrows start at 12. */
export const TERRAIN_TAP_ZOOM = 13;

/** The mapped pistes and lifts among drawn features. App-made and custom lines can't be opened. */
export function terrainHits(features: readonly { properties: Record<string, unknown> | null }[]): TerrainHit[] {
  return features.flatMap(({ properties }) => {
    const { kind, name, ref, synthetic, custom } = properties ?? {};
    return !synthetic && !custom && (kind === 'piste' || kind === 'lift')
      ? [{ kind, name: typeof name === 'string' && name ? name : undefined, ref: typeof ref === 'string' && ref ? ref : undefined }]
      : [];
  });
}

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

/** Crossings this short join two pieces of one piste; anything longer is a separate place. */
const CROSSING_M = 60;
/** Same-name terrain this short is a stub at a junction, not a branch worth mentioning. */
const BRANCH_M = 50;

/**
 * Many pistes split and rejoin under one name. Follow one of them: up from the tapped piece and down
 * from it, staying on the tapped colour where the piste splits, then taking the longest way.
 */
function lineThrough(tapped: GraphEdge, group: readonly GraphEdge[], all: readonly GraphEdge[]): GraphEdge[] {
  if (group.length === 1) return [tapped];
  const stations = new Set(group.flatMap(edge => [edge.from, edge.to]));
  const key = terrainKey(tapped);
  const flat = tapped.kind === 'lift' ? [] : all.filter(edge => edge.kind === 'connector' && !edge.custom
    && stations.has(edge.from) && stations.has(edge.to)
    && (edge.lengthM <= CROSSING_M || (edge.srcWayId != null && pisteClosureKey(edge) === key)));
  const usable = [...group, ...flat];
  const mapped = new Set(group);
  type Way = { same: number; total: number; edges: GraphEdge[] };
  const follow = (start: string, near: 'from' | 'to', far: 'from' | 'to', taken: ReadonlySet<string>): GraphEdge[] => {
    const next = new Map<string, GraphEdge[]>();
    for (const edge of usable) next.set(edge[near], [...next.get(edge[near]) ?? [], edge]);
    const known = new Map<string, Way>();
    const visiting = new Set<string>();
    const from = (node: string): Way => {
      const cached = known.get(node);
      if (cached) return cached;
      visiting.add(node);
      let best: Way = { same: 0, total: 0, edges: [] };
      for (const edge of next.get(node) ?? []) {
        if (visiting.has(edge[far]) || taken.has(edge[far])) continue;
        const rest = from(edge[far]);
        const length = mapped.has(edge) ? edge.lengthM : 0;
        // A crossing only counts when it leads to more of the piste.
        if (!length && !rest.total) continue;
        const way = { same: rest.same + (edge.color === tapped.color ? length : 0), total: rest.total + length, edges: [edge, ...rest.edges] };
        if (way.same > best.same || (way.same === best.same && way.total > best.total)) best = way;
      }
      visiting.delete(node);
      known.set(node, best);
      return best;
    };
    return from(start).edges;
  };
  const above = follow(tapped.from, 'to', 'from', new Set([tapped.to])).reverse();
  const below = follow(tapped.to, 'from', 'to', new Set([tapped.from, ...above.flatMap(edge => [edge.from, edge.to])]));
  return [...above, tapped, ...below];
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
    .map(([key, { edge }]) => {
      const group = edges.filter(item => inspectable(item) && terrainKey(item) === key);
      return { key, edge, edges: group, line: lineThrough(edge, group, edges) };
    });
}

/**
 * The stretch around the tapped piece, up to where another piste, a lift or a fork of this one meets it.
 * Undefined when that is the whole piste, so there is nothing to choose.
 */
export function terrainPart(edges: readonly GraphEdge[], selection: TerrainSelection): { ids: string[]; lengthM: number } | undefined {
  const { edge: tapped, edges: group, key } = selection;
  if (tapped.kind !== 'piste' || group.length < 2) return undefined;
  const meets = new Set(edges.flatMap(edge => (edge.kind === 'lift' ? !edge.synthetic && !edge.custom
    : inspectable(edge) && terrainKey(edge) !== key) ? [edge.from, edge.to] : []));
  const part = [tapped];
  for (const [near, far] of [['from', 'to'], ['to', 'from']] as const) {
    let node = tapped[near];
    while (!meets.has(node)) {
      const next = group.filter(edge => edge[far] === node && !part.includes(edge));
      const forks = group.filter(edge => edge[near] === node);
      if (next.length !== 1 || forks.length > 1) break;
      part.push(next[0]);
      node = next[0][near];
    }
  }
  if (part.length === group.length) return undefined;
  // A flat piece can be skied both ways, as a second edge over the same ground.
  const twins = edges.filter(edge => edge.kind === 'connector' && edge.srcWayId != null && pisteClosureKey(edge) === key
    && part.some(piece => piece.from === edge.to && piece.to === edge.from));
  return { ids: [...part, ...twins].map(edge => edge.id), lengthM: part.reduce((sum, edge) => sum + edge.lengthM, 0) };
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
  const edges = selection.line;
  const covered = new Set(edges);
  const colors: NonNullable<GraphEdge['color']>[] = [];
  for (const { color, kind, lengthM } of edges) {
    if (kind === 'piste' && color && color !== 'unknown' && color !== colors.at(-1) && lengthM >= CROSSING_M / 2) colors.push(color);
  }
  const rides = selection.edge.kind === 'lift' ? edges.map(edge => liftRide(edge, DEFAULT_PREFERENCES.speeds)) : undefined;
  return {
    colors: colors.length || !selection.edge.color ? colors : [selection.edge.color],
    branches: selection.edges.filter(edge => !covered.has(edge)).reduce((sum, edge) => sum + edge.lengthM, 0) >= BRANCH_M,
    lengthM: edges.reduce((sum, edge) => sum + edge.lengthM, 0),
    start: edges[0].geometry[0]?.ele,
    finish: edges.at(-1)?.geometry.at(-1)?.ele,
    ride: rides && { seconds: rides.reduce((sum, ride) => sum + ride.seconds, 0), estimated: rides.some(ride => ride.estimated) },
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
