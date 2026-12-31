import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { createInstance } from 'i18next';
import { I18nextProvider } from 'react-i18next';
import { mergeAlike } from '../src/components/mergeAlike';
import { ResortStatusReport, type StatusReportRow } from '../src/components/ResortStatusReport';
import { trainingText } from '../src/dev/madonnaTraining';
import type { MadonnaRow } from '../src/dev/madonnaStatus';

const i18n = createInstance();
await i18n.init({ lng: 'en', resources: { en: { translation: JSON.parse(readFileSync(new URL('../src/locales/en.json', import.meta.url), 'utf8')) } } });
const areas = [{ id: 'a', name: 'North' }, { id: 'b', name: 'South' }];
const row = (id: string, extra: Partial<StatusReportRow>): StatusReportRow => ({
  id, area: 'a', kind: 'piste', ref: id, name: `Name ${id}`, tone: 'closed', status: 'Reported closed', details: null, ...extra,
});
const text = (rows: StatusReportRow[]) => renderToStaticMarkup(<I18nextProvider i18n={i18n}>
  <ResortStatusReport areas={areas} rows={rows} busy={false} info={() => null} />
</I18nextProvider>).replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');

test('the report opens on everything closed in the resort: lifts, pistes, then what is coming up', () => {
  const html = text([
    row('72', { closure: 'now', reason: 'Closed for training' }), row('9', { closure: 'now', area: 'b', notApplied: true }),
    row('3', { kind: 'lift', closure: 'now' }), row('45', { closure: 'later', tone: 'open', reason: 'Closes at 13:00 for training' }),
    row('50', { tone: 'open', status: 'Reported open' }),
  ]);
  assert(html.startsWith('|Show|Closed|Show|Area|All areas|Area|Type|All|Type|'), html);
  assert.match(html, /Lifts \u00b7 1\|3 \u00b7 Name 3\|Reported closed \u00b7 North\|Pistes \u00b7 2\|9 \u00b7 Name 9\|Reported closed \u00b7 South \u00b7 Not applied to routes\|72 \u00b7 Name 72\|Closed for training \u00b7 North\|Coming up \u00b7 1\|45 \u00b7 Name 45\|Closes at 13:00 for training/);
  assert.doesNotMatch(html, /Name 50/);
  assert.match(text([row('50', { tone: 'open' })]), /Nothing is reported closed/);
});

test('a training note says why and when, and disappears once it is over', () => {
  const at = (note: string, time: string) => trainingText({ kind: 'piste', note } as MadonnaRow, Date.parse(`2026-12-${time}:00+01:00`), '2026-12-29T19:00:00.000Z', i18n.t);
  const lower = '30/12 7.30-13.30 PARTE BASSA CHIUSA PER ALLENAMENTO', day = '30/12 CHIUSA PER ALLENAMENTO';
  assert.deepEqual(at(lower, '30T09:00'), { active: true, text: 'Lower part closed for training \u00b7 until 13:30' });
  assert.deepEqual(at(lower, '30T06:00'), { active: false, text: 'Lower part closes at 7:30 for training' });
  assert.deepEqual(at(lower, '29T21:00'), { active: false, text: 'Lower part closed for training \u00b7 tomorrow 7:30\u201313:30' });
  assert.equal(at(lower, '30T13:30'), null);
  assert.deepEqual(at(day, '30T09:00'), { active: true, text: 'Closed for training \u00b7 all day' });
  assert.deepEqual(at(day, '29T21:00'), { active: false, text: 'Closed for training \u00b7 tomorrow' });
  assert.equal(at('30/12 8.00-11.00 CHIUSA PER GARA', '30T09:00')?.text, 'Closed for a race \u00b7 until 11:00');
  assert.equal(at('PARTE BASSA CHIUSA', '30T09:00'), null);
});

test('entries that read the same share a row, and a different status keeps its own', () => {
  const kobi = (id: string, extra: Partial<StatusReportRow> = {}) => row(id, { ref: null, name: 'KOBI', kind: 'lift', ...extra });
  const merged = mergeAlike([kobi('1', { notApplied: true }), kobi('2'), kobi('3', { status: 'Reported open' }), kobi('4', { area: 'b' })]);
  assert.deepEqual(merged.map(item => [item.id, item.times, !!item.notApplied]), [['2', 2, false], ['3', undefined, false], ['4', undefined, false]]);
  assert.match(text(mergeAlike([kobi('1', { closure: 'now' }), kobi('2', { closure: 'now' })])), /KOBI \u00d72\|Reported closed/);
});
