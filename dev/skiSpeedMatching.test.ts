import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { LivePosition } from '../src/hooks/useLiveLocation';
import { SkiSpeedMatcher } from '../src/routing/skiSpeedMatching';
import type { GeoPoint, GraphEdge } from '../src/types/domain';

const point = (x: number, y: number): GeoPoint => ({
  lon: 10 + x / 77_300, lat: 46 - y / 111_320, ele: 2000 - y / 4,
});
const edge = (from: string, to: string, geometry: GeoPoint[], props: Partial<GraphEdge> = {}): GraphEdge => ({
  id: `${from}-${to}`, from, to, geometry, kind: 'piste', color: 'red', lengthM: 100, dropM: -25, ...props,
});
const fix = (x: number, y: number, second: number, props: Partial<LivePosition> = {}): LivePosition => {
  const { lon, lat } = point(x, y);
  return { lon, lat, ts: second * 1000, speed: 10, heading: 180, accuracy: 5, ...props };
};
const samples = (matcher: SkiSpeedMatcher, readings: LivePosition[]) => readings.map(p => matcher.sample(p, p.ts));

test('samples actual piste colors without a route, including a black detour and return to red', () => {
  const matcher = new SkiSpeedMatcher([
    edge('top', 'fork', [point(0, 0), point(0, 100)]),
    edge('fork', 'merge', [point(0, 100), point(0, 200)]),
    edge('fork', 'merge', [point(0, 100), point(38, 132), point(38, 165), point(0, 200)], { id: 'black', color: 'black' }),
    edge('merge', 'base', [point(0, 200), point(0, 300)]),
  ]);
  assert.deepEqual(samples(matcher, [
    fix(0, 50, 1), fix(0, 65, 2), fix(0, 80, 3), fix(2, 101, 4),
    fix(38, 132, 7), fix(39, 144, 8), fix(37, 162, 9), fix(3, 198, 12),
    fix(0, 218, 14), fix(0, 232, 15), fix(0, 248, 16),
  ]), [null, null, 'red', null, null, null, 'black', null, null, null, 'red']);
});

test('connected fragments and slower progress can still build confidence', () => {
  const matcher = new SkiSpeedMatcher([
    edge('top', 'split', [point(0, 0), point(0, 30)]),
    edge('split', 'base', [point(0, 30), point(0, 100)]),
  ]);
  const result = samples(matcher, [22, 24, 26, 28, 30, 32, 34].map((y, i) => fix(0, y, i + 1, { speed: 2 })));
  assert.deepEqual(result.slice(0, 4), [null, null, null, null]);
  assert.equal(result.at(-1), 'red');
});

test('nearby distinct colors, lifts and off-piste matches do not contribute samples', () => {
  const red = edge('top', 'base', [point(0, 0), point(0, 100)]);
  const incident = [
    { color: 'black' },
    { kind: 'lift', color: undefined },
    { kind: 'lift', color: undefined, isDownload: true },
    { color: 'black', offPiste: true },
    { color: 'unknown' },
  ] satisfies Partial<GraphEdge>[];
  for (const props of incident) {
    const parallel = edge('other-top', 'other-base', [point(8, 0), point(8, 100)], props);
    const matcher = new SkiSpeedMatcher([red, parallel]);
    assert.deepEqual(samples(matcher, [fix(4, 20, 1), fix(4, 35, 2), fix(4, 50, 3)]), [null, null, null]);
  }
});

test('stationary, uphill, low-accuracy and unsupported terrain are not sampled', () => {
  const line = [point(0, 0), point(0, 100)];
  const matcher = new SkiSpeedMatcher([edge('top', 'base', line)]);
  assert.deepEqual(samples(matcher, [
    fix(0, 20, 1), fix(0, 20, 2), fix(0, 20, 3), fix(0, 85, 10),
    fix(0, 70, 11), fix(0, 55, 12), fix(0, 60, 13, { accuracy: 30 }), fix(0, 75, 14),
  ]), Array(8).fill(null));
  for (const props of [{ kind: 'connector' }, { area: true }, { custom: true }, { synthetic: true }, { skeletonArm: true }] satisfies Partial<GraphEdge>[]) {
    assert.deepEqual(samples(new SkiSpeedMatcher([edge('top', 'base', line, props)]), [
      fix(0, 20, 1), fix(0, 35, 2), fix(0, 50, 3),
    ]), [null, null, null]);
  }
});

test('ignores repeated timestamps and rebuilds confidence after a pause or stale fix', () => {
  const matcher = new SkiSpeedMatcher([edge('top', 'base', [point(0, 0), point(0, 200)])]);
  assert.deepEqual(samples(matcher, [fix(0, 10, 1), fix(0, 20, 2), fix(0, 30, 3), fix(0, 30, 3)]),
    [null, null, 'red', null]);
  matcher.reset();
  assert.deepEqual(samples(matcher, [fix(0, 40, 4), fix(0, 50, 5)]), [null, null]);
  assert.equal(matcher.sample(fix(0, 60, 6), 12_000), null);
  assert.deepEqual(samples(matcher, [fix(0, 70, 12), fix(0, 80, 13), fix(0, 90, 14), fix(0, 100, 22)]),
    [null, null, 'red', null]);
});
