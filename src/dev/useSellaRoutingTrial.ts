import type { ResortGraph } from '../types/domain';
import { assessSellaRouting, SELLA_ROUTING_SOURCE_ID, type SellaRoutingAssessment } from './sellaRestrictions';
import type { SellaPreview } from './sellaStatus';
import { SELLA_STATUS_AVAILABLE, useSellaStatusPreview } from './useSellaStatusPreview';
import { useReviewedStatusTrial, type ReviewedTrialSpec } from './useReviewedStatusTrial';

const EMPTY: SellaRoutingAssessment = assessSellaRouting(null, null, 0);
export const SELLA_TRIAL: ReviewedTrialSpec<SellaPreview, SellaRoutingAssessment> = {
  sourceId: SELLA_ROUTING_SOURCE_ID,
  assess: assessSellaRouting,
  reasonKey: reason => `statusTrial.reason.${reason}`,
  appliedKey: refresh => refresh ? 'sellaStatus.appliedRefresh' : 'sellaStatus.applied',
  navKey: refresh => refresh ? 'sellaStatus.navRefresh' : 'sellaStatus.navActive',
  noReviewedKey: 'statusTrial.noReviewed',
  unverifiedKey: 'statusTrial.navUnverified',
};

export function useSellaRoutingTrial(resortId: string, graph: ResortGraph | null, optedIn: boolean) {
  const preview = useSellaStatusPreview(resortId, optedIn);
  const trial = useReviewedStatusTrial(resortId, graph, preview, SELLA_STATUS_AVAILABLE ? SELLA_TRIAL : null, EMPTY, optedIn);
  return { ...trial, preview };
}
