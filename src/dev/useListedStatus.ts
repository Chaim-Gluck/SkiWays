import type { ResortGraph } from '../types/domain';
import { fetchAndroidResortStatus, isAndroidApp } from '../native/android';
import { LISTED_RESORTS } from './listedResorts';
import { createListedAssessor, EMPTY_LISTED_ASSESSMENT, type ListedAssessment } from './listedAssessment';
import { LISTED_PILOT_PATH, LISTED_STATUS_PATH, ListedDataError, listedReportLife, readListedPreview, type ListedPreview } from './listedStatus';
import { requestStatusPreview, type DevStatusSource } from './statusRequest';
import { useReviewedStatusTrial, type ReviewedTrialSpec } from './useReviewedStatusTrial';
import { useStatusPreview } from './useStatusPreview';

export const LISTED_STATUS_AVAILABLE = import.meta.env.DEV || import.meta.env.VITE_RESORT_STATUS === 'true';

const isDataError = (error: unknown) => error instanceof ListedDataError;
// Built once: the hooks below reset whenever their source or spec changes identity.
const ADAPTERS = new Map(LISTED_RESORTS.map(resort => {
  const read = (value: unknown) => readListedPreview(value, resort.areas);
  const source: DevStatusSource<ListedPreview> = {
    resortId: resort.resortId, isDataError, retainMissing: next => next,
    freshUntil: snapshot => listedReportLife(snapshot, resort.timeZone)?.freshUntil ?? null,
    load: signal => import.meta.env.DEV
      ? requestStatusPreview(LISTED_PILOT_PATH + resort.resortId, signal, read, isDataError)
      : requestStatusPreview(LISTED_STATUS_PATH + resort.resortId, signal, read, isDataError,
        isAndroidApp ? fetchAndroidResortStatus : undefined, 'GET'),
  };
  const spec: ReviewedTrialSpec<ListedPreview, ListedAssessment> = {
    sourceId: resort.sourceId, assess: createListedAssessor(resort),
    reasonKey: reason => `statusTrial.reason.${reason}`,
    appliedKey: refresh => refresh ? 'listedStatus.appliedRefresh' : 'listedStatus.applied',
    navKey: refresh => refresh ? 'listedStatus.navRefresh' : 'listedStatus.navActive',
    noReviewedKey: 'statusTrial.noReviewed', unverifiedKey: 'statusTrial.navUnverified',
  };
  return [resort.resortId, { source, spec }] as const;
}));

export function useListedStatusTrial(resortId: string, graph: ResortGraph | null, optedIn: boolean) {
  const adapter = optedIn && LISTED_STATUS_AVAILABLE ? ADAPTERS.get(resortId) : undefined;
  const preview = useStatusPreview(resortId, adapter?.source ?? null, true);
  const trial = useReviewedStatusTrial(resortId, graph, preview, adapter?.spec ?? null, EMPTY_LISTED_ASSESSMENT, optedIn);
  return { ...trial, preview };
}

export type ListedStatusTrial = ReturnType<typeof useListedStatusTrial>;
