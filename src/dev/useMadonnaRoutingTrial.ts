import type { ResortGraph } from '../types/domain';
import type { MadonnaPreview } from './madonnaStatus';
import { assessMadonnaRouting, type MadonnaRoutingAssessment } from './madonnaRestrictions';
import { useMadonnaStatusPreview } from './useMadonnaStatusPreview';
import { useReviewedStatusTrial, type ReviewedTrialSpec } from './useReviewedStatusTrial';

const EMPTY_ASSESSMENT: MadonnaRoutingAssessment = {
  reason: 'no-report', sourceAt: null, fetchedAt: null, validUntil: null, refreshRecommended: false,
  reviewedItems: [], unreviewedCount: 0, heldItems: [], closedEdgeIds: [], closedKeys: [],
};
export const MADONNA_TRIAL: ReviewedTrialSpec<MadonnaPreview, MadonnaRoutingAssessment> = {
  sourceId: 'madonna-local-trial', assess: assessMadonnaRouting,
  reasonKey: reason => reason === 'no-graph' ? 'statusTrial.reason.no-graph' : `madonnaPilot.reason.${reason}`,
  appliedKey: refresh => refresh ? 'madonnaTrial.appliedRefresh' : 'madonnaTrial.applied',
  navKey: refresh => refresh ? 'madonnaTrial.navRefresh' : 'madonnaTrial.navActive',
  noReviewedKey: 'statusTrial.noReviewed', unverifiedKey: 'madonnaTrial.navUnverified',
};

export function useMadonnaRoutingTrial(resortId: string, graph: ResortGraph | null, optedIn: boolean) {
  const preview = useMadonnaStatusPreview(resortId, optedIn);
  const trial = useReviewedStatusTrial(resortId, graph, preview,
    import.meta.env.DEV || import.meta.env.VITE_MADONNA_STATUS === 'true' ? MADONNA_TRIAL : null,
    EMPTY_ASSESSMENT, optedIn);
  return { ...trial, preview };
}

export type MadonnaRoutingTrial = ReturnType<typeof useMadonnaRoutingTrial>;
