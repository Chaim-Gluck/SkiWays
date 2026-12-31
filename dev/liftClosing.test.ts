import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSellaReport } from '../server/sellaStatusHandler';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { closingCue, upcomingClosing } from '../src/routing/closingAhead';
import {
  closingStops, parseLiftHours, planBeforeClosing, reportedLiftHours, routeClosing, withReportedHours,
} from '../src/routing/liftClosing';
import { planRoutes, routeForNavigation } from '../src/routing/plan';
import type { GraphEdge, GraphNode, ResortGraph, Route, RouteRequest } from '../src/types/domain';

const ROME = 'Europe/Rome';
/** Winter time: Rome is one hour ahead of UTC. */
const at = (clock: string) => Date.parse(`2026-12-30T${clock}:00+01:00`);
const node = (id: string, lon: number, ele: number): GraphNode => ({ id, kind: 'lift_station', point: { lon, lat: 46, ele } });
const nodes = [node('a', 10, 1500), node('b', 10.01, 1300), node('c', 10.02, 1700), node('d', 10.03, 1300)];
const point = (id: string) => nodes.find(item => item.id === id)!.point;
const edge = (id: string, from: string, to: string, more: Partial<GraphEdge>): GraphEdge => ({
  id, from, to, kind: 'piste', color: 'blue', geometry: [point(from), point(to)], lengthM: 800, dropM: -200, ...more,
});
const lift = (id: string, from: string, to: string, name: string, more: Partial<GraphEdge> = {}) =>
  edge(id, from, to, { kind: 'lift', color: undefined, liftType: 'gondola', liftName: name, dropM: 300, rideSeconds: 300, ...more });
const quick = lift('quick', 'b', 'c', 'Quick', { liftWayId: 7 });
const slow = lift('slow', 'd', 'c', 'Slow', { liftWayId: 8 });
const graph: ResortGraph = {
  resortId: 'fixture', generatedAt: '', points: [], warnings: [], nodes,
  edges: [edge('down', 'a', 'b', {}), quick, edge('around', 'b', 'd', { lengthM: 1500, dropM: -5 }), slow],
};
const edges = new Map(graph.edges.map(item => [item.id, item]));
const prefs = { ...DEFAULT_PREFERENCES, routeType: 'fastest' as const };
const request: RouteRequest = { resortId: 'fixture', fromNodeId: 'a', toNodeId: 'c', timing: { mode: 'now' }, prefs };
const hours = reportedLiftHours([
  { kind: 'lift', edgeIds: ['quick'], hours: '07:30 - 16:10' }, { kind: 'lift', edgeIds: ['slow'], hours: '08:30 - 16:40 more information' },
  { kind: 'piste', edgeIds: ['down'], hours: '07:30 - 16:00' },
]);
const stops = (now: number) => (route: Route) => closingStops(route, edges, hours, prefs.speeds, now, ROME);
const planAt = (now: number, closed: readonly string[] = []) =>
  planRoutes(withReportedHours(graph, hours), { ...request, closedKeys: closed.map(id => `edge:${id}`) }, new Date(now));

test('reads the hours operators publish, and nothing implausible', () => {
  assert.deepEqual(parseLiftHours('07:30 - 16:10'), { openMin: 450, closeMin: 970 });
  assert.deepEqual(parseLiftHours('08:30 - 12:00, 13:00 - 16:30'), { openMin: 510, closeMin: 990 });
  for (const odd of [null, '', 'closed', '00:00 - 00:00', '18:00 - 23:00', '09:00 - 02:00']) assert.equal(parseLiftHours(odd), null, String(odd));
  assert.deepEqual([...hours.keys()], ['quick', 'slow']);
  assert.equal(reportedLiftHours([{ kind: 'lift', edgeIds: ['x'], hours: '09:00 - 16:30' }, { kind: 'lift', edgeIds: ['x'], hours: '09:00 - 16:00' }]).get('x')?.closeMin, 960);
});

test('a route says when to leave only once an hour or less is left', () => {
  const [route] = planAt(at('12:00')).routes;
  assert.deepEqual(route.legs.map(leg => leg.edgeId), ['down', 'quick']);
  const [stop] = stops(at('12:00'))(route);
  assert.equal(stop.closesAt, at('16:10'));
  assert(stop.waitS > 0, 'the queue is part of the time needed');
  assert.equal(routeClosing(route, [stop], at('12:00')), null);
  const soon = routeClosing(route, [stop], at('15:30'))!;
  assert.equal(soon.state, 'soon');
  assert.equal(soon.leaveBy, at('16:10') - (route.legs[0].durationS + stop.waitS) * 1000);
  assert.equal(routeClosing(route, [stop], soon.leaveBy + 1000)?.state, 'late');
  assert.equal(routeClosing(route, [stop], at('06:00')), null, 'nothing is missed before opening');
});

test('an arrive-by plan is corrected only when it leaves too late', () => {
  const plan = (time: string) => planRoutes(graph, { ...request, timing: { mode: 'arrive_by', time: new Date(at(time)).toISOString() } }, new Date(at('12:00'))).routes[0];
  const early = plan('15:00');
  assert.equal(routeClosing(early, stops(at('15:00'))(early), at('12:00')), null);
  const late = plan('16:30');
  const closing = routeClosing(late, stops(at('16:30'))(late), at('12:00'))!;
  assert.equal(closing.state, 'soon');
  assert(closing.leaveBy < Date.parse(late.stats.startTime!));
});

test('looks for another way before saying it is too late', () => {
  // Only the best option of each search, so the second one has to be looked for.
  const best = (now: number, closed?: readonly string[]) => ({ routes: planAt(now, closed).routes.slice(0, 1) });
  const plan = (now: number) => planBeforeClosing(best(now), edges, hours, now, ROME, stops(now), closed => best(now, closed));
  const legs = (now: number) => plan(now).routes[0].legs.map(leg => leg.edgeId);
  assert.deepEqual(legs(at('15:00')), ['down', 'quick']);
  assert.deepEqual(legs(at('16:15')), ['down', 'around', 'slow'], 'the other lift is still running');
  const both = planAt(at('16:15'));
  assert.equal(planBeforeClosing(both, edges, hours, at('16:15'), ROME, stops(at('16:15')), () => assert.fail('one option already works')), both);
  for (const clock of ['16:39', '22:00']) {
    const [route] = plan(at(clock)).routes;
    assert.deepEqual(route.legs.map(leg => leg.edgeId), ['down', 'quick'], 'the usual route stays, for tomorrow');
    assert.equal(routeClosing(route, stops(at(clock))(route), at(clock))?.state, 'late');
  }
});

test("today's report replaces the map's own hours, so navigation can still be chosen", () => {
  const mapped = { ...graph, edges: graph.edges.map(item => item.id === 'quick' ? { ...item, openingHours: 'Mo-Su 08:00-15:00' } : item) };
  assert.equal(withReportedHours(mapped, hours).edges.find(item => item.id === 'quick')?.openingHours, undefined);
  assert.equal(withReportedHours(mapped, new Map()), mapped);
  assert.equal(withReportedHours(graph, hours), graph);
  const [route] = planAt(at('22:00')).routes;
  assert(routeForNavigation(withReportedHours(mapped, hours), prefs, route, [], new Date(at('22:00'))));
});

test('several missed lifts are listed in the order the route takes them', () => {
  const chain = { ...planAt(at('15:00')).routes[0] };
  chain.legs = [...chain.legs, { ...chain.legs[1], edgeId: 'slow' }];
  const names = (clock: string) => {
    const closing = routeClosing(chain, stops(at(clock))(chain), at(clock))!;
    return [closing.state, closing.stop.name, closing.missed.map(({ stop }) => stop.name)];
  };
  assert.deepEqual(names('15:30'), ['soon', 'Quick', []]);
  assert.deepEqual(names('16:20'), ['late', 'Quick', ['Quick']], 'the second lift is still running');
  assert.deepEqual(names('16:45'), ['late', 'Quick', ['Quick', 'Slow']]);
  const later = { ...chain, legs: [chain.legs[2], chain.legs[1]] };
  const closing = routeClosing(later, stops(at('16:45'))(later), at('16:45'))!;
  assert.equal(closing.stop.name, 'Slow', 'the first one reached, not the one that closed first');
  assert(closing.missed[0].reachesAt < closing.missed[1].reachesAt);
  const ahead = upcomingClosing(stops(at('16:45'))(chain), chain.legs, 0, 900, at('16:45'))!;
  assert.deepEqual([ahead.stop.name, ahead.more], ['Quick', 1]);
});

test('while navigating, only a tight lift ahead is mentioned', () => {
  const [route] = planAt(at('15:00')).routes;
  const ahead = (clock: string, leg = 0) => upcomingClosing(stops(at(clock))(route), route.legs, leg, route.stats.totalDurationS, at(clock));
  assert.equal(ahead('15:30'), null);
  const tight = ahead('16:01')!;
  assert.equal(tight.missed, false);
  assert.deepEqual(closingCue(tight), { key: 'nav.voice.liftCloses', params: { name: 'Quick', minutes: 9 } });
  assert.equal(ahead('16:09')?.missed, true);
  assert.equal(closingCue(ahead('16:09'))?.key, 'nav.voice.liftClosesNow');
  assert.equal(closingCue(ahead('16:20')), null, 'nothing to hurry for once it is closed');
  assert.equal(ahead('16:09', 1), null, 'already aboard');
});

test('Sella Ronda hours come from the season that includes today', () => {
  const week = Object.fromEntries(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => [day, true]));
  const season = (Start: string, Stop: string, open: string, close: string, more = {}) =>
    ({ Start: `${Start}T00:00:00`, Stop: `${Stop}T00:00:00`, OperationScheduleTime: [{ Start: open, End: close, ...week, ...more }] });
  const summer = season('2026-06-13', '2026-10-04', '08:30:00', '17:30:00');
  const hoursFor = (OperationSchedule: unknown, kind = 'lift') => parseSellaReport({
    CurrentPage: 1, TotalPages: 1, TotalResults: 1, NextPage: null, Items: [{
      Id: `urn:odhactivitypoi:dss:${kind}:3_1`, Source: 'dss', Mapping: { dss: { regionId: '3', skiarea_rid: '3' } },
      LicenseInfo: { License: 'CC0', ClosedData: false, LicenseHolder: 'https://www.dolomitisuperski.com' },
      Shortname: 'Example', Number: '1', Active: true, OdhActive: true, LastChange: null, IsOpen: true, TagIds: ['lifts'], OperationSchedule,
    }],
  }, '2026-12-30T12:00:00.000Z').rows[0].hours;
  const winter = season('2026-12-04', '2027-04-04', '08:30:00', '16:15:00');
  assert.equal(hoursFor([summer, winter]), '08:30 - 16:15');
  assert.equal(hoursFor([summer]), null);
  assert.equal(hoursFor([season('2026-12-04', '2027-04-04', '08:30:00', '16:15:00', { Wednesday: false })]), null);
  assert.equal(hoursFor([season('2026-12-04', '2027-04-04', 'x', '16:15:00')]), null);
  assert.equal(hoursFor(null), null);
  assert.equal(hoursFor([winter], 'slope'), null);
});
