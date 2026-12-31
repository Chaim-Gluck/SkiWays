import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ResortGraph } from '../src/types/domain.ts';
import { SELLA_REVIEWED } from '../src/dev/sellaReviewed.ts';
import { assessSellaRouting, SELLA_ROUTING_SOURCE_ID } from '../src/dev/sellaRestrictions.ts';
import type { SellaPreview, SellaRow } from '../src/dev/sellaStatus.ts';
import { trialDecision, trialOpenEvidence } from '../src/dev/statusTrial.ts';
import { mergeCurrentClosures } from '../src/routing/closurePolicy.ts';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { closedGeometries, resolveClosedEdgeIds } from '../src/routing/closures';
import { findLongestRuns, planRoutes, routeForEdges, routeForNavigation } from '../src/routing/plan';
import { closedRemainingEdges } from '../src/routing/routeAvailability';
import { planIconicRoute } from '../src/routing/iconicRoute';
import type { IconicRouteOverview } from '../src/data/iconicRoutes';

const graph: ResortGraph = JSON.parse(readFileSync(new URL('../public/resorts/sella-ronda/graph.json', import.meta.url), 'utf8'));
const retrieved = '2026-12-28T12:00:00.000Z';
const now = Date.parse(retrieved);
const review = (suffix: string, status: SellaRow['status'] = 'closed'): SellaRow => {
  const entry = SELLA_REVIEWED.find(row => row.source.id.endsWith(`:${suffix}`));
  assert(entry, suffix);
  return { ...entry.source, status, recordChangedAt: null, hours: null };
};
const report = (rows: SellaRow[], retrievedAt = retrieved): SellaPreview => ({ retrievedAt, rows, omitted: 0 });
const resolve = (rows: SellaRow[], terrain = graph) => assessSellaRouting(report(rows), terrain, now);

test('all reviewed extents resolve, and only records for the same terrain share edges', () => {
  const rows = SELLA_REVIEWED.map(entry => ({ ...entry.source, status: 'closed' as const, recordChangedAt: null, hours: null }));
  assert.equal(new Set(rows.map(row => row.id)).size, rows.length);
  const summary = resolve(rows);
  assert.equal(summary.reason, 'ready');
  assert.deepEqual(summary.heldItems, []);
  const count = (kind: SellaRow['kind']) => Object.fromEntries(['3/3', '4/4a', '4/4b', '5/5a', '6/6a']
    .map(sector => [sector, rows.filter(row => row.kind === kind && row.sector === sector).length]));
  assert.deepEqual(count('lift'), { '3/3': 46, '4/4a': 53, '4/4b': 20, '5/5a': 36, '6/6a': 22 });
  assert.deepEqual(count('slope'), { '3/3': 85, '4/4a': 104, '4/4b': 58, '5/5a': 44, '6/6a': 36 });
  const byEdge = new Map(graph.edges.map(edge => [edge.id, edge]));
  const owners = new Map<string, string>();
  for (const item of summary.reviewedItems) {
    const entry = SELLA_REVIEWED.find(entry => entry.source.id === item.sourceId)!;
    const terrain = [item.sourceId, ...entry.peers ?? []].sort().join();
    const outlines = new Set(entry.outlines?.map(outline => outline.id));
    for (const id of item.edgeIds) {
      assert.equal(owners.get(id) ?? terrain, terrain, `${id} ${item.name}`);
      owners.set(id, terrain);
      const edge = byEdge.get(id)!;
      assert(!edge.synthetic && !edge.custom && !edge.offPiste);
      assert(outlines.has(edge.srcWayId!) || (!edge.area && !edge.skeletonArm && !edge.spineDuplicate), id);
    }
  }
  assert.deepEqual(summary.closedKeys, [...owners.keys()].sort().map(id => `edge:${id}`));
});

test('peer declarations are mutual and point at identical terrain', () => {
  const entries = new Map(SELLA_REVIEWED.map(entry => [entry.source.id, entry]));
  for (const entry of SELLA_REVIEWED) for (const id of entry.peers ?? []) {
    const peer = entries.get(id);
    assert(peer, id);
    assert(peer.peers?.includes(entry.source.id), id);
    assert.deepEqual(peer.feature, entry.feature);
  }
});

test('a run listed by two areas closes only when both records agree', () => {
  const fassa = review('5_216060'), gardena = review('4_2670568');
  const salei = graph.edges.filter(edge => edge.srcWayId === 49068272).map(edge => edge.id).sort();
  assert.deepEqual(resolve([fassa, gardena]).closedEdgeIds, salei);
  for (const rows of [[fassa, { ...gardena, status: 'open' as const }], [fassa, { ...gardena, status: 'unknown' as const }],
    [fassa], [fassa, { ...gardena, name: 'Renamed' }]]) {
    const result = resolve(rows);
    assert.deepEqual(result.closedEdgeIds, []);
    assert.deepEqual([...trialOpenEvidence(result, true).open], []);
    assert(result.heldItems.some(item => item.sourceId === fassa.id && item.reason === 'peers-disagree'));
  }
});

test('lifts whose names and numbers cross apply only when the pair agrees', () => {
  const [one, two] = [review('6_520'), review('6_517')];
  const both = graph.edges.filter(edge => edge.liftWayId === 20812392 || edge.liftWayId === 20812393).map(edge => edge.id).sort();
  assert.deepEqual(resolve([one, two]).closedEdgeIds, both);
  assert.deepEqual(resolve([one, { ...two, status: 'open' }]).closedEdgeIds, []);
});

test('one service over several mapped ways closes completely, including unkeyed reverse track', () => {
  const stages = resolve([review('6_530')]);
  assert.deepEqual(new Set(stages.closedEdgeIds.map(id => graph.edges.find(edge => edge.id === id)!.liftWayId)),
    new Set([28461156, 32548266]));
  const funicular = graph.edges.filter(edge => /Funicolare Rasciesa/.test(edge.liftName ?? '')).map(edge => edge.id).sort();
  assert.deepEqual(resolve([review('4_363')]).closedEdgeIds, funicular);
  const tunnel = graph.edges.filter(edge => /Gardena Ronda Express/.test(edge.liftName ?? ''));
  assert(tunnel.some(edge => edge.liftWayId === undefined));
  assert.deepEqual(resolve([review('4_358')]).closedEdgeIds, tunnel.map(edge => edge.id).sort());
  const extended = { ...graph, edges: [...graph.edges, { ...tunnel.find(edge => edge.liftWayId)!, id: 'new-stage', liftWayId: 1 }] };
  assert.deepEqual(resolve([review('4_358')], extended).heldItems.map(item => item.reason), ['graph-changed']);
});

test('parallel lifts sharing both stations keep separate statuses', () => {
  const result = resolve([review('4_384'), review('4_385', 'open')]);
  const idsFor = (way: number) => graph.edges.filter(edge => edge.liftWayId === way).map(edge => edge.id).sort();
  assert.deepEqual(result.closedEdgeIds, idsFor(52330698));
  assert.deepEqual([...trialOpenEvidence(result, true).open].sort(), idsFor(52330699));
});

test('a closure covers the run\'s own area outline but not a neighbouring piece with the same label', () => {
  const closed = resolve([review('3_215765')]).closedEdgeIds.map(id => graph.edges.find(edge => edge.id === id)!);
  assert(closed.some(edge => edge.skeletonArm && edge.srcWayId === 1221501987));
  const upper = resolve([review('4_216114')]).closedEdgeIds.map(id => graph.edges.find(edge => edge.id === id)!.srcWayId);
  assert.deepEqual([...new Set(upper)], [32558799]);
  const stray = { ...graph, edges: graph.edges.map(edge => edge.srcWayId === 1221501987
    ? { ...edge, pisteName: 'Relabelled' } : edge) };
  assert.deepEqual(resolve([review('3_215765')], stray).heldItems.map(item => item.reason), ['graph-changed']);
});

test('separate piste records never inherit a closure from a sibling sharing both terminals', () => {
  const first = review('5_216063'), second = review('5_216064', 'open');
  const other = { ...review('5_216072'), status: 'unknown' as const };
  const result = resolve([first, second, other]);
  const idsFor = (way: number) => graph.edges.filter(edge => edge.srcWayId === way).map(edge => edge.id).sort();
  assert.deepEqual(result.closedEdgeIds, idsFor(84653319));
  assert.deepEqual([...trialOpenEvidence(result, true).open].sort(), idsFor(331371635));
  assert.deepEqual(resolve([first]).closedEdgeIds, result.closedEdgeIds);
  assert(!resolve([first]).reviewedItems.some(item => item.sourceId === second.id));
});

test('Borest closes both signed lift directions while Arabba Fly stays open', () => {
  const spans = graph.edges.filter(edge => edge.liftWayId === 321146973);
  const signed: { routes: { id: string; routing: { liftWays?: number[] } }[] } = JSON.parse(
    readFileSync(new URL('../public/resorts/sella-ronda/iconic-routes.json', import.meta.url), 'utf8'),
  );
  const directions = new Map(signed.routes.map(route => [route.id, route.routing.liftWays]));
  assert(directions.get('sellaronda-clockwise')?.includes(-321146973));
  assert(directions.get('sellaronda-counterclockwise')?.includes(321146973));
  assert.deepEqual(spans.map(edge => Boolean(edge.isDownload)).sort(), [false, true]);
  const arabbaFly = review('6_6495742', 'open');
  const result = resolve([review('3_316'), arabbaFly]);
  assert.deepEqual(result.closedEdgeIds, spans.map(edge => edge.id).sort());
  assert.deepEqual(result.heldItems, []);
});

test('the two Bamby chairs can report opposite status without sharing edges', () => {
  const altaBadia = review('3_330');
  const alpeDiSiusi = review('4_435', 'open');
  assert.equal(altaBadia.name, alpeDiSiusi.name);
  const result = resolve([altaBadia, alpeDiSiusi]);
  const idsFor = (way: number) => graph.edges.filter(edge => edge.liftWayId === way).map(edge => edge.id).sort();
  assert.deepEqual(result.closedEdgeIds, idsFor(20923544));
  assert.deepEqual([...trialOpenEvidence(result, true).open].sort(), idsFor(41876003));
});

test('unreviewed, conflicting and changed source rows do not create closures or open evidence', () => {
  const unreviewed: SellaRow = {
    id: 'urn:odhactivitypoi:dss:lift:4_28366637', sector: '4/4a', kind: 'lift', name: 'Piz Seteur 2',
    ref: '46', status: 'closed', recordChangedAt: null, hours: null,
  };
  const signed = review('4_185959');
  const conflict = review('4_397');
  const result = resolve([unreviewed, { ...signed, ref: 'wrong' }, conflict, { ...conflict, status: 'open' }]);
  assert.deepEqual(result.heldItems, [
    { sourceId: unreviewed.id, reason: 'not-reviewed' },
    { sourceId: signed.id, reason: 'source-changed' },
    { sourceId: conflict.id, reason: 'conflict' },
  ]);
  assert.deepEqual(result.closedKeys, []);
  assert.deepEqual([...trialOpenEvidence(result, true).open], []);
});

test('closure scope survives a mapped way split, but rejects missing geometry and ignores synthetic lookalikes', () => {
  const row = review('5_216072');
  const edge = graph.edges.find(edge => edge.srcWayId === 904657336)!;
  const middle = edge.geometry[Math.floor(edge.geometry.length / 2)];
  assert(edge.geometry.length >= 3);
  const cut = edge.geometry.indexOf(middle);
  const split: ResortGraph = {
    ...graph, nodes: [...graph.nodes, { id: 'test-cut', kind: 'junction', point: middle }],
    edges: graph.edges.filter(item => item !== edge).concat([
      { ...edge, id: 'first', to: 'test-cut', geometry: edge.geometry.slice(0, cut + 1) },
      { ...edge, id: 'last', from: 'test-cut', geometry: edge.geometry.slice(cut) },
      { ...edge, id: 'lookalike', synthetic: true, srcWayId: undefined },
    ]),
  };
  assert.deepEqual(resolve([row], split).closedEdgeIds, ['first', 'last']);
  const damaged = { ...split, edges: split.edges.filter(item => item.id !== 'last') };
  assert.deepEqual(resolve([row], damaged).heldItems, [{ sourceId: row.id, reason: 'graph-changed' }]);
  assert.deepEqual(resolve([row], damaged).closedEdgeIds, []);
});

test('removing a reviewed lift direction or reusing a way ID on different geometry fails closed', () => {
  const row = review('5_450');
  const download = graph.edges.find(edge => edge.liftWayId === 4702282 && edge.isDownload)!;
  assert(download);
  const missing = { ...graph, edges: graph.edges.filter(edge => edge !== download) };
  assert.deepEqual(resolve([row], missing).closedEdgeIds, []);
  const moved = {
    ...graph,
    edges: graph.edges.map(edge => edge.liftWayId === 4702282
      ? { ...edge, geometry: edge.geometry.map(point => ({ ...point, lon: point.lon + 0.003 })) } : edge),
  };
  assert.deepEqual(resolve([row], moved).heldItems, [{ sourceId: row.id, reason: 'graph-changed' }]);
});

test('Ski-day observation ignores record modification time and remains distinct from operator time', () => {
  const row = { ...review('4_185959'), recordChangedAt: '2026-10-02T10:00:00.000Z' };
  const value = report([row]);
  const assessment = assessSellaRouting(value, graph, now + 20 * 60_000 + 1);
  assert.equal(assessment.sourceAt, null);
  assert.equal(assessment.fetchedAt, now);
  assert.equal(assessment.validUntil, Date.parse('2026-12-30T07:30:00.000Z'));
  assert.deepEqual(assessSellaRouting(value, graph, Date.parse('2026-12-28T23:30:00Z')).closedKeys, assessment.closedKeys);
  assert(assessment.refreshRecommended);
  assert(assessment.closedKeys.length > 0);
  assert.equal(assessSellaRouting(value, graph, now - 1).reason, 'future-time');
  assert.equal(assessSellaRouting(report([row], '2026-12-29T00:00:00Z'), graph, now).reason, 'invalid-time');
  assert.equal(assessSellaRouting(value, graph, assessment.validUntil!).reason, 'different-day');
  assert.deepEqual(assessSellaRouting(value, graph, assessment.validUntil!).closedKeys, []);
  assert.equal(assessSellaRouting(value, { ...graph, resortId: 'other' }, now).reason, 'no-graph');
});

test('the shared decision and manual merge apply the resolver only to opted-in Now routes', () => {
  const assessment = resolve([review('5_450')]);
  const presentation = {
    sourceId: SELLA_ROUTING_SOURCE_ID, reasonKey: (reason: string) => reason, appliedKey: () => 'applied',
    navKey: () => 'nav', noReviewedKey: 'none', unverifiedKey: 'unverified',
  };
  const active = trialDecision(assessment, true, 'now', now, presentation);
  assert(active.applied);
  assert.deepEqual(active.keys, assessment.closedKeys);
  assert.deepEqual(trialDecision(assessment, true, 'arrive_by', now, presentation).keys, []);
  assert.deepEqual(trialDecision(assessment, false, 'now', now, presentation).keys, []);
  const manual = ['lift:Manually closed'];
  const reported = { keys: active.keys, enabled: true, eligible: active.applied, validUntil: assessment.validUntil };
  assert.deepEqual(mergeCurrentClosures(manual, reported, 'now', now), [...manual, ...active.keys]);
  assert.deepEqual(mergeCurrentClosures(manual, reported, 'arrive_by', now), manual);
  assert.deepEqual(mergeCurrentClosures(manual, reported, 'now', assessment.validUntil!), manual);
});

test('Sella operator closures reach route search, longest, and navigation through the common closure keys', () => {
  const assessment = resolve([review('5_450'), review('5_216063')]);
  const blocked = resolveClosedEdgeIds(graph, assessment.closedKeys);
  const lift = graph.edges.find(edge => blocked.has(edge.id) && edge.kind === 'lift' && !edge.isDownload);
  const piste = graph.edges.find(edge => blocked.has(edge.id) && edge.kind === 'piste');
  assert(lift && piste);
  const at = new Date(now);
  for (const edge of [lift, piste]) {
    const offline = routeForEdges(graph, DEFAULT_PREFERENCES, [edge], 'available', [], at);
    assert(offline, edge.id);
    assert.equal(routeForNavigation(graph, DEFAULT_PREFERENCES, offline, assessment.closedKeys, at), null);
    assert.deepEqual(closedRemainingEdges(offline, blocked), [edge.id]);
    const found = planRoutes(graph, {
      resortId: graph.resortId, fromNodeId: edge.from, toNodeId: edge.to,
      timing: { mode: 'now' }, prefs: DEFAULT_PREFERENCES, closedKeys: [...assessment.closedKeys],
    }, at);
    assert(found.routes.every(route => route.legs.every(leg => !blocked.has(leg.edgeId))));
  }
  const longest = findLongestRuns(graph, DEFAULT_PREFERENCES, 3, assessment.closedKeys);
  assert(longest.length > 0);
  assert(longest.every(run => run.edges.every(edge => !blocked.has(edge.id))));
});

test('the clockwise Sellaronda uses the open Frara run when its variant is reported closed', () => {
  const { routes }: { routes: IconicRouteOverview[] } = JSON.parse(
    readFileSync(new URL('../public/resorts/sella-ronda/iconic-routes.json', import.meta.url), 'utf8'),
  );
  const loop = routes.find(route => route.id === 'sellaronda-clockwise')!;
  const entry = loop.routing!.entryNodes[0];
  const plan = (rows: SellaRow[]) => planIconicRoute(graph, loop, entry, entry, DEFAULT_PREFERENCES,
    [...resolve(rows).closedKeys], new Date('2026-12-28T08:00:00Z')).routes;
  const ways = new Map(graph.edges.map(edge => [edge.id, edge.srcWayId]));
  const [detour] = plan([review('3_215741'), review('3_215720', 'open')]);
  assert(detour);
  assert(detour.legs.some(leg => ways.get(leg.edgeId) === 32200060));
  assert(detour.legs.every(leg => ways.get(leg.edgeId) !== 32200059));
  assert.deepEqual(plan([review('3_215741'), review('3_215720')]), []);
});

test('the map marks a closure except where another open run uses the same ground', () => {
  const overlay = (rows: SellaRow[], manualKeys: string[] = []) => {
    const { closedKeys, reviewedItems } = resolve(rows);
    return closedGeometries(graph, [...closedKeys, ...manualKeys], {
      manualKeys,
      reportedOpenEdgeIds: new Set(reviewedItems.filter(item => item.canShowSharedOpen).flatMap(item => item.edgeIds)),
      shareableClosedEdgeIds: new Set(reviewedItems.filter(item => item.canShareClosureOverlay).flatMap(item => item.edgeIds)),
    }).map(line => JSON.stringify(line));
  };
  const shared = JSON.stringify(graph.edges.find(edge => edge.id === 'e1760')!.geometry.map(p => [p.lon, p.lat]));
  const closed = review('4_216149'), other = review('4_216151', 'open');
  assert(resolve([closed, other]).closedEdgeIds.includes('e1760'), 'the closed run itself must stay closed for routing');
  assert(overlay([closed, other]).length > 0);
  assert(!overlay([closed, other]).includes(shared));
  assert(overlay([closed]).includes(shared));
  assert(overlay([closed, { ...other, status: 'unknown' }]).includes(shared));
  assert(overlay([closed, other], ['edge:e1760']).includes(shared));
});