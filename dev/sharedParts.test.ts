import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { GraphEdge, ResortGraph } from '../src/types/domain';
import { sharedOpenParts, type SharedPartItem } from '../src/dev/sharedParts';
import { assessMadonnaRouting } from '../src/dev/madonnaRestrictions';
import { MADONNA_REVIEWED_MAPPINGS } from '../src/dev/madonnaReviewedMappings';
import { madonnaReadingAt, type MadonnaPreview, type MadonnaRow } from '../src/dev/madonnaStatus';
import { closureRows, type ClosableItem } from '../src/routing/closures';
import { terrainPart, type TerrainSelection } from '../src/utils/terrainInspection';

const edge = (id: string, from: string, to: string, name: string, extra: Partial<GraphEdge> = {}): GraphEdge => ({
  id, from, to, kind: 'piste', pisteName: name, color: 'red', lengthM: 300, dropM: -60, srcWayId: 1,
  geometry: [{ lon: 0, lat: 0, ele: 0 }, { lon: 0, lat: 0.001, ele: 0 }], ...extra,
} as GraphEdge);
const lift = (id: string, from: string, to: string) => edge(id, from, to, '', { kind: 'lift', liftName: id, pisteName: undefined });
const graph = (edges: GraphEdge[]) => ({ resortId: 'fixture', nodes: [], edges }) as unknown as ResortGraph;
const item = (sourceId: string, edgeIds: string[], state: 'open' | 'closed' | 'unknown' | 'noted'): SharedPartItem => ({
  sourceId, kind: 'piste', edgeIds, open: state === 'open', blanket: state === 'closed',
});
const parts = (g: ResortGraph, items: SharedPartItem[], closed: string[]) => Object.fromEntries(sharedOpenParts(g, items, new Set(closed)));

// Long runs top to village. Short leaves it, and Low joins it further down.
const BASE = [lift('up', 'base', 'top'), edge('l1', 'top', 'a', 'Long'), edge('l2', 'a', 'b', 'Long'), edge('l3', 'b', 'base', 'Long'),
  edge('s', 'a', 'c', 'Short'), edge('w', 'c', 'b', 'Low')];
const LONG = ['l1', 'l2', 'l3'];

test('a closed piste keeps the parts that open pistes need as their only way in and out', () => {
  const g = graph(BASE);
  assert.deepEqual(parts(g, [item('long', LONG, 'closed'), item('short', ['s'], 'open'), item('low', ['w'], 'open')], LONG), { long: ['l1', 'l3'] });
  // An unknown neighbour, or a note about the closure, is no evidence.
  assert.deepEqual(parts(g, [item('long', LONG, 'closed'), item('short', ['s'], 'unknown'), item('low', ['w'], 'unknown')], LONG), {});
  assert.deepEqual(parts(g, [item('long', LONG, 'noted'), item('short', ['s'], 'open'), item('low', ['w'], 'open')], LONG), {});
});

test('another way that is not closed leaves the report as it is', () => {
  const g = graph([...BASE, lift('side', 'x', 'a'), edge('o', 'b', 'y', 'Other')]);
  assert.deepEqual(parts(g, [item('long', LONG, 'closed'), item('short', ['s'], 'open'), item('low', ['w'], 'open')], LONG), {});
});

test('a way that would reopen a whole closed piste is not the answer', () => {
  // Low can be reached by the end of Long, or by all of Rival. Only the first still agrees with the report.
  const g = graph([lift('up', 'base', 'top'), edge('m', 'top', 'a', 'Main'), edge('n', 'top', 'j', 'Rival'),
    edge('l1', 'top', 'a', 'Long'), edge('l2', 'a', 'j', 'Long'), edge('l3', 'j', 'base', 'Long'), edge('w', 'j', 'base', 'Low'), edge('x', 'a', 'base', 'Exit')]);
  const items = [item('main', ['m'], 'open'), item('rival', ['n'], 'closed'), item('long', LONG, 'closed'), item('low', ['w'], 'open')];
  assert.deepEqual(parts(g, items, [...LONG, 'n']), { long: ['l2'] });
  // Two ways that both fit: nothing they share, nothing inferred.
  const fair = graph([...g.edges, edge('n2', 'j', 'z', 'Rival')]);
  assert.deepEqual(parts(fair, [items[0], item('rival', ['n', 'n2'], 'closed'), items[2], items[3]], [...LONG, 'n', 'n2']), {});
});

test('an app-made link is a way through, never proof that somewhere is open', () => {
  const link = edge('k', 'c2', 'b', '', { kind: 'connector', synthetic: true, pisteName: undefined, srcWayId: undefined });
  const g = graph([...BASE.filter(e => e.id !== 'w'), edge('w', 'c', 'c2', 'Low'), link]);
  assert.deepEqual(parts(g, [item('long', LONG, 'closed'), item('low', ['w'], 'open')], LONG), { long: ['l3'] });
});

const shipped: ResortGraph = JSON.parse(readFileSync(new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8'));
const FETCHED = '2026-12-29T19:00:00.000Z';
const row = (ref: string, status: 'Aperto' | 'Chiuso', note?: string): MadonnaRow => {
  const source = MADONNA_REVIEWED_MAPPINGS.flatMap(mapping => [...mapping.rows]).find(r => r.kind === 'piste' && r.ref === ref)!;
  return { ...source, id: JSON.stringify([source.kind, source.sourceId]), rawStatus: status, rawCode: status === 'Aperto' ? '1' : '0',
    hours: null, period: null, lengthM: null, dropM: null, ...(note && { note }) };
};
const closedAt = (rows: MadonnaRow[], at = FETCHED, refs: string[] = [], fetched = FETCHED) => {
  const report: MadonnaPreview = { version: 1, sourceUpdatedAt: null, fetchedAt: fetched, pageFetchedAt: { lifts: fetched, pistes: fetched }, items: rows };
  const result = assessMadonnaRouting(report, shipped, Date.parse(at));
  return result.closedEdgeIds.filter(id => !refs.length || refs.includes(shipped.edges.find(e => e.id === id)?.pisteRef ?? ''));
};

test('Madonna 45 closed with 46, 47 and 48 open shuts only its middle', () => {
  assert.deepEqual(closedAt([row('45', 'Chiuso'), row('46', 'Aperto'), row('47', 'Aperto'), row('48', 'Aperto')]), ['e177']);
  assert.deepEqual(closedAt([row('45', 'Aperto', 'aperto solo il tratto finale'), row('46', 'Aperto'), row('47', 'Aperto'), row('48', 'Aperto')]), ['e177']);
  assert.deepEqual(closedAt([row('45', 'Chiuso'), row('46', 'Chiuso'), row('47', 'Chiuso'), row('48', 'Chiuso')], FETCHED, ['45']), ['e175', 'e176', 'e177', 'e178']);
});

test('Madonna 94 open with 89 and 90 closed needs only the piece of 89 above it', () => {
  const others = [row('88', 'Aperto'), row('94', 'Aperto')];
  const shut = closedAt([row('89', 'Chiuso'), row('90', 'Chiuso'), ...others]);
  assert(!shut.includes('e347'));
  for (const id of ['e348', 'e404', 'e405', 'bi0', 'bi1']) assert(shut.includes(id), id);
  // With 90 open there are two possible ways, so nothing is guessed.
  assert(closedAt([row('89', 'Chiuso'), row('90', 'Aperto'), ...others]).includes('e347'));
});

test('a dated training note closes a piste only during its hours', () => {
  const state = (note: string, at: string, fetched = FETCHED) => madonnaReadingAt(row('89', 'Aperto', note), Date.parse(at), fetched).state;
  const lower = '30/12 7.30-13.30 PARTE BASSA CHIUSA PER ALLENAMENTO';
  assert.equal(state(lower, FETCHED), 'open');
  assert.equal(state(lower, '2026-12-30T06:30:00Z'), 'partial');
  assert.equal(state(lower, '2026-12-30T12:30:00Z'), 'open');
  // No hours means all day, in resort time.
  const day = '30/12 CHIUSA PER ALLENAMENTO';
  for (const [at, expected] of [[FETCHED, 'open'], ['2026-12-29T23:30:00Z', 'closed'], ['2026-12-30T22:00:00Z', 'closed'], ['2026-12-30T23:30:00Z', 'open']] as const) {
    assert.equal(state(day, at), expected, at);
  }
  // A note read on New Year's Eve can mean January.
  assert.equal(state('1/1 8.00-11.00 CHIUSA PER ALLENAMENTO', '2027-01-01T08:00:00Z', '2026-12-31T19:00:00.000Z'), 'closed');
  assert.equal(state('PARTE BASSA CHIUSA', FETCHED), 'partial');
  const morning = closedAt([row('89', 'Aperto', lower), row('88', 'Aperto'), row('94', 'Aperto')], '2026-12-30T07:00:00Z', [], '2026-12-30T06:59:00.000Z');
  assert.deepEqual(morning, ['e348', 'e404', 'e405']);
  assert.deepEqual(closedAt([row('89', 'Aperto', lower), row('88', 'Aperto'), row('94', 'Aperto')]), []);
});

test('the tapped part of a piste ends where something else meets it, and is one row in the list', () => {
  const twin = edge('t', 'b', 'a', 'Long', { kind: 'connector' });
  const edges = [...BASE, twin];
  const group = edges.filter(e => LONG.includes(e.id));
  const selection = (id: string) => ({ key: 'piste:Long', edge: edges.find(e => e.id === id)!, edges: group, line: group }) as TerrainSelection;
  assert.deepEqual(terrainPart(edges, selection('l2')), { ids: ['l2', 't'], lengthM: 300 });
  // Without the pistes that join it, the whole piste is one part and there is nothing to choose.
  assert.equal(terrainPart(group, selection('l2')), undefined);
  const long: ClosableItem = { key: 'piste:Long', kind: 'piste', label: 'Long' };
  assert.deepEqual(closureRows(['lift:up', 'edge:l2', 'edge:t', 'edge:gone'], new Map([['edge:l2', long], ['edge:t', long]])), [
    { key: 'lift:up', keys: ['lift:up'] }, { key: 'edge:l2', keys: ['edge:l2', 'edge:t'], part: long }, { key: 'edge:gone', keys: ['edge:gone'] },
  ]);
});
