import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { splitWays, type RawWay } from '../pipeline/lib/overpass';
import type { GeoFeatureCollection } from '../src/data/resortData';
import type { ResortGraph } from '../src/types/domain';

test('construction tags exclude a piste even when its downhill tag is still present', () => {
  const make = (id: number, tags: Record<string, string>): RawWay => ({
    id, tags: { 'piste:type': 'downhill', ...tags }, nodes: [1, 2],
    geometry: [{ lon: 10, lat: 46 }, { lon: 10, lat: 46.001 }],
  });
  const { pistes } = splitWays([
    make(1, { name: 'Plaza', 'construction:piste:type': 'downhill' }),
    make(2, { construction: 'yes' }),
    make(3, { highway: 'construction' }),
    make(4, { construction: 'no', 'construction:piste:type': 'no' }),
    make(5, { highway: 'track' }),
  ]);
  assert.deepEqual(pistes.map(piste => piste.id), [4, 5]);
});

test('Madonna does not display or route through unfinished Plaza piste 120', () => {
  const dir = new URL('../public/resorts/madonna-di-campiglio/', import.meta.url);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const geo: GeoFeatureCollection = JSON.parse(readFileSync(new URL('geo.json', dir), 'utf8'));
  assert(!graph.edges.some(e => e.srcWayId === 1561504846 || e.pisteRef === '120'));
  assert(!geo.features.some(({ properties: p }) =>
    p.kind !== 'lift' && (p.ref === '120' || p.name === 'Plaza')));
  assert(graph.edges.some(e => e.kind === 'lift' && e.liftWayId === 223679396));
});
