import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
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
  assert(active.includes('Manual closures · 1'));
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
  assert.equal(inline.match(/Applied operator closures \(1\)/g)?.length, 1);
  assert(inline.includes(escaped(en.liveStatus.reportTab)));
  assert.match(inline, /<button(?=[^>]*role="tab")(?=[^>]*aria-selected="true")(?=[^>]*id="[^"]+-report")/);
  assert.match(inline, /<button(?=[^>]*role="tab")(?=[^>]*aria-selected="false")(?=[^>]*id="[^"]+-manual")/);
  assert.match(inline, /<div(?=[^>]*role="tabpanel")(?=[^>]*id="[^"]+-manual-panel")[^>]*hidden=""/);
  assert(inline.indexOf('Sample operator report row') < inline.indexOf('Applied operator closures (1)'));
  assert(!inline.includes(escaped(en.liveStatus.operatorReport)));
  assert(!inline.includes('role="dialog"'));
  assert(!inline.includes('View operator report'));
  assert(!renderClosed(false, true, false).includes('Applied operator closures (1)'));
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
    assert.match(html, /<ul[^>]*aria-labelledby="live-status-not-supported"[^>]*><li><bdi>Verbier<\/bdi><\/li><\/ul>/);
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
    const selected = { key: edge.id, edge, edges: [edge] };
    const render = (status?: 'open' | 'partial' | 'closed' | 'unknown', manualClosed = false) => renderToStaticMarkup(
      <I18nextProvider i18n={i18n}><ThemeProvider theme={createTheme({ palette: { mode } })}>
        <TerrainInspector candidates={[selected]} selected={selected} reported={status} manualClosed={manualClosed}
          avoided={false} mobile dir={dir} onSelect={() => {}} onDismiss={() => {}} onAvoid={() => {}} onCloseToday={() => {}} />
      </ThemeProvider></I18nextProvider>,
    );
    for (const [status, color] of [['open', 'Success'], ['partial', 'Warning'], ['closed', 'Error']] as const) {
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
  displayOnly = false, snapshotBlocked = error !== null && error !== 'rateLimited', detailDialog = false,
) {
  const i18n = createInstance();
  await i18n.init({ lng: language, resources: { en: { translation: en }, he: { translation: he } }, interpolation: { escapeValue: false } });
  let refreshes = 0;
  const preview: MadonnaStatusPreview = {
    available: true, snapshot, now, setNow: () => {}, busy: false, error, snapshotBlocked,
    refresh: async () => { refreshes++; },
    assessment: assessMadonnaObservation(snapshot, now),
  };
  const activeSnapshot = snapshotBlocked ? null : snapshot;
  const assessment = assessMadonnaRouting(activeSnapshot, graph, now);
  const usableReport = usableTrialAssessment(assessment, now);
  const decision = trialDecision(assessment, enabled, 'now', now, MADONNA_TRIAL);
  const trial: MadonnaRoutingTrial = {
    available: true, snapshot, now, busy: false, error, refresh: preview.refresh,
    enabled, setEnabled: () => {}, preview, assessment, usableReport,
    sourceId: decision.sourceId, keys: decision.keys, signature: decision.signature,
    eligibilityNotice: {
      key: assessment.reason === 'ready' && !usableReport ? MADONNA_TRIAL.noReviewedKey : MADONNA_TRIAL.reasonKey(assessment.reason),
    },
    navNotice: { key: usableReport ? MADONNA_TRIAL.navKey(assessment.refreshRecommended) : MADONNA_TRIAL.unverifiedKey },
    current: (mode = 'now', at = now) => trialDecision(assessMadonnaRouting(activeSnapshot, graph, at), enabled, mode, at, MADONNA_TRIAL),
  };
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}><MadonnaStatusPilot preview={preview} trial={displayOnly ? undefined : trial} detailDialog={detailDialog} /></I18nextProvider>,
  );
  assert.equal(refreshes, 0);
  return html;
}

test('the managed status panel has no routing switch and labels a disabled API as unavailable', async () => {
  const html = await render(fixture(), Date.parse('2026-11-18T10:10:00.000Z'), 'en', 'unavailable', true, true);
  assert(html.includes(escaped(en.madonnaPilot.displayOnly)));
  assert(html.includes(escaped(en.statusPilot.error.unavailable)));
  assert(html.includes('4 lift/service entries and 3 piste/activity entries'));
  assert(!html.includes('type="checkbox"'));
  assert(!html.includes(escaped(en.madonnaTrial.active)));
});

test('Madonna keeps the complete preview without duplicating the settings switch', async () => {
  const html = await render(fixture(), Date.parse('2026-11-18T10:10:00.000Z'));
  for (const name of ['Madonna di Campiglio', 'Pinzolo', 'Folgarida-Marilleva', 'Graffer', 'Forest Zip Line', 'Brenta Snowpark', 'Family Park Daolasa']) {
    assert(html.includes(name), name);
  }
  assert.equal((html.match(/>72 · Pinzolo Campiglio express III Colarin-Patascoss</g) ?? []).length, 2);
  assert(html.includes('4 lift/service entries and 3 piste/activity entries'));
  assert(html.includes('Source update time unavailable.'));
  assert(html.includes('21/11/26 - 22/11/26'));
  assert(html.includes('08:30:00 - 16:30'));
  assert(html.includes('blank or 00:00'));
  assert(!html.includes('type="checkbox"'));
  assert(!/<input[^>]*checked=""/.test(html));
  assert(!html.includes(escaped(en.statusTrial.enable)));
  assert(!html.includes(escaped(en.statusPilot.refresh)));
  assert(!html.includes(escaped(en.madonnaTrial.active)));
  assert(!html.includes(escaped(en.madonnaPilot.refreshRecommended)));
});

test('Madonna puts both terrain sections in each area and keeps report information collapsed', async () => {
  const html = (await render(fixture(), Date.parse('2026-11-18T10:10:00.000Z'), 'en', null, true))
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '');
  const disclosures = [...html.matchAll(/<details([^>]*)><summary[^>]*>(.*?)<\/summary>/g)];
  assert.deepEqual(disclosures.map(([, , heading]) => heading.replace(/<\/?bdi>/g, '')), [
    'Madonna di Campiglio', 'Pinzolo', 'Folgarida-Marilleva', en.madonnaPilot.reportDetails,
  ]);
  assert.deepEqual(disclosures.map(([, attrs]) => /\bopen=""/.test(attrs)), [true, false, false, false]);
  for (const [index, area] of ['Madonna di Campiglio', 'Pinzolo', 'Folgarida-Marilleva'].entries()) {
    const section = html.slice(disclosures[index].index, disclosures[index + 1].index);
    assert(section.includes(`aria-label="${area}: Lifts / services (`));
    assert(section.includes(`aria-label="${area}: Pistes / activities (`));
  }
  assert.match(html.slice(0, disclosures[0].index), /Retrieved \(resort time\): lifts .* · pistes .*Operator update time: not provided/);
  assert.equal((html.match(/role="alert"/g) ?? []).length, 1);
});

test('the Closed report leads with rows and still leads with a warning for previous reports', async () => {
  const snapshot = fixture();
  const now = Date.parse('2026-11-18T10:10:00.000Z');
  const renderReport = (at: number) => render(snapshot, at, 'en', null, true, false, false, true);
  const fresh = await renderReport(now);
  assert(!fresh.includes('role="alert"'));
  assert(fresh.indexOf('Retrieved (resort time)') > fresh.indexOf(escaped(en.madonnaPilot.reportDetails)));
  const previous = await renderReport(Date.parse('2026-11-18T23:00:00.000Z'));
  assert.match(previous, /role="alert"/);
  assert(previous.indexOf(escaped(en.madonnaPilot.reason['different-day'])) < previous.indexOf('Madonna di Campiglio'));
  assert(previous.includes(escaped(en.madonnaPilot.previousState.closed)));
});

test('Madonna shows name, number and status while hiding row details by default', async () => {
  const html = await render(fixture(), Date.parse('2026-11-18T10:10:00.000Z'), 'en', null, true);
  const firstRow = (html.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) ?? []).find(markup => markup.includes('Details for 45'));
  assert(firstRow);
  const controls = firstRow.match(/aria-controls="([^"]+)"/);
  assert(controls);
  assert.match(firstRow, /aria-expanded="false"/);
  const detailsTag = [...firstRow.matchAll(/<div\b[^>]*>/g)].find(([tag]) => tag.includes(` id="${controls[1]}"`));
  assert(detailsTag);
  assert.match(detailsTag[0], /\bhidden=""/);
  const summary = firstRow.slice(0, detailsTag.index);
  const details = firstRow.slice(detailsTag.index);
  assert(summary.includes('45 · Groste'));
  assert(summary.includes('Reported closed'));
  for (const text of ['Source category', '08:30:00 - 16:30', '21/11/26 - 22/11/26']) {
    assert(!summary.includes(text), text);
    assert(details.includes(text), text);
  }
});

test('Madonna keeps the same numerical row order and details when a refresh reorders the feed', async () => {
  const first: MadonnaRow = {
    ...row('2263', 'madonna', 'piste', 'Genziana', 'Pista rossa'),
    ref: '45', note: 'Operator note from the first report',
  };
  const second: MadonnaRow = {
    ...row('2308', 'madonna', 'piste', 'Patascoss', 'Pista rossa'),
    ref: '94', rawStatus: 'Aperto', rawCode: '1',
  };
  const snapshot = { ...fixture(), items: [second, first] };
  for (const items of [snapshot.items, [...snapshot.items].reverse()]) {
    const html = await render({ ...snapshot, items }, Date.parse('2026-11-18T10:10:00.000Z'));
    const labels = [...html.matchAll(/aria-label="(Details for [^"]+)"/g)].map(match => match[1]);
    assert.deepEqual(labels, ['Details for 45 · Genziana', 'Details for 94 · Patascoss']);
    assert(html.includes('Operator note from the first report'));
  }
});

test('Madonna colors the reported state independently of whether a report is usable for routing', async () => {
  const snapshot = fixture();
  snapshot.items[4] = { ...snapshot.items[4], rawStatus: 'Aperto', rawCode: '1' };
  snapshot.items[5] = { ...snapshot.items[5], rawStatus: '', rawCode: null, missing: true };
  const now = Date.parse('2026-11-18T10:10:00.000Z');
  const color = (html: string, label: string) => {
    const chips = html.matchAll(/<div class="(MuiChip-root[^"]*)"><span[^>]*>([^<]*)<\/span><\/div>/g);
    return [...chips].find(([, , text]) => text === label)?.[1];
  };
  const initial = await render(snapshot, now);
  assert.match(color(initial, 'Reported open') ?? '', /\bMuiChip-colorSuccess\b/);
  assert.match(color(initial, 'Reported open') ?? '', /\bMuiChip-filled\b/);
  assert.match(color(initial, 'Reported closed') ?? '', /\bMuiChip-colorError\b/);
  const failed = await render(snapshot, now, 'en', 'upstream');
  assert.match(color(failed, 'Last reported open') ?? '', /\bMuiChip-colorSuccess\b/);
  assert.match(color(failed, 'Last reported closed') ?? '', /\bMuiChip-colorError\b/);
  assert(failed.includes(escaped(en.liveStatus.previousReport)));
  const earlyAt = '2026-12-16T06:52:29.000Z';
  const earlySnapshot = { ...snapshot, fetchedAt: earlyAt, pageFetchedAt: { lifts: '2026-12-16T06:52:27.000Z', pistes: earlyAt } };
  for (const [report, at, reason] of [
    [earlySnapshot, '2026-12-16T06:53:53.000Z', 'before-window'],
    [snapshot, '2026-11-18T23:00:00.000Z', 'different-day'],
  ] as const) {
    const reference = await render(report, Date.parse(at), 'en', null, true);
    assert.match(color(reference, 'Last reported open') ?? '', /\bMuiChip-colorSuccess\b/);
    assert.match(color(reference, 'Last reported closed') ?? '', /\bMuiChip-colorError\b/);
    assert.match(color(reference, en.statusPilot.state.unknown) ?? '', /\bMuiChip-colorDefault\b/);
    assert(reference.includes(escaped(en.madonnaPilot.reason[reason])));
    assert(!reference.includes(escaped(en.madonnaTrial.active)));
  }
});

test('a refresh cooldown keeps eligible closures without reviving an invalidated or expired report', async () => {
  const snapshot = fixture();
  const now = Date.parse('2026-11-18T10:10:00.000Z');
  const retained = await render(snapshot, now, 'en', 'rateLimited', true);
  assert(retained.includes(escaped(en.liveStatus.cooldownRetained)));
  assert(retained.includes(escaped(en.madonnaTrial.active)));
  assert(!retained.includes(escaped(en.liveStatus.previousReport)));
  for (const [at, blocked] of [[now, true], [Date.parse('2026-11-18T23:00:00.000Z'), false]] as const) {
    const inactive = await render(snapshot, at, 'en', 'rateLimited', true, false, blocked);
    assert(!inactive.includes(escaped(en.liveStatus.cooldownRetained)));
    assert(!inactive.includes(escaped(en.madonnaTrial.active)));
    assert(inactive.includes(escaped(en.liveStatus.previousReport)));
  }
});

test('enabled Madonna trial shows partial coverage and per-row holds without hiding source entries', async () => {
  const html = await render(fixture(), Date.parse('2026-11-18T10:10:00.000Z'), 'en', null, true);
  assert(html.includes(escaped(en.madonnaTrial.active)));
  assert(html.includes(escaped(en.madonnaTrial.partial)));
  assert(html.includes(escaped(en.madonnaTrial.hold.activity)));
  assert(html.includes(escaped(en.statusTrial.reviewedItem)));
  assert(html.includes('Brenta Snowpark'));
  assert(html.includes('4 lift/service entries and 3 piste/activity entries'));
  assert(!/<input[^>]*checked=""/.test(html));
  const expired = await render(fixture(), Date.parse('2026-11-18T23:00:00.000Z'), 'en', null, true);
  assert(!expired.includes(escaped(en.madonnaTrial.active)));
  assert(expired.includes(escaped(en.madonnaPilot.reason['different-day'])));
});

test('Madonna same-day age advice does not discard displayed data and midnight changes its qualification', async () => {
  const snapshot = fixture();
  const aged = await render(snapshot, Date.parse('2026-11-18T12:00:00.000Z'));
  assert(aged.includes(escaped(en.madonnaPilot.refreshRecommended)));
  assert(aged.includes('4 lift/service entries and 3 piste/activity entries'));
  assert(aged.includes('Source update time unavailable.'));
  const expired = await render(snapshot, Date.parse('2026-11-18T23:00:00.000Z'));
  assert(expired.includes(escaped(en.madonnaPilot.reason['different-day'])));
  assert(!expired.includes(escaped(en.madonnaPilot.refreshRecommended)));
  assert(expired.includes('Graffer'));
});

test('Madonna retains failure and missing-item explanations, escapes source text and does not invent an update clock', async () => {
  const snapshot = fixture();
  snapshot.items.push({
    ...row('missing', 'folgarida-marilleva', 'piste', 'Skiweg Brenzi', 'Pista blu'),
    rawStatus: '', rawCode: null, missing: true,
  });
  snapshot.items.push({
    ...row('unsafe-text', 'madonna', 'piste', '<img src="source-marker">', 'Unknown source category'),
    rawStatus: 'Unfamiliar status', rawCode: 'new',
  });
  const html = await render(snapshot, Date.parse('2026-11-18T10:10:00.000Z'), 'en', 'upstream');
  assert(html.includes(escaped(en.statusPilot.previous)));
  assert(html.includes(escaped(en.statusPilot.issue.missing)));
  assert(html.includes('Unfamiliar status'));
  assert(html.includes('&lt;img'));
  assert(!html.includes('<img src="source-marker">'));
  assert(html.includes('4 lift/service entries and 4 piste/activity entries'));
  assert.equal(snapshot.sourceUpdatedAt, null);
});

test('Madonna shows a partial opening and its note instead of a fully open label', async () => {
  const snapshot = fixture();
  snapshot.items = [{
    ...row('2283', 'madonna', 'piste', 'Spinale diretta', 'Pista rossa'), ref: '73',
    rawStatus: 'Aperto', rawCode: '1', note: 'Aperta fino al bivio con la pista Fortini (n.77)',
  }];
  const html = await render(snapshot, Date.parse('2026-11-18T10:10:00.000Z'), 'en', null, true);
  assert(html.includes('Partially open'));
  assert(html.includes('Aperta fino al bivio con la pista Fortini (n.77)'));
  assert(!html.includes('Reported open'));
});

test('Madonna Hebrew renders translated policy and preserves official names', async () => {
  const html = await render(fixture(), Date.parse('2026-11-18T12:00:00.000Z'), 'he');
  assert(html.includes(escaped(he.madonnaPilot.title)));
  assert(html.includes(escaped(he.madonnaPilot.sourceTimeUnknown)));
  assert(html.includes(escaped(he.madonnaPilot.refreshRecommended)));
  assert(html.includes('Folgarida-Marilleva'));
  assert(html.includes('Graffer'));
  assert(!html.includes('madonnaPilot.'));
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
  const english = flatten({ madonnaPilot: en.madonnaPilot, madonnaTrial: en.madonnaTrial });
  const hebrew = flatten({ madonnaPilot: he.madonnaPilot, madonnaTrial: he.madonnaTrial });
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
