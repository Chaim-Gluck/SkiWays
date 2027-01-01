import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { applyOverrides } from '../pipeline/lib/overrides';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { planRoutes } from '../src/routing/plan';
import type { GraphEdge, GraphNode, ResortGraph } from '../src/types/domain';

const shipped = JSON.parse(readFileSync(new URL('../public/resorts/cervinia-zermatt/graph.json', import.meta.url), 'utf8')) as ResortGraph;
const named = (name: string) => shipped.points.find(point => point.name.startsWith(name))!.nodeId;
const plan = (from: string, to: string) => planRoutes(shipped, {
  resortId: shipped.resortId, fromNodeId: from, toNodeId: to, timing: { mode: 'now' },
  prefs: { ...DEFAULT_PREFERENCES, maxDifficulty: 'red', routeType: 'fastest' },
}, new Date('2027-01-01T10:00:00Z')).routes;

test('Zermatt and Cervinia can be reached from each other', () => {
  const zermatt = named('Matterhorn Express (bottom)'), cervinia = named('Cretaz (bottom)');
  assert(plan(zermatt, cervinia).length, 'Zermatt to Cervinia');
  assert(plan(cervinia, zermatt).length, 'Cervinia to Zermatt');
});

test('the Klein Matterhorn tunnel can be walked both ways between the lifts and the glacier', () => {
  const glacier = named('85 Matterhorn Glacier Paradise (top)');
  for (const station of ['Trockener Steg - Klein Matterhorn Glacier Ride (top)', 'Matterhorn Glacier Ride II (top)', 'Trockener Steg - Matterhorn glacier paradise (top)']) {
    for (const [from, to] of [[named(station), 'n253338732'], ['n253338732', named(station)]]) {
      assert(plan(from, to)[0]?.stats.totalDurationS < 15 * 60, `${station} ${from} ${to}`);
    }
  }
  assert(glacier);
});

test('a near-level piste that a height correction turns around keeps a way back', () => {
  const node = (id: string, lon: number, ele: number): GraphNode => ({ id, kind: 'junction', point: { lon, lat: 46, ele } });
  const nodes = [node('a', 10, 1500), node('b', 10.002, 1480)];
  const piste: GraphEdge = { id: 'p', from: 'a', to: 'b', kind: 'piste', color: 'blue', geometry: nodes.map(item => item.point), lengthM: 155, dropM: -20 };
  const graph: ResortGraph = { resortId: 'fixture', generatedAt: '', nodes, edges: [piste], points: [], warnings: [] };
  const directions = (ele: number) => applyOverrides(graph, { setNodeElevation: [{ node: 'a', ele }] }).edges.map(edge => `${edge.from}>${edge.to} ${edge.kind}`).sort();
  assert.deepEqual(directions(1477), ['a>b connector', 'b>a piste']);
  assert.deepEqual(directions(1483), ['a>b piste', 'b>a connector']);
  assert.deepEqual(directions(1440), ['b>a piste'], 'a real slope stays one-way');
});
