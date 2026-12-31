import { boundedText } from './boundedText.ts';
import { OperatorBackoff } from './madonnaUpstream.ts';
import { createStatusHandler } from './statusHandler.ts';
import { wallAt } from '../src/dev/statusClock.ts';
import {
  readSellaPreview, SELLA_MAX_ITEMS, SELLA_SECTORS, SellaDataError, sellaReportLife,
  sellaObject, sellaText, sellaTimestamp, type SellaPreview, type SellaRow,
} from '../src/dev/sellaStatus.ts';

const REUSE_HOLDER = 'https://www.dolomitisuperski.com';
const ENDPOINT = 'https://tourism.api.opendatahub.com/v1/ODHActivityPoi';
const QUERY = new URLSearchParams({
  language: 'en', source: 'dss', activitytype: '768', pagesize: String(SELLA_MAX_ITEMS),
  fields: 'Id,Shortname,Number,Source,Mapping,IsOpen,LastChange,LicenseInfo,Active,OdhActive,TagIds,OperationSchedule',
  rawfilter: "in(Mapping.dss.regionId,'3','4','5','6')",
});
const OUTSIDE_GRAPH = new Set([
  // Kastelruth village services share the Alpe di Siusi sector code.
  'urn:odhactivitypoi:dss:slope:4_1666183931', 'urn:odhactivitypoi:dss:lift:4_441', 'urn:odhactivitypoi:dss:lift:4_440',
]);

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** Today's hours from the season timetable, which also lists summer. */
function hoursToday(schedule: unknown, retrievedAt: string): string | null {
  const { year, month, day } = wallAt(Date.parse(retrievedAt));
  const date = new Date(Date.UTC(year, month - 1, day));
  const today = date.toISOString().slice(0, 10);
  const windows = new Set<string>();
  for (const value of Array.isArray(schedule) ? schedule : []) {
    const season = sellaObject(value);
    if (typeof season?.Start !== 'string' || typeof season.Stop !== 'string'
        || season.Start.slice(0, 10) > today || season.Stop.slice(0, 10) < today) continue;
    for (const entry of Array.isArray(season.OperationScheduleTime) ? season.OperationScheduleTime : []) {
      const time = sellaObject(entry);
      const [start, end] = [time?.Start, time?.End].map(clock => typeof clock === 'string' ? /^([01]\d|2[0-3]):[0-5]\d(?=:|$)/.exec(clock)?.[0] : undefined);
      if (time?.[WEEKDAYS[date.getUTCDay()]] === true && start && end && start < end) windows.add(`${start} - ${end}`);
    }
  }
  const text = [...windows].sort().join(', ');
  return text && text.length <= 40 ? text : null;
}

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
      hours: kind === 'lift' ? hoursToday(item.OperationSchedule, retrievedAt) : null,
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
  const data: unknown = JSON.parse(await boundedText(response, 'application/json', 2 * 1024 * 1024));
  return parseSellaReport(data, new Date(now()).toISOString());
}

export function createSellaStatusHandler({ load = fetchSellaStatus, now = Date.now }: {
  load?: () => Promise<SellaPreview>; now?: () => number;
} = {}) {
  return createStatusHandler({ label: 'Sella status', load, now, freshUntil: snapshot => sellaReportLife(snapshot)?.freshUntil ?? null });
}
