import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { auditGraph } from '../pipeline/_phantoms.ts';
import type { GraphEdge, Preferences, ResortGraph } from '../src/types/domain.ts';
import { buildEffectiveGraph } from '../src/routing/customGraph.ts';
import {
  assessMadonnaObservation, madonnaReading, readMadonnaPreview, retainMissingMadonnaRows,
  type MadonnaPreview, type MadonnaRow,
} from '../src/dev/madonnaStatus.ts';
import {
  MADONNA_REVIEWED_MAPPINGS, MADONNA_REVIEW_HOLDS, type MadonnaSourceIdentity,
} from '../src/dev/madonnaReviewedMappings.ts';
import { assessMadonnaRouting, type MadonnaReviewHold } from '../src/dev/madonnaRestrictions.ts';
import { reviewedLocalResort } from '../src/dev/reviewedLocalResort.ts';
import { edgeCost } from '../src/routing/cost.ts';
import { mergeCurrentClosures } from '../src/routing/closurePolicy.ts';
import { closedGeometries, resolveClosedEdgeIds } from '../src/routing/closures.ts';
import { planRoutes, routeForEdges } from '../src/routing/plan.ts';
import { trialOpenEvidence } from '../src/dev/statusTrial.ts';
import { DEFAULT_PREFERENCES } from '../src/config/defaults.ts';
import type { GeoFeatureCollection } from '../src/data/resortData.ts';

const raw: ResortGraph = JSON.parse(readFileSync(
  new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8',
));
const geo: GeoFeatureCollection = JSON.parse(readFileSync(
  new URL('../public/resorts/madonna-di-campiglio/geo.json', import.meta.url), 'utf8',
));
const [shipped, localGeo] = reviewedLocalResort(raw, geo);
const NOW = Date.parse('2026-11-18T10:10:00.000Z');
const LIFTS_AT = '2026-11-18T10:04:00.541Z';
const PISTES_AT = '2026-11-18T10:04:00.772Z';
const identities: readonly MadonnaSourceIdentity[] = [
  ...MADONNA_REVIEWED_MAPPINGS.flatMap(mapping => mapping.rows), ...MADONNA_REVIEW_HOLDS,
];

// Captured identities, SYNTHETIC readings. These fixtures claim no observed open-state transitions.
function row(sourceId: string, changes: Partial<MadonnaRow> = {}): MadonnaRow {
  const identity = identities.find(item => item.sourceId === sourceId);
  assert(identity, `Missing fixture identity ${sourceId}`);
  const { kind, area, ref, name, sourceType } = identity;
  return {
    id: JSON.stringify([kind, sourceId]), sourceId, kind, area, ref, name, sourceType,
    rawStatus: 'Chiuso', rawCode: '0', hours: null, period: null, lengthM: null, dropM: null,
    ...changes,
  };
}

function report(items = identities.map(item => row(item.sourceId)), lifts = LIFTS_AT, pistes = PISTES_AT): MadonnaPreview {
  return {
    version: 1, sourceUpdatedAt: null, fetchedAt: [lifts, pistes].sort()[1],
    pageFetchedAt: { lifts, pistes }, items,
  };
}

function only(sourceId: string, graph = shipped) {
  return assessMadonnaRouting(report([row(sourceId)]), graph, NOW);
}

function held(sourceId: string, graph: ResortGraph, reason: MadonnaReviewHold = 'graph-changed') {
  const result = only(sourceId, graph);
  assert.deepEqual(result.closedKeys, []);
  assert.equal(result.reviewedItems.length, 0);
  assert.deepEqual(result.heldItems, [{ sourceId: row(sourceId).id, reason }]);
}

function members(sourceId: string, graph = shipped): GraphEdge[] {
  const item = only(sourceId, graph).reviewedItems[0];
  assert(item, `Unresolved fixture ${sourceId}`);
  return item.edgeIds.map(id => {
    const edge = graph.edges.find(edge => edge.id === id);
    assert(edge);
    return edge;
  });
}

test('explicit review accounts for all 169 rows without overlapping closure edges', () => {
  const snapshot = report();
  assert.deepEqual(readMadonnaPreview(snapshot), snapshot);
  assert.equal(snapshot.items.length, 169);
  assert.equal(new Set(snapshot.items.map(item => item.id)).size, 169);
  assert.equal(new Set(identities.map(item => item.sourceId)).size, 169);
  // Independent fingerprint of the two 18 Nov 10:04 UTC raw-page identity inventories.
  const identityLines = identities.map(row =>
    JSON.stringify([row.kind, row.sourceId, row.area, row.ref, row.name, row.sourceType])).sort().join('\n');
  assert.equal(createHash('sha256').update(identityLines).digest('hex'),
    '1fb3ac0e4c101c8990d502ad93edb0fbde1946d8ab39d75609e7617c8fbc8e50');
  assert.equal(snapshot.items.filter(item => item.kind === 'lift').length, 59);
  assert.equal(snapshot.items.filter(item => item.kind === 'piste').length, 110);
  assert.equal(snapshot.items.filter(item => item.sourceType.startsWith('Pista ')).length, 99);
  const result = assessMadonnaRouting(snapshot, shipped, NOW);
  assert.equal(result.reason, 'ready');
  assert.equal(result.reviewedItems.length, 151);
  assert.equal(result.reviewedItems.filter(item => item.kind === 'lift').length, 56);
  assert.equal(result.reviewedItems.filter(item => item.kind === 'piste').length, 95);
  assert.equal(result.reviewedItems.filter(item => item.mappedSectionsOnly).length, 14);
  assert.equal(result.reviewedItems.flatMap(item => item.rowIds).length, 152);
  assert.equal(result.unreviewedCount, 17);
  assert.equal(result.closedEdgeIds.length, 519);
  assert.equal(result.reviewedItems.reduce((sum, item) => sum + item.edgeIds.length, 0), 519);
  assert.deepEqual(result.closedKeys, result.closedEdgeIds.map(id => `edge:${id}`));
  assert.deepEqual(Object.fromEntries(['activity', 'identity', 'extent', 'unmapped', 'grade'].map(reason =>
    [reason, result.heldItems.filter(item => item.reason === reason).length])), {
    activity: 16, identity: 0, extent: 0, unmapped: 1, grade: 0,
  });
  assert.equal(result.heldItems.length, 17);
  const accounted = [...result.reviewedItems.flatMap(item => item.rowIds), ...result.heldItems.map(item => item.sourceId)];
  assert.deepEqual(accounted.sort(), snapshot.items.map(item => item.id).sort());
  for (const item of result.reviewedItems) {
    assert(item.sourceId.startsWith(`madonna:${item.kind}:`));
    if (item.kind === 'piste') {
      const source = snapshot.items.find(row => item.rowIds.includes(row.id))!;
      assert.equal(item.name, `${source.ref} ${source.name}`);
    }
  }
});

test('unmapped terrain and deliberate activity exclusions remain source-visible', () => {
  for (const [ids, reason] of [
    [['4035'], 'unmapped'],
    [['8239', '2267', '2309', '2331', '2330', '2345', '2346', '2347', '2348'], 'activity'],
  ] as const) {
    for (const id of ids) held(id, shipped, reason);
  }
  assert(MADONNA_REVIEW_HOLDS.every(item => item.why.length > 30));
  const changedHeld = row('4035', { name: 'Not Carlo Magno' });
  assert.deepEqual(assessMadonnaRouting(report([changedHeld]), shipped, NOW).heldItems,
    [{ sourceId: changedHeld.id, reason: 'source-changed' }]);
  const zip = row('8239', { ref: '9ZL' });
  assert.deepEqual(assessMadonnaRouting(report([zip]), shipped, NOW).heldItems,
    [{ sourceId: zip.id, reason: 'activity' }]);
  const novel = row('2236', { sourceId: 'new', id: '["lift","new"]' });
  assert.deepEqual(assessMadonnaRouting(report([novel]), shipped, NOW).heldItems,
    [{ sourceId: novel.id, reason: 'not-reviewed' }]);
});

test('Mandrel and Clump restrict only their verified portions', () => {
  const mandrel = only('2304').reviewedItems[0];
  assert.equal(mandrel.mappedSectionsOnly, true);
  assert.deepEqual(mandrel.edgeIds, ['e26', 'e27', 'e28']);
  const clump = only('2314').reviewedItems[0];
  assert.equal(clump.mappedSectionsOnly, true);
  const clumpWays = [243640143, 662733530, 662733531];
  assert.deepEqual(clump.edgeIds, shipped.edges.filter(edge =>
    clumpWays.includes(edge.srcWayId ?? 0)).map(edge => edge.id).sort());
  assert.equal(clump.edgeIds.length, 9);
  held('2314', { ...shipped, edges: shipped.edges.filter(edge => edge.srcWayId !== 462110493) });
});

test('Malghet Aut distinguishes the two cables with a shared base and separate tops', () => {
  for (const [id, name, way, top] of [
    ['2397', 'Malghet Aut - 1', 42445777, 'n529896106'],
    ['2398', 'Malghet Aut - 2', 42445776, 'n529896069'],
  ] as const) {
    const item = only(id).reviewedItems[0];
    assert.equal(item.mappedSectionsOnly, true);
    assert.deepEqual(members(id).map(e => [e.liftName, e.liftWayId, e.from, e.to]), [[name, way, 'n648492437', top]]);
  }
  const graph = structuredClone(shipped);
  const a = graph.edges.find(edge => edge.liftName === 'Malghet Aut - 1')!;
  const b = graph.edges.find(edge => edge.liftName === 'Malghet Aut - 2')!;
  [a.geometry, b.geometry] = [b.geometry, a.geometry];
  held('2397', graph);
  held('2398', graph);
});

test('Nera Folgarida includes the exact unnumbered lead-in without selecting adjacent pistes', () => {
  const ways = new Set([50843266, 908011721, 908011734]);
  assert.deepEqual(new Set(members('2297').map(edge => edge.srcWayId)), ways);
  const graph = structuredClone(shipped);
  const leadIn = graph.edges.find(edge => edge.srcWayId === 908011721)!;
  assert.equal(leadIn.pisteRef, undefined);
  leadIn.pisteRef = '2';
  held('2297', graph);
});

test('Pradalago Facile covers the numbered terminal segment but leaves the shared access links alone', () => {
  const ways = new Set([29356805, 562245685, 1132768727]);
  assert.deepEqual(new Set(members('2274').map(edge => edge.srcWayId)), ways);
  const graph = { ...shipped, edges: shipped.edges.filter(edge => edge.srcWayId !== 1132768726) };
  held('2274', graph);
});

test('official difficulty floors apply to the graph and map without changing published data', () => {
  for (const [sourceId, ref, grade, maxDifficulty] of [
    ['2344', '35', 'black', 'red'], ['2310', '39', 'red', 'blue'],
  ] as const) {
    assert(raw.edges.filter(e => e.pisteRef === ref).every(e => e.color === grade));
    const downgraded: ResortGraph = { ...raw, edges: raw.edges.map(e => e.pisteRef === ref ? { ...e, color: 'blue' } : e) };
    const downgradedMap: GeoFeatureCollection = { ...geo, features: geo.features.map(f =>
      f.properties.ref === ref ? { ...f, properties: { ...f.properties, color: 'blue' } } : f) };
    held(sourceId, downgraded, 'grade');
    const [reviewed, reviewedMap] = reviewedLocalResort(downgraded, downgradedMap);
    const edges = members(sourceId, reviewed);
    assert(edges.every(edge => edge.color === grade));
    assert(downgradedMap.features.filter(f => f.properties.ref === ref).every(f => f.properties.color === 'blue'));
    assert(reviewedMap.features.filter(f => f.properties.ref === ref).every(f => f.properties.color === grade));
    const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty };
    for (const edge of edges) assert.equal(edgeCost(edge, prefs, new Date(NOW)).allowed, false);
    const subset = { ...downgradedMap, features: downgradedMap.features.filter(f => f.properties.ref !== ref) };
    held(sourceId, reviewedLocalResort(downgraded, subset)[0], 'grade');
  }
});

test('aliases are exact reviewed service identities and never name-only or ref-only matches', () => {
  for (const [id, name, type, count] of [
    ['2236', 'Grostè 1 express', 'gondola', 2], ['2220', 'Fortini Express', 'gondola', 2],
    ['2229', 'Spinale II', 'chair_lift', 1],
    ['2365', 'Doss della Pesa', 'chair_lift', 1], ['2366', 'Doss della Pesa', 'platter', 1],
    ['2363', 'Biancaneve', 'platter', 1], ['2386', 'Biancaneve', 'magic_carpet', 1],
  ] as const) {
    const edges = members(id);
    assert.equal(edges.length, count);
    assert(edges.every(edge => edge.liftName === name && edge.liftType === type));
  }
  const all = assessMadonnaRouting(report(), shipped, NOW).closedEdgeIds;
  for (const name of ['Tapis Roulant Grostè Express - Fortini', 'Campo primi passi', 'Campo primi passi 2', 'Tapis Roulant']) {
    const edges = shipped.edges.filter(edge => edge.kind === 'lift' && edge.liftName === name);
    assert(edges.length > 0, name);
    assert(edges.every(edge => !all.includes(edge.id)), name);
  }
  assert(!shipped.edges.some(e => e.liftWayId === 908011726 || e.liftName === 'Ottava'));
});

test('every reviewed lift includes all download twins and every piste includes all real source-way directions', () => {
  const result = assessMadonnaRouting(report(), shipped, NOW);
  for (const mapping of MADONNA_REVIEWED_MAPPINGS) {
    const item = result.reviewedItems.find(item => item.sourceId === mapping.sourceId)!;
    const feature = mapping.feature;
    const expected = shipped.edges.filter(edge => feature.kind === 'lift'
      ? edge.kind === 'lift' && edge.liftName === feature.liftName && edge.liftType === feature.liftType
      : edge.srcWayId !== undefined && feature.ways.some(way => way.id === edge.srcWayId && !way.excluded)
        && (mapping.sourceId !== 'madonna:piste:2304' || edge.id !== 'e25'));
    assert.deepEqual(item.edgeIds, expected.map(edge => edge.id).sort(), item.name);
    assert(expected.every(edge => !edge.custom && !edge.synthetic && !edge.area && !edge.offPiste && !edge.skeletonArm && !edge.spineDuplicate));
  }
  assert(members('2265').some(edge => edge.kind === 'connector'));
});

test('Tulot A and B have separate statuses and neither takes ownership of the blue approach', () => {
  for (const [closed, open, ownedWays] of [
    ['2326', '8633', [243640142]], ['8633', '2326', [1353356436, 1595283686]],
  ] as const) {
    const result = assessMadonnaRouting(report([row(closed), row(open, { rawStatus: 'Aperto', rawCode: '1' })]), shipped, NOW);
    assert.equal(result.reviewedItems.length, 2);
    assert.deepEqual(result.closedEdgeIds, shipped.edges.filter(edge =>
      ownedWays.some(way => way === edge.srcWayId)).map(edge => edge.id).sort());
    const extra = structuredClone(shipped);
    const approach = extra.edges.find(edge => edge.srcWayId === 1390568909)!;
    extra.edges.push({ ...approach, id: 'new-tulot-branch', srcWayId: 1234 });
    assert.deepEqual(only(closed, extra).closedKeys, []);
  }
  assert.deepEqual(new Set(members('2328').map(e => e.srcWayId)), new Set([243640148]));
});

test('saved manual closures still target the same renamed Madonna terrain', () => {
  for (const [key, ways] of [
    ['lift:Pinzolo Campiglio express I', [242496883]],
    ['lift:Pinzolo Campiglio express II', [223679396]],
    ['lift:Pinzolo Campiglio express III', [223679392]],
    ['piste:100~Tulot', [243640142, 1353356436, 1390568909]],
  ] as const) {
    const selected = resolveClosedEdgeIds(shipped, [key]);
    assert.deepEqual(selected, new Set(shipped.edges.filter(e =>
      ways.some(way => way === (e.liftWayId ?? e.srcWayId))).map(e => e.id)));
    assert(selected.size > 0);
  }
});

test('exact kind, opaque id, tuple, area, ref, name and type are all required', () => {
  const original = row('2236');
  for (const changes of [
    { sourceId: 'unknown' }, { id: '["lift","unknown"]' }, { kind: 'piste' as const },
    { area: 'pinzolo' as const }, { ref: '46' }, { name: 'Groste 1' }, { sourceType: 'Seggiovia' },
  ]) {
    const result = assessMadonnaRouting(report([{ ...original, ...changes }]), shipped, NOW);
    assert.equal(result.reviewedItems.length, 0, JSON.stringify(changes));
    assert.deepEqual(result.closedKeys, []);
    assert.equal(result.heldItems[0].reason, 'source-changed');
  }
  const piste = row('2263');
  const changed = assessMadonnaRouting(report([{ ...piste, sourceType: 'Pista blu' }]), shipped, NOW);
  assert.deepEqual(changed.closedKeys, []);
  assert.equal(changed.heldItems[0].reason, 'source-changed');
});

test('Colarin is one service with two raw rows; conflicts or unknown current observations never win by order', () => {
  const a = row('8351'), b = row('2388');
  const paired = assessMadonnaRouting(report([a, b]), shipped, NOW);
  assert.equal(paired.reviewedItems.length, 1);
  assert.equal(paired.unreviewedCount, 0);
  assert.equal(paired.closedEdgeIds.length, 2);
  assert.deepEqual(paired.reviewedItems[0].rowIds, [a.id, b.id].sort());
  assert.equal(paired.reviewedItems[0].sourceId, 'madonna:lift:8351');
  assert.equal(only('2388').reviewedItems[0].sourceId, paired.reviewedItems[0].sourceId);
  for (const changes of [
    { rawStatus: 'Aperto', rawCode: null }, { rawStatus: '', rawCode: '1' },
    { rawStatus: 'Aperto', rawCode: '0' },
  ]) for (const items of [[a, { ...b, ...changes }], [{ ...b, ...changes }, a]]) {
    const result = assessMadonnaRouting(report(items), shipped, NOW);
    assert.equal(result.reviewedItems.length, 1);
    assert.equal(result.reviewedItems[0].state, 'unknown');
    assert.deepEqual(result.closedKeys, []);
    assert.equal(result.heldItems.filter(item => item.reason === 'conflict').length, 2);
  }
  for (const changes of [{ name: 'Other' }, { area: 'madonna' as const }, { sourceType: 'Seggiovia' }]) {
    const result = assessMadonnaRouting(report([a, { ...b, ...changes }]), shipped, NOW);
    assert.deepEqual(result.closedKeys, []);
    assert.equal(result.reviewedItems.length, 0);
    assert.equal(result.unreviewedCount, 2);
    assert(result.heldItems.every(item => item.reason === 'source-changed'));
  }
});

test('forged or duplicate tuples poison affected groups without suppressing unrelated valid services', () => {
  const a = row('2236'), b = row('2237'), c = row('2218');
  for (const items of [
    [a, { ...a, rawStatus: 'Aperto', rawCode: null }, c],
    [a, { ...b, id: a.id }, b, c],
    [a, { ...b, sourceId: a.sourceId }, b, c],
  ]) {
    const result = assessMadonnaRouting(report(items), shipped, NOW);
    assert.deepEqual(result.closedEdgeIds, only('2218').closedEdgeIds);
    assert.equal(result.reviewedItems.length, 1);
    assert.equal(result.unreviewedCount, items.length - 1);
  }
});

test('retained missing rows are unknown metadata, never old closed votes; one current duplicate speaks alone', () => {
  const previous = report([row('8351'), row('2388'), row('2236')]);
  const next = report([row('2388', { rawStatus: 'Aperto', rawCode: null })]);
  const retained = retainMissingMadonnaRows(next, previous);
  assert.deepEqual(readMadonnaPreview(retained), retained);
  const result = assessMadonnaRouting(retained, shipped, NOW);
  assert.equal(result.reviewedItems.length, 2);
  assert.deepEqual(result.closedKeys, []);
  assert.equal(result.reviewedItems.find(item => item.sourceId === 'madonna:lift:8351')?.state, 'open');
  assert.equal(result.reviewedItems.find(item => item.sourceId === 'madonna:lift:2236')?.state, 'unknown');
  const currentClosed = report([row('2388')]);
  assert.equal(assessMadonnaRouting(retainMissingMadonnaRows(currentClosed, previous), shipped, NOW).closedEdgeIds.length, 2);
  const allMissing = retainMissingMadonnaRows(report([]), previous);
  assert(assessMadonnaRouting(allMissing, shipped, NOW).reviewedItems.every(item => item.state === 'unknown'));
  assert.deepEqual(assessMadonnaRouting(allMissing, shipped, NOW).closedKeys, []);
  assert.equal(retainMissingMadonnaRows(report([]), allMissing).items.length, 0);
});

test('reading vocabulary is exactly madonnaReading, without inventing code-only open/closed states', () => {
  for (const rawStatus of ['Chiuso', 'Aperto', 'In preparazione', '', 'Aperto domani']) {
    for (const rawCode of ['0', '1', 'unseen', null]) {
      const item = row('2236', { rawStatus, rawCode });
      const result = assessMadonnaRouting(report([item]), shipped, NOW);
      assert.equal(result.reviewedItems[0].state, madonnaReading(item).state);
      assert.equal(result.closedEdgeIds.length, madonnaReading(item).state === 'closed' ? 2 : 0);
    }
  }
});

test('Spinale Diretta partial-opening note restricts only the way below the Fortini junction', () => {
  const item = row('2283', {
    rawStatus: 'Aperto', rawCode: '1', note: 'Aperta fino al bivio con la pista Fortini (n.77)',
  });
  const result = assessMadonnaRouting(report([item]), shipped, NOW);
  const lower = shipped.edges.filter(edge => edge.srcWayId === 107042562).map(edge => edge.id);
  assert.equal(result.reviewedItems[0].state, 'partial');
  assert(lower.length > 0);
  assert.deepEqual(result.closedEdgeIds, lower);
  assert(result.reviewedItems[0].edgeIds.length > lower.length);
  for (const changed of [report([{ ...item, note: 'Aperta solo in parte' }]), report([item])]) {
    const graph = { ...shipped, edges: shipped.edges.filter(edge => edge.pisteRef !== '77') };
    const fallback = assessMadonnaRouting(changed, graph, NOW);
    assert.deepEqual(fallback.closedEdgeIds, result.reviewedItems[0].edgeIds);
  }
  assert.deepEqual(assessMadonnaRouting(report([item]), shipped, Date.parse('2026-11-20T07:30:00Z')).closedKeys, []);
});

const NUBE_OPEN = row('2286', { rawStatus: 'Aperto', rawCode: '1' });
test('the build audit flags shared ski-out candidates without a resort-specific rule', () => {
  const mayrhofen: ResortGraph = JSON.parse(readFileSync(
    new URL('../public/resorts/mayrhofen/graph.json', import.meta.url), 'utf8',
  ));
  assert(auditGraph(raw).sharedSkiOutCandidates.some(candidate =>
    candidate.includes('Genziana Express') && candidate.includes('via e175') && candidate.includes('48~Fiocco di neve')));
  assert(auditGraph(mayrhofen).sharedSkiOutCandidates.some(candidate =>
    candidate.includes('Ahorn Übungsgelände') && candidate.includes('1~Ahorn Süd')));
});

test('the Patascoss closure overlay respects exact overlaps and the published training window', () => {
  const fis = row('2269', { rawStatus: 'Aperto', rawCode: '1', note: '16/12 13.30-16.30 CHIUSA PER ALLENAMENTO' });
  const nambino = row('2295', { rawStatus: 'Parzialmente aperto', rawCode: '1', note: 'tratto finale chiuso' });
  const retrieved = '2026-12-16T11:04:00.000Z';
  const coordinates = (id: string) => shipped.edges.find(edge => edge.id === id)!.geometry.map(p => [p.lon, p.lat]);
  const assess = (at: string, rows = [fis, nambino]) => assessMadonnaRouting(report(rows, retrieved, retrieved), shipped, Date.parse(at));
  const overlay = (assessment: ReturnType<typeof assess>, manualKeys: string[] = []) => {
    const items = assessment.reviewedItems;
    return closedGeometries(shipped, [...assessment.closedKeys, ...manualKeys], {
      manualKeys,
      reportedOpenEdgeIds: new Set(items.filter(item => item.canShowSharedOpen).flatMap(item => item.edgeIds)),
      shareableClosedEdgeIds: new Set(items.filter(item => item.canShareClosureOverlay).flatMap(item => item.edgeIds)),
    }).map(line => JSON.stringify(line));
  };
  const shared = ['e345', 'e346'];
  const before = assess('2026-12-16T12:29:59.999Z');
  for (const id of shared) {
    assert(before.closedEdgeIds.includes(id), 'Nambino restriction must still apply to routing');
    assert(!overlay(before).includes(JSON.stringify(coordinates(id))));
    for (const name of ['piste:89~Nambino', 'piste:88~Fis 3 TRE']) {
      assert(overlay(before, [name]).includes(JSON.stringify(coordinates(id))));
    }
  }
  assert(overlay(before).includes(JSON.stringify(coordinates('e347'))), 'nonshared Nambino remains marked');
  const during = assess('2026-12-16T12:30:00.000Z');
  assert(during.closedEdgeIds.includes('e335') && during.closedEdgeIds.includes('e336'));
  for (const id of shared) assert(overlay(during).includes(JSON.stringify(coordinates(id))));
  const after = assess('2026-12-16T15:30:00.000Z');
  assert(!after.closedEdgeIds.includes('e335'));
  assert(!overlay(after).includes(JSON.stringify(coordinates('e345'))));
  for (const rows of [[nambino], [{ ...fis, note: 'Accesso incerto' }, nambino],
    [fis, { ...nambino, note: 'tratto comune chiuso' }]]) {
    assert(overlay(assess('2026-12-16T12:29:59.999Z', rows)).includes(JSON.stringify(coordinates('e345'))));
  }
  assert(auditGraph(raw).coincidentPistes.some(group => group.includes('(e335)') && group.includes('(e345)')));
});

test('a reviewed partial-closure boundary preserves only the marked Nambino access to open Patascoss', () => {
  const nambino = row('2295', { rawStatus: 'Parzialmente aperto', rawCode: '1', note: 'tratto finale chiuso' });
  const patascoss = row('2308', { rawStatus: 'Aperto', rawCode: '1' });
  const open = assessMadonnaRouting(report([nambino, patascoss]), shipped, NOW);
  // Only the final section is shut, so the way down to the open piece is open as well.
  assert.deepEqual([...trialOpenEvidence(open, true).pisteAccess], ['e344', 'e345', 'e346', 'e347']);
  assert.deepEqual(open.closedEdgeIds, ['e348', 'e404', 'e405']);
  const chain = ['e347', 'e445'].map(id => shipped.edges.find(edge => edge.id === id)!);
  const prefs: Preferences = { ...DEFAULT_PREFERENCES, maxDifficulty: 'red' };
  assert(routeForEdges(shipped, prefs, chain, 'patascoss-access', open.closedKeys, new Date(NOW)));
  for (const manual of ['edge:e347', 'piste:89~Nambino', 'piste:94~Patascoss']) {
    assert.equal(routeForEdges(shipped, prefs, chain, 'manual-closure', [...open.closedKeys, manual], new Date(NOW)), null);
  }
  for (const rows of [[nambino], [nambino, row('2308')], [row('2295'), patascoss],
    [nambino, { ...patascoss, note: 'accesso limitato' }], [{ ...nambino, note: 'chiusa al bivio' }, patascoss]]) {
    const blocked = assessMadonnaRouting(report(rows), shipped, NOW);
    assert(blocked.closedEdgeIds.includes('e347'));
    assert.equal(trialOpenEvidence(blocked, true).pisteAccess.size, 0);
  }
  const drift = { ...shipped, edges: shipped.edges.filter(edge => edge.id !== 'e445') };
  assert(assessMadonnaRouting(report([nambino, patascoss]), drift, NOW).closedEdgeIds.includes('e347'));
  const expired = assessMadonnaRouting(report([nambino, patascoss]), shipped, Date.parse('2026-11-18T23:00:00Z'));
  assert.equal(trialOpenEvidence(expired, false).pisteAccess.size, 0);
  assert(auditGraph(raw).midPisteAccessCandidates.some(candidate =>
    candidate.includes('89~Nambino (e347)') && candidate.includes('94~Patascoss')));
});

test('Genziana keeps only the corroborated lower run-out available and still honors manual closures', () => {
  const partial = row('2263', { rawStatus: 'Aperto', rawCode: '1', note: 'aperto solo il tratto finale' });
  const feeder = row('2264', { rawStatus: 'Aperto', rawCode: '1' });
  const assessment = assessMadonnaRouting(report([partial, feeder]), shipped, NOW);
  assert.deepEqual(assessment.closedEdgeIds, ['e175', 'e176', 'e177']);
  const item = assessment.reviewedItems.find(entry => entry.sourceId === 'madonna:piste:2263');
  assert.deepEqual(item?.mappedPartialOpenEdgeIds, ['e178']);
  assert.deepEqual(item?.restrictedEdgeIds, assessment.closedEdgeIds);
  assert.deepEqual([...trialOpenEvidence(assessment, true).partial], ['e178']);
  assert.equal(trialOpenEvidence(assessment, false).open.size, 0);

  const chain = ['e317', 'e178'].map(id => shipped.edges.find(edge => edge.id === id)!);
  const prefs: Preferences = { ...DEFAULT_PREFERENCES, maxDifficulty: 'red' };
  assert(routeForEdges(shipped, prefs, chain, 'genziana-run-out', assessment.closedKeys, new Date(NOW)));
  const keys = mergeCurrentClosures(['edge:e178'], {
    enabled: true, eligible: true, validUntil: assessment.validUntil, keys: assessment.closedKeys,
  }, 'now', NOW);
  assert.equal(routeForEdges(shipped, prefs, chain, 'manual-closure', keys, new Date(NOW)), null);
});

test('a changed note, or missing or closed corroboration never opens a Genziana section', () => {
  const partial = row('2263', { rawStatus: 'Aperto', rawCode: '1', note: 'aperto solo il tratto finale' });
  const feeder = row('2264', { rawStatus: 'Aperto', rawCode: '1' });
  for (const rows of [
    [partial],
    [partial, row('2264')],
    [partial, { ...feeder, missing: true, rawStatus: '', rawCode: null }],
    [{ ...partial, note: 'aperto solo il tratto iniziale' }, feeder],
  ]) {
    const assessment = assessMadonnaRouting(report(rows), shipped, NOW);
    assert(assessment.closedEdgeIds.includes('e175'));
    assert(assessment.closedEdgeIds.includes('e178'));
    assert.equal(trialOpenEvidence(assessment, true).partial.size, 0);
  }
  const drift = { ...shipped, edges: shipped.edges.filter(edge => edge.id !== 'e317') };
  assert(assessMadonnaRouting(report([partial, feeder]), drift, NOW).closedEdgeIds.includes('e178'));
  // A plain closure of #45 can't include the only way out of open #46.
  assert.deepEqual(assessMadonnaRouting(report([row('2263'), feeder]), shipped, NOW).closedEdgeIds, ['e175', 'e176', 'e177']);
  const expired = assessMadonnaRouting(report([partial, feeder]), shipped, Date.parse('2026-11-18T23:00:00Z'));
  assert.equal(trialOpenEvidence(expired, false).partial.size, 0);
});

test('an open Genziana lift flags its only blocked ski-out without reopening it', () => {
  const lift = row('2227', { rawStatus: 'Aperto', rawCode: '1' });
  const partial = row('2263', { rawStatus: 'Aperto', rawCode: '1', note: 'aperto solo il tratto finale' });
  const feeder = row('2264', { rawStatus: 'Aperto', rawCode: '1' });
  const snapshot = report([lift, partial, feeder]);
  const review = assessMadonnaRouting(snapshot, shipped, NOW);
  const liftItem = review.reviewedItems.find(item => item.sourceId === 'madonna:lift:2227');
  assert.equal(liftItem?.state, 'open');
  assert.equal(liftItem?.skiOutNeedsReview, true);
  assert(review.closedEdgeIds.includes('e175'));
  assert(!review.closedEdgeIds.includes('e178'));
  const allOpen = report([lift, { ...partial, note: undefined }, feeder]);
  assert(!assessMadonnaRouting(allOpen, shipped, NOW).reviewedItems.some(item => item.skiOutNeedsReview));
});

test('Genziana Express can reach open #48 via its reviewed ski-out without enabling the rest of #45', () => {
  const lift = row('2227', { rawStatus: 'Aperto', rawCode: '1' });
  const piste = row('2261', { rawStatus: 'Aperto', rawCode: '1' });
  const lower = row('2264', { rawStatus: 'Aperto', rawCode: '1' });
  const partial = row('2263', { rawStatus: 'Aperto', rawCode: '1', note: 'aperto solo il tratto finale' });
  const closed = row('2263');
  const chain = ['e175', 'e62'].map(id => shipped.edges.find(edge => edge.id === id)!);
  const prefs: Preferences = { ...DEFAULT_PREFERENCES, maxDifficulty: 'red' };

  for (const owner of [partial, closed]) {
    const assessment = assessMadonnaRouting(report([lift, piste, lower, owner]), shipped, NOW);
    assert.deepEqual(assessment.closedEdgeIds, ['e176', 'e177']);
    const evidence = trialOpenEvidence(assessment, true);
    assert.deepEqual([...evidence.skiOuts], ['e175']);
    assert.deepEqual([...evidence.partial], owner === partial ? ['e178'] : []);
    assert.equal(trialOpenEvidence(assessment, false).skiOuts.size, 0);
    assert(!assessment.reviewedItems.some(item => item.skiOutNeedsReview));
    const request = {
      resortId: shipped.resortId, fromNodeId: chain[0].from, toNodeId: chain[1].to,
      timing: { mode: 'now' as const }, prefs, closedKeys: [...assessment.closedKeys],
    };
    assert(planRoutes(shipped, request).routes.some(route => chain.every((edge, i) => route.legs[i]?.edgeId === edge.id)));
    for (const manual of ['edge:e175', 'piste:45~Genziana', 'piste:48~Fiocco di neve']) {
      assert.equal(routeForEdges(shipped, prefs, chain, 'manual-closure', [...assessment.closedKeys, manual], new Date(NOW)), null);
    }
  }

  for (const rows of [
    [lift, closed],
    [lift, row('2261'), closed],
    [row('2227'), piste, closed],
    [lift, piste, { ...closed, note: 'Chiuso anche il tratto iniziale' }],
    [lift, { ...piste, note: 'Accesso dalla seggiovia chiuso' }, closed],
  ]) {
    const assessment = assessMadonnaRouting(report(rows), shipped, NOW);
    assert(assessment.closedEdgeIds.includes('e175'));
    assert.equal(trialOpenEvidence(assessment, true).skiOuts.size, 0);
  }
  const ambiguous = { ...shipped, edges: [...shipped.edges, {
    ...chain[1], id: 'alternate-exit', kind: 'connector' as const, srcWayId: undefined, from: chain[0].from,
  }] };
  assert(assessMadonnaRouting(report([lift, piste, closed]), ambiguous, NOW).closedEdgeIds.includes('e175'));
  const expired = assessMadonnaRouting(report([lift, piste, closed]), shipped, Date.parse('2026-11-20T07:30:00Z'));
  assert.equal(trialOpenEvidence(expired, true).skiOuts.size, 0);
});

const MONTAGNOLI_CLOSED = row('2319');
const NUBE_REPORT = report([NUBE_OPEN, MONTAGNOLI_CLOSED]);

function nubeSkiOut() {
  const find = (from: string, to: string, way?: number) => {
    const edge = shipped.edges.find(e => e.from === from && e.to === to && e.srcWayId === way);
    assert(edge, `Missing Nube ski-out edge ${from} -> ${to}`);
    return edge;
  };
  const feeder = find('n6200882929', 'sn583063783', 1110545466);
  const shared = find('sn583063783', 'n298177131', 1110545466);
  const continuation = [
    find('n298177131', 'n3986751304', 27175940),
    find('n3986751304', 'n529913573', 27175940),
    find('n529913573', 'n298177185', 27175940),
  ];
  return { feeder, shared, continuation, chain: [find('n583063783', 'sn583063783'), shared, ...continuation] };
}

test('lift 39 has a signed #76 ski-out while the upstream #81 approach stays closed', () => {
  const { feeder, shared, chain } = nubeSkiOut();
  const ids = chain.map(edge => edge.id);
  assert.deepEqual(chain.map(edge => edge.pisteRef), [undefined, '76', '76', '76', '76']);
  const [ungraded] = reviewedLocalResort(raw, geo, false);
  assert.deepEqual(ungraded.edges.filter((edge, i) => edge !== raw.edges[i]).map(edge => edge.id), [shared.id]);
  const rendered = (ref: string) => localGeo.features.filter(feature => feature.properties.ref === ref);
  assert.equal(rendered('76').length, 4);
  assert.equal(rendered('81').length, 1);
  assert.deepEqual(rendered('76').at(-1)?.geometry.coordinates, chain[1].geometry.map(p => [p.lon, p.lat]));
  for (const [i, edge] of chain.entries()) {
    assert.deepEqual(edge.geometry, raw.edges.find(e => e.id === ids[i])?.geometry);
  }
  const assessment = assessMadonnaRouting(NUBE_REPORT, shipped, NOW);
  assert.deepEqual(assessment.closedEdgeIds, [feeder.id]);
  assert.equal(closedGeometries(shipped, assessment.closedKeys).length, 1);
  const prefs: Preferences = { ...DEFAULT_PREFERENCES, maxDifficulty: 'blue', routeType: 'longest' };
  const planned = planRoutes(shipped, {
    resortId: shipped.resortId, fromNodeId: chain[0].from, toNodeId: chain.at(-1)!.to,
    timing: { mode: 'now' }, prefs, closedKeys: [...assessment.closedKeys],
  });
  assert(planned.routes.some(route => ids.every(id => route.legs.some(leg => leg.edgeId === id))));
  const dryRun = (keys: readonly string[], options = prefs) =>
    routeForEdges(shipped, options, chain, 'nube-ski-out', keys, new Date(NOW));
  assert(dryRun(assessment.closedKeys));
  assert.equal(dryRun(assessment.closedKeys, { ...prefs, avoidSyntheticBridges: true }), null);
  assert.equal(dryRun(assessment.closedKeys, { ...prefs, maxDifficulty: 'green' }), null);
  for (const manual of ['piste:76~Nube d\'argento', 'piste:81~Montagnoli', `edge:${shared.id}`]) {
    assert.equal(dryRun(mergeCurrentClosures([manual], {
      enabled: true, eligible: true, validUntil: assessment.validUntil, keys: assessment.closedKeys,
    }, 'now', NOW)), null);
  }
});

test('the shared start stays restricted on unavailable or partial #76 reports; drift never lifts #81', () => {
  const { feeder, shared, continuation } = nubeSkiOut();
  for (const rows of [
    [MONTAGNOLI_CLOSED],
    [MONTAGNOLI_CLOSED, { ...NUBE_OPEN, missing: true }],
    [MONTAGNOLI_CLOSED, { ...NUBE_OPEN, rawStatus: 'In preparazione' }],
    [MONTAGNOLI_CLOSED, { ...NUBE_OPEN, note: 'Aperta solo in parte' }],
    [MONTAGNOLI_CLOSED, NUBE_OPEN, row('2286')],
    [{ ...MONTAGNOLI_CLOSED, rawStatus: 'Aperto', rawCode: '1', note: 'Aperta solo in parte' }, NUBE_OPEN],
  ]) {
    assert(assessMadonnaRouting(report(rows), shipped, NOW).closedEdgeIds.includes(shared.id));
  }
  const closed = assessMadonnaRouting(report([row('2286'), {
    ...MONTAGNOLI_CLOSED, rawStatus: 'Aperto', rawCode: '1',
  }]), shipped, NOW);
  assert.deepEqual(closed.closedEdgeIds, [...continuation, shared].map(edge => edge.id).sort());
  const badGeo = { ...geo, features: geo.features.filter(feature =>
    !(feature.properties.ref === '81' && feature.geometry.type === 'LineString'
      && feature.geometry.coordinates.length === 4)) };
  const [unlabelled] = reviewedLocalResort(raw, badGeo);
  assert.deepEqual(assessMadonnaRouting(NUBE_REPORT, unlabelled, NOW).closedEdgeIds, [feeder.id, shared.id].sort());
  const brokenContinuation = { ...shipped, edges: shipped.edges.filter(edge => edge.id !== continuation[0].id) };
  assert.deepEqual(assessMadonnaRouting(NUBE_REPORT, brokenContinuation, NOW).closedEdgeIds, [feeder.id, shared.id].sort());
  assert.deepEqual(assessMadonnaRouting(NUBE_REPORT, shipped, Date.parse('2026-11-20T07:30:00Z')).closedKeys, []);
});

test('a planner split inherits the shared section without clearing the upstream closure', () => {
  const { feeder, shared } = nubeSkiOut();
  const a = shared.geometry[1], b = shared.geometry[2];
  const split = buildEffectiveGraph(shipped, [{
    id: 'nube-cut', attachEdgeId: shared.id,
    point: { lon: (a.lon + b.lon) / 2, lat: (a.lat + b.lat) / 2, ele: (a.ele! + b.ele!) / 2 },
  }], []);
  const descendants = split.edges.filter(edge => edge.sourcePisteLabel?.pisteRef === '81');
  assert.equal(descendants.length, 2);
  assert.deepEqual(assessMadonnaRouting(NUBE_REPORT, split, NOW).closedEdgeIds, [feeder.id]);
  const unavailable = only('2319', split).closedEdgeIds;
  assert.equal(unavailable.length, 3);
  assert(descendants.every(edge => unavailable.includes(edge.id)));
});

test('clock policy is delegated unchanged: both pages, oldest retrieval, ski-day openings, advice-only 20 minutes', () => {
  const items = [row('2236')];
  for (const [lifts, pistes, now, reason] of [
    [LIFTS_AT, PISTES_AT, NOW, 'ready'],
    ['2026-11-18T07:29:59.000Z', '2026-11-18T07:30:00.000Z', NOW, 'ready'],
    ['2026-11-18T07:30:00.000Z', '2026-11-18T07:30:01.000Z', NOW, 'ready'],
    [LIFTS_AT, '2026-11-18T10:10:01.000Z', NOW, 'future-time'],
    ['2026-11-17T22:59:59.000Z', PISTES_AT, NOW, 'ready'],
    ['2026-11-16T22:59:59.000Z', PISTES_AT, NOW, 'different-day'],
    [LIFTS_AT, PISTES_AT, Date.parse('2026-11-18T22:59:59.999Z'), 'ready'],
    [LIFTS_AT, PISTES_AT, Date.parse('2026-11-18T23:00:00Z'), 'ready'],
    [LIFTS_AT, PISTES_AT, Date.parse('2026-11-20T07:30:00Z'), 'different-day'],
    ['2026-07-18T06:30:00.000Z', '2026-07-18T06:31:00.000Z', Date.parse('2026-07-18T21:59:59Z'), 'ready'],
    ['2026-07-18T06:30:00.000Z', '2026-07-18T06:31:00.000Z', Date.parse('2026-07-20T06:30:00Z'), 'different-day'],
  ] as const) {
    const snapshot = report(items, lifts, pistes);
    const result = assessMadonnaRouting(snapshot, shipped, now);
    const clock = assessMadonnaObservation(snapshot, now);
    assert.equal(result.reason, reason);
    assert.equal(result.reason, clock.reason);
    assert.equal(result.sourceAt, null);
    assert.equal(result.fetchedAt, Math.min(Date.parse(lifts), Date.parse(pistes)));
    assert.equal(result.validUntil, clock.validUntil);
    assert.equal(result.refreshRecommended, clock.refreshRecommended);
    assert.equal(result.reviewedItems.length, 1);
    assert.equal(result.closedEdgeIds.length, reason === 'ready' ? 2 : 0);
  }
  const snapshot = report(items);
  const boundary = Date.parse(LIFTS_AT) + 20 * 60_000;
  assert.equal(assessMadonnaRouting(snapshot, shipped, boundary).refreshRecommended, false);
  assert.equal(assessMadonnaRouting(snapshot, shipped, boundary + 1).refreshRecommended, true);
  assert.equal(assessMadonnaRouting(snapshot, shipped, boundary + 1).closedKeys.length, 2);
  assert.equal(assessMadonnaRouting(snapshot, shipped, NOW).validUntil, Date.parse('2026-11-20T07:30:00Z'));
});

test('invalid clocks, future clocks and missing report never activate, but review coverage survives bad clocks', () => {
  const base = report([row('2236')]);
  for (const snapshot of [
    { ...base, fetchedAt: 'bad' },
    { ...base, pageFetchedAt: { ...base.pageFetchedAt, lifts: 'bad' } },
    { ...base, fetchedAt: '2026-11-18T10:05:00Z' },
  ]) {
    const result = assessMadonnaRouting(snapshot, shipped, NOW);
    assert.equal(result.reason, 'invalid-time');
    assert.equal(result.sourceAt, null);
    assert.equal(result.reviewedItems.length, 1);
    assert.deepEqual(result.closedKeys, []);
  }
  for (const now of [NaN, Infinity, -Infinity, 9e15]) assert.equal(assessMadonnaRouting(base, shipped, now).reason, 'invalid-time');
  const missing = assessMadonnaRouting(null, shipped, NOW);
  assert.equal(missing.reason, 'no-report');
  assert.equal(missing.fetchedAt, null);
  assert.deepEqual(missing.closedKeys, []);
});

test('wrong, empty or duplicate-id graphs cannot close any unrelated terrain', () => {
  for (const graph of [
    null, { ...shipped, resortId: 'cervinia-zermatt' }, { ...shipped, nodes: [] }, { ...shipped, edges: [] },
    { ...shipped, nodes: [...shipped.nodes, shipped.nodes[0]] },
    { ...shipped, edges: [...shipped.edges, { ...shipped.edges[0], pisteName: 'Unrelated' }] },
    { ...shipped, edges: [{ ...shipped.edges[0], id: '' }, ...shipped.edges.slice(1)] },
  ]) {
    const result = assessMadonnaRouting(report([row('2236')]), graph, NOW);
    assert.equal(result.reason, 'no-graph');
    assert.equal(result.unreviewedCount, 1);
    assert.equal(result.heldItems.length, 1);
    assert.deepEqual(result.closedKeys, []);
  }
});

test('renumbering and reordering every graph and source id container preserves the physical memberships', () => {
  const nodeIds = new Map(shipped.nodes.map((node, i) => [node.id, `node-${i}`]));
  const edgeIds = new Map(shipped.edges.map((edge, i) => [edge.id, `edge-${i}`]));
  const graph: ResortGraph = {
    ...shipped,
    nodes: shipped.nodes.map(node => ({ ...node, id: nodeIds.get(node.id)! })).reverse(),
    edges: shipped.edges.map(edge => ({
      ...edge, id: edgeIds.get(edge.id)!, from: nodeIds.get(edge.from)!, to: nodeIds.get(edge.to)!,
    })).reverse(),
  };
  const before = assessMadonnaRouting(report(), shipped, NOW);
  const after = assessMadonnaRouting(report([...report().items].reverse()), graph, NOW);
  assert.deepEqual(after.reviewedItems.map(item => [item.sourceId, item.rowIds]), before.reviewedItems.map(item => [item.sourceId, item.rowIds]));
  assert.deepEqual(after.closedEdgeIds, before.closedEdgeIds.map(id => edgeIds.get(id)!).sort());
});

test('horizontal drift and interior shortcuts decline whole features; DEM changes do not move a service', () => {
  for (const sourceId of ['2236', '2263']) {
    const ids = new Set(members(sourceId).map(edge => edge.id));
    for (const delta of [0.001, 0.00002]) {
      const graph = structuredClone(shipped);
      const edges = graph.edges.filter(edge => ids.has(edge.id));
      const endpoints = new Set(edges.flatMap(edge => [edge.from, edge.to]));
      for (const node of graph.nodes) if (endpoints.has(node.id)) node.point.lon += delta;
      for (const edge of edges) for (const point of edge.geometry) point.lon += delta;
      if (delta === 0.001) held(sourceId, graph);
      else assert.equal(only(sourceId, graph).reviewedItems.length, 1);
    }
    const graph = structuredClone(shipped);
    for (const node of graph.nodes) node.point.ele = 9999;
    for (const edge of graph.edges) for (const point of edge.geometry) point.ele = -999;
    assert.deepEqual(only(sourceId, graph).closedEdgeIds, only(sourceId).closedEdgeIds);
  }
  const graph = structuredClone(shipped);
  const edge = graph.edges.find(edge => edge.srcWayId === 107050432 && edge.geometry.length > 4)!;
  edge.geometry[Math.floor(edge.geometry.length / 2)].lon += 0.001;
  held('2263', graph);
  const shortcut = structuredClone(shipped);
  for (const edge of shortcut.edges.filter(edge => edge.srcWayId === 107050432)) {
    edge.geometry = [edge.geometry[0], edge.geometry.at(-1)!];
  }
  held('2263', shortcut);
});

test('missing ways, truncated chains, renamed or missing twins, changed provenance all decline the whole service', () => {
  const missing = structuredClone(shipped);
  missing.edges = missing.edges.filter(edge => edge.srcWayId !== 395878128);
  held('2265', missing);
  const truncated = structuredClone(shipped);
  const member = members('2263')[0];
  truncated.edges = truncated.edges.filter(edge => edge.from !== member.from || edge.to !== member.to);
  held('2263', truncated);
  for (const change of ['remove', 'rename'] as const) {
    const graph = structuredClone(shipped);
    const down = graph.edges.find(edge => edge.liftName === 'Grostè 1 express' && edge.isDownload)!;
    if (change === 'remove') graph.edges = graph.edges.filter(edge => edge !== down);
    else down.liftName = 'Renamed';
    held('2236', graph);
  }
  for (const changes of [
    { srcWayId: undefined }, { srcWayId: 123 }, { pisteName: 'Renamed' }, { pisteRef: 'different' },
    { synthetic: true }, { area: true }, { offPiste: true }, { skeletonArm: true }, { spineDuplicate: true },
  ]) {
    const graph = structuredClone(shipped);
    Object.assign(graph.edges.find(edge => edge.srcWayId === 107050432)!, changes);
    held('2263', graph);
  }
  for (const changes of [{ pisteRef: undefined }, { pisteName: '(45) Genziana' }, {}]) {
    const graph = structuredClone(shipped);
    graph.edges.push({ ...members('2263')[0], ...changes, id: 'new-same-run', srcWayId: 9999999 });
    held('2263', graph);
  }
});

test('a resegmented lift retains the complete up/download chain, not a convenient subset', () => {
  const graph = structuredClone(shipped);
  const original = members('2236').find(edge => !edge.isDownload)!;
  const a = original.geometry[0], b = original.geometry.at(-1)!;
  const point = { lon: (a.lon + b.lon) / 2, lat: (a.lat + b.lat) / 2, ele: a.ele };
  graph.nodes.push({ id: 'lift-cut', point, kind: 'lift_station' });
  graph.edges = graph.edges.filter(edge => edge.liftName !== original.liftName);
  const halves = [
    { ...original, id: 'up-first', to: 'lift-cut', geometry: [a, point] },
    { ...original, id: 'up-last', from: 'lift-cut', geometry: [point, b] },
  ];
  graph.edges.push(...halves, ...halves.map(edge => ({
    ...edge, id: `${edge.id}-down`, from: edge.to, to: edge.from,
    isDownload: true, geometry: [...edge.geometry].reverse(),
  })));
  assert.deepEqual(only('2236', graph).closedEdgeIds, ['up-first', 'up-first-down', 'up-last', 'up-last-down']);
  const saved = structuredClone(graph);
  graph.edges = graph.edges.filter(edge => edge.id !== 'up-last-down');
  held('2236', graph);
  saved.edges.find(edge => edge.id === 'up-last')!.liftType = 'chair_lift';
  held('2236', saved);
});

test('custom split descendants retain reviewed ownership, but custom and app-generated links cannot establish it', () => {
  const edge = members('2265').find(edge => edge.kind === 'piste' && edge.geometry.length > 4)!;
  const a = edge.geometry[0], b = edge.geometry[1];
  const spoof = { ...edge, id: 'custom-spoof', custom: true, synthetic: true };
  const graph = buildEffectiveGraph(shipped, [{
    id: 'cut', attachEdgeId: edge.id,
    point: { lon: (a.lon + b.lon) / 2, lat: (a.lat + b.lat) / 2, ele: a.ele },
  }], [spoof]);
  const before = only('2265'), after = only('2265', graph);
  assert.equal(after.reviewedItems.length, 1);
  assert.equal(after.closedEdgeIds.length, before.closedEdgeIds.length + 1);
  assert.equal(after.closedEdgeIds.filter(id => id.startsWith('ceff-')).length, 2);
  assert(!after.closedEdgeIds.includes(edge.id));
  assert(!after.closedEdgeIds.includes(spoof.id));
  const lift = members('2236')[0];
  const fake = { ...shipped, edges: [...shipped.edges, { ...lift, id: 'custom-lift', custom: true }] };
  assert.deepEqual(only('2236', fake).closedEdgeIds, only('2236').closedEdgeIds);
  for (const flags of [{ custom: true }, { synthetic: true }]) {
    const replaced = structuredClone(shipped);
    for (const part of replaced.edges.filter(part => part.liftName === lift.liftName)) Object.assign(part, flags);
    held('2236', replaced);
  }
});

test('assessment mutates neither snapshot nor graph and never manufactures a publisher clock', () => {
  const snapshot = report([row('2236'), row('2388'), row('8351')]);
  const beforeSnapshot = structuredClone(snapshot);
  const beforeGraph = structuredClone(shipped);
  assert.equal(assessMadonnaRouting(snapshot, shipped, NOW).sourceAt, null);
  assert.deepEqual(snapshot, beforeSnapshot);
  assert.deepEqual(shipped, beforeGraph);
});
