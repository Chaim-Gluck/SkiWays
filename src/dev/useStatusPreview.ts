import { useCallback, useEffect, useRef, useState } from 'react';
import { loadDevStatusSnapshot, PilotRequestError, type DevStatusSource, type PilotRequestErrorCode } from './statusRequest';
export type { DevStatusSource } from './statusRequest';

const OVERDUE_RETRY_MS = 5 * 60_000;

/** Callers pass null when the source is disabled for this build. */
export function useStatusPreview<T>(resortId: string, source: DevStatusSource<T> | null, autoLoad = false) {
  const available = source?.resortId === resortId;
  const [stored, setStored] = useState<{ resortId: string; source: DevStatusSource<T>; snapshot: T } | null>(null);
  const storedRef = useRef(stored);
  const [error, setError] = useState<PilotRequestErrorCode | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const pending = useRef<AbortController | null>(null);
  const attemptedAt = useRef(-Infinity);
  const activeResort = useRef(resortId);
  const activeSource = useRef(source);
  activeResort.current = resortId;
  activeSource.current = source;
  const snapshot = available && stored?.resortId === resortId && stored.source === source ? stored.snapshot : null;

  useEffect(() => {
    pending.current?.abort();
    pending.current = null;
    storedRef.current = null;
    setStored(null);
    setError(null);
    setBusy(false);
    setNow(Date.now());
  }, [resortId, source]);
  useEffect(() => () => { pending.current?.abort(); }, []);
  useEffect(() => {
    if (!available || !snapshot) return;
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 15_000);
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [available, snapshot]);

  const refresh = useCallback(async () => {
    if (!available || !source || pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    attemptedAt.current = Date.now();
    setBusy(true);
    setError(null);
    try {
      const previous = storedRef.current;
      const next = await loadDevStatusSnapshot(
        source, previous?.resortId === resortId && previous.source === source ? previous.snapshot : null, controller.signal,
      );
      if (!controller.signal.aborted && activeResort.current === resortId && activeSource.current === source) {
        const result = { resortId, source, snapshot: next };
        storedRef.current = result;
        setStored(result);
        setNow(Date.now());
      }
    } catch (error) {
      if (!controller.signal.aborted && activeResort.current === resortId && activeSource.current === source) {
        // The last report stays in use: known closures beat none while a newer one can't be fetched.
        setError(error instanceof PilotRequestError ? error.code : 'network');
      }
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        if (!controller.signal.aborted) setBusy(false);
      }
    }
  }, [available, source, resortId]);

  useEffect(() => {
    if (!available || !autoLoad) return;
    // Let Strict Mode clean up its first mount without issuing a duplicate refresh.
    const timer = window.setTimeout(() => { void refresh(); }, 0);
    return () => window.clearTimeout(timer);
  }, [available, autoLoad, refresh]);

  const freshUntil = snapshot && source?.freshUntil ? source.freshUntil(snapshot) : null;
  useEffect(() => {
    if (!autoLoad || freshUntil === null || now < freshUntil || document.visibilityState === 'hidden'
        || now - attemptedAt.current < OVERDUE_RETRY_MS) return;
    void refresh();
  }, [autoLoad, freshUntil, now, refresh]);

  /** Starts a refresh unless one was tried within `ms`. True while a newer report is on its way. */
  const refreshIfOlder = useCallback((ms: number) => {
    if (!available) return false;
    if (!pending.current && Date.now() - attemptedAt.current >= ms) void refresh();
    return pending.current !== null;
  }, [available, refresh]);

  return { available, snapshot, error, busy, now, setNow, refresh, refreshIfOlder };
}
