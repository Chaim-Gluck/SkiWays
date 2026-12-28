import assert from 'node:assert/strict';
import test from 'node:test';
import type { GraphEdge } from '../src/types/domain';
import { fmtDuration, fmtDurationWithSeconds } from '../src/utils/format';
import { routeDirectionLines } from '../src/utils/routeDirection';
import {
  avoidedTerrainLabels, terrainCandidates, terrainMetrics, terrainName, type TerrainTap,
} from '../src/utils/terrainInspection';
import { normalizeLift } from '../pipeline/lib/normalize';

const edge = (id: string, from: string, to: string, a: [number, number], b: [number, number], extra: Partial<GraphEdge> = {}): GraphEdge => ({
  id, from, to, kind: 'piste', pisteName: 'Meadow', pisteRef: '18',
  geometry: [{ lon: a[0], lat: a[1], ele: 2000 }, { lon: b[0], lat: b[1], ele: 1900 }],
  lengthM: 120, dropM: -100, ...extra,
});
const upper = edge('1', 'a', 'b', [0, 0], [0.001, 0]);
const lower = edge('2', 'b', 'c', [0.001, 0], [0.002, 0]);
const lift = edge('3', 'd', 'e', [0.0005, -0.001], [0.0005, 0.001], { kind: 'lift', liftName: 'Summit', liftRef: 'G4', rideSeconds: 360 });
const tap = (hits: TerrainTap['hits'], x: number, y: number): TerrainTap => ({
  hits, point: { lon: x / 100_000, lat: y / 100_000 }, pixel: { x, y },
  project: point => ({ x: point.lon * 100_000, y: point.lat * 100_000 }),
});

test('lift ride time keeps seconds without changing whole-minute route formatting', () => {
  assert.equal(fmtDurationWithSeconds(534), '8\u00a0min 54\u00a0sec');
  assert.equal(fmtDurationWithSeconds(59), '59\u00a0sec');
  assert.equal(fmtDurationWithSeconds(360), '6\u00a0min 0\u00a0sec');
  assert.equal(fmtDuration(534), '9 min');
});

test('a mid-piste or mid-lift tap selects the mapped feature without treating crossing lines as one', () => {
  const hits = [{ kind: 'piste', name: 'Meadow', ref: '18' }, { kind: 'lift', name: 'Summit' }] as const;
  const edges = [upper, lower, lift, { ...lift, id: '4', isDownload: true }];
  const crossing = terrainCandidates(edges, tap([...hits], 50, 0));
  assert.deepEqual(crossing.map(item => item.key), ['piste:18~Meadow', 'lift:Summit']);
  assert.deepEqual(crossing[0].edges, [upper, lower]);
  assert.deepEqual(terrainMetrics(crossing[0]), { full: true, lengthM: 240, start: 2000, finish: 1900, rideSeconds: undefined });
  assert.equal(terrainMetrics(crossing[1]).rideSeconds, 360);
  assert.equal(terrainName(lift), 'G4 · Summit');
  assert.equal(terrainName({ ...lift, liftName: 'G4' }), 'G4');
  assert.deepEqual(terrainCandidates(edges, tap([hits[0]], 50, 14)), []);
  assert.deepEqual(terrainCandidates(edges, tap([], 50, 0)), []);
});

test('fragmented terrain reports the selected segment, not an invented total', () => {
  const branch = edge('5', 'b', 'f', [0.001, 0], [0.002, 0.001]);
  const [selection] = terrainCandidates([upper, lower, branch], tap([{ kind: 'piste', name: 'Meadow', ref: '18' }], 50, 0));
  assert.equal(terrainMetrics(selection).full, false);
  assert.equal(terrainMetrics(selection).lengthM, 120);
});

test('personal map labels use one point per terrain identity and yield to closures', () => {
  const keys = ['piste:18~Meadow', 'lift:Summit'];
  assert.equal(avoidedTerrainLabels([upper, lower, lift], keys, new Set()).length, 2);
  assert.deepEqual(avoidedTerrainLabels([upper, lower, lift], keys, new Set(['2'])).map(label => label.kind), ['lift']);
});

test('route chevrons follow travel order and omit shared return tracks and repeated junctions', () => {
  const a = [0, 0] as [number, number], b = [1, 0] as [number, number], c = [2, 0] as [number, number];
  const d = [2, 1] as [number, number], e = [1, 1] as [number, number];
  assert.deepEqual(routeDirectionLines([[a, b], [b, c]]), [[a, b, c]]);
  assert.deepEqual(routeDirectionLines([[a, b, c], [c, d, c, b, e]]), [[a, b], [b, e]]);
  assert.deepEqual(routeDirectionLines([[a, b, c], [c, d, b, e]]), [[a, b], [b, c, d, b], [b, e]]);
  assert.deepEqual(routeDirectionLines([[a, b], [c, d]]), [[a, b], [c, d]]);
});

test('lift references come from source tags, with the aerialway reference preferred', () => {
  assert.equal(normalizeLift({
    id: 1, nodes: [1, 2], geometry: [{ lon: 0, lat: 0 }, { lon: 0.01, lat: 0 }],
    tags: { aerialway: 'gondola', name: 'Summit', ref: '7', 'aerialway:ref': ' G4 ' },
  }).ref, 'G4');
});
