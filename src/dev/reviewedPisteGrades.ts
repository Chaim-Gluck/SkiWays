import type { GeoFeatureCollection } from '../data/resortData';
import { PISTE_COLOR_ORDER, type PisteColor, type ResortGraph } from '../types/domain';
import { resolveReviewedFeature, type ReviewedFeature } from './reviewedFeatures';

type RatedColor = Exclude<PisteColor, 'unknown'>;

export interface ReviewedGradeFloor {
  feature: Extract<ReviewedFeature, { kind: 'piste' }>;
  minimumGrade: RatedColor;
}

export function meetsReviewedGrade(color: PisteColor | undefined, floor: RatedColor): boolean {
  // Unknown is already more restrictive than any rated piste in the planner.
  return color === 'unknown' || color === undefined || PISTE_COLOR_ORDER.indexOf(color) >= PISTE_COLOR_ORDER.indexOf(floor);
}

export function applyReviewedPisteGrades(
  graph: ResortGraph, geo: GeoFeatureCollection, floors: readonly ReviewedGradeFloor[],
): [ResortGraph, GeoFeatureCollection] {
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  if (nodes.size !== graph.nodes.length || new Set(graph.edges.map(edge => edge.id)).size !== graph.edges.length) {
    return [graph, geo];
  }
  const key = (kind: string, ref: string | null | undefined, name: string | null | undefined, line: [number, number][]) =>
    JSON.stringify([kind, ref ?? null, name ?? null, line]);
  const mapIndices = new Map<string, number>();
  const ambiguous = new Set<string>();
  for (const [index, feature] of geo.features.entries()) {
    if (feature.geometry.type !== 'LineString' || feature.properties.synthetic || feature.properties.custom) continue;
    const { kind, ref, name } = feature.properties;
    const id = key(kind, ref, name, feature.geometry.coordinates);
    if (mapIndices.has(id)) ambiguous.add(id);
    else mapIndices.set(id, index);
  }

  const grades = new Map<string, RatedColor>();
  const mapGrades = new Map<number, RatedColor>();
  for (const { feature, minimumGrade } of floors) {
    const reviewed = resolveReviewedFeature(feature, graph, nodes);
    if (!reviewed) continue;
    const undergraded = reviewed.filter(edge => !meetsReviewedGrade(edge.color, minimumGrade));
    const renderIndices = undergraded.map(edge => {
      const line = edge.geometry.map(({ lon, lat }): [number, number] => [lon, lat]);
      const id = key(edge.kind, edge.pisteRef, edge.pisteName, line);
      return ambiguous.has(id) ? undefined : mapIndices.get(id);
    });
    // Do not recolor a different feature or display a softer grade than we route.
    if (renderIndices.some((index, i) => index === undefined || geo.features[index].properties.color !== undergraded[i].color)) continue;
    for (const [i, edge] of undergraded.entries()) {
      const index = renderIndices[i];
      if (index === undefined) continue;
      const old = grades.get(edge.id);
      if (old && meetsReviewedGrade(old, minimumGrade)) continue;
      grades.set(edge.id, minimumGrade);
      mapGrades.set(index, minimumGrade);
    }
  }
  if (!grades.size) return [graph, geo];
  return [
    { ...graph, edges: graph.edges.map(edge => grades.has(edge.id) ? { ...edge, color: grades.get(edge.id) } : edge) },
    { ...geo, features: geo.features.map((feature, i) => mapGrades.has(i)
      ? { ...feature, properties: { ...feature.properties, color: mapGrades.get(i) ?? feature.properties.color } }
      : feature) },
  ];
}
