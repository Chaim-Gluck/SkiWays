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
  assert.deepEqual(splitWays([make(1, { 'construction:piste:type': 'downhill' }), make(2, { construction: 'yes' })], new Set([1])).pistes.map(piste => piste.id), [1]);
});

test('Plaza (120) is reviewed as open: it leaves Brenta and ends at the Plaza gondola station', () => {
  const dir = new URL('../public/resorts/madonna-di-campiglio/', import.meta.url);
  const graph: ResortGraph = JSON.parse(readFileSync(new URL('graph.json', dir), 'utf8'));
  const geo: GeoFeatureCollection = JSON.parse(readFileSync(new URL('geo.json', dir), 'utf8'));
  const plaza = graph.edges.filter(e => e.pisteRef === '120');
  assert.deepEqual(plaza.map(e => [e.srcWayId, e.kind, e.color]), [[1561504846, 'piste', 'black']]);
  // The operator publishes a 573 m drop.
  assert(Math.abs(plaza[0].dropM + 573) < 15, String(plaza[0].dropM));
  assert(graph.edges.some(e => e.pisteRef === '112' && e.to === plaza[0].from));
  const station = graph.edges.find(e => e.kind === 'lift' && e.liftWayId === 223679396 && !e.isDownload)!.from;
  assert(graph.edges.some(e => e.from === plaza[0].to && e.to === station));
  assert(geo.features.some(({ properties: p }) => p.ref === '120' && p.name === 'Plaza'));
});
