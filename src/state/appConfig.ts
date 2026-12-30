export const APP_CONFIG_PATH = '/api/app-config';
export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.skiways.app';
const KEY = 'skiwaze.appConfig';

/** What the owner can switch on the server without a release. */
export interface AppConfig {
  satellite: boolean;
  /** Resorts whose live report is stopped. The app then treats them like any resort without one. */
  liveOff: readonly string[];
  /** The Android app is on Google Play, so it may be offered. */
  androidApp: boolean;
  /** The watch app is there too. */
  watchApp: boolean;
}

/** Until the server has answered once: no satellite photos and no store link. */
const FIRST: AppConfig = { satellite: false, liveOff: [], androidApp: false, watchApp: false };

/** Null when the reply isn't a complete answer. */
export function readAppConfig(value: unknown): AppConfig | null {
  const { satellite, liveOff, androidApp, watchApp } = (value ?? {}) as Record<string, unknown>;
  return typeof satellite === 'boolean' && typeof androidApp === 'boolean' && typeof watchApp === 'boolean'
    && Array.isArray(liveOff) && liveOff.every(id => typeof id === 'string') ? { satellite, liveOff, androidApp, watchApp } : null;
}

/** The server's last answer, which holds while it can't be reached. */
export function loadAppConfig(): AppConfig {
  try { return readAppConfig(JSON.parse(localStorage.getItem(KEY) ?? 'null')) ?? FIRST; } catch { return FIRST; }
}

export function rememberAppConfig(config: AppConfig): void {
  try { localStorage.setItem(KEY, JSON.stringify(config)); } catch { /* Asked again next visit. */ }
}
