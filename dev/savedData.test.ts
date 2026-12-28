import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { routeForEdges } from '../src/routing/plan';
import { graphWithRouteStart } from '../src/routing/routeStart';
import { matchSavedPlacePin, resolveSavedPlace, savedPlaceAnchorForPoint } from '../src/routing/savedPlace';
import { emptyMeasured } from '../src/state/measuredSpeeds';
import { backupAllowsOffPiste, decodeSavedBackup, encodeSavedBackup, savedChanges } from '../src/state/savedBackup';
import { readClosureRecord, resortDate, resortMidnight } from '../src/state/closures';
import { applyBrowserSavedChanges, browserRecords, migrateSavedRecords, SAVED_KEYS } from '../src/state/savedStorage';
import type { GraphEdge, ResortGraph } from '../src/types/domain';

function memory(data: Record<string, string>): Storage {
  const entries = new Map(Object.entries(data));
  return {
    get length() { return entries.size; },
    key: index => [...entries.keys()][index] ?? null,
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => { entries.set(key, value); },
    removeItem: key => { entries.delete(key); },
    clear: () => entries.clear(),
  };
}

const resortId = 'madonna-di-campiglio';
const from = { id: 'top', kind: 'lift_station' as const, point: { lon: 10, lat: 46, ele: 1800 } };
const to = { id: 'base', kind: 'lift_station' as const, point: { lon: 10, lat: 46.001, ele: 1700 } };
const place = { id: 'example', name: 'Lift near my hotel', resortId, nodeId: to.id, point: to.point };
const edge: GraphEdge = {
  id: 'piste', from: from.id, to: to.id, kind: 'piste', color: 'blue',
  geometry: [from.point, to.point], lengthM: 150, dropM: -100,
};
const graph: ResortGraph = {
  resortId, nodes: [from, to], edges: [edge], points: [], generatedAt: '2026-12-26T00:00:00Z', warnings: [],
};

test('a selected point saves its stable graph anchor, not a virtual node or a nearby piste', () => {
  assert.deepEqual(savedPlaceAnchorForPoint(graph, to.id), { nodeId: to.id, point: to.point });
  const selected = { lon: 10, lat: 46.00001, ele: null }; // Deliberate pin about 1 m from the station.
  const virtual = { nodeId: 'route-start-1', candidate: { edge, point: selected } };
  const anchor = savedPlaceAnchorForPoint(graph, virtual.nodeId, virtual);
  assert.deepEqual(anchor, { edgeId: edge.id, point: selected });
  const matched = resolveSavedPlace(graph, { ...anchor!, id: 'pin', resortId, name: 'Meeting spot' });
  assert.equal(matched?.kind, 'piste');
  assert(matched?.kind === 'piste' && matched.candidate.edge.id === edge.id);
  assert(graphWithRouteStart(graph, { nodeId: 'reopened', candidate: matched.candidate }));
  assert.equal(savedPlaceAnchorForPoint(graph, virtual.nodeId), null);
  assert.equal(savedPlaceAnchorForPoint(graph, virtual.nodeId, {
    ...virtual, candidate: { edge: { ...edge, kind: 'lift' }, point: selected },
  }), null);
});

test('imports the original browser keys only once, after private storage acknowledges the write', async () => {
  const legacy = { [SAVED_KEYS.theme]: 'light', [SAVED_KEYS.places]: JSON.stringify([place]), unrelated: 'keep' };
  const storage = memory(legacy);
  await assert.rejects(migrateSavedRecords(storage, undefined, async () => { throw Error('disk'); }), /disk/);
  assert.equal(storage.getItem(SAVED_KEYS.theme), 'light');
  let json = '';
  assert.deepEqual(await migrateSavedRecords(storage, undefined, async value => {
    assert.equal(storage.getItem(SAVED_KEYS.theme), 'light');
    json = value;
  }), { [SAVED_KEYS.theme]: 'light', [SAVED_KEYS.places]: JSON.stringify([place]) });
  assert.equal(storage.getItem('unrelated'), 'keep');
  assert.deepEqual(browserRecords(storage), {});
  storage.setItem(SAVED_KEYS.theme, 'dark');
  assert.equal((await migrateSavedRecords(storage, json, async () => assert.fail('already migrated')))[SAVED_KEYS.theme], 'light');
  storage.setItem(SAVED_KEYS.theme, 'dark');
  assert.deepEqual(await migrateSavedRecords(storage, '{}', async () => assert.fail('cleared data resurrected')), {});
  assert.equal(storage.getItem(SAVED_KEYS.theme), null);
});

test('JSON backup includes places and settings but no trip; restore replaces only selected groups', () => {
  const records = {
    [SAVED_KEYS.theme]: 'dark',
    [SAVED_KEYS.speeds]: JSON.stringify(emptyMeasured()),
    [SAVED_KEYS.preferences]: JSON.stringify({ ...DEFAULT_PREFERENCES, allowOffPiste: true }),
    [SAVED_KEYS.places]: JSON.stringify([place]),
    [`skiwaze.closures.${resortId}`]: JSON.stringify(['lift:Example']),
  };
  const backup = decodeSavedBackup(encodeSavedBackup(records));
  assert.deepEqual(backup.groups, ['speeds', 'preferences', 'closures', 'places']);
  assert(backupAllowsOffPiste(backup));
  assert.deepEqual(JSON.parse(backup.records[SAVED_KEYS.places]), [{ ...place, point: { lon: 10, lat: 46.001 } }]);
  const storage = memory({ [SAVED_KEYS.theme]: 'light', 'skiwaze:active-navigation.v1': 'trip' });
  applyBrowserSavedChanges(storage, savedChanges(browserRecords(storage), ['places'], backup));
  assert.equal(storage.getItem(SAVED_KEYS.places), backup.records[SAVED_KEYS.places]);
  assert.equal(storage.getItem(SAVED_KEYS.theme), 'light');
  assert.equal(storage.getItem('skiwaze:active-navigation.v1'), 'trip');
  assert.throws(() => decodeSavedBackup('{"format":"skiways-saved-data","version":1,"data":{"__proto__":{}}}'), /Invalid/);
  assert.throws(() => decodeSavedBackup('{"format":"skiways-saved-data","version":2,"data":{}}'), /Invalid/);
  assert.throws(() => encodeSavedBackup({ [SAVED_KEYS.places]: JSON.stringify([{ ...place, resortId: 'unknown' }]) }), /Invalid/);
});

test('clearing learned speeds disables overrides without removing other preferences or places', () => {
  const samples = emptyMeasured();
  samples.byColor.blue = { count: 3, sum: 21 };
  const settings = { ...DEFAULT_PREFERENCES, skillLevel: 'expert', useMeasuredSpeeds: true,
    speeds: { ...DEFAULT_PREFERENCES.speeds, skiSpeedByColor: { blue: 7 } } };
  const storage = memory({ [SAVED_KEYS.preferences]: JSON.stringify(settings), [SAVED_KEYS.places]: JSON.stringify([place]),
    [SAVED_KEYS.speeds]: JSON.stringify(samples) });
  applyBrowserSavedChanges(storage, savedChanges(browserRecords(storage), ['speeds']));
  assert.equal(storage.getItem(SAVED_KEYS.speeds), null);
  const prefs = JSON.parse(storage.getItem(SAVED_KEYS.preferences)!);
  assert.deepEqual(prefs.speeds.skiSpeedByColor, {});
  assert.equal(prefs.useMeasuredSpeeds, false);
  assert.equal(prefs.skillLevel, 'expert');
  assert.equal(storage.getItem(SAVED_KEYS.places), JSON.stringify([place]));
});

test('daily manual marks follow the resort date across DST and migrate undated marks to that date', () => {
  const id = 'madonna-di-campiglio';
  const at = Date.parse('2026-10-24T22:10:00Z');
  assert.equal(resortDate(id, at), '2026-10-25');
  const midnight = resortMidnight(id, at);
  assert.equal(new Date(midnight).toISOString(), '2026-10-25T23:00:00.000Z');
  assert.equal(resortDate(id, midnight - 1), '2026-10-25');
  assert.equal(resortDate(id, midnight), '2026-10-26');
  assert.deepEqual(readClosureRecord(['lift:Example', 'lift:Example'], resortDate(id, at)), {
    day: '2026-10-25', keys: ['lift:Example'],
  });
});

test('backup never restores expired marks and resets avoided terrain separately', () => {
  const closure = `skiwaze.closures.${resortId}`, avoided = `skiwaze.avoided.${resortId}`;
  const backup = decodeSavedBackup(JSON.stringify({
    format: 'skiways-saved-data', version: 1, createdAt: '2026-01-01T00:00:00Z',
    data: { [closure]: ['lift:Yesterday'], [avoided]: ['piste:18~Meadow'] },
  }));
  assert.deepEqual(backup.groups, ['closures', 'avoided']);
  assert.deepEqual(JSON.parse(backup.records[closure]), { day: resortDate(resortId), keys: [] });
  assert.deepEqual(savedChanges(backup.records, ['avoided']), { [avoided]: null });
  assert.deepEqual(savedChanges({}, ['avoided'], decodeSavedBackup(encodeSavedBackup(backup.records))), {
    [avoided]: JSON.stringify(['piste:18~Meadow']),
  });
});

test('a failed browser restore rolls back changed and removed data', () => {
  const storage = memory({ [SAVED_KEYS.theme]: 'light', [SAVED_KEYS.language]: 'en', other: 'keep' });
  const original = storage.setItem;
  storage.setItem = (key, value) => {
    if (value === 'fail') throw Error('quota');
    original(key, value);
  };
  assert.throws(() => applyBrowserSavedChanges(storage, {
    [SAVED_KEYS.theme]: null, [SAVED_KEYS.language]: 'fail',
  }), /quota/);
  assert.deepEqual(browserRecords(storage), { [SAVED_KEYS.theme]: 'light', [SAVED_KEYS.language]: 'en' });
  assert.equal(storage.getItem('other'), 'keep');
});

test('resolves stations and piste pins for routing, without using moved IDs or other resorts', () => {
  assert.deepEqual(resolveSavedPlace(graph, place), { kind: 'node', node: to });
  assert.equal(resolveSavedPlace({ ...graph, resortId: 'gudauri' }, place), null);
  const moved = { ...graph, edges: [], nodes: [{ ...to, point: { ...to.point, lon: 11 } }] };
  assert.equal(resolveSavedPlace(moved, place), null);
  const anchor = matchSavedPlacePin(graph, { lon: 10, lat: 46.0005 });
  assert(anchor && anchor.edgeId === edge.id);
  const matched = resolveSavedPlace(graph, { ...anchor, id: 'pin', name: 'Halfway', resortId });
  assert(matched?.kind === 'piste');
  const started = graphWithRouteStart(graph, { nodeId: 'start', candidate: matched.candidate });
  assert(started);
  const continuation = started.edges.filter(item => item.from === 'start');
  assert(routeForEdges(started, DEFAULT_PREFERENCES, continuation, 'saved-place', [], new Date()));
  assert.equal(matchSavedPlacePin({ ...graph, edges: [{ ...edge, kind: 'lift', liftName: 'Lift' }] }, anchor.point), null);
});
