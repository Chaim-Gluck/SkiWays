import { useCallback, useEffect, useRef, useState } from 'react';
import { AndroidNavigation, isAndroidApp, type AndroidNavigationState } from '../native/android';
import type { LockedTrip } from '../routing/lockedNavigation';
import type { Route } from '../types/domain';

export function useAndroidTrip(route: Route | null) {
  const active = useRef<{ route: Route; id: string; preview?: boolean } | null>(null);
  const [snapshot, setSnapshot] = useState<AndroidNavigationState | null>(null);
  const acceptSnapshot = useCallback((data: AndroidNavigationState) => {
    if (!active.current || data.id !== active.current.id) return false;
    setSnapshot(previous => {
      if (previous && previous.id === data.id && previous.playback && data.active) {
        // A command reply can arrive behind a newer state event. Don't rewind playback or
        // revive a service that already stopped while the reply was in flight.
        if ((!previous.active && !previous.starting) || (previous.position?.ts ?? 0) > (data.position?.ts ?? 0)) return previous;
      }
      return data;
    });
    return true;
  }, []);
  useEffect(() => {
    if (!isAndroidApp) return;
    let disposed = false;
    const accept = (data: AndroidNavigationState) => {
      if (!disposed) acceptSnapshot(data);
    };
    const listener = AndroidNavigation.addListener('state', accept);
    void listener.catch(error => console.warn('Android navigation events unavailable', error));
    const sync = () => {
      if (document.visibilityState === 'visible') {
        void AndroidNavigation.getState().then(accept, error => console.warn('Android navigation state unavailable', error));
      }
    };
    document.addEventListener('visibilitychange', sync);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', sync);
      void listener.then(handle => handle.remove()).catch(error => console.warn('Could not remove Android navigation observer', error));
    };
  }, [acceptSnapshot]);

  const start = useCallback((route: Route, trip: LockedTrip) => {
    if (!isAndroidApp) return;
    const previous = active.current;
    active.current = { route, id: trip.id, preview: !!trip.preview };
    setSnapshot(state => ({
      active: false, id: trip.id, starting: true,
      ...(trip.preview && { playback: trip.preview.progress, position: state?.position, snap: state?.snap }),
    }));
    // Silence any previous route before requesting a replacement.
    if (previous) void AndroidNavigation.update({
      id: previous.id, blocked: true, expiresAt: null, voice: false,
    }).catch(error => console.warn('Could not pause the replaced Android route', error));
    void AndroidNavigation.start(trip).catch(error => {
      if (active.current?.id !== trip.id) return;
      console.warn('Could not start locked-screen navigation', error);
      void AndroidNavigation.stop({ id: trip.id }).catch(stopError => console.warn('Could not stop Android navigation', stopError));
      setSnapshot({ active: false, id: trip.id, failed: true });
    });
  }, []);

  const stop = useCallback(() => {
    if (!isAndroidApp) return;
    active.current = null;
    setSnapshot(null);
    void AndroidNavigation.stop().catch(error => console.warn('Could not stop Android navigation', error));
  }, []);

  const update = useCallback((id: string, blocked: boolean, expiresAt: number | null, voice: boolean, retryVoice = false) => {
    if (active.current?.id !== id) return;
    void AndroidNavigation.update({ id, blocked, expiresAt, voice, retryVoice })
      .catch(error => console.warn('Could not update Android navigation', error));
  }, []);

  const trip = active.current?.route === route ? active.current : null;
  const state = trip && snapshot?.id === trip.id ? snapshot : null;
  return { id: trip?.id ?? null, preview: !!trip?.preview, state, start, stop, update, acceptSnapshot };
}
