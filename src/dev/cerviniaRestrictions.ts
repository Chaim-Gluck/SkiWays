import type { ResortGraph } from '../types/domain.ts';
import type { CerviniaPreview, PilotRow } from './cerviniaStatus.ts';
import {
  CERVINIA_REVIEWED_MAPPINGS, type CerviniaReviewedMapping,
} from './cerviniaReviewedMappings.ts';
import { resolveReviewedFeature } from './reviewedFeatures.ts';
import { ROME_TIME_ZONE, fetchedTimestamp, resolveWallTime, romeDayEnd, sameDay, wallAt } from './statusClock.ts';

export const CURRENT_STATUS_REFRESH_AFTER_MS = 20 * 60_000;
export const CERVINIA_SOURCE_TIME_ZONE = ROME_TIME_ZONE;

export type CerviniaEligibilityReason =
  | 'ready' | 'no-report' | 'no-graph' | 'invalid-time' | 'future-time' | 'forecast' | 'different-day';

export interface ReviewedCerviniaItem {
  /** Never inferred for this DEV-only source. */
  inferredPisteAccessEdgeIds?: undefined;
  sourceId: string;
  name: string;
  kind: 'lift' | 'piste';
  edgeIds: readonly string[];
  state: 'open' | 'closed' | 'unknown';
}

export interface CerviniaRoutingAssessment {
  reason: CerviniaEligibilityReason;
  sourceAt: number | null;
  fetchedAt: number | null;
  validUntil: number | null;
  refreshRecommended: boolean;
  reviewedItems: readonly ReviewedCerviniaItem[];
  unreviewedCount: number;
  heldItems: readonly { sourceId: string; reason: CerviniaReviewHold }[];
  closedEdgeIds: readonly string[];
  closedKeys: readonly string[];
}

export type CerviniaReviewHold = 'source-consistency' | 'nonspecific' | 'extent'
  | 'identity' | 'non-alpine' | 'graph-changed' | 'not-reviewed';

function reviewHold(row: PilotRow): CerviniaReviewHold {
  if (row.kind === 'piste' && row.sourceType !== 'A') return 'non-alpine';
  if (row.kind === 'lift' && row.sourceType === 'TPH') {
    if (row.sector === 'ZERMATT' && ['Zermatt-Furi', 'Furi-Trockener steg'].includes(row.name)) {
      // 17 Nov review: a newer Swiss/operator-linked report disagreed with the older aggregate.
      // This is a review hold, not a claim that we continuously compare the two sources.
      return 'source-consistency';
    }
    if (['CERVINIA', 'ZERMATT'].includes(row.name)) return 'nonspecific';
  }
  if (row.kind === 'piste') {
    if ((row.sector === 'CERVINIA PISTE' && ['37 Gran Sometta 3', '38 Gran Sometta 2'].includes(row.name))
        || (row.sector === 'ZERMATT' && row.name === '83 Plateau-Rosa')) return 'extent';
    if ((row.sector === 'CERVINIA PISTE'
        && ['6 Bassa', '6 Plan Maison', '6 Teodulo-Bontadini', '6A Plateau Rosà-Teodulo'].includes(row.name))
        || (row.sector === 'ZERMATT' && row.name === '85 Matter Gletscher Paradise')) return 'identity';
  }
  return 'not-reviewed';
}

function sourceTimestamp(raw: string | null): number | null {
  const match = raw?.match(/^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/);
  if (!match) return null;
  return resolveWallTime({
    day: Number(match[1]), month: Number(match[2]), year: Number(match[3]),
    hour: Number(match[4]), minute: Number(match[5]), second: 0,
  });
}

type ClockAssessment = Pick<CerviniaRoutingAssessment, 'reason' | 'sourceAt' | 'fetchedAt' | 'validUntil' | 'refreshRecommended'>;

function assessClock(snapshot: CerviniaPreview, nowMs: number): ClockAssessment {
  // DATEINFO's Rome interpretation is approved for this local trial, NOT provider-verified.
  const sourceAt = sourceTimestamp(snapshot.sourceTime);
  const fetchedAt = fetchedTimestamp(snapshot.fetchedAt);
  const result: ClockAssessment = { reason: 'invalid-time', sourceAt, fetchedAt, validUntil: null, refreshRecommended: false };
  if (sourceAt === null || fetchedAt === null || !Number.isFinite(nowMs)
      || !Number.isFinite(new Date(nowMs).getTime())) return result;

  const sourceDay = wallAt(sourceAt);
  const dayEnd = romeDayEnd(sourceDay);
  if (dayEnd === null) return result;
  result.validUntil = dayEnd;

  if (sourceAt > nowMs || fetchedAt > nowMs) result.reason = 'future-time';
  else if (!sameDay(sourceDay, wallAt(nowMs)) || !sameDay(wallAt(fetchedAt), wallAt(nowMs))) result.reason = 'different-day';
  else if (sourceDay.hour * 60 + sourceDay.minute < 8 * 60 + 30) result.reason = 'forecast';
  else {
    result.reason = 'ready';
    result.refreshRecommended = nowMs - sourceAt > CURRENT_STATUS_REFRESH_AFTER_MS
      || nowMs - fetchedAt > CURRENT_STATUS_REFRESH_AFTER_MS;
  }
  return result;
}

function identity(row: Pick<PilotRow, 'sector' | 'kind' | 'name' | 'sourceType'>): string {
  return JSON.stringify([row.sector, row.kind, row.name, row.sourceType]);
}

let registry: Map<string, CerviniaReviewedMapping> | undefined;

function reviewedState(row: PilotRow): ReviewedCerviniaItem['state'] {
  if (row.rawStates.length !== 1) return 'unknown';
  const raw = row.rawStates[0];
  if (raw === 'F' || raw === 'HP') return 'closed';
  return raw === 'O' ? 'open' : 'unknown';
}

/**
 * Pure, off-by-default local-trial assessment. It does not fetch, persist, mutate the graph or
 * activate routing. The caller must re-assess at use time (including validUntil), and must not
 * apply current restrictions to arrive-by requests. edge:* keys belong only to this loaded graph.
 */
export function assessCerviniaRouting(
  snapshot: CerviniaPreview | null,
  graph: ResortGraph | null,
  nowMs: number,
): CerviniaRoutingAssessment {
  const empty: CerviniaRoutingAssessment = {
    reason: 'no-report', sourceAt: null, fetchedAt: null, validUntil: null, refreshRecommended: false,
    reviewedItems: [], unreviewedCount: snapshot?.items.length ?? 0, heldItems: [], closedEdgeIds: [], closedKeys: [],
  };
  if (!snapshot) return empty;
  const clock = assessClock(snapshot, nowMs);
  if (!graph || graph.resortId !== 'cervinia-zermatt' || !graph.nodes.length || !graph.edges.length) {
    return { ...empty, ...clock, reason: 'no-graph' };
  }
  const nodes = new Map(graph.nodes.map(node => [node.id, node]));
  // A duplicated id could make edge:<id> close unrelated terrain.
  if (nodes.size !== graph.nodes.length || new Set(graph.edges.map(edge => edge.id)).size !== graph.edges.length
      || graph.edges.some(edge => !edge.id)) return { ...empty, ...clock, reason: 'no-graph' };

  const counts = new Map<string, number>();
  for (const row of snapshot.items) counts.set(identity(row), (counts.get(identity(row)) ?? 0) + 1);
  const reviewedItems: ReviewedCerviniaItem[] = [];
  const heldItems: { sourceId: string; reason: CerviniaReviewHold }[] = [];
  registry ??= new Map(CERVINIA_REVIEWED_MAPPINGS.map(mapping => [identity(mapping), mapping]));
  for (const row of snapshot.items) {
    const key = identity(row);
    const mapping = registry.get(key);
    if (!mapping || row.id !== key || counts.get(key) !== 1) {
      heldItems.push({ sourceId: row.id, reason: !mapping ? reviewHold(row) : 'identity' });
      continue;
    }
    const edges = resolveReviewedFeature(mapping, graph, nodes);
    if (!edges?.length) {
      heldItems.push({ sourceId: row.id, reason: 'graph-changed' });
      continue;
    }
    reviewedItems.push({
      sourceId: row.id, name: row.name, kind: row.kind,
      edgeIds: edges.map(edge => edge.id).sort(), state: reviewedState(row),
    });
  }
  const closedEdgeIds = clock.reason === 'ready'
    ? [...new Set(reviewedItems.filter(row => row.state === 'closed').flatMap(row => row.edgeIds))].sort()
    : [];
  return {
    ...clock, reviewedItems, unreviewedCount: snapshot.items.length - reviewedItems.length, heldItems,
    closedEdgeIds, closedKeys: closedEdgeIds.map(id => `edge:${id}`),
  };
}
