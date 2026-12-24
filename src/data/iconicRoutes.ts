interface IconicWaypoint {
  name: string;
  nodeId: string;
  lon: number;
  lat: number;
}

export interface IconicRouteOverview {
  id: string;
  name?: string;
  direction: 'clockwise' | 'counterclockwise' | 'descent';
  loop: boolean;
  source: string;
  osmRelationId?: number;
  routing?: {
    pisteWays: number[];
    /** Negative way IDs specify a lift ridden in the download direction. */
    liftWays: number[];
    entryNodes: string[];
  };
  waypoints: IconicWaypoint[];
}

export interface IconicRoutesOverview {
  resortId: string;
  name: string;
  scope: 'overview';
  winterMap: string;
  routes: IconicRouteOverview[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isSource(value: unknown): value is string {
  if (!isText(value)) return false;
  try { return new URL(value).protocol === 'https:'; }
  catch { return false; }
}

function isWaypoint(value: unknown): value is IconicWaypoint {
  return isRecord(value) && isText(value.name) && isText(value.nodeId)
    && typeof value.lon === 'number' && Math.abs(value.lon) <= 180
    && typeof value.lat === 'number' && Math.abs(value.lat) <= 90;
}

function isRoute(value: unknown): value is IconicRouteOverview {
  return isRecord(value) && isText(value.id)
    && (value.name === undefined || isText(value.name))
    && (value.loop ? value.direction === 'clockwise' || value.direction === 'counterclockwise' : value.direction === 'descent')
    && typeof value.loop === 'boolean' && isSource(value.source)
    && (value.osmRelationId === undefined || (typeof value.osmRelationId === 'number'
      && Number.isSafeInteger(value.osmRelationId) && value.osmRelationId > 0))
    && Array.isArray(value.waypoints) && value.waypoints.length >= 2 && value.waypoints.every(isWaypoint)
    && isPresetRouting(value.routing, value.waypoints, value.loop);
}

function isPresetRouting(value: unknown, points: IconicWaypoint[], loop: boolean): boolean {
  if (value === undefined) return true;
  const ids = (v: unknown, allowNegative: boolean) => Array.isArray(v)
    && v.every(n => typeof n === 'number' && Number.isSafeInteger(n) && (allowNegative ? n !== 0 : n > 0));
  return isRecord(value) && Array.isArray(value.pisteWays) && value.pisteWays.length > 0
    && ids(value.pisteWays, false) && ids(value.liftWays, true)
    && Array.isArray(value.entryNodes) && !!value.entryNodes.length && new Set(value.entryNodes).size === value.entryNodes.length
    && (loop || (value.entryNodes.length === 1 && value.entryNodes[0] === points[0].nodeId))
    && value.entryNodes.every(id => points.some(p => p.nodeId === id));
}

export function parseIconicRoutes(value: unknown, resortId: string): IconicRoutesOverview {
  if (!isRecord(value) || value.resortId !== resortId || value.scope !== 'overview' || !isText(value.name) || !isSource(value.winterMap)
    || !Array.isArray(value.routes) || !value.routes.length || !value.routes.every(isRoute)
    || new Set(value.routes.map(route => route.id)).size !== value.routes.length) {
    throw new Error(`Invalid iconic route data for ${resortId}`);
  }
  return { resortId, name: value.name, scope: value.scope, winterMap: value.winterMap, routes: value.routes };
}
