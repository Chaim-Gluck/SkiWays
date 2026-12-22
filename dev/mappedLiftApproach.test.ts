import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { preserveMappedLiftApproaches } from '../pipeline/lib/mappedLiftApproach';
import { normalizePiste } from '../pipeline/lib/normalize';
import { loadOverrides } from '../pipeline/lib/overrides';
import { DEFAULT_PREFERENCES } from '../src/config/defaults';
import { DEFAULT_GRAPH_CONSTANTS as constants } from '../src/config/graphConstants';
import { routeForEdges } from '../src/routing/plan';
import type { ResortGraph } from '../src/types/domain';

const shipped: ResortGraph = JSON.parse(readFileSync(
  new URL('../public/resorts/sella-ronda/graph.json', import.meta.url), 'utf8',
));
const review = loadOverrides('sella-ronda', fileURLToPath(new URL('../pipeline/overrides/', import.meta.url)))
  ?.reviewedLiftApproaches;
assert(review);
const source = normalizePiste({
  id: 135176800, tags: { 'piste:type': 'downhill', 'piste:difficulty': 'intermediate', ref: '1' },
  nodes: [263479375, 10744103149, 263479376],
  geometry: [
    { lat: 46.4824079, lon: 11.8009915 },
    { lat: 46.482407, lon: 11.8012053 },
    { lat: 46.4822893, lon: 11.8014343 },
  ],
});
const lift = shipped.edges.find(edge => edge.kind === 'lift' && !edge.isDownload
  && edge.from === 'n263479376' && edge.to === 'n263479377');
assert(lift);
const input = { ...shipped, edges: shipped.edges.filter(edge => !edge.id.startsWith('mapped-lift-approach:'))
  .map(edge => edge.id === lift.id ? { ...edge, liftWayId: 24310198 } : edge) };

test('the mapped tail leads to the exact Sass Becè lift without an inferred link', () => {
  const result = preserveMappedLiftApproaches(input, [source], review, constants);
  assert.deepEqual(result.review, []);
  assert.equal(result.added.length, 2);
  assert.equal(result.added[0].from, 'n263479375');
  assert.equal(result.added.at(-1)?.to, lift.from);
  assert(result.added.every(edge => !edge.synthetic && edge.srcWayId === source.wayId && edge.color === 'red'));
  const prefs = { ...DEFAULT_PREFERENCES, maxDifficulty: 'red' as const, avoidSyntheticBridges: true };
  assert(routeForEdges(result.graph, prefs, result.added));
  assert.equal(routeForEdges(result.graph, { ...prefs, maxDifficulty: 'blue' }, result.added), null);
  assert.equal(routeForEdges(result.graph, prefs, result.added, 'closed', [`piste:1~Sass Becè`]), null);
  assert.equal(preserveMappedLiftApproaches(result.graph, [source], review, constants).graph, result.graph);
});

test('a different lift, a missing mapped fragment, and an excessive rise all fail closed', () => {
  for (const graph of [
    { ...input, edges: input.edges.map(e => e.id === lift.id ? { ...e, liftWayId: undefined } : e) },
    { ...input, edges: input.edges.filter(e => e.id !== 'e4306') },
    { ...input, edges: input.edges.map(e => e.id === 'e4305' ? { ...e, dropM: -9 } : e) },
  ]) {
    const result = preserveMappedLiftApproaches(graph, [source], review, constants);
    assert.equal(result.graph, graph);
    assert.equal(result.review.length, 1);
  }
});
