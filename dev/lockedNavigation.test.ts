import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LivePosition } from '../src/hooks/useLiveLocation';
import { createLockedNavigator, type LockedTrip } from '../src/routing/lockedNavigation';
import { createLockedPreview, type LockedPreviewOptions } from '../src/routing/lockedPreview';
import { buildRoutePath } from '../src/routing/navigation';
import type { DisplayStep, Route } from '../src/types/domain';

const NOW = 50_000;
const point = (m: number): [number, number] => [10 + m / 77_300, 46];
const fix = (m: number, ts: number, options?: Partial<LivePosition>): LivePosition => ({
  lon: point(m)[0], lat: point(m)[1], ts, speed: 10, heading: 90, accuracy: 5, ...options,
});
const step = (index: number): DisplayStep => ({
  fromLeg: index, toLeg: index, name: String(index + 1), kind: 'piste',
  label: { key: 'stub' }, labelShort: { key: 'stub' }, labelBadge: { key: 'stub' },
  distanceM: 100, durationS: 10, synthetic: false, custom: false, closureKey: null, closureLabel: null,
});
const route: Pick<Route, 'legs' | 'steps'> = {
  legs: [0, 1].map(index => ({
    edgeId: String(index), kind: 'piste', fromNodeId: String(index), toNodeId: String(index + 1),
    description: { key: 'stub' }, distanceM: 100, durationS: 10, warnings: [],
  })),
  steps: [step(0), step(1)],
};
const path = buildRoutePath(route as Route, id => [point(Number(id) * 100), point((Number(id) + 1) * 100)]);
const trip: LockedTrip = {
  id: 'test', path, steps: route.steps, unclearLegs: [false, false], stops: [],
  language: 'en', voice: true, blocked: false, expiresAt: null,
  text: {
    'nav.voice.ahead': 'In about {{meters}} meters. {{action}}',
    'nav.voice.piste': 'Follow piste {{piste}}.',
    'nav.voice.arrived': 'Destination reached.',
    'nav.voice.destinationAhead': 'Destination ahead.',
    'nav.android.waiting': 'Wait for GPS.',
    'nav.android.needsReview': 'Guidance paused.',
    'nav.android.offRoute': 'Off route.',
    'nav.android.waypointReached': 'Waypoint reached.',
  },
};

test('locked navigation gives the same advance cue without a browser and does not repeat it', () => {
  const navigate = createLockedNavigator(trip);
  const reading = navigate(fix(45, NOW), NOW, false, null);
  assert.equal(reading.reason, 'guiding');
  assert.match(reading.utterance ?? '', /^In about \d+ meters\. Follow piste 2\.$/);
  assert.equal(navigate(fix(50, NOW + 1000), NOW + 1000, false, null).utterance, undefined);
  assert.equal(navigate(fix(200, NOW + 15_000), NOW + 15_000, false, null).utterance, 'Destination reached.');
});

const previewOptions: LockedPreviewOptions = {
  legs: route.legs, trueMps: { green: 8, blue: 10, red: 12, black: 14 },
  progress: { s: 0, lastCue: -1, playing: false }, action: 'play', factor: 1,
};

test('native Preview starts the same route at zero and speaks later turns and arrival without GPS or a page', () => {
  const frame = createLockedPreview(trip, previewOptions);
  assert.equal(frame(0, NOW, false, true).playback?.s, 0);
  const cues: string[] = [];
  let reading;
  for (let i = 1; i <= 45; i++) {
    reading = frame(500, NOW + i * 500, false, true);
    if (reading.utterance) cues.push(reading.utterance);
  }
  assert.deepEqual(cues.map(cue => cue.replace(/\d+ meters/, 'N meters')), [
    'In about N meters. Follow piste 2.', 'Destination reached.',
  ]);
  assert.equal(reading?.reason, 'arrived');
  assert.deepEqual(reading?.playback, { s: path.totalM, playing: false, lastCue: null });
});

test('native Preview preserves playback when paused, applies speed presets and speaks on Skip', () => {
  const frame = createLockedPreview(trip, previewOptions);
  frame(0, NOW, false, true);
  const normal = frame(500, NOW + 500, false, true).playback!.s;
  frame(0, NOW + 500, false, true, 'pace', 1.8);
  const fast = frame(500, NOW + 1000, false, true).playback!.s;
  assert.ok(Math.abs((fast - normal) / normal - 1.8) < 0.00001);
  const paused = frame(0, NOW + 1000, false, true, 'pause').playback!;
  assert.deepEqual(frame(500, NOW + 1500, false, true).playback, paused);
  const skip = createLockedPreview(trip, { ...previewOptions, progress: paused, action: 'skip' });
  const reading = skip(0, NOW + 1500, false, true);
  assert.equal(reading.playback?.playing, false);
  assert.match(reading.utterance ?? '', /Follow piste 2/);
  assert.equal(skip(500, NOW + 2000, false, true).utterance, undefined);
  assert.deepEqual(skip(0, NOW + 2000, false, true, 'reset').playback, previewOptions.progress);
});

test('native Preview honors closure holds and the voice switch', () => {
  const frame = createLockedPreview(trip, previewOptions);
  assert.equal(frame(0, NOW, false, false).utterance, undefined);
  const still = frame(500, NOW + 500, true, true, 'skip');
  assert.equal(still.reason, 'needsReview');
  assert.deepEqual(still.playback, previewOptions.progress);
  assert.equal(still.utterance, undefined);
});

test('native Preview can skip inside the normal lead-in, then continues to the following boundary after a pause', () => {
  const s = path.legEndS[0] - 4;
  const skip = createLockedPreview(trip, { ...previewOptions, progress: { s, playing: false, lastCue: 1 }, action: 'skip' });
  const first = skip(0, NOW, false, true);
  assert.ok(Math.abs((first.playback?.s ?? 0) - (path.legEndS[0] - 2)) < 0.00001);
  assert.equal(first.playback?.skipBoundary, path.legEndS[0]);
  assert.match(first.utterance ?? '', /Follow piste 2/);
  const resume = createLockedPreview(trip, { ...previewOptions, progress: first.playback!, action: 'skip' });
  const second = resume(0, NOW + 100, false, true);
  assert.equal(second.playback?.skipBoundary, path.totalM);
  assert.equal(second.utterance, 'Destination ahead.');
});

test('stale, inaccurate, off-route and blocked fixes do not give turn directions', () => {
  const navigate = createLockedNavigator(trip);
  assert.equal(navigate(fix(45, NOW - 5001), NOW, false, null).reason, 'waiting');
  assert.equal(navigate(fix(45, NOW, { accuracy: 150 }), NOW, false, null).reason, 'waiting');
  assert.equal(navigate(fix(45, NOW, { lat: 46.001 }), NOW, false, null).utterance, 'Off route.');
  assert.equal(navigate(fix(45, NOW), NOW, true, null).utterance, 'Guidance paused.');
  assert.equal(navigate(fix(45, NOW), NOW, false, NOW).reason, 'needsReview');
  assert.match(navigate(fix(45, NOW), NOW, false, null).utterance ?? '', /Follow piste 2/);
});

test('passes required stops in order and does not announce arrival from a later section', () => {
  const [lon, lat] = point(100);
  const navigate = createLockedNavigator({ ...trip, stops: [{ afterLeg: 0, lon, lat, name: 'Stop' }] });
  assert.equal(navigate(fix(200, NOW), NOW, false, null).reason, 'offRoute');
  const waypoint = navigate(fix(100, NOW + 1000), NOW + 1000, false, null);
  assert.equal(waypoint.passed, 1);
  assert.equal(waypoint.utterance, 'Waypoint reached.');
  assert.equal(navigate(fix(200, NOW + 4000), NOW + 4000, false, null).reason, 'arrived');
});
