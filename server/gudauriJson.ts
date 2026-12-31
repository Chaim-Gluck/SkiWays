import { ListedDataError, readListedPreview, type ListedPreview, type ListedRow, type ListedState } from '../src/dev/listedStatus.ts';

const AREAS = [{ id: 'gudauri', name: 'Gudauri' }] as const;
export const GUDAURI_TIME_ZONE = 'Asia/Tbilisi';
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: GUDAURI_TIME_ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** A delayed lift isn't running yet, like terrain in preparation. */
const STATES: Readonly<Record<string, ListedState>> = { OPEN: 'open', CLOSED: 'closed', DELAYED: 'preparation' };

const DAY_MS = 24 * 60 * 60_000;

const time = (value: unknown) => {
  const at = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(at) ? at : null;
};

/**
 * The status list behind the operator's own page (mta.ski), with a stable ID for every lift and trail. Several
 * share a name. Each item says when it was last checked; the newest of those is the report's own time.
 *
 * At closing time the operator marks everything closed, "outside operating hours". What ran until then gets
 * that moment as its check time, and what was already shut keeps its older one. Only the latter is a closure:
 * otherwise nobody could plan tomorrow in the evening.
 */
export function parseGudauriStatus(json: string, retrievedAt: string): ListedPreview {
  let data: { state?: unknown; assets?: unknown };
  try { data = JSON.parse(json); } catch { throw new ListedDataError('Gudauri status is not JSON'); }
  if (data?.state !== 'ready' || !Array.isArray(data.assets)) throw new ListedDataError('Gudauri status is not ready');
  const retrieved = Date.parse(retrievedAt);
  const afterHours = (asset: Record<string, unknown> | null) => asset?.reason === 'OUTSIDE_OPERATING_HOURS';
  const lastClosing = Math.max(...data.assets.filter(afterHours).map(asset => time(asset.lastVerifiedAt) ?? -Infinity));
  let updated = -Infinity;
  const rows = data.assets.map((asset: Record<string, unknown> | null): ListedRow => {
    if (!asset || typeof asset.assetId !== 'string' || (asset.type !== 'lift' && asset.type !== 'trail') || typeof asset.name !== 'string') {
      throw new ListedDataError('Unexpected Gudauri item');
    }
    const kind = asset.type === 'lift' ? 'lift' : 'piste';
    const [from, to] = [time(asset.operatingFrom), time(asset.operatingTo)];
    const checked = time(asset.lastVerifiedAt) ?? -Infinity;
    updated = Math.max(updated, checked);
    const night = asset.effectiveStatus === 'CLOSED' && afterHours(asset) && checked === lastClosing && retrieved - checked < DAY_MS;
    const category = kind === 'lift' ? asset.liftType : asset.difficulty;
    return {
      id: `${kind}:${asset.assetId}`, area: AREAS[0].id, kind, name: asset.name.replace(/\s+/g, ' ').trim(),
      category: typeof category === 'string' && category ? category : null,
      status: night ? 'unknown' : STATES[String(asset.effectiveStatus)] ?? 'unknown', ...(night ? { night } : {}),
      hours: from !== null && to !== null ? `${clock.format(from)} - ${clock.format(to)}` : null,
    };
  });
  if (!rows.some(row => row.kind === 'lift') || !rows.some(row => row.kind === 'piste')) throw new ListedDataError('Incomplete Gudauri status');
  return readListedPreview({
    retrievedAt, sourceUpdatedAt: Number.isFinite(updated) ? new Date(Math.min(updated, retrieved)).toISOString() : null, rows,
  }, AREAS);
}
