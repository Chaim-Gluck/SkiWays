import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { PreferencesPanel } from '../src/components/PreferencesPanel';
import { MeasuredSpeedsPanel } from '../src/components/MeasuredSpeedsPanel';
import { MorePopover, type MoreChoice } from '../src/components/MorePopover';
import { AppBarOverflow } from '../src/components/AppBarOverflow';
import { AboutVersionRow, type AboutVersion } from '../src/components/AboutVersionRow';
import { ThemeModeContext } from '../src/theme-context';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import type { ReactNode } from 'react';

const locale = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));
const unexpected = () => assert.fail('Rendering must not change settings');

async function render(children: ReactNode) {
  const i18n = createInstance();
  await i18n.init({ lng: 'en', resources: { en: { translation: locale } }, interpolation: { escapeValue: false } });
  const theme = createTheme({ components: { MuiPopover: { defaultProps: { disablePortal: true, container: () => null } } } });
  return renderToStaticMarkup(<I18nextProvider i18n={i18n}><ThemeProvider theme={theme}>{children}</ThemeProvider></I18nextProvider>);
}

test('About distinguishes the installed Android app version from the web deployment', async () => {
  const about = (version: AboutVersion) => render(<AboutVersionRow version={version} />);
  const android = await about({ platform: 'android', info: { name: '1.8.13', code: 22 } });
  assert.match(android, />App version<[\s\S]*<bdi dir="ltr">1\.8\.13 \(22\)<\/bdi>/);
  assert.doesNotMatch(android, /Web version|No version information available/);
  const web = await about({ platform: 'web', value: '1.0.3' });
  assert.match(web, />Web version<[\s\S]*<bdi dir="ltr">1\.0\.3<\/bdi>/);
  assert.doesNotMatch(web, /App version/);
  assert.match(await about({ platform: 'android', info: undefined }), /Reading version/);
  assert.match(await about({ platform: 'android', info: null }), /No version information available/);
});

test('#63 separates skier settings from routing and exposes direct difficulty and pace pickers', async () => {
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'blue' as const, skillLevel: 'expert' as const, allowedLiftTypes: [] };
  const html = (await render(<PreferencesPanel titleInShell prefs={prefs} onChange={unexpected} renderSpeeds={() => null} />))
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '');
  assert.doesNotMatch(html, /Choose your skiing filters/);
  const [skier, routing] = html.match(/<section\b[^>]*>[\s\S]*?<\/section>/g) ?? [];
  assert(skier && routing);
  assert.match(skier, /<h3[^>]*>Skier settings<\/h3>/);
  assert.match(skier, /<button[^>]*aria-haspopup="dialog"[^>]*>(?:(?!<\/button>)[\s\S])*?>Maximum difficulty<[\s\S]*>Blue</);
  assert.doesNotMatch(skier, /Can include/);
  assert.match(skier, /<button[^>]*aria-haspopup="dialog"[^>]*>(?:(?!<\/button>)[\s\S])*?>Skiing pace<[\s\S]*>Expert</);
  assert.match(skier, />Learned ski speeds</);
  assert.doesNotMatch(skier, /Route preference|Allowed lifts/);
  assert.match(routing, /<h3[^>]*>Routing preferences<\/h3>/);
  assert.match(routing, />Route preference<[\s\S]*aria-haspopup="dialog"[\s\S]*>Preferred piste colors<[\s\S]*role="img" aria-label="Green, Blue, Red, and Black"[\s\S]*>Allowed lifts</);
  assert.doesNotMatch(routing, /Balanced/);
  assert.match(routing, />Allowed lifts<[\s\S]*0\/10/);
  assert.doesNotMatch(routing, /Maximum difficulty|Skiing pace|Learned ski speeds/);
  const all = await render(<PreferencesPanel prefs={{ ...DEFAULT_PREFERENCES, routeType: 'fewest_lifts' }} onChange={unexpected} />);
  assert.doesNotMatch(all, /Fewest lifts/);
  assert.match(all, />Allowed lifts<[\s\S]*>All</);
});

test('#71 shows learned pace only when eligible and reports applied colors without using example data', async () => {
  const estimatedByColor = { green: 5, blue: 7, red: 9, black: 12 };
  const measured = { byColor: {
    green: { sum: 10, count: 2 }, blue: { sum: 21, count: 3 }, red: { sum: 0, count: 0 }, black: { sum: 0, count: 0 },
  } };
  const panel = (appliedColors: ('blue')[], canReset = true) => (
    <MeasuredSpeedsPanel standalone minSamples={3} estimatedByColor={estimatedByColor} measured={measured}
      appliedColors={appliedColors} canReset={canReset} onApply={unexpected} onReset={unexpected} />
  );
  const ready = await render(panel([]));
  assert.match(ready, />Green<[\s\S]*>Still learning<[\s\S]*>Blue<[\s\S]*>Learned 25/);
  assert.match(ready, />Apply learned speeds</);
  const applied = await render(panel(['blue'], false));
  assert.match(applied, /role="status"[^>]*>[\s\S]*Learned speeds are in use for Blue pistes/);
  assert.doesNotMatch(applied, />Apply learned speeds</);
  assert.match(applied, /<button(?=[^>]*\bdisabled="")(?=[^>]*aria-haspopup="dialog")[^>]*>Reset learned speeds/);
});

test('#72–73 and #75 render accessible popover chrome and actual radio/checkbox state', async () => {
  const items: MoreChoice[] = [
    { id: 'voice', label: 'Voice guidance', choice: 'checkbox', checked: false, value: 'Off', onClick: unexpected },
    { id: 'he', label: <bdi lang="he">עברית</bdi>, choice: 'radio', checked: true, value: 'Selected', onClick: unexpected },
  ];
  const anchor = { nodeType: 1 } as HTMLElement;
  const html = await render(<MorePopover id="fixture-settings" page="language" title="Language / שפה" anchor={anchor}
    items={items} onClose={unexpected} back={{ label: 'Back to More', onClick: unexpected }} />);
  assert.match(html, /aria-label="Back to More"/);
  assert.match(html, /data-testid="ChevronLeftIcon"/);
  assert.match(html, /aria-label="Close"/);
  assert.match(html, /role="menu"[^>]*aria-labelledby="fixture-settings-title"/);
  assert.match(html, /role="menuitemcheckbox"[^>]*aria-checked="false"/);
  assert.match(html, /role="menuitemradio"[^>]*aria-checked="true"[^>]*>[\s\S]*<bdi lang="he">עברית<\/bdi>/);
});

test('voice settings keeps retry and a single close action', async () => {
  const anchor = { nodeType: 1 } as HTMLElement;
  const html = await render(<AppBarOverflow compact linkCount={0} menuId="voice-settings" anchor={anchor}
    appBarMenuOpen={false} onOpen={unexpected} onClose={unexpected} voiceGuidance onVoiceChange={unexpected}
    onRetryVoice={unexpected} onOpenDialog={unexpected} />);
  assert.match(html, />Try voice again</);
  assert.equal(html.match(/aria-label="Close"/g)?.length, 1);
  assert.doesNotMatch(html, /Back to guidance/);
});

test('More offers a direct theme action and still opens a language list', async () => {
  const anchor = { nodeType: 1 } as HTMLElement;
  for (const mode of ['dark', 'light'] as const) {
    const html = (await render(<ThemeModeContext.Provider value={{ mode, toggle: unexpected }}>
      <AppBarOverflow compact linkCount={0} menuId="more" anchor={anchor} appBarMenuOpen
        onOpen={unexpected} onClose={unexpected} voiceGuidance onVoiceChange={unexpected} onOpenDialog={unexpected} />
    </ThemeModeContext.Provider>)).replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '');
    const items = html.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) ?? [];
    const theme = items.find(item => item.includes(mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'));
    assert(theme);
    assert.doesNotMatch(theme, /aria-haspopup/);
    assert.match(items.find(item => item.includes('Language / שפה')) ?? '', /aria-haspopup="menu"/);
  }
});

test('terrain taps use the same On/Off text as Voice guidance without opening a submenu', async () => {
  const anchor = { nodeType: 1 } as HTMLElement;
  for (const enabled of [false, true]) {
    const html = (await render(<AppBarOverflow compact linkCount={0} menuId="more" anchor={anchor} appBarMenuOpen
      onOpen={unexpected} onClose={unexpected} voiceGuidance={enabled} onVoiceChange={unexpected}
      terrainTaps={{ enabled, onToggle: unexpected }} onOpenDialog={unexpected} />))
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '');
    const items = html.match(/<li\b[^>]*>[\s\S]*?<\/li>/g) ?? [];
    for (const label of ['Voice guidance', 'Tap pistes and lifts for details']) {
      const item = items.find(row => row.includes(`>${label}<`));
      assert.ok(item, label);
      assert.match(item, new RegExp(`role="menuitemcheckbox"[^>]*aria-checked="${enabled}"`));
      assert.match(item, new RegExp(`>${enabled ? 'On' : 'Off'}<`));
      assert.doesNotMatch(item, /aria-haspopup|role="switch"|ChevronRightIcon/);
    }
  }
});
