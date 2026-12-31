import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseGudauriStatus } from '../server/gudauriJson';
import { createListedAssessor } from '../src/dev/listedAssessment';
import { ListedDataError, listedReportLife, type ListedPreview, type ListedState } from '../src/dev/listedStatus';
import { listedResort } from '../src/dev/listedResorts';
import { settledReport } from '../src/dev/reportLife';
import type { ResortGraph } from '../src/types/domain';

const GUDAURI = listedResort('gudauri')!;
const graph = JSON.parse(readFileSync(new URL('../public/resorts/gudauri/graph.json', import.meta.url), 'utf8')) as ResortGraph;
const AT = '2026-12-31T08:00:00.000Z'; // noon in Gudauri
const item = (type: 'lift' | 'trail', n: number, extra: object = {}) => ({
  assetId: `id-${type}-${n}`, name: `Name ${n}`, type, liftType: type === 'lift' ? 'chairlift' : '', difficulty: type === 'trail' ? 'medium' : '',
  effectiveStatus: 'OPEN', lastVerifiedAt: '2026-12-31T05:54:35.6152071+00:00',
  operatingFrom: '2026-12-31T06:00:00+00:00', operatingTo: '2026-12-31T13:00:00+00:00', ...extra,
});
const list = (assets: object[], state = 'ready') => JSON.stringify({ state, assets });
const five = [1, 2, 3, 4, 5].map(n => item('lift', n));

test('the Gudauri list keeps the operator IDs and shows hours in local time', () => {
  const report = parseGudauriStatus(list([...five, item('trail', 1, { effectiveStatus: 'CLOSED' }), item('trail', 2, { effectiveStatus: 'DELAYED' }), item('trail', 3, { effectiveStatus: 'NEW' })]), AT);
  assert.equal(report.sourceUpdatedAt, '2026-12-31T05:54:35.615Z');
  assert.deepEqual(report.rows[0], { id: 'lift:id-lift-1', area: 'gudauri', kind: 'lift', name: 'Name 1', category: 'chairlift', status: 'open', hours: '10:00 - 17:00' });
  assert.deepEqual(report.rows.slice(5).map(row => row.status), ['closed', 'preparation', 'unknown']);
});

test('an unfinished or changed list is refused, never shown as open', () => {
  for (const bad of ['<html>', list(five), list([...five, item('trail', 1)], 'loading'), list([...five, item('trail', 1), { name: 'x' }]), list([...five, item('trail', 1), item('trail', 1)])]) {
    assert.throws(() => parseGudauriStatus(bad, AT), ListedDataError);
  }
});

test('after closing time only what was already shut counts as closed', () => {
  const night = { effectiveStatus: 'CLOSED', reason: 'OUTSIDE_OPERATING_HOURS', lastVerifiedAt: '2026-12-31T13:00:00+00:00' };
  const assets = [...five.map(asset => ({ ...asset, ...night })), item('trail', 1, night), item('trail', 2, { ...night, lastVerifiedAt: '2026-12-26T13:00:00+00:00' })];
  const at = (when: string) => parseGudauriStatus(list(assets), when).rows.slice(5).map(row => [row.status, !!row.night]);
  assert.deepEqual(at('2026-12-31T16:00:00.000Z'), [['unknown', true], ['closed', false]]);
  assert.deepEqual(at('2027-01-01T04:00:00.000Z'), [['unknown', true], ['closed', false]]);
  // Nothing opened the whole next day, so by the evening after it these are closures.
  assert.deepEqual(at('2027-01-01T16:00:00.000Z'), [['closed', false], ['closed', false]]);
});

test('a report counts to the next opening in Gudauri, not in the Alps', () => {
  const report = parseGudauriStatus(list([...five, item('trail', 1)]), AT);
  assert.equal(new Date(listedReportLife(report, GUDAURI.timeZone)!.freshUntil).toISOString(), '2027-01-01T06:00:00.000Z');
  // 10:30 there is 07:30 in the Alps.
  const morning = Date.parse('2026-12-31T06:30:00.000Z');
  assert.equal(settledReport(morning, morning + 60_000, GUDAURI.timeZone), true);
  assert.equal(settledReport(morning, morning + 60_000), false);
});

test('every reviewed Gudauri match resolves, and pistes the operator splits close only together', () => {
  const report = (states: Record<string, ListedState>): ListedPreview => ({
    retrievedAt: AT, sourceUpdatedAt: null, rows: GUDAURI.reviewed.map(({ source }) => ({ ...source, hours: null, status: states[source.id] ?? states.rest ?? 'open' })),
  });
  const assess = (states: Record<string, ListedState>) => createListedAssessor(GUDAURI)(report(states), graph, Date.parse(AT) + 60_000);
  const all = assess({ rest: 'closed' });
  assert.deepEqual([all.reason, all.heldItems, all.reviewedItems.length], ['ready', [], 40]);
  assert.deepEqual(['lift', 'piste'].map(kind => GUDAURI.reviewed.filter(entry => entry.source.kind === kind).length), [13, 27]);
  const id = (name: string) => GUDAURI.reviewed.find(entry => entry.source.name === name)!.source.id;
  const names = (states: Record<string, ListedState>) => new Set(graph.edges.filter(edge => assess(states).closedEdgeIds.includes(edge.id)).map(edge => edge.liftName ?? edge.pisteName));
  assert.deepEqual(names({ [id('SADZELE')]: 'closed' }), new Set(['Sadzele']));
  const kobi = GUDAURI.reviewed.filter(entry => entry.source.name === 'KOBI').map(entry => entry.source.id);
  assert.equal(kobi.length, 2);
  assert.deepEqual(names({ [kobi[0]]: 'closed' }), new Set());
  assert.deepEqual(names({ [kobi[0]]: 'closed', [kobi[1]]: 'closed' }), new Set(['Kobi 2']));
  assert.deepEqual(names({ [id('Firni 1')]: 'closed' }), new Set());
  assert.deepEqual(names({ [id('Firni 1')]: 'closed', [id('Firni 2')]: 'closed' }), new Set(['Frini']));
});
