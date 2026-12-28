import { boundedText } from './boundedText.ts';
import { OperatorBackoff } from './madonnaUpstream.ts';
import {
  readSellaPreview, SELLA_MAX_ITEMS, SELLA_SECTORS, SellaDataError, sellaObservationEnd,
  sellaObject, sellaText, sellaTimestamp, type SellaPreview, type SellaRow,
} from '../src/dev/sellaStatus.ts';

const REUSE_HOLDER = 'https://www.dolomitisuperski.com';
const ENDPOINT = 'https://tourism.api.opendatahub.com/v1/ODHActivityPoi';
const QUERY = new URLSearchParams({
  language: 'en', source: 'dss', activitytype: '768', pagesize: String(SELLA_MAX_ITEMS),
  fields: 'Id,Shortname,Number,Source,Mapping,IsOpen,LastChange,LicenseInfo,Active,OdhActive,TagIds',
  rawfilter: "in(Mapping.dss.regionId,'3','4','5','6')",
});
const REFRESH_MS = 60_000;
const OUTSIDE_GRAPH = new Set([
  // Kastelruth village services share the Alpe di Siusi sector code.
  'urn:odhactivitypoi:dss:slope:4_1666183931', 'urn:odhactivitypoi:dss:lift:4_441', 'urn:odhactivitypoi:dss:lift:4_440',
]);

export function parseSellaReport(value: unknown, retrievedAt: string): SellaPreview {
  const page = sellaObject(value);
  const items = page?.Items;
  if (!Array.isArray(items) || page?.TotalPages !== 1 || page.CurrentPage !== 1 || page.NextPage !== null
      || page.TotalResults !== items.length || items.length > SELLA_MAX_ITEMS) {
    throw new SellaDataError('Incomplete Sella data page');
  }
  const rows = new Map<string, SellaRow>();
  for (const value of items) {
    const item = sellaObject(value);
    if (!item) throw new SellaDataError('Malformed Sella data entry');
    const licence = sellaObject(item.LicenseInfo);
    if (item.Source !== 'dss' || item.Active !== true || item.OdhActive !== true || licence?.License !== 'CC0'
        || licence.ClosedData !== false || licence.LicenseHolder !== REUSE_HOLDER) continue;
    const location = sellaObject(sellaObject(item.Mapping)?.dss);
    const region = location?.regionId;
    const sector = SELLA_SECTORS.find(entry => entry.id === `${region}/${location?.skiarea_rid}`)?.id;
    const id = item.Id;
    const facility = typeof id === 'string' ? /^urn:odhactivitypoi:dss:(lift|slope):([3-6])_\d{1,16}$/.exec(id) : null;
    const kind = facility?.[1];
    const name = sellaText(item.Shortname, 180);
    const tags = item.TagIds;
    if (!sector || !name || typeof id !== 'string' || facility?.[2] !== region || (kind !== 'lift' && kind !== 'slope')
        || !Array.isArray(tags) || tags.includes('skibus')
        || OUTSIDE_GRAPH.has(id)) continue;
    const change = sellaTimestamp(item.LastChange);
    const recordChangedAt = change && change <= retrievedAt ? change : null;
    const row: SellaRow = {
      id, sector, kind, name, ref: sellaText(item.Number, 32), recordChangedAt,
      status: change && !recordChangedAt ? 'unknown' : item.IsOpen === true ? 'open' : item.IsOpen === false ? 'closed' : 'unknown',
    };
    const previous = rows.get(id);
    if (previous && (previous.sector !== sector || previous.name !== name || previous.ref !== row.ref)) {
      throw new SellaDataError('Conflicting Sella data identity');
    }
    rows.set(id, previous && (previous.status !== row.status || previous.recordChangedAt !== row.recordChangedAt)
      ? { ...row, status: 'unknown', recordChangedAt: null } : row);
  }
  return readSellaPreview({
    retrievedAt, omitted: items.length - rows.size,
    rows: [...rows.values()].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id)),
  });
}

export async function fetchSellaStatus(fetcher = fetch, now = Date.now): Promise<SellaPreview> {
  const response = await fetcher(`${ENDPOINT}?${QUERY}`, {
    headers: { Accept: 'application/json' }, redirect: 'error', signal: AbortSignal.timeout(12_000),
    credentials: 'omit', cache: 'no-store',
  });
  if (!response.ok || response.redirected) {
    const retryAfter = response.headers.get('retry-after');
    await response.body?.cancel();
    if (response.status === 429 || (response.status === 503 && retryAfter)) {
      throw new OperatorBackoff(response.status, retryAfter, now());
    }
    throw new Error(`Open Data Hub returned HTTP ${response.status}`);
  }
  const data: unknown = JSON.parse(await boundedText(response, 'application/json', 1024 * 1024));
  return parseSellaReport(data, new Date(now()).toISOString());
}

interface Options {
  load?: () => Promise<SellaPreview>;
  now?: () => number;
}

function reply(status: number, body: unknown, headers: Record<string, string> = {}): {
  status: number; body: string; headers: Record<string, string>;
} {
  return {
    status, body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', ...headers },
  };
}

export function createSellaStatusHandler({ load = fetchSellaStatus, now = Date.now }: Options = {}) {
  let latest: { snapshot: SellaPreview; expiresAt: number } | undefined;
  let inFlight: Promise<SellaPreview> | undefined;
  let retryAt = -Infinity;
  const cooldown = () => reply(429, { error: 'rateLimited' }, {
    'Retry-After': String(Math.max(1, Math.ceil((retryAt - now()) / 1_000))),
  });

  return async (method: string, logError: (message: string) => void) => {
    if (method !== 'GET') return reply(405, { error: 'method' }, { Allow: 'GET' });
    const at = now();
    if (latest && at < latest.expiresAt) return reply(200, latest.snapshot);
    if (!inFlight) {
      if (at < retryAt) return cooldown();
      retryAt = at + REFRESH_MS;
      inFlight = (async () => {
        try {
          const snapshot = await load();
          const finished = now();
          const dayEnd = sellaObservationEnd(snapshot, finished);
          if (dayEnd === null) throw new SellaDataError('Sella report is outside its observation day');
          latest = { snapshot, expiresAt: Math.min(finished + REFRESH_MS, dayEnd) };
          return snapshot;
        } catch (error) {
          if (error instanceof OperatorBackoff) retryAt = Math.max(retryAt, error.retryAt ?? now() + REFRESH_MS);
          logError(`[Sella status] ${error instanceof Error ? error.message : String(error)}`);
          throw error;
        }
      })().finally(() => { inFlight = undefined; });
    }
    try {
      return reply(200, await inFlight);
    } catch (error) {
      return error instanceof OperatorBackoff ? cooldown() : reply(503, { error: 'upstream' });
    }
  };
}
