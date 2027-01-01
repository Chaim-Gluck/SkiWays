import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createListedStatusHandler } from '../server/listedStatusHandler';
import { monterosaHours } from '../server/monterosaHours';
import { parseZermattLists, ZERMATT_PAGES } from '../server/zermattHtml';
import { createListedAssessor } from '../src/dev/listedAssessment';
import { listedResort } from '../src/dev/listedResorts';
import { ListedDataError, listedReportLife, readListedPreview, type ListedPreview, type ListedState } from '../src/dev/listedStatus';
import { parseLiftHours, reportedLiftHours } from '../src/routing/liftClosing';
import type { ResortGraph } from '../src/types/domain';

const ZERMATT = listedResort('cervinia-zermatt')!;
const graph = JSON.parse(readFileSync(new URL('../public/resorts/cervinia-zermatt/graph.json', import.meta.url), 'utf8')) as ResortGraph;
const AT = '2027-01-01T08:00:00.000Z';
const NOW = Date.parse(AT);

const lift = (id: number, name: string, state = 'Open', hours = '08:30 - 16:20') => `<div class="accordion-item facilities-collapse-item">
  <button data-bs-target="#accordion-liftsCollapse${id}"><span class="facilities-collapse-item__name">${name}</span>
  <span class="facilities-collapse-item__text">${state}</span><span>${hours}</span><span class="facilities-collapse-item__name">${name}</span></button></div>`;
const piste = (number: string, name: string, state = 'Open', grade = 'Easy slope') => `<li class="facilities-pist-item"><div><span class="hyphenate">${grade}</span></div>
  <span class="text-nowrap"> ${number} </span><span class="font-default-bold">${name}</span><span><span class="facilities-collapse-item__text">${state}</span></span></li>`;
const list = (i: number, inside = lift(i, `Lift ${i}`) + piste(String(i), `Piste ${i}`), updated = '01.01.2027 - 08:20 h') =>
  JSON.stringify({ html: `<time datetime="27-01-01"> ${updated} </time>${inside}` });
const lists = (change: Record<number, string> = {}) => ZERMATT_PAGES.map((_, i) => change[i] ?? list(i));

test('the Zermatt lists keep operator IDs, hours and the three states for both countries', () => {
  const report = parseZermattLists(lists({
    0: list(0, lift(7, 'A &amp; B', 'in preparation') + piste('6', 'Easy run', 'Closed') + piste('6', 'Easy run', 'Open', 'Medium-difficulty slope') + piste('3.0', 'Same') + piste('3.00', 'Same', 'soon')
      + '<div class="facilities-collapse-item"><button data-bs-target="#accordion-otherCollapse9"></button></div>'),
  }), AT);
  assert.deepEqual(report.rows.slice(0, 5).map(row => [row.id, row.name, row.status, row.hours]), [
    ['lift:7', 'A & B', 'preparation', '08:30 - 16:20'], ['piste:rothorn:6:easy-run:easy-slope', '6 Easy run', 'closed', null],
    ['piste:rothorn:6:easy-run:medium-difficulty-slope', '6 Easy run', 'open', null], ['piste:rothorn:3-0:same:easy-slope', '3.0 Same', 'open', null],
    ['piste:rothorn:3-00:same:easy-slope', '3.00 Same', 'unknown', null],
  ]);
  assert.equal(report.sourceUpdatedAt, '2027-01-01T07:20:00.000Z');
  assert.equal(report.rows.at(-1)?.area, 'valtournenche');
});

test('a changed or unfinished Zermatt report is refused, and an old one counts from its own time', () => {
  for (const pages of [lists().slice(1), lists({ 2: '<html>' }), lists({ 2: '{}' }), lists({ 2: list(2, lift(2, 'Only')) }), lists({ 2: list(2, piste('1', 'Only')) }), lists({ 2: list(0) })]) {
    assert.throws(() => parseZermattLists(pages, AT), ListedDataError);
  }
  assert.equal(parseZermattLists(lists({ 1: list(1, undefined, 'soon') }), AT).sourceUpdatedAt, null);
  const old = parseZermattLists(lists({ 3: list(3, undefined, '30.12.2026 - 16:00 h') }), AT);
  assert(listedReportLife(old)!.validUntil <= NOW + 24 * 3_600_000);
  assert(listedReportLife(old)!.freshUntil < NOW);
});

const assess = (states: Record<string, ListedState>, hours: Record<string, string> = {}) => {
  const report: ListedPreview = { retrievedAt: AT, sourceUpdatedAt: null, rows: ZERMATT.reviewed.map(({ source }) => ({
    ...source, hours: hours[source.id] ?? null, status: states[source.id] ?? states.rest ?? 'open' })) };
  const result = createListedAssessor(ZERMATT)(report, graph, NOW + 60_000);
  return { ...result, edges: graph.edges.filter(edge => result.closedEdgeIds.includes(edge.id)) };
};
const ids = (area: string, name: string) => ZERMATT.reviewed.filter(({ source }) => source.area === area && source.name === name).map(({ source }) => source.id);

test('every reviewed Zermatt match resolves on the shipped map without shared ownership', () => {
  const all = assess({ rest: 'closed' });
  assert.deepEqual([all.reason, all.heldItems], ['ready', []]);
  assert.deepEqual(['lift', 'piste'].map(kind => ZERMATT.reviewed.filter(entry => entry.source.kind === kind).length), [32, 98]);
  assert(ZERMATT.reviewed.every(entry => ZERMATT.areas.some(area => area.id === entry.source.area)));
  assert(all.edges.every(edge => !edge.synthetic && !edge.custom));
});

test('the same piste number in Switzerland and Italy stays two pistes', () => {
  const names = (area: string, name: string) => {
    const [id] = ids(area, name);
    return [...new Set(assess({ [id]: 'closed' }).edges.map(edge => edge.pisteName))];
  };
  assert.deepEqual(names('rothorn', '7 Standard'), ['Standard']);
  assert.deepEqual(names('valtournenche', '7 Rientro 1'), ['Rientro 1']);
  assert.deepEqual(names('cervinia', '7 Ventina Ghiacciaio'), ['Ventina Ghiacciaio']);
  const [easy, medium] = ids('rothorn', '6 Easy run');
  assert.deepEqual(assess({ [easy]: 'closed' }).edges, [], 'two rows for one mapped piste must agree');
  assert(assess({ [easy]: 'closed', [medium]: 'closed' }).edges.length > 0);
});

test('lifts that share a name on the map close one at a time', () => {
  const ways = (area: string, name: string) => [...new Set(assess({ [ids(area, name)[0]]: 'closed' }).edges.map(edge => edge.liftWayId))];
  assert.deepEqual(ways('cervinia', 'Plan Maison'), [22341545]);
  assert.deepEqual(ways('cervinia', 'Breuil-Cervinia - Plan Maison'), [22341548]);
  assert.deepEqual(ways('glacier', 'Furi - Schwarzsee'), [46715051]);
  assert.deepEqual(ways('glacier', 'Schwarzsee - Furgg'), [333301451]);
  assert.deepEqual(ways('rothorn', 'Tufternkumme - Rothorn'), [903540908]);
  assert.deepEqual(ways('rothorn', 'Leisee-Shuttle').sort(), [359525366, 359525370]);
  const [furi] = ids('glacier', 'Furi - Schwarzsee');
  const hours = reportedLiftHours(assess({}, { [furi]: '08:40 - 16:20' }).reviewedItems);
  assert(hours.size > 1 && [...hours.values()].every(value => value.closeMin === 16 * 60 + 20));
});

const entry = (title: string, ...lines: string[]) => `<p><strong><em>${title}</em></strong></p><ul>${lines.map(line => `<li>${line}</li>`).join('')}</ul>`;

test('the Monterosa timetable gives one closing time per lift, and the last ride up counts', () => {
  const hours = monterosaHours([
    entry('Gondola Champoluc-Crest (1)', '8.45 \u2013 17.00 (last uplift at 4.45pm)', 'Extra runs: click here!'),
    entry('Tapis Roulant Fontaney 1 and 2 (2-3)', '9.00 \u2013 16.50'),
    entry('Funifor Passo dei Salati-Punta Indren (31)', '9.15 \u2013 15.45 (last uplift from Staffal to Indren at 3.00pm)'),
    entry('Gondola Alagna-Pianalunga (42)', '8.45 \u2013 16.45 Weekdays', '8.00 \u2013 16.45 Holidays', 'Last ride up from Alagna to Gressoney for skiers at 4.00pm'),
    entry('Funifor Pianalunga-Cimalegna-Passo dei Salati (41)', '9.00 \u2013 16.30', 'Last ride up from Pianalunga at 4.15pm and last ride down from Passo dei Salati at 4.30pm'),
    entry('Chairlift Moos (25)', '8.45 \u2013 16.45 Weekdays', '8.45 \u2013 17.00 Holidays'),
    entry('Somewhere else (9)', '9.00 \u2013 16.30'), entry('New lift (99)', '9.00 \u2013 16.30'),
  ].join(''));
  assert.deepEqual(Object.fromEntries(hours), {
    'lift:champoluc-crest': '08:45 - 16:45', 'lift:fontaney-1': '09:00 - 16:50', 'lift:fontaney-2': '09:00 - 16:50',
    'lift:passo-dei-salati-indren': '09:15 - 15:45', 'lift:alagna-pianalunga': '08:45 - 16:45', 'lift:pianalunga-cimalegna-salat': '09:00 - 16:15',
  });
  assert([...hours.values()].every(value => parseLiftHours(value)));
  assert.equal(monterosaHours('').size, 0);
});

test('the Monterosa report never waits for its timetable', async () => {
  const icon = (type: string, title: string) => `<div data-status="open" data-type="${type}" title="${title}"></div>`;
  const map = icon('lift', 'MOOS') + icon('slope', 'A') + icon('lift', 'L2') + icon('slope', 'B') + icon('lift', 'L3') + icon('slope', 'C');
  for (const [status, expected] of [[200, '08:45 - 16:45'], [500, null]] as const) {
    const handler = createListedStatusHandler({ now: () => NOW, fetcher: async input => String(input).includes('/schedules-')
      ? new Response(entry('Chairlift Moos (25)', '8.45 \u2013 16.45'), { status, headers: { 'Content-Type': 'text/html' } })
      : new Response(map, { headers: { 'Content-Type': 'text/html' } }) });
    const reply = await handler('monterosa-ski', 'GET', () => {});
    assert.equal(reply.status, 200);
    assert.equal(readListedPreview(JSON.parse(reply.body), listedResort('monterosa-ski')!.areas).rows[0].hours, expected);
  }
});
