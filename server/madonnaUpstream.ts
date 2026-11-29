import { MADONNA_LIFTS_URL, MADONNA_PISTES_URL } from '../src/dev/madonnaStatus.ts';
import { boundedText } from './boundedText.ts';
import { MADONNA_MAX_HTML_BYTES, parseMadonnaPages } from './madonnaHtml.ts';

export class OperatorBackoff extends Error {
  readonly retryAt: number | null;
  constructor(status: number, header: string | null, now: number) {
    super(`Operator returned HTTP ${status}`);
    const retryAt = header && /^\d+$/.test(header) ? now + Number(header) * 1_000 : Date.parse(header ?? '');
    this.retryAt = Number.isSafeInteger(retryAt) && retryAt > now ? retryAt : null;
  }
}

export async function fetchMadonnaStatus(fetcher = fetch, now = Date.now) {
  async function page(url: typeof MADONNA_LIFTS_URL | typeof MADONNA_PISTES_URL) {
    const response = await fetcher(url, {
      method: 'GET', headers: { Accept: 'text/html' },
      redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok || response.redirected) {
      await response.body?.cancel();
      const retryAfter = response.headers.get('retry-after');
      if (response.status === 429 || (response.status === 503 && retryAfter)) {
        throw new OperatorBackoff(response.status, retryAfter, now());
      }
      throw new Error(`${url}: unexpected HTTP ${response.status}${response.redirected ? ' redirect' : ''}`);
    }
    const html = await boundedText(response, 'text/html', MADONNA_MAX_HTML_BYTES);
    return { html, fetchedAt: new Date(now()).toISOString() };
  }

  const lifts = await page(MADONNA_LIFTS_URL);
  const pistes = await page(MADONNA_PISTES_URL);
  return parseMadonnaPages(lifts.html, pistes.html, { lifts: lifts.fetchedAt, pistes: pistes.fetchedAt });
}
