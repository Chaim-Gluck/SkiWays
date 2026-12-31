import type { StatusReportRow } from './ResortStatusReport';

/** One row for entries that read the same: an operator may list one lift twice, or several small ones without a name. */
export function mergeAlike(rows: readonly StatusReportRow[]): StatusReportRow[] {
  const merged = new Map<string, StatusReportRow>();
  for (const row of rows) {
    const key = JSON.stringify([row.area, row.kind, row.ref, row.name, row.status, row.closure, row.reason, !!row.missing]);
    const first = merged.get(key);
    // "Not applied" only when none of them is.
    merged.set(key, first ? { ...(first.notApplied ? row : first), notApplied: first.notApplied && row.notApplied, times: (first.times ?? 1) + 1 } : row);
  }
  return [...merged.values()];
}
