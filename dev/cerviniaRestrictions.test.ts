import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { GeoPoint, GraphEdge, ResortGraph } from '../src/types/domain.ts';
import { buildEffectiveGraph } from '../src/routing/customGraph.ts';
import { DEFAULT_PREFERENCES } from '../src/config/defaults.ts';
import { mergeCurrentClosures } from '../src/routing/closurePolicy.ts';
import { planRoutes, routeForEdges } from '../src/routing/plan.ts';
import type { CerviniaPreview, PilotRow } from '../src/dev/cerviniaStatus.ts';
import { CERVINIA_REVIEWED_MAPPINGS } from '../src/dev/cerviniaReviewedMappings.ts';
import {
  assessCerviniaRouting, CERVINIA_SOURCE_TIME_ZONE, CURRENT_STATUS_REFRESH_AFTER_MS,
  type CerviniaEligibilityReason, type CerviniaRoutingAssessment,
} from '../src/dev/cerviniaRestrictions.ts';

const shipped: ResortGraph = JSON.parse(readFileSync(
  new URL('../public/resorts/cervinia-zermatt/graph.json', import.meta.url), 'utf8',
));
const NOW = Date.parse('2026-11-16T10:10:00.000Z');

function row(
  name: string, kind: 'lift' | 'piste', sourceType: string,
  sector = kind === 'lift' ? 'CERVINIA IMPIANTI' : 'CERVINIA PISTE',
  rawStates = ['F'],
): PilotRow {
  return {
    id: JSON.stringify([sector, kind, name, sourceType]), name, kind, sourceType, sector, rawStates,
    notes: [], hours: kind === 'lift' ? { state: 'unavailable', opening: null, closing: null } : null,
  };
}

function approvedRows(): PilotRow[] {
  return [
    row('Bontadini', 'lift', 'TSD'), row('Fornet', 'lift', 'TSD'),
    row('Cime Bianche Laghi', 'lift', 'TC'), row('Plan Maison', 'lift', 'TSD'),
    row('Plateau Rosa 1', 'lift', 'TK', 'ZERMATT'), row('Plateau Rosa 2', 'lift', 'TK', 'ZERMATT'),
    row('Plateau Rosa 3', 'lift', 'TK', 'ZERMATT'), row('72 Furggsattel', 'piste', 'A', 'ZERMATT'),
    row('73 Gandegg', 'piste', 'A', 'ZERMATT'), row('6.0 Fornet 1', 'piste', 'A'),
  ];
}

function report(items = approvedRows(), changes: Partial<CerviniaPreview> = {}): CerviniaPreview {
  return {
    version: 3, sourceTime: '16/11/2026 11:00', fetchedAt: '2026-11-16T10:05:00.000Z',
    reportedCounts: { lifts: items.filter(item => item.kind === 'lift').length, pistes: items.filter(item => item.kind === 'piste').length },
    timetable: { state: 'unavailable', fetchedAt: null, note: null, areas: [] }, items, ...changes,
  };
}

function noActive(result: CerviniaRoutingAssessment, reason: CerviniaEligibilityReason): void {
  assert.equal(result.reason, reason);
  assert.deepEqual(result.closedEdgeIds, []);
  assert.deepEqual(result.closedKeys, []);
}

function unmapped(item: PilotRow, graph: ResortGraph): void {
  const result = assessCerviniaRouting(report([item]), graph, NOW);
  noActive(result, 'ready');
  assert.equal(result.reviewedItems.length, 0);
  assert.equal(result.unreviewedCount, 1);
}

function mappedEdges(result: CerviniaRoutingAssessment, name: string, graph = shipped): GraphEdge[] {
  const item = result.reviewedItems.find(item => item.name === name);
  assert(item, `Expected a reviewed mapping for ${name}`);
  return item.edgeIds.map(id => {
    const edge = graph.edges.find(edge => edge.id === id);
    assert(edge, `Unknown mapped edge ${id}`);
    return edge;
  });
}

function midpoint(a: GeoPoint, b: GeoPoint): GeoPoint {
  return { lon: (a.lon + b.lon) / 2, lat: (a.lat + b.lat) / 2, ele: ((a.ele ?? 0) + (b.ele ?? 0)) / 2 };
}

function translateEdges(graph: ResortGraph, edges: GraphEdge[], lon: number, lat = 0): void {
  const ids = new Set(edges.flatMap(edge => [edge.from, edge.to]));
  for (const node of graph.nodes) {
    if (ids.has(node.id)) node.point = { ...node.point, lon: node.point.lon + lon, lat: node.point.lat + lat };
  }
  for (const edge of edges) edge.geometry = edge.geometry.map(point => ({ ...point, lon: point.lon + lon, lat: point.lat + lat }));
}

test('the original ten reviewed items retain their exact membership', () => {
  const result = assessCerviniaRouting(report(), shipped, NOW);
  assert.equal(result.reason, 'ready');
  assert.equal(result.reviewedItems.length, 10);
  assert.equal(result.unreviewedCount, 0);
  assert.equal(result.closedEdgeIds.length, 29);
  assert.equal(result.closedKeys.length, 29);
  assert.deepEqual(result.closedKeys, result.closedEdgeIds.map(id => `edge:${id}`));
  assert.equal(result.reviewedItems.filter(item => item.kind === 'lift').length, 7);
  assert.deepEqual(Object.fromEntries(result.reviewedItems.map(item => [item.name, item.edgeIds.length])), {
    Bontadini: 1, Fornet: 1, 'Cime Bianche Laghi': 2, 'Plan Maison': 1,
    'Plateau Rosa 1': 2, 'Plateau Rosa 2': 2, 'Plateau Rosa 3': 1,
    '72 Furggsattel': 6, '73 Gandegg': 4, '6.0 Fornet 1': 9,
  });
});

test('uses the trial-only Rome assumption, including summer time, rather than host local time', () => {
  assert.equal(CERVINIA_SOURCE_TIME_ZONE, 'Europe/Rome');
  assert.equal(CURRENT_STATUS_REFRESH_AFTER_MS, 20 * 60_000);
  const winter = assessCerviniaRouting(report(), shipped, NOW);
  assert.equal(winter.sourceAt, Date.parse('2026-11-16T10:00:00.000Z'));
  assert.equal(winter.fetchedAt, Date.parse('2026-11-16T10:05:00.000Z'));
  assert.equal(winter.validUntil, Date.parse('2026-11-16T23:00:00.000Z'));
  assert.equal(winter.refreshRecommended, false);
  const summer = assessCerviniaRouting(report(undefined, {
    sourceTime: '16/07/2026 11:00', fetchedAt: '2026-07-16T09:05:00.000Z',
  }), shipped, Date.parse('2026-07-16T09:10:00.000Z'));
  assert.equal(summer.reason, 'ready');
  assert.equal(summer.sourceAt, Date.parse('2026-07-16T09:00:00.000Z'));
  assert.equal(summer.validUntil, Date.parse('2026-07-16T22:00:00.000Z'));
});

test('twenty minutes is a refresh recommendation, never a same-day routing cutoff', () => {
  const exact = report(undefined, { fetchedAt: '2026-11-16T10:00:00.000Z' });
  const limit = Date.parse('2026-11-16T10:20:00.000Z');
  const boundary = assessCerviniaRouting(exact, shipped, limit);
  assert.equal(boundary.reason, 'ready');
  assert.equal(boundary.refreshRecommended, false);
  const older = assessCerviniaRouting(exact, shipped, limit + 1);
  assert.equal(older.reason, 'ready');
  assert.equal(older.refreshRecommended, true);
  assert.deepEqual(older.closedKeys, boundary.closedKeys);
  const oldSource = assessCerviniaRouting(report(undefined, { sourceTime: '16/11/2026 10:40' }), shipped, NOW);
  assert.equal(oldSource.reason, 'ready');
  assert.equal(oldSource.refreshRecommended, true);
  assert.equal(oldSource.reviewedItems.length, 10);
  assert.equal(oldSource.closedKeys.length, 29);
  const oldFetch = assessCerviniaRouting(report(undefined, { fetchedAt: '2026-11-16T09:40:00.000Z' }), shipped, NOW);
  assert.equal(oldFetch.reason, 'ready');
  assert.equal(oldFetch.refreshRecommended, true);
  assert.deepEqual(oldFetch.closedKeys, boundary.closedKeys);
  assert.equal(oldFetch.validUntil, Date.parse('2026-11-16T23:00:00.000Z'));
});

test('a same-day morning report remains usable all day, and re-fetching it does not hide its age', () => {
  const morning = report(undefined, { sourceTime: '16/11/2026 08:30', fetchedAt: '2026-11-16T07:31:00.000Z' });
  const afternoon = Date.parse('2026-11-16T15:00:00.000Z');
  const original = assessCerviniaRouting(morning, shipped, afternoon);
  const refreshed = assessCerviniaRouting({ ...morning, fetchedAt: new Date(afternoon).toISOString() }, shipped, afternoon);
  for (const result of [original, refreshed, assessCerviniaRouting(morning, shipped, Date.parse('2026-11-16T22:59:59.999Z'))]) {
    assert.equal(result.reason, 'ready');
    assert.equal(result.refreshRecommended, true);
    assert.equal(result.sourceAt, Date.parse('2026-11-16T07:30:00.000Z'));
    assert.equal(result.validUntil, Date.parse('2026-11-16T23:00:00.000Z'));
    assert.equal(result.closedKeys.length, 29);
  }
});

test('the older same-day Bontadini 2 report restricts replay until local midnight, only with the trial on', () => {
  const now = Date.parse('2026-11-17T11:24:00.000Z');
  const assessment = assessCerviniaRouting(report([row('46 Bontadini 2', 'piste', 'A')], {
    sourceTime: '17/11/2026 10:42', fetchedAt: '2026-11-17T11:20:00.000Z',
  }), shipped, now);
  assert.equal(assessment.reason, 'ready');
  assert.equal(assessment.refreshRecommended, true);
  assert.equal(assessment.closedKeys.length, 6);
  const source = { enabled: true, eligible: true, validUntil: assessment.validUntil, keys: assessment.closedKeys };
  const edge = shipped.edges.find(edge => edge.srcWayId === 44333268)!;
  assert(edge);
  const start = new Date(now);
  const active = mergeCurrentClosures([], source, 'now', now);
  assert.equal(routeForEdges(shipped, DEFAULT_PREFERENCES, [edge], 'closed', active, start), null);
  const disabled = mergeCurrentClosures([], { ...source, enabled: false }, 'now', now);
  assert(routeForEdges(shipped, DEFAULT_PREFERENCES, [edge], 'available', disabled, start));
  assert.deepEqual(mergeCurrentClosures([], source, 'arrive_by', now), []);
  const midnight = Date.parse('2026-11-17T23:00:00.000Z');
  assert.equal(source.validUntil, midnight);
  assert.deepEqual(mergeCurrentClosures([], source, 'now', midnight - 1), active);
  assert.deepEqual(mergeCurrentClosures([], source, 'now', midnight), []);
  assert.deepEqual(mergeCurrentClosures(['piste:46~Bontadini'], source, 'now', midnight), ['piste:46~Bontadini']);
});

test('rejects future source and fetch clocks independently', () => {
  for (const changes of [
    { sourceTime: '16/11/2026 11:11' },
    { fetchedAt: '2026-11-16T10:10:00.001Z' },
  ]) {
    const result = assessCerviniaRouting(report(undefined, changes), shipped, NOW);
    noActive(result, 'future-time');
    assert.equal(result.refreshRecommended, false);
    assert.equal(result.reviewedItems.length, 10);
  }
});

test('missing, malformed and normalized-overflow timestamps fail closed but preserve review coverage', () => {
  for (const sourceTime of [
    null, '', 'not a time', '2026-11-16T11:00:00Z', '16/11/2026 11:00:00',
    '31/02/2026 11:00', '29/02/2025 11:00', '00/11/2026 11:00', '16/13/2026 11:00',
    '16/11/2026 24:00', '16/11/2026 11:60', '16/11/2026 8:30',
  ]) {
    const result = assessCerviniaRouting(report(undefined, { sourceTime }), shipped, NOW);
    noActive(result, 'invalid-time');
    assert.equal(result.sourceAt, null, String(sourceTime));
    assert.equal(result.validUntil, null);
    assert.equal(result.reviewedItems.length, 10);
  }
  for (const fetchedAt of ['', 'not a time', '2026-11-16T10:05:00', '2026-02-30T10:00:00.000Z', '2026-11-16T24:00:00.000Z']) {
    const result = assessCerviniaRouting(report(undefined, { fetchedAt }), shipped, NOW);
    noActive(result, 'invalid-time');
    assert.equal(result.fetchedAt, null, fetchedAt);
    assert.equal(result.validUntil, null);
  }
  for (const now of [NaN, Infinity, -Infinity, 9e15]) noActive(assessCerviniaRouting(report(), shipped, now), 'invalid-time');
});

test('missing reports and unavailable/wrong-resort graphs cannot supply restrictions', () => {
  const absent = assessCerviniaRouting(null, shipped, NOW);
  noActive(absent, 'no-report');
  assert.equal(absent.sourceAt, null);
  assert.equal(absent.fetchedAt, null);
  assert.equal(absent.validUntil, null);
  assert.equal(absent.unreviewedCount, 0);
  for (const graph of [null, { ...shipped, resortId: 'other' }, { ...shipped, nodes: [] }, { ...shipped, edges: [] }]) {
    const result = assessCerviniaRouting(report(), graph, NOW);
    noActive(result, 'no-graph');
    assert.equal(result.reviewedItems.length, 0);
    assert.equal(result.unreviewedCount, 10);
  }
});

test('bounds validity by resort-local midnight, not UTC midnight, in winter and summer', () => {
  for (const [sourceTime, fetchedAt, now, midnight] of [
    ['16/11/2026 23:55', '2026-11-16T22:57:00.000Z', '2026-11-16T22:58:00.000Z', '2026-11-16T23:00:00.000Z'],
    ['16/07/2026 23:55', '2026-07-16T21:57:00.000Z', '2026-07-16T21:58:00.000Z', '2026-07-16T22:00:00.000Z'],
    ['29/03/2026 08:30', '2026-03-29T06:35:00.000Z', '2026-03-29T12:00:00.000Z', '2026-03-29T22:00:00.000Z'],
    ['25/10/2026 08:30', '2026-10-25T07:35:00.000Z', '2026-10-25T12:00:00.000Z', '2026-10-25T23:00:00.000Z'],
  ]) {
    const snapshot = report(undefined, { sourceTime, fetchedAt });
    const ready = assessCerviniaRouting(snapshot, shipped, Date.parse(now));
    assert.equal(ready.reason, 'ready');
    assert.equal(ready.validUntil, Date.parse(midnight));
    const nextDay = assessCerviniaRouting(snapshot, shipped, Date.parse(midnight));
    noActive(nextDay, 'different-day');
    assert.equal(nextDay.refreshRecommended, false);
    assert.equal(nextDay.reviewedItems.length, 10);
  }
});

test('re-fetching yesterday does not make it current, and a previous-day fetch is ineligible too', () => {
  for (const changes of [
    { sourceTime: '15/11/2026 11:00' },
    { fetchedAt: '2026-11-15T22:59:00.000Z' },
  ]) noActive(assessCerviniaRouting(report(undefined, changes), shipped, NOW), 'different-day');
});

test('rejects Rome DST gaps and folds instead of guessing an offset', () => {
  for (const [sourceTime, fetchedAt, now] of [
    ['29/03/2026 02:30', '2026-03-29T01:35:00.000Z', '2026-03-29T01:40:00.000Z'],
    ['25/10/2026 02:30', '2026-10-25T01:35:00.000Z', '2026-10-25T01:40:00.000Z'],
  ]) {
    const result = assessCerviniaRouting(report(undefined, { sourceTime, fetchedAt }), shipped, Date.parse(now));
    noActive(result, 'invalid-time');
    assert.equal(result.sourceAt, null);
  }
  for (const [sourceTime, instant] of [
    ['29/03/2026 01:59', '2026-03-29T00:59:00.000Z'],
    ['29/03/2026 03:00', '2026-03-29T01:00:00.000Z'],
    ['25/10/2026 01:59', '2026-10-24T23:59:00.000Z'],
    ['25/10/2026 03:00', '2026-10-25T02:00:00.000Z'],
  ]) {
    const result = assessCerviniaRouting(report(undefined, { sourceTime, fetchedAt: instant }), shipped, Date.parse(instant));
    noActive(result, 'forecast');
    assert.equal(result.sourceAt, Date.parse(instant));
  }
});

test('08:30 is the inclusive report-time boundary, not the fetch-time boundary', () => {
  const now = Date.parse('2026-11-16T07:31:00.000Z');
  const changes = { sourceTime: '16/11/2026 08:29', fetchedAt: '2026-11-16T07:30:00.000Z' };
  noActive(assessCerviniaRouting(report(undefined, changes), shipped, now), 'forecast');
  const boundary = assessCerviniaRouting(report(undefined, { ...changes, sourceTime: '16/11/2026 08:30' }), shipped, now);
  assert.equal(boundary.reason, 'ready');
  assert.equal(boundary.closedEdgeIds.length, 29);
});

test('only a sole F or HP closes; expected, missing, unfamiliar and conflicting readings never do', () => {
  const cases: [string[], 'open' | 'closed' | 'unknown'][] = [
    [['F'], 'closed'], [['HP'], 'closed'], [['O'], 'open'], [['P'], 'unknown'], [[], 'unknown'],
    [['NEW'], 'unknown'], [['f'], 'unknown'], [['F', 'O'], 'unknown'], [['F', 'HP'], 'unknown'],
    [['F', 'NEW'], 'unknown'], [['F', 'F'], 'unknown'],
  ];
  for (const [rawStates, state] of cases) {
    const item = row('Plan Maison', 'lift', 'TSD', 'CERVINIA IMPIANTI', rawStates);
    const result = assessCerviniaRouting(report([item]), shipped, NOW);
    assert.equal(result.reason, 'ready');
    assert.equal(result.reviewedItems[0].state, state, JSON.stringify(rawStates));
    assert.equal(result.closedEdgeIds.length, state === 'closed' ? 1 : 0);
  }
});

test('unreviewed aliases, source-consistency holds, generic rows and unclear extents stay unreviewed', () => {
  const unknown = [
    row('FU Breuil-Plan Maison', 'lift', 'TC'), row('TC Breuil-Plan Maison', 'lift', 'TPH'),
    row('Furi-Trockener steg', 'lift', 'TPH', 'ZERMATT'), row('Zermatt-Furi', 'lift', 'TPH', 'ZERMATT'),
    row('CERVINIA', 'lift', 'TPH'), row('ZERMATT', 'lift', 'TPH', 'ZERMATT'),
    row('6 Bassa', 'piste', 'A'), row('6 Plan Maison', 'piste', 'A'),
    row('6 Teodulo-Bontadini', 'piste', 'A'), row('6A Plateau Rosà-Teodulo', 'piste', 'A'),
    row('37 Gran Sometta 3', 'piste', 'A'), row('38 Gran Sometta 2', 'piste', 'A'),
    row('83 Plateau-Rosa', 'piste', 'A', 'ZERMATT'), row('85 Matter Gletscher Paradise', 'piste', 'A', 'ZERMATT'),
    row('6 Fornet 1', 'piste', 'A'), row('Bontadini', 'lift', 'TSD', 'ZERMATT'),
    row('Bontadini', 'lift', 'TS'), row('bontadini', 'lift', 'TSD'), row('Bontadini', 'piste', 'A'),
    row('72 Furggsattel', 'piste', 'SN', 'ZERMATT'), row('73 Gandegg', 'piste', 'A'),
    row('New service', 'lift', 'NEW'),
  ];
  const result = assessCerviniaRouting(report(unknown), shipped, NOW);
  noActive(result, 'ready');
  assert.equal(result.reviewedItems.length, 0);
  assert.equal(result.unreviewedCount, unknown.length);
  assert.equal(result.heldItems.filter(item => item.reason === 'source-consistency').length, 2);
  assert.equal(result.heldItems.filter(item => item.reason === 'extent').length, 3);
  const mixed = assessCerviniaRouting(report([...approvedRows(), ...unknown]), shipped, NOW);
  assert.equal(mixed.reviewedItems.length, 10);
  assert.equal(mixed.unreviewedCount, unknown.length);
  assert.equal(mixed.closedEdgeIds.length, 29);
  noActive(assessCerviniaRouting(report([]), shipped, NOW), 'ready');
});

test('expanded review covers 17 lift services and 15 complete pistes without overlapping memberships', () => {
  const rows = CERVINIA_REVIEWED_MAPPINGS.map(mapping => row(mapping.name, mapping.kind, mapping.sourceType, mapping.sector));
  assert.equal(rows.length, 32);
  assert.equal(new Set(rows.map(item => item.id)).size, rows.length);
  const result = assessCerviniaRouting(report(rows), shipped, NOW);
  assert.equal(result.reason, 'ready');
  assert.equal(result.reviewedItems.filter(item => item.kind === 'lift').length, 17);
  assert.equal(result.reviewedItems.filter(item => item.kind === 'piste').length, 15);
  assert.equal(result.unreviewedCount, 0);
  assert.deepEqual(result.heldItems, []);
  assert.equal(result.closedEdgeIds.length, 111);
  assert.equal(result.reviewedItems.reduce((sum, item) => sum + item.edgeIds.length, 0), 111);
});

test('Plateau Rosa 1 uses only the reviewed one-way inferred connection to 81', () => {
  const base = 'n563317855', junction = 'n313756200';
  assert(shipped.edges.some(edge => edge.kind === 'lift' && edge.liftName === 'Plateau Rosa 1' && edge.from === base));
  for (const [ref, way] of [['84', 30833441], ['87', 44334073]] as const) {
    assert(shipped.edges.some(edge => edge.pisteRef === ref && edge.srcWayId === way && !edge.synthetic && edge.to === base));
  }
  assert(shipped.edges.some(edge => edge.srcWayId === 28561377 && edge.to === junction && !edge.synthetic));
  assert(shipped.edges.some(edge => edge.srcWayId === 1385736101 && edge.from === junction && !edge.synthetic));
  const links = shipped.edges.filter(edge => edge.from === base && edge.to === junction);
  assert.equal(links.length, 1);
  const [link] = links;
  assert.equal(link.kind, 'connector');
  assert.equal(link.synthetic, true);
  assert.equal(link.srcWayId, undefined);
  assert.deepEqual(link.geometry.map(({ lon, lat }) => [lon, lat]), [[7.7163004, 45.9364078], [7.716715, 45.936953]]);
  assert(!shipped.edges.some(edge => edge.from === junction && edge.to === base));
  assert(!shipped.edges.some(edge => edge.synthetic && edge.from === 'n342765389' && edge.to === junction));
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'red' as const, avoidSyntheticBridges: false };
  const request = { resortId: shipped.resortId, fromNodeId: base, toNodeId: junction, timing: { mode: 'now' as const }, prefs };
  const at = new Date(NOW);
  const { routes } = planRoutes(shipped, request, at);
  assert(routes.some(route => route.legs.length === 1 && route.legs[0].edgeId === link.id));
  assert(routeForEdges(shipped, prefs, [link], 'inferred-plateau-rosa', [], at));
  assert.equal(routeForEdges(shipped, { ...prefs, avoidSyntheticBridges: true }, [link], 'avoid-inferred', [], at), null);
  assert.equal(routeForEdges(shipped, prefs, [link], 'closed-inferred', [`edge:${link.id}`], at), null);
});

test('approved Plan Maison aliases select only their reviewed service and all of its directions', () => {
  for (const [name, sourceType, liftType, count] of [
    ['FU Breuil-Plan Maison', 'TPH', 'cable_car', 2],
    ['TC Breuil-Plan Maison', 'TC', 'gondola', 2],
    ['Tappeto Plan Maison', 'TR', 'magic_carpet', 1],
  ] as const) {
    const item = row(name, 'lift', sourceType);
    const result = assessCerviniaRouting(report([item]), shipped, NOW);
    const members = mappedEdges(result, name);
    assert.equal(members.length, count);
    assert(members.every(edge => edge.liftName === 'Plan Maison' && edge.liftType === liftType));
    unmapped({ ...item, sector: 'ZERMATT', id: JSON.stringify(['ZERMATT', 'lift', name, sourceType]) }, shipped);
  }
});

test('the unnumbered cable car cannot close the numbered Plateau Rosa surface lifts', () => {
  const item = row('Plateau Rosa', 'lift', 'TPH');
  const result = assessCerviniaRouting(report([item]), shipped, NOW);
  assert.equal(result.closedEdgeIds.length, 2);
  assert(mappedEdges(result, item.name).every(edge => edge.liftName === 'Funivia del Plateau Rosa' && edge.liftType === 'cable_car'));
  for (const rawStates of [['O'], ['P'], ['NEW']]) {
    assert.deepEqual(assessCerviniaRouting(report([{ ...item, rawStates }]), shipped, NOW).closedKeys, []);
  }
  unmapped(row('Plateau Rosa', 'lift', 'TK', 'ZERMATT'), shipped);
});

test('new lift aliases still decline changed geometry and renamed download twins', () => {
  const item = row('3S Matterhorn Glacier Ride II', 'lift', 'TC', 'ZERMATT');
  const moved = structuredClone(shipped);
  const members = moved.edges.filter(edge => edge.liftName === 'Matterhorn Glacier Ride II');
  translateEdges(moved, members, 0.001);
  unmapped(item, moved);
  const renamed = structuredClone(shipped);
  renamed.edges.find(edge => edge.liftName === 'Plan Maison' && edge.liftType === 'gondola' && edge.isDownload)!.liftName = 'Changed';
  unmapped(row('TC Breuil-Plan Maison', 'lift', 'TC'), renamed);
});

test('whole Bontadini 2 includes all five reviewed ways and their exact per-way graph names', () => {
  const item = row('46 Bontadini 2', 'piste', 'A');
  const result = assessCerviniaRouting(report([item]), shipped, NOW);
  const members = mappedEdges(result, item.name);
  assert.equal(members.length, 6);
  assert.equal(new Set(members.map(edge => edge.srcWayId)).size, 5);
  assert.deepEqual([...new Set(members.map(edge => edge.pisteName))].sort(), ['Bontadini', 'Bontadini 2']);
  const missingUpper = structuredClone(shipped);
  missingUpper.edges = missingUpper.edges.filter(edge => edge.srcWayId !== 44333268);
  unmapped(item, missingUpper);
  const changedLabel = structuredClone(shipped);
  changedLabel.edges.find(edge => edge.srcWayId === 50243350)!.pisteName = 'Bontadini';
  unmapped(item, changedLabel);
  const added = structuredClone(shipped);
  added.edges.push({ ...added.edges.find(edge => edge.srcWayId === 44333268)!, id: 'new-upper-way', srcWayId: 999999999 });
  unmapped(item, added);
});

test('the explicitly reviewed connector-only Ventina way is included but does not weaken other provenance guards', () => {
  const item = row('7.0 Ventina Goillet', 'piste', 'A');
  const result = assessCerviniaRouting(report([item]), shipped, NOW);
  const members = mappedEdges(result, item.name);
  assert.equal(members.length, 8);
  const flat = members.filter(edge => edge.srcWayId === 102661030);
  assert.equal(flat.length, 2);
  assert(flat.every(edge => edge.kind === 'connector'));
  const missing = structuredClone(shipped);
  missing.edges = missing.edges.filter(edge => edge.srcWayId !== 102661030);
  unmapped(item, missing);
  for (const change of [{ kind: 'piste' as const }, { synthetic: true }, { pisteName: 'Another run' }]) {
    const graph = structuredClone(shipped);
    Object.assign(graph.edges.find(edge => edge.srcWayId === 102661030)!, change);
    unmapped(item, graph);
  }
});

test('full names, source areas and way provenance prevent shared-ref and translated-name overreach', () => {
  const gran = assessCerviniaRouting(report([row('11 Gran Sometta', 'piste', 'A', 'VALTOURNENCHE')]), shipped, NOW);
  assert(mappedEdges(gran, '11 Gran Sometta').every(edge => edge.srcWayId === 32137057));
  unmapped(row('11 Gran Sometta', 'piste', 'A', 'ZERMATT'), shipped);
  const ventina = assessCerviniaRouting(report([row('84 Ventina Gletscher', 'piste', 'A', 'ZERMATT')]), shipped, NOW);
  assert(mappedEdges(ventina, '84 Ventina Gletscher').every(edge => edge.srcWayId === 30833441));
  const italian = assessCerviniaRouting(report([row('7 Ventina-Cime Bianche Laghi', 'piste', 'A')]), shipped, NOW);
  assert(mappedEdges(italian, '7 Ventina-Cime Bianche Laghi').every(edge => edge.srcWayId === 23399485));
  assert(italian.closedEdgeIds.every(id => !ventina.closedEdgeIds.includes(id)));
});

test('duplicate or forged source identities cannot bypass conflict handling or the explicit registry', () => {
  const item = row('Bontadini', 'lift', 'TSD');
  const duplicate = assessCerviniaRouting(report([item, { ...item, rawStates: ['O'] }]), shipped, NOW);
  noActive(duplicate, 'ready');
  assert.equal(duplicate.unreviewedCount, 2);
  const forged = row('New service', 'lift', 'TSD');
  forged.id = item.id;
  const result = assessCerviniaRouting(report([forged, { ...item, id: 'other-id' }]), shipped, NOW);
  noActive(result, 'ready');
  assert.equal(result.unreviewedCount, 2);
});

test('Plan Maison TSD closes only the chair chain, never its other five same-name lift edges', () => {
  const all = shipped.edges.filter(edge => edge.kind === 'lift' && edge.liftName === 'Plan Maison');
  assert.equal(all.length, 6);
  assert.equal(new Set(all.map(edge => edge.liftType)).size, 4);
  const result = assessCerviniaRouting(report([row('Plan Maison', 'lift', 'TSD')]), shipped, NOW);
  assert.deepEqual(result.closedEdgeIds, all.filter(edge => edge.liftType === 'chair_lift').map(edge => edge.id));
  for (const type of ['TPH', 'TC', 'TR']) unmapped(row('Plan Maison', 'lift', type), shipped);
});

test('Plateau Rosa 1, 2 and 3 remain separate numbered services, including their split segments', () => {
  for (const stage of [1, 2, 3]) {
    const name = `Plateau Rosa ${stage}`;
    const result = assessCerviniaRouting(report([row(name, 'lift', 'TK', 'ZERMATT')]), shipped, NOW);
    const expected = shipped.edges.filter(edge => edge.kind === 'lift' && edge.liftName === name && edge.liftType === 't_bar');
    assert.deepEqual(result.closedEdgeIds, expected.map(edge => edge.id).sort());
    assert.equal(result.closedEdgeIds.length, stage === 3 ? 1 : 2);
  }
});

test('piste ownership includes real-source connectors and every reviewed source way', () => {
  const result = assessCerviniaRouting(report(), shipped, NOW);
  for (const [name, ways, pistes, connectors] of [
    ['72 Furggsattel', [58069456], 4, 2],
    ['73 Gandegg', [57372032], 4, 0],
    ['6.0 Fornet 1', [28531546, 44333270], 7, 2],
  ] as const) {
    const edges = mappedEdges(result, name);
    assert.deepEqual([...new Set(edges.map(edge => edge.srcWayId))].sort(), [...ways].sort());
    assert.equal(edges.filter(edge => edge.kind === 'piste').length, pistes);
    assert.equal(edges.filter(edge => edge.kind === 'connector').length, connectors);
  }
});

test('a split lift chain includes all primary segments and every download twin', () => {
  const graph = structuredClone(shipped);
  const original = graph.edges.find(edge => edge.kind === 'lift' && edge.liftName === 'Cime Bianche Laghi' && !edge.isDownload)!;
  const cut = Math.floor(original.geometry.length / 2);
  const node = { id: 'test-lift-mid', point: original.geometry[cut], kind: 'lift_station' as const };
  graph.nodes.push(node);
  graph.edges = graph.edges.filter(edge => edge.liftName !== original.liftName);
  const halves = [
    { ...original, id: 'lift-a', to: node.id, geometry: original.geometry.slice(0, cut + 1) },
    { ...original, id: 'lift-b', from: node.id, geometry: original.geometry.slice(cut) },
  ];
  graph.edges.push(...halves, ...halves.map(edge => ({
    ...edge, id: `${edge.id}-down`, from: edge.to, to: edge.from,
    isDownload: true, geometry: [...edge.geometry].reverse(),
  })));
  const result = assessCerviniaRouting(report([row(original.liftName!, 'lift', 'TC')]), graph, NOW);
  assert.deepEqual(result.closedEdgeIds, ['lift-a', 'lift-a-down', 'lift-b', 'lift-b-down']);
});

test('effective-graph piste splits retain ownership even with an unsplit connector twin', () => {
  const piste = shipped.edges.filter(edge => edge.srcWayId === 58069456 && edge.kind === 'piste')
    .sort((a, b) => a.lengthM - b.lengthM)[0];
  const twin = shipped.edges.find(edge => edge.srcWayId === piste.srcWayId && edge.from === piste.to && edge.to === piste.from)!;
  assert.equal(twin.kind, 'connector');
  const spoof: GraphEdge = { ...piste, id: 'custom-spoof', custom: true, synthetic: true };
  const graph = buildEffectiveGraph(shipped, [{
    id: 'custom-cut', attachEdgeId: piste.id, point: midpoint(piste.geometry[0], piste.geometry[1]),
  }], [spoof]);
  const result = assessCerviniaRouting(report([row('72 Furggsattel', 'piste', 'A', 'ZERMATT')]), graph, NOW);
  assert.equal(result.reviewedItems.length, 1);
  assert.equal(result.closedEdgeIds.length, 7);
  assert.equal(result.closedEdgeIds.filter(id => id.startsWith('ceff-')).length, 2);
  assert(result.closedEdgeIds.includes(twin.id));
  assert(!result.closedEdgeIds.includes(piste.id));
  assert(!result.closedEdgeIds.includes(spoof.id));
});

test('multiple custom cuts still close both reviewed Fornet 1 source ways completely', () => {
  const piste = shipped.edges.filter(edge => edge.srcWayId === 28531546 && edge.kind === 'piste')
    .sort((a, b) => b.lengthM - a.lengthM)[0];
  const graph = buildEffectiveGraph(shipped, [2, 4].map(index => ({
    id: `cut-${index}`, attachEdgeId: piste.id,
    point: midpoint(piste.geometry[index - 1], piste.geometry[index]),
  })), []);
  const result = assessCerviniaRouting(report([row('6.0 Fornet 1', 'piste', 'A')]), graph, NOW);
  assert.equal(result.closedEdgeIds.length, 11);
  assert.equal(result.closedEdgeIds.filter(id => id.startsWith('ceff-')).length, 3);
  assert.equal(mappedEdges(result, '6.0 Fornet 1', graph).filter(edge => edge.srcWayId === 44333270).length, 2);
});

test('custom and synthetic edges cannot establish service ownership', () => {
  for (const flags of [{ custom: true }, { synthetic: true }]) {
    const graph = structuredClone(shipped);
    const lift = graph.edges.find(edge => edge.liftName === 'Plan Maison' && edge.liftType === 'chair_lift')!;
    Object.assign(lift, flags);
    unmapped(row('Plan Maison', 'lift', 'TSD'), graph);
  }
  const graph = structuredClone(shipped);
  const lift = graph.edges.find(edge => edge.liftName === 'Plan Maison' && edge.liftType === 'chair_lift')!;
  graph.edges.push({ ...lift, id: 'custom-duplicate', custom: true });
  const result = assessCerviniaRouting(report([row('Plan Maison', 'lift', 'TSD')]), graph, NOW);
  assert.deepEqual(result.closedEdgeIds, [lift.id]);
});

test('edge and node id renumbering and array reordering preserve physical mappings', () => {
  const nodeIds = new Map(shipped.nodes.map((node, index) => [node.id, `new-node-${index}`]));
  const edgeIds = new Map(shipped.edges.map((edge, index) => [edge.id, `new-edge-${index}`]));
  const graph: ResortGraph = {
    ...shipped,
    nodes: shipped.nodes.map(node => ({ ...node, id: nodeIds.get(node.id)! })).reverse(),
    edges: shipped.edges.map(edge => ({
      ...edge, id: edgeIds.get(edge.id)!, from: nodeIds.get(edge.from)!, to: nodeIds.get(edge.to)!,
    })).reverse(),
  };
  const before = assessCerviniaRouting(report(), shipped, NOW);
  const after = assessCerviniaRouting(report(), graph, NOW);
  assert.equal(after.reviewedItems.length, 10);
  assert.deepEqual(after.closedEdgeIds, before.closedEdgeIds.map(id => edgeIds.get(id)!).sort());
  for (const item of before.reviewedItems) {
    assert.deepEqual(after.reviewedItems.find(other => other.sourceId === item.sourceId)!.edgeIds,
      item.edgeIds.map(id => edgeIds.get(id)!).sort());
  }
});

test('physical drift rejects a familiar name or source id, while small endpoint adjustments remain eligible', () => {
  for (const [item, select] of [
    [row('Bontadini', 'lift', 'TSD'), (edge: GraphEdge) => edge.liftName === 'Bontadini'],
    [row('72 Furggsattel', 'piste', 'A', 'ZERMATT'), (edge: GraphEdge) => edge.srcWayId === 58069456],
  ] as const) {
    const moved = structuredClone(shipped);
    translateEdges(moved, moved.edges.filter(select), 0.001);
    unmapped(item, moved);
    const adjusted = structuredClone(shipped);
    translateEdges(adjusted, adjusted.edges.filter(select), 0.00002);
    assert.equal(assessCerviniaRouting(report([item]), adjusted, NOW).reviewedItems.length, 1);
  }
});

test('unchanged terminals cannot hide interior geometry drift', () => {
  for (const [item, select] of [
    [row('Bontadini', 'lift', 'TSD'), (edge: GraphEdge) => edge.liftName === 'Bontadini'],
    [row('73 Gandegg', 'piste', 'A', 'ZERMATT'), (edge: GraphEdge) => edge.srcWayId === 57372032 && edge.geometry.length > 4],
  ] as const) {
    const graph = structuredClone(shipped);
    const edge = graph.edges.find(select)!;
    const point = edge.geometry[Math.floor(edge.geometry.length / 2)];
    point.lon += 0.001;
    unmapped(item, graph);
  }
});

test('missing reviewed ways, new same-feature ways and changed provenance decline the entire piste', () => {
  const item = row('6.0 Fornet 1', 'piste', 'A');
  const missing = structuredClone(shipped);
  missing.edges = missing.edges.filter(edge => edge.srcWayId !== 44333270);
  unmapped(item, missing);
  for (const changes of [
    { srcWayId: 123456789 }, { srcWayId: undefined }, { pisteName: 'Renamed' }, { pisteRef: '6' },
    { area: true }, { skeletonArm: true }, { spineDuplicate: true }, { synthetic: true }, { offPiste: true },
  ]) {
    const graph = structuredClone(shipped);
    Object.assign(graph.edges.find(edge => edge.srcWayId === 44333270)!, changes);
    unmapped(item, graph);
  }
  const expanded = structuredClone(shipped);
  const edge = expanded.edges.find(edge => edge.srcWayId === 44333270)!;
  expanded.edges.push({ ...edge, id: 'new-way', srcWayId: 999999999 });
  unmapped(item, expanded);
});

test('metadata drift on a real-source connector does not partially close its paired piste', () => {
  const graph = structuredClone(shipped);
  graph.edges.find(edge => edge.srcWayId === 58069456 && edge.kind === 'connector')!.pisteName = 'Renamed';
  unmapped(row('72 Furggsattel', 'piste', 'A', 'ZERMATT'), graph);
});

test('truncated or disconnected piste extents fail even though the source way still exists', () => {
  const item = row('73 Gandegg', 'piste', 'A', 'ZERMATT');
  for (const remove of [0, 1, 3]) {
    const graph = structuredClone(shipped);
    const id = graph.edges.filter(edge => edge.srcWayId === 57372032)[remove].id;
    graph.edges = graph.edges.filter(edge => edge.id !== id);
    unmapped(item, graph);
  }
  const graph = structuredClone(shipped);
  const edges = graph.edges.filter(edge => edge.srcWayId === 57372032);
  const nodeIds = new Set(edges.flatMap(edge => [edge.from, edge.to]));
  graph.nodes.push(...graph.nodes.filter(node => nodeIds.has(node.id)).map(node => ({ ...node, id: `copy-${node.id}` })));
  graph.edges.push(...edges.map(edge => ({ ...edge, id: `copy-${edge.id}`, from: `copy-${edge.from}`, to: `copy-${edge.to}` })));
  unmapped(item, graph);
});

test('two compatible nearby service chains, parallel primaries or a renamed twin require re-review', () => {
  const item = row('Bontadini', 'lift', 'TSD');
  const graph = structuredClone(shipped);
  const edge = graph.edges.find(edge => edge.liftName === 'Bontadini')!;
  const nodes = graph.nodes.filter(node => node.id === edge.from || node.id === edge.to);
  graph.nodes.push(...nodes.map(node => ({ ...node, id: `copy-${node.id}` })));
  graph.edges.push({ ...edge, id: 'second-chain', from: `copy-${edge.from}`, to: `copy-${edge.to}` });
  unmapped(item, graph);

  const parallel = structuredClone(shipped);
  parallel.edges.push({ ...parallel.edges.find(edge => edge.liftName === 'Bontadini')!, id: 'parallel' });
  unmapped(item, parallel);
  const renamed = structuredClone(shipped);
  renamed.edges.find(edge => edge.liftName === 'Cime Bianche Laghi' && edge.isDownload)!.liftName = 'Renamed';
  unmapped(row('Cime Bianche Laghi', 'lift', 'TC'), renamed);
});

test('a renamed or mistyped lift segment cannot leave a partial chain approved', () => {
  for (const changes of [{ liftName: 'Renamed' }, { liftType: 'chair_lift' as const }]) {
    const graph = structuredClone(shipped);
    Object.assign(graph.edges.filter(edge => edge.liftName === 'Plateau Rosa 1')[1], changes);
    unmapped(row('Plateau Rosa 1', 'lift', 'TK', 'ZERMATT'), graph);
  }
});

test('a geographically unrelated same-name chain is not selected by name alone', () => {
  const graph = structuredClone(shipped);
  const original = graph.edges.find(edge => edge.liftName === 'Bontadini')!;
  const copy = { ...original, id: 'distant', from: 'distant-from', to: 'distant-to' };
  graph.nodes.push(
    { id: copy.from, kind: 'lift_station', point: { ...original.geometry[0] } },
    { id: copy.to, kind: 'lift_station', point: { ...original.geometry[original.geometry.length - 1] } },
  );
  graph.edges.push(copy);
  translateEdges(graph, [copy], 0.1);
  const result = assessCerviniaRouting(report([row('Bontadini', 'lift', 'TSD')]), graph, NOW);
  assert.deepEqual(result.closedEdgeIds, [original.id]);
});

test('ambiguous edge ids and missing endpoint nodes cannot close unrelated terrain', () => {
  const graph = structuredClone(shipped);
  const bontadini = graph.edges.find(edge => edge.liftName === 'Bontadini')!;
  graph.edges.find(edge => edge.kind === 'piste')!.id = bontadini.id;
  noActive(assessCerviniaRouting(report(), graph, NOW), 'no-graph');
  const missing = structuredClone(shipped);
  missing.nodes = missing.nodes.filter(node => node.id !== bontadini.from);
  unmapped(row('Bontadini', 'lift', 'TSD'), missing);
});

test('malformed geometry is declined, not used as geographic evidence', () => {
  for (const change of [
    (edge: GraphEdge) => { edge.geometry = []; },
    (edge: GraphEdge) => { edge.geometry[0].lon = NaN; },
    (edge: GraphEdge) => { edge.geometry[0].lat = Infinity; },
    (edge: GraphEdge) => { edge.geometry[0].lon = 181; },
  ]) {
    const graph = structuredClone(shipped);
    change(graph.edges.find(edge => edge.liftName === 'Bontadini')!);
    unmapped(row('Bontadini', 'lift', 'TSD'), graph);
  }
});

test('the assessment is deterministic and leaves the report and graph untouched', () => {
  function freeze<T>(value: T): T {
    if (value && typeof value === 'object') {
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    }
    return value;
  }
  const graph = freeze(structuredClone(shipped));
  const snapshot = freeze(report());
  const first = assessCerviniaRouting(snapshot, graph, NOW);
  assert.deepEqual(assessCerviniaRouting(snapshot, graph, NOW), first);
  const aged = assessCerviniaRouting(snapshot, graph, NOW + CURRENT_STATUS_REFRESH_AFTER_MS);
  assert.equal(aged.reason, 'ready');
  assert.equal(aged.refreshRecommended, true);
  assert.deepEqual(aged.closedKeys, first.closedKeys);
  assert.deepEqual(assessCerviniaRouting(snapshot, graph, NOW), first);
});
