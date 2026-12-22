import type { GeoPoint, ResortGraph } from '../types/domain';
import type { EdgeStart } from '../routing/routeStart';
import { haversineM, projectOnPolyline } from '../utils/geo';

const KEY = 'skiwaze:active-navigation.v1';
export const MAX_NAVIGATION_AGE_MS = 12 * 60 * 60 * 1000;

export interface SavedNavigationPoint {
  nodeId: string;
  label?: string;
  lon: number;
  lat: number;
  edge?: { id: string; from: string; to: string };
}

export interface SavedNavigation {
  resortId: string;
  savedAt: number;
  from: SavedNavigationPoint;
  to: SavedNavigationPoint;
  stops: SavedNavigationPoint[];
  passed: number;
  requiresLiveReport: boolean;
  fixedDescent?: { graphVersion: string; edgeIds: string[] };
}

export function isNavigationRecent(trip: SavedNavigation, now: number): boolean {
  return Number.isFinite(trip.savedAt) && trip.savedAt <= now && now - trip.savedAt < MAX_NAVIGATION_AGE_MS;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isSavedPoint(value: unknown): value is SavedNavigationPoint {
  if (!isRecord(value) || typeof value.nodeId !== 'string' || !value.nodeId
    || (value.label !== undefined && typeof value.label !== 'string')
    || typeof value.lon !== 'number' || typeof value.lat !== 'number'
    || !(Math.abs(value.lon) <= 180 && Math.abs(value.lat) <= 90)) return false;
  const { edge } = value;
  return edge === undefined || (isRecord(edge)
    && typeof edge.id === 'string' && typeof edge.from === 'string' && typeof edge.to === 'string');
}

function isSavedTrip(value: unknown): value is SavedNavigation {
  return isRecord(value) && typeof value.resortId === 'string' && !!value.resortId
    && typeof value.savedAt === 'number' && isSavedPoint(value.from) && isSavedPoint(value.to)
    && Array.isArray(value.stops) && value.stops.every(isSavedPoint)
    && typeof value.passed === 'number' && Number.isInteger(value.passed)
    && value.passed >= 0 && value.passed <= value.stops.length && typeof value.requiresLiveReport === 'boolean'
    && (value.fixedDescent === undefined || (isRecord(value.fixedDescent)
      && typeof value.fixedDescent.graphVersion === 'string'
      && Array.isArray(value.fixedDescent.edgeIds) && value.fixedDescent.edgeIds.length > 0
      && value.fixedDescent.edgeIds.every(id => typeof id === 'string' && id.length > 0)));
}

export function loadSavedNavigation(storage?: Storage, now = Date.now()): SavedNavigation | null {
  try {
    const store = storage ?? window.sessionStorage;
    const text = store.getItem(KEY);
    if (!text) return null;
    const value: unknown = JSON.parse(text);
    if (isSavedTrip(value) && isNavigationRecent(value, now)) return value;
    store.removeItem(KEY);
  } catch (error) {
    console.warn('Could not read the interrupted navigation session', error);
    clearSavedNavigation(storage);
  }
  return null;
}

export function saveNavigation(trip: SavedNavigation, storage?: Storage): boolean {
  try {
    (storage ?? window.sessionStorage).setItem(KEY, JSON.stringify(trip));
    return true;
  } catch (error) {
    console.warn('Could not save the active navigation session', error);
    return false;
  }
}

export function clearSavedNavigation(storage?: Storage): void {
  try {
    (storage ?? window.sessionStorage).removeItem(KEY);
  } catch (error) {
    console.warn('Could not clear the active navigation session', error);
  }
}

export function saveNavigationPoint(
  nodeId: string, point: GeoPoint, label?: string, anchor?: EdgeStart,
): SavedNavigationPoint {
  const edge = anchor?.candidate.edge;
  return {
    nodeId, lon: point.lon, lat: point.lat,
    ...(label !== undefined ? { label } : {}),
    ...(edge ? { edge: { id: edge.id, from: edge.from, to: edge.to } } : {}),
  };
}

export function resolveNavigationPoint(graph: ResortGraph, saved: SavedNavigationPoint, pinId: string) {
  const point: GeoPoint = { lon: saved.lon, lat: saved.lat, ele: null };
  if (!saved.edge) {
    const node = graph.nodes.find(candidate => candidate.id === saved.nodeId);
    return node && haversineM(point, node.point) <= 15 ? { nodeId: node.id, label: saved.label, anchor: undefined } : null;
  }
  const { id, from, to } = saved.edge;
  const edge = graph.edges.find(candidate => candidate.id === id && candidate.from === from && candidate.to === to);
  if (!edge || edge.kind !== 'piste' || edge.geometry.length < 2 || projectOnPolyline(point, edge.geometry).dist > 1) return null;
  const anchor: EdgeStart = { nodeId: pinId, candidate: { edge, point } };
  return { nodeId: pinId, label: saved.label, anchor };
}
