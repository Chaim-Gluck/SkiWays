import type { GraphConstants } from '../../src/config/graphConstants';
import type { GraphEdge, ResortGraph } from '../../src/types/domain';
import { haversineM } from '../../src/utils/geo';
import type { RawWay } from './overpass';
import { stationConnectivity } from './stationAccess';

export interface ReviewedPisteJunction {
  wayId: number;
  fromOsmNode: number;
  toOsmNode: number;
  /** Source vertex used by the fragment, when the graph endpoint is a merged junction. */
  sourceEndOsmNode?: number;
  /** Exact [lon, lat] vertices in a skier-confirmed direction, when OSM tags do not settle it. */
  fieldReviewedLine?: [number, number][];
  overlappingWayIds: number[];
  shortcutOsmNodes: number[];
  /** Include an interior split immediately downstream of a reviewed piste entrance. */
  shortcutPisteEntry?: { fromOsmNode: number; wayId: number };
  why: string;
}

const isMapped = (e: GraphEdge) => e.kind !== 'lift' && !e.synthetic && !e.custom
  && !e.area && !e.offPiste && !e.spineDuplicate && !e.skeletonArm;

/** Restore a short reviewed one-way fragment and drop the shortcuts it supersedes, atomically. */
export function preserveMappedPisteJunctions(
  graph: ResortGraph, ways: readonly RawWay[], entries: readonly ReviewedPisteJunction[], c: GraphConstants,
) {
  let result = graph;
  const applied: { wayId: number; from: string; to: string; removed: number }[] = [];
  const review: string[] = [];
  for (const entry of entries) {
    const { wayId, fromOsmNode, toOsmNode, sourceEndOsmNode = toOsmNode, fieldReviewedLine } = entry;
    const from = `n${fromOsmNode}`, to = `n${toOsmNode}`;
    const warn = (why: string) => review.push(`w${wayId} ${from} -> ${to}: ${why}`);
    const way = ways.find(w => w.id === wayId);
    const tags = way?.tags;
    const first = way?.nodes.indexOf(fromOsmNode) ?? -1, last = way?.nodes.indexOf(sourceEndOsmNode) ?? -1;
    const start = result.nodes.find(n => n.id === from), finish = result.nodes.find(n => n.id === to);
    if (!way || !tags || tags['piste:type'] !== 'downhill' || tags.area === 'yes'
      || (!fieldReviewedLine && ((tags['piste:oneway'] ?? tags.oneway) !== 'yes' || first > last))
      || first < 0 || last < 0 || first === last || !start || !finish || from === to) {
      warn('source no longer confirms the reviewed one-way fragment');
      continue;
    }
    const source = way.geometry.slice(Math.min(first, last), Math.max(first, last) + 1);
    if (first > last) source.reverse();
    if (source.length !== Math.abs(last - first) + 1 || (fieldReviewedLine &&
      (source.length !== fieldReviewedLine.length ||
        source.some((p, i) => p.lon !== fieldReviewedLine[i][0] || p.lat !== fieldReviewedLine[i][1])))) {
      warn('source geometry no longer matches the reviewed fragment');
      continue;
    }
    if (haversineM(start.point, { ...source[0], ele: null }) > c.Hmerge
      || haversineM(finish.point, { ...source.at(-1)!, ele: null }) > c.Hmerge) {
      warn('compiled junction no longer matches the source endpoints');
      continue;
    }
    const between = result.edges.filter(e => isMapped(e)
      && (e.from === from && e.to === to || e.from === to && e.to === from));
    const matches = (e: GraphEdge) => e.geometry.length === source.length && e.geometry.every((p, i) => {
      const q = source[e.from === from ? i : source.length - 1 - i];
      return p.lon === q.lon && p.lat === q.lat;
    });
    const own = between.filter(e => e.srcWayId === wayId);
    const forward = own.filter(e => e.from === from);
    const candidates = forward.length ? forward : own;
    const edge = candidates[0];
    const withinLimits = (candidate: GraphEdge) => candidate.lengthM > 0 && (fieldReviewedLine
      ? candidate.lengthM <= c.liftSkiOutRadius
        && (candidate.from === from ? candidate.dropM : -candidate.dropM) <= c.maxTraverseClimb
      : candidate.lengthM <= c.snapToLineRadius && Math.abs(candidate.dropM) <= c.maxTraverseClimb);
    if (candidates.length !== 1 || own.some(e => !matches(e)) || edge.color == null || edge.color === 'unknown'
      || !withinLimits(edge)) {
      warn('no unambiguous short compiled fragment on the source way');
      continue;
    }
    const parallels = between.filter(e => e !== edge
      && (e.srcWayId === wayId || entry.overlappingWayIds.some(id => id === e.srcWayId)));
    if (parallels.some(e => !matches(e))) {
      warn('a reviewed overlapping fragment no longer matches the source line');
      continue;
    }
    const duplicates = new Set(parallels.map(e => e.id));
    const corrected: GraphEdge = edge.from === from ? edge : {
      ...edge, from, to, geometry: [...edge.geometry].reverse(), dropM: -edge.dropM,
      gradient: edge.gradient == null ? undefined : -edge.gradient, taggedTwoWay: undefined,
    };
    const shortcutNodes = new Set(entry.shortcutOsmNodes.map(id => `n${id}`));
    const pisteEntry = entry.shortcutPisteEntry;
    if (pisteEntry) {
      const entrance = `n${pisteEntry.fromOsmNode}`;
      for (const e of result.edges) {
        if (e.from === entrance && e.srcWayId === pisteEntry.wayId && isMapped(e) && e.to.startsWith('sn')
          && result.edges.some(next => next.from === e.to && next.srcWayId === pisteEntry.wayId && isMapped(next))) {
          shortcutNodes.add(e.to);
        }
      }
    }
    const edges = result.edges.filter(e => !duplicates.has(e.id)
      && !(e.kind === 'connector' && e.synthetic && !e.custom && e.srcWayId == null
        && shortcutNodes.has(e.from) && shortcutNodes.has(e.to)))
      .map(e => e === edge ? corrected : e);
    if (corrected === edge && edges.length === result.edges.length) continue;
    const trial = { ...result, edges };
    const before = stationConnectivity(result), after = stationConnectivity(trial);
    if ([...before.fwd].some(id => !after.fwd.has(id)) || [...before.back].some(id => !after.back.has(id))) {
      warn('retracting the shortcuts would cut off lift access');
      continue;
    }
    applied.push({ wayId, from, to, removed: result.edges.length - edges.length });
    result = trial;
  }
  return { graph: result, applied, review };
}
