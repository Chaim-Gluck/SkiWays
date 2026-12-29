import { OperatorBackoff } from './madonnaUpstream.ts';

const REFRESH_MS = 60_000;
/** A first failure is usually a timeout, so the app may ask again soon. Repeated ones wait the full minute. */
export const FIRST_RETRY_MS = 10_000;

export interface StatusReply { status: number; body: string; headers: Record<string, string> }

export function statusReply(status: number, body: unknown, headers: Record<string, string> = {}): StatusReply {
  return {
    status, body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff', ...headers },
  };
}

/** On-demand fetch shared for a minute per server instance, never across the resort's opening. */
export function createStatusHandler<T>({ label, load, freshUntil, now = Date.now }: {
  label: string; load: () => Promise<T>; freshUntil: (snapshot: T) => number | null; now?: () => number;
}) {
  let latest: { snapshot: T; expiresAt: number } | undefined;
  let inFlight: Promise<T> | undefined;
  let retryAt = -Infinity;
  let failures = 0;
  const cooldown = () => statusReply(429, { error: 'rateLimited' }, {
    'Retry-After': String(Math.max(1, Math.ceil((retryAt - now()) / 1_000))),
  });

  return async (method: string, logError: (message: string) => void): Promise<StatusReply> => {
    if (method !== 'GET') return statusReply(405, { error: 'method' }, { Allow: 'GET' });
    const at = now();
    if (latest && at < latest.expiresAt) return statusReply(200, latest.snapshot);
    if (!inFlight) {
      if (at < retryAt) return cooldown();
      retryAt = at + REFRESH_MS;
      inFlight = (async () => {
        try {
          const snapshot = await load();
          const finished = now();
          const due = freshUntil(snapshot);
          if (due === null) throw new Error('The report has no usable retrieval time');
          latest = { snapshot, expiresAt: Math.min(finished + REFRESH_MS, due) };
          failures = 0;
          return snapshot;
        } catch (error) {
          if (error instanceof OperatorBackoff) retryAt = Math.max(retryAt, error.retryAt ?? now() + REFRESH_MS);
          else if (++failures === 1) retryAt = now() + FIRST_RETRY_MS;
          logError(`[${label}] ${error instanceof Error ? error.message : String(error)}`);
          throw error;
        }
      })().finally(() => { inFlight = undefined; });
    }
    try {
      return statusReply(200, await inFlight);
    } catch (error) {
      return error instanceof OperatorBackoff ? cooldown() : statusReply(503, { error: 'upstream' });
    }
  };
}
