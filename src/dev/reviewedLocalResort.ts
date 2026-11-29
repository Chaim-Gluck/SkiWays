import type { GeoFeatureCollection } from '../data/resortData';
import type { ResortGraph } from '../types/domain';
import { MADONNA_PISTE_REVIEW } from './madonnaPisteReview';
import { applyReviewedPisteGrades } from './reviewedPisteGrades';
import { applyReviewedSharedPisteLabels } from './reviewedSharedPistes';

export function reviewedLocalResort(
  graph: ResortGraph, geo: GeoFeatureCollection, applyGradeFloors = true,
): [ResortGraph, GeoFeatureCollection] {
  if (graph.resortId !== 'madonna-di-campiglio') return [graph, geo];
  const floors = MADONNA_PISTE_REVIEW.flatMap(({ feature, minimumGrade }) =>
    feature.kind === 'piste' && minimumGrade ? [{ feature, minimumGrade }] : []);
  const [gradedGraph, gradedGeo] = applyGradeFloors ? applyReviewedPisteGrades(graph, geo, floors) : [graph, geo];
  return applyReviewedSharedPisteLabels(gradedGraph, gradedGeo,
    MADONNA_PISTE_REVIEW.flatMap(({ sharedPiste }) => sharedPiste ? [sharedPiste] : []));
}
