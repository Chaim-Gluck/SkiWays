import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createTheme, ThemeProvider } from '@mui/material/styles';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { CustomLinkPanel } from '../src/components/CustomLinkPanel';
import { SavedDataDialog } from '../src/components/SavedDataDialog';
import { SavedPlacesDialog } from '../src/components/SavedPlacesDialog';
import { UtilityDialog } from '../src/components/UtilityDialog';
import { UtilityMapPickHint } from '../src/components/UtilityMapPickHint';
import type { GraphEdge } from '../src/types/domain';

const locale = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));
const unexpected = () => assert.fail('Rendering must not change saved data or select a point');
const theme = createTheme({ components: { MuiDialog: { defaultProps: { disablePortal: true } } } });
const i18n = createInstance();
await i18n.init({ lng: 'en', resources: { en: { translation: locale } }, interpolation: { escapeValue: false } });
const render = (child: ReactNode) => renderToStaticMarkup(
  <I18nextProvider i18n={i18n}><ThemeProvider theme={theme}>{child}</ThemeProvider></I18nextProvider>,
);
const button = (html: string, label: string) => {
  const match = (html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? []).find(markup => markup.includes(`>${label}<`));
  assert.ok(match, `Missing ${label} button`);
  return match;
};

test('management uses Remove while the plan picker uses the stored place', () => {
  const props = {
    open: true, points: [], places: [{ id: 'place1', resortId: 'resort', name: 'My lunch spot', point: { lon: 10, lat: 46 } }],
    full: false, canAdd: true, pin: null, onPin: unexpected, onResetPin: unexpected,
    onAdd: unexpected, onRemove: unexpected, onClose: unexpected,
  };
  const back = { label: 'Back to More', onClick: unexpected };
  const manager = render(<SavedPlacesDialog {...props} back={back} />);
  assert.match(manager, /aria-label="Back to More"[\s\S]*data-testid="ChevronLeftIcon"/);
  assert.match(manager, /<h2[^>]*>Saved places<\/h2>[\s\S]*aria-label="Close"/);
  assert.match(manager, /aria-label="Remove My lunch spot"/);
  assert.doesNotMatch(manager, /aria-label="Use My lunch spot"/);
  assert.ok(button(manager, 'Save a place'));

  const picker = render(<SavedPlacesDialog {...props} onPick={unexpected} />);
  assert.doesNotMatch(picker, /aria-label="Back to More"/);
  assert.match(picker, /<h2[^>]*>Use a saved place<\/h2>/);
  assert.match(picker, /aria-label="Use My lunch spot"/);
  assert.doesNotMatch(picker, /aria-label="Remove My lunch spot"/);
  assert.ok(button(picker, 'Save another place'));
});

test('backup hub offers the JSON chooser but gates import and clearing during navigation', () => {
  const html = render(<SavedDataDialog canChange={false} onClose={unexpected} />);
  assert.match(html, /<h2[^>]*>Backup &amp; reset<\/h2>[\s\S]*aria-label="Close"/);
  assert.match(html, /type="file" accept="\.json,application\/json" hidden=""/);
  assert.doesNotMatch(button(html, 'Export JSON backup'), /<button[^>]*disabled=""/);
  assert.match(button(html, 'Import JSON backup'), /<button[^>]*disabled=""/);
  assert.match(button(html, 'Clear saved data'), /<button[^>]*disabled=""/);
  assert.doesNotMatch(html, /Delete selected data|type="checkbox"/);
});

test('confirmation chrome exposes a labeled and described alert dialog', () => {
  const html = render(<UtilityDialog confirm id="confirm-title" descriptionId="confirm-selection" onClose={unexpected} title="Confirm deletion">
    <p id="confirm-selection">Only learned ski speeds will be removed.</p>
  </UtilityDialog>);
  const alertDialog = html.match(/<[^>]+role="alertdialog"[^>]*>/)?.[0];
  assert.ok(alertDialog);
  assert.match(alertDialog, /aria-labelledby="confirm-title"/);
  assert.match(alertDialog, /aria-describedby="confirm-selection"/);
  assert.match(html, /<h2[^>]*id="confirm-title"[^>]*>Confirm deletion<\/h2>/);
});

test('custom links in the dialog keep separate locate and delete controls', () => {
  const edge: GraphEdge = {
    id: 'cust-1-ab', kind: 'piste', color: 'blue', from: 'Upper junction', to: 'Lower station',
    geometry: [{ lon: 10, lat: 46, ele: 1650 }, { lon: 10, lat: 46.001, ele: 1600 }], lengthM: 120, dropM: -50,
    custom: true, synthetic: true,
  };
  const html = render(<CustomLinkPanel open points={[]} links={[edge]} nodeLabel={id => id}
    fromLabel={null} toLabel={null} pinFromActive={false} pinToActive={false}
    onPickFrom={unexpected} onPickTo={unexpected} onPinFrom={unexpected} onPinTo={unexpected}
    onClearFrom={unexpected} onClearTo={unexpected} onAdd={unexpected} onDelete={unexpected}
    onLocate={unexpected} onClear={unexpected} onClose={unexpected} />);
  assert.match(html, /<h2[^>]*>Custom links<\/h2>/);
  assert.match(html, /<bdi>Upper junction<\/bdi>[\s\S]*?>→<\/span> <bdi>Lower station<\/bdi>/);
  assert.match(html, /aria-label="Show on map"/);
  assert.match(html, /aria-label="Delete this link"/);
  assert.ok(button(html, 'Add a custom link'));
});

test('a map-picking hint stays non-modal and has only a real Cancel control', () => {
  const html = render(<UtilityMapPickHint dir="rtl" hint="Tap the map to select an endpoint" onCancel={unexpected} />);
  assert.match(html, /dir="rtl"/);
  assert.match(html, /role="status"[^>]*>Tap the map to select an endpoint/);
  assert.doesNotMatch(html, /role="dialog"|Use sample point/);
  assert.ok(button(html, 'Cancel'));
});
