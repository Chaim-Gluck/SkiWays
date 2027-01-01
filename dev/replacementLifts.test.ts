import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { createListedAssessor } from '../src/dev/listedAssessment';
import { listedResort } from '../src/dev/listedResorts';
import type { ListedPreview, ListedRow } from '../src/dev/listedStatus';
import { trialOpenEvidence } from '../src/dev/statusTrial';
import { edgeCost } from '../src/routing/cost';
import { reportedLiftHours, withRunningReplacements } from '../src/routing/liftClosing';
import { planRoutes } from '../src/routing/plan';
import type { ResortGraph } from '../src/types/domain';

const load = (id: string) => JSON.parse(readFileSync(new URL(`../public/resorts/${id}/graph.json`, import.meta.url), 'utf8')) as ResortGraph;
const graph = load('cervinia-zermatt');
const ZERMATT = listedResort('cervinia-zermatt')!;
const AT = '2027-01-01T11:00:00.000Z';
const OLD = [22338264, 22337638, 22341540];
const old = graph.edges.filter(edge => OLD.includes(edge.liftWayId ?? 0));
const node = (name: string) => graph.points.find(point => point.name.startsWith(name))!.nodeId;
const ways = (map: ResortGraph, from: string, to: string, closedKeys: readonly string[] = []) => planRoutes(map, {
  resortId: graph.resortId, fromNodeId: node(from), toNodeId: node(to), timing: { mode: 'now' }, closedKeys: [...closedKeys],
  prefs: { ...DEFAULT_PREFERENCES, maxDifficulty: 'black', routeType: 'fastest' },
}, new Date(AT)).routes.map(route => new Set(route.legs.map(leg => graph.edges.find(edge => edge.id === leg.edgeId)?.liftWayId)));
const row = (id: string, name: string, status: ListedRow['status'], area = 'glacier'): ListedRow => ({ id, area, kind: 'lift', name, category: null, status, hours: '08:30 - 16:50' });
const assess = (extra: ListedRow[], shut: string[] = []) => {
  const report: ListedPreview = { retrievedAt: AT, sourceUpdatedAt: null,
    rows: [...ZERMATT.reviewed.map(({ source }): ListedRow => ({ ...source, hours: null, status: shut.includes(source.name) ? 'closed' : 'open' })), ...extra] };
  return createListedAssessor(ZERMATT)(report, graph, Date.parse(AT) + 60_000);
};
const today = (extra: ListedRow[]) => withRunningReplacements(graph, trialOpenEvidence(assess(extra), true).open);

test('only the three old Zermatt cable cars are marked as replacements, both ways', () => {
  assert.equal(old.length, 6);
  assert(old.every(edge => edge.replacementOnly));
  for (const id of readdirSync(new URL('../public/resorts/', import.meta.url)).filter(name => !name.includes('.'))) {
    const marked = load(id).edges.filter(edge => edge.replacementOnly).length;
    assert.equal(marked, id === 'cervinia-zermatt' ? 6 : 0, id);
  }
});

test('routes use the newer lifts instead, and nobody is sent up when those are closed', () => {
  for (const [from, to] of [['Matterhorn Express (bottom)', 'Cretaz (bottom)'], ['Zermatt - Furi (bottom)', 'Matterhorn Glacier Ride II (top)'], ['Cretaz (bottom)', 'Matterhorn Express (bottom)']]) {
    const found = ways(graph, from, to);
    assert(found.length, `${from} ${to}`);
    assert(found.every(used => OLD.every(way => !used.has(way))), `${from} ${to}`);
  }
  const shut = assess([], ['Furi - Schwarzsee', 'Schwarzsee - Furgg', 'Furgg - Trockener Steg', 'Matterhorn Glacier Ride I', 'Matterhorn Glacier Ride II']).closedKeys;
  assert.equal(ways(graph, 'Matterhorn Express (bottom)', 'Matterhorn Glacier Ride II (top)', shut).length, 0);
});

test('a replacement the report lists as open is used, with its hours', () => {
  const running = [row('lift:1', 'Zermatt - Furi', 'open'), row('lift:2', 'Furi \u2013 Trockener Steg', 'open')];
  const result = assess(running);
  assert.deepEqual(result.reviewedItems.filter(item => ['lift:1', 'lift:2'].includes(item.sourceId)).map(item => [item.state, item.edgeIds.length]), [['open', 2], ['open', 2]]);
  const map = today(running);
  assert.deepEqual(new Set(map.edges.filter(edge => edge.replacementOnly).map(edge => edge.liftWayId)), new Set([22341540]));
  assert(old.filter(edge => edge.liftWayId === 22337638).every(edge => reportedLiftHours(result.reviewedItems).get(edge.id)?.closeMin === 16 * 60 + 50));
  const shut = assess(running, ['Zermatt - Furi (Matterhorn-Express)', 'Furi - Schwarzsee', 'Schwarzsee - Furgg', 'Furgg - Trockener Steg']).closedKeys;
  assert(ways(map, 'Matterhorn Express (bottom)', 'Trockener Steg - Klein Matterhorn Glacier Ride (top)', shut).some(used => used.has(22337638)));
});

test('a closed, unclear, doubled or differently placed row never starts a replacement', () => {
  for (const rows of [[row('lift:1', 'Zermatt - Furi', 'closed')], [row('lift:1', 'Zermatt - Furi', 'unknown')], [row('lift:1', 'Zermatt - Furi', 'preparation')],
    [row('lift:1', 'Zermatt - Furi', 'open'), row('lift:2', 'Zermatt - Furi', 'open')], [row('lift:1', 'Zermatt - Furi', 'open', 'rothorn')], [row('lift:1', 'Zermatt - Furi old', 'open')]]) {
    assert.equal(today(rows), graph);
  }
  // The Matterhorn Express stage with a similar name keeps its own row.
  assert(ZERMATT.reviewed.some(({ source }) => source.name === 'Zermatt - Furi (Matterhorn-Express)'));
});

test('someone already riding a replacement is carried to the top', () => {
  const [edge] = old.filter(item => !item.isDownload);
  assert.equal(edgeCost(edge, DEFAULT_PREFERENCES, new Date(AT)).allowed, false);
  assert.equal(edgeCost({ ...edge, id: 'part', routeStartParentId: edge.id }, DEFAULT_PREFERENCES, new Date(AT)).allowed, true);
});
