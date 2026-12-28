import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import type { LivePosition } from '../src/hooks/useLiveLocation';
import { createLockedTrip } from '../src/native/lockedTrip';
import { createLockedNavigator, wristManeuver, type LockedTrip } from '../src/routing/lockedNavigation';
import { createLockedPreview, type LockedPreviewOptions } from '../src/routing/lockedPreview';
import { buildRoutePath, posAtS, remainingStats } from '../src/routing/navigation';
import { planRoutes } from '../src/routing/plan';
import type { DisplayStep, ResortGraph, Route } from '../src/types/domain';

const NOW = 50_000;
const point = (m: number): [number, number] => [10 + m / 77_300, 46];
const fix = (m: number, ts: number, options?: Partial<LivePosition>): LivePosition => ({
  lon: point(m)[0], lat: point(m)[1], ts, speed: 10, heading: 90, accuracy: 5, ...options,
});
const step = (index: number): DisplayStep => ({
  fromLeg: index, toLeg: index, name: String(index + 1), kind: 'piste', color: index === 0 ? 'blue' : 'red',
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
    'nav.voice.unverifiedAhead': 'Unverified connection ahead.',
    'nav.watch.checkMap': 'Check the map when stopped.',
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

test('wrist guidance follows the phone fix and never outlives GPS or closure evidence', () => {
  const navigate = createLockedNavigator({ ...trip, voice: false });
  const reading = navigate(fix(45, NOW - 4300), NOW, false, NOW + 500);
  assert.equal(reading.wrist?.instruction, 'Follow piste 2');
  assert.equal(reading.wrist?.icon, 'straight');
  assert.equal(reading.wrist?.pisteColor, 'red');
  assert.equal(reading.wrist?.alert, true);
  assert.equal(reading.wrist?.validForMs, 500);
  assert.equal(navigate(fix(45, NOW - 5000), NOW, false, null).wrist, undefined);
  assert.equal(navigate(fix(45, NOW), NOW, true, null).wrist, undefined);
  assert.equal(navigate(fix(45, NOW, { lat: 46.001 }), NOW, false, null).wrist, undefined);
  assert.equal(navigate(fix(45, NOW), NOW, false, NOW).wrist, undefined);
});

test('live guidance and Preview estimate arrival from the same remaining route time', () => {
  const timedTrip = { ...trip, legs: route.legs };
  const navigate = createLockedNavigator(timedTrip);
  const live = navigate(fix(45, NOW), NOW, false, null);
  assert(live.snap);
  assert.equal(live.etaAtMs, Math.round(NOW + remainingStats(route, path, live.snap).timeS * 1000));
  const preview = createLockedPreview(timedTrip, { ...previewOptions,
    progress: { s: live.snap.s, lastCue: -1, playing: false } });
  assert.equal(preview(0, NOW, false, false).etaAtMs, live.etaAtMs);
  assert.equal(navigate(fix(45, NOW - 5000), NOW, false, null).etaAtMs, undefined);
  assert.equal(navigate(fix(45, NOW, { lat: 46.001 }), NOW, false, null).etaAtMs, undefined);
  assert.equal(navigate(fix(45, NOW), NOW, true, null).etaAtMs, undefined);
  assert.equal(navigate(fix(45, NOW), NOW, false, NOW).etaAtMs, undefined);
  assert.equal(preview(0, NOW, true, false).etaAtMs, undefined);
  assert.equal(createLockedNavigator(trip)(fix(45, NOW), NOW, false, null).etaAtMs, undefined);
  const done = createLockedPreview(timedTrip, { ...previewOptions,
    progress: { s: path.totalM, lastCue: null, playing: false } });
  assert.equal(done(0, NOW, false, false).etaAtMs, undefined);
});

test('left and right watch arrows keep their direction and the next piste color', () => {
  for (const [icon, latitude, color, label] of [
    ['left', 46.001, 'blue', 'Bear left'],
    ['right', 45.999, 'red', 'פנייה ימינה'],
  ] as const) {
    const turnPath = buildRoutePath(route as Route, id => id === '0' ? [point(0), point(100)] : [point(100), [point(100)[0], latitude]]);
    const maneuver = wristManeuver({
      ...trip, path: turnPath, steps: [route.steps[0], { ...route.steps[1], color }],
      text: { ...trip.text, [`nav.watch.${icon}`]: label },
    }, posAtS(turnPath, 45)!, 10, 3000);
    assert.equal(maneuver?.icon, icon);
    assert.equal(maneuver?.pisteColor, color);
    assert.equal(maneuver?.actionLabel, label);
    assert.equal(maneuver?.instruction, 'Follow piste 2');
  }
});

test('wrist Preview offers guidance with voice off but suppresses alerts for paused or uncertain instructions', () => {
  const options: LockedPreviewOptions = { ...previewOptions, progress: { s: 45, lastCue: -1, playing: false } };
  const preview = createLockedPreview(trip, options);
  assert.equal(preview(0, NOW, false, false).wrist?.alert, true);
  assert.equal(preview(0, NOW + 1, false, false, 'pause').wrist?.alert, false);
  assert.equal(preview(0, NOW + 2, true, false).wrist, undefined);
  const unclear = createLockedPreview({ ...trip, unclearLegs: [false, true] }, options);
  const reading = unclear(0, NOW, false, false);
  assert.equal(reading.wrist?.instruction, 'Check the map when stopped');
  assert.equal(reading.wrist?.icon, 'check');
  assert.equal(reading.wrist?.pisteColor, undefined);
  assert.equal(reading.wrist?.alert, false);
});

test('native live guidance announces an unverified connection without a turn; Preview speaks the planned step', () => {
  const unclear = { ...trip, unclearLegs: [false, true] };
  const navigate = createLockedNavigator(unclear);
  const live = navigate(fix(45, NOW), NOW, false, null);
  assert.equal(live.utterance, 'Unverified connection ahead.');
  assert.equal(live.wrist?.icon, 'check');
  assert.equal(live.wrist?.instruction, 'Check the map when stopped');
  assert.equal(navigate(fix(50, NOW + 500), NOW + 500, false, null).utterance, undefined);

  for (const command of ['play', 'skip'] as const) {
    const preview = createLockedPreview(unclear, { ...previewOptions,
      progress: { s: 45, lastCue: -1, playing: false } });
    const reading = preview(0, NOW, false, true, command);
    assert.match(reading.utterance ?? '', /^In about \d+ meters\. Follow piste 2\.$/);
    assert.equal(reading.wrist?.icon, 'check');
  }
});

test('wrist guidance keeps an inferred transition neutral until the actual approach', () => {
  const unclear = { ...trip, unclearLegs: [false, true] };
  const distant = wristManeuver(unclear, posAtS(path, 10)!, 5, 3000);
  assert.equal(distant?.icon, 'ahead');
  assert.equal(distant?.instruction, 'Follow piste 1');
  assert.equal(distant?.alert, false);

  const approaching = wristManeuver(unclear, posAtS(path, path.legStartS[1] - 25.5)!, 5, 3000);
  assert.equal(approaching?.icon, 'check');
  assert.equal(approaching?.meters, 26);
  assert.equal(approaching?.alert, false);
  assert.equal(wristManeuver(unclear, posAtS(path, path.legStartS[1] + 1)!, 5, 3000)?.meters, 0);
});

test('Madonna Patascoss to Pozza vecia shows the approach, ride, and exit separately', () => {
  const graph: ResortGraph = JSON.parse(readFileSync('public/resorts/madonna-di-campiglio/graph.json', 'utf8'));
  const { routes } = planRoutes(graph, {
    resortId: graph.resortId,
    fromNodeId: 'n603380862', toNodeId: 'n4581341108', prefs: DEFAULT_PREFERENCES, timing: { mode: 'now' },
  }, new Date('2026-12-21T09:00:00Z'));
  const selected = routes.find(candidate => candidate.steps.some((step, index) =>
    step.ref === '85' && candidate.steps[index - 1]?.ref === '89' && candidate.steps[index + 1]?.name === 'Pradalago'));
  assert(selected);
  const approach = selected.steps.find((step, index) => step.ref === '85' && selected.steps[index + 1]?.name === 'Pradalago');
  assert(approach);
  const lift = selected.steps.find(step => step.kind === 'lift' && step.name === 'Pradalago');
  assert(lift);
  const edges = new Map(graph.edges.map(edge => [edge.id, edge]));
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  for (const language of ['en', 'he']) {
    const packet = createLockedTrip(selected, edges, nodes, language, true, null);
    assert(packet);
    assert(packet.unclearLegs[approach.toLeg]);
    const distant = wristManeuver(packet, posAtS(packet.path, packet.path.legEndS[approach.toLeg] - 756.5)!, 10, 3000);
    assert.equal(distant?.icon, 'lift');
    assert.match(distant.instruction, /Pradalago/);
    assert.equal(distant.actionLabel, language === 'en' ? 'Take lift' : 'לעלות ברכבל');
    assert.equal(distant.terrainLabel, 'Pradalago');
    assert.equal(distant.meters, 757);
    const nearby = wristManeuver(packet, posAtS(packet.path, packet.path.legStartS[approach.toLeg] - 40.5)!, 10, 3000);
    assert.equal(nearby?.icon, 'check');
    assert.equal(nearby.meters, 41);
    assert.equal(nearby.alert, true, 'the connector warning also alerts for the upcoming lift');
    assert.equal(nearby.actionLabel, undefined);
    assert.equal(nearby.terrainLabel, undefined);
    const connectorS: number = packet.path.legStartS[approach.toLeg];
    const liftS: number = packet.path.legStartS[lift.fromLeg];
    const onConnector = wristManeuver(packet, posAtS(packet.path, connectorS + 1)!, 5, 3000);
    assert.equal(onConnector?.icon, 'check');
    assert.equal(onConnector.meters, 0);
    assert.equal(onConnector.atLeg, lift.fromLeg);
    assert.equal(onConnector.alert, true, 'use distance to the lift, not the warning distance');
    assert.equal(wristManeuver(packet, posAtS(packet.path, liftS - 10)!, 5, 3000)?.alert, false);
    assert.equal(wristManeuver(packet, posAtS(packet.path, connectorS + 1)!, 5, 3000, false)?.alert, false);
    const uncertainLift: LockedTrip = {
      ...packet, unclearLegs: packet.unclearLegs.map((unclear, leg): boolean => unclear || leg === lift.fromLeg),
    };
    assert.equal(wristManeuver(uncertainLift, posAtS(packet.path, connectorS + 1)!, 5, 3000)?.alert, false);

    const stationS = packet.path.legEndS[lift.toLeg];
    const riding = wristManeuver(packet, posAtS(packet.path, stationS - 755.5)!, 5, 3000);
    assert.equal(riding?.icon, 'riding');
    assert.equal(riding.meters, 756);
    assert.equal(riding.pisteColor, undefined);
    assert.equal(riding.alert, false);
    assert.equal(riding.terrainLabel, 'Pradalago');
    const exit = wristManeuver(packet, posAtS(packet.path, stationS - 25.5)!, 5, 3000);
    assert.equal(exit?.icon, 'liftExit');
    assert.equal(exit.meters, 26);
    assert.match(exit.instruction, /Pradalago facile/);
    assert.equal(exit.pisteColor, 'blue');
    assert.equal(exit.alert, true);
    assert.equal(exit.terrainLabel, '50 · Pradalago facile');
    const pastStation = wristManeuver(packet, posAtS(packet.path, stationS + 2)!, 5, 3000);
    assert(pastStation);
    assert(!['riding', 'lift', 'liftExit'].includes(pastStation.icon));
  }
});

test('a short connector grouped after a lift is not counted as part of the ride', () => {
  const legs = [...route.legs, { ...route.legs[1], edgeId: '2' }];
  const groupedPath = buildRoutePath({ ...route, legs } as Route,
    id => [point(Number(id) * 100), point((Number(id) + 1) * 100)]);
  const packet: LockedTrip = {
    ...trip, path: groupedPath, legKinds: ['lift', 'connector', 'piste'],
    unclearLegs: [false, false, false],
    steps: [{ ...step(0), kind: 'lift', toLeg: 1 }, step(2)],
    text: { ...trip.text, 'nav.voice.stayOnLift': 'Stay on the lift.',
      'nav.voice.afterLift': 'After getting off the lift. {{action}}' },
  };
  const stationS = groupedPath.legEndS[0];
  const exit = wristManeuver(packet, posAtS(groupedPath, stationS - 21.5)!, 5, 3000);
  assert.equal(exit?.icon, 'liftExit');
  assert.equal(exit.meters, 22);
  const pastStation = wristManeuver(packet, posAtS(groupedPath, stationS + 5)!, 5, 3000);
  assert.equal(pastStation?.instruction, 'Follow piste 3');
  assert(!['riding', 'lift', 'liftExit'].includes(pastStation.icon));
});

test('wrist labels omit translated sentence punctuation without changing names or speech', () => {
  const steps = [trip.steps[0], { ...trip.steps[1], name: 'St. Anton' }];
  const navigate = createLockedNavigator({
    ...trip, steps, language: 'he',
    text: { ...trip.text, 'nav.voice.piste': '\u05dc\u05d2\u05dc\u05d5\u05e9 \u05d1\u05de\u05e1\u05dc\u05d5\u05dc {{piste}}.' },
  });
  const reading = navigate(fix(45, NOW), NOW, false, null);
  const label = '\u05dc\u05d2\u05dc\u05d5\u05e9 \u05d1\u05de\u05e1\u05dc\u05d5\u05dc St. Anton';
  assert.equal(reading.wrist?.instruction, label);
  assert.equal(reading.utterance?.endsWith(`${label}.`), true);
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
