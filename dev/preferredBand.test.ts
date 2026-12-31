import assert from 'node:assert/strict';
import test from 'node:test';
import { preferredForMax } from '../src/utils/preferredBand';

test('raising the maximum adds the harder colours when the hardest allowed one was preferred', () => {
  assert.deepEqual(preferredForMax(['blue', 'red'], 'red', 'black'), ['blue', 'red', 'black']);
  assert.deepEqual(preferredForMax(['green', 'blue', 'red'], 'red', 'black'), ['green', 'blue', 'red', 'black']);
  assert.deepEqual(preferredForMax(['blue'], 'blue', 'black'), ['blue', 'red', 'black']);
});

test('an easier taste stays, and lowering the maximum drops what is above it', () => {
  assert.deepEqual(preferredForMax(['green', 'blue'], 'red', 'black'), ['green', 'blue']);
  assert.deepEqual(preferredForMax(['blue', 'red', 'black'], 'black', 'red'), ['blue', 'red']);
  assert.deepEqual(preferredForMax(['red', 'black'], 'black', 'blue'), ['blue']);
  assert.deepEqual(preferredForMax(['blue', 'red'], 'red', 'red'), ['blue', 'red']);
});
