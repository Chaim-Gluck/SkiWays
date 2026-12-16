import { useCallback, useEffect, useState } from 'react';

type WatchMode = 'normal' | 'fresh';

/** A single live-position sample (subset of the Geolocation API, normalized). */
export interface LivePosition {
  lon: number;
  lat: number;
  /** Horizontal accuracy in metres (95% confidence). */
  accuracy: number;
  /** Compass heading in degrees (0 = north), or null when unknown/stationary. */
  heading: number | null;
  /** Ground speed in m/s, or null when unknown. */
  speed: number | null;
  ts: number;
}

export interface LiveLocation {
  position: LivePosition | null;
  tracking: boolean;
  error: string | null;
  errorCode: number | null;
  start: (mode?: WatchMode) => void;
  stop: () => void;
}

/**
 * Continuous geolocation via `watchPosition`. Starts only when `start()` is called
 * (a user gesture), streams normalized samples, and cleans up the watch on stop/unmount.
 */
export function useLiveLocation(): LiveLocation {
  const [position, setPosition] = useState<LivePosition | null>(null);
  const [watchMode, setWatchMode] = useState<WatchMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<number | null>(null);

  useEffect(() => {
    if (!watchMode) return;
    if (!('geolocation' in navigator)) {
      setError('Geolocation is not available in this browser.');
      setWatchMode(null);
      return;
    }
    let active = true;
    const id = navigator.geolocation.watchPosition(
      (p) => {
        if (!active) return;
        const h = p.coords.heading;
        setPosition({
          lon: p.coords.longitude,
          lat: p.coords.latitude,
          accuracy: p.coords.accuracy,
          heading: h != null && !Number.isNaN(h) ? h : null,
          speed: p.coords.speed,
          ts: p.timestamp,
        });
      },
      (e) => {
        // A watch can still deliver a fresh fix after a transient error. The resume dialog
        // owns the acquisition deadline; a permission denial, however, cannot recover.
        if (!active || (watchMode === 'fresh' && e.code !== 1)) return;
        setError(e.message || 'Could not get your location.');
        setErrorCode(e.code);
        setWatchMode(null);
      },
      { enableHighAccuracy: true, maximumAge: watchMode === 'fresh' ? 0 : 1000, timeout: 12000 },
    );
    return () => {
      active = false;
      navigator.geolocation.clearWatch(id);
    };
  }, [watchMode]);

  const start = useCallback((mode: WatchMode = 'normal') => {
    setError(null);
    setErrorCode(null);
    if (mode === 'fresh') setPosition(null);
    setWatchMode(mode);
  }, []);
  const stop = useCallback(() => {
    setWatchMode(null);
    setPosition(null);
  }, []);

  return { position, tracking: watchMode !== null, error, errorCode, start, stop };
}
