import assert from 'node:assert/strict';
import { test } from 'node:test';
import { joinLines } from '../src/utils/joinLines';

const piece = (key: string, ...lons: number[]) => ({ key, coords: lons.map(lon => [lon, 46] as [number, number]) });

test('pieces of one piste are joined end to end, and never across a fork or another piste', () => {
  const joined = joinLines([piece('49', 2, 3), piece('49', 1, 2), piece('49', 3, 4, 5), piece('50', 5, 6)]);
  assert.deepEqual(joined.map(line => [line.key, line.coords.map(([lon]) => lon)]), [['49', [1, 2, 3, 4, 5]], ['50', [5, 6]]]);
  assert.equal(joinLines([piece('a', 1, 2), piece('a', 2, 3), piece('a', 2, 4)]).length, 3);
});

test('a two-way piece is drawn once and a ring is kept whole', () => {
  assert.deepEqual(joinLines([piece('a', 1, 2), piece('a', 2, 1)]).length, 1);
  const ring = [[1, 1, 2, 2], [2, 2, 3, 1], [3, 1, 1, 1]].map(([a, b, c, d]) => ({ key: 'r', coords: [[a, b], [c, d]] as [number, number][] }));
  const [whole, ...rest] = joinLines(ring);
  assert.equal(rest.length, 0);
  assert.equal(whole.coords.length, 4);
  assert.deepEqual(joinLines([piece('a', 1)]), []);
});
