import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { NavOverlay } from '../src/components/NavOverlay';
import { LiveStatusNotice } from '../src/components/LiveStatusNotice';
import CerviniaStatusPilot from '../src/dev/CerviniaStatusPilot';
import { assessCerviniaRouting } from '../src/dev/cerviniaRestrictions';
import type { CerviniaPreview } from '../src/dev/cerviniaStatus';
import { CERVINIA_TRIAL, type CerviniaRoutingTrial } from '../src/dev/useCerviniaRoutingTrial';
import { trialDecision } from '../src/dev/statusTrial';
import type { ResortGraph } from '../src/types/domain';

test('the pilot shows age and refresh advice without dropping same-day closures or fetching automatically', async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: 'en', resources: { en: { translation: {
      statusTrial: {
        reason: { ready: 'REPORT_ELIGIBLE', 'different-day': 'REPORT_PREVIOUS_DAY' },
        refreshRecommended: 'REFRESH_ADVISED_NOT_BLOCKED', coverage: 'APPLIED_CLOSURES {{closed}}',
        sourceAge_one: 'SOURCE_AGE {{count}}', sourceAge_other: 'SOURCE_AGE {{count}}',
      },
      statusPilot: { refresh: 'MANUAL_REFRESH' },
    } } },
    interpolation: { escapeValue: false },
  });
  const graph: ResortGraph = JSON.parse(readFileSync(
    new URL('../public/resorts/cervinia-zermatt/graph.json', import.meta.url), 'utf8',
  ));
  const snapshot: CerviniaPreview = {
    version: 3, sourceTime: '16/11/2026 11:00', fetchedAt: '2026-11-16T10:05:00.000Z',
    reportedCounts: { lifts: 1, pistes: 0 },
    timetable: { state: 'unavailable', fetchedAt: null, note: null, areas: [] },
    items: [{
      id: JSON.stringify(['CERVINIA IMPIANTI', 'lift', 'Bontadini', 'TSD']),
      name: 'Bontadini', kind: 'lift', sector: 'CERVINIA IMPIANTI', sourceType: 'TSD',
      rawStates: ['F'], notes: [], hours: { state: 'unavailable', opening: null, closing: null },
    }],
  };
  let refreshes = 0;
  for (const [at, usable, advisory, sourceAge] of [
    ['2026-11-16T10:10:00.000Z', true, false, 10],
    ['2026-11-16T12:00:00.000Z', true, true, 120],
    ['2026-11-16T23:00:00.000Z', false, false, 780],
  ] as const) {
    const now = Date.parse(at);
    const assessment = assessCerviniaRouting(snapshot, graph, now);
    const trial: CerviniaRoutingTrial = {
      available: true, snapshot, error: null, busy: false, refreshIfOlder: () => false, now,
      refresh: async () => { refreshes++; }, enabled: true, setEnabled: () => {},
      assessment, usableReport: usable, keys: [...assessment.closedKeys], signature: 'fixture',
      sourceId: CERVINIA_TRIAL.sourceId,
      eligibilityNotice: { key: CERVINIA_TRIAL.reasonKey(assessment.reason) },
      navNotice: { key: usable ? CERVINIA_TRIAL.navKey(advisory) : CERVINIA_TRIAL.unverifiedKey },
      current: () => trialDecision(assessment, true, 'now', now, CERVINIA_TRIAL),
    };
    const html = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}><CerviniaStatusPilot graph={graph} trial={trial} /></I18nextProvider>,
    );
    assert.equal(html.includes('REPORT_ELIGIBLE'), usable);
    assert.equal(html.includes('REPORT_PREVIOUS_DAY'), !usable);
    assert.equal(html.includes('REFRESH_ADVISED_NOT_BLOCKED'), advisory);
    assert(html.includes(`APPLIED_CLOSURES ${usable ? 1 : 0}`));
    assert(html.includes(`SOURCE_AGE ${sourceAge}`));
    assert(html.includes('MANUAL_REFRESH'));
  }
  assert.equal(refreshes, 0);
});

test('blocked guidance keeps its closure warning and hides manoeuvres and ETA', async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: 'en', resources: { en: { translation: {
      preview: { eta: 'ETA_SENTINEL {{time}}' },
      nav: { arriveAtDestination: 'ARRIVAL_SENTINEL', exit: 'Exit', reroute: 'Re-route', remaining: '{{distance}} {{time}}',
        rerouting: 'FINDING_ROUTE', reroutingHint: 'PAUSED_GUIDANCE' },
      statusTrial: {
        navClosed: 'CLOSURE_WARNING', navReviewShort: 'REVIEW_REQUIRED', rerouteNeedsFix: 'NEEDS_FIX',
      },
      statusPilot: { refresh: 'REFRESH_STATUS' },
      common: { dismiss: 'DISMISS_NOTICE' },
      liveStatus: { mapUnavailable: 'MANUAL_CLOSURES_ONLY' },
    } } },
    interpolation: { escapeValue: false },
  });
  let reroutes = 0;
  let refreshes = 0;
  const blocked = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <NavOverlay
        remaining={{ distM: 500, timeS: 300 }} offRoute={false} waiting={false}
        onExit={() => {}} onReroute={() => { reroutes++; }}
        routeWarning={{ key: 'statusTrial.navClosed' }} canReroute={false}
      />
    </I18nextProvider>,
  );
  assert(blocked.includes('CLOSURE_WARNING'));
  assert(blocked.includes('REVIEW_REQUIRED'));
  assert(!blocked.includes('REFRESH_STATUS'));
  assert(!blocked.includes('DISMISS_NOTICE'));
  assert(blocked.includes('NEEDS_FIX'));
  assert(!blocked.includes('ETA_SENTINEL'));
  assert(!blocked.includes('ARRIVAL_SENTINEL'));
  assert.equal(reroutes, 0);
  const normal = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <NavOverlay
        remaining={{ distM: 500, timeS: 300 }} offRoute={false} waiting={false}
        onExit={() => {}} onReroute={() => {}}
      />
    </I18nextProvider>,
  );
  assert(normal.includes('ETA_SENTINEL'));
  assert(!normal.includes('REFRESH_STATUS'));
  assert(!normal.includes('CLOSURE_WARNING'));

  for (const blockedByClosure of [false, true]) {
    const rerouting = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <NavOverlay remaining={{ distM: 500, timeS: 300 }} offRoute={!blockedByClosure} waiting={false}
          rerouting routeWarning={blockedByClosure ? { key: 'statusTrial.navClosed' } : undefined}
          onExit={() => {}} onReroute={() => {}} />
      </I18nextProvider>,
    );
    assert(rerouting.includes('FINDING_ROUTE'));
    assert.equal(rerouting.includes('CLOSURE_WARNING'), blockedByClosure);
    assert(!rerouting.includes('ETA_SENTINEL'));
    assert(!rerouting.includes('ARRIVAL_SENTINEL'));
    assert(rerouting.includes('aria-label="Exit"'));
  }

  for (const navigating of [false, true]) {
    const notice = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <LiveStatusNotice notice={{ key: 'liveStatus.mapUnavailable' }} severity="warning" visible
          navigating={navigating} preview={navigating} dir="ltr" busy={false} onRefresh={() => { refreshes++; }} />
      </I18nextProvider>,
    );
    assert.equal(notice.match(/data-testid="live-status-notice"/g)?.length, 1);
    assert(notice.includes('MANUAL_CLOSURES_ONLY'));
    assert(notice.includes('REFRESH_STATUS'));
    assert(notice.includes('aria-label="DISMISS_NOTICE"'));
    assert(notice.includes('role="alert"'));
    assert(notice.includes('MuiPaper-outlined'));
  }
  assert.equal(refreshes, 0);
});
