import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { PersonalTerrainActionsDisclosure, type TerrainOpening } from '../src/components/PersonalTerrainActions';
import { ClosedPanel } from '../src/components/ClosedPanel';
import { RoutePlanningNotices } from '../src/components/RoutePlanningNotices';
import type { ClosableItem } from '../src/routing/closures';
import type { Route } from '../src/types/domain';

const locale = JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8'));
const unexpected = () => assert.fail('Rendering must not change anything');
const i18n = createInstance();
await i18n.init({ lng: 'en', resources: { en: { translation: locale } } });
const render = (child: React.ReactNode) => renderToStaticMarkup(<I18nextProvider i18n={i18n}>{child}</I18nextProvider>);
const buttons = (html: string) => [...html.matchAll(/<button\b[\s\S]*?<\/button>/g)]
  .map(([button]) => button.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim());

test('a reported closure can be marked open, in part or whole, and the skier\'s own closure comes first', () => {
  const actions = (opening?: Partial<TerrainOpening>, closed = false, partClosed = false) => render(
    <PersonalTerrainActionsDisclosure avoided={false} closed={closed} onAvoid={unexpected} onToggleClosure={unexpected}
      part={{ closed: partClosed, length: '728 m', onToggle: unexpected }}
      opening={opening && { tappedShut: true, tappedOpen: false, wholeOpen: false, partOpen: false, onToggle: unexpected, ...opening }} />);
  const avoid = 'Avoid in my routes', close = ['Close this part today 728 m', 'Close the whole piste today'];
  assert.deepEqual(buttons(actions()), [...close, avoid]);
  const shut = actions({});
  assert.deepEqual(buttons(shut), ['Mark this part open today 728 m', 'Mark the whole piste open today', avoid]);
  assert.match(shut, /Only if you can see/);
  assert.deepEqual(buttons(actions({ partOpen: undefined })), ['Mark open today', avoid]);
  assert.deepEqual(buttons(actions({ tappedOpen: true, partOpen: true })), ['Remove my open mark', 'Mark the whole piste open today', avoid]);
  const open = actions({ tappedOpen: true, partOpen: true, wholeOpen: true });
  assert.deepEqual(buttons(open), ['Remove my open mark', avoid]);
  assert.doesNotMatch(open, /Only if you can see/);
  // The open end of a partly closed piste can still be closed by hand.
  assert.deepEqual(buttons(actions({ tappedShut: false, partOpen: undefined })), ['Mark the whole piste open today', ...close, avoid]);
  assert.deepEqual(buttons(actions({}, true)), ['Close only this part 728 m', 'Clear my closure', avoid]);
  assert.deepEqual(buttons(actions({}, false, true)), ['Reopen this part 728 m', 'Close the whole piste today', avoid]);
});

test('My changes lists both kinds of marks and counts them together', () => {
  const item = (key: string, label: string): ClosableItem => ({ key, kind: 'piste', label, color: 'red' });
  const genziana = item('piste:45~Genziana', '45 \u00b7 Genziana'), nambino = item('piste:89~Nambino', '89 \u00b7 Nambino');
  const panel = (closed: string[], opened: string[], partly: string[] = []) => render(
    <ClosedPanel closedKeys={closed} closable={[genziana, nambino]} openedKeys={opened} partlyOpened={new Set(partly)}
      openedParts={new Map(opened.map(key => [key, genziana]))} onRemoveOpened={unexpected} onClose={unexpected} onReopen={unexpected}
      onReopenAll={unexpected} onLocate={unexpected} operatorReport={<span>Report</span>} />);
  const both = panel([nambino.key], ['edge:e176', 'edge:e177']);
  assert.match(both, /My changes \u00b7 2/);
  assert.match(both, /45 \u00b7 Genziana[\s\S]*Marked open \u00b7 Red[\s\S]*89 \u00b7 Nambino[\s\S]*Closed \u00b7 Red[\s\S]*Undo all/);
  assert.doesNotMatch(panel([], ['edge:e177']), /Undo all/);
  assert.doesNotMatch(both, /Part of the piste|You haven/);
  assert.match(panel([], ['edge:e177'], [genziana.key]), /45 \u00b7 Genziana[\s\S]*Part of the piste/);
  assert.match(panel([], []), /You haven/);
});

test('a route over a piste marked open says so', () => {
  const route = { warnings: [{ code: 'marked_open', message: { key: 'warn.markedOpen', params: { name: '45 \u00b7 Genziana' } } }],
    legs: [], stats: {} } as unknown as Route;
  assert.match(render(<RoutePlanningNotices route={route} />), /Uses a piste you marked open[\s\S]*Uses 45 \u00b7 Genziana, which you marked open\. The resort reports it closed\./);
});
