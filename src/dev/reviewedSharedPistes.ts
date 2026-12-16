import type { GeoFeatureCollection } from '../data/resortData';
import type { GraphEdge, GraphNode, ResortGraph } from '../types/domain';
import { haversineM } from '../utils/geo';
import { isMappedSkiOutEdge, traceSkiOutPrefix } from '../routing/skiOutPrefix';
import { resolveReviewedFeature, REVIEWED_GEOMETRY_TOLERANCE_M, type ReviewedFeature } from './reviewedFeatures';

type Piste = Extract<ReviewedFeature, { kind: 'piste' }>;

/** A downstream section of one mapped piste also serves as the start of another. */
export interface ReviewedSharedPiste {
  peerSourceId: string;
  section: Piste;
  continuation: Piste;
}

export interface ReviewedSkiOut {
  ownerSourceId: string;
  liftSourceId: string;
  branchAt: readonly [lon: number, lat: number];
  ownerPartialNote?: string;
}

export interface ReviewedPartialAccess {
  note: string;
  onwardSourceId: string;
  from: readonly [lon: number, lat: number];
  junction: readonly [lon: number, lat: number];
}

export function resolveReviewedPartialAccess(
  rule: ReviewedPartialAccess, nodes: ReadonlyMap<string, GraphNode>,
  owner: readonly GraphEdge[], onward: readonly GraphEdge[],
): GraphEdge[] {
  const near = (id: string, [lon, lat]: ReviewedPartialAccess['from']) => {
    const node = nodes.get(id);
    return !!node && haversineM(node.point, { lon, lat, ele: null }) <= REVIEWED_GEOMETRY_TOLERANCE_M;
  };
  const incoming = new Set(onward.map(edge => edge.to));
  const starts = new Set(owner.filter(edge => near(edge.from, rule.from)).map(edge => edge.from));
  const branches = new Set(onward.filter(edge => isMappedSkiOutEdge(edge) && !incoming.has(edge.from)
    && near(edge.from, rule.junction) && owner.some(part => part.from === edge.from && isMappedSkiOutEdge(part)))
    .map(edge => edge.from));
  if (starts.size !== 1 || branches.size !== 1) return [];
  const [start] = starts;
  const [junction] = branches;
  const prefix = traceSkiOutPrefix(id => owner.filter(edge => edge.from === id), start, edge => edge.from !== junction);
  return prefix?.end === junction ? prefix.edges : [];
}

/** Match only the sole directed prefix from the reviewed lift to the reviewed piste. */
export function resolveReviewedSkiOut(
  graph: ResortGraph, nodes: ReadonlyMap<string, GraphNode>, branchAt: ReviewedSkiOut['branchAt'],
  lift: readonly GraphEdge[], owner: readonly GraphEdge[], continuation: readonly GraphEdge[],
): GraphEdge[] {
  const starts = new Set(lift.map(edge => edge.from));
  const terminals = lift.filter(edge => !edge.isDownload && edge.dropM > 0 && !starts.has(edge.to)
    && nodes.get(edge.to)?.kind === 'lift_station');
  if (terminals.length !== 1) return [];
  const [lon, lat] = branchAt;
  const branches = continuation.filter(edge => {
    const node = nodes.get(edge.from);
    return node && edge.kind === 'piste' && !continuation.some(other => other.to === edge.from)
      && haversineM(node.point, { lon, lat, ele: null }) <= REVIEWED_GEOMETRY_TOLERANCE_M;
  });
  if (branches.length !== 1) return [];
  const branch = branches[0].from;
  const owned = new Set(owner.map(edge => edge.id));
  const prefix = traceSkiOutPrefix(
    id => graph.edges.filter(edge => edge.from === id && !edge.routeStartParentId),
    terminals[0].to,
    edge => edge.from !== branch && owned.has(edge.id),
  );
  return prefix?.end === branch ? prefix.edges : [];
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
