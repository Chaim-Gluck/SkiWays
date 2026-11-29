import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request as httpRequest } from 'node:http';
import { test, type TestContext } from 'node:test';
import {
  CERVINIA_PILOT_PATH, CERVINIA_SOURCE_URL, CERVINIA_TIMETABLE_URL, PILOT_REFRESH_INTERVAL_MS,
  CerviniaDataError, PilotRequestError, applyCerviniaTimetable, groupPilotRows, parseCerviniaReport, pilotLiftType, pilotReading, pilotSeason,
  readCerviniaPreview, requestCerviniaPreview, retainMissingRows,
} from '../src/dev/cerviniaStatus.ts';
import { cerviniaStatusPlugin, createCerviniaMiddleware } from './cerviniaStatusPlugin.ts';

const FETCHED_AT = '2026-11-11T10:10:15.000Z';
const SOURCE_TIME = '11/11/2026 10:42';
const item = (nom: string, etat: string, type: string, msg = '') => ({ '@attributes': { nom, etat, type, msg } });
const hours = (nome: string, orario_apertura: string, orario_chiusura: string) => ({ nome, orario_apertura, orario_chiusura });
const WEATHER_NOTE = '16:20 Early closure of 20 minutes in the event of forecasts and/or adverse weather conditions.';

function timetableFixture() {
  return {
    impianti: {
      note: '<p>Forecast until 08:30.<br>Check weather &amp; operating conditions.</p>',
      orari: {
        cervinia: {
          apertura_stagionale_descrizione: 'Winter 2026/27',
          orari_impianti_singoli: [
            hours('Plateau Rosa', '09:00', '16:10'),
            hours('FU Breuil-Plan Maison', '08:30', '16:50'),
            hours('TC Breuil-Plan Maison', '08:45', '16:00'),
            hours('Cime Bianche Laghi', '09:00', WEATHER_NOTE),
            hours('Plan Maison', '09:10', '15:40'),
            hours('Fornet', '09:15', '15:50'),
            hours('Bontadini', '09:20', '15:50'),
            hours('Tappeto Plan Maison', '08:30', '16:30'),
          ],
        },
        zermatt: {
          apertura_stagionale_descrizione: 'Consult the Swiss operator.',
          orari_impianti_singoli: [hours('Plateau Rosa 1', '', '')],
        },
      },
    },
  };
}

function fixture() {
  return {
    all: [{
      DATEINFO: SOURCE_TIME,
      ETATS: {
        SECTEUR: [
          {
            '@attributes': { nom: ' ZERMATT ' },
            REMONTEE: [item('Plateau Rosa 1', 'F', 'TK'), item('Plateau Rosa 2', 'F', 'TK'), item('Plateau Rosa 3', 'F', 'TK')],
            PISTE: [item('72 Furggsattel', 'F', 'A'), item('73 Gandegg', 'F', 'A'), item('80 Testa Grigia', 'F', 'A')],
          },
          {
            '@attributes': { nom: 'CERVINIA IMPIANTI' },
            REMONTEE: [
              item('CERVINIA', 'O', 'TPH'), item('FU Breuil-Plan Maison', 'F', 'TPH'),
              item('Plateau Rosa', 'O', 'TPH'), item('Cime Bianche Laghi', 'O', 'TC'),
              item('TC Breuil-Plan Maison', 'O', 'TC'), item('Bontadini', 'O', 'TSD'),
              item('Fornet', 'O', 'TSD'), item('Plan Maison', 'O', 'TSD'), item('Tappeto Plan Maison', 'O', 'TR'),
            ],
            PISTE: [],
          },
          {
            '@attributes': { nom: 'CERVINIA PISTE' },
            REMONTEE: [],
            PISTE: [
              item('6 Bassa', 'O', 'A'), item('6 Plan Maison', 'O', 'A'), item('46 Bontadini 2', 'O', 'A'),
              item('6 Teodulo-Bontadini', 'O', 'A'), item('6.0 Fornet 1', 'O', 'A'),
              item('Percorso Battuto Fornet', 'O', 'SN'),
            ],
          },
        ],
      },
    }],
  };
}

test('shows every reported row in the correct area, including all six Italian slope/activity entries', () => {
  const preview = parseCerviniaReport(fixture(), FETCHED_AT);
  assert.equal(preview.sourceTime, SOURCE_TIME);
  assert.equal(preview.fetchedAt, FETCHED_AT);
  assert.deepEqual(preview.reportedCounts, { lifts: 12, pistes: 9 });
  assert.equal(preview.items.length, 21);
  const [italian, swiss] = groupPilotRows(preview.items);
  assert.equal(italian.name, 'Breuil-Cervinia');
  assert.equal(swiss.name, 'Zermatt');
  const slopes = italian.items.filter(row => row.kind === 'piste');
  assert.deepEqual(slopes.map(row => row.name), [
    '6 Bassa', '6 Plan Maison', '46 Bontadini 2', '6 Teodulo-Bontadini', '6.0 Fornet 1', 'Percorso Battuto Fornet',
  ]);
  assert(slopes.every(row => pilotReading(row).state === 'open'));
  assert.equal(slopes.at(-1)?.sourceType, 'SN');
  assert(swiss.items.every(row => pilotReading(row).state === 'closed'));
  assert.equal(pilotReading(italian.items.find(row => row.name === 'FU Breuil-Plan Maison')!).state, 'closed');
  assert.deepEqual(readCerviniaPreview(preview), preview);
});

test('does not concatenate overlapping views, guess by ref, or mix lift types and activities', () => {
  const source = fixture();
  const italian = source.all[0].ETATS.SECTEUR[1];
  italian.REMONTEE.push(item('Plan Maison', 'F', 'TC'));
  italian.PISTE.push(item('6.0 Fornet 1', 'F', 'SN'));
  const preview = parseCerviniaReport({ ...source, cerv: source.all }, FETCHED_AT);
  const chair = preview.items.find(row => row.name === 'Plan Maison' && row.sourceType === 'TSD')!;
  const gondola = preview.items.find(row => row.name === 'Plan Maison' && row.sourceType === 'TC')!;
  assert.equal(pilotReading(chair).state, 'open');
  assert.equal(pilotReading(gondola).state, 'closed');
  assert.equal(pilotLiftType(chair), 'chair_lift');
  assert.equal(pilotLiftType(gondola), 'gondola');
  assert.notEqual(chair.id, gondola.id);
  assert.equal(preview.reportedCounts.lifts, 13);
  assert.equal(preview.reportedCounts.pistes, 10);
  assert.equal(pilotReading(preview.items.find(row => row.name === '6.0 Fornet 1' && row.sourceType === 'A')!).state, 'open');
});

test('accepts a source single-object sector/item without guessing missing records', () => {
  const preview = parseCerviniaReport({
    all: [{ ETATS: { SECTEUR: { '@attributes': { nom: ' CERVINIA IMPIANTI ' }, REMONTEE: item('Bontadini', 'F', 'TSD') } } }],
  }, FETCHED_AT);
  assert.equal(preview.sourceTime, null);
  assert.equal(pilotReading(preview.items[0]).state, 'closed');
  assert.equal(preview.items.length, 1);
});

test('empty declared inventories clear prior states to unknown, while malformed data fails explicitly', () => {
  const empty = parseCerviniaReport({ all: [{ ETATS: { SECTEUR: [] } }] }, FETCHED_AT);
  assert.deepEqual(empty.reportedCounts, { lifts: 0, pistes: 0 });
  assert.deepEqual(empty.items, []);
  const previous = parseCerviniaReport(fixture(), FETCHED_AT);
  const missing = retainMissingRows(empty, previous);
  assert.equal(missing.items.length, 21);
  assert(missing.items.every(row => pilotReading(row).issue === 'missing'));
  assert.deepEqual(readCerviniaPreview(empty), empty);
  assert.deepEqual(retainMissingRows(empty, missing).items, []);
  for (const invalid of [null, {}, { all: [] }, { all: [{ ETATS: {} }] }, { all: [{ ETATS: { SECTEUR: null } }] }]) {
    assert.throws(() => parseCerviniaReport(invalid, FETCHED_AT), CerviniaDataError);
  }
  const malformed = fixture();
  malformed.all[0].ETATS.SECTEUR[0].REMONTEE[0]['@attributes'].etat = '';
  assert.throws(() => parseCerviniaReport(malformed, FETCHED_AT), CerviniaDataError);
  assert.throws(() => parseCerviniaReport(fixture(), 'yesterday'), CerviniaDataError);
});

test('duplicate conflicting states and new codes never default to open', () => {
  const source = fixture();
  source.all[0].ETATS.SECTEUR[1].REMONTEE.push(item('Bontadini', 'F', 'TSD'));
  source.all[0].ETATS.SECTEUR[0].REMONTEE[0]['@attributes'].etat = 'NEW';
  const preview = parseCerviniaReport(source, FETCHED_AT);
  assert.deepEqual(pilotReading(preview.items.find(row => row.name === 'Bontadini')!), { state: 'unknown', issue: 'conflict' });
  assert.deepEqual(pilotReading(preview.items[0]), { state: 'unknown', issue: 'unrecognized' });
  assert.deepEqual(pilotReading({ rawStates: ['P'] }), { state: 'expected', issue: null });
  assert.deepEqual(pilotReading({ rawStates: ['HP'] }), { state: 'outOfService', issue: null });
});

test('all-closed is valid and renamed, moved or missing rows do not inherit old states', () => {
  const source = fixture();
  for (const sector of source.all[0].ETATS.SECTEUR) {
    for (const row of [...sector.REMONTEE, ...sector.PISTE]) row['@attributes'].etat = 'F';
  }
  const previous = parseCerviniaReport(source, FETCHED_AT);
  assert(previous.items.every(row => pilotReading(row).state === 'closed'));
  const row = source.all[0].ETATS.SECTEUR[1].REMONTEE.find(row => row['@attributes'].nom === 'Bontadini')!;
  row['@attributes'].nom = 'Bontadini renamed';
  row['@attributes'].etat = 'O';
  const refreshed = retainMissingRows(parseCerviniaReport(source, FETCHED_AT), previous);
  assert.equal(pilotReading(refreshed.items.find(row => row.name === 'Bontadini')!).issue, 'missing');
  assert.equal(pilotReading(refreshed.items.find(row => row.name === 'Bontadini renamed')!).state, 'open');
});

test('unfamiliar reported areas and activity types remain visible without inventing map matches', () => {
  const source = fixture();
  source.all[0].ETATS.SECTEUR.push({
    '@attributes': { nom: 'NEW AREA' }, REMONTEE: [item('New service', 'P', 'OTHER')],
    PISTE: [item('New activity', 'O', 'OTHER')],
  });
  const area = groupPilotRows(parseCerviniaReport(source, FETCHED_AT).items).find(group => group.name === 'NEW AREA')!;
  assert.equal(area.items.length, 2);
  assert.equal(pilotLiftType(area.items[0]), undefined);
  assert.equal(pilotReading(area.items[0]).state, 'expected');
});

test('attaches official hours by exact area/name and preserves operating notes without changing statuses', () => {
  const source = fixture();
  source.all[0].ETATS.SECTEUR[1].REMONTEE.find(row => row['@attributes'].nom === 'Bontadini')!['@attributes'].msg = 'Wind checks in progress.';
  const status = parseCerviniaReport(source, FETCHED_AT);
  const preview = applyCerviniaTimetable(status, timetableFixture(), '2026-11-11T10:10:17.000Z');
  const row = (name: string) => preview.items.find(row => row.name === name)!;
  assert.equal(preview.timetable.state, 'available');
  assert.equal(preview.timetable.fetchedAt, '2026-11-11T10:10:17.000Z');
  assert.equal(preview.fetchedAt, FETCHED_AT);
  assert.equal(preview.sourceTime, SOURCE_TIME);
  assert.equal(preview.timetable.note, 'Forecast until 08:30. Check weather & operating conditions.');
  assert.equal(pilotSeason(preview, 'CERVINIA IMPIANTI'), 'Winter 2026/27');
  assert.deepEqual(row('FU Breuil-Plan Maison').hours, { state: 'reported', opening: '08:30', closing: '16:50' });
  assert.deepEqual(row('TC Breuil-Plan Maison').hours, { state: 'reported', opening: '08:45', closing: '16:00' });
  assert.equal(row('Cime Bianche Laghi').hours?.closing, WEATHER_NOTE);
  assert.deepEqual(row('Bontadini').notes, ['Wind checks in progress.']);
  assert.equal(row('CERVINIA').hours?.state, 'unknown');
  assert.equal(row('Plateau Rosa 1').hours?.state, 'unknown');
  assert(preview.items.filter(row => row.kind === 'piste').every(row => row.hours === null));
  assert.deepEqual(preview.items.map(row => row.rawStates), status.items.map(row => row.rawStates));
  assert.deepEqual(readCerviniaPreview(preview), preview);
});

test('never borrows timetable hours across areas or strips service prefixes', () => {
  const source = fixture();
  source.all[0].ETATS.SECTEUR[0].REMONTEE.push(item('Plan Maison', 'O', 'TSD'));
  const timetable = timetableFixture();
  timetable.impianti.orari.zermatt.orari_impianti_singoli.push(hours('Plan Maison', '10:00', '17:00'));
  const preview = applyCerviniaTimetable(parseCerviniaReport(source, FETCHED_AT), timetable, FETCHED_AT);
  assert.equal(preview.items.find(row => row.name === 'Plan Maison' && row.sector === 'ZERMATT')!.hours?.opening, '10:00');
  assert.equal(preview.items.find(row => row.name === 'Plan Maison' && row.sector === 'CERVINIA IMPIANTI')!.hours?.opening, '09:10');
  timetable.impianti.orari.cervinia.orari_impianti_singoli = [hours('Breuil-Plan Maison', '06:00', '23:00')];
  const unmatched = applyCerviniaTimetable(parseCerviniaReport(source, FETCHED_AT), timetable, FETCHED_AT);
  assert.equal(unmatched.items.find(row => row.name === 'FU Breuil-Plan Maison')!.hours?.state, 'unknown');
  assert.equal(unmatched.items.find(row => row.name === 'TC Breuil-Plan Maison')!.hours?.state, 'unknown');
});

test('conflicting timetable rows or a name reused by different lift types keep hours ambiguous', () => {
  const source = fixture();
  source.all[0].ETATS.SECTEUR[1].REMONTEE.push(item('Plan Maison', 'O', 'TC'));
  const timetable = timetableFixture();
  timetable.impianti.orari.cervinia.orari_impianti_singoli.push(hours('Bontadini', '10:20', '16:50'));
  const preview = applyCerviniaTimetable(parseCerviniaReport(source, FETCHED_AT), timetable, FETCHED_AT);
  assert(preview.items.filter(row => row.name === 'Plan Maison').every(row => row.hours?.state === 'ambiguous'));
  assert.equal(preview.items.find(row => row.name === 'Bontadini')!.hours?.state, 'ambiguous');
  assert.equal(preview.items.find(row => row.name === 'Bontadini')!.hours?.opening, null);
});

test('partial/blank hours stay literal, identical duplicates agree, and missing rows lose old hours', () => {
  const source = fixture();
  const timetable = timetableFixture();
  timetable.impianti.orari.cervinia.orari_impianti_singoli = [
    hours('Bontadini', '09:20', ''), hours('Bontadini', '09:20', ''), hours('Fornet', '00:00', '00:00'),
  ];
  const preview = applyCerviniaTimetable(parseCerviniaReport(source, FETCHED_AT), timetable, FETCHED_AT);
  assert.deepEqual(preview.items.find(row => row.name === 'Bontadini')!.hours, { state: 'reported', opening: '09:20', closing: null });
  assert.equal(preview.items.find(row => row.name === 'Fornet')!.hours?.closing, '00:00');
  const empty = applyCerviniaTimetable(
    parseCerviniaReport({ all: [{ ETATS: { SECTEUR: [] } }] }, FETCHED_AT), timetable, FETCHED_AT,
  );
  const missing = retainMissingRows(empty, preview);
  assert(missing.items.filter(row => row.kind === 'lift').every(row => row.hours?.state === 'unknown' && row.hours.opening === null));
  assert(missing.items.every(row => row.notes.length === 0));
  assert.throws(() => applyCerviniaTimetable(preview, {}, FETCHED_AT), CerviniaDataError);
});

test('client validates the preview protocol, identifiers and timestamps', async () => {
  const preview = parseCerviniaReport(fixture(), FETCHED_AT);
  assert.throws(() => readCerviniaPreview({ ...preview, version: 1 }), CerviniaDataError);
  assert.throws(() => readCerviniaPreview({ ...preview, fetchedAt: 'invalid' }), CerviniaDataError);
  assert.throws(() => readCerviniaPreview({ ...preview, reportedCounts: { lifts: -1, pistes: 0 } }), CerviniaDataError);
  assert.throws(() => readCerviniaPreview({ ...preview, items: [] }), CerviniaDataError);
  assert.throws(() => readCerviniaPreview({ ...preview, items: [preview.items[0], preview.items[0]] }), CerviniaDataError);
  assert.throws(() => readCerviniaPreview({ ...preview, items: [{ ...preview.items[0], id: 'wrong' }] }), CerviniaDataError);
  assert.throws(() => readCerviniaPreview({ ...preview, timetable: { state: 'available', fetchedAt: null, areas: [] } }), CerviniaDataError);
  assert.throws(() => readCerviniaPreview({
    ...preview, items: preview.items.map(row => ({ ...row, hours: { state: 'reported', opening: '09:00', closing: '16:00' } })),
  }), CerviniaDataError);
  const controller = new AbortController();
  let requests = 0;
  const result = await requestCerviniaPreview(controller.signal, async (url, init) => {
    requests++;
    assert.equal(url, CERVINIA_PILOT_PATH);
    assert.equal(init?.method, 'POST');
    assert.equal(init?.mode, 'same-origin');
    assert.equal(init?.cache, 'no-store');
    assert.equal(init?.credentials, 'omit');
    return Response.json(preview);
  });
  assert.equal(requests, 1);
  assert.deepEqual(result, preview);
  for (const [status, code] of [[429, 'rateLimited'], [403, 'localOnly'], [502, 'upstream']] as const) {
    await assert.rejects(
      requestCerviniaPreview(controller.signal, async () => new Response(null, { status })),
      error => error instanceof PilotRequestError && error.code === code,
    );
  }
  await assert.rejects(
    requestCerviniaPreview(controller.signal, async () => new Response('<html>fallback</html>')),
    error => error instanceof PilotRequestError && error.code === 'invalid',
  );
  await assert.rejects(
    requestCerviniaPreview(controller.signal, async () => Response.json({})),
    error => error instanceof PilotRequestError && error.code === 'invalid',
  );
});

async function localServer(t: TestContext, fetcher: typeof fetch, now: () => number = () => Date.parse(FETCHED_AT)) {
  const errors: string[] = [];
  const middleware = createCerviniaMiddleware({ fetcher, now, logError: message => errors.push(message) });
  const server = createServer((req, res) => {
    void middleware(req, res, () => { res.writeHead(404); res.end(); });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    const closed = new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    server.closeAllConnections();
    await closed;
  });
  const address = server.address();
  assert(address && typeof address !== 'string');
  const origin = `http://127.0.0.1:${address.port}`;
  const headers = { 'X-SkiWays-Pilot': 'manual', Origin: origin };
  return { url: `${origin}${CERVINIA_PILOT_PATH}`, origin, headers, errors };
}

test('development endpoint fetches only the two fixed sources, no more than once per minute', async t => {
  let clock = Date.parse(FETCHED_AT);
  let calls = 0;
  const local = await localServer(t, async (url, init) => {
    calls++;
    assert(url === CERVINIA_SOURCE_URL || url === CERVINIA_TIMETABLE_URL);
    assert.equal(init?.redirect, 'error');
    assert(init?.signal);
    return Response.json(url === CERVINIA_SOURCE_URL ? fixture() : timetableFixture());
  }, () => clock);
  const first = await fetch(local.url, { method: 'POST', headers: local.headers });
  assert.equal(first.status, 200);
  assert.equal(first.headers.get('cache-control'), 'no-store');
  assert.equal(first.headers.get('access-control-allow-origin'), null);
  const firstPreview = readCerviniaPreview(await first.json());
  assert.equal(firstPreview.sourceTime, SOURCE_TIME);
  assert.equal(firstPreview.timetable.state, 'available');
  const repeated = await fetch(local.url, { method: 'POST', headers: local.headers });
  assert.equal(repeated.status, 429);
  assert.equal(repeated.headers.get('retry-after'), '60');
  assert.equal(calls, 2);
  clock += PILOT_REFRESH_INTERVAL_MS;
  const next = await fetch(local.url, { method: 'POST', headers: local.headers });
  const snapshot = readCerviniaPreview(await next.json());
  assert.equal(snapshot.sourceTime, SOURCE_TIME);
  assert.notEqual(snapshot.fetchedAt, FETCHED_AT);
  assert.equal(calls, 4);
});

test('timetable failure is explicit while fresh statuses remain available and no old hours survive', async t => {
  let clock = Date.parse(FETCHED_AT);
  let failTimetable = false;
  const local = await localServer(t, async url => {
    if (url === CERVINIA_SOURCE_URL) return Response.json(fixture());
    assert.equal(url, CERVINIA_TIMETABLE_URL);
    return failTimetable ? new Response('unavailable', { status: 503 }) : Response.json(timetableFixture());
  }, () => clock);
  const success = await fetch(local.url, { method: 'POST', headers: local.headers });
  const previous = readCerviniaPreview(await success.json());
  assert.equal(previous.timetable.state, 'available');
  failTimetable = true;
  clock += PILOT_REFRESH_INTERVAL_MS;
  const response = await fetch(local.url, { method: 'POST', headers: local.headers });
  assert.equal(response.status, 200);
  const preview = retainMissingRows(readCerviniaPreview(await response.json()), previous);
  assert.equal(preview.timetable.state, 'unavailable');
  assert.equal(preview.timetable.fetchedAt, null);
  assert(preview.items.filter(row => row.kind === 'lift').every(row => row.hours?.state === 'unavailable'));
  assert.equal(preview.items.find(row => row.name === 'Bontadini')!.hours?.opening, null);
  assert.equal(pilotReading(preview.items.find(row => row.name === 'Bontadini')!).state, 'open');
  assert.equal(local.errors.length, 1);
});
test('endpoint rejects cross-origin, foreign hosts, missing manual intent, bodies and non-POST requests', async t => {
  let calls = 0;
  const local = await localServer(t, async () => { calls++; return Response.json(fixture()); });
  for (const headers of [
    { ...local.headers, Origin: 'https://example.invalid' },
    { ...local.headers, Host: 'example.invalid' },
    { ...local.headers, 'Sec-Fetch-Site': 'cross-site' },
    { Origin: local.origin },
  ]) {
    // fetch rewrites Host, so use raw HTTP to exercise the actual Host guard.
    const status = await new Promise<number | undefined>((resolve, reject) => {
      const request = httpRequest(local.url, { method: 'POST', headers }, response => {
        response.resume();
        resolve(response.statusCode);
      });
      request.on('error', reject);
      request.end();
    });
    assert.equal(status, 403, JSON.stringify(headers));
  }
  const get = await fetch(local.url, { headers: local.headers });
  assert.equal(get.status, 405);
  const options = await fetch(local.url, { method: 'OPTIONS', headers: local.headers });
  assert.equal(options.status, 405);
  const body = await fetch(local.url, { method: 'POST', headers: local.headers, body: '{}' });
  assert.equal(body.status, 400);
  const query = await fetch(`${local.url}?url=https://example.invalid`, { method: 'POST', headers: local.headers });
  assert.equal(query.status, 400);
  assert.equal(calls, 0);
});

test('upstream failures, HTML, oversized or malformed data are errors, never empty successes', async t => {
  const responses = [
    () => new Response(null, { status: 403 }),
    () => new Response('<html>unavailable</html>', { headers: { 'Content-Type': 'text/html' } }),
    () => new Response('not json', { headers: { 'Content-Type': 'application/json' } }),
    () => Response.json({}),
    () => new Response(' '.repeat(512 * 1024 + 1), { headers: { 'Content-Type': 'application/json' } }),
    () => { throw new DOMException('timed out', 'TimeoutError'); },
  ];
  for (const response of responses) {
    const local = await localServer(t, async () => response());
    const result = await fetch(local.url, { method: 'POST', headers: local.headers });
    assert.equal(result.status, 502);
    assert.deepEqual(await result.json(), { error: 'upstream' });
    assert.equal(local.errors.length, 1);
  }
});

test('plugin is unavailable to builds and production preview', () => {
  const plugin = cerviniaStatusPlugin();
  assert.equal(typeof plugin.apply, 'function');
  if (typeof plugin.apply !== 'function') throw new Error('Expected development-only predicate');
  assert.equal(plugin.apply({}, { command: 'serve', mode: 'development', isPreview: false }), true);
  assert.equal(plugin.apply({}, { command: 'build', mode: 'production' }), false);
  assert.equal(plugin.apply({}, { command: 'serve', mode: 'production', isPreview: true }), false);
  assert.equal(plugin.configurePreviewServer, undefined);
});
