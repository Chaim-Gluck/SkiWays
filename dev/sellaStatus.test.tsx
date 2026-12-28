import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createInstance } from 'i18next';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { createSellaStatusHandler, fetchSellaStatus, parseSellaReport } from '../server/sellaStatusHandler';
import { SellaStatusReport } from '../src/components/SellaStatusReport';
import { SellaDataError, sellaObservationEnd } from '../src/dev/sellaStatus';

const AT = '2026-12-28T12:00:00.000Z';
const LIFT = {
  Id: 'urn:odhactivitypoi:dss:lift:3_1', Source: 'dss', Mapping: { dss: { regionId: '3', skiarea_rid: '3' } },
  LicenseInfo: { License: 'CC0', ClosedData: false, LicenseHolder: 'https://www.dolomitisuperski.com' },
  Shortname: 'Example Lift', Number: '1', Active: true, OdhActive: true, LastChange: '2026-10-01T09:00:00+02:00',
  IsOpen: false, TagIds: ['lifts'], Detail: { en: { BaseText: 'Do not publish' } },
};
const page = (items: unknown[]) => ({ CurrentPage: 1, TotalPages: 1, TotalResults: items.length, NextPage: null, Items: items });

test('Sella report accepts published CC0 records in scope and uses retrieval rather than record change', () => {
  const snapshot = parseSellaReport(page([
    LIFT,
    { ...LIFT, Id: 'urn:odhactivitypoi:dss:slope:4_2', Mapping: { dss: { regionId: '4', skiarea_rid: '4b', skiresort_pid: '124' } },
      Shortname: 'Example Slope', LastChange: null, IsOpen: true },
    { ...LIFT, Id: 'urn:odhactivitypoi:dss:lift:4_441', Mapping: { dss: { regionId: '4', skiarea_rid: '4b', skiresort_pid: '124' } } },
    { ...LIFT, Id: 'urn:odhactivitypoi:dss:lift:3_4', LicenseInfo: { ...LIFT.LicenseInfo, ClosedData: true } },
    { ...LIFT, Id: 'urn:odhactivitypoi:dss:lift:5_5', Mapping: { dss: { regionId: '5', skiarea_rid: '5b' } } },
    { ...LIFT, Id: 'urn:odhactivitypoi:dss:lift:3_6', TagIds: ['skibus'] },
  ]), AT);
  assert.equal(snapshot.omitted, 4);
  assert.deepEqual(snapshot.rows.map(row => [row.sector, row.status, row.recordChangedAt]), [
    ['3/3', 'closed', '2026-10-01T07:00:00.000Z'], ['4/4b', 'open', null],
  ]);
  assert(!JSON.stringify(snapshot).includes('Do not publish'));
  assert.equal(sellaObservationEnd(snapshot, Date.parse(AT)), Date.parse('2026-12-28T23:00:00Z'));
  assert.equal(sellaObservationEnd(snapshot, Date.parse('2026-12-28T23:00:00Z')), null);
  assert.equal(sellaObservationEnd(snapshot, Date.parse(AT) - 1), null);
  assert.throws(() => parseSellaReport({ ...page([LIFT]), TotalPages: 2 }, AT), SellaDataError);
});

test('contradictory or malformed states never become closure or opening evidence', () => {
  const snapshot = parseSellaReport(page([
    LIFT, { ...LIFT, IsOpen: true }, LIFT,
    { ...LIFT, Id: 'urn:odhactivitypoi:dss:lift:3_2', LastChange: '2026-12-29T00:00:00Z' },
    { ...LIFT, Id: 'urn:odhactivitypoi:dss:lift:3_3', IsOpen: 'false' },
  ]), AT);
  assert.deepEqual(snapshot.rows.map(row => row.status), ['unknown', 'unknown', 'unknown']);
  assert.throws(() => parseSellaReport(page([LIFT, { ...LIFT, Shortname: 'Other ' }]), AT), SellaDataError);
});

test('the managed Sella endpoint shares a bounded fetch and does not renew a report on failure', async () => {
  let now = Date.parse(AT);
  let calls = 0;
  const load = () => fetchSellaStatus(async (input, request) => {
    const url = new URL(String(input));
    assert.equal(url.origin, 'https://tourism.api.opendatahub.com');
    assert.equal(url.pathname, '/v1/ODHActivityPoi');
    assert.equal(url.searchParams.get('source'), 'dss');
    assert.equal(request?.redirect, 'error');
    calls++;
    return calls === 1
      ? new Response(JSON.stringify(page([LIFT])), { headers: { 'Content-Type': 'application/json' } })
      : new Response(null, { status: 429, headers: { 'Retry-After': '120' } });
  }, () => now);
  const get = createSellaStatusHandler({ load, now: () => now });
  const log = () => {};
  const results = await Promise.all([get('GET', log), get('GET', log)]);
  assert.equal(calls, 1);
  for (const result of results) {
    assert.equal(result.status, 200);
    assert.equal(JSON.parse(result.body).retrievedAt, AT);
  }
  now += 59_000;
  assert.equal(JSON.parse((await get('GET', log)).body).retrievedAt, AT);
  now += 1_000;
  assert.equal((await get('GET', log)).headers['Retry-After'], '120');
  assert.equal((await get('GET', log)).status, 429);
  assert.equal((await get('POST', log)).status, 405);
  assert.equal(calls, 2);
});

test('the short response cache does not cross midnight at the resort', async () => {
  let now = Date.parse('2026-12-28T22:59:50Z');
  let calls = 0;
  const get = createSellaStatusHandler({ now: () => now, load: async () => {
    calls++;
    return parseSellaReport(page([LIFT]), new Date(now).toISOString());
  } });
  assert.equal((await get('GET', () => {})).status, 200);
  now += 10_000;
  assert.equal((await get('GET', () => {})).status, 429);
  now += 50_000;
  assert.equal(JSON.parse((await get('GET', () => {})).body).retrievedAt, new Date(now).toISOString());
  assert.equal(calls, 2);
});

test('Sella report distinguishes retrieval, prior reports, and closure coverage in both languages', async () => {
  const snapshot = parseSellaReport(page([LIFT]), AT);
  for (const language of ['en', 'he']) {
    const translation = JSON.parse(readFileSync(new URL(`../src/locales/${language}.json`, import.meta.url), 'utf8'));
    const i18n = createInstance();
    await i18n.init({ lng: language, resources: { [language]: { translation } } });
    const render = (blocked: boolean, routed: boolean) => renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <SellaStatusReport routingAvailable={routed} preview={{
          available: true, snapshot, busy: false, error: blocked ? 'upstream' : null, snapshotBlocked: blocked,
          now: Date.parse(AT), refresh: async () => {}, setNow: () => {},
        }} />
      </I18nextProvider>,
    );
    const escape = (value: string) => renderToStaticMarkup(<>{value}</>);
    const current = render(false, false);
    assert(current.includes('Example Lift'));
    assert(current.includes(escape(translation.sellaStatus.displayOnly)));
    assert(current.includes(escape(translation.statusPilot.state.closed)));
    assert(current.includes(escape(i18n.t('sellaStatus.areaCoverage', { lifts: 0, liftTotal: 1, runs: 0, runTotal: 0 }))));
    assert(current.includes(escape(i18n.t('statusReport.notApplied'))));
    const previous = render(true, true);
    assert(previous.includes(escape(translation.sellaStatus.previousNotice)));
    assert(previous.includes(escape(translation.statusReport.previous.closed)));
    assert(!previous.includes(escape(translation.sellaStatus.displayOnly)));
    assert(!previous.includes(escape(translation.statusReport.notApplied)));
  }
});
