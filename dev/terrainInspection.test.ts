import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import type { GraphEdge, ResortGraph } from '../src/types/domain';
import { fmtDuration, fmtDurationWithSeconds, fmtRoughDuration } from '../src/utils/format';
import { routeDirectionLines } from '../src/utils/routeDirection';
import {
  avoidedTerrainLabels, terrainCandidates, terrainHits, terrainMetrics, terrainName, type TerrainTap,
} from '../src/utils/terrainInspection';
import { normalizeLift } from '../pipeline/lib/normalize';
import { applyLiftRideTimes, loadOverrides } from '../pipeline/lib/overrides';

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
  assert.deepEqual([10, 90, 215, 240].map(fmtRoughDuration), ['~30\u00a0sec', '~1\u00a0min 30\u00a0sec', '~3\u00a0min 30\u00a0sec', '~4\u00a0min']);
});

test('a mid-piste or mid-lift tap selects the mapped feature without treating crossing lines as one', () => {
  const hits = [{ kind: 'piste', name: 'Meadow', ref: '18' }, { kind: 'lift', name: 'Summit' }] as const;
  const edges = [upper, lower, lift, { ...lift, id: '4', isDownload: true }];
  const crossing = terrainCandidates(edges, tap([...hits], 50, 0));
  assert.deepEqual(crossing.map(item => item.key), ['piste:18~Meadow', 'lift:Summit']);
  assert.deepEqual(crossing[0].edges, [upper, lower]);
  assert.deepEqual(crossing[0].line, [upper, lower]);
  assert.deepEqual(terrainMetrics(crossing[0]), { colors: [], branches: false, lengthM: 240, start: 2000, finish: 1900, ride: undefined });
  assert.deepEqual(terrainMetrics(crossing[1]).ride, { seconds: 360, estimated: false });
  assert.deepEqual(terrainMetrics({ ...crossing[1], line: [{ ...lift, rideSeconds: undefined, liftType: 'chair_lift', lengthM: 430 }] }).ride, { seconds: 100, estimated: true });
  assert.equal(terrainName(lift), 'G4 · Summit');
  assert.equal(terrainName({ ...lift, liftName: 'G4' }), 'G4');
  assert.deepEqual(terrainCandidates(edges, tap([hits[0]], 50, 14)), []);
  assert.deepEqual(terrainCandidates(edges, tap([], 50, 0)), []);
});

test('a piste that splits is measured along one way through the tap, and the rest are branches', () => {
  const left = edge('5', 'b', 'f', [0.001, 0], [0.002, 0.001], { color: 'red', lengthM: 500 });
  const top = { ...upper, color: 'black' as const }, right = { ...lower, color: 'black' as const };
  const hit = [{ kind: 'piste', name: 'Meadow', ref: '18' }] as const;
  const [fromTop] = terrainCandidates([top, right, left], tap([...hit], 50, 0));
  assert.deepEqual(fromTop.line.map(item => item.id), ['1', '2'], 'stays on the tapped colour, not the longer branch');
  assert.deepEqual([terrainMetrics(fromTop).colors, terrainMetrics(fromTop).branches], [['black'], true]);
  const [fromBranch] = terrainCandidates([top, right, left], tap([...hit], 150, 50));
  assert.deepEqual(fromBranch.line.map(item => item.id), ['1', '5']);
  assert.deepEqual(terrainMetrics(fromBranch).colors, ['black', 'red']);
  assert.equal(terrainMetrics(fromBranch).lengthM, 620);
  const far = edge('9', 'x', 'y', [0.01, 0], [0.02, 0]);
  const [apart] = terrainCandidates([top, far], tap([...hit], 50, 0));
  assert.deepEqual(apart.line, [top], 'unconnected pieces are never joined');
});

test('the Jean Blanc and Greppon Blanc cards describe the whole way down through the tapped piece', () => {
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('../public/resorts/verbier-4vallees/graph.json', import.meta.url), 'utf8'));
  const card = (id: string) => {
    const tapped = graph.edges.find(item => item.id === id)!;
    const [a, b] = tapped.geometry.slice(Math.floor(tapped.geometry.length / 2) - 1);
    const at = { lon: (a.lon + b.lon) / 2, lat: (a.lat + b.lat) / 2 };
    const [selection] = terrainCandidates(graph.edges, {
      hits: [{ kind: 'piste', name: tapped.pisteName, ref: tapped.pisteRef }], point: at, pixel: { x: 0, y: 0 },
      project: point => ({ x: (point.lon - at.lon) * 1e6, y: (point.lat - at.lat) * 1e6 }),
    });
    assert.equal(selection.edge.id, id);
    const { lengthM, start, finish, colors, branches } = terrainMetrics(selection);
    return [Math.round(lengthM), Math.round(start! - finish!), colors, branches];
  };
  assert.deepEqual(card('e898'), [1884, 162, ['red'], true]);
  assert.deepEqual(card('e978'), [1320, 162, ['red'], true]);
  const [length, descent, colors, branches] = card('bi0');
  assert.deepEqual([colors, branches], [['black'], true]);
  assert(Number(length) > 1400 && Number(length) < 1480 && Number(descent) > 430, String([length, descent]));
  assert.deepEqual(card('e147')[2], ['black', 'red']);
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

test('only mapped pistes and lifts answer a tap', () => {
  assert.deepEqual(terrainHits([
    { properties: { kind: 'piste', name: 'Azzurra', ref: '2' } }, { properties: { kind: 'lift', name: '', ref: null } },
    { properties: { kind: 'piste', synthetic: true } }, { properties: { kind: 'lift', custom: true } },
    { properties: { kind: 'connector', name: 'Azzurra' } }, { properties: null },
  ]), [{ kind: 'piste', name: 'Azzurra', ref: '2' }, { kind: 'lift', name: undefined, ref: undefined }]);
});

test('Mount Hermon ships the timed rides, and a time covers the whole lift', () => {
  const graph = JSON.parse(readFileSync(new URL('../public/resorts/mount-hermon/graph.json', import.meta.url), 'utf8')) as ResortGraph;
  const times = loadOverrides('mount-hermon', 'pipeline/overrides')!.liftRideTimes!;
  const lifts = graph.edges.filter(item => item.kind === 'lift');
  assert.equal(times.length, lifts.length);
  for (const time of times) {
    const shipped = lifts.filter(item => item.liftName === time.liftName);
    assert.deepEqual(shipped.map(item => [item.rideSeconds, !!item.rideEstimated]), [[time.seconds, !!time.estimated]], time.liftName);
  }
  const pieces = applyLiftRideTimes([{ ...lift, lengthM: 100 }, { ...lift, id: '4', lengthM: 300 }], [{ liftName: 'Summit', seconds: 400, why: '' }]);
  assert.deepEqual(pieces.map(item => item.rideSeconds), [100, 300]);
  assert.throws(() => applyLiftRideTimes([lift], [{ liftName: 'Gone', seconds: 1, why: '' }]), /Gone/);
});
