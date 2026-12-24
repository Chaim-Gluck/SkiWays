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
  const baseFragment = input.edges.find(e => e.srcWayId === source.wayId && e.from === lift.from);
  assert(baseFragment);
  const startFragment = input.edges.find(e =>
    e.srcWayId === source.wayId && e.from === baseFragment.to && e.to === 'n263479375');
  assert(startFragment);
  for (const graph of [
    { ...input, edges: input.edges.map(e => e.id === lift.id ? { ...e, liftWayId: undefined } : e) },
    { ...input, edges: input.edges.filter(e => e !== startFragment) },
    { ...input, edges: input.edges.map(e => e === baseFragment ? { ...e, dropM: -9 } : e) },
  ]) {
    const result = preserveMappedLiftApproaches(graph, [source], review, constants);
    assert.equal(result.graph, graph);
    assert.equal(result.review.length, 1);
  }
});

test('Pegrà enters Sozzine only along the confirmed one-way mapped ski-in', () => {
  const graph: ResortGraph = JSON.parse(readFileSync(
    new URL('../public/resorts/passo-tonale/graph.json', import.meta.url), 'utf8',
  ));
  const review = loadOverrides('passo-tonale', fileURLToPath(new URL('../pipeline/overrides/', import.meta.url)))
    ?.reviewedLiftApproaches;
  assert(review?.length);
  const bridge = 'n1778043293', nearEnd = 'n496526570', base = 'n663551016';
  const way = graph.edges.filter(e => e.srcWayId === 206990317);
  assert.equal(way.length, 1);
  const [skiIn] = way;
  assert.equal(skiIn.from, bridge);
  assert.equal(skiIn.to, base);
  assert.equal(skiIn.color, 'red');
  assert(!skiIn.synthetic);
  assert(graph.edges.some(e => e.from === base && e.kind === 'lift' && e.liftWayId === 52057886 && !e.isDownload));
  const bridgeEdge = graph.edges.find(e => e.srcWayId === 166352059 && e.from === nearEnd && e.to === bridge);
  assert(bridgeEdge);
  assert(routeForEdges(graph, { ...DEFAULT_PREFERENCES, avoidSyntheticBridges: true }, [bridgeEdge, skiIn]));
  const isShortcut = (e: ResortGraph['edges'][number]) => e.synthetic
    && (e.from === base && [bridge, nearEnd].includes(e.to) || e.to === base && [bridge, nearEnd].includes(e.from));
  assert(!graph.edges.some(isShortcut));

  const source = normalizePiste({
    id: 206990317, tags: { incline: 'down', 'piste:type': 'downhill', 'piste:difficulty': 'intermediate' },
    nodes: [1778043293, 2710777664, 2710777660, 2171046735, 663551016],
    geometry: skiIn.geometry,
  });
  const reverse = { ...skiIn, id: 'reverse', from: base, to: bridge,
    geometry: [...skiIn.geometry].reverse(), dropM: -skiIn.dropM };
  const shortcut = { ...bridgeEdge, id: 'shortcut', from: base, to: nearEnd, synthetic: true, srcWayId: undefined };
  for (const edges of [[reverse, shortcut], [skiIn, reverse, shortcut]]) {
    const input = { ...graph, edges: [...graph.edges.filter(e => e !== skiIn), ...edges] };
    const result = preserveMappedLiftApproaches(input, [source], review, constants);
    assert.deepEqual(result.review, []);
    const resultWays = result.graph.edges.filter(e => e.srcWayId === 206990317);
    assert.equal(resultWays.length, 1);
    assert.equal(resultWays[0].from, bridge);
    assert.equal(resultWays[0].to, base);
    assert.deepEqual(resultWays[0].geometry, skiIn.geometry);
    assert(!result.graph.edges.some(isShortcut));
    assert.equal(preserveMappedLiftApproaches(result.graph, [source], review, constants).graph, result.graph);
  }
});
