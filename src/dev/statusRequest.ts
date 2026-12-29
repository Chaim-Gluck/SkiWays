export type PilotRequestErrorCode = 'network' | 'upstream' | 'invalid' | 'rateLimited' | 'localOnly' | 'unavailable';

export class PilotRequestError extends Error {
  readonly code: PilotRequestErrorCode;
  constructor(code: PilotRequestErrorCode) {
    super(code);
    this.code = code;
  }
}

export interface DevStatusSource<T> {
  resortId: string;
  load: (signal: AbortSignal) => Promise<T>;
  retainMissing: (next: T, previous: T | null) => T;
  isDataError: (error: unknown) => boolean;
  /** When a newer report is due. The app then asks for one by itself. */
  freshUntil?: (snapshot: T) => number | null;
}

/** A first report that fails is worth one quiet retry before the app says live closures are unavailable. */
export const retriesQuietly = (code: PilotRequestErrorCode, failures: number, hasReport: boolean) =>
  !hasReport && failures === 1 && code !== 'unavailable' && code !== 'localOnly';

/** Finish validation/retention before a React state update, where errors cannot be caught. */
export async function loadDevStatusSnapshot<T>(
  source: DevStatusSource<T>, previous: T | null, signal: AbortSignal,
): Promise<T> {
  try {
    const next = await source.load(signal);
    signal.throwIfAborted();
    return source.retainMissing(next, previous);
  } catch (error) {
    if (source.isDataError(error)) throw new PilotRequestError('invalid');
    throw error;
  }
}

export async function requestStatusPreview<T>(
  path: string, signal: AbortSignal, read: (value: unknown) => T,
  isDataError: (error: unknown) => boolean, fetcher: typeof fetch = fetch, method: 'POST' | 'GET' = 'POST',
): Promise<T> {
  const response = await fetcher(path, {
    method, ...(method === 'POST' ? { headers: { 'X-SkiWays-Pilot': 'manual' } } : {}),
    credentials: 'omit', cache: 'no-store', mode: 'same-origin', redirect: 'error',
    signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]),
  });
  if (!response.ok) {
    if (method === 'GET' && response.status === 404) throw new PilotRequestError('unavailable');
    if (response.status === 429) throw new PilotRequestError('rateLimited');
    if (response.status === 403) throw new PilotRequestError('localOnly');
    throw new PilotRequestError('upstream');
  }
  if (response.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
    throw new PilotRequestError('invalid');
  }
  try {
    return read(await response.json());
  } catch (error) {
    if (isDataError(error) || error instanceof SyntaxError) throw new PilotRequestError('invalid');
    throw error;
  }
}
