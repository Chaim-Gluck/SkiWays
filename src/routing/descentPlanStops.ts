import type { GraphEdge, ResortGraph, Route } from '../types/domain';

function isMappedPiste(edge: GraphEdge) {
  return edge.kind === 'piste' && !edge.synthetic && !edge.custom && !edge.skeletonArm && !edge.spineDuplicate;
}

/** Export skier-facing decisions to the editable plan, without replacing the exact route. */
export function descentPlanStops(graph: ResortGraph, route: Route): string[] {
  const first = route.fixedDescentStart;
  if (first === undefined || !route.legs.length) return [];
  const indexed = new Map(graph.edges.map(edge => [edge.id, edge]));
  const outgoing = new Map<string, Set<string>>();
  const ground = new Map<string, Set<string>>();
  for (const edge of graph.edges) {
    if (edge.kind === 'lift' || edge.offPiste) continue;
    const destinations = ground.get(edge.from) ?? new Set<string>();
    destinations.add(edge.to);
    ground.set(edge.from, destinations);
    if (isMappedPiste(edge)) {
      const pistes = outgoing.get(edge.from) ?? new Set<string>();
      pistes.add(edge.to);
      outgoing.set(edge.from, pistes);
    }
  }
  const nodes = [...route.legs.map(leg => leg.fromNodeId), route.legs.at(-1)!.toNodeId];
  const stops = new Set([first, route.legs.length]);
  let lastNamed: string | undefined;
  for (let i = first; i < route.legs.length; i++) {
    const leg = route.legs[i];
    const edge = indexed.get(leg.edgeId);
    if (!edge) continue;
    const mappedTerrain = isMappedPiste(edge) || (edge.kind === 'connector' && edge.srcWayId !== undefined
      && !edge.synthetic && !edge.custom && !edge.skeletonArm && !edge.spineDuplicate);
    const named = mappedTerrain && (edge.pisteRef || edge.pisteName)
      ? `${edge.pisteRef ?? ''}|${edge.pisteName ?? ''}` : undefined;
    if (named && lastNamed && named !== lastNamed) stops.add(i);
    if (named) lastNamed = named;
    const alternatives = outgoing.get(leg.fromNodeId);
    const back = route.legs[i - 1]?.fromNodeId;
    if (i > first && alternatives && [...alternatives].some(to => to !== leg.toNodeId && to !== back)) {
      stops.add(i);
    }
  }

  const onDescent = new Map(nodes.slice(first).map((id, i) => [id, first + i]));
  const boundaries = [...stops].sort((a, b) => a - b);
  for (let b = 1; b < boundaries.length; b++) {
    const end = boundaries[b];
    const spans: { leave: number; rejoin: number }[] = [];
    for (let leave = boundaries[b - 1]; leave + 1 < end; leave++) {
      const visited = new Set([nodes[leave], nodes[leave + 1]]);
      const pending = [...(ground.get(nodes[leave]) ?? [])];
      for (const node of pending) {
        if (visited.has(node)) continue;
        visited.add(node);
        const rejoin = onDescent.get(node);
        if (rejoin !== undefined) {
          if (rejoin > leave + 1 && rejoin <= end) spans.push({ leave, rejoin });
          continue;
        }
        for (const next of ground.get(node) ?? []) if (!visited.has(next)) pending.push(next);
      }
    }
    // A stop at either fork is shared with the bypass. Pin an actual node inside the chosen branch.
    for (const { leave, rejoin } of spans.sort((a, b) => a.rejoin - b.rejoin)) {
      if (![...stops].some(stop => stop > leave && stop < rejoin)) stops.add(rejoin - 1);
    }
  }
  const endpoints = new Set([nodes[0], nodes.at(-1)]);
  return [...new Set([...stops].sort((a, b) => a - b).map(i => nodes[i]).filter(id => !endpoints.has(id)))];
}

export function descentPlanSections(route: Route, stops: readonly string[]) {
  const sections = new Map<string, ReadonlySet<string>>();
  if (route.fixedDescentStart === undefined) return sections;
  const points = new Set(stops);
  let from = route.legs[route.fixedDescentStart]?.fromNodeId;
  let edges = new Set<string>();
  for (let i = route.fixedDescentStart; i < route.legs.length; i++) {
    const leg = route.legs[i];
    edges.add(leg.edgeId);
    if (from && (points.has(leg.toNodeId) || i === route.legs.length - 1)) {
      sections.set(JSON.stringify([from, leg.toNodeId]), edges);
      from = leg.toNodeId;
      edges = new Set();
    }
  }
  return sections;
}

export function unchangedDescentSections(sections: ReadonlyMap<string, ReadonlySet<string>>, points: readonly string[]) {
  const allowed = points.slice(1).map((to, i) => sections.get(JSON.stringify([points[i], to])) ?? null);
  return allowed.some(section => section !== null) ? allowed : undefined;
}
