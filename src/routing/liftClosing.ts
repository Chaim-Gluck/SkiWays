import type { GraphEdge, Preferences, ResortGraph, Route } from '../types/domain';
import { resolveWallTime, wallAt } from '../dev/statusClock';
import type { ClosingStop } from './closingAhead';
import { liftRide, staysAboard } from './cost';
import { parseDailyWindows } from './openingHours';
import type { PlanResult } from './plan';

/** A lift's reported hours for one day, in minutes from midnight at the resort. */
export interface LiftHours { openMin: number; closeMin: number }
export type LiftHoursByEdge = ReadonlyMap<string, LiftHours>;

export interface RouteClosing {
  /** 'soon': leave by then. 'late': even leaving now would miss a lift. */
  state: 'soon' | 'late';
  /** 'soon': the lift that decides when to leave. 'late': the first one missed. */
  stop: ClosingStop;
  leaveBy: number;
  /** Every lift missed, in the order the route takes them. */
  missed: readonly { stop: ClosingStop; reachesAt: number }[];
}

const SOON_MS = 60 * 60_000;
const MAX_REPLANS = 5;

/** Only plausible daytime hours. "00:00-00:00" means unknown, and anything odd must not cause a false alarm. */
export function parseLiftHours(value: string | null | undefined): LiftHours | null {
  const windows = parseDailyWindows(value ?? undefined);
  if (!windows.length) return null;
  const openMin = Math.min(...windows.map(window => window.openMin));
  const closeMin = Math.max(...windows.map(window => window.closeMin));
  return openMin >= 5 * 60 && openMin <= 14 * 60 && closeMin >= 12 * 60 && closeMin > openMin && closeMin < 24 * 60
    ? { openMin, closeMin } : null;
}

/** Where two rows share a lift but disagree, the earlier closing counts. */
export function reportedLiftHours(
  items: readonly { kind: 'lift' | 'piste'; edgeIds: readonly string[]; hours?: string }[],
): LiftHoursByEdge {
  const byEdge = new Map<string, LiftHours>();
  for (const item of items) {
    const hours = item.kind === 'lift' ? parseLiftHours(item.hours) : null;
    if (hours) for (const id of item.edgeIds) {
      const known = byEdge.get(id);
      if (!known || hours.closeMin < known.closeMin) byEdge.set(id, hours);
    }
  }
  return byEdge;
}

export const hoursOf = (edge: GraphEdge | undefined, hours: LiftHoursByEdge) =>
  edge && hours.get(edge.routeStartParentId ?? edge.id);

/** Today's report beats the map's older opening hours, which would refuse the lift instead of warning. */
export function withReportedHours(graph: ResortGraph, hours: LiftHoursByEdge): ResortGraph {
  if (!graph.edges.some(edge => edge.openingHours && hoursOf(edge, hours))) return graph;
  return { ...graph, edges: graph.edges.map(edge => edge.openingHours && hoursOf(edge, hours) ? { ...edge, openingHours: undefined } : edge) };
}

/** A replacement lift that today's report lists as open can be used like any other. */
export function withRunningReplacements(graph: ResortGraph, open: ReadonlySet<string>): ResortGraph {
  const runs = (edge: GraphEdge) => !!edge.replacementOnly && open.has(edge.routeStartParentId ?? edge.id);
  return graph.edges.some(runs)
    ? { ...graph, edges: graph.edges.map(edge => runs(edge) ? { ...edge, replacementOnly: undefined } : edge) } : graph;
}

export function closingStops(
  route: Pick<Route, 'legs'>, edges: ReadonlyMap<string, GraphEdge>, hours: LiftHoursByEdge,
  speeds: Preferences['speeds'], day: number, timeZone: string,
): ClosingStop[] {
  if (!hours.size || !Number.isFinite(day)) return [];
  const wall = wallAt(day, timeZone);
  let previous: GraphEdge | undefined;
  return route.legs.flatMap((leg, index) => {
    const edge = edges.get(leg.edgeId);
    const aboard = !!edge && staysAboard(previous, edge);
    previous = edge;
    const open = hoursOf(edge, hours);
    // Someone already on a lift is carried to the top whatever the time.
    if (!edge || edge.kind !== 'lift' || !open || aboard || edge.routeStartParentId) return [];
    const closesAt = resolveWallTime({
      ...wall, hour: Math.floor(open.closeMin / 60), minute: open.closeMin % 60, second: 0,
    }, timeZone);
    return closesAt === null ? [] : [{
      leg: index, name: edge.liftName ?? '', closesAt, openMin: open.openMin,
      waitS: Math.max(0, leg.durationS - liftRide(edge, speeds).seconds),
    }];
  });
}

function secondsBefore(route: Pick<Route, 'legs'>, leg: number): number {
  let seconds = 0;
  for (let i = 0; i < leg; i++) seconds += route.legs[i].durationS;
  return seconds;
}

const latestStart = (route: Pick<Route, 'legs'>, stop: ClosingStop) =>
  stop.closesAt - (secondsBefore(route, stop.leg) + stop.waitS) * 1000;

/** The lift that decides when this route has to start, if that is soon or already past. */
export function routeClosing(route: Route, stops: readonly ClosingStop[], now: number): RouteClosing | null {
  let first: { stop: ClosingStop; leaveBy: number } | null = null;
  for (const stop of stops) {
    const leaveBy = latestStart(route, stop);
    if (!first || leaveBy < first.leaveBy) first = { stop, leaveBy };
  }
  if (!first) return null;
  const { leaveBy } = first;
  const planned = route.stats.timingMode === 'arrive_by' ? Date.parse(route.stats.startTime ?? '') : now;
  // An arrive-by plan already says when to leave. It needs correcting only when that is too late.
  if (route.stats.timingMode === 'arrive_by' ? !(planned > leaveBy) : leaveBy - now >= SOON_MS) return null;
  const missed = stops.filter(stop => latestStart(route, stop) < now)
    .map(stop => ({ stop, reachesAt: now + secondsBefore(route, stop.leg) * 1000 }));
  return missed.length ? { state: 'late', stop: missed[0].stop, leaveBy, missed } : { state: 'soon', stop: first.stop, leaveBy, missed };
}

/** Every piece of the lifts this route would reach after closing. */
function missedLiftEdges(route: Route, stops: readonly ClosingStop[], edges: ReadonlyMap<string, GraphEdge>, now: number): string[] {
  const missed = stops.filter(stop => latestStart(route, stop) < now).map(stop => edges.get(route.legs[stop.leg].edgeId)!);
  return missed.length ? [...edges.values()].filter(edge => edge.kind === 'lift'
    && missed.some(lift => lift.id === edge.id || (lift.liftWayId !== undefined && lift.liftWayId === edge.liftWayId))).map(edge => edge.id) : [];
}

/**
 * When every option would miss a lift, look for a way that still works today. If there is none, the
 * first answer stands and says so: it may be a plan for tomorrow.
 */
export function planBeforeClosing(
  first: PlanResult, edges: ReadonlyMap<string, GraphEdge>, hours: LiftHoursByEdge, now: number, timeZone: string,
  stopsOf: (route: Route) => ClosingStop[], replan: (closedEdgeIds: readonly string[]) => PlanResult,
): PlanResult {
  const wall = wallAt(now, timeZone);
  const minute = wall.hour * 60 + wall.minute;
  if (![...hours.values()].some(({ closeMin }) => closeMin > minute)) return first;
  const missed = new Set<string>();
  let result = first;
  for (let i = 0; i <= MAX_REPLANS && result.routes.length; i++) {
    const lifts = result.routes.map(route => missedLiftEdges(route, stopsOf(route), edges, now));
    if (lifts.some(ids => !ids.length)) return result;
    const before = missed.size;
    for (const id of lifts.flat()) missed.add(id);
    if (missed.size === before || i === MAX_REPLANS) break;
    result = replan([...missed]);
  }
  return first;
}
