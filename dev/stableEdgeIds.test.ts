import assert from 'node:assert/strict';
import { test } from 'node:test';
import { preserveEdgeIds } from '../pipeline/lib/stableEdgeIds.ts';
import type { GraphEdge } from '../src/types/domain.ts';

const edge: GraphEdge = {
  id: 'e12', kind: 'piste', from: 'n1', to: 'n2', srcWayId: 42, color: 'red',
  geometry: [{ lon: 10, lat: 46, ele: 1520 }, { lon: 10, lat: 46.001, ele: 1500 }],
  lengthM: 113, dropM: -20,
};

test('a refresh retains the physical segment, not the old sequence number', () => {
  const other = { ...edge, id: 'e12', srcWayId: 43 };
  const kept = { ...edge, id: 'e500', pisteRef: '73' };
  const next = preserveEdgeIds([other, kept], [edge]);
  assert.equal(next[1].id, edge.id);
  assert.notEqual(next[0].id, edge.id);
  assert.equal(preserveEdgeIds([kept, other], next)[1].id, next[0].id);
});

test('a split, an ambiguous match and a moved inferred link do not inherit old ids', () => {
  const [part] = preserveEdgeIds([{ ...edge, to: 'n3' }], [edge]);
  assert.notEqual(part.id, edge.id);
  const dupes = preserveEdgeIds([edge, { ...edge, id: 'e13' }], [edge]);
  assert.equal(new Set(dupes.map(e => e.id)).size, 2);
  assert(dupes.every(e => e.id !== edge.id));
  const inferred: GraphEdge = { ...edge, kind: 'connector', srcWayId: undefined, synthetic: true };
  const moved = { ...inferred, geometry: inferred.geometry.map(p => ({ ...p, lon: p.lon + 0.001 })) };
  assert.notEqual(preserveEdgeIds([moved], [inferred])[0].id, inferred.id);
});
