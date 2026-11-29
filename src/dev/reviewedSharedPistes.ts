import type { GeoFeatureCollection } from '../data/resortData';
import type { GraphEdge, GraphNode, ResortGraph } from '../types/domain';
import { resolveReviewedFeature, type ReviewedFeature } from './reviewedFeatures';

type Piste = Extract<ReviewedFeature, { kind: 'piste' }>;

/** A downstream section of one mapped piste also serves as the start of another. */
export interface ReviewedSharedPiste {
  peerSourceId: string;
  section: Piste;
  continuation: Piste;
}

export function resolveSharedPiste(
  rule: ReviewedSharedPiste, graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>,
): GraphEdge[] | null {
  const continuation = resolveReviewedFeature(rule.continuation, graph, nodes);
  if (!continuation?.length) return null;
  const section = resolveReviewedFeature(rule.section, graph, nodes);
  if (!section?.length || section.some(edge => edge.kind !== 'piste')) return null;
  const outgoing = new Map(section.map(edge => [edge.from, edge]));
  const arrivals = new Set(section.map(edge => edge.to));
  const entrances = section.filter(edge => !arrivals.has(edge.from));
  if (outgoing.size !== section.length || arrivals.size !== section.length || entrances.length !== 1) return null;
  // Follow the one directed chain into the start of the already reviewed continuation.
  let end = entrances[0].from;
  for (let i = 0; i < section.length; i++) {
    const edge = outgoing.get(end);
    if (!edge) return null;
    end = edge.to;
  }
  if (outgoing.has(end) || !continuation.some(edge => edge.kind === 'piste' && edge.from === end)
      || continuation.some(edge => edge.to === end)) return null;
  return section;
}

export function applyReviewedSharedPisteLabels(
  graph: ResortGraph, geo: GeoFeatureCollection, rules: readonly ReviewedSharedPiste[],
): [ResortGraph, GeoFeatureCollection] {
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  if (nodes.size !== graph.nodes.length || new Set(graph.edges.map(edge => edge.id)).size !== graph.edges.length) {
    return [graph, geo];
  }
  type Label = NonNullable<GraphEdge['sourcePisteLabel']>;
  const graphLabels = new Map<string, Label>();
  const mapLabels = new Map<number, Label>();
  for (const rule of rules) {
    const edges = resolveSharedPiste(rule, graph, nodes);
    if (!edges || edges.some(edge => !edge.pisteRef || !edge.pisteName)) continue;
    const matches = edges.map(edge => geo.features.flatMap(({ geometry, properties }, index) =>
      geometry.type === 'LineString' && properties.kind === 'piste' && !properties.synthetic && !properties.custom
        && properties.ref === edge.pisteRef && properties.name === edge.pisteName
        && geometry.coordinates.length === edge.geometry.length
        && geometry.coordinates.every(([x, y], i) => x === edge.geometry[i].lon && y === edge.geometry[i].lat)
        ? [index] : []));
    if (matches.some(indices => indices.length !== 1 || mapLabels.has(indices[0]))
        || edges.some(edge => graphLabels.has(edge.id))) continue;
    const label = { pisteRef: rule.continuation.pisteRef, pisteName: rule.continuation.pisteName };
    for (const [i, edge] of edges.entries()) {
      graphLabels.set(edge.id, label);
      mapLabels.set(matches[i][0], label);
    }
  }
  if (!graphLabels.size) return [graph, geo];
  return [
    { ...graph, edges: graph.edges.map(edge => {
      const label = graphLabels.get(edge.id);
      return label ? { ...edge, ...label, sourcePisteLabel: { pisteRef: edge.pisteRef!, pisteName: edge.pisteName! } } : edge;
    }) },
    { ...geo, features: geo.features.map((feature, i) => {
      const label = mapLabels.get(i);
      return label ? { ...feature, properties: { ...feature.properties, ref: label.pisteRef, name: label.pisteName } } : feature;
    }) },
  ];
}
