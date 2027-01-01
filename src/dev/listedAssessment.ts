import type { ResortGraph } from '../types/domain.ts';
import { listedReportLife, type ListedAreas, type ListedPreview, type ListedRow } from './listedStatus.ts';
import { nextOpening } from './reportLife.ts';
import { assessReviewedRows, type ReviewedEntry, type ReviewHold } from './reviewedAssessment.ts';
import { fetchedTimestamp } from './statusClock.ts';
import type { TrialAssessment } from './statusTrial.ts';

const REFRESH_ADVICE_MS = 20 * 60_000;

export interface ListedReviewedEntry extends ReviewedEntry {
  source: Readonly<Pick<ListedRow, 'id' | 'area' | 'kind' | 'name' | 'category'>>;
}

export interface ListedResort {
  resortId: string;
  sourceId: string;
  areas: ListedAreas;
  /** Only for a resort outside the Alps' time. */
  timeZone?: string;
  /** Named in the report wherever the operator's terms require it. */
  credit: string;
  sourcePage: string;
  reviewed: readonly ListedReviewedEntry[];
  /**
   * Lifts the operator lists only while they stand in for another one, so their IDs aren't known beforehand.
   * A row counts as one of these by its area and exact name; the map side is pinned like every other match.
   */
  replacements?: readonly ListedReviewedEntry[];
}

export type ListedReason = 'no-report' | 'no-graph' | 'invalid-time' | 'future-time' | 'different-day' | 'ready';
export interface ListedAssessment extends TrialAssessment {
  reason: ListedReason;
  heldItems: readonly { sourceId: string; reason: ReviewHold }[];
  unreviewedCount: number;
  closedEdgeIds: readonly string[];
}

export const EMPTY_LISTED_ASSESSMENT: ListedAssessment = {
  reason: 'no-report', sourceAt: null, fetchedAt: null, validUntil: null, refreshRecommended: false,
  reviewedItems: [], heldItems: [], unreviewedCount: 0, closedKeys: [], closedEdgeIds: [],
};

const sameSource = (row: ListedRow, source: ListedReviewedEntry['source']) => row.area === source.area
  && row.kind === source.kind && row.name === source.name && row.category === source.category;

const plainName = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function createListedAssessor(resort: ListedResort) {
  const reviewed = new Map(resort.reviewed.map(entry => [entry.source.id, entry]));
  const withReplacements = (rows: readonly ListedRow[]) => {
    const found = (resort.replacements ?? []).flatMap(entry => {
      const named = rows.filter(row => !reviewed.has(row.id) && row.kind === entry.source.kind && row.area === entry.source.area
        && plainName(row.name) === plainName(entry.source.name));
      return named.length === 1 ? [{ ...entry, source: named[0] }] : [];
    });
    return found.length ? new Map([...reviewed, ...found.map(entry => [entry.source.id, entry] as const)]) : reviewed;
  };
  return (snapshot: ListedPreview | null, graph: ResortGraph | null, now: number): ListedAssessment => {
    if (!snapshot) return EMPTY_LISTED_ASSESSMENT;
    const fetchedAt = fetchedTimestamp(snapshot.retrievedAt);
    const life = listedReportLife(snapshot, resort.timeZone);
    const validUntil = life?.validUntil ?? null;
    const reason = fetchedAt === null || !life || !Number.isFinite(now) ? 'invalid-time' : fetchedAt > now ? 'future-time'
      : now >= life.validUntil ? 'different-day' : 'ready';
    const overdue = !!life && now >= life.freshUntil;
    const base: ListedAssessment = {
      ...EMPTY_LISTED_ASSESSMENT, reason, fetchedAt, validUntil,
      nextOpening: life && reason === 'ready' ? nextOpening(life, now) : null, unreviewedCount: snapshot.rows.length,
      sourceAt: snapshot.sourceUpdatedAt === null ? null : Date.parse(snapshot.sourceUpdatedAt),
      refreshRecommended: reason === 'ready' && (overdue || now - fetchedAt! > REFRESH_ADVICE_MS),
    };
    // Last night's "in preparation" says nothing once the resort has opened; its closures still might.
    const rows = !overdue ? snapshot.rows
      : snapshot.rows.map(row => row.status === 'preparation' ? { ...row, status: 'unknown' as const } : row);
    const matched = assessReviewedRows(rows, graph, resort.resortId, withReplacements(snapshot.rows), sameSource, reason === 'ready');
    return matched ? { ...base, ...matched } : { ...base, reason: 'no-graph' };
  };
}
