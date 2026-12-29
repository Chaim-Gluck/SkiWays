import type { ResortGraph } from '../types/domain.ts';
import { nextOpening } from './reportLife.ts';
import { assessReviewedRows, type ReviewHold } from './reviewedAssessment.ts';
import { SELLA_RESORT, sellaReportLife, type SellaPreview, type SellaRow } from './sellaStatus.ts';
import { SELLA_REVIEWED, type SellaReviewedMapping } from './sellaReviewed.ts';
import { fetchedTimestamp } from './statusClock.ts';
import type { TrialAssessment } from './statusTrial.ts';

export const SELLA_ROUTING_SOURCE_ID = 'south-tyrol-odh-dss-sella';
const REFRESH_ADVICE_MS = 20 * 60_000;

export type SellaRoutingReason = 'no-report' | 'no-graph' | 'invalid-time' | 'future-time' | 'different-day' | 'ready';

export interface SellaRoutingAssessment extends TrialAssessment {
  reason: SellaRoutingReason;
  sourceAt: null;
  heldItems: readonly { sourceId: string; reason: ReviewHold }[];
  unreviewedCount: number;
  closedEdgeIds: readonly string[];
}

type Clock = Pick<SellaRoutingAssessment, 'reason' | 'fetchedAt' | 'validUntil' | 'nextOpening' | 'refreshRecommended'>;
const noReport: Clock = { reason: 'no-report', fetchedAt: null, validUntil: null, refreshRecommended: false };

function assessClock(snapshot: SellaPreview, nowMs: number): Clock {
  const fetchedAt = fetchedTimestamp(snapshot.retrievedAt);
  const result: Clock = { ...noReport, reason: 'invalid-time', fetchedAt };
  const life = sellaReportLife(snapshot);
  if (fetchedAt === null || !life || !Number.isFinite(new Date(nowMs).getTime())) return result;
  if (fetchedAt > nowMs) return { ...result, reason: 'future-time' };
  if (nowMs >= life.validUntil) return { ...result, reason: 'different-day', validUntil: life.validUntil };
  return {
    fetchedAt, validUntil: life.validUntil, nextOpening: nextOpening(life, nowMs), reason: 'ready',
    refreshRecommended: nowMs >= life.freshUntil || nowMs - fetchedAt > REFRESH_ADVICE_MS,
  };
}

const registry = new Map(SELLA_REVIEWED.map(entry => [entry.source.id, entry]));

function sameSource(row: SellaRow, source: SellaReviewedMapping['source']): boolean {
  return row.sector === source.sector && row.kind === source.kind && row.name === source.name && row.ref === source.ref;
}

/** Pure assessment only. The caller owns observation validity after failed refreshes and activation. */
export function assessSellaRouting(
  snapshot: SellaPreview | null, graph: ResortGraph | null, nowMs: number,
): SellaRoutingAssessment {
  const clock = snapshot ? assessClock(snapshot, nowMs) : noReport;
  const empty: SellaRoutingAssessment = {
    ...clock, sourceAt: null, reviewedItems: [], heldItems: [],
    unreviewedCount: snapshot?.rows.length ?? 0, closedKeys: [], closedEdgeIds: [],
  };
  if (!snapshot) return empty;
  const matched = assessReviewedRows(snapshot.rows, graph, SELLA_RESORT, registry, sameSource, clock.reason === 'ready');
  return matched ? { ...empty, ...matched } : { ...empty, reason: 'no-graph' };
}
