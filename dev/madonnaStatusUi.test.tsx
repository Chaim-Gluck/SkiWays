import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { SellaStatusReport } from '../src/components/SellaStatusReport';
import { madonnaReportRows } from '../src/dev/madonnaReportRows';
import MadonnaStatusPilot from '../src/dev/MadonnaStatusPilot';
import {
  assessMadonnaObservation, type MadonnaPreview, type MadonnaRow,
} from '../src/dev/madonnaStatus';
import type { MadonnaStatusPreview } from '../src/dev/useMadonnaStatusPreview';
import { MADONNA_TRIAL, type MadonnaRoutingTrial } from '../src/dev/useMadonnaRoutingTrial';
import { assessMadonnaRouting } from '../src/dev/madonnaRestrictions';
import { trialDecision, usableTrialAssessment } from '../src/dev/statusTrial';
import type { ResortGraph } from '../src/types/domain';
import { ClosedPanel } from '../src/components/ClosedPanel';
import { ResortClosureNotice } from '../src/components/ResortClosureNotice';
import { LiveStatusSettingsDialog } from '../src/components/LiveStatusSettingsDialog';
import { TerrainInspector } from '../src/components/TerrainInspector';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';

const en = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));
const he = JSON.parse(readFileSync(new URL('../src/locales/he.json', import.meta.url), 'utf8'));
const FETCHED = '2026-11-18T10:04:00.000Z';
const escaped = (value: string) => renderToStaticMarkup(<>{value}</>);
const graph: ResortGraph = JSON.parse(readFileSync(new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8'));

test('the resort reminder keeps the warning and available actions in both languages', async () => {
  const officialUrl = 'https://example.com/resort-status';
  const onAction = () => assert.fail('Rendering must not trigger an action');
  for (const [lng, catalogue, dir] of [['en', en, 'ltr'], ['he', he, 'rtl']] as const) {
    const i18n = createInstance();
    await i18n.init({ lng, resources: { [lng]: { translation: catalogue } }, interpolation: { escapeValue: false } });
    const render = (withActions: boolean) => renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <ResortClosureNotice dir={dir} onDismiss={onAction}
          officialUrl={withActions ? officialUrl : undefined} onOpenClosed={withActions ? onAction : undefined} />
      </I18nextProvider>,
    );
    const notice = render(true);
    assert(notice.includes(`dir="${dir}"`));
    assert(notice.includes(escaped(catalogue.app.statusNotice.title)));
    assert(notice.includes(escaped(catalogue.app.statusNotice.text)));
    assert(notice.includes(`href="${officialUrl}"`));
    assert(notice.includes(escaped(catalogue.app.routes.checkClosures)));
    assert(notice.includes(`aria-label="${escaped(catalogue.common.dismiss)}"`));
    assert(!notice.includes(escaped(catalogue.closed.manualTip)));
    const warningOnly = render(false);
    assert(!warningOnly.includes(escaped(catalogue.app.routes.checkClosures)));
    assert(!warningOnly.includes(escaped(catalogue.app.statusNotice.hrefLabel)));
  }
});

test('Closed today puts live refresh before the closure lists and hides it when not enabled', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: en } } });
  const renderClosed = (busy?: boolean, inline = false, applied = inline) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <ClosedPanel closedKeys={['lift:Manual closure']} closable={[{ key: 'lift:Manual closure', kind: 'lift', label: 'Manual closure' }]}
        onClose={() => {}} onReopen={() => {}} onReopenAll={() => {}} onLocate={() => {}}
        operatorReport={inline && <p>Sample operator report row</p>} liveStatusApplied={applied}
        localStatusTrial={busy !== undefined} reportedClosures={busy === undefined ? []
          : [{ id: 'operator', kind: 'lift', name: 'Operator closure' }]}
        liveStatusRefresh={busy === undefined ? undefined : { busy, refresh: () => assert.fail('Render must not refresh') }} />
    </I18nextProvider>,
  );
  const label = escaped(en.statusPilot.refresh);
  const active = renderClosed(false);
  assert(active.includes(label));
  assert(active.includes(escaped(en.liveStatus.outageHeading)));
  assert(active.includes('My changes · 1'));
  assert(!active.includes(escaped(en.closed.manualTip)));
  assert(active.includes('Applied operator closures (1)'));
  assert.match(active, /aria-expanded="false" aria-controls="[^"]+"/);
  const operatorRow = active.indexOf('>Operator closure<');
  const manualRow = active.indexOf('>Manual closure<');
  assert(active.indexOf(label) < operatorRow);
  assert(manualRow > operatorRow);
  const manual = renderClosed(undefined);
  assert(!manual.includes(label));
  assert(manual.includes(escaped(en.closed.manualOnly)));
  assert(!manual.includes(escaped(en.liveStatus.operatorReport)));
  const [busyButton] = renderClosed(true).match(/<button[^>]*>/g) ?? [];
  assert(busyButton, 'The refresh button remains visible while loading');
  assert.match(busyButton, /disabled=""/);
  const inline = renderClosed(false, true);
  assert.doesNotMatch(inline, /Applied operator closures/, 'the report itself opens on what is closed');
  assert(inline.includes(escaped(en.liveStatus.reportTab)));
  assert.match(inline, /<button(?=[^>]*role="tab")(?=[^>]*aria-selected="true")(?=[^>]*id="[^"]+-report")/);
  assert.match(inline, /<button(?=[^>]*role="tab")(?=[^>]*aria-selected="false")(?=[^>]*id="[^"]+-manual")/);
  assert.match(inline, /<div(?=[^>]*role="tabpanel")(?=[^>]*id="[^"]+-manual-panel")[^>]*hidden=""/);
  assert(!inline.includes(escaped(en.liveStatus.operatorReport)));
  assert(!inline.includes('role="dialog"'));
  assert(!inline.includes('View operator report'));
});

test('live status is opt-in and its settings show one immediate switch without a save button', async () => {
  assert.equal(DEFAULT_PREFERENCES.useLiveStatus, false);
  const theme = createTheme({ components: { MuiDialog: { defaultProps: { disablePortal: true } } } });
  for (const [language, catalogue, dir, enabled] of [
    ['en', en, 'ltr', DEFAULT_PREFERENCES.useLiveStatus],
    ['he', he, 'rtl', true],
  ] as const) {
    const i18n = createInstance();
    await i18n.init({ lng: language, resources: { [language]: { translation: catalogue } }, interpolation: { escapeValue: false } });
    const html = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}><ThemeProvider theme={theme}>
        <LiveStatusSettingsDialog open useLiveStatus={enabled}
          supported={[{ id: 'madonna-di-campiglio', name: 'Madonna di Campiglio' }]}
          unsupported={[{ id: 'verbier', name: 'Verbier' }]}
          onClose={() => {}} onChange={() => assert.fail('Opening settings must not change the preference')} />
      </ThemeProvider></I18nextProvider>,
    );
    assert(html.includes(`dir="${dir}"`));
    for (const text of [
      catalogue.liveStatus.title, catalogue.liveStatus.setting,
      catalogue.liveStatus.supported, catalogue.liveStatus.notSupported,
      'Madonna di Campiglio', 'Verbier',
    ]) assert(html.includes(escaped(text)), text);
    assert(html.includes(`aria-label="${escaped(catalogue.common.close)}"`));
    assert(!html.includes(`>${escaped(catalogue.common.cancel)}<`));
    const signs = [...html.matchAll(/data-testid="(CheckCircleIcon|HourglassEmptyIcon)"[\s\S]*?<bdi>([^<]+)<\/bdi>/g)].map(match => [match[2], match[1]]);
    assert.deepEqual(signs, [['Madonna di Campiglio', 'CheckCircleIcon'], ['Verbier', 'HourglassEmptyIcon']]);
    assert.doesNotMatch(html, /<details\b|Partial routing coverage|כיסוי חלקי/);
    const switches = html.match(/<input[^>]*role="switch"[^>]*>/g) ?? [];
    assert.equal(switches.length, 1);
    assert.equal(switches[0].includes('checked=""'), enabled);
    assert.equal((html.match(/<button\b/g) ?? []).length, 1, 'Only the close button is needed');
    assert.match(html, /padding-inline-start:10px/);
  }
});

test('terrain cards distinguish reported statuses with outlined pills and keep unknown neutral', async () => {
  const lift = graph.edges.find(edge => edge.kind === 'lift');
  const piste = graph.edges.find(edge => edge.kind === 'piste');
  assert(lift && piste);
  for (const [lng, catalogue, dir, mode, edge] of [
    ['en', en, 'ltr', 'light', lift], ['he', he, 'rtl', 'dark', piste],
  ] as const) {
    const i18n = createInstance();
    await i18n.init({ lng, resources: { [lng]: { translation: catalogue } } });
    const selected = { key: edge.id, edge, edges: [edge], line: [edge] };
    const render = (status?: 'open' | 'partial' | 'preparation' | 'closed' | 'unknown', manualClosed = false) => renderToStaticMarkup(
      <I18nextProvider i18n={i18n}><ThemeProvider theme={createTheme({ palette: { mode } })}>
        <TerrainInspector candidates={[selected]} selected={selected} reported={status} manualClosed={manualClosed}
          avoided={false} mobile dir={dir} onSelect={() => {}} onDismiss={() => {}} onAvoid={() => {}} onCloseToday={() => {}} onReport={() => {}} />
      </ThemeProvider></I18nextProvider>,
    );
    for (const [status, color] of [['open', 'Success'], ['partial', 'Warning'], ['preparation', 'Warning'], ['closed', 'Error']] as const) {
      const html = render(status);
      assert.match(html, new RegExp(`MuiChip-outlined[^"]*MuiChip-color${color}`));
      assert(html.includes(escaped(catalogue.terrain.reported[status])));
      assert(!html.includes(escaped(catalogue.terrain.reported.unknown)));
    }
    for (const status of [undefined, 'unknown'] as const) {
      const html = render(status);
      assert(html.includes(escaped(catalogue.terrain.reported.unknown)));
      assert.doesNotMatch(html, /MuiChip-root/);
    }
    const manual = render('open', true);
    assert(manual.includes(escaped(catalogue.terrain.reported.open)));
    assert(manual.includes(escaped(catalogue.terrain.closedByYou)));
  }
});

function row(sourceId: string, area: MadonnaRow['area'], kind: MadonnaRow['kind'], name: string, sourceType: string): MadonnaRow {
  return {
    id: JSON.stringify([kind, sourceId]), sourceId, kind, area, ref: '', name, sourceType,
    rawStatus: 'Chiuso', rawCode: '0', hours: null, period: null, lengthM: null, dropM: null,
  };
}

function fixture(): MadonnaPreview {
  return {
    version: 1, sourceUpdatedAt: null, fetchedAt: FETCHED,
    pageFetchedAt: { lifts: FETCHED, pistes: FETCHED },
    items: [
      { ...row('2236', 'madonna', 'lift', "Groste' 1", 'Cabinovia'), ref: '45', hours: '08:30:00 - 16:30', period: '21/11/26 - 22/11/26' },
      { ...row('8351', 'madonna', 'lift', 'Pinzolo Campiglio express III Colarin-Patascoss', 'Cabinovia'), ref: '72' },
      { ...row('2388', 'pinzolo', 'lift', 'Pinzolo Campiglio express III Colarin-Patascoss', 'Cabinovia'), ref: '72' },
      { ...row('8239', 'pinzolo', 'lift', "Forest Zip Line Pra' Rodont", 'Forest Zip Line'), ref: 'FZL' },
      { ...row('2265', 'madonna', 'piste', 'Graffer', 'Pista blu'), ref: '60', lengthM: 4830 },
      { ...row('2325', 'pinzolo', 'piste', 'Brenta Snowpark', 'Snowpark'), ref: '116' },
      { ...row('2322', 'folgarida-marilleva', 'piste', 'Family Park Daolasa', 'Family Park'), ref: 'FPD' },
    ],
  };
}

async function render(
  snapshot: MadonnaPreview, now: number, language = 'en', error: MadonnaStatusPreview['error'] = null, enabled = false,
  displayOnly = false,
) {
  const i18n = createInstance();
  await i18n.init({ lng: language, resources: { en: { translation: en }, he: { translation: he } }, interpolation: { escapeValue: false } });
  let refreshes = 0;
  const preview: MadonnaStatusPreview = {
    available: true, snapshot, now, setNow: () => {}, refreshIfOlder: () => false, busy: false, error,
    refresh: async () => { refreshes++; },
    assessment: assessMadonnaObservation(snapshot, now),
  };
  const assessment = assessMadonnaRouting(snapshot, graph, now);
  const usableReport = usableTrialAssessment(assessment, now);
  const decision = trialDecision(assessment, enabled, 'now', now, MADONNA_TRIAL);
  const trial: MadonnaRoutingTrial = {
    available: true, snapshot, now, busy: false, refreshIfOlder: () => false, error, refresh: preview.refresh,
    enabled, setEnabled: () => {}, preview, assessment, usableReport,
    sourceId: decision.sourceId, keys: decision.keys, signature: decision.signature,
    eligibilityNotice: {
      key: assessment.reason === 'ready' && !usableReport ? MADONNA_TRIAL.noReviewedKey : MADONNA_TRIAL.reasonKey(assessment.reason),
    },
    navNotice: { key: usableReport ? MADONNA_TRIAL.navKey(assessment.refreshRecommended) : MADONNA_TRIAL.unverifiedKey },
    current: (mode = 'now', at = now) => trialDecision(assessMadonnaRouting(snapshot, graph, at), enabled, mode, at, MADONNA_TRIAL),
  };
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}><MadonnaStatusPilot preview={preview} trial={displayOnly ? undefined : trial} /></I18nextProvider>,
  );
  assert.equal(refreshes, 0);
  const rows = madonnaReportRows(snapshot, now, preview.assessment.reason === 'ready',
    displayOnly ? undefined : trial, i18n.t);
  return { html: html.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, ''), rows };
}

type Rendered = Awaited<ReturnType<typeof render>>;
const reported = (rows: Rendered['rows'], name: string) => {
  const row = rows.find(row => row.name === name);
  assert(row, name);
  return { ...row, text: renderToStaticMarkup(<>{row.details}</>) };
};

const NOON = Date.parse('2026-11-18T10:10:00.000Z');
const OUTDATED = Date.parse('2026-11-20T12:00:00.000Z');

test('the managed status panel has no routing switch and labels a disabled API as unavailable', async () => {
  const { html } = await render(fixture(), NOON, 'en', 'unavailable', true, true);
  assert(html.includes(escaped(en.madonnaPilot.displayOnly)));
  assert(html.includes(escaped(en.statusPilot.error.unavailable)));
  assert(html.includes('4 lift/service entries and 3 piste/activity entries'));
  assert(!html.includes('type="checkbox"'));
  assert(!html.includes(escaped(en.madonnaTrial.active)));
});

test('Madonna keeps every source entry and its published details', async () => {
  const { html, rows } = await render(fixture(), NOON);
  assert.equal(rows.length, fixture().items.length);
  assert.deepEqual(rows.filter(row => row.ref === '72').map(row => row.area), ['madonna', 'pinzolo']);
  const lift = reported(rows, "Groste' 1");
  for (const text of ['08:30:00 - 16:30', '21/11/26 - 22/11/26']) assert(lift.text.includes(text), text);
  assert(reported(rows, "Forest Zip Line Pra' Rodont").text.includes(en.madonnaPilot.hoursUnknown));
  assert(html.includes('4 lift/service entries and 3 piste/activity entries'));
  assert(html.includes('Source update time unavailable.'));
  assert(!html.includes(escaped(en.madonnaTrial.active)));
  assert(!html.includes(escaped(en.madonnaPilot.refreshRecommended)));
});

test('both resort reports share one layout: filters, collapsed information, then rows', async () => {
  const madonna = (await render(fixture(), NOON, 'en', null, true)).html;
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: en } } });
  const at = '2026-12-28T12:00:00.000Z';
  const sella = renderToStaticMarkup(<I18nextProvider i18n={i18n}><SellaStatusReport routingAvailable preview={{
    available: true, busy: false, refreshIfOlder: () => false, error: null, now: Date.parse(at), refresh: async () => {}, setNow: () => {},
    snapshot: { retrievedAt: at, omitted: 0, rows: [{ id: 'urn:odhactivitypoi:dss:lift:3_1', sector: '3/3', kind: 'lift', name: 'Example',
      ref: '1', status: 'closed', recordChangedAt: null, hours: null }] },
  }} /></I18nextProvider>).replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '');
  const outline = (html: string) => {
    const info = html.match(/<button[^>]*aria-expanded="false"[^>]*aria-controls="([^"]+-info)"[^>]*>/);
    assert(info);
    const panel = html.indexOf(`id="${info[1]}"`);
    const firstRow = html.indexOf('aria-haspopup="dialog"');
    const filters = html.indexOf(`>${en.statusReport.viewClosed}<`);
    assert(info.index! < panel && panel < filters && filters < firstRow);
    assert.match(html.slice(html.lastIndexOf('<', panel), html.indexOf('>', panel)), /MuiCollapse-hidden/);
    assert(!html.includes('role="alert"'));
    return html.slice(panel, firstRow);
  };
  assert.match(outline(madonna), /Retrieved \(resort time\): lifts .* · pistes /);
  assert.match(outline(sella), /Retrieved at .*resort time/);
});

test('warnings stay in view while the rest of the report information is collapsed', async () => {
  const { html, rows } = await render(fixture(), OUTDATED, 'en', null, true);
  assert.match(html, /role="alert"/);
  assert(html.indexOf(escaped(en.madonnaPilot.reason['different-day'])) < html.indexOf(`>${en.statusReport.viewClosed}<`));
  assert(rows.every(row => row.tone === 'unknown' || row.status.startsWith('Last reported')));
  assert(!html.includes(escaped(en.madonnaTrial.active)));
});

test('Madonna keeps the same numerical row order when a refresh reorders the feed', async () => {
  const first: MadonnaRow = { ...row('a', 'madonna', 'lift', 'Genziana', 'Seggiovia'), ref: '9' };
  const second: MadonnaRow = { ...row('b', 'madonna', 'lift', 'Patascoss', 'Seggiovia'), ref: '45' };
  const third: MadonnaRow = row('c', 'madonna', 'lift', 'Unnumbered', 'Seggiovia');
  for (const items of [[third, second, first], [first, third, second]]) {
    const { html } = await render({ ...fixture(), items }, NOON);
    const at = ['9 · Genziana', '45 · Patascoss', 'Unnumbered'].map(name => html.indexOf(name));
    assert(at[0] > 0 && at[0] < at[1] && at[1] < at[2]);
  }
});

test('Madonna colors the reported state independently of whether a report is usable for routing', async () => {
  const snapshot = fixture();
  snapshot.items[4] = { ...snapshot.items[4], rawStatus: 'Aperto', rawCode: '1' };
  snapshot.items[5] = { ...snapshot.items[5], rawStatus: '', rawCode: null, missing: true };
  const states = ({ rows }: Rendered) => ['Graffer', 'Family Park Daolasa', 'Brenta Snowpark']
    .map(name => { const { tone, status } = reported(rows, name); return [tone, status]; });
  const initial = await render(snapshot, NOON);
  assert.deepEqual(states(initial), [['open', 'Reported open'], ['closed', 'Reported closed'], ['unknown', 'Unknown']]);
  assert.match(initial.html, /Family Park Daolasa[\s\S]*Reported closed/);
  assert(!initial.html.includes('Graffer'), 'an open lift is not in the closed view');
  const failed = await render(snapshot, NOON, 'en', 'upstream');
  assert.deepEqual(states(failed), states(initial));
  assert(failed.html.includes('Still using the last report'));
  const outdated = await render(snapshot, OUTDATED, 'en', null, true);
  assert.deepEqual(states(outdated), [['open', 'Last reported open'], ['closed', 'Last reported closed'], ['unknown', 'Unknown']]);
  assert(outdated.html.includes(escaped(en.madonnaPilot.reason['different-day'])));
});

test('no failed refresh drops known closures, and only a report older than a ski day stops counting', async () => {
  const snapshot = fixture();
  for (const [at, error] of [[NOON, 'upstream'], [NOON, 'network'], [NOON, 'rateLimited'],
    [Date.parse('2026-11-18T23:30:00.000Z'), 'network'], [Date.parse('2026-11-19T09:00:00.000Z'), null]] as const) {
    const { html } = await render(snapshot, at, 'en', error, true);
    assert(html.includes('Still using the last report'), String(error));
    assert(html.includes(escaped(en.madonnaTrial.active)));
  }
  const { html: outdated } = await render(snapshot, OUTDATED, 'en', 'network', true);
  assert(!outdated.includes('Still using the last report'));
  assert(!outdated.includes(escaped(en.madonnaTrial.active)));
});

test('a closure that routes ignore says so on the row and explains why in its details', async () => {
  const { html, rows } = await render(fixture(), NOON, 'en', null, true);
  assert(html.includes(escaped(en.madonnaTrial.active)));
  assert(html.includes(escaped(en.madonnaTrial.partial)));
  const park = reported(rows, 'Brenta Snowpark');
  assert.equal(park.notApplied, true);
  assert(park.text.includes(escaped(en.madonnaTrial.hold.activity)));
  const applied = rows.find(row => row.id === JSON.stringify(['lift', '2236']))!;
  assert.equal(applied.notApplied, false);
  assert(renderToStaticMarkup(<>{applied.details}</>).includes(escaped(en.statusReport.matched)));
  assert((await render(fixture(), NOON)).rows.every(row => !row.notApplied));
});

test("an Iconic route in Madonna's report names the piste that closes it", async () => {
  const snapshot = fixture();
  const area = 'folgarida-marilleva' as const;
  const piste = (sourceId: string, ref: string, name: string, open: boolean) => ({
    ...row(sourceId, area, 'piste', name, 'Pista nera'), ref, rawStatus: open ? 'Aperto' : 'Chiuso', rawCode: open ? '1' : '0', missing: false });
  snapshot.items = [...snapshot.items, piste('9001', '1', 'Nera Folgarida', false), piste('9002', '5', 'Provetti', true),
    piste('2348', 'D', 'M. Spolverino - Folgarida', false), piste('2346', 'B', 'M.Vigo - Marilleva 1400', true)];
  const { rows } = await render(snapshot, NOON, 'en', null, true);
  const text = (name: string) => renderToStaticMarkup(<>{rows.find(item => item.name === name)!.details}</>);
  const route = rows.find(item => item.ref === 'D')!;
  assert.equal(route.note, 'Iconic route');
  assert(text(route.name).includes('Closed on it now: 1 \u00b7 Nera Folgarida.'));
  assert(!text(route.name).includes(escaped(en.madonnaTrial.hold.activity)));
  assert(!text('M.Vigo - Marilleva 1400').includes('Closed on it now'));
  assert.equal(rows.find(item => item.ref === '1')!.note, undefined);
  assert.equal(reported(rows, 'Brenta Snowpark').notApplied, true, 'parks keep their own explanation');
});

test('Madonna same-day age advice does not discard displayed data and midnight changes its qualification', async () => {
  const { html: aged } = await render(fixture(), Date.parse('2026-11-18T12:00:00.000Z'));
  assert(aged.includes(escaped(en.madonnaPilot.refreshRecommended)));
  assert(aged.includes('4 lift/service entries and 3 piste/activity entries'));
  const { html: expired, rows } = await render(fixture(), OUTDATED);
  assert(expired.includes(escaped(en.madonnaPilot.reason['different-day'])));
  assert(!expired.includes(escaped(en.madonnaPilot.refreshRecommended)));
  assert(reported(rows, 'Graffer'));
});

test('Madonna retains failure and missing-item explanations, escapes source text and does not invent an update clock', async () => {
  const snapshot = fixture();
  snapshot.items.push({
    ...row('missing', 'folgarida-marilleva', 'piste', 'Skiweg Brenzi', 'Pista blu'), rawStatus: '', rawCode: null, missing: true,
  });
  snapshot.items.push({
    ...row('unsafe-text', 'madonna', 'lift', '<img src="source-marker">', 'Unknown source category'),
    rawStatus: 'Unfamiliar status', rawCode: 'new',
  });
  const { html, rows } = await render(snapshot, NOON, 'en', 'upstream');
  assert(html.includes('Still using the last report'));
  assert(reported(rows, 'Skiweg Brenzi').text.includes(escaped(en.statusPilot.issue.missing)));
  assert(reported(rows, '<img src="source-marker">').text.includes('Unfamiliar status'));
  snapshot.items.at(-1)!.rawStatus = 'Chiuso';
  const { html: closed } = await render(snapshot, NOON);
  assert(closed.includes('&lt;img'));
  assert(!closed.includes('<img src="source-marker">'));
  assert(html.includes('5 lift/service entries and 3 piste/activity entries'));
  assert.equal(snapshot.sourceUpdatedAt, null);
});

test('Madonna shows a partial opening and its note instead of a fully open label', async () => {
  const snapshot = fixture();
  snapshot.items = [{
    ...row('2283', 'madonna', 'piste', 'Spinale diretta', 'Pista rossa'), ref: '73',
    rawStatus: 'Aperto', rawCode: '1', note: 'Aperta fino al bivio con la pista Fortini (n.77)',
  }];
  const partial = reported((await render(snapshot, NOON, 'en', null, true)).rows, 'Spinale diretta');
  assert.deepEqual([partial.tone, partial.status], ['partial', 'Partially open']);
  assert(partial.text.includes('Aperta fino al bivio con la pista Fortini (n.77)'));
});

test('Madonna Hebrew renders translated policy and preserves official names', async () => {
  const { html, rows } = await render(fixture(), Date.parse('2026-11-18T12:00:00.000Z'), 'he');
  assert(html.includes(escaped(he.madonnaPilot.sourceTimeUnknown)));
  assert(html.includes(escaped(he.madonnaPilot.refreshRecommended)));
  assert(reported(rows, 'Graffer'));
  assert(!/madonnaPilot\.|statusReport\./.test(html + rows.map(row => row.status + renderToStaticMarkup(<>{row.details}</>)).join()));
});

test('Madonna catalogue keys, interpolation and Hebrew dual variants agree', () => {
  const flatten = (value: Record<string, unknown>, prefix = '', result: Record<string, string> = {}) => {
    for (const [key, entry] of Object.entries(value)) {
      const full = prefix ? `${prefix}.${key}` : key;
      if (typeof entry === 'string') result[full] = entry;
      else if (entry && typeof entry === 'object' && !Array.isArray(entry)) flatten(entry as Record<string, unknown>, full, result);
      else assert.fail(`Invalid catalogue value ${full}`);
    }
    return result;
  };
  const english = flatten({ madonnaPilot: en.madonnaPilot, madonnaTrial: en.madonnaTrial, statusReport: en.statusReport, sellaStatus: en.sellaStatus });
  const hebrew = flatten({ madonnaPilot: he.madonnaPilot, madonnaTrial: he.madonnaTrial, statusReport: he.statusReport, sellaStatus: he.sellaStatus });
  const params = (s: string) => [...s.matchAll(/{{\s*([^}]+?)\s*}}/g)].map(m => m[1]).sort();
  for (const [key, value] of Object.entries(english)) {
    assert.equal(typeof hebrew[key], 'string', key);
    assert.deepEqual(params(value), params(hebrew[key]), key);
    if (key.endsWith('_other')) assert.equal(typeof hebrew[`${key.slice(0, -6)}_two`], 'string', key);
  }
  for (const [key, value] of Object.entries(hebrew)) {
    const counterpart = key.endsWith('_two') ? `${key.slice(0, -4)}_other` : key;
    assert.equal(typeof english[counterpart], 'string', key);
    assert.deepEqual(params(value), params(english[counterpart]), key);
  }
});
