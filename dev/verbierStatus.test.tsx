import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createInstance } from 'i18next';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { createListedStatusHandler } from '../server/listedStatusHandler';
import { parseVerbierPage } from '../server/verbierHtml';
import { ListedStatusReport } from '../src/components/ListedStatusReport';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { createListedAssessor } from '../src/dev/listedAssessment';
import { listedResort } from '../src/dev/listedResorts';
import { ListedDataError, type ListedPreview, type ListedRow } from '../src/dev/listedStatus';
import { trialOpenEvidence } from '../src/dev/statusTrial';
import { planRoutes } from '../src/routing/plan';
import type { ResortGraph } from '../src/types/domain';

const VERBIER = listedResort('verbier-4vallees')!;
const graph: ResortGraph = JSON.parse(readFileSync(new URL('../public/resorts/verbier-4vallees/graph.json', import.meta.url), 'utf8'));
const AT = '2026-12-28T12:00:00.000Z';
const NOW = Date.parse(AT);
const assess = createListedAssessor(VERBIER);

const item = (name: string, category: string, state: string, hours = '') => `<section class="facility-item stretch-link">
  <h3 class="facility-item__title"> ${name} </h3><div class="h5 facility-item__subtitle"> ${category} </div>
  ${hours && `<div class="times"> ${hours} </div>`}<span class="circle-icon__icon icon icon-${state}" title="${state}"></span></section>`;
const AREAS = ['Verbier', 'La Tzoumaz', 'Bruson', '4 Vall\u00e9es'];
const page = (extra: Record<string, string> = {}, updated = '28.12.2026 12:55', areas = AREAS) => `<main>${['Lifts', 'Slopes'].flatMap(group =>
  areas.map((area, i) => {
    const id = `${group === 'Lifts' ? 'facilities' : 'slopes'}${10 + i}`;
    return `<button data-bs-target="#${id}"><h2>${group} in ${area}</h2></button><div id="${id}">${extra[`${group} in ${area}`]
      ?? item(`Example ${i}`, group === 'Lifts' ? 'Ski lift' : 'Red', 'open')}</div>`;
  })).join('')}<div class="small">Last update ${updated}</div></main>`;

const row = (id: string, status: ListedRow['status']): ListedRow => {
  const entry = VERBIER.reviewed.find(entry => entry.source.id === id);
  assert(entry, id);
  return { ...entry.source, status, hours: null };
};
const report = (rows: ListedRow[], sourceUpdatedAt: string | null = AT): ListedPreview => ({ retrievedAt: AT, sourceUpdatedAt, rows });

test('the Verbier page is read by sector, with its states, hours and own update time', () => {
  const snapshot = parseVerbierPage(page({
    'Lifts in Verbier': item('M\u00e9dran 2', 'Cable car', 'in-preparation', '08:45 - 16:15') + item('Moulins', 'Ski lift', 'closed') + item('Odd', 'Ski lift', 'mystery'),
    'Slopes in Verbier': item('Chaux', 'Blue', 'open') + item('Chaux', 'Red', 'closed'),
  }), AT);
  assert.equal(snapshot.sourceUpdatedAt, '2026-12-28T11:55:00.000Z');
  assert.deepEqual(snapshot.rows.filter(row => row.area === 'verbier').map(row => [row.id, row.status, row.hours]), [
    ['lift:verbier:medran-2:cable-car', 'preparation', '08:45 - 16:15'],
    ['lift:verbier:moulins:ski-lift', 'closed', null], ['lift:verbier:odd:ski-lift', 'unknown', null],
    ['piste:verbier:chaux:blue', 'open', null], ['piste:verbier:chaux:red', 'closed', null],
  ]);
  assert.equal(parseVerbierPage(page({}, 'yesterday'), AT).sourceUpdatedAt, null);
  assert.equal(parseVerbierPage(page({}, '29.12.2026 08:00'), AT).sourceUpdatedAt, null);
});

test('a changed or incomplete Verbier page is refused rather than read as a shorter report', () => {
  assert.throws(() => parseVerbierPage('<main></main>', AT), ListedDataError);
  assert.throws(() => parseVerbierPage(page({}, undefined, AREAS.slice(1)), AT), ListedDataError);
  assert.throws(() => parseVerbierPage(page({}, undefined, ['Zermatt', ...AREAS.slice(1)]), AT), ListedDataError);
  const conflict = parseVerbierPage(page({ 'Lifts in Bruson': item('Moay', 'Ski lift', 'open') + item('Moay', 'Ski lift', 'closed') }), AT);
  assert.equal(conflict.rows.find(row => row.id === 'lift:bruson:moay:ski-lift')?.status, 'unknown');
});

test('every reviewed Verbier match resolves on the shipped map without shared ownership', () => {
  const summary = assess(report(VERBIER.reviewed.map(entry => row(entry.source.id, 'closed'))), graph, NOW);
  assert.equal(summary.reason, 'ready');
  assert.deepEqual(summary.heldItems, []);
  const count = (kind: string) => Object.fromEntries(VERBIER.areas.map(({ id }) =>
    [id, VERBIER.reviewed.filter(entry => entry.source.kind === kind && entry.source.area === id).length]));
  assert.deepEqual(count('lift'), { verbier: 16, 'la-tzoumaz': 6, bruson: 4, '4-vallees': 31 });
  assert.deepEqual(count('piste'), { verbier: 21, 'la-tzoumaz': 7, bruson: 9, '4-vallees': 38 });
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  for (const id of summary.closedEdgeIds) assert(!edges.get(id)!.synthetic && !edges.get(id)!.custom);
});

test('only closed or in-preparation terrain is shut, and one lift in two sections closes whole', () => {
  const express = assess(report([row('lift:verbier:chaux-express:telemixte', 'closed')]), graph, NOW);
  assert.deepEqual(new Set(express.closedEdgeIds.map(id => graph.edges.find(edge => edge.id === id)!.liftName)), new Set(['Chaux-Express', 'Chaux Express']));
  for (const status of ['open', 'unknown'] as const) {
    assert.deepEqual(assess(report([row('lift:verbier:funispace:funispace', status)]), graph, NOW).closedEdgeIds, []);
  }
  const itinerary = assess(report([row('piste:verbier:col-des-mines:yellow', 'closed')]), graph, NOW).closedEdgeIds;
  assert(itinerary.length && itinerary.every(id => graph.edges.find(edge => edge.id === id)!.offPiste));
});

test('the FIS piste closes only when all three of its reported sections are closed', () => {
  const ids = ['inferieure', 'intermediaire', 'superieure'].map(part => `piste:verbier:fis-${part}:black`);
  assert(assess(report(ids.map(id => row(id, 'closed'))), graph, NOW).closedEdgeIds.length > 0);
  assert(assess(report([row(ids[0], 'preparation'), row(ids[1], 'closed'), row(ids[2], 'closed')]), graph, NOW).closedEdgeIds.length > 0);
  const mixed = assess(report([row(ids[0], 'open'), row(ids[1], 'closed'), row(ids[2], 'closed')]), graph, NOW);
  assert.deepEqual(mixed.closedEdgeIds, []);
  assert(mixed.heldItems.every(held => held.reason === 'peers-disagree'));
});

test('a closed Verbier lift leaves Now routes, and an old report closes nothing', () => {
  const rows = [row('lift:verbier:mont-gele:aerial-cableway', 'closed')];
  const current = assess(report(rows), graph, NOW);
  const up = graph.edges.find(edge => edge.liftName === 'Mont-Gel\u00e9' && !edge.isDownload)!;
  const plan = (closedKeys: string[]) => planRoutes(graph, {
    resortId: graph.resortId, fromNodeId: up.from, toNodeId: up.to, timing: { mode: 'now' }, prefs: DEFAULT_PREFERENCES, closedKeys,
  }, new Date('2026-12-28T10:00:00Z')).routes;
  assert(plan([]).some(route => route.legs.some(leg => leg.edgeId === up.id)));
  assert(plan([...current.closedKeys]).every(route => route.legs.every(leg => leg.edgeId !== up.id)));
  assert.deepEqual(assess(report(rows), graph, Date.parse('2026-12-28T23:30:00Z')).closedKeys, current.closedKeys);
  const outdated = assess(report(rows), graph, Date.parse('2026-12-30T08:00:00Z'));
  assert.equal(outdated.reason, 'different-day');
  assert.deepEqual(outdated.closedKeys, []);
  // The operator hasn't updated since two days ago, however recently the page was fetched.
  assert.deepEqual(assess(report(rows, '2026-12-26T10:00:00.000Z'), graph, NOW).closedKeys, []);
});

test('in preparation shuts terrain like a closure until opening, but an overdue report keeps only real closures', () => {
  const rows = [row('lift:verbier:mont-gele:aerial-cableway', 'preparation'), row('lift:verbier:moulins:ski-lift', 'closed')];
  const edgesOf = (name: string) => graph.edges.filter(edge => edge.liftName === name).map(edge => edge.id);
  const night = assess(report(rows), graph, Date.parse('2026-12-29T05:00:00Z'));
  for (const name of ['Mont-Gel\u00e9', 'Moulins']) assert(edgesOf(name).every(id => night.closedEdgeIds.includes(id)), name);
  assert.equal(night.reviewedItems.find(item => item.name === 'Mont-Gel\u00e9')?.state, 'preparation');
  assert(!trialOpenEvidence(night, true).open.size);
  const overdue = assess(report(rows), graph, Date.parse('2026-12-29T09:00:00Z'));
  assert(overdue.refreshRecommended);
  assert(edgesOf('Moulins').every(id => overdue.closedEdgeIds.includes(id)));
  assert(edgesOf('Mont-Gel\u00e9').every(id => !overdue.closedEdgeIds.includes(id)));
});

test('the shared endpoint serves only known resorts from their fixed page', async () => {
  const requested: string[] = [];
  const handler = createListedStatusHandler({ now: () => NOW, fetcher: async input => {
    requested.push(String(input));
    return new Response(page(), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  } });
  const quiet = () => {};
  for (const id of [undefined, 'zermatt', '__proto__', '../verbier-4vallees']) assert.equal((await handler(id, 'GET', quiet)).status, 404);
  const [first, second] = await Promise.all([handler('verbier-4vallees', 'GET', quiet), handler('verbier-4vallees', 'GET', quiet)]);
  assert.equal(first.status, 200);
  assert.equal(second.body, first.body);
  assert.deepEqual(requested, [VERBIER.sourcePage]);
  assert.equal((await handler('verbier-4vallees', 'POST', quiet)).status, 405);
});

test('the Verbier report credits the operator and separates in preparation from closed', async () => {
  const rows = [row('lift:verbier:medran-2:cable-car', 'preparation'), row('lift:verbier:moulins:ski-lift', 'closed'),
    { ...row('lift:verbier:rouge:ski-lift', 'closed'), id: 'lift:verbier:barnes-line:cable-car', name: 'Barnes Line' }];
  for (const language of ['en', 'he']) {
    const translation = JSON.parse(readFileSync(new URL(`../src/locales/${language}.json`, import.meta.url), 'utf8'));
    const i18n = createInstance();
    await i18n.init({ lng: language, resources: { [language]: { translation } } });
    const render = (now: number) => renderToStaticMarkup(<I18nextProvider i18n={i18n}><ListedStatusReport resort={VERBIER} trial={{
      preview: { snapshot: report(rows), busy: false, error: null, now },
      usableReport: now === NOW, assessment: assess(report(rows), graph, now),
    }} /></I18nextProvider>);
    const html = render(NOW);
    assert(html.includes('T\u00e9l\u00e9verbier SA'));
    assert(html.includes(i18n.t('statusReport.preparingCount', { count: 1 })));
    assert(html.includes(`>${i18n.t('statusReport.viewClosed')}<`));
    assert.equal(html.split(translation.statusReport.notApplied).length - 1, 1);
    assert(!html.includes('listedStatus.') && !html.includes('statusReport.'));
    const old = render(Date.parse('2026-12-30T12:00:00Z'));
    assert(old.includes(translation.statusReport.previous.closed) && old.includes('role="alert"'));
    assert(!old.includes(i18n.t('statusReport.preparingCount', { count: 1 })), 'an old report says nothing about preparation now');
  }
});
