import { useMemo } from 'react';
import {
  assessMadonnaObservation, MADONNA_STATUS_RESORT, MadonnaDataError, requestMadonnaPreview, requestManagedMadonnaStatus,
  retainMissingMadonnaRows, type MadonnaPreview,
} from './madonnaStatus';
import { useStatusPreview, type DevStatusSource } from './useStatusPreview';
import { fetchAndroidMadonnaStatus, isAndroidApp } from '../native/android';

const SOURCE_FIELDS = {
  resortId: MADONNA_STATUS_RESORT,
  retainMissing: retainMissingMadonnaRows,
  isDataError: (error: unknown) => error instanceof MadonnaDataError,
};
const LOCAL_SOURCE: DevStatusSource<MadonnaPreview> = { ...SOURCE_FIELDS, load: requestMadonnaPreview };
const MANAGED_SOURCE: DevStatusSource<MadonnaPreview> = {
  ...SOURCE_FIELDS, load: signal => requestManagedMadonnaStatus(signal, isAndroidApp ? fetchAndroidMadonnaStatus : undefined),
};
const EMPTY_ASSESSMENT: ReturnType<typeof assessMadonnaObservation> = {
  reason: 'no-report', validUntil: null, refreshRecommended: false,
};

/** App-owned source observation; only the separate reviewed trial can derive routing restrictions. */
export function useMadonnaStatusPreview(resortId: string, enabled: boolean) {
  const source = !enabled ? null : import.meta.env.DEV ? LOCAL_SOURCE
    : import.meta.env.VITE_MADONNA_STATUS === 'true' ? MANAGED_SOURCE : null;
  const preview = useStatusPreview(resortId, source, true);
  const assessment = useMemo(
    () => source ? assessMadonnaObservation(preview.snapshot, preview.now) : EMPTY_ASSESSMENT,
    [source, preview.snapshot, preview.now],
  );
  return { ...preview, assessment };
}

export type MadonnaStatusPreview = ReturnType<typeof useMadonnaStatusPreview>;
