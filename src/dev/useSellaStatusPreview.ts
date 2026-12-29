import { fetchAndroidResortStatus, isAndroidApp } from '../native/android';
import { requestStatusPreview, type DevStatusSource } from './statusRequest';
import { readSellaPreview, SELLA_PILOT_PATH, SELLA_RESORT, SELLA_STATUS_PATH, SellaDataError, sellaReportLife, type SellaPreview } from './sellaStatus';
import { useStatusPreview } from './useStatusPreview';

export const SELLA_STATUS_AVAILABLE = import.meta.env.DEV || import.meta.env.VITE_SELLA_STATUS === 'true';

const isDataError = (error: unknown) => error instanceof SellaDataError;
const SOURCE: DevStatusSource<SellaPreview> = {
  resortId: SELLA_RESORT,
  load: signal => import.meta.env.DEV
    ? requestStatusPreview(SELLA_PILOT_PATH, signal, readSellaPreview, isDataError)
    : requestStatusPreview(SELLA_STATUS_PATH, signal, readSellaPreview, isDataError,
      isAndroidApp ? fetchAndroidResortStatus : undefined, 'GET'),
  retainMissing: next => next,
  freshUntil: snapshot => sellaReportLife(snapshot)?.freshUntil ?? null,
  isDataError,
};

export function useSellaStatusPreview(resortId: string, enabled: boolean) {
  return useStatusPreview(resortId, enabled && SELLA_STATUS_AVAILABLE ? SOURCE : null, true);
}

export type SellaStatusPreview = ReturnType<typeof useSellaStatusPreview>;
