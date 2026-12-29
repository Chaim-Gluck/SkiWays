import type { TimingMode } from '../types/domain';

export interface CurrentReportedClosures {
  enabled: boolean;
  eligible: boolean;
  /** Exclusive expiry; reportLife explains why it follows the resort's openings, not midnight. */
  validUntil: number | null;
  /** An arrive-by plan that ends before the next opening, so today's closures still describe it. */
  coversArrival?: boolean;
  keys: readonly string[];
  /** Reported closures the skier marked open on the spot. They never lift the skier's own closures. */
  opened?: readonly string[];
}

/** Source-open never removes a manual closure; a current observation is not a forecast. */
export function mergeCurrentClosures(
  manual: readonly string[], report: CurrentReportedClosures, timing: TimingMode, nowMs: number,
): string[] {
  const useReport = report.enabled && report.eligible && (timing === 'now' || report.coversArrival === true)
    && report.validUntil != null && Number.isFinite(nowMs) && nowMs < report.validUntil;
  const opened = new Set(report.opened);
  return [...new Set([...manual, ...(useReport ? report.keys.filter(key => !opened.has(key)) : [])])];
}
