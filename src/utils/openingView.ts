import type { GraphEdge } from '../types/domain';

/** Below this, place pins are hidden and run names become unreadable. */
export const OPENING_MIN_ZOOM = 10.51;
const OPENING_MAX_ZOOM = 14;
const TILE_PX = 512;
const CELLS = 60;

export interface ViewportPadding { top: number; right: number; bottom: number; left: number }

const mercatorY = (lat: number) => {
  const s = Math.sin(lat * Math.PI / 180);
  return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI);
};
const latitude = (y: number) => 360 / Math.PI * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - 90;

/** The mapped lifts and pistes a resort opens on. App-made links and off-piste ground don't count. */
export function openingLines(edges: readonly GraphEdge[]): [number, number][][] {
  return edges.filter(edge => (edge.kind === 'piste' || edge.kind === 'lift') && !edge.synthetic && !edge.custom
    && !edge.offPiste && !edge.isDownload)
    .map(edge => edge.geometry.map(point => [point.lon, point.lat]));
}

/**
 * Frame the whole resort when that stays readable. A larger resort opens at the minimum zoom on the
 * window holding the most lift and piste length, because the centre of a ring-shaped area is empty.
 */
export function openingView(
  lines: readonly (readonly (readonly [number, number])[])[], width: number, height: number, padding: ViewportPadding,
): { center: [number, number]; zoom: number } | null {
  const w = width - padding.left - padding.right;
  const h = height - padding.top - padding.bottom;
  if (!(w > 0 && h > 0)) return null;
  const pieces: { x: number; y: number; length: number }[] = [];
  let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const line of lines) {
    for (let i = 0; i < line.length; i++) {
      const [x, y] = [line[i][0] / 360 + 0.5, mercatorY(line[i][1])];
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      if (!i) continue;
      const [px, py] = [line[i - 1][0] / 360 + 0.5, mercatorY(line[i - 1][1])];
      const length = Math.hypot(x - px, y - py);
      // A cable is one long segment; spread its length along it. 5e-6 is roughly 140 m in the Alps.
      const parts = Math.max(1, Math.ceil(length / 5e-6));
      for (let part = 0; part < parts; part++) {
        const t = (part + 0.5) / parts;
        pieces.push({ x: px + (x - px) * t, y: py + (y - py) * t, length: length / parts });
      }
    }
  }
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  if (!pieces.length || !(spanX > 0 && spanY > 0)) return null;
  const fit = Math.log2(Math.min(w / spanX, h / spanY) / TILE_PX);
  const zoom = Math.min(OPENING_MAX_ZOOM, Math.max(OPENING_MIN_ZOOM, fit));
  const scale = TILE_PX * 2 ** zoom;

  // Cumulative length grid, so every candidate window costs four lookups.
  const sums = Array.from({ length: CELLS + 1 }, () => new Float64Array(CELLS + 1));
  const cell = (value: number, min: number, span: number) => Math.min(CELLS - 1, Math.floor((value - min) / span * CELLS));
  for (const piece of pieces) sums[cell(piece.y, minY, spanY) + 1][cell(piece.x, minX, spanX) + 1] += piece.length;
  for (let row = 1; row <= CELLS; row++) for (let col = 1; col <= CELLS; col++) {
    sums[row][col] += sums[row - 1][col] + sums[row][col - 1] - sums[row - 1][col - 1];
  }
  const columns = Math.min(CELLS, Math.max(1, Math.floor(w / scale / spanX * CELLS + 1e-6)));
  const rows = Math.min(CELLS, Math.max(1, Math.floor(h / scale / spanY * CELLS + 1e-6)));
  let best = { length: -1, offCentre: Infinity, row: 0, col: 0 };
  for (let row = 0; row + rows <= CELLS; row++) for (let col = 0; col + columns <= CELLS; col++) {
    const length = sums[row + rows][col + columns] - sums[row][col + columns] - sums[row + rows][col] + sums[row][col];
    const offCentre = Math.hypot(row + rows / 2 - CELLS / 2, col + columns / 2 - CELLS / 2);
    const tied = Math.abs(length - best.length) <= best.length * 1e-9;
    if (tied ? offCentre < best.offCentre : length > best.length) best = { length, offCentre, row, col };
  }
  const x = minX + (best.col + columns / 2) / CELLS * spanX + (padding.right - padding.left) / 2 / scale;
  const y = minY + (best.row + rows / 2) / CELLS * spanY + (padding.bottom - padding.top) / 2 / scale;
  return { center: [(x - 0.5) * 360, latitude(y)], zoom };
}
