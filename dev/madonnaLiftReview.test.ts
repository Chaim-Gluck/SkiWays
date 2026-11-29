import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { MADONNA_LIFT_REVIEW } from '../src/dev/madonnaLiftReview.ts';
import { resolveReviewedFeature } from '../src/dev/reviewedFeatures.ts';
import type { ResortGraph } from '../src/types/domain.ts';

const shipped: ResortGraph = JSON.parse(readFileSync(
  new URL('../public/resorts/madonna-di-campiglio/graph.json', import.meta.url), 'utf8',
));
const nodes = new Map(shipped.nodes.map(node => [node.id, node]));
const fevri = MADONNA_LIFT_REVIEW.find(mapping => mapping.sourceId === 'madonna:lift:2229')!;

test('Fevri ref 38 resolves only to the reviewed Spinale II chairlift', () => {
  assert.deepEqual(fevri.rows, [
    { sourceId: '2229', kind: 'lift', area: 'madonna', ref: '38', name: 'Fevri', sourceType: 'Seggiovia' },
  ]);
  const resolved = resolveReviewedFeature(fevri.feature, shipped, nodes);
  assert.deepEqual(resolved?.map(edge => [edge.liftName, edge.liftType, edge.from, edge.to, edge.isDownload]), [
    ['Spinale II', 'chair_lift', 'n1797680336', 'n1797680333', false],
  ]);
});

test('Fevri review rejects a relocated station even with the same lift name and node id', () => {
  const changed: ResortGraph = {
    ...shipped,
    nodes: shipped.nodes.map(node => node.id === 'n1797680333'
      ? { ...node, point: { ...node.point, lat: node.point.lat + 0.0002 } }
      : node),
    edges: shipped.edges.map(edge => edge.liftName === 'Spinale II'
      ? { ...edge, geometry: edge.geometry.map((point, index) => index === edge.geometry.length - 1
        ? { ...point, lat: point.lat + 0.0002 } : point) }
      : edge),
  };
  assert.equal(resolveReviewedFeature(fevri.feature, changed, new Map(changed.nodes.map(node => [node.id, node]))), null);
});
