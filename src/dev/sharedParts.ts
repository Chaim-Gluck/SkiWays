import type { GraphEdge, ResortGraph } from '../types/domain.ts';

export interface SharedPartItem {
  sourceId: string;
  kind: 'lift' | 'piste';
  edgeIds: readonly string[];
  /** Reported open, with nothing qualifying it. */
  open: boolean;
  /** Reported shut without saying which part. A note naming a closed section, or grooming, is not blanket. */
  blanket: boolean;
}

/** A closure that leaves less than this shut contradicts itself, so the report stands as it is. */
const MIN_CLOSED_M = 50;

interface Ways { out: Map<string, GraphEdge[]>; in: Map<string, GraphEdge[]>; byId: Map<string, GraphEdge> }
const waysByGraph = new WeakMap<ResortGraph, Ways>();
const lastByGraph = new WeakMap<ResortGraph, { signature: string; parts: Map<string, string[]> }>();

function waysOf(graph: ResortGraph): Ways {
  const known = waysByGraph.get(graph);
  if (known) return known;
  const ways: Ways = { out: new Map(), in: new Map(), byId: new Map() };
  const add = (index: Map<string, GraphEdge[]>, node: string, edge: GraphEdge) => {
    const list = index.get(node);
    if (list) list.push(edge); else index.set(node, [edge]);
  };
  for (const edge of graph.edges) {
    ways.byId.set(edge.id, edge);
    if (edge.offPiste || edge.custom) continue;
    add(ways.out, edge.from, edge);
    add(ways.in, edge.to, edge);
  }
  waysByGraph.set(graph, ways);
  return ways;
}

const isMapped = (edge: GraphEdge) => !edge.synthetic && !edge.custom && !edge.offPiste && !edge.area
  && !edge.skeletonArm && !edge.spineDuplicate;

/** Junction clusters can offer many ways round. Past this, there is no single answer worth inferring. */
const MAX_STEPS = 600;

/**
 * Parts of a closed piste that must be open, because a piste reported open needs them to be reached or
 * left. Operators close a piste by name, and pistes that merge share one name below.
 *
 * Every closed way in (or out) is followed until it meets terrain that isn't closed. A way that would
 * reopen a whole closed piste contradicts the report and is dropped. What all remaining ways have in
 * common must be open. Returns the edges to leave open, by source.
 */
export function sharedOpenParts(
  graph: ResortGraph, items: readonly SharedPartItem[], closed: ReadonlySet<string>,
): Map<string, string[]> {
  // The report is reassessed every few seconds and rarely changes.
  const signature = `${items.map(item => `${item.sourceId}${item.open ? '+' : item.blanket ? '-' : '?'}`).join()}|${[...closed].sort().join()}`;
  const known = lastByGraph.get(graph);
  if (known?.signature === signature) return known.parts;
  const parts = findSharedParts(graph, items, closed);
  lastByGraph.set(graph, { signature, parts });
  return parts;
}

function findSharedParts(
  graph: ResortGraph, items: readonly SharedPartItem[], closed: ReadonlySet<string>,
): Map<string, string[]> {
  const ways = waysOf(graph);
  const owners = new Map<string, SharedPartItem[]>();
  for (const item of items) for (const id of item.edgeIds) owners.set(id, [...owners.get(id) ?? [], item]);
  const demands = items.flatMap(item => !item.open || item.kind !== 'piste' ? [] : item.edgeIds.flatMap(id => {
    const edge = ways.byId.get(id);
    return edge?.kind === 'piste' && isMapped(edge) && !closed.has(id) ? [edge] : [];
  }));
  const pisteLength = (ids: Iterable<string>) => [...ids].reduce((sum, id) => {
    const edge = ways.byId.get(id);
    return sum + (edge?.kind === 'piste' ? edge.lengthM : 0);
  }, 0);
  const refused = new Set<string>();
  for (;;) {
    const needed = new Set<string>();
    const mayOpen = (edge: GraphEdge) => {
      const list = owners.get(edge.id);
      return edge.kind !== 'lift' && isMapped(edge) && !!list?.length
        && list.every(item => item.kind === 'piste' && item.blanket && !refused.has(item.sourceId));
    };
    const staysClosed = (item: SharedPartItem, open: ReadonlySet<string>) =>
      pisteLength(item.edgeIds.filter(id => closed.has(id) && !needed.has(id) && !open.has(id))) >= MIN_CLOSED_M;
    // An app-made link is only a way through, never proof that somewhere is open.
    const isLink = (edge: GraphEdge) => edge.kind === 'connector' && !owners.has(edge.id) && !edge.pisteName && !edge.pisteRef;

    /** Closed edges on each way from here to terrain that isn't closed. Null when there are too many. */
    const search = (start: GraphEdge, side: 'out' | 'in'): string[][] | null => {
      let steps = 0;
      const visited = new Set<string>();
      const from = (node: string, previous: string): string[][] | null => {
        if (++steps > MAX_STEPS) return null;
        if (visited.has(node)) return [];
        // Turning straight back along the same ground is no way on, but a lift between the same places is.
        const next = (ways[side].get(node) ?? []).filter(way => way.kind === 'lift' || (side === 'out' ? way.to : way.from) !== previous);
        if (next.some(way => (!closed.has(way.id) || needed.has(way.id)) && !isLink(way))) return [[]];
        // A piste may simply end, at a village for instance. It can't begin where nothing arrives.
        if (!next.length) return side === 'out' ? [[]] : [];
        visited.add(node);
        const found: string[][] = [];
        for (const way of next) {
          const shut = closed.has(way.id);
          if (shut && !mayOpen(way)) continue;
          const rest = from(side === 'out' ? way.to : way.from, node);
          if (!rest) return null;
          for (const chain of rest) found.push(shut ? [way.id, ...chain] : chain);
          if (found.length > MAX_STEPS) return null;
        }
        visited.delete(node);
        return found;
      };
      return side === 'out' ? from(start.to, start.from) : from(start.from, start.to);
    };

    for (let grew = true; grew;) {
      grew = false;
      for (const edge of demands) for (const side of ['in', 'out'] as const) {
        const chains = search(edge, side)?.filter(chain => {
          const open = new Set(chain);
          return items.every(item => !item.edgeIds.some(id => open.has(id)) || staysClosed(item, open));
        });
        if (!chains?.length || chains.some(chain => !chain.length)) continue;
        for (const id of chains[0]) if (chains.every(chain => chain.includes(id)) && !needed.has(id)) { needed.add(id); grew = true; }
      }
    }
    const parts = new Map<string, string[]>();
    let contradiction = false;
    for (const item of items) {
      const open = item.edgeIds.filter(id => needed.has(id));
      if (!open.length) continue;
      if (!staysClosed(item, needed)) { refused.add(item.sourceId); contradiction = true; }
      parts.set(item.sourceId, open.sort());
    }
    if (!contradiction) return parts;
  }
}
