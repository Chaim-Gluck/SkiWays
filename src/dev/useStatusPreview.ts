import { useCallback, useEffect, useRef, useState } from 'react';
import { loadDevStatusSnapshot, PilotRequestError, type DevStatusSource, type PilotRequestErrorCode } from './statusRequest';
export type { DevStatusSource } from './statusRequest';

/** Callers pass null when the source is disabled for this build. */
export function useStatusPreview<T>(resortId: string, source: DevStatusSource<T> | null, autoLoad = false) {
  const available = source?.resortId === resortId;
  const [stored, setStored] = useState<{ resortId: string; source: DevStatusSource<T>; snapshot: T } | null>(null);
  const storedRef = useRef(stored);
  const [error, setError] = useState<PilotRequestErrorCode | null>(null);
  const [snapshotBlocked, setSnapshotBlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const pending = useRef<AbortController | null>(null);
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
    setSnapshotBlocked(false);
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
        setSnapshotBlocked(false);
        setNow(Date.now());
      }
    } catch (error) {
      if (!controller.signal.aborted && activeResort.current === resortId && activeSource.current === source) {
        const code = error instanceof PilotRequestError ? error.code : 'network';
        setError(code);
        // A cooldown rejects the attempt without checking the operator. It also must not
        // reactivate a snapshot blocked by an earlier real failure.
        if (code !== 'rateLimited') setSnapshotBlocked(true);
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

  return { available, snapshot, error, snapshotBlocked, busy, now, setNow, refresh };
}
