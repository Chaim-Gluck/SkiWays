import type { GraphEdge, Preferences, RouteObjective } from '../types/domain';
import type { GraphIndex } from './graphIndex';
import { edgeCost, staysAboard } from './cost';

/** Binary min-heap keyed by number priority. */
class MinHeap<T> {
  private items: { key: number; val: T }[] = [];
  get size(): number {
    return this.items.length;
  }
  push(key: number, val: T): void {
    const a = this.items;
    a.push({ key, val });
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].key <= a[i].key) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop(): T | undefined {
    const a = this.items;
    if (a.length === 0) return undefined;
    const top = a[0];
    const last = a.pop()!;
    if (a.length > 0) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = 2 * i + 2;
        let s = i;
        if (l < a.length && a[l].key < a[s].key) s = l;
        if (r < a.length && a[r].key < a[s].key) s = r;
        if (s === i) break;
        [a[s], a[i]] = [a[i], a[s]];
        i = s;
      }
    }
    return top.val;
  }
}

export interface PathResult {
  edges: GraphEdge[];
  totalSeconds: number;
}

/**
 * A place in the search: standing at a node, or still aboard the lift that arrived there. The second
 * kind exists only where the ride goes on, because only then does the next leg cost no new wait.
 */
interface Place { key: string; node: string; aboard?: GraphEdge }
interface Step { edge: GraphEdge; from: string }

const standing = (node: string): Place => ({ key: node, node });

function arrivals(index: GraphIndex, edge: GraphEdge, from: string, steps: ReadonlyMap<string, Step>): Place[] {
  let rideGoesOn = edge.kind === 'lift' && index.outEdges(edge.to).some(next => staysAboard(edge, next));
  // Never ride away and back just to be aboard: a route visits each place once.
  for (let step = steps.get(from); rideGoesOn && step; step = steps.get(step.from)) rideGoesOn = step.edge.from !== edge.to;
  return rideGoesOn ? [standing(edge.to), { key: `${edge.to}|${edge.id}`, node: edge.to, aboard: edge }] : [standing(edge.to)];
}

function departures(index: GraphIndex, place: Place): readonly GraphEdge[] {
  const edges = index.outEdges(place.node);
  return place.aboard ? edges.filter(edge => staysAboard(place.aboard, edge)) : edges;
}

function edgesTo(goal: string, start: string, steps: ReadonlyMap<string, Step>): GraphEdge[] | null {
  const edges: GraphEdge[] = [];
  const seen = new Set<string>();
  for (let key = goal; key !== start;) {
    const step = steps.get(key);
    if (!step || seen.has(key)) return null;
    seen.add(key);
    edges.push(step.edge);
    key = step.from;
  }
  return edges.reverse();
}

/** Reuse one search to consider join points in order of actual approach time. */
export function* fastestPathsTo(
  index: GraphIndex, start: string, destinations: ReadonlySet<string>, prefs: Preferences, at: Date,
  closed: ReadonlySet<string>,
): Generator<PathResult & { destination: string }> {
  const pending = new Set(destinations);
  const times = new Map([[start, 0]]);
  const steps = new Map<string, Step>();
  const heap = new MinHeap<{ place: Place; seconds: number }>();
  heap.push(0, { place: standing(start), seconds: 0 });
  while (heap.size > 0 && pending.size > 0) {
    const { place, seconds } = heap.pop()!;
    if (times.get(place.key) !== seconds) continue;
    if (pending.delete(place.key)) {
      yield { destination: place.node, edges: edgesTo(place.key, start, steps) ?? [], totalSeconds: seconds };
    }
    const arrival = new Date(at.getTime() + seconds * 1000);
    for (const edge of departures(index, place)) {
      if (closed.has(edge.id)) continue;
      const cost = edgeCost(edge, prefs, arrival, 'fastest', place.aboard);
      if (!cost.allowed || !Number.isFinite(cost.seconds) || cost.seconds < 0) continue;
      const next = seconds + cost.seconds;
      for (const to of arrivals(index, edge, place.key, steps)) {
        if (next >= (times.get(to.key) ?? Infinity)) continue;
        times.set(to.key, next);
        steps.set(to.key, { edge, from: place.key });
        heap.push(next, { place: to, seconds: next });
      }
    }
  }
}

/**
 * Time-dependent shortest path. Priority = accumulated weighted cost (with optional
 * per-edge penalties for alternative-route generation). Real elapsed seconds are tracked
 * separately so lift opening hours are evaluated at the actual arrival time.
 */
export function shortestPath(
  index: GraphIndex,
  startId: string,
  goalId: string,
  prefs: Preferences,
  startDate: Date,
  penalties?: Map<string, number>,
  closedEdgeIds?: ReadonlySet<string>,
  objective: RouteObjective = 'fastest',
): PathResult | null {
  const bestWeight = new Map<string, number>();
  const timeAt = new Map<string, number>();
  const steps = new Map<string, Step>();
  const heap = new MinHeap<Place>();

  bestWeight.set(startId, 0);
  timeAt.set(startId, 0);
  heap.push(0, standing(startId));

  while (heap.size > 0) {
    const cur = heap.pop()!;
    const curWeight = bestWeight.get(cur.key) ?? Infinity;
    if (cur.key === goalId) break;
    const elapsed = timeAt.get(cur.key) ?? 0;
    const arrival = new Date(startDate.getTime() + elapsed * 1000);

    for (const edge of departures(index, cur)) {
      if (closedEdgeIds?.has(edge.id)) continue; // manually/live closed
      const cost = edgeCost(edge, prefs, arrival, objective, cur.aboard);
      if (!cost.allowed || !Number.isFinite(cost.weight)) continue;
      const penalty = penalties?.get(edge.id) ?? 1;
      const newWeight = curWeight + cost.weight * penalty;
      for (const to of arrivals(index, edge, cur.key, steps)) {
        if (newWeight >= (bestWeight.get(to.key) ?? Infinity)) continue;
        bestWeight.set(to.key, newWeight);
        timeAt.set(to.key, elapsed + cost.seconds);
        steps.set(to.key, { edge, from: cur.key });
        heap.push(newWeight, to);
      }
    }
  }

  if (startId === goalId) return { edges: [], totalSeconds: 0 };
  const edges = edgesTo(goalId, startId, steps);
  return edges && { edges, totalSeconds: timeAt.get(goalId) ?? 0 };
}
