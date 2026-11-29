import { assessMadonnaObservation, type MadonnaPreview } from '../src/dev/madonnaStatus.ts';
import { fetchMadonnaStatus, OperatorBackoff } from './madonnaUpstream.ts';

const REFRESH_MS = 60_000;

interface StatusHandlerOptions {
  enabled: () => boolean;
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
  enabled, load = fetchMadonnaStatus, now = Date.now,
}: StatusHandlerOptions) {
  let latest: { snapshot: MadonnaPreview; expiresAt: number } | undefined;
  let inFlight: Promise<MadonnaPreview> | undefined;
  let retryAt = -Infinity;

  const unavailable = () => reply(503, { error: 'upstream' }, {
    'Retry-After': String(Math.max(1, Math.ceil((retryAt - now()) / 1_000))),
  });

  return async (method: string, logError: (message: string) => void) => {
    if (!enabled()) return reply(404, { error: 'unavailable' });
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
          const observation = assessMadonnaObservation(snapshot, finished);
          if ((observation.reason !== 'ready' && observation.reason !== 'before-window')
              || observation.validUntil === null) throw new Error('Operator pages did not form a same-day snapshot');
          latest = { snapshot, expiresAt: Math.min(finished + REFRESH_MS, observation.validUntil) };
          return snapshot;
        } catch (error) {
          if (error instanceof OperatorBackoff && error.retryAt !== null) retryAt = Math.max(retryAt, error.retryAt);
          logError(`[Madonna status] ${error instanceof Error ? error.message : String(error)}`);
          throw error;
        }
      })().finally(() => { inFlight = undefined; });
    }
    try {
      const snapshot = await inFlight;
      return enabled() ? reply(200, snapshot) : reply(404, { error: 'unavailable' });
    } catch {
      return unavailable();
    }
  };
}
