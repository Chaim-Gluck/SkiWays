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
  assert.equal(plaza.length, 2);
  assert(plaza.every(e => e.srcWayId === 1561504846 && e.kind === 'piste' && e.color === 'black'));
  const [upper, lower] = plaza[0].to === plaza[1].from ? plaza : [plaza[1], plaza[0]];
  assert.equal(upper.to, lower.from);
  // The operator publishes a 573 m drop over 1682 m.
  const drop = upper.dropM + lower.dropM;
  assert(Math.abs(drop + 573) < 15, String(drop));
  const flat = Math.sqrt((upper.lengthM + lower.lengthM) ** 2 - drop ** 2);
  assert(Math.abs(flat - 1682) < 60, String(flat));
  assert(graph.edges.some(e => e.pisteRef === '112' && e.to === upper.from));
  const lift = (way: number) => graph.edges.find(e => e.kind === 'lift' && e.liftWayId === way && !e.isDownload)!;
  assert(graph.edges.some(e => e.from === lower.to && e.to === lift(223679396).from));
  // Skiers leaving the gondola at Puza dai Fo can start here too, without a climb.
  const entrance = graph.edges.find(e => e.from === lift(242496883).to && e.to === lower.from);
  assert(entrance && entrance.lengthM < 50);
  const height = (id: string) => graph.nodes.find(n => n.id === id)!.point.ele!;
  assert(Math.abs(height(entrance.from) - height(entrance.to)) < 2);
  // Two bends: east of the gondola line for most of the way, then across it to the west.
  const [top, base] = [lift(242496883).geometry.at(-1)!, lift(242496883).geometry[0]];
  const side = lower.geometry.map(p => ((p.lon - top.lon) * (base.lat - top.lat) - (p.lat - top.lat) * (base.lon - top.lon)) * 77_000 * 111_000 / 1133);
  assert(Math.max(...side) > 250 && Math.min(...side) < -25, [Math.max(...side), Math.min(...side)].join());
  assert(geo.features.some(({ properties: p }) => p.ref === '120' && p.name === 'Plaza'));
});
