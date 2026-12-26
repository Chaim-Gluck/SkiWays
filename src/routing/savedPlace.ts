import type { SavedPlace } from '../state/savedPlaces';
import type { GeoPoint, ResortGraph } from '../types/domain';
import { haversineM, projectOnPolyline } from '../utils/geo';
import { findRouteStart, type TapDistancePx } from './routeStart';

function pinMatch(graph: ResortGraph, point: GeoPoint, tapDistance?: TapDistancePx) {
  const { node, candidates } = findRouteStart(graph, point, 25, false, tapDistance);
  if (node) return { kind: 'node', node } as const;
  if (candidates.length === 1) return { kind: 'piste', candidate: candidates[0] } as const;
  return null;
}

export function matchSavedPlacePin(graph: ResortGraph, point: Pick<GeoPoint, 'lon' | 'lat'>, tapDistance?: TapDistancePx) {
  const match = pinMatch(graph, { ...point, ele: null }, tapDistance);
  if (match?.kind === 'node') return { point: match.node.point, nodeId: match.node.id };
  if (match?.kind === 'piste') return { point: match.candidate.point, edgeId: match.candidate.edge.id };
  return null;
}

export function resolveSavedPlace(graph: ResortGraph, place: SavedPlace) {
  if (graph.resortId !== place.resortId) return null;
  const point = { ...place.point, ele: null };
  const node = place.nodeId && graph.nodes.find(n => n.id === place.nodeId);
  if (node && haversineM(point, node.point) <= 12) return { kind: 'node', node } as const;
  const { candidates } = findRouteStart(graph, point, 25, false);
  const anchored = place.edgeId && candidates.find(candidate => candidate.edge.id === place.edgeId
    && projectOnPolyline(point, candidate.edge.geometry).dist <= 2);
  if (anchored) return { kind: 'piste', candidate: anchored } as const;
  return pinMatch(graph, point);
}
