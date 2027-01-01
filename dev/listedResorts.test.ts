import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createListedStatusHandler } from '../server/listedStatusHandler';
import { ARLBERG_PAGES, parseArlbergTables } from '../server/arlbergHtml';
import { parseMonterosaPage } from '../server/monterosaHtml';
import { parseSoeldenPage } from '../server/soeldenHtml';
import { parseTonalePages } from '../server/tonaleHtml';
import { createListedAssessor } from '../src/dev/listedAssessment';
import { listedResort, LISTED_RESORTS } from '../src/dev/listedResorts';
import { ListedDataError, readListedPreview, type ListedPreview, type ListedRow } from '../src/dev/listedStatus';
import type { ResortGraph } from '../src/types/domain';

const AT = '2026-12-28T12:00:00.000Z';
const NOW = Date.parse(AT);
const graphs = new Map(['soelden', 'passo-tonale', 'monterosa-ski', 'st-anton-arlberg'].map(id => [id,
  JSON.parse(readFileSync(new URL(`../public/resorts/${id}/graph.json`, import.meta.url), 'utf8')) as ResortGraph]));
const report = (rows: ListedRow[]): ListedPreview => ({ retrievedAt: AT, sourceUpdatedAt: null, rows });
const row = (resortId: string, id: string, status: ListedRow['status']): ListedRow => {
  const entry = listedResort(resortId)!.reviewed.find(entry => entry.source.id === id);
  assert(entry, id);
  return { ...entry.source, status, hours: null };
};
const closed = (resortId: string, rows: ListedRow[]) => {
  const graph = graphs.get(resortId)!;
  const result = createListedAssessor(listedResort(resortId)!)(report(rows), graph, NOW);
  return { ...result, edges: result.closedEdgeIds.map(id => graph.edges.find(edge => edge.id === id)!) };
};

const soelden = (groups: Record<string, [string, string][]> = {}, slopes: Record<string, [string, string][]> = {}) => {
  const block = (title: string, extra: Record<string, [string, string][]>) => Object.fromEntries(['130493', '130491', '130492'].map(id => [`group_${id}`, {
    items: (extra[id] ?? [[title, 'open']]).map(([name, state]) => ({
      title: name, state, text: 'Operating time: 09:00 - 15:45<br>Last descent: 15:45', difficulty: { label: 'Black' },
    })),
  }]));
  const data = JSON.stringify({ items: [
    { card: { slug: 'live-info-status:lifts' }, detail: { data: { groups: block('6SK Example', groups) } } },
    { card: { slug: 'live-info-status:slopes' }, detail: { data: { groups: block('Piste Nr. 99', slopes) } } },
  ] });
  return `<div data-data="${data.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"></div>`;
};
const TONALE = ['Tem\u00f9', 'Ponte di Legno', 'Passo Tonale', 'Ghiacciaio Presena'];
const tonale = (from: number, areas = TONALE, state = 'is-open') => areas.map((area, i) => `<section class="pagina-live-overview__location">
  <h3>${area}</h3><table><tr><th>Status</th></tr><tr class="pagina-live-overview__row ${state}" data-live-item-id="${from + i}">
  <td data-label="Name">Item ${i}</td></tr></table></section>`).join('');
const icon = (type: string, title: string, status = 'open') => `<div class='skirama-icon' data-status='${status}' data-type='${type}' title='${title}'></div>`;
const monterosa = ['A', 'B', 'C'].map(name => icon('lift', `Lift ${name}`) + icon('link', 'Lift A') + icon('slope', `Slope ${name}`)).join('');

test('the S\u00f6lden page is read by sector, and two rows for one piste number count only while they agree', () => {
  const { rows } = parseSoeldenPage(soelden({}, { 130491: [['Piste Nr. 19', 'open'], ['Piste Nr. 19', 'closed'], ['Piste Nr. 20', 'closed'], ['Piste Nr. 21', 'odd']] }), AT);
  assert.deepEqual(rows.filter(entry => entry.area === 'giggijoch').map(entry => [entry.id, entry.status, entry.category, entry.hours]), [
    ['lift:giggijoch:6sk-example', 'open', null, '09:00 - 15:45'], ['piste:giggijoch:piste-nr-19', 'unknown', 'Black', '09:00 - 15:45'],
    ['piste:giggijoch:piste-nr-20', 'closed', 'Black', '09:00 - 15:45'], ['piste:giggijoch:piste-nr-21', 'unknown', 'Black', '09:00 - 15:45'],
  ]);
  for (const page of ['<main></main>', soelden({ 130493: [] }), soelden().replaceAll('group_130491', 'group_1')]) {
    assert.throws(() => parseSoeldenPage(page, AT), ListedDataError);
  }
});

test('the Tonale pages keep the operator IDs, and a missing section is refused', () => {
  const { rows } = parseTonalePages(tonale(10), tonale(20, TONALE, 'is-closed'), AT);
  assert.deepEqual(rows.map(entry => entry.id), [10, 11, 12, 13].map(id => `lift:${id}`).concat([20, 21, 22, 23].map(id => `piste:${id}`)));
  assert(rows.every(entry => entry.status === (entry.kind === 'lift' ? 'open' : 'closed')));
  assert(parseTonalePages(tonale(10, TONALE, ''), tonale(20), AT).rows.slice(0, 4).every(entry => entry.status === 'unknown'));
  assert.throws(() => parseTonalePages(tonale(10), tonale(20, TONALE.slice(1)), AT), ListedDataError);
  assert.throws(() => parseTonalePages(tonale(10, ['Elsewhere', ...TONALE.slice(1)]), tonale(20), AT), ListedDataError);
});

test('the Monterosa map is read by valley, and a piste reserved for training is closed to the public', () => {
  const { rows } = parseMonterosaPage(monterosa.replace(icon('slope', 'Slope B'), icon('slope', 'Slope B ', 'open reserved') + icon('slope', 'Odd', 'soon')), AT);
  assert.deepEqual(rows.map(entry => [entry.id, entry.area, entry.status, entry.reserved]), [
    ['lift:lift-a', 'ayas', 'open', undefined], ['piste:slope-a', 'ayas', 'open', undefined],
    ['lift:lift-b', 'gressoney', 'open', undefined], ['piste:slope-b', 'gressoney', 'closed', true], ['piste:odd', 'gressoney', 'unknown', undefined],
    ['lift:lift-c', 'alagna', 'open', undefined], ['piste:slope-c', 'alagna', 'open', undefined],
  ]);
  for (const page of ['', icon('lift', 'Only') + icon('slope', 'One'), monterosa + icon('lift', 'Lift D'), monterosa.replace('Lift B', 'Lift A')]) {
    assert.throws(() => parseMonterosaPage(page, AT), ListedDataError);
  }
  assert.throws(() => readListedPreview(report([{ ...rows[0], reserved: true }]), listedResort('monterosa-ski')!.areas), ListedDataError);
});

const arlbergRow = (id: string | null, name: string, state: string) => `<tr><td headers="liveInfoTable-name"><b>${name}</b></td>
  <td headers="liveInfoTable-state"><span></span> ${state} </td><td headers="liveInfoTable-${id?.startsWith('R') ? 'difficulty' : 'type'}">${id?.startsWith('R') ? 'easy' : 'T-bar'}</td>
  <td headers="liveInfoTable-uptime">09:00 - 16:00</td>${id ? `<td><button data-facilities-map-table-link="https://example.test/?focus=${id}_group&amp;lang=en"></button></td>` : ''}</tr>`;
const arlberg = (change: (rows: string, table: number) => string = rows => rows) => ARLBERG_PAGES.map((page, i) => JSON.stringify({
  success: true, html: `<table><tbody>${change(arlbergRow(`${page.includes('/lifts?') ? 'L' : 'R'}_${i}`, `Item ${i}`, 'open'), i)}</tbody></table>`,
}));

test('the Ski Arlberg tables keep the operator IDs by region, skip a nameless row and refuse a missing table', () => {
  const { rows } = parseArlbergTables(arlberg((html, i) => i === 1 ? html + arlbergRow('R_90', '', 'closed') + arlbergRow('R_91', '4 Tobelroute', 'closed')
    + arlbergRow('R_92', 'Park', 'Unknown') : html), AT);
  assert.deepEqual(rows.map(entry => [entry.id, entry.area, entry.status]), [
    ['lift:L_0', 'st-anton', 'open'], ['piste:R_1', 'st-anton', 'open'], ['piste:R_91', 'st-anton', 'closed'], ['piste:R_92', 'st-anton', 'unknown'],
    ['lift:L_2', 'lech-zuers', 'open'], ['piste:R_3', 'lech-zuers', 'open'], ['lift:L_4', 'warth-schroecken', 'open'], ['piste:R_5', 'warth-schroecken', 'open'],
  ]);
  for (const tables of [arlberg().slice(1), arlberg((html, i) => i === 5 ? '' : html), arlberg().with(2, '{"success":false}'), arlberg().with(2, '<html>'),
    arlberg((html, i) => i === 3 ? html + arlbergRow(null, 'No ID', 'open') : html)]) {
    assert.throws(() => parseArlbergTables(tables, AT), ListedDataError);
  }
});

test('every reviewed match in the four resorts resolves on the shipped map without shared ownership', () => {
  for (const [resortId, lifts, pistes] of [['soelden', 31, 49], ['passo-tonale', 25, 44], ['monterosa-ski', 25, 35], ['st-anton-arlberg', 81, 193]] as const) {
    const { reviewed, areas } = listedResort(resortId)!;
    const result = closed(resortId, reviewed.map(entry => row(resortId, entry.source.id, 'closed')));
    assert.equal(result.reason, 'ready');
    assert.deepEqual(result.heldItems, [], resortId);
    assert.deepEqual(['lift', 'piste'].map(kind => reviewed.filter(entry => entry.source.kind === kind).length), [lifts, pistes], resortId);
    assert(reviewed.every(entry => areas.some(area => area.id === entry.source.area)));
    assert(result.edges.every(edge => !edge.synthetic && !edge.custom));
  }
});

test('numbered pistes close whole, with the links inside their mapped areas and nothing of a neighbour', () => {
  const two = closed('soelden', [row('soelden', 'piste:gaislachkogl:piste-nr-2', 'closed')]).edges;
  assert(two.some(edge => edge.skeletonArm) && two.some(edge => edge.kind === 'piste' && !edge.area));
  assert(two.every(edge => edge.pisteRef === '2' || edge.pisteName === '2'));
  const names = (id: string) => new Set(closed('passo-tonale', [row('passo-tonale', id, 'closed')]).edges.map(edge => edge.color));
  assert.deepEqual([names('piste:3426'), names('piste:3427')], [new Set(['blue']), new Set(['red'])]);
  const presena = closed('passo-tonale', [row('passo-tonale', 'lift:3465', 'closed')]).edges;
  assert.deepEqual(new Set(presena.map(edge => edge.liftWayId)), new Set([32873521, 52302204]));
});

test('a lift mapped as two pieces meeting at a station closes whole, both ways', () => {
  for (const [resortId, name, count] of [['st-anton-arlberg', 'Schindlergratbahn', 4], ['soelden', 'Zentrum Shuttle', 4], ['soelden', 'SL Gaislachalm', 2]] as const) {
    const entry = listedResort(resortId)!.reviewed.find(entry => entry.source.kind === 'lift' && entry.source.name === name)!;
    assert.equal(closed(resortId, [row(resortId, entry.source.id, 'closed')]).edges.length, count, name);
    const graph = graphs.get(resortId)!;
    const drop = graph.edges.find(edge => edge.liftName === name.replace(/^SL /, '') && !edge.isDownload)!;
    const changed = createListedAssessor(listedResort(resortId)!)(report([row(resortId, entry.source.id, 'closed')]), { ...graph, edges: graph.edges.filter(edge => edge !== drop) }, NOW);
    assert.deepEqual([changed.closedEdgeIds, changed.heldItems.map(item => item.reason)], [[], ['graph-changed']]);
  }
});

test('rows for the same mapped piste close it only together', () => {
  for (const [resortId, a, b] of [
    ['soelden', 'piste:gaislachkogl:piste-nr-1a', 'piste:gaislachkogl:piste-nr-1b'],
    ['passo-tonale', 'piste:3433', 'piste:3434'], ['monterosa-ski', 'piste:jolanda-parte-alta', 'piste:jolanda-parte-bassa'],
  ] as const) {
    assert(closed(resortId, [row(resortId, a, 'closed'), row(resortId, b, 'closed')]).closedEdgeIds.length, a);
    const mixed = closed(resortId, [row(resortId, a, 'closed'), row(resortId, b, 'open')]);
    assert.deepEqual(mixed.closedEdgeIds, []);
    assert(mixed.heldItems.every(item => item.reason === 'peers-disagree'));
  }
});

test('the shared endpoint reads each resort from its own fixed pages, and one failed page fails the report', async () => {
  const pages: Record<string, string> = {
    'https://www.soelden.com/en/live-information/status?card=lifts': soelden(),
    'https://www.pontedilegnotonale.com/en/ski-area/lifts/': tonale(10), 'https://www.pontedilegnotonale.com/en/ski-area/runs/': tonale(20),
    'https://monterosaski.eu/en/in-tempo-reale/skirama/monterosa-ski-3-valli': monterosa,
    'https://monterosaski.eu/en/schedules-monterosa-ski-area-19384': '<p></p>',
  };
  ARLBERG_PAGES.forEach((page, i) => { pages[page] = arlberg()[i]; });
  const html = (body: string, status = 200) => new Response(body, { status, headers: { 'Content-Type': body.startsWith('{') ? 'application/json' : 'text/html; charset=utf-8' } });
  const requested: string[] = [];
  const handler = createListedStatusHandler({ now: () => NOW, fetcher: async (input, init) => {
    requested.push(String(input));
    assert.equal(init?.method, ARLBERG_PAGES.includes(String(input)) ? 'POST' : 'GET');
    return html(pages[String(input)]);
  } });
  for (const { resortId, areas } of LISTED_RESORTS.filter(resort => graphs.has(resort.resortId))) {
    const reply = await handler(resortId, 'GET', () => {});
    assert.equal(reply.status, 200, resortId);
    assert.equal(readListedPreview(JSON.parse(reply.body), areas).retrievedAt, AT);
  }
  assert.deepEqual(requested.sort(), Object.keys(pages).sort());
  const failing = createListedStatusHandler({ now: () => NOW, fetcher: async input => html('', String(input).endsWith('/runs/') ? 500 : 200) });
  assert.equal((await failing('passo-tonale', 'GET', () => {})).status, 503);
});
