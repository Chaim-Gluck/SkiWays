import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ResortGraph, Route, RouteType, TimingMode } from '../src/types/domain';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { settledReport } from '../src/dev/reportLife';
import { retriesQuietly } from '../src/dev/statusRequest';
import { mergeCurrentClosures } from '../src/routing/closurePolicy';
import { resolveClosedEdgeIds } from '../src/routing/closures';
import { findLongestRuns, planRoutes, routeForEdges, routeForNavigation } from '../src/routing/plan';
import { closedRemainingEdges, heldClosureEdges, reportEffect } from '../src/routing/routeAvailability';
import {
  trialDecision, trialProvenance, usableTrialAssessment, type TrialAssessment, type TrialPresentation,
} from '../src/dev/statusTrial';
import type { MadonnaPreview, MadonnaRow } from '../src/dev/madonnaStatus';
import { assessMadonnaRouting } from '../src/dev/madonnaRestrictions';
import { MADONNA_TRIAL } from '../src/dev/useMadonnaRoutingTrial';

const NOW = Date.parse('2026-11-18T10:10:00.000Z');
const MIDNIGHT = Date.parse('2026-11-18T23:00:00.000Z');
const presentation: TrialPresentation<TrialAssessment> = {
  sourceId: 'fixture-source',
  reasonKey: reason => `fixture.reason.${reason}`,
  appliedKey: refresh => refresh ? 'fixture.refresh' : 'fixture.applied',
  navKey: refresh => refresh ? 'fixture.navRefresh' : 'fixture.nav',
  noReviewedKey: 'fixture.noReviewed', unverifiedKey: 'fixture.unverified',
};
function assessment(changes: Partial<TrialAssessment> = {}): TrialAssessment {
  return {
    reason: 'ready', sourceAt: null, fetchedAt: NOW - 60_000, validUntil: MIDNIGHT, refreshRecommended: false,
    reviewedItems: [{ sourceId: 'service', name: 'Service', kind: 'lift', edgeIds: ['e1'], state: 'closed' }],
    closedKeys: ['edge:e1'], ...changes,
  };
}

test('one trial policy gates activation, unknowns, action-time expiry and arrive-by without losing manual closures', () => {
  const known = assessment();
  for (const [enabled, mode, at, applied] of [
    [false, 'now', NOW, false], [true, 'now', NOW, true],
    [true, 'arrive_by', NOW, false], [true, 'now', MIDNIGHT - 1, true],
    [true, 'now', MIDNIGHT, false], [true, 'now', NaN, false],
  ] as const) {
    const result = trialDecision(known, enabled, mode, at, presentation);
    assert.equal(result.applied, applied);
    assert.deepEqual(result.keys, applied ? ['edge:e1'] : []);
    assert.deepEqual(mergeCurrentClosures(['piste:manual'], {
      enabled: result.enabled, eligible: result.applied, validUntil: result.assessment.validUntil, keys: result.keys,
    }, mode, at), applied ? ['piste:manual', 'edge:e1'] : ['piste:manual']);
  }
  for (const invalid of [
    assessment({ reason: 'different-day' }), assessment({ validUntil: null }),
    assessment({ validUntil: Infinity }), assessment({ reviewedItems: [] }),
    assessment({ reviewedItems: [{ ...known.reviewedItems[0], state: 'unknown' }], closedKeys: [] }),
  ]) assert.equal(usableTrialAssessment(invalid, NOW), false);
  assert.equal(trialDecision(known, true, 'now', MIDNIGHT, presentation).notice.key, 'fixture.unverified');
});

test('an arrive-by plan avoids what is shut now, but only up to the next opening', () => {
  const opening = NOW + 20 * 60 * 60_000;
  const known = assessment({ nextOpening: opening, validUntil: opening + 24 * 60 * 60_000 });
  for (const [arriveAt, applied] of [
    [NOW + 60 * 60_000, true], [opening - 1, true], [opening, false], [opening + 60_000, false], [NaN, false], [undefined, false],
  ] as const) {
    const plan = trialDecision(known, true, 'arrive_by', NOW, presentation, arriveAt);
    assert.equal(plan.applied, applied, String(arriveAt));
    assert.equal(plan.notice.key, applied ? 'fixture.applied' : 'statusTrial.futurePlan');
    assert.deepEqual(mergeCurrentClosures(['piste:manual'], {
      enabled: true, eligible: plan.applied, coversArrival: plan.applied, validUntil: known.validUntil, keys: plan.keys,
    }, 'arrive_by', NOW), applied ? ['piste:manual', 'edge:e1'] : ['piste:manual']);
  }
  const missing = assessment({ reason: 'no-report', reviewedItems: [], closedKeys: [], validUntil: null });
  assert.equal(trialDecision(missing, true, 'arrive_by', NOW, presentation, NOW + 1).notice.key, 'fixture.reason.no-report');
  assert.equal(trialDecision(known, false, 'arrive_by', NOW, presentation, NOW + 1).applied, false);
});

test('Madonna knows its next opening, before and after a missed refresh', () => {
  const data = snapshot();
  const tomorrow = Date.parse('2026-11-19T07:30:00.000Z');
  assert.equal(context(data, true).assessed.nextOpening, tomorrow);
  assert.equal(context(data, true, 'now', tomorrow).assessed.nextOpening, tomorrow + 24 * 60 * 60_000);
  assert.equal(context(data, true, 'now', tomorrow + 48 * 60 * 60_000).assessed.nextOpening, null);
});

test('a search trusts a report from after 10:00 for three hours, and only on the same day', () => {
  const at = (time: string) => Date.parse(`2026-12-29T${time}:00.000+01:00`);
  for (const [fetched, now, settled] of [
    ['10:00', '10:01', true], ['10:30', '13:29', true], ['10:30', '13:30', false], ['09:59', '10:01', false], ['08:40', '08:46', false], ['15:00', '17:30', true], ['11:00', '10:59', false],
  ] as const) assert.equal(settledReport(at(fetched), at(now)), settled, `${fetched} ${now}`);
  assert.equal(settledReport(at('23:00'), at('23:00') + 2 * 60 * 60_000), false);
  assert.equal(settledReport(null, at('12:00')), false);
  assert.equal(settledReport(NaN, at('12:00')), false);
});

test('a late report replaces planned routes only if it affects one of them', () => {
  const route = (edges: string[], openings?: string[]) => ({
    legs: edges.map(edgeId => ({ edgeId })), stats: { operatingStatus: openings && { liveOpeningEdgeIds: openings } },
  }) as unknown as Route;
  const none = new Set<string>();
  const routes = [route(['a', 'b']), route(['a', 'c'], ['c'])];
  assert.equal(reportEffect(routes, new Set(['elsewhere']), new Set(['c'])), null);
  assert.equal(reportEffect(routes, new Set(['b']), new Set(['c'])), 'closed');
  assert.equal(reportEffect(routes, none, none), 'unconfirmed');
  assert.equal(reportEffect([route(['a'])], none, none), null);
  assert.equal(reportEffect([], new Set(['a']), none), null);
});

test('only a first report that fails gets a quiet retry', () => {
  assert.equal(retriesQuietly('upstream', 1, false), true);
  assert.equal(retriesQuietly('network', 1, false), true);
  assert.equal(retriesQuietly('upstream', 2, false), false);
  assert.equal(retriesQuietly('upstream', 1, true), false);
  assert.equal(retriesQuietly('unavailable', 1, false), false);
});

test('refresh advice and row ordering do not change effective restrictions, but source ownership does', () => {
  const original = trialDecision(assessment({ closedKeys: ['edge:e2', 'edge:e1', 'edge:e2'] }), true, 'now', NOW, presentation);
  const older = trialDecision(assessment({ closedKeys: ['edge:e1', 'edge:e2'], refreshRecommended: true }), true, 'now', NOW + 21 * 60_000, presentation);
  assert.equal(original.signature, older.signature);
  assert.deepEqual(older.keys, ['edge:e1', 'edge:e2']);
  assert.equal(older.notice.key, 'fixture.refresh');
  const otherSource = trialDecision(older.assessment, true, 'now', NOW, { ...presentation, sourceId: 'another-source' });
  assert.notEqual(otherSource.signature, older.signature);
  const open = trialDecision(assessment({
    reviewedItems: [{ ...assessment().reviewedItems[0], state: 'open' }], closedKeys: [],
  }), true, 'now', NOW, presentation);
  assert.equal(open.applied, true);
  assert.deepEqual(open.keys, []);
});

test('route provenance records the real source and retrieval separately, never inventing an observation update time', () => {
  const observation = trialDecision(assessment(), true, 'now', NOW, presentation);
  const status = trialProvenance(observation, NOW)!;
  assert.equal(status.sourceId, 'fixture-source');
  assert.equal(status.sourceTime, undefined);
  assert.equal(status.retrievedAt, new Date(NOW - 60_000).toISOString());
  assert.equal(status.validUntil, new Date(MIDNIGHT).toISOString());
  assert.equal(status.notice.params?.count, 1);
  const report = trialProvenance(trialDecision(assessment({ sourceAt: NOW - 5 * 60_000 }), true, 'now', NOW, {
    ...presentation, sourceId: 'dated-source',
  }), NOW)!;
  assert.equal(report.sourceTime, new Date(NOW - 5 * 60_000).toISOString());
  assert.equal(report.sourceId, 'dated-source');
  assert.equal(status.sourceTime, undefined);
  assert.equal(trialProvenance(trialDecision(assessment(), false, 'now', NOW, presentation), NOW), undefined);
  const future = trialProvenance(trialDecision(assessment(), true, 'arrive_by', NOW, presentation), NOW)!;
  assert.equal(future.applied, false);
  assert.equal(future.notice.key, 'statusTrial.futurePlan');
});

const graph: ResortGraph = JSON.parse(readFileSync(new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8'));
function row(sourceId: string, kind: MadonnaRow['kind'], ref: string, name: string, sourceType: string): MadonnaRow {
  return {
    id: JSON.stringify([kind, sourceId]), sourceId, kind, ref, name, sourceType, area: 'madonna',
    rawStatus: 'Chiuso', rawCode: '0', hours: null, period: null, lengthM: null, dropM: null,
  };
}
function snapshot(): MadonnaPreview {
  const fetchedAt = '2026-11-18T10:04:00.000Z';
  return {
    version: 1, sourceUpdatedAt: null, fetchedAt, pageFetchedAt: { lifts: fetchedAt, pistes: fetchedAt },
    items: [
      row('2236', 'lift', '45', "Groste' 1", 'Cabinovia'),
      row('2265', 'piste', '60', 'Graffer', 'Pista blu'),
    ],
  };
}
function context(data: MadonnaPreview, enabled: boolean, mode: TimingMode = 'now', at = NOW) {
  const assessed = assessMadonnaRouting(data, graph, at);
  const decision = trialDecision(assessed, enabled, mode, at, MADONNA_TRIAL);
  const keys = mergeCurrentClosures([], {
    enabled, eligible: decision.applied, validUntil: assessed.validUntil, keys: decision.keys,
  }, mode, at);
  return { assessed, decision, keys };
}

test('Madonna reviewed lift and piste closures reach planning, longest, replay and navigation through the common context', () => {
  const data = snapshot();
  const on = context(data, true);
  assert.equal(on.assessed.reviewedItems.filter(item => item.kind === 'lift').length, 1);
  assert.equal(on.assessed.reviewedItems.filter(item => item.kind === 'piste').length, 1);
  assert.equal(on.decision.sourceId, 'madonna-local-trial');
  assert.equal(trialProvenance(on.decision, NOW)?.sourceTime, undefined);
  assert(on.keys.length > 0);
  const blocked = resolveClosedEdgeIds(graph, on.keys);
  const lift = graph.edges.find(edge => blocked.has(edge.id) && edge.kind === 'lift' && !edge.isDownload)!;
  const piste = graph.edges.find(edge => blocked.has(edge.id) && edge.kind === 'piste')!;
  assert(lift && piste);
  const off = context(data, false);
  const future = context(data, true, 'arrive_by');
  for (const edge of [lift, piste]) {
    const route = routeForEdges(graph, DEFAULT_PREFERENCES, [edge], 'available', off.keys, new Date(NOW));
    assert(route);
    assert.equal(routeForEdges(graph, DEFAULT_PREFERENCES, [edge], 'closed', on.keys, new Date(NOW)), null);
    assert.equal(routeForNavigation(graph, DEFAULT_PREFERENCES, route, on.keys, new Date(NOW)), null);
    assert(routeForNavigation(graph, DEFAULT_PREFERENCES, route, future.keys, new Date(NOW)));
    const remaining = closedRemainingEdges(route, blocked, 0);
    assert(remaining.includes(edge.id));
    assert(heldClosureEdges(route, [], remaining, 0).includes(edge.id));
  }
  for (const routeType of ['balanced', 'fastest', 'fewest_lifts', 'preferred', 'longest'] satisfies RouteType[]) {
    const planned = planRoutes(graph, {
      resortId: graph.resortId, fromNodeId: piste.from, toNodeId: piste.to,
      timing: { mode: 'now' }, prefs: { ...DEFAULT_PREFERENCES, routeType }, closedKeys: on.keys,
    });
    assert(planned.routes.every(route => route.legs.every(leg => !blocked.has(leg.edgeId))), routeType);
  }
  const runs = findLongestRuns(graph, DEFAULT_PREFERENCES, 3, on.keys);
  assert(runs.length > 0);
  assert(runs.every(run => run.edges.every(edge => !blocked.has(edge.id))));
});

test('Madonna keeps its closures past midnight and drops them after a whole ski day without a newer report', () => {
  const data = snapshot();
  const initial = context(data, true);
  const aged = context(data, true, 'now', NOW + 30 * 60_000);
  assert.equal(aged.assessed.refreshRecommended, true);
  assert.deepEqual(aged.keys, initial.keys);
  assert.equal(aged.decision.signature, initial.decision.signature);
  assert.equal(aged.decision.notice.key, 'madonnaTrial.appliedRefresh');
  assert.deepEqual(context(data, true, 'now', MIDNIGHT).keys, initial.keys);
  const outdated = context(data, true, 'now', MIDNIGHT + 48 * 60 * 60_000);
  assert.equal(outdated.assessed.reason, 'different-day');
  assert.deepEqual(outdated.keys, []);
  const opened = context({ ...data, items: data.items.map(item => ({ ...item, rawStatus: 'Aperto', rawCode: '1' })) }, true);
  const manual = ['piste:60~Graffer'];
  assert.deepEqual(mergeCurrentClosures(manual, {
    enabled: true, eligible: opened.decision.applied, validUntil: opened.assessed.validUntil, keys: opened.keys,
  }, 'now', NOW), manual);
});
