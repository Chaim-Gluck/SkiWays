import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createInstance } from 'i18next';
import type { DisplayStep } from '../src/types/domain';
import { posAtS, snapToRoute, type RoutePath } from '../src/routing/navigation';
import { chooseLocalVoice, isUsableVoiceSample, voiceCueAt, type VoiceSample } from '../src/routing/navigationVoice';
import { loadVoiceGuidance, saveVoiceGuidance } from '../src/state/voiceGuidance';
import { SHIELD_SLOT, tr } from '../src/utils/text';

const NOW = 10_000;

test('voice guidance defaults on only when unset and remembers both switch positions across loads', () => {
  const entries = new Map<string, string>();
  const storage = {
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => { entries.set(key, value); },
  };
  assert.equal(loadVoiceGuidance(storage), true);
  assert.equal(entries.size, 0);
  assert(saveVoiceGuidance(true, storage));
  assert.equal(loadVoiceGuidance(storage), true);
  assert(saveVoiceGuidance(false, storage));
  assert.equal(loadVoiceGuidance(storage), false);
});

test('unreadable voice preferences are not mistaken for a saved Off choice', (context) => {
  const warn = context.mock.method(console, 'warn', () => {});
  const blocked = () => { throw new Error('Storage unavailable'); };
  assert.equal(loadVoiceGuidance({ getItem: blocked }), null);
  assert.equal(saveVoiceGuidance(true, { setItem: blocked }), false);
  assert.equal(warn.mock.callCount(), 2);
});

function step(fromLeg: number, options?: Partial<DisplayStep>): DisplayStep {
  return {
    fromLeg, toLeg: fromLeg, kind: 'piste', distanceM: 200, durationS: 30,
    synthetic: false, custom: false, closureKey: null, closureLabel: null,
    label: { key: 'not.spoken' }, labelShort: { key: 'not.spoken' },
    labelBadge: { key: 'not.spoken', params: { badge: SHIELD_SLOT } },
    ...options,
  };
}

function sample(): VoiceSample {
  return {
    position: { lon: 10, lat: 46, ts: NOW - 200, accuracy: 7, speed: 12, heading: 2 },
    snap: { lon: 10, lat: 46, s: 125, leg: 0, offM: 3, bearing: 359 },
    step: {
      current: step(0), next: step(1, { ref: '89', name: '\u2068Nambino\u2069' }),
      distToNextM: 75, turn: 'left',
    },
    remainingM: 275, uncertainApproach: false, uncertainNext: false,
  };
}

test('English and Hebrew phrases use the same turn and keep the mapped ref and name', async () => {
  const cue = voiceCueAt(sample());
  assert.equal(cue?.atLeg, 1);
  assert(cue);
  for (const [lang, expected] of [
    ['en', 'Bear left in about 80 meters. Follow piste 89, Nambino.'],
    ['he', 'בעוד כ-80 מטר, לפנות שמאלה. להמשיך במסלול 89, Nambino.'],
  ]) {
    const translation = JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), 'utf8'));
    const i18n = createInstance();
    await i18n.init({ lng: lang, resources: { [lang]: { translation } } });
    assert.equal(tr(i18n.t, cue.message), expected);
  }
});

test('move the announcement earlier for faster skiing, but skip last-second or repeated cues', () => {
  const fix = sample();
  assert.equal(voiceCueAt(fix, 1), null);
  assert.equal(voiceCueAt(fix, 2), null);
  fix.step.distToNextM = 150;
  assert.equal(voiceCueAt(fix), null);
  fix.position.speed = 25;
  assert.equal(voiceCueAt(fix)?.atLeg, 1);
  fix.step.distToNextM = 20;
  assert.equal(voiceCueAt(fix), null);
});

test('an explicit Preview jump speaks at 50 m while paused or fast, even after the automatic cue', () => {
  const fix = sample();
  fix.step.distToNextM = 50;
  for (const speed of [0, 25]) {
    fix.position.speed = speed;
    assert.equal(voiceCueAt(fix), null);
    const cue = voiceCueAt(fix, 1, 'preview-jump');
    assert.equal(cue?.message.key, 'nav.voice.left');
    assert.equal(cue?.atLeg, 1);
    assert.equal(voiceCueAt(fix, cue.atLeg), null);
  }
  fix.step.distToNextM = 4;
  assert.equal(voiceCueAt(fix), null);
  assert.equal(voiceCueAt(fix, -1, 'preview-jump')?.message.params?.meters, 4);
});

test('a Preview jump on the final approach does not consume the arrival announcement', () => {
  const fix = sample();
  fix.step.next = undefined;
  for (const distance of [50, 8]) {
    fix.remainingM = distance;
    const cue = voiceCueAt(fix, -1, 'preview-jump');
    assert.equal(cue?.message.key, 'nav.voice.destinationAhead');
    assert.equal(cue?.atLeg, 0);
  }
  fix.remainingM = 0;
  assert.equal(voiceCueAt(fix, 0)?.message.key, 'nav.voice.arrived');
});

test('no confident cue when the fix is stale, inaccurate, far from the path, or heading back', () => {
  const fix = sample();
  assert(isUsableVoiceSample(fix, NOW, 0));
  assert(!isUsableVoiceSample(fix, NOW, NOW - 100));
  assert(!isUsableVoiceSample(fix, NOW + 5_000, 0));
  assert(!isUsableVoiceSample({ ...fix, position: { ...fix.position, accuracy: 50 } }, NOW, 0));
  assert(!isUsableVoiceSample({ ...fix, snap: { ...fix.snap, offM: 30 } }, NOW, 0));
  assert(!isUsableVoiceSample({ ...fix, position: { ...fix.position, heading: 180 } }, NOW, 0));
});

test('lift transfers do not turn lift geometry into skiing directions', () => {
  const fix = sample();
  fix.step.next = step(1, { kind: 'lift', name: 'Grostè Express', isDownload: true });
  assert.deepEqual(voiceCueAt(fix)?.message, {
    key: 'nav.voice.ahead', params: { meters: 80, action: { key: 'nav.voice.liftDown', params: { name: 'Grostè Express' } } },
  });
  fix.step.current = step(0, { kind: 'lift' });
  fix.step.next = step(1);
  assert.equal(voiceCueAt(fix)?.message.key, 'nav.voice.afterLift');
});

test('unverified transitions get a non-directional cue in live guidance and normal directions in Preview', () => {
  const fix = sample();
  fix.uncertainNext = true;
  const caution = { atLeg: 1, message: { key: 'nav.voice.unverifiedAhead' } };
  assert.deepEqual(voiceCueAt(fix), caution);
  assert.equal(voiceCueAt(fix, caution.atLeg), null);
  fix.uncertainApproach = true;
  for (const trigger of ['preview-progress', 'preview-jump'] as const) {
    assert.deepEqual(voiceCueAt(fix, -1, trigger), voiceCueAt(sample()));
  }
  fix.step.current = step(0, { kind: 'lift' });
  assert.deepEqual(voiceCueAt(fix), caution);
  assert.equal(voiceCueAt(fix, -1, 'preview-progress')?.message.key, 'nav.voice.afterLift');

  fix.step.current = step(0);
  fix.uncertainNext = false;
  fix.uncertainApproach = true;
  assert.deepEqual(voiceCueAt(fix)?.message, {
    key: 'nav.voice.ahead', params: { meters: 80, action: { key: 'nav.voice.piste', params: { piste: '89, Nambino' } } },
  });
  fix.step.distToNextM = 100;
  fix.position.speed = 0;
  fix.snap.s = 0;
  assert.equal(voiceCueAt(fix), null, 'skip the initial cue when the route starts on unverified terrain');
});

test('arrival requires a good fix close to the destination and is announced only once', () => {
  const fix = sample();
  fix.step.next = undefined;
  fix.remainingM = 17;
  assert.equal(voiceCueAt(fix), null);
  fix.remainingM = 12;
  fix.position.accuracy = 16;
  assert.equal(voiceCueAt(fix), null);
  fix.position.accuracy = 7;
  assert.equal(voiceCueAt(fix)?.message.key, 'nav.voice.arrived');
  assert.equal(voiceCueAt(fix, Infinity), null);
});

test('choose a local voice in the requested language without silent language or cloud fallback', () => {
  const voice = (lang: string, localService: boolean, isDefault = false): SpeechSynthesisVoice =>
    ({ name: lang, lang, voiceURI: lang, localService, default: isDefault });
  const voices = [voice('en-US', true), voice('en-GB', true, true), voice('he-IL', false, true), voice('iw_IL', true)];
  assert.equal(chooseLocalVoice(voices, 'en'), voices[1]);
  assert.equal(chooseLocalVoice(voices, 'he'), voices[3]);
  assert.equal(chooseLocalVoice(voices.slice(0, 3), 'he'), undefined);
});

test('Preview uses along-route progress when the return leg overlaps the outbound leg', () => {
  const path: RoutePath = {
    pts: [
      { lon: 10, lat: 46, s: 0, leg: 0 },
      { lon: 10, lat: 46.001, s: 100, leg: 0 },
      { lon: 10, lat: 46, s: 200, leg: 1 },
    ],
    totalM: 200, legStartS: [0, 100], legEndS: [100, 200],
  };
  const simulated = posAtS(path, 150);
  assert(simulated);
  assert.equal(snapToRoute(path, simulated.lon, simulated.lat)?.leg, 0);
  assert.equal(simulated.leg, 1);
  assert.equal(simulated.s, 150);
  assert.equal(posAtS(path, 250)?.s, 200);
});
