import type { ResortGraph } from '../types/domain';
import {
  CerviniaDataError, requestCerviniaPreview, retainMissingRows, type CerviniaPreview,
} from './cerviniaStatus';
import { assessCerviniaRouting, type CerviniaRoutingAssessment } from './cerviniaRestrictions';
import { useStatusPreview, type DevStatusSource } from './useStatusPreview';
import { useReviewedStatusTrial, type ReviewedTrialSpec } from './useReviewedStatusTrial';

const SOURCE: DevStatusSource<CerviniaPreview> = {
  resortId: 'cervinia-zermatt', load: requestCerviniaPreview, retainMissing: retainMissingRows,
  isDataError: error => error instanceof CerviniaDataError,
};

const EMPTY_ASSESSMENT: CerviniaRoutingAssessment = {
  reason: 'no-report', sourceAt: null, fetchedAt: null, validUntil: null, refreshRecommended: false,
  reviewedItems: [], unreviewedCount: 0, heldItems: [], closedEdgeIds: [], closedKeys: [],
};
export const CERVINIA_TRIAL: ReviewedTrialSpec<CerviniaPreview, CerviniaRoutingAssessment> = {
  sourceId: 'cervinia-local-trial', assess: assessCerviniaRouting,
  reasonKey: reason => `statusTrial.reason.${reason}`,
  appliedKey: refresh => refresh ? 'statusTrial.appliedRefresh' : 'statusTrial.applied',
  navKey: refresh => refresh ? 'statusTrial.navRefresh' : 'statusTrial.navActive',
  noReviewedKey: 'statusTrial.noReviewed', unverifiedKey: 'statusTrial.navUnverified',
};

/** App-owned: closing the mobile sheet or entering navigation must not lose the trial. */
export function useCerviniaRoutingTrial(resortId: string, graph: ResortGraph | null) {
  const preview = useStatusPreview(resortId, import.meta.env.DEV ? SOURCE : null);
  return useReviewedStatusTrial(resortId, graph, preview, import.meta.env.DEV ? CERVINIA_TRIAL : null, EMPTY_ASSESSMENT);
}

export type CerviniaRoutingTrial = ReturnType<typeof useCerviniaRoutingTrial>;
