import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ResortGraph } from '../src/types/domain';
import { resortStats } from '../src/utils/resortStats';

const graph: ResortGraph = JSON.parse(readFileSync(
  new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8',
));

test('Madonna stats distinguish mapped skiable endpoints from lift-only terrain', () => {
  const stats = resortStats(graph);
  assert.equal(stats.runCount, 106);
  assert.equal(stats.liftCount, 60);
  assert.equal((stats.pisteM / 1000).toFixed(1), '122.7');
  assert.equal(stats.highEle - stats.lowEle, 1713);
  assert(stats.highest && stats.lowest);
  const { highest, lowest } = stats;
  assert.deepEqual([highest.nodeId, highest.meters, highest.name, highest.kind, highest.offPiste],
    ['n529913577', 2503, 'Grostè', 'liftTop', false]);
  assert.deepEqual([lowest.nodeId, lowest.meters, lowest.name, lowest.kind, lowest.offPiste],
    ['n14499196635', 790, 'Antica discesa a valle Pinzolo', 'pisteBottom', true]);
  for (const point of [highest, lowest]) {
    const node = graph.nodes.find(item => item.id === point.nodeId);
    assert(node);
    assert.deepEqual([point.lon, point.lat], [node.point.lon, node.point.lat]);
  }
});

test('the range is unavailable when there is only lift terrain', () => {
  const stats = resortStats({ ...graph, edges: graph.edges.filter(edge => edge.kind === 'lift') });
  assert(stats.liftCount > 0);
  assert.equal(stats.highest, null);
  assert.equal(stats.lowest, null);
});
