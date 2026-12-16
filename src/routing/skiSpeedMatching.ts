import { isSpeedColor, type SpeedColor } from '../config/speedModel';
import type { LivePosition } from '../hooks/useLiveLocation';
import type { GraphEdge } from '../types/domain';
import { haversineM, projectOnPolyline } from '../utils/geo';

const MAX_ACCURACY_M = 20;
const MAX_FIX_AGE_MS = 5_000;
const MAX_GAP_MS = 6_000;
const CONFIRM_WINDOW_MS = 12_000;
const MAX_SPEED_MPS = 35;

interface IndexedEdge {
  edge: GraphEdge;
  color: SpeedColor | null;
  offsets: number[];
  minLon: number;
  minLat: number;
  maxLon: number;
  maxLat: number;
}

interface Match {
  line: IndexedEdge;
  color: SpeedColor;
  alongM: number;
  distanceM: number;
}

interface Reading {
  match: Match;
  ts: number;
  accuracy: number;
  progressM: number;
}

function indexEdge(edge: GraphEdge): IndexedEdge[] {
  if ((edge.kind !== 'piste' && edge.kind !== 'lift') || edge.geometry.length < 2
    || edge.synthetic || edge.custom || edge.area || edge.skeletonArm) return [];
  const color = edge.kind === 'piste' && !edge.offPiste && isSpeedColor(edge.color) ? edge.color : null;
  let minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  const offsets = [0];
  for (const [i, p] of edge.geometry.entries()) {
    minLon = Math.min(minLon, p.lon);
    minLat = Math.min(minLat, p.lat);
    maxLon = Math.max(maxLon, p.lon);
    maxLat = Math.max(maxLat, p.lat);
    if (color && i > 0) offsets.push(offsets[i - 1] + haversineM(edge.geometry[i - 1], p));
  }
  return [{ edge, color, offsets, minLon, minLat, maxLon, maxLat }];
}

/** Classifies foreground speed samples against resort geometry, independent of route planning. */
export class SkiSpeedMatcher {
  private readonly lines: IndexedEdge[];
  private recent: Reading[] = [];
  private lastTs = -Infinity;

  constructor(edges: readonly GraphEdge[]) {
    this.lines = edges.flatMap(indexEdge);
  }

  reset() {
    this.recent = [];
  }

  private match(fix: LivePosition): Match | null {
    const radiusM = Math.max(12, fix.accuracy + 5);
    const ambiguityM = Math.max(8, fix.accuracy);
    const searchM = radiusM + ambiguityM;
    const latPad = searchM / 111_320;
    const lonPad = latPad / Math.cos(fix.lat * Math.PI / 180);
    const nearest = new Map<SpeedColor | null, number>();
    let best: Match | null = null;
    for (const line of this.lines) {
      if (line.maxLon < fix.lon - lonPad || line.minLon > fix.lon + lonPad
        || line.maxLat < fix.lat - latPad || line.minLat > fix.lat + latPad) continue;
      const { dist, segIdx, t } = projectOnPolyline({ lon: fix.lon, lat: fix.lat, ele: null }, line.edge.geometry);
      if (dist > searchM) continue;
      const { color, offsets } = line;
      if (dist < (nearest.get(color) ?? Infinity)) nearest.set(color, dist);
      if (color && dist <= radiusM && (!best || dist < best.distanceM)) {
        const alongM = offsets[segIdx - 1] + t * (offsets[segIdx] - offsets[segIdx - 1]);
        best = { line, color, alongM, distanceM: dist };
      }
    }
    if (!best) return null;
    for (const [color, distanceM] of nearest) {
      // Lifts and unrated/off-piste ways can make a fix ambiguous but never supply a sample.
      if (color !== best.color && distanceM <= best.distanceM + ambiguityM) return null;
    }
    return best;
  }

  sample(fix: LivePosition, now: number): SpeedColor | null {
    if (!Number.isFinite(fix.ts) || fix.ts > now || now - fix.ts > MAX_FIX_AGE_MS) {
      this.reset();
      return null;
    }
    if (fix.ts <= this.lastTs) return null;
    this.lastTs = fix.ts;
    if (!(fix.accuracy > 0 && fix.accuracy <= MAX_ACCURACY_M
      && Math.abs(fix.lat) < 90 && Math.abs(fix.lon) <= 180
      && fix.speed != null && fix.speed >= 0.8 && fix.speed <= MAX_SPEED_MPS)) {
      this.reset();
      return null;
    }
    const match = this.match(fix);
    if (!match) {
      this.reset();
      return null;
    }
    let progressM = 0;
    const last = this.recent.at(-1);
    if (last && last.match.color === match.color && fix.ts - last.ts <= MAX_GAP_MS) {
      const previous = last.match;
      const delta = previous.line === match.line ? match.alongM - previous.alongM
        : previous.line.edge.to === match.line.edge.from
          ? previous.line.offsets.at(-1)! - previous.alongM + match.alongM
          : Infinity;
      const plausibleMax = MAX_SPEED_MPS * ((fix.ts - last.ts) / 1000) + last.accuracy + fix.accuracy;
      if (delta >= -Math.min(8, Math.max(4, fix.accuracy)) && delta <= plausibleMax) {
        progressM = last.progressM + delta;
      } else {
        this.reset();
      }
    } else {
      this.reset();
    }
    const reading = { match, ts: fix.ts, accuracy: fix.accuracy, progressM };
    this.recent = this.recent.filter(item => fix.ts - item.ts <= CONFIRM_WINDOW_MS);
    this.recent.push(reading);
    const first = this.recent[0];
    return this.recent.length >= 3 && progressM - first.progressM >= Math.max(8, first.accuracy, fix.accuracy)
      ? match.color : null;
  }
}
