import type { TimingMode } from '../types/domain';

export interface CurrentReportedClosures {
  enabled: boolean;
  eligible: boolean;
  /** Exclusive expiry, so yesterday's closures cannot survive the resort's midnight. */
  validUntil: number | null;
  keys: readonly string[];
}

/** Source-open never removes a manual closure; a current observation is not a forecast. */
export function mergeCurrentClosures(
  manual: readonly string[], report: CurrentReportedClosures, timing: TimingMode, nowMs: number,
): string[] {
  const useReport = report.enabled && report.eligible && timing === 'now'
    && report.validUntil != null && Number.isFinite(nowMs) && nowMs < report.validUntil;
  return [...new Set([...manual, ...(useReport ? report.keys : [])])];
}
