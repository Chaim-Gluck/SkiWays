import type { RouteStats, TextRef, TimingMode } from '../types/domain';

export interface TrialAssessment {
  reason: string;
  sourceAt: number | null;
  fetchedAt: number | null;
  validUntil: number | null;
  refreshRecommended: boolean;
  reviewedItems: readonly {
    sourceId: string;
    name: string;
    kind: 'lift' | 'piste';
    edgeIds: readonly string[];
    state: 'open' | 'closed' | 'partial' | 'unknown';
    mappedPartialOpenEdgeIds?: readonly string[];
    inferredSkiOutEdgeIds?: readonly string[];
    inferredPisteAccessEdgeIds?: readonly string[];
    /** Display only: this open report may show through a closure on exactly the same ground. */
    canShowSharedOpen?: true;
    /** Display only: this closure may give way to such an open report. */
    canShareClosureOverlay?: true;
  }[];
  closedKeys: readonly string[];
}

export function trialOpenEvidence(assessment: TrialAssessment, applied: boolean) {
  const partial = new Set<string>();
  const skiOuts = new Set<string>();
  const pisteAccess = new Set<string>();
  const open = new Set<string>();
  if (applied) for (const item of assessment.reviewedItems) {
    if (item.state === 'open') for (const id of item.edgeIds) open.add(id);
    for (const id of item.mappedPartialOpenEdgeIds ?? []) {
      partial.add(id);
      open.add(id);
    }
    for (const id of item.inferredSkiOutEdgeIds ?? []) {
      skiOuts.add(id);
      open.add(id);
    }
    for (const id of item.inferredPisteAccessEdgeIds ?? []) {
      pisteAccess.add(id);
      open.add(id);
    }
  }
  return { partial, skiOuts, pisteAccess, open };
}

export interface TrialPresentation<A extends TrialAssessment> {
  sourceId: string;
  reasonKey: (reason: A['reason']) => string;
  appliedKey: (refreshRecommended: boolean) => string;
  navKey: (refreshRecommended: boolean) => string;
  noReviewedKey: string;
  unverifiedKey: string;
}

export function usableTrialAssessment(assessment: TrialAssessment, at: number): boolean {
  return assessment.reason === 'ready' && Number.isFinite(at)
    && assessment.validUntil != null && Number.isFinite(assessment.validUntil) && at < assessment.validUntil
    && assessment.reviewedItems.some(item => item.state !== 'unknown');
}

export function trialDecision<A extends TrialAssessment>(
  assessment: A, enabled: boolean, mode: TimingMode, at: number, presentation: TrialPresentation<A>,
) {
  const usable = usableTrialAssessment(assessment, at);
  const applied = enabled && mode === 'now' && usable;
  const keys = applied ? [...new Set(assessment.closedKeys)].sort() : [];
  const count = applied ? assessment.reviewedItems.filter(item => item.state === 'closed' || item.state === 'partial').length : 0;
  const notice: TextRef = {
    key: mode === 'arrive_by' ? 'statusTrial.futurePlan'
      : applied ? presentation.appliedKey(assessment.refreshRecommended)
        : assessment.reason !== 'ready' ? presentation.reasonKey(assessment.reason)
          : assessment.reviewedItems.some(item => item.state !== 'unknown')
            ? presentation.unverifiedKey : presentation.noReviewedKey,
    params: { count },
  };
  return {
    sourceId: presentation.sourceId, enabled, applied, assessment, keys, notice,
    signature: JSON.stringify([presentation.sourceId, enabled, applied, keys]),
  };
}

export function trialProvenance(
  decision: ReturnType<typeof trialDecision>, at: number,
): RouteStats['operatingStatus'] {
  if (!decision.enabled) return undefined;
  const assessment = decision.assessment;
  return {
    sourceId: decision.sourceId, assessedAt: new Date(at).toISOString(),
    sourceTime: assessment.sourceAt == null ? undefined : new Date(assessment.sourceAt).toISOString(),
    retrievedAt: assessment.fetchedAt == null ? undefined : new Date(assessment.fetchedAt).toISOString(),
    validUntil: assessment.validUntil == null ? undefined : new Date(assessment.validUntil).toISOString(),
    applied: decision.applied, notice: decision.notice,
  };
}
