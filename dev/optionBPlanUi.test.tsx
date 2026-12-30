import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import Alert from '@mui/material/Alert';
import BottomNavigation from '@mui/material/BottomNavigation';
import BottomNavigationAction from '@mui/material/BottomNavigationAction';
import Button from '@mui/material/Button';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { AccordionSection } from '../src/components/AccordionSection';
import { PointPicker } from '../src/components/PointPicker';
import { SavedPlacesDialog } from '../src/components/SavedPlacesDialog';
import { RouteComparison, RouteOptions } from '../src/components/RouteOptions';
import { RoutePreview } from '../src/components/RoutePreview';
import { NavOverlay } from '../src/components/NavOverlay';
import { PisteColors } from '../src/components/PisteColorMix';
import { ResortStatsPanel } from '../src/components/ResortStatsPanel';
import { LongestRunPanel, type LongestRunView } from '../src/components/LongestRunPanel';
import { LongestPreview } from '../src/components/LongestPreview';
import { RoutePoints } from '../src/components/RoutePoints';
import { SharePointPopover } from '../src/components/SharePointPopover';
import { SharedDestinationCard } from '../src/components/SharedDestinationCard';
import { IconicRouteDetails } from '../src/components/IconicRouteDetails';
import { parseIconicRoutes } from '../src/data/iconicRoutes';
import type { DisplayStep, ResortGraph, Route } from '../src/types/domain';
import { pointPisteColors } from '../src/utils/pointPisteColors';
import { routeOptionLabels } from '../src/utils/routeLabels';
import { SHIELD_SLOT } from '../src/utils/text';
import { makeTheme } from '../src/themeStyles';

const locale = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));
const unexpected = () => assert.fail('Rendering must not change the plan or mark a closure');

test('Sellaronda details keep the localized direction beside the matching colored arrow', async () => {
  const catalog = parseIconicRoutes(JSON.parse(readFileSync(
    new URL('../public/resorts/sella-ronda/iconic-routes.json', import.meta.url), 'utf8',
  )), 'sella-ronda');
  const hebrew = JSON.parse(readFileSync(new URL('../src/locales/he.json', import.meta.url), 'utf8'));
  for (const [language, translations, dir] of [['en', locale, 'ltr'], ['he', hebrew, 'rtl']] as const) {
    const i18n = createInstance();
    await i18n.init({ lng: language, resources: { [language]: { translation: translations } } });
    for (const mode of ['light', 'dark'] as const) {
      for (const [direction, icon, color] of [
        ['clockwise', 'RotateRightIcon', mode === 'dark' ? '#ff9c60' : '#b6420b'],
        ['counterclockwise', 'RotateLeftIcon', mode === 'dark' ? '#65d59d' : '#096644'],
        ['descent', null, null],
      ] as const) {
        const preset = catalog.routes.find(route => route.direction === direction);
        assert.ok(preset);
        const html = renderToStaticMarkup(
          <I18nextProvider i18n={i18n}><ThemeProvider theme={makeTheme(mode, dir)}>
            <IconicRouteDetails preset={preset} graph={null} resortName={catalog.name} />
          </ThemeProvider></I18nextProvider>,
        );
        const heading = html.match(/<h3\b[^>]*>[\s\S]*?<\/h3>/)?.[0];
        assert.ok(heading);
        if (icon) {
          assert.match(heading, new RegExp(`<svg[^>]*aria-hidden="true"[^>]*data-testid="${icon}"`));
          assert.ok(heading.includes(`color:${color}`));
          assert.ok(heading.includes(`>${translations.app.resort.iconicDirection[direction]}<`));
        } else {
          assert.doesNotMatch(heading, /Rotate(?:Left|Right)Icon/);
          assert.ok(heading.includes(`>${preset.name}<`));
        }
      }
    }
  }
});

test('alerts use the neutral outlined surface and retain their severity icon in both themes', () => {
  for (const [mode, surface, text, border] of [
    ['dark', '#152334', '#e8f1fc', '#34475e'],
    ['light', '#ffffff', '#162940', '#dae4ee'],
  ] as const) {
    const theme = makeTheme(mode, 'ltr');
    for (const severity of ['info', 'warning', 'error', 'success'] as const) {
      const html = renderToStaticMarkup(<ThemeProvider theme={theme}><Alert severity={severity}>Notice</Alert></ThemeProvider>);
      assert.match(html, /class="[^"]*MuiAlert-outlined[^"]*" role="alert"/);
      assert.ok(html.includes(`background-color:${surface};color:${text};border-color:${border}`));
      assert.ok(html.includes(`.MuiAlert-icon{color:${theme.palette[severity].main};}`));
    }
  }
});

test('Longest uses the compact mock palette and shows icon-only paging for multiple results', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const run: LongestRunView = { distanceM: 8900, descentM: 1240, startName: 'Dos del Sabion', endName: 'Tulot' };
  const render = (mode: 'dark' | 'light', runs: LongestRunView[] | null) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={createTheme({ palette: { mode } })}>
        <LongestRunPanel runs={runs} index={0} allowPoling onAllowPolingChange={unexpected}
          onPrev={unexpected} onNext={unexpected} onShowOnMap={unexpected} />
      </ThemeProvider>
    </I18nextProvider>,
  );
  const search = render('dark', null);
  assert.match(search, /background-color:#233f60/);
  assert.match(search, /font-size:0\.5625rem[\s\S]*color:#a8d3ff/);
  assert.match(search, /role="status"[^>]*>Finding the longest descents/);
  assert.match(search, /role="switch"/);
  assert.doesNotMatch(search, /<button/);
  assert.match(render('dark', []), /No lift-free descent found with these filters and closures/);

  const result = render('light', [run, { ...run, endName: 'Pinzolo' }]);
  assert.match(result, /background-color:#e3efff/);
  assert.match(result, /background-color:#f1f5fa/);
  assert.match(result, /aria-label="Previous run"[\s\S]*?data-testid="ChevronLeftIcon"[\s\S]*?>Option 1 of 2<[\s\S]*?aria-label="Next run"[\s\S]*?data-testid="ChevronRightIcon"/);
  assert.doesNotMatch(result, />Previous run<|>Next run<|#1 of 2 longest/i);
  assert.match(result, /role="switch"/);
  assert.match(result, />Show on map</);
  assert.doesNotMatch(result, />Find the longest runs<|>Clear<|>Ski this run</);
  const heights = render('light', [{ ...run, startName: 'Lauze (top) \u00b7 3504 m', endName: '\u2066Mont-de-Lans (bottom) \u00b7 1286 m\u2069' }]);
  assert.match(heights, /<svg[\s\S]*<bdi>Lauze \(top\)<\/bdi>[\s\S]*<svg[\s\S]*<bdi>\u2066Mont-de-Lans \(bottom\)\u2069<\/bdi>/);
  assert.doesNotMatch(heights, /3504|1286/);
  const single = render('light', [run]);
  assert.match(single, />Option 1 of 1</);
  assert.doesNotMatch(single, /aria-label="(?:Previous|Next) run"/);
});

test('Longest map preview puts the count between the chevrons and keeps coverage details off the card', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: { ...locale, operatorFixture: 'Operator coverage fixture' } } } });
  const run: LongestRunView = { distanceM: 8900, descentM: 1240, startName: 'Dos del Sabion', endName: 'Tulot',
    usesInferred: true, operatingStatus: { sourceId: 'fixture', assessedAt: '2026-12-27', applied: true, notice: { key: 'operatorFixture' } } };
  const html = renderToStaticMarkup(<I18nextProvider i18n={i18n}>
    <LongestPreview runs={[run, run, run]} index={1} bottom={16}
      onPrev={unexpected} onNext={unexpected} onDetails={unexpected} onDismiss={unexpected} onSki={unexpected} />
  </I18nextProvider>);
  assert.match(html, /aria-label="Previous run"[\s\S]*>Option 2 of 3<[\s\S]*aria-label="Next run"/);
  assert.match(html, /Dos del Sabion to Tulot[\s\S]*8\.9 km[\s\S]*1,240[^<]*m descent/);
  assert.match(html, /Unverified connection/);
  assert.match(html, />Details<[\s\S]*>Ski this run</);
  assert.doesNotMatch(html, /Operator coverage fixture|#2 of 3 longest/);
});

test('Longest puts unapplied closures in a collapsed warning row without hiding descent warnings', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const run: LongestRunView = {
    distanceM: 7200, descentM: 856, startName: 'Groste', endName: 'Pozza vecia', usesInferred: true,
  };
  const status = {
    sourceId: 'fixture', assessedAt: '2026-12-28T06:00:00Z', applied: false,
    notice: { key: 'madonnaPilot.reason.different-day' },
  };
  const details = (result: LongestRunView) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <LongestRunPanel runs={[result]} index={0} allowPoling onAllowPolingChange={unexpected}
        onPrev={unexpected} onNext={unexpected} onShowOnMap={unexpected} />
    </I18nextProvider>,
  );
  const preview = (result: LongestRunView) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <LongestPreview runs={[result]} index={0} bottom={16} onPrev={unexpected} onNext={unexpected}
        onDetails={unexpected} onDismiss={unexpected} onSki={unexpected} />
    </I18nextProvider>,
  );
  const noLive = { ...run, operatingStatus: status };
  const html = details(noLive);
  const row = html.match(/<details\b(?![^>]*\bopen(?:=|\s|>))[^>]*>[\s\S]*?<\/details>/)?.[0];
  assert.ok(row, 'the warning row is collapsed by default');
  assert.match(row, /<summary[^>]*>[\s\S]*WarningAmberIcon[\s\S]*Live closures not applied[\s\S]*See more[\s\S]*See less[\s\S]*<\/summary>[\s\S]*too old to use/);
  assert.ok(html.includes(renderToStaticMarkup(<>{locale.longest.inferredWarning}</>)));
  assert.match(preview(noLive), /Unverified connection[\s\S]*Ski this run/);
  assert.doesNotMatch(preview(noLive), /Live closures not applied|08:30/);

  const applied = { ...status, applied: true };
  assert.doesNotMatch(details({ ...run, operatingStatus: applied }), /Live closures not applied|08:30/);
  const opening = { ...run, operatingStatus: { ...applied, liveOpeningEdgeIds: ['piste-1'],
    notice: { key: 'madonnaPilot.reportedRunOutRoute' } } };
  for (const surface of [details(opening), preview(opening)]) {
    assert.ok(surface.includes(locale.madonnaPilot.reportedRunOutRoute));
  }
});

test('guidance centers the instruction, with one inline gondola and a turn arrow only on lift approach', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: { ...locale, nextFixture: 'Next piste' } } } });
  const next = { ...route('route', 'Test run').steps[0], labelBadge: { key: 'nextFixture' } };
  const lift = { ...next, kind: 'lift' as const,
    labelBadge: { key: 'step.liftUpBadge', params: { badge: SHIELD_SLOT, name: 'Test lift' } } };
  const render = (aboard: boolean, distToNextM = 900, upcoming: DisplayStep = lift) => renderToStaticMarkup(<I18nextProvider i18n={i18n}>
    <NavOverlay step={{ current: aboard ? lift : next, next: aboard ? next : upcoming, distToNextM, turn: 'right' }}
      remaining={{ distM: 1200, timeS: 600 }} legKind={aboard ? 'lift' : 'piste'}
      offRoute={false} waiting={false} onExit={unexpected} onReroute={unexpected} />
  </I18nextProvider>);
  const approach = render(false);
  const aboard = render(true);
  const traverse = render(false, 40, { ...next, kind: 'connector', labelBadge: { key: 'step.traverse' } });
  const piste = render(false, 40, next);
  for (const [html, instruction] of [[approach, 'Take'], [aboard, 'Take'], [traverse, 'Traverse'], [piste, 'Next piste']]) {
    const textClass = [...html.matchAll(/<p class="MuiTypography-root MuiTypography-body1 ([\w-]+)">([\s\S]*?)<\/p>/g)]
      .find(([, , content]) => content.replace(/<style\b[^>]*>[\s\S]*?<\/style>|<[^>]+>/g, '').trimStart().startsWith(instruction))?.[1];
    assert.ok(textClass, instruction);
    assert.match(html, new RegExp(`\\.${textClass}\\{[^}]*text-align:center;`));
  }
  for (const html of [approach, aboard, render(true, 4)]) {
    assert.match(html, /Take<span[^>]*class="pbadge big inline lift"[\s\S]*?data-testid="GondolaIcon"[\s\S]*?<\/span>Test lift up/);
    assert.equal(html.match(/data-testid="GondolaIcon"/g)?.length, 1);
    assert.doesNotMatch(html, /Next piste|Get off at the station|nav\.liftExit|\uE000/);
  }
  assert.match(approach, /data-testid="TurnSlightRightIcon"[\s\S]*class="[^"]*num-hero[^"]*"[^>]*>900/);
  assert.match(aboard, /class="[^"]*num-hero[^"]*"[^>]*>900/);
  assert.doesNotMatch(aboard, /data-testid="TurnSlightRightIcon"/);
  assert.doesNotMatch(render(true, 4), /num-hero|data-testid="TurnSlightRightIcon"/);
});

test('a voice retry keeps the speaker control without using the route-warning icon', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const html = renderToStaticMarkup(<I18nextProvider i18n={i18n}>
    <NavOverlay offRoute={false} waiting={false} onExit={unexpected} onReroute={unexpected}
      voice={{ status: 'retry', menuId: 'voice-menu', menuOpen: false, openMenu: unexpected, restartPreview: unexpected }} />
  </I18nextProvider>);
  assert.match(html, /aria-label="Voice guidance settings"[^>]*aria-description="[^"]*Try voice again/);
  assert.match(html, /data-testid="VolumeOffIcon"/);
  assert.doesNotMatch(html, /data-testid="WarningAmberIcon"/);
});

test('difficulty summaries put one dot beside each color name for single and mixed routes', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const black = { color: 'black', distanceM: 1200 } as const;
  const red = { color: 'red', distanceM: 600 } as const;
  const render = (colors: [typeof black] | [typeof red, typeof black]) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}><PisteColors colors={colors} /></I18nextProvider>,
  );
  const single = render([black]);
  const mixed = render([red, black]);
  assert.match(single, /<span[^>]*aria-hidden="true"[^>]*><\/span>Black/);
  assert.match(mixed, /<span[^>]*aria-hidden="true"[^>]*><\/span>Red<\/span>, [\s\S]*<span[^>]*aria-hidden="true"[^>]*><\/span>Black/);
});

test('Resort Stats stacks the actual high and low map actions next to the schematic range', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } }, interpolation: { escapeValue: false } });
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8'));
  const html = renderToStaticMarkup(<I18nextProvider i18n={i18n}>
    <ResortStatsPanel graph={graph} pointCount={graph.points.length} onLocate={unexpected} />
  </I18nextProvider>);
  assert.match(html, /data-testid="GondolaIcon"[\s\S]*Mapped skiable elevation[\s\S]*Vertical range/);
  assert.match(html, /aria-label="Show Highest mapped point on map"[\s\S]*2,503[\s\S]*aria-label="Show Lowest mapped point on map"[\s\S]*790/);
});

test('Share a point has short choice labels, a dismiss button, and a disabled unset destination', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } }, interpolation: { escapeValue: false } });
  const theme = createTheme({ components: { MuiPopover: { defaultProps: { disablePortal: true, container: () => null } } } });
  const render = (destination: string | null) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <SharePointPopover id="share" dir="ltr" open anchorEl={() => null} destination={destination}
          onClose={unexpected} onShareLocation={unexpected} onShareDestination={destination ? unexpected : undefined} />
      </ThemeProvider>
    </I18nextProvider>,
  );
  const withoutDestination = render(null);
  assert.match(withoutDestination, /aria-labelledby="share-title"/);
  assert.match(withoutDestination, /aria-label="Dismiss"/);
  assert.match(withoutDestination, />My location</);
  assert.match(withoutDestination, />Share a single point</);
  assert.match(withoutDestination, /<button[^>]*disabled=""[^>]*>[\s\S]*?>Destination</);
  const withDestination = render('Pradalago valley station');
  assert.match(withDestination, /<bdi>Pradalago valley station<\/bdi>/);
  assert.doesNotMatch(withDestination, /<button[^>]*disabled=""/);
});

test('a shared destination offers a separate map action alongside navigation', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } }, interpolation: { escapeValue: false } });
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <SharedDestinationCard name="Pradalago valley station" dir="ltr" isMobile
        onShowOnMap={unexpected} onNavigate={unexpected} onDismiss={unexpected} />
    </I18nextProvider>,
  );
  assert.match(html, /<section[^>]*aria-labelledby=/);
  assert.match(html, /<h2[^>]*>(?:(?!<\/h2>)[\s\S])*<bdi>Pradalago valley station<\/bdi>/);
  assert.match(html, /<button[^>]*>Show on map<.*?<\/button>/);
  assert.match(html, />Navigate here</);
  assert.doesNotMatch(html, /play\.google/);
  const offer = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <SharedDestinationCard name="Pradalago valley station" dir="ltr" isMobile androidApp={{ url: 'https://play.google.com/x', watch: false }}
        onShowOnMap={unexpected} onNavigate={unexpected} onDismiss={unexpected} />
    </I18nextProvider>,
  );
  assert.match(offer, /aria-expanded="false"[\s\S]*href="https:\/\/play\.google\.com\/x"/);
  assert.doesNotMatch(offer, /Wear OS/);
  assert.match(html, /aria-label="Dismiss"/);
  assert.doesNotMatch(html, /role="alert"|A location was shared with you/);
});

function route(id: string, terrainName: string): Route {
  const label = { key: 'picker.customLocation' };
  return {
    id, objective: 'fastest', labels: ['fastest'], legs: [], warnings: [],
    stats: {
      totalDistanceM: 2400, totalDurationS: 900, ascentM: 0, descentM: 410,
      liftCount: 0, liftTypes: [], longestDownhillStreakM: 2400, colorBreakdownM: { blue: 2400 },
      startTime: '2026-12-27T08:00:00Z', arriveTime: '2026-12-27T08:15:00Z', timingMode: 'arrive_by',
    },
    steps: [{
      kind: 'piste', label, labelShort: label, labelBadge: label, distanceM: 2400, durationS: 900,
      synthetic: false, custom: false, fromLeg: 0, toLeg: 0,
      closureKey: `piste:${terrainName}`, closureLabel: { key: 'terrain', params: { name: terrainName } },
    }],
  };
}

test('route comparison shows option badges and the departure clock without rendering step controls', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } }, interpolation: { escapeValue: false } });
  const affected: Route = {
    ...route('two', 'Other run'), labels: ['alternative'],
    warnings: [{ code: 'missing_opening_hours', message: { key: 'warn.hoursAll' } }],
  };
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <RouteComparison routes={[route('one', 'Blue run'), affected]} selectedIndex={0}
        points={{ start: 'Mountain (top) \u00b7 1671 m', finish: 'Valley', stops: 1 }} onEditPoints={unexpected} expandedIndex={null} expandedDetails={null}
        onToggleDetails={unexpected} onMap={unexpected} />
    </I18nextProvider>,
  );
  assert.match(html, /Compare route options/);
  // Start, how many stops, and finish, without the heights, and one tap to change them.
  assert.match(html, /aria-label="Mountain \(top\), 1 stop, Valley\. Change"/);
  assert.match(html, /<bdi>Mountain \(top\)<\/bdi>[\s\S]*<bdi>1 stop<\/bdi>[\s\S]*<bdi>Valley<\/bdi>/);
  assert.ok(!html.includes('1671 m') && !html.includes('\u2192'));
  const points = (stops: number) => renderToStaticMarkup(<I18nextProvider i18n={i18n}>
    <RoutePoints start="Mountain" finish="Valley" stops={stops} onEdit={unexpected} /></I18nextProvider>);
  assert.match(points(9), /aria-label="Mountain, 9 stops, Valley\. Change"/);
  assert.match(points(0), /aria-label="Mountain, Valley\. Change"/);
  assert.match(html, /Fastest/);
  assert.match(html, /Leave \d{2}:\d{2}/);
  assert.match(html, /Show selected route on map/);
  assert.doesNotMatch(html, /Mark .* closed|Edit plan|Check lift hours|opening-hours data/);
  const options = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  assert.equal(options.filter(option => option.includes('aria-expanded="false"')).length, 2);
});

test('route options keep objective pills separate from the duration when details open inline', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const routes: Route[] = [
    { ...route('one', 'Blue run'), labels: ['fastest', 'fewest_lifts', 'preferred'] },
    { ...route('two', 'Red run'), labels: ['alternative'] },
  ];
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <RouteComparison routes={routes} selectedIndex={0} expandedIndex={0}
        expandedDetails={<p>Route step details</p>}
        onToggleDetails={unexpected} onMap={unexpected} />
    </I18nextProvider>,
  );
  const options = (html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []).filter(option => option.includes('aria-expanded'));
  assert.equal(options.length, 2);
  assert.match(options[0], /aria-expanded="true"[\s\S]*Fastest[\s\S]*Selected[\s\S]*data-testid="ExpandLessIcon"/);
  const pills = [...options[0].matchAll(/<span class="MuiChip-label[^"]*">([^<]+)<\/span>/g)].map(([, label]) => label);
  assert.deepEqual(pills, ['Fastest', 'Fewest lifts', 'Preferred runs']);
  assert.match(options[0], /Preferred runs<\/span>[\s\S]*<strong[^>]*><bdi>15 min<\/bdi><\/strong>/);
  assert.match(options[1], /aria-expanded="false"[\s\S]*Alternative[\s\S]*data-testid="ExpandMoreIcon"/);
  const regionId = options[0].match(/aria-controls="([^"]+)"/)?.[1];
  assert.ok(regionId && html.includes(`id="${regionId}"`));
  assert.ok(html.indexOf('Route step details') > html.indexOf('data-testid="ExpandLessIcon"'));
  assert.ok(html.indexOf('Route step details') < html.indexOf('data-testid="ExpandMoreIcon"'));
});

test('the selected route detail retains its highlighted step and manual closure button', async () => {
  const i18n = createInstance();
  await i18n.init({
    lng: 'en', resources: { en: { translation: { ...locale, terrain: '{{name}}' } } },
    interpolation: { escapeValue: false },
  });
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <RouteOptions routes={[route('one', 'Blue run'), route('two', 'Other run')]} selectedIndex={0}
        detailOnly selectedRange={[0, 0]} onSelect={unexpected} onStepClick={unexpected} onMarkClosed={unexpected} />
    </I18nextProvider>,
  );
  assert.match(html, /aria-label="Mark &quot;Blue run&quot; closed"/);
  assert.match(html, /aria-pressed="true"/);
  assert.match(html, /Selected route/);
  assert.match(html, /Lift use/);
  assert.doesNotMatch(html, /Other run/);
});

test('selected route steps show matching outlined actions without a second disclosure', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const fixture = route('one', 'Blue run');
  const key = fixture.steps[0].closureKey!;
  const render = (selected: boolean, marked: boolean) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <RouteOptions routes={[fixture]} selectedIndex={0} detailOnly selectedRange={selected ? [0, 0] : null}
        onSelect={unexpected} onStepClick={unexpected} onShowStepOnMap={unexpected} onMarkClosed={unexpected} personalTerrain={{
          closed: marked ? [key] : [], avoided: marked ? [key] : [], canAvoid: !marked,
          onAvoid: unexpected, onToggleClosure: unexpected,
        }} />
    </I18nextProvider>,
  );
  const collapsed = render(false, false);
  const controls = collapsed.match(/<button[^>]*aria-expanded="false" aria-controls="([^"]+)"/)?.[1];
  assert.ok(controls);
  assert.ok(collapsed.includes(`id="${controls}" hidden=""`));
  assert.match(collapsed, /aria-expanded="false"[^>]*>[\s\S]*?stroke-width="1.25"[\s\S]*?<\/button>/);
  assert.doesNotMatch(collapsed, /Close today|Avoid in routes|View on map/);
  const expanded = render(true, false);
  const target = expanded.match(/<button[^>]*aria-expanded="true" aria-controls="([^"]+)"/)?.[1];
  assert.ok(target);
  const start = expanded.indexOf(`id="${target}"`);
  assert.ok(start >= 0);
  const actions = expanded.slice(start).split('<details')[0];
  assert.doesNotMatch(expanded, /Personal routing actions/);
  assert.match(actions, />Close today<[\s\S]*>Avoid in routes<[\s\S]*>View on map</);
  const buttons = actions.match(/<button\b[^>]*>/g) ?? [];
  assert.equal(buttons.length, 3);
  for (const button of buttons) {
    assert.match(button, /\bMuiButton-outlined\b/);
    assert.match(button, /\bMuiButton-colorInherit\b/);
  }
  const marked = render(true, true);
  assert.ok(marked.includes(`>${locale.terrain.clearClosureShort}<`));
  assert.ok(marked.includes(locale.terrain.removeAvoid));
  assert.ok(marked.match(/<button[^>]*disabled=""[^>]*>[^<]*/g)?.some(button => button.includes(locale.terrain.removeAvoid)));
});

test('route steps keep terrain icons when a grouped step includes inferred or custom links', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: { ...locale, terrainFixture: {
    blue: 'Blue piste fixture', traverse: 'Traverse fixture', lift: 'Lift fixture',
    unrated: 'Unrated piste fixture', custom: 'Custom traverse fixture',
  } } } } });
  const fixture = route('terrain', 'Blue run');
  const steps: DisplayStep[] = [
    { ...fixture.steps[0], label: { key: 'terrainFixture.blue' }, color: 'blue', synthetic: true, toLeg: 1 },
    { ...fixture.steps[0], label: { key: 'terrainFixture.traverse' }, kind: 'connector', synthetic: true, fromLeg: 2, toLeg: 2 },
    { ...fixture.steps[0], label: { key: 'terrainFixture.lift' }, kind: 'lift', fromLeg: 3, toLeg: 3 },
    { ...fixture.steps[0], label: { key: 'terrainFixture.unrated' }, color: 'unknown', fromLeg: 4, toLeg: 4 },
    { ...fixture.steps[0], label: { key: 'terrainFixture.custom' }, kind: 'connector', synthetic: true, custom: true, fromLeg: 5, toLeg: 5 },
  ];
  const kinds = ['piste', 'connector', 'connector', 'lift', 'piste', 'connector'] as const;
  fixture.steps = steps;
  fixture.legs = kinds.map((kind, index) => ({
    edgeId: `edge-${index}`, kind, fromNodeId: `node-${index}`, toNodeId: `node-${index + 1}`,
    distanceM: 50, durationS: 30, description: { key: 'step.traverse' }, warnings: [],
    synthetic: index === 1 || index === 2 || index === 5, custom: index === 5,
  }));
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <RouteOptions routes={[fixture]} selectedIndex={0} detailOnly selectedRange={null}
        onSelect={unexpected} onStepClick={unexpected} onMarkClosed={unexpected} />
    </I18nextProvider>,
  );
  const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  const row = (name: string) => buttons.find(button => button.includes(`>${name}<`)) ?? '';
  assert.match(row('Blue piste fixture'), /background-color:#1565c0/);
  assert.match(row('Traverse fixture'), /SwapHorizIcon/);
  for (const name of ['Blue piste fixture', 'Traverse fixture']) {
    const affected = row(name).replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '');
    assert.ok(affected.includes(`${name}<svg`), `${name} has the indicator beside its name`);
    assert.match(affected, /<svg\b[^>]*data-testid="WarningAmberIcon"[^>]*>(?:(?!<\/svg>)[\s\S])*<title>Unverified connection<\/title><\/svg>/);
    assert.doesNotMatch(affected.replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/g, ''), /Unverified connection/);
  }
  assert.match(row('Lift fixture'), /GondolaIcon/);
  assert.match(row('Unrated piste fixture'), /border-radius:50%;background-color:transparent/);
  assert.match(row('Custom traverse fixture'), /SwapHorizIcon[\s\S]*Custom connection/);
  for (const name of ['Lift fixture', 'Unrated piste fixture', 'Custom traverse fixture']) {
    assert.doesNotMatch(row(name), /Unverified connection|WarningAmberIcon/);
  }
  for (const button of buttons) assert.doesNotMatch(button, /⚠|★/);
  assert.match(html, /<summary[^>]*>[\s\S]*WarningAmberIcon[\s\S]*<\/summary>[\s\S]*dotted magenta/);
});

test('the floating route preview keeps the option count, objective, departure clock, and actions', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } }, interpolation: { escapeValue: false } });
  const other = route('two', 'Other run');
  other.labels = ['alternative'];
  other.stats.totalDurationS = 1020;
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <RoutePreview routes={[route('one', 'Blue run'), other]} selectedIndex={0} bottom={24}
        onSelect={unexpected} onStart={unexpected} onDetails={unexpected} onDismiss={unexpected} />
    </I18nextProvider>,
  );
  assert.match(html, /Option 1 of 2/);
  assert.match(html, /Fastest/);
  assert.match(html, /Fastest[\s\S]*<dl[\s\S]*Leave by[\s\S]*<\/dl>[\s\S]*data-testid="GondolaIcon"[\s\S]*No lifts/);
  assert.match(html, />Details</);
  assert.match(html, />Navigate</);
});

test('the floating preview gives objective pills a visible outline in both themes', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  for (const [mode, action, tag, text] of [
    ['dark', '#1765b9', '#233f60', '#a8d3ff'],
    ['light', '#095ab9', '#e3efff', '#095ab9'],
  ] as const) {
    const html = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>
        <ThemeProvider theme={makeTheme(mode, 'ltr')}>
          <RoutePreview routes={[route('one', 'Blue run')]} selectedIndex={0} bottom={24}
            onSelect={unexpected} onStart={unexpected} onDetails={unexpected} onDismiss={unexpected} />
        </ThemeProvider>
      </I18nextProvider>,
    );
    assert.ok(html.includes(`background-color:${tag};color:${text}`), `${mode} badge colors`);
    assert.match(html, /height:24px;[^{}]*border-radius:999px;[^{}]*border:1px solid;border-color:rgba\(/);
    assert.ok(html.includes(`:not(.Mui-disabled){background-color:${action};color:#fff`), `${mode} Navigate colors`);
  }
});

test('the shared theme colors primary buttons and selected bottom tabs without recoloring destructive actions', () => {
  for (const [mode, action, tint, accent] of [
    ['dark', '#1765b9', '#233f60', '#a8d3ff'],
    ['light', '#095ab9', '#e3efff', '#095ab9'],
  ] as const) {
    const render = (child: React.ReactNode) =>
      renderToStaticMarkup(<ThemeProvider theme={makeTheme(mode, 'ltr')}>{child}</ThemeProvider>);
    const primaryRule = `:not(.Mui-disabled){background-color:${action};color:#fff`;
    assert.ok(render(<Button variant="contained">Find routes</Button>).includes(primaryRule));
    assert.ok(!render(<Button variant="contained" color="error">Clear plan</Button>).includes(primaryRule));
    assert.ok(!render(<Button variant="outlined">Details</Button>).includes(primaryRule));
    assert.ok(render(
      <BottomNavigation value="plan">
        <BottomNavigationAction value="plan" label="Plan" />
        <BottomNavigationAction value="resort" label="Resort" />
      </BottomNavigation>,
    ).includes(`.Mui-selected{background-color:${tint};color:${accent}`));
  }
});

test('waypoint options show meaningful badges without changing the route order or making up a winner', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const option = (id: string, seconds: number, lifts: number, pisteM: number): Route => {
    const base = route(id, id);
    return {
      ...base, labels: undefined,
      stats: { ...base.stats, totalDurationS: seconds, liftCount: lifts },
      legs: [{ edgeId: id, kind: 'piste', fromNodeId: 'a', toNodeId: 'b', distanceM: pisteM, durationS: seconds,
        description: { key: 'picker.customLocation' }, warnings: [] }],
    };
  };
  const routes = [option('first', 1680, 0, 4500), option('second', 1440, 2, 3600), option('third', 1980, 1, 5500)];
  assert.deepEqual(routeOptionLabels(routes), [['fewest_lifts'], ['fastest'], ['longest_ab']]);
  const preview = (selectedIndex: number) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <RoutePreview routes={routes} selectedIndex={selectedIndex} bottom={24}
        onSelect={unexpected} onStart={unexpected} onDetails={unexpected} onDismiss={unexpected} />
    </I18nextProvider>,
  );
  assert.match(preview(0), /Option 1 of 3[\s\S]*Fewest lifts[\s\S]*No lifts/);
  assert.match(preview(1), /Option 2 of 3[\s\S]*Fastest[\s\S]*2 lifts/);
  assert.match(preview(2), /Option 3 of 3[\s\S]*Longest[\s\S]*1 lift/);
  assert.deepEqual(routeOptionLabels([option('tie-a', 1440, 2, 3625), option('tie-b', 1450, 2, 3600)]),
    [['alternative'], ['alternative']]);
  assert.deepEqual(routeOptionLabels(routes.map(item => ({ ...item, labels: ['fastest'] }))),
    [['fewest_lifts'], ['fastest'], ['longest_ab']]);
});

test('route planning notices are disclosed in Details and the preview keeps only short safety cues', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } }, interpolation: { escapeValue: false } });
  const affected = route('one', 'Blue run');
  affected.warnings = [
    { code: 'questionable_edge', message: { key: 'warn.syntheticEdge' } },
    { code: 'missing_opening_hours', message: { key: 'warn.hoursNamed', params: { name: 'Fortini Express' } } },
    { code: 'missing_opening_hours', message: { key: 'warn.hoursNamed', params: { name: 'Fortini Express' } } },
    { code: 'lift_closing_soon', message: { key: 'warn.closingNamed', params: { name: 'Zeledria', min: 5 } } },
    { code: 'using_default_wait', message: { key: 'app.notes.defaultWait' } },
  ];
  const status = {
    sourceId: 'operator', assessedAt: '2026-12-27T08:00:00Z', applied: true,
    notice: { key: 'madonnaTrial.applied', params: { count: 8 } },
  };
  const render = (operatingStatus: NonNullable<Route['stats']['operatingStatus']>, surface = 'preview') => {
    const routes = [{ ...affected, stats: { ...affected.stats, operatingStatus } }];
    return renderToStaticMarkup(
      <I18nextProvider i18n={i18n}>{surface === 'details'
        ? <RouteOptions routes={routes} selectedIndex={0} detailOnly selectedRange={null}
          onSelect={unexpected} onStepClick={unexpected} onMarkClosed={unexpected} />
        : surface === 'comparison'
          ? <RouteComparison routes={routes} selectedIndex={0} expandedIndex={null} expandedDetails={null}
            onToggleDetails={unexpected} onMap={unexpected} />
          : <RoutePreview routes={routes} selectedIndex={0} bottom={24}
            onSelect={unexpected} onStart={unexpected} onDetails={unexpected} onDismiss={unexpected} />
      }</I18nextProvider>,
    );
  };
  const preview = render(status);
  assert.match(preview, /Lift closing soon/);
  assert.doesNotMatch(preview, /reviewed restrictions|opening-hours data|Some lift hours unknown|Opening hours are unknown|Default lift wait times|Zeledria|Unverified connection/);
  const details = render(status, 'details');
  assert.doesNotMatch(details, /reviewed restrictions|app-added bridge|Opening hours unknown for/);
  const disclosure = details.match(/<details\b(?![^>]*\bopen(?:=|\s|>))[^>]*>(?:(?!<\/details>)[\s\S])*?route-warning-chevron[\s\S]*?<\/details>/)?.[0];
  assert.ok(disclosure, 'warning details are closed by default');
  assert.match(disclosure, /WarningAmberIcon[\s\S]*See more[\s\S]*See less[\s\S]*ExpandMoreIcon/);
  assert.match(disclosure, /<\/summary>[\s\S]*Zeledria closes in ~5 min/);
  assert.doesNotMatch(render(status, 'comparison'), /Unverified connection|Lift closing soon|See more|Fortini Express/);
  assert.equal(details.split(locale.app.notes.verifyConnection).length - 1, 1);
  assert.equal(details.split('Check lift hours: Fortini Express.').length - 1, 1);
  assert.match(details, /Zeledria closes in ~5 min/);
  assert.match(details, /<details[\s\S]*Default lift wait times/);

  const opening = { ...status, liveOpeningEdgeIds: ['piste-1'], notice: { key: 'madonnaPilot.reportedRunOutRoute' } };
  assert.match(render(opening), /Uses a reported opening/);
  assert.ok(!render(opening).includes(locale.madonnaPilot.reportedRunOutRoute));
  assert.ok(render(opening, 'details').includes(locale.madonnaPilot.reportedRunOutRoute));
  const unapplied = { ...status, applied: false, notice: { key: 'statusTrial.futurePlan' } };
  assert.doesNotMatch(render(unapplied), /What will be open at that time/);
  assert.match(render(unapplied, 'details'), /<\/summary>[\s\S]*What will be open at that time/);
  const early = { ...status, applied: false, notice: { key: 'madonnaPilot.reason.different-day' } };
  assert.doesNotMatch(render(early), /too old to use/);
  assert.match(render(early, 'details'), /<\/summary>[\s\S]*too old to use/);
});

test('Start and Destination use the same choice-first picker with Set and Change labels', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const theme = createTheme({ components: { MuiDialog: { defaultProps: { disablePortal: true } } } });
  const render = (end: 'start' | 'finish', initialStage?: 'choose' | 'search', hasSavedPlaces = false, valueNodeId: string | null = null) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <PointPicker label={end === 'start' ? 'Start' : 'Destination'} end={end} valueNodeId={valueNodeId} points={[]} pinActive={false}
          hasSavedPlaces={hasSavedPlaces} initialStage={initialStage}
          onPick={unexpected} onUseLocation={unexpected} onPinMode={unexpected} onSavedPlaces={unexpected} />
      </ThemeProvider>
    </I18nextProvider>,
  );
  for (const end of ['start', 'finish'] as const) {
    const unset = render(end);
    assert.match(unset, /aria-haspopup="dialog"/);
    assert.match(unset, />Set</);
    assert.doesNotMatch(unset, />Change<|>Saved<|>Pin on map</);
    const set = render(end, undefined, false, 'point-1');
    assert.match(set, />Change</);
    assert.doesNotMatch(set, />Set</);

    for (const hasSavedPlaces of [false, true]) {
      const chooser = render(end, 'choose', hasSavedPlaces);
      assert.match(chooser, /role="dialog"/);
      for (const label of ['Search by name', 'My location', 'Pin on map', 'Saved places']) {
        assert.ok(chooser.includes(`>${label}<`), `Missing chooser action: ${label}`);
      }
      const savedButton = (chooser.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []).find(button => button.includes('>Saved places<'));
      assert.ok(savedButton);
      assert.equal(/<button[^>]*disabled=""/.test(savedButton), !hasSavedPlaces);
      assert.doesNotMatch(chooser, /<input\b/);
    }
    const search = render(end, 'search', true);
    assert.match(search, /Search for a point/);
    assert.match(search, /aria-label="Close"/);
    assert.doesNotMatch(search, />Back to choices<|>My location<|>Pin on map<|>Saved<|>Cancel</);
  }
});

test('point search shows the named piste difficulty at shared junctions and a lift station icon', async () => {
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8'));
  const nera = graph.points.find(point => point.type === 'piste_bottom' && point.name.startsWith('1 Nera Folgarida '));
  const azzurra = graph.points.find(point => point.type === 'piste_top' && point.name.startsWith('2 Azzurra '));
  const station = graph.points.find(point => point.type === 'lift_bottom' && point.name.startsWith('5 Laghi '));
  assert(nera && azzurra && station);
  const points = [nera, azzurra, station];
  const colors = pointPisteColors(graph);
  assert.equal(colors.get(nera.id), 'black');
  assert.equal(colors.get(azzurra.id), 'blue');
  assert.equal(colors.has(station.id), false);

  const neraEdge = graph.edges.find(edge => edge.kind === 'piste' && edge.to === nera.nodeId && edge.pisteRef === '1');
  assert(neraEdge);
  const ambiguousColors = pointPisteColors({ ...graph, edges: [...graph.edges, { ...neraEdge, color: 'red' }] });
  assert.equal(ambiguousColors.get(nera.id), null);

  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } }, interpolation: { escapeValue: false } });
  const theme = createTheme({ components: { MuiDialog: { defaultProps: { disablePortal: true } } } });
  const html = renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <PointPicker label="Destination" end="finish" valueNodeId={null} points={points} pisteColors={colors}
          pinActive={false} hasSavedPlaces={false} initialStage="search"
          onPick={unexpected} onUseLocation={unexpected} onPinMode={unexpected} />
      </ThemeProvider>
    </I18nextProvider>,
  );
  const rows = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  const blueRow = rows.find(row => row.includes(azzurra.name));
  const blackRow = rows.find(row => row.includes(nera.name));
  const liftRow = rows.find(row => row.includes(station.name));
  assert.ok(blueRow && blackRow && liftRow);
  assert.match(blueRow, /background-color:#1565c0[\s\S]*Piste start · Blue/);
  assert.match(blackRow, /background-color:#111111[\s\S]*Piste finish · Black/);
  assert.match(liftRow, /data-testid="GondolaIcon"[\s\S]*Lift base/);
});

test('an insertion divider exposes its position and opens the shared picker without a Set row', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const theme = createTheme({ components: { MuiDialog: { defaultProps: { disablePortal: true } } } });
  const render = (hasSavedPlaces: boolean) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <PointPicker label="Insert stop 2" insertionLabel="Insert stop 2" end={2} valueNodeId={null}
          points={[]} pinActive={false} hasSavedPlaces={hasSavedPlaces} initialStage="choose"
          onPick={unexpected} onUseLocation={unexpected} onPinMode={unexpected} onSavedPlaces={unexpected} />
      </ThemeProvider>
    </I18nextProvider>,
  );
  const html = render(false);
  assert.match(html, /data-plan-divider=""/);
  assert.match(html, /aria-label="Insert stop 2"[^>]*aria-haspopup="dialog"/);
  assert.match(html, /role="dialog"[\s\S]*Insert stop 2[\s\S]*Search by name/);
  assert.doesNotMatch(html, />Set<|>Save this place</);

  const savedButton = (markup: string) =>
    (markup.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []).find(button => button.includes('>Saved places<')) ?? '';
  const unavailable = savedButton(html);
  assert.match(unavailable, /<button[^>]*disabled=""/);
  assert.match(html, /\.Mui-disabled\{opacity:0\.55;\}/);
  assert.ok(unavailable.includes(locale.savedPlaces.empty));
  assert.doesNotMatch(unavailable, /ChevronRightIcon|aria-haspopup/);

  const available = savedButton(render(true));
  assert.match(available, /<button[^>]*aria-haspopup="dialog"/);
  assert.match(available, /ChevronRightIcon/);
  assert.doesNotMatch(available, /disabled=""|No saved places/);
});

test('Remove stop is only in the stop chooser and uses a trash icon distinct from Close', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const theme = createTheme({ components: { MuiDialog: { defaultProps: { disablePortal: true } } } });
  const render = (end: 'start' | 2, initialStage?: 'choose' | 'search') => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <PointPicker label={end === 'start' ? 'Start' : 'Stop 2'} end={end} valueNodeId="point-2" points={[]}
          pinActive={false} hasSavedPlaces={false} initialStage={initialStage}
          onPick={unexpected} onUseLocation={unexpected} onPinMode={unexpected}
          onRemoveStop={end === 2 ? unexpected : undefined} />
      </ThemeProvider>
    </I18nextProvider>,
  );
  const stopChooser = render(2, 'choose');
  assert.match(stopChooser, /role="dialog"[\s\S]*aria-label="Close"[\s\S]*data-testid="DeleteOutlinedIcon"[\s\S]*>Remove stop 2</);
  for (const html of [render(2), render(2, 'search'), render('start', 'choose')]) {
    assert.doesNotMatch(html, /Remove stop|DeleteOutlinedIcon/);
  }
});

test('a pinned Plan header renders its own action without a nested button or a collapse control', () => {
  const html = renderToStaticMarkup(
    <AccordionSection title="Plan a route" pinned open onToggle={unexpected} headerAction={<button type="button">Clear plan</button>}>
      <button type="button">Find routes</button>
    </AccordionSection>,
  );
  assert.match(html, /<h2[^>]*>Plan a route<\/h2><button[^>]*>Clear plan<\/button>/);
  assert.doesNotMatch(html, /aria-expanded|MuiAccordionSummary/);
});

test('a selected point offers contextual saving with a prefilled editable name and no new point selection', async () => {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
  const theme = createTheme({ components: { MuiDialog: { defaultProps: { disablePortal: true } } } });
  const render = (child: React.ReactNode) => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}><ThemeProvider theme={theme}>{child}</ThemeProvider></I18nextProvider>,
  );
  const name = 'Pradalago valley station';
  const chooser = render(<PointPicker label="Start" end="start" valueNodeId="pradalago" customLabel={name} points={[]}
    pinActive={false} hasSavedPlaces={false} initialStage="choose" onSavePoint={unexpected}
    onPick={unexpected} onUseLocation={unexpected} onPinMode={unexpected} />);
  assert.match(chooser, />Save this place</);
  const dialog = render(<SavedPlacesDialog open points={[]} places={[]} full={false} canAdd pin={null}
    fixedPlace={{ name, anchor: { nodeId: 'pradalago', point: { lon: 10.82557, lat: 46.23398 } } }}
    onPin={unexpected} onResetPin={unexpected} onAdd={unexpected} onRemove={unexpected} onClose={unexpected} />);
  assert.match(dialog, /aria-labelledby=/);
  assert.match(dialog, /<input[^>]*value="Pradalago valley station"/);
  assert.doesNotMatch(dialog, /Find a station|Pick a point on the map|role="combobox"/);
});
