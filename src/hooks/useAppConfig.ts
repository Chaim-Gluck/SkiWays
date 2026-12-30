import { useEffect, useState } from 'react';
import { fetchAndroidResortStatus, isAndroidApp } from '../native/android';
import { APP_CONFIG_PATH, loadAppConfig, readAppConfig, rememberAppConfig, type AppConfig } from '../state/appConfig';

const RECHECK_MS = 10 * 60_000;

/** Follows the server's switches: at start, then whenever the app comes back into view. */
export function useAppConfig(): AppConfig {
  const [config, setConfig] = useState(loadAppConfig);
  useEffect(() => {
    let disposed = false;
    let askedAt = -Infinity;
    const check = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - askedAt < RECHECK_MS) return;
      askedAt = Date.now();
      try {
        const load = isAndroidApp ? fetchAndroidResortStatus : fetch;
        const response = await load(APP_CONFIG_PATH, { method: 'GET', cache: 'no-store' });
        const answer = response.ok ? readAppConfig(await response.json()) : null;
        if (disposed || !answer) return;
        rememberAppConfig(answer);
        setConfig(answer);
      } catch { /* Keep the last answer. */ }
    };
    void check();
    document.addEventListener('visibilitychange', check);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  return config;
}
