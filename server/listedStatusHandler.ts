import { listedReportLife, type ListedPreview } from '../src/dev/listedStatus.ts';
import { boundedText } from './boundedText.ts';
import { OperatorBackoff } from './madonnaUpstream.ts';
import { createStatusHandler, statusReply } from './statusHandler.ts';
import { ARLBERG_PAGES, parseArlbergTables } from './arlbergHtml.ts';
import { GUDAURI_TIME_ZONE, parseGudauriStatus } from './gudauriJson.ts';
import { parseMonterosaPage } from './monterosaHtml.ts';
import { parseSoeldenPage } from './soeldenHtml.ts';
import { parseTonalePages } from './tonaleHtml.ts';
import { parseVerbierPage } from './verbierHtml.ts';
import { parseZermattLists, ZERMATT_PAGES } from './zermattHtml.ts';

interface ListedSource {
  pages: readonly string[];
  /** A page with lift hours only. Read after the others, as '' when it can't be loaded: the report must not wait for it. */
  timetable?: string;
  /** The pages are JSON tables that the operator's site itself asks for with POST. */
  tables?: boolean;
  /** The operator's own page asks for this JSON list. */
  json?: boolean;
  /** Only for a resort outside the Alps' time. */
  timeZone?: string;
  parse: (pages: readonly string[], retrievedAt: string) => ListedPreview;
}

/** Fixed operator pages only. A resort ID selects one; nothing from the request reaches the URL. */
export const LISTED_SOURCES: Readonly<Record<string, ListedSource>> = {
  'verbier-4vallees': {
    pages: ['https://verbier4vallees.ch/en/useful-information/live-information-winter'],
    parse: ([page], at) => parseVerbierPage(page, at),
  },
  soelden: {
    pages: ['https://www.soelden.com/en/live-information/status?card=lifts'], parse: ([page], at) => parseSoeldenPage(page, at),
  },
  'st-anton-arlberg': { pages: ARLBERG_PAGES, tables: true, parse: parseArlbergTables },
  'passo-tonale': {
    pages: ['https://www.pontedilegnotonale.com/en/ski-area/lifts/', 'https://www.pontedilegnotonale.com/en/ski-area/runs/'],
    parse: ([lifts, pistes], at) => parseTonalePages(lifts, pistes, at),
  },
  'monterosa-ski': {
    pages: ['https://monterosaski.eu/en/in-tempo-reale/skirama/monterosa-ski-3-valli'], parse: ([page, hours], at) => parseMonterosaPage(page, at, hours),
    timetable: 'https://monterosaski.eu/en/schedules-monterosa-ski-area-19384',
  },
  'cervinia-zermatt': { pages: ZERMATT_PAGES, json: true, parse: parseZermattLists },
  gudauri: {
    pages: ['https://mta.ski/api/operations-inventory?slug=gudauri-kobi&locale=en'], json: true, timeZone: GUDAURI_TIME_ZONE,
    parse: ([page], at) => parseGudauriStatus(page, at),
  },
};

async function fetchPage(page: string, tables: boolean, json: boolean, fetcher: typeof fetch, now: () => number): Promise<string> {
  const response = await fetcher(page, {
    method: tables ? 'POST' : 'GET', headers: { Accept: json ? 'application/json' : 'text/html' }, redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok || response.redirected) {
    const retryAfter = response.headers.get('retry-after');
    await response.body?.cancel();
    if (response.status === 429 || (response.status === 503 && retryAfter)) throw new OperatorBackoff(response.status, retryAfter, now());
    throw new Error(`Operator returned HTTP ${response.status}`);
  }
  return boundedText(response, json ? 'application/json' : 'text/html', 4 * 1024 * 1024);
}

/** Every page must load. The report counts from the start, so no item looks newer than it is. */
export async function fetchListedStatus({ pages, timetable, tables = false, json = tables, parse }: ListedSource, fetcher = fetch, now = Date.now): Promise<ListedPreview> {
  const at = new Date(now()).toISOString();
  const load = (page: string) => fetchPage(page, tables, json, fetcher, now);
  const [hours, ...loaded] = await Promise.all([timetable ? load(timetable).catch(() => '') : '', ...pages.map(load)]);
  return parse([...loaded, hours], at);
}

export function createListedStatusHandler({ fetcher = fetch, now = Date.now }: { fetcher?: typeof fetch; now?: () => number } = {}) {
  const handlers = new Map(Object.entries(LISTED_SOURCES).map(([resortId, source]) => [resortId, createStatusHandler({
    label: `${resortId} status`, now, load: () => fetchListedStatus(source, fetcher, now),
    freshUntil: snapshot => listedReportLife(snapshot, source.timeZone)?.freshUntil ?? null,
  })]));
  return async (resortId: string | undefined, method: string, logError: (message: string) => void) =>
    handlers.get(resortId ?? '')?.(method, logError) ?? statusReply(404, { error: 'resort' });
}
