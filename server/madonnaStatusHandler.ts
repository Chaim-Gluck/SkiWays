import { madonnaReportLife, type MadonnaPreview } from '../src/dev/madonnaStatus.ts';
import { fetchMadonnaStatus, OperatorBackoff } from './madonnaUpstream.ts';
import { FIRST_RETRY_MS } from './statusHandler.ts';

const REFRESH_MS = 60_000;

interface StatusHandlerOptions {
  load?: () => Promise<MadonnaPreview>;
  now?: () => number;
}

function reply(status: number, body: unknown, headers: Record<string, string> = {}): {
  status: number; headers: Record<string, string>; body: string;
} {
  return {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
    body: JSON.stringify(body),
  };
}

export function createMadonnaStatusHandler({
  load = fetchMadonnaStatus, now = Date.now,
}: StatusHandlerOptions = {}) {
  let latest: { snapshot: MadonnaPreview; expiresAt: number } | undefined;
  let inFlight: Promise<MadonnaPreview> | undefined;
  let retryAt = -Infinity;
  let failures = 0;

  const unavailable = () => reply(503, { error: 'upstream' }, {
    'Retry-After': String(Math.max(1, Math.ceil((retryAt - now()) / 1_000))),
  });

  return async (method: string, logError: (message: string) => void) => {
    if (method !== 'GET') return reply(405, { error: 'method' }, { Allow: 'GET' });
    const at = now();
    if (latest && at < latest.expiresAt) return reply(200, latest.snapshot);
    if (!inFlight) {
      if (at < retryAt) return unavailable();
      retryAt = at + REFRESH_MS;
      inFlight = (async () => {
        try {
          const snapshot = await load();
          const finished = now();
          const life = madonnaReportLife(snapshot);
          if (!life) throw new Error('Operator pages have no usable retrieval time');
          // Never serve a report from before opening to someone asking after it.
          latest = { snapshot, expiresAt: Math.min(finished + REFRESH_MS, life.freshUntil) };
          failures = 0;
          return snapshot;
        } catch (error) {
          if (error instanceof OperatorBackoff) retryAt = Math.max(retryAt, error.retryAt ?? retryAt);
          else if (++failures === 1) retryAt = now() + FIRST_RETRY_MS;
          logError(`[Madonna status] ${error instanceof Error ? error.message : String(error)}`);
          throw error;
        }
      })().finally(() => { inFlight = undefined; });
    }
    try {
      const snapshot = await inFlight;
      return reply(200, snapshot);
    } catch {
      return unavailable();
    }
  };
}
