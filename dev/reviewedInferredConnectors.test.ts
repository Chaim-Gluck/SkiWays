import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { dropReviewedInferredConnectors } from '../pipeline/lib/stationAccess';
import type { GraphEdge, ResortGraph } from '../src/types/domain';

const readGraph = (id: string): ResortGraph =>
  JSON.parse(readFileSync(new URL(`../public/resorts/${id}/graph.json`, import.meta.url), 'utf8'));

test('reviewed removal is directional, synthetic-only, and preserves lift access', () => {
  const graph = readGraph('monterosa-ski');
  const from = 'n5331411025', to = 'n8488819826';
  const mapped = graph.edges.find(edge => edge.from === from && edge.to === to && edge.srcWayId === 87656320);
  assert(mapped);
  const inferred: GraphEdge = { ...mapped, id: 'inferred', synthetic: true, srcWayId: undefined };
  const reverse = { ...inferred, id: 'reverse', from: to, to: from, geometry: [...inferred.geometry].reverse() };
  const input = { ...graph, edges: [...graph.edges, inferred, reverse] };
  const rule = { from, to, why: 'fixture' };
  const trimmed = dropReviewedInferredConnectors(input, [rule]);
  assert.deepEqual(trimmed.dropped, [inferred]);
  assert.deepEqual(trimmed.graph.edges, [...graph.edges, reverse]);

  const lift = graph.edges.find(edge => edge.kind === 'lift' && edge.from === from);
  assert(lift);
  const required: ResortGraph = {
    ...graph, nodes: graph.nodes.filter(node => node.id === from || node.id === to),
    edges: [inferred, reverse],
  };
  const blocked = dropReviewedInferredConnectors(required, [rule]);
  assert.equal(blocked.kept, 1);
  assert.deepEqual(blocked.graph.edges, required.edges);
});

test('refreshed resorts omit the reviewed inferred shortcuts', () => {
  for (const [id, pairs] of [
    ['alpe-dhuez', [['n7475500693', 'n251673652'], ['n251673652', 'n251689735']]],
    ['monterosa-ski', [['n372779270', 'n373894130'], ['n5331411025', 'n752243178']]],
  ] as const) {
    const graph = readGraph(id);
    for (const [from, to] of pairs) {
      assert(graph.nodes.some(n => n.id === from) && graph.nodes.some(n => n.id === to));
      assert(!graph.edges.some(e => e.synthetic && e.from === from && e.to === to), `${id}: ${from} -> ${to}`);
    }
  }
});
