import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import type { LivePosition } from '../src/hooks/useLiveLocation';
import { planResumedNavigation, resumeFixIssue } from '../src/routing/resumeNavigation';
import {
  clearSavedNavigation, loadSavedNavigation, MAX_NAVIGATION_AGE_MS, saveNavigation, saveNavigationPoint, type SavedNavigation,
} from '../src/state/navigationRecovery';
import type { GraphEdge, GraphNode, ResortGraph } from '../src/types/domain';

class TabStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, value); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

const top: GraphNode = { id: 'top', kind: 'piste_endpoint', point: { lon: 10, lat: 46.006, ele: 1500 } };
const bottom: GraphNode = { id: 'bottom', kind: 'piste_endpoint', point: { lon: 10, lat: 46, ele: 1200 } };
const piste: GraphEdge = {
  id: 'piste', from: top.id, to: bottom.id, kind: 'piste',
  geometry: [top.point, bottom.point], lengthM: 730, dropM: -300, color: 'blue',
};
const graph: ResortGraph = {
  resortId: 'fixture', generatedAt: '', nodes: [top, bottom], edges: [piste], points: [], warnings: [],
};
const pin = (id: string, lat: number) => {
  const point = { lon: 10, lat, ele: null };
  return saveNavigationPoint(id, point, id, { nodeId: id, candidate: { edge: piste, point } });
};
const at = new Date(2026, 11, 16, 11);
const fix: LivePosition = { lon: 10, lat: 46.004, accuracy: 5, heading: null, speed: null, ts: at.getTime() };
const trip: SavedNavigation = {
  resortId: graph.resortId, savedAt: at.getTime(),
  from: saveNavigationPoint(top.id, top.point), to: pin('finish', 46.001),
  stops: [pin('visited', 46.005), pin('next', 46.003)], passed: 1, requiresLiveReport: false,
};

test('tab storage keeps original stops and progress until discarded or expired', () => {
  const storage = new TabStorage();
  assert(saveNavigation(trip, storage));
  assert.deepEqual(loadSavedNavigation(storage, at.getTime() + 1), trip);
  assert.equal(loadSavedNavigation(new TabStorage(), at.getTime() + 1), null);
  clearSavedNavigation(storage);
  assert.equal(storage.length, 0);
  assert(saveNavigation(trip, storage));
  assert.equal(loadSavedNavigation(storage, at.getTime() + MAX_NAVIGATION_AGE_MS), null);
  assert.equal(storage.length, 0);
});

test('recovery requires an accurate location sampled after the request', () => {
  assert.equal(resumeFixIssue(fix, fix.ts - 10, fix.ts + 10), null);
  assert.equal(resumeFixIssue(fix, fix.ts + 1, fix.ts + 10), 'locationStale');
  assert.equal(resumeFixIssue({ ...fix, accuracy: 150 }, fix.ts - 10, fix.ts + 10), 'locationInaccurate');
  assert.equal(resumeFixIssue(fix, fix.ts - 10, fix.ts + 10_001), 'locationStale');
  assert.equal(resumeFixIssue(null, fix.ts - 10, fix.ts + 10), 'locationUnavailable');
});

test('recovery starts at the fresh location, skips passed stops, and honors closures and changed pins', () => {
  const resumed = planResumedNavigation(graph, trip, fix, DEFAULT_PREFERENCES, [], at);
  assert(!resumed.error);
  assert.equal(resumed.from, 'resume-start');
  assert.deepEqual(resumed.remaining.map(point => point.label), ['next']);
  const route = resumed.result.routes[0];
  assert.deepEqual(route.waypoints, [{ nodeId: 'resume-stop-0', afterLeg: 0 }]);
  assert.equal(route.legs.at(-1)?.toNodeId, 'resume-finish');
  assert.equal(planResumedNavigation(graph, trip, fix, DEFAULT_PREFERENCES, ['edge:piste'], at).error, 'noRoute');
  const moved = { ...trip, to: { ...trip.to, lon: 10.01 } };
  assert.equal(planResumedNavigation(graph, moved, fix, DEFAULT_PREFERENCES, [], at).error, 'pointsChanged');
});

test('a saved longest descent resumes only on its exact remaining edge, never on a substitute', () => {
  const fixed: SavedNavigation = {
    ...trip, to: saveNavigationPoint(bottom.id, bottom.point), passed: 0, stops: [],
    fixedDescent: { graphVersion: graph.generatedAt, edgeIds: [piste.id] },
  };
  const resumed = planResumedNavigation(graph, fixed, fix, DEFAULT_PREFERENCES, [], at);
  assert(!resumed.error);
  assert.equal(resumed.result.routes[0].fixedDescentStart, 0);
  assert.deepEqual(resumed.result.routes[0].legs.map(leg => leg.edgeId), ['resumed-descent-start:piste']);
  const otherGraph = { ...graph, edges: [...graph.edges, { ...piste, id: 'other' }] };
  assert(planResumedNavigation(otherGraph, fixed, fix, DEFAULT_PREFERENCES, [], at).error);
  assert.equal(planResumedNavigation(graph, fixed, fix, DEFAULT_PREFERENCES, ['edge:piste'], at).error, 'noRoute');
});
