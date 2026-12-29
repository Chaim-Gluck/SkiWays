import assert from 'node:assert/strict';
import { IncomingMessage, ServerResponse, type IncomingHttpHeaders } from 'node:http';
import { Socket } from 'node:net';
import { mock, test } from 'node:test';
import {
  MADONNA_LIFTS_URL, MADONNA_PILOT_PATH, MADONNA_PISTES_URL, MadonnaDataError,
  assessMadonnaObservation, madonnaReportLife, madonnaReading, readMadonnaPreview, requestMadonnaPreview, retainMissingMadonnaRows,
  type MadonnaPreview, type MadonnaRow,
} from '../src/dev/madonnaStatus.ts';
import { DEFAULT_OPENING, openingTime, reportLife } from '../src/dev/reportLife.ts';
import { PilotRequestError } from '../src/dev/cerviniaStatus.ts';
import { loadDevStatusSnapshot, type DevStatusSource } from '../src/dev/statusRequest.ts';
import { parseMadonnaPages } from '../server/madonnaHtml.ts';
import { createMadonnaMiddleware, madonnaStatusPlugin } from './madonnaStatusPlugin.ts';

test('shared loader finishes retention before publishing and surfaces validation failures without mutating prior data', async () => {
  const previous = preview();
  const saved = structuredClone(previous);
  const next = { ...previous, items: previous.items.slice(1) };
  const source: DevStatusSource<MadonnaPreview> = {
    resortId: 'madonna-di-campiglio', load: async () => next, retainMissing: retainMissingMadonnaRows,
    isDataError: error => error instanceof MadonnaDataError,
  };
  const loaded = await loadDevStatusSnapshot(source, previous, new AbortController().signal);
  assert(loaded.items.at(-1)?.missing);
  assert.deepEqual(previous, saved);
  await assert.rejects(loadDevStatusSnapshot({
    ...source, retainMissing: () => { throw new MadonnaDataError('retained record limit'); },
  }, previous, new AbortController().signal), error => error instanceof PilotRequestError && error.code === 'invalid');
  const failure = new Error('Unexpected programmer error');
  await assert.rejects(loadDevStatusSnapshot({
    ...source, retainMissing: () => { throw failure; },
  }, previous, new AbortController().signal), error => error === failure);
  const aborted = new AbortController();
  let retained = false;
  await assert.rejects(loadDevStatusSnapshot({
    ...source,
    load: async () => { aborted.abort(); return next; },
    retainMissing: () => { retained = true; return next; },
  }, previous, aborted.signal), { name: 'AbortError' });
  assert.equal(retained, false);
  assert.deepEqual(previous, saved);
});

const FETCHED = '2026-11-18T10:04:00.000Z';
const PAGE_CLOCKS = { lifts: FETCHED, pistes: '2026-11-18T10:04:02.000Z' };
const HEADERS = {
  lift: ['N.', 'Tipo', 'Nome impianto', 'Stato', 'Orari di servizio', "Periodo d'apertura", 'Accedi alle piste', 'Code', 'Tempo risalita', 'Quote partenza - arrivo'],
  piste: ['N.', 'Tipo', 'Nome pista', 'Stato', 'Lunghezza', 'Dislivello', "Periodo d'apertura"],
};
const LOCALITIES = ['R_MC', 'R_PI', 'R_FM'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

interface SourceRow {
  id: string;
  ref?: string;
  name?: string;
  type?: string;
  status?: string;
  code?: string | null;
  hours?: string;
  period?: string;
  length?: string;
  drop?: string;
}

function sourceRow(kind: MadonnaRow['kind'], row: SourceRow): string {
  const values = [
    row.ref ?? '72', row.type ?? (kind === 'lift' ? 'Cabinovia' : 'Pista blu'),
    row.name ?? 'Synthetic service', row.status ?? 'Chiuso',
    ...(kind === 'lift' ? [row.hours ?? '08:30:00 - 16:30', row.period ?? '21/11/26 - 22/11/26', '', '-', '4 min', '1200 - 1500 mt.']
      : [row.length ?? '4830 m', row.drop ?? '610 m', row.period ?? '21/11/2026 - 22/11/2026']),
  ];
  return `<tr class="py-3 tr-data" data-index="${esc(row.id)}">${values.map((value, i) =>
    `<td${i === 3 && row.code !== null ? ` data-state="${esc(row.code ?? '0')}"` : ''}>${esc(value)}</td>`,
  ).join('')}</tr>`;
}

// Synthetic structural fixtures, not a copied operator page or evidence of live open states.
function page(kind: MadonnaRow['kind'], groups: SourceRow[][], order = [0, 1, 2]): string {
  const prefix = kind === 'lift' ? 'lifts' : 'slopes';
  return `<!doctype html><html><head><meta property="article:modified_time" content="2099-01-01"></head><body>
    <section id="${prefix}-test123">${order.map(i => `
    <div data-locality="${LOCALITIES[i]}"><table id="tb-${prefix}-test123-${i + 1}">
      <thead><tr>${HEADERS[kind].map(label => `<td>${esc(label)}</td>`).join('')}</tr></thead>
      <tbody>${groups[i].map(row => sourceRow(kind, row)).join('')}</tbody>
    </table></div>`).join('')}</section></body></html>`;
}

function fixture() {
  return {
    lifts: page('lift', [
      [{ id: 'opaque-a', name: "Synthetic & 'one'" }, { id: 'shared-one', name: 'Same physical stage' }],
      [{ id: 'shared-two', name: 'Same physical stage' }, { id: 'zip', type: 'Forest Zip Line', hours: '00:00 - 00:00' }],
      [{ id: 'carpet', type: 'Tapis roulant', hours: '08:30 - 16:30, weather permitting' }],
    ], [2, 0, 1]),
    pistes: page('piste', [
      [{ id: 'opaque-a', type: 'Pista blu' }],
      [{ id: 'park', type: 'Snowpark', ref: '', length: '1.234,5 m', drop: '' }],
      [{ id: 'route', type: 'Percorso' }, { id: 'family', type: 'Family Park' }, { id: 'fun', type: 'Fun' }, { id: 'sled', type: 'Slittino' }],
    ]),
  };
}

function preview(): MadonnaPreview {
  const html = fixture();
  return parseMadonnaPages(html.lifts, html.pistes, PAGE_CLOCKS);
}

function observation(lifts: string, pistes = lifts): MadonnaPreview {
  return { ...preview(), fetchedAt: [lifts, pistes].sort()[1], pageFetchedAt: { lifts, pistes } };
}

test('parses all three identified areas, opaque IDs, duplicate refs/stages and special activities', () => {
  const result = preview();
  assert.equal(result.items.length, 11);
  assert.equal(result.items.filter(row => row.kind === 'lift').length, 5);
  assert.deepEqual([...new Set(result.items.map(row => row.area))].sort(), ['folgarida-marilleva', 'madonna', 'pinzolo']);
  const stage = result.items.filter(row => row.name === 'Same physical stage');
  assert.equal(stage.length, 2);
  assert.equal(stage[0].ref, stage[1].ref);
  assert.notEqual(stage[0].id, stage[1].id);
  assert.deepEqual(stage.map(row => row.area), ['madonna', 'pinzolo']);
  assert.equal(result.items.filter(row => row.sourceId === 'opaque-a').length, 2);
  for (const type of ['Forest Zip Line', 'Tapis roulant', 'Snowpark', 'Percorso', 'Family Park', 'Fun', 'Slittino']) {
    assert(result.items.some(row => row.sourceType === type), type);
  }
  assert.equal(result.items.find(row => row.sourceId === 'park')?.lengthM, 1234.5);
  assert.equal(result.items.find(row => row.sourceId === 'park')?.dropM, null);
  assert.equal(result.items.find(row => row.sourceId === 'zip')?.hours, null);
  assert.equal(result.items.find(row => row.sourceId === 'carpet')?.hours, '08:30 - 16:30, weather permitting');
  assert.equal(result.items.find(row => row.sourceId === 'opaque-a' && row.kind === 'lift')?.name, "Synthetic & 'one'");
  assert.equal(result.sourceUpdatedAt, null);
  assert.equal(result.fetchedAt, PAGE_CLOCKS.pistes);
  assert.deepEqual(readMadonnaPreview(result), result);
  assert(result.items.every(row => madonnaReading(row).state === 'closed'));
});

test('extracts text only, never executes scripts or mistakes icons/metadata for state or update time', () => {
  const html = fixture();
  const lifted = html.lifts
    .replace('<td data-state="0">Chiuso</td>', '<td data-state="0"><img alt="Aperto"><script>throw Error("executed")</script><style>Aperto</style><span hidden>Aperto</span><span>Chiuso</span></td>')
    .replace("<td>Synthetic &amp; 'one'</td>", "<td><span>Synthetic &amp; 'one'</span><br>next line</td>")
    .replace('21/11/26 - 22/11/26', '<span data-availability="1795215600">21/11/26 - 22/11/26</span>');
  const result = parseMadonnaPages(lifted, html.pistes, PAGE_CLOCKS);
  assert.equal(result.sourceUpdatedAt, null);
  assert.equal(result.items[0].rawStatus, 'Chiuso');
  assert(result.items.some(row => row.name === "Synthetic & 'one' next line"));
  const noLabel = parseMadonnaPages(html.lifts.replace('data-state="0">Chiuso', 'data-state="0"><img alt="Chiuso">'), html.pistes, PAGE_CLOCKS);
  assert.deepEqual(madonnaReading(noLabel.items[0]), { state: 'unknown', issue: 'unrecognized' });
});

test('preserves bounded operator notes without counting them as terrain rows', () => {
  const html = fixture();
  const remark = 'Aperta fino al bivio con la pista Fortini (n.77)';
  const note = `<tr class="py-3 tr-note" data-index="opaque-a"><td></td><td colspan="7"><img alt="Nota">${remark}</td></tr>`;
  const pistes = html.pistes.replace('<tbody>', `<tbody>${note}`).replace('>Chiuso</td>', '>Aperto</td>')
    .replace('data-state="0">Aperto', 'data-state="1">Aperto');
  const result = parseMadonnaPages(html.lifts, pistes, PAGE_CLOCKS);
  assert.equal(result.items.length, 11);
  const row = result.items.find(item => item.kind === 'piste' && item.sourceId === 'opaque-a')!;
  assert.equal(row.note, remark);
  assert.deepEqual(madonnaReading(row), { state: 'partial', issue: null });
  assert.equal(result.items.find(item => item.kind === 'lift' && item.sourceId === row.sourceId)?.note, undefined);
  assert.deepEqual(readMadonnaPreview(result), result);
  for (const bad of [pistes.replace('tr-note', 'unrecognized'), pistes.replace('colspan="7"', 'colspan="2"'),
    pistes.replace(note, note + note), pistes.replace(note, note.replace('opaque-a', 'park'))]) {
    assert.throws(() => parseMadonnaPages(html.lifts, bad, PAGE_CLOCKS), MadonnaDataError);
  }
  const without = { ...result, items: result.items.filter(item => item.id !== row.id) };
  assert.equal(retainMissingMadonnaRows(without, result).items.find(item => item.id === row.id)?.note, undefined);
});

test('synthetic label/code boundaries: open is explicit text, code 1 is not an assumed contract', () => {
  const row = preview().items[0];
  for (const code of [null, '1', 'unpublished']) {
    assert.deepEqual(madonnaReading({ ...row, rawStatus: 'Aperto', rawCode: code }), { state: 'open', issue: null });
  }
  assert.deepEqual(madonnaReading({ ...row, rawStatus: 'Aperto', rawCode: '0' }), { state: 'unknown', issue: 'conflict' });
  for (const label of ['', 'In preparazione', 'Aperto domani', 'Closed']) {
    assert.deepEqual(madonnaReading({ ...row, rawStatus: label, rawCode: '1' }), { state: 'unknown', issue: 'unrecognized' });
  }
  assert.deepEqual(madonnaReading({ ...row, rawStatus: 'Chiuso', rawCode: 'new' }), { state: 'closed', issue: null });
});

test('missing rows are unknown for one refresh only; no stale states, hours or periods survive', () => {
  const previous = preview();
  const removed = previous.items[0];
  const next = { ...previous, items: previous.items.slice(1) };
  const kept = retainMissingMadonnaRows(next, previous);
  const missing = kept.items.at(-1)!;
  assert.equal(missing.id, removed.id);
  assert.deepEqual(madonnaReading(missing), { state: 'unknown', issue: 'missing' });
  assert.equal(missing.rawStatus, '');
  assert.equal(missing.rawCode, null);
  assert.equal(missing.hours, null);
  assert.equal(missing.period, null);
  assert.equal(previous.items[0].missing, undefined);
  assert.deepEqual(readMadonnaPreview(kept), kept);
  assert.deepEqual(retainMissingMadonnaRows(next, kept), next);
  assert.equal(retainMissingMadonnaRows(next, null), next);
  assert.equal(retainMissingMadonnaRows(previous, kept).items[0].missing, undefined);
});

test('malformed, incomplete, duplicate, wrongly grouped or empty pages never become an empty success', () => {
  const html = fixture();
  const badPages = [
    '', '<html>Maintenance</html>', html.lifts.slice(0, -100),
    html.lifts.replace('Nome impianto', 'Other heading'),
    html.lifts.replace('R_FM', 'R_PI'),
    html.lifts.replace('tb-lifts-test123-3', 'tb-lifts-test123-2'),
    html.lifts.replace('tb-lifts-test123-3', 'tb-lifts-other-3'),
    html.lifts.replace('tb-lifts-test123-3', 'tb-lifts-test123-4'),
    html.lifts.replace('data-index="zip"', 'data-index="shared-one"'),
    html.lifts.replace('data-index="zip"', ''),
    html.lifts.replace('<td>72</td>', '<td colspan="2">72</td>'),
    html.lifts.replace('<td>72</td>', ''),
    page('lift', [[{ id: 'one' }], [], [{ id: 'three' }]]),
    ' '.repeat(1024 * 1024 + 1),
  ];
  for (const bad of badPages) assert.throws(() => parseMadonnaPages(bad, html.pistes, PAGE_CLOCKS), MadonnaDataError);
  assert.throws(() => parseMadonnaPages(html.lifts, html.pistes.replace('4830 m', 'several km'), PAGE_CLOCKS), /metres/);
  assert.throws(() => parseMadonnaPages(html.lifts, html.pistes.replace('Dislivello', 'Other'), PAGE_CLOCKS), /headers/);
  const tooMany = page('piste', [Array.from({ length: 1998 }, (_, i) => ({ id: `row${i}` })), [{ id: 'b' }], [{ id: 'c' }]]);
  assert.throws(() => parseMadonnaPages(html.lifts, tooMany, PAGE_CLOCKS), MadonnaDataError);
});

test('strict DTO rejects malformed clocks, duplicate IDs, wrong field types, hidden extras and overlimits', () => {
  const base = preview();
  const invalid: unknown[] = [
    null, {}, { ...base, version: 2 }, { ...base, sourceUpdatedAt: FETCHED },
    { ...base, sourceUpdatedAt: undefined }, { ...base, items: [] },
    { ...base, items: [base.items[0], base.items[0]] },
    { ...base, items: Array(2001).fill(base.items[0]) },
    { ...base, closedKeys: [] }, { ...base, fetchedAt: FETCHED },
    { ...base, pageFetchedAt: { lifts: FETCHED } },
    { ...base, pageFetchedAt: { ...base.pageFetchedAt, other: FETCHED } },
  ];
  for (const overrides of [
    { area: 'other' }, { kind: 'route' }, { id: 'wrong' }, { sourceId: '' }, { name: 'x'.repeat(301) },
    { name: 'bad\u0000text' }, { sourceType: null }, { ref: 72 }, { rawStatus: undefined },
    { rawCode: 0 }, { hours: '00:00 - 00:00' }, { hours: undefined }, { period: 0 },
    { missing: 'true' }, { missing: true }, { lengthM: 1 }, { lengthM: Infinity }, { dropM: -1 }, { closed: true },
  ]) invalid.push({ ...base, items: [{ ...base.items[0], ...overrides }] });
  for (const raw of ['yesterday', '2026-02-30T10:04:00.000Z', '2026-11-18T10:04:00Z', '2026-11-18T11:04:00.000+01:00']) {
    invalid.push({ ...base, fetchedAt: raw, pageFetchedAt: { lifts: raw, pistes: raw } });
  }
  for (const value of invalid) assert.throws(() => readMadonnaPreview(value), MadonnaDataError);
});

test('a report counts until the next opening, stands in for one more ski day, and advises a refresh after 20 minutes', () => {
  const base = preview();
  const atTwenty = assessMadonnaObservation(base, Date.parse(FETCHED) + 20 * 60_000);
  assert.deepEqual(atTwenty, { reason: 'ready', validUntil: Date.parse('2026-11-20T07:30:00.000Z'), refreshRecommended: false });
  assert.deepEqual(assessMadonnaObservation(base, Date.parse(FETCHED) + 20 * 60_000 + 1), { ...atTwenty, refreshRecommended: true });
  const otherOlder = observation(PAGE_CLOCKS.pistes, PAGE_CLOCKS.lifts);
  assert.equal(assessMadonnaObservation(otherOlder, Date.parse(FETCHED) + 20 * 60_000 + 1).refreshRecommended, true);
  for (const time of ['2026-11-18T23:00:00.000Z', '2026-11-19T07:29:59.999Z', '2026-11-19T07:30:00.000Z', '2026-11-20T07:29:59.999Z']) {
    assert.equal(assessMadonnaObservation(base, Date.parse(time)).reason, 'ready', time);
  }
  assert.equal(madonnaReportLife(base)?.freshUntil, Date.parse('2026-11-19T07:30:00.000Z'));
  assert.deepEqual(assessMadonnaObservation(base, atTwenty.validUntil!), {
    reason: 'different-day', validUntil: atTwenty.validUntil, refreshRecommended: false,
  });
  assert.deepEqual(assessMadonnaObservation(null, Date.parse(FETCHED)), { reason: 'no-report', validUntil: null, refreshRecommended: false });
});

test('invalid, future and outdated readings are not used, but one from before opening is', () => {
  const now = Date.parse('2026-11-18T10:10:00.000Z');
  for (const times of [
    ['2026-11-18T10:10:00.001Z', FETCHED],
    [FETCHED, '2026-11-18T10:10:00.001Z'],
  ]) assert.equal(assessMadonnaObservation(observation(times[0], times[1]), now).reason, 'future-time');
  const breakfast = observation('2026-11-18T06:00:00.000Z');
  assert.equal(assessMadonnaObservation(breakfast, Date.parse('2026-11-18T06:05:00.000Z')).reason, 'ready');
  assert.equal(madonnaReportLife(breakfast)?.freshUntil, Date.parse('2026-11-18T07:30:00.000Z'));
  assert.equal(assessMadonnaObservation(observation('2026-11-16T10:00:00.000Z'), now).reason, 'different-day');
  for (const bad of ['bad', '2026-02-30T10:00:00.000Z', '2026-11-18T10:10:00Z']) {
    assert.equal(assessMadonnaObservation(observation(bad), now).reason, 'invalid-time');
  }
  for (const time of [NaN, Infinity, 1e30]) assert.equal(assessMadonnaObservation(preview(), time).reason, 'invalid-time');
  assert.equal(assessMadonnaObservation({ ...preview(), fetchedAt: FETCHED }, now).reason, 'invalid-time');
});

test('openings follow resort time through summer, winter and both clock changes', () => {
  for (const [retrieved, fresh, valid] of [
    ['2026-07-12T10:00:00.000Z', '2026-07-13T06:30:00.000Z', '2026-07-14T06:30:00.000Z'],
    ['2026-12-12T10:00:00.000Z', '2026-12-13T07:30:00.000Z', '2026-12-14T07:30:00.000Z'],
    ['2026-03-28T10:00:00.000Z', '2026-03-29T06:30:00.000Z', '2026-03-30T06:30:00.000Z'],
    ['2026-10-24T10:00:00.000Z', '2026-10-25T07:30:00.000Z', '2026-10-26T07:30:00.000Z'],
  ]) assert.deepEqual(reportLife(Date.parse(retrieved)), { freshUntil: Date.parse(fresh), validUntil: Date.parse(valid) });
  assert.equal(reportLife(NaN), null);
});

test('opening time is the usual lift hour, not the earliest, and falls back to 08:30', () => {
  assert.deepEqual(openingTime(['05:10 - 23:55', '08:45 - 16:15', '09:00 - 16:15', '09:00 - 16:30', '09:15 - 15:30']), { hour: 9, minute: 0 });
  assert.deepEqual(openingTime(['07:30:00 - 16:30', '08:15 - 16:30', '08:15 - 16:30', null, '08:30 - 16:30', '08:30 - 16:30']), { hour: 8, minute: 15 });
  for (const hours of [[], [null, null], ['09:00', '09:00'], Array(6).fill('12:00 - 20:00'), Array(6).fill('open')]) {
    assert.deepEqual(openingTime(hours), DEFAULT_OPENING);
  }
});

type Middleware = ReturnType<typeof createMadonnaMiddleware>;

/** Exercise real Node HTTP request/response types without opening a listening server. */
async function call(middleware: Middleware, options: {
  method?: string; url?: string; headers?: IncomingHttpHeaders; remoteAddress?: string;
} = {}) {
  const socket = new Socket();
  Object.defineProperty(socket, 'remoteAddress', { value: options.remoteAddress ?? '127.0.0.1' });
  const req = new IncomingMessage(socket);
  req.url = options.url ?? MADONNA_PILOT_PATH;
  req.method = options.method ?? 'POST';
  req.headers = {
    host: '127.0.0.1:5175', origin: 'http://127.0.0.1:5175', 'x-skiways-pilot': 'manual',
    'sec-fetch-site': 'same-origin', ...options.headers,
  };
  const res = new ServerResponse(req);
  let body: unknown;
  let nextCalled = false;
  const head = mock.method(res, 'writeHead', (status: number, headers: Record<string, string>) => {
    res.statusCode = status;
    for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
    return res;
  });
  const end = mock.method(res, 'end', (chunk: string) => { body = JSON.parse(chunk); return res; });
  try {
    await middleware(req, res, () => { nextCalled = true; });
    return { status: res.statusCode, headers: res.getHeaders(), body, nextCalled };
  } finally {
    head.mock.restore();
    end.mock.restore();
    socket.destroy();
  }
}

function htmlResponse(html: string): Response {
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=UTF-8' } });
}

test('manual endpoint uses only two fixed credential-free requests, records each completion and rate-limits attempts', async () => {
  let clock = Date.parse(FETCHED);
  const urls: unknown[] = [];
  const html = fixture();
  const middleware = createMadonnaMiddleware({
    now: () => clock,
    fetcher: async (url, init) => {
      urls.push(url);
      assert.equal(init?.method, 'GET');
      assert.equal(init?.redirect, 'error');
      assert.equal(init?.credentials, 'omit');
      assert.equal(init?.cache, 'no-store');
      assert.deepEqual(init?.headers, { Accept: 'text/html' });
      assert(init?.signal && !init.signal.aborted);
      clock += 1000;
      return htmlResponse(url === MADONNA_LIFTS_URL ? html.lifts : html.pistes);
    },
  });
  assert.deepEqual(urls, []);
  const first = await call(middleware, { headers: { cookie: 'private=never-forward', authorization: 'Bearer never-forward' } });
  assert.equal(first.status, 200);
  assert.equal(first.headers['cache-control'], 'no-store');
  assert.equal(first.headers['x-content-type-options'], 'nosniff');
  assert.equal(first.headers['access-control-allow-origin'], undefined);
  assert.deepEqual(urls, [MADONNA_LIFTS_URL, MADONNA_PISTES_URL]);
  const result = readMadonnaPreview(first.body);
  assert.deepEqual(result.pageFetchedAt, { lifts: '2026-11-18T10:04:01.000Z', pistes: '2026-11-18T10:04:02.000Z' });
  const repeated = await call(middleware);
  assert.equal(repeated.status, 429);
  assert.equal(repeated.headers['retry-after'], '58');
  assert.equal(urls.length, 2);
  clock = Date.parse(FETCHED) + 60_000;
  assert.equal((await call(middleware)).status, 200);
  assert.equal(urls.length, 4);
  assert((await call(middleware, { url: '/unrelated' })).nextCalled);
});

test('local HTTP boundary rejects remote sockets, hostile headers, non-POST, queries and bodies before fetching', async () => {
  let requests = 0;
  const middleware = createMadonnaMiddleware({ fetcher: async () => { requests++; throw Error('Must not fetch'); } });
  for (const headers of [
    { host: 'foreign.invalid' }, { host: 'localhost/extra' }, { host: 'localhost?target=bad' },
    { host: 'user:pass@localhost' }, { host: undefined }, { origin: 'null' },
    { origin: 'https://foreign.invalid' }, { origin: 'http://127.0.0.1:5176' },
    { origin: 'http://127.0.0.1:5175/' }, { 'sec-fetch-site': 'cross-site' },
    { 'sec-fetch-site': 'same-site' }, { 'x-skiways-pilot': undefined }, { 'x-skiways-pilot': 'auto' },
  ]) assert.equal((await call(middleware, { headers })).status, 403, JSON.stringify(headers));
  assert.equal((await call(middleware, { remoteAddress: '192.0.2.10', headers: { 'x-forwarded-for': '127.0.0.1' } })).status, 403);
  for (const method of ['GET', 'OPTIONS', 'PUT']) {
    const response = await call(middleware, { method });
    assert.equal(response.status, 405);
    assert.equal(response.headers.allow, 'POST');
  }
  for (const options of [
    { url: `${MADONNA_PILOT_PATH}?url=https://foreign.invalid` },
    { headers: { 'content-length': '2' } }, { headers: { 'transfer-encoding': 'chunked' } },
  ]) assert.equal((await call(middleware, options)).status, 400);
  assert.equal(requests, 0);
});

test('IPv4-mapped and IPv6 loopback work, without granting CORS or trusting forwarded authority', async () => {
  const html = fixture();
  for (const [remoteAddress, host] of [['::ffff:127.0.0.1', 'localhost:5175'], ['::1', '[::1]:5175']]) {
    const middleware = createMadonnaMiddleware({
      fetcher: async url => htmlResponse(url === MADONNA_LIFTS_URL ? html.lifts : html.pistes),
      now: () => Date.parse(FETCHED),
    });
    const result = await call(middleware, {
      remoteAddress, headers: { host, origin: `http://${host}`, 'x-forwarded-host': 'foreign.invalid' },
    });
    assert.equal(result.status, 200);
    assert.equal(result.headers['access-control-allow-origin'], undefined);
  }
});

test('failure of either page is atomic, logged and rate-limited; earlier client snapshot remains unchanged', async () => {
  const html = fixture();
  for (const failUrl of [MADONNA_LIFTS_URL, MADONNA_PISTES_URL]) {
    let clock = Date.parse(FETCHED);
    let fail = false;
    let requests = 0;
    const errors: string[] = [];
    const middleware = createMadonnaMiddleware({
      now: () => clock, logError: message => errors.push(message),
      fetcher: async url => {
        requests++;
        if (fail && url === failUrl) return new Response('unavailable', { status: 503 });
        return htmlResponse(url === MADONNA_LIFTS_URL ? html.lifts : html.pistes);
      },
    });
    const previous = readMadonnaPreview((await call(middleware)).body);
    const copy = structuredClone(previous);
    fail = true;
    clock += 60_000;
    const failed = await call(middleware);
    assert.equal(failed.status, 502);
    assert.deepEqual(failed.body, { error: 'upstream' });
    assert.equal(errors.length, 1);
    assert(errors[0].includes('503'));
    assert.deepEqual(previous, copy);
    const count = requests;
    const retry = await call(middleware);
    assert.equal(retry.status, 429);
    assert.equal(retry.headers['retry-after'], '60');
    assert.equal(requests, count);
  }
});

test('concurrency remains blocked even if a pending attempt outlasts the minute', async () => {
  let clock = Date.parse(FETCHED);
  let resolve!: (response: Response) => void;
  let requests = 0;
  const html = fixture();
  const middleware = createMadonnaMiddleware({
    now: () => clock,
    fetcher: async url => {
      requests++;
      if (url === MADONNA_LIFTS_URL) return new Promise<Response>(done => { resolve = done; });
      return htmlResponse(html.pistes);
    },
  });
  const first = call(middleware);
  assert.equal(requests, 1);
  clock += 120_000;
  const overlap = await call(middleware);
  assert.equal(overlap.status, 429);
  assert.equal(overlap.headers['retry-after'], '1');
  assert.equal(requests, 1);
  resolve(htmlResponse(html.lifts));
  assert.equal((await first).status, 200);
  assert.equal(requests, 2);
});

test('HTTP/content/encoding/size/parse failures and redirects are explicit errors, never partial successes', async () => {
  const html = fixture();
  const responses = [
    () => new Response(null, { status: 302, headers: { location: 'https://foreign.invalid' } }),
    () => Response.json({ items: [] }),
    () => htmlResponse('<html>Maintenance</html>'),
    () => htmlResponse(html.lifts.replace('Nome impianto', 'Renamed column')),
    () => htmlResponse(' '.repeat(1024 * 1024 + 1)),
    () => new Response(new Uint8Array([0xc3, 0x28]), { headers: { 'Content-Type': 'text/html' } }),
    () => new Response(html.lifts, { headers: { 'Content-Type': 'text/html; charset=windows-1252' } }),
    () => new Response(null, { headers: { 'Content-Type': 'text/html' } }),
    () => { throw new DOMException('timed out', 'TimeoutError'); },
    () => {
      const response = htmlResponse(html.lifts);
      Object.defineProperty(response, 'redirected', { value: true });
      return response;
    },
  ];
  for (const response of responses) {
    let requests = 0;
    const errors: string[] = [];
    const middleware = createMadonnaMiddleware({
      fetcher: async url => { requests++; return url === MADONNA_LIFTS_URL ? response() : htmlResponse(html.pistes); },
      now: () => Date.parse(FETCHED), logError: message => errors.push(message),
    });
    const result = await call(middleware);
    assert.equal(result.status, 502);
    assert.deepEqual(result.body, { error: 'upstream' });
    assert.equal(errors.length, 1);
    assert(requests <= 2);
  }
});

test('oversized streams are cancelled; advertised oversize is rejected without consuming the stream', async () => {
  for (const advertised of [true, false]) {
    let cancelled = false;
    let pulls = 0;
    const body = new ReadableStream<Uint8Array>({
      pull(controller) { pulls++; controller.enqueue(new Uint8Array(512 * 1024)); },
      cancel() { cancelled = true; },
    }, { highWaterMark: 0 });
    const middleware = createMadonnaMiddleware({
      fetcher: async () => new Response(body, {
        headers: { 'Content-Type': 'text/html', ...(advertised ? { 'Content-Length': String(1024 * 1024 + 1) } : {}) },
      }),
      now: () => Date.parse(FETCHED), logError: () => {},
    });
    assert.equal((await call(middleware)).status, 502);
    assert(cancelled);
    assert.equal(pulls, advertised ? 0 : 3);
  }
});

test('each of the two fetches has its own 12-second deadline', async () => {
  const controllers: AbortController[] = [];
  const timeout = mock.method(AbortSignal, 'timeout', (ms: number) => {
    assert.equal(ms, 12_000);
    const controller = new AbortController();
    controllers.push(controller);
    return controller.signal;
  });
  const signals: AbortSignal[] = [];
  const html = fixture();
  const middleware = createMadonnaMiddleware({
    now: () => Date.parse(FETCHED),
    fetcher: async (url, init) => {
      assert(init?.signal);
      signals.push(init.signal);
      return htmlResponse(url === MADONNA_LIFTS_URL ? html.lifts : html.pistes);
    },
  });
  try {
    assert.equal((await call(middleware)).status, 200);
    assert.equal(controllers.length, 2);
    assert.deepEqual(signals, controllers.map(controller => controller.signal));
    assert.notEqual(signals[0], signals[1]);
  } finally {
    timeout.mock.restore();
  }
});

test('browser request has manual same-origin intent, validates DTOs and preserves shared error semantics', async () => {
  const previous = preview();
  const controller = new AbortController();
  const fetched = await requestMadonnaPreview(controller.signal, async (url, init) => {
    assert.equal(url, MADONNA_PILOT_PATH);
    assert.equal(init?.method, 'POST');
    assert.deepEqual(init?.headers, { 'X-SkiWays-Pilot': 'manual' });
    assert.equal(init?.credentials, 'omit');
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.mode, 'same-origin');
    assert.equal(init?.redirect, 'error');
    assert.equal(init?.body, undefined);
    controller.abort();
    assert(init?.signal?.aborted);
    return Response.json(previous);
  });
  assert.deepEqual(fetched, previous);
  for (const [status, code] of [[429, 'rateLimited'], [403, 'localOnly'], [502, 'upstream']] as const) {
    await assert.rejects(requestMadonnaPreview(new AbortController().signal, async () => new Response(null, { status })),
      error => error instanceof PilotRequestError && error.code === code);
  }
  for (const response of [
    () => htmlResponse('HTML fallback'), () => Response.json({}),
    () => new Response('{', { headers: { 'Content-Type': 'application/json' } }),
  ]) await assert.rejects(requestMadonnaPreview(new AbortController().signal, async () => response()),
    error => error instanceof PilotRequestError && error.code === 'invalid');
  const network = new TypeError('network failed');
  await assert.rejects(requestMadonnaPreview(new AbortController().signal, async () => { throw network; }), error => error === network);
  const abort = new DOMException('aborted', 'AbortError');
  await assert.rejects(requestMadonnaPreview(new AbortController().signal, async () => { throw abort; }), error => error === abort);
});

test('plugin only registers for development serve, never build or production preview', () => {
  const plugin = madonnaStatusPlugin();
  if (typeof plugin.apply !== 'function') throw Error('Expected development-only predicate');
  assert.equal(plugin.apply({}, { command: 'serve', mode: 'development', isPreview: false }), true);
  assert.equal(plugin.apply({}, { command: 'build', mode: 'production' }), false);
  assert.equal(plugin.apply({}, { command: 'serve', mode: 'production', isPreview: true }), false);
  assert.equal(plugin.configurePreviewServer, undefined);
});
