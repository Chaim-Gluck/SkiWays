import { RESORTS } from '../config/resorts';
import type { GeoPoint } from '../types/domain';
import { readSaved, SAVED_KEYS, writeSaved } from './savedStorage';

export interface SavedPlace {
  id: string;
  name: string;
  resortId: string;
  point: Pick<GeoPoint, 'lon' | 'lat'>;
  nodeId?: string;
  edgeId?: string;
}

export type SavedPlaceAnchor = Pick<SavedPlace, 'point' | 'nodeId' | 'edgeId'>;
export interface PlaceToSave {
  name: string;
  anchor: SavedPlaceAnchor;
}
export const MAX_SAVED_PLACES = 250;
export const MAX_PLACE_NAME = 80;

const resorts = new Set(RESORTS.map(resort => resort.id));
const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const reference = (value: unknown): value is string =>
  typeof value === 'string' && /^[\w.:-]{1,160}$/.test(value);

export function validateSavedPlaces(value: unknown): SavedPlace[] {
  if (!Array.isArray(value) || value.length > MAX_SAVED_PLACES) throw new Error('Invalid saved places');
  const ids = new Set<string>();
  return value.map(place => {
    if (!isRecord(place) || !reference(place.id) || ids.has(place.id)
      || typeof place.resortId !== 'string' || !resorts.has(place.resortId)
      || typeof place.name !== 'string' || !place.name.trim() || place.name.length > MAX_PLACE_NAME
      || !isRecord(place.point)
      || typeof place.point.lon !== 'number' || !Number.isFinite(place.point.lon) || Math.abs(place.point.lon) > 180
      || typeof place.point.lat !== 'number' || !Number.isFinite(place.point.lat) || Math.abs(place.point.lat) > 90
      || (place.nodeId !== undefined && !reference(place.nodeId))
      || (place.edgeId !== undefined && !reference(place.edgeId))
      || (place.nodeId !== undefined && place.edgeId !== undefined)) throw new Error('Invalid saved place');
    ids.add(place.id);
    return {
      id: place.id, name: place.name.trim(), resortId: place.resortId,
      point: { lon: place.point.lon, lat: place.point.lat }, nodeId: place.nodeId, edgeId: place.edgeId,
    };
  });
}

export function loadSavedPlaces(): SavedPlace[] {
  const raw = readSaved(SAVED_KEYS.places);
  return raw ? validateSavedPlaces(JSON.parse(raw)) : [];
}

export function savePlaces(places: SavedPlace[]) {
  return writeSaved(SAVED_KEYS.places, JSON.stringify(validateSavedPlaces(places)));
}
