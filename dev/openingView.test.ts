import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { RESORTS } from '../src/config/resorts';
import type { ResortGraph } from '../src/types/domain';
import { OPENING_MIN_ZOOM, openingLines, openingView } from '../src/utils/openingView';

const SIZE = { width: 390, height: 640 };
const PADDING = { top: 16, right: 16, bottom: 80, left: 16 };

/** Independent check: share of line vertices inside the unobstructed part of the map. */
function shareVisible(lines: [number, number][][], center: [number, number], zoom: number) {
  const scale = 512 * 2 ** zoom;
  const y = (lat: number) => -Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / (2 * Math.PI);
  const points = lines.flat();
  return points.filter(([lon, lat]) => {
    const px = (lon - center[0]) / 360 * scale + SIZE.width / 2;
    const py = (y(lat) - y(center[1])) * scale + SIZE.height / 2;
    return px >= PADDING.left - 1 && px <= SIZE.width - PADDING.right + 1
      && py >= PADDING.top - 1 && py <= SIZE.height - PADDING.bottom + 1;
  }).length / points.length;
}

test('every resort opens on a phone with most of its terrain in view at a readable zoom', () => {
  for (const resort of RESORTS) {
    const graph: ResortGraph = JSON.parse(readFileSync(new URL(`../public/resorts/${resort.id}/graph.json`, import.meta.url), 'utf8'));
    const lines = openingLines(graph.edges);
    const view = openingView(lines, SIZE.width, SIZE.height, PADDING);
    assert(view, resort.id);
    assert(view.zoom >= OPENING_MIN_ZOOM && view.zoom <= 14, resort.id);
    const share = shareVisible(lines, view.center, view.zoom);
    assert(share >= (view.zoom > OPENING_MIN_ZOOM ? 0.999 : 0.55), `${resort.id} ${share}`);
  }
});

test('a ring too large to fit opens on its busiest side, not its empty centre', () => {
  const west: [number, number][][] = Array.from({ length: 6 }, (_, i) => [[11.0, 46.4 + i * 0.01], [11.05, 46.4 + i * 0.01]]);
  const view = openingView([...west, [[11.9, 46.4], [11.95, 46.4]]], SIZE.width, SIZE.height, PADDING);
  assert(view && view.zoom === OPENING_MIN_ZOOM);
  assert(Math.abs(view.center[0] - 11.05) < 0.1);
});

test('no framing is offered without terrain or room to draw it', () => {
  assert.equal(openingView([], SIZE.width, SIZE.height, PADDING), null);
  assert.equal(openingView([[[11, 46], [11.1, 46.1]]], 20, 20, PADDING), null);
});