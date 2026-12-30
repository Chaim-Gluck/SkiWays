import { Capacitor, CapacitorHttp, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { LockedReading, LockedTrip } from '../routing/lockedNavigation';
import type { PreviewCommand } from '../routing/lockedPreview';
import { sharedLinkQuery } from '../utils/sharedLink';

export const isAndroidApp = Capacitor.getPlatform() === 'android';
const configuredOrigin = import.meta.env?.VITE_ANDROID_WEB_ORIGIN;
export const androidWebOrigin = isAndroidApp && typeof configuredOrigin === 'string'
  && /^https:\/\/[a-z0-9.-]+$/i.test(configuredOrigin) ? configuredOrigin : null;

export interface AndroidAppVersion {
  name: string;
  code: number;
  /** The phone's Android version and model, for problem reports. */
  system?: string;
}

export const AndroidVersion = registerPlugin<{
  getVersion(): Promise<AndroidAppVersion>;
}>('SkiWaysAppVersion');

const AndroidShare = registerPlugin<{ share(options: { title: string; text: string }): Promise<void> }>('SkiWaysShare');

/** Android's WebView has no navigator.share. False when the share list couldn't open, so the caller can copy instead. */
export async function shareOnAndroid(text: string): Promise<boolean> {
  if (!isAndroidApp) return false;
  try {
    await AndroidShare.share({ title: 'SkiWays', text });
    return true;
  } catch {
    return false;
  }
}

const SharedLinks = registerPlugin<{
  take(): Promise<{ url?: string }>;
  addListener(event: 'link', listener: (link: { url: string }) => void): Promise<PluginListenerHandle>;
}>('SkiWaysSharedLinks');

/** When a shared link started the app, put its query in the address, where the web app looks for it too. */
export async function openLaunchLink(): Promise<void> {
  if (!androidWebOrigin) return;
  try {
    const query = sharedLinkQuery((await SharedLinks.take()).url, androidWebOrigin);
    if (query) window.history.replaceState(null, '', `/${query}`);
  } catch (error) {
    console.warn('Could not read the link that opened the app.', error);
  }
}

/** Shared links tapped while the app is already open. */
export function onSharedLink(listener: (query: string) => void): () => void {
  if (import.meta.env?.DEV) {
    // Lets the card be tried in a desktop browser, where a real link opens a tab of its own.
    const simulate = (event: Event) => listener((event as CustomEvent<string>).detail);
    window.addEventListener('skiways:shared-link', simulate);
    return () => window.removeEventListener('skiways:shared-link', simulate);
  }
  if (!androidWebOrigin) return () => {};
  const handle = SharedLinks.addListener('link', ({ url }) => {
    const query = sharedLinkQuery(url, androidWebOrigin);
    if (query) listener(query);
  });
  return () => { void handle.then(item => item.remove()); };
}

export interface AndroidVoice {
  id: string;
  lang: string;
}

export const AndroidSpeech = registerPlugin<{
  selectVoice(options: { language: string }): Promise<AndroidVoice>;
  speak(options: { voice: string; text: string }): Promise<void>;
  stop(): Promise<void>;
}>('SkiWaysSpeech');

export type AndroidNavigationState =
  | (Omit<LockedReading, 'utterance' | 'etaAtMs'> & { active: true; id: string; etaClock?: string; voiceStatus: 'off' | 'starting' | 'retry' | 'ready' })
  | (Partial<Pick<LockedReading, 'playback' | 'position' | 'snap'>> & { active: false; id?: string; failed?: boolean; starting?: boolean });

export const AndroidNavigation = registerPlugin<{
  start(trip: LockedTrip): Promise<void>;
  stop(options?: { id?: string }): Promise<void>;
  update(options: { id: string; blocked: boolean; expiresAt: number | null; voice: boolean; retryVoice?: boolean }): Promise<void>;
  controlPreview(options: { id: string; command: PreviewCommand; factor?: number }): Promise<{ applied: boolean; state: AndroidNavigationState }>;
  getState(): Promise<AndroidNavigationState>;
  addListener(event: 'state', listener: (state: AndroidNavigationState) => void): Promise<PluginListenerHandle>;
}>('SkiWaysLockedNavigation');

/** Restrict the native HTTPS bridge to known public endpoints. */
export async function fetchAndroidResortStatus(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (!androidWebOrigin || typeof input !== 'string'
      || !/^\/api\/(app-config|madonna-status|sella-status|resort-status\/[a-z0-9-]{1,40})$/.test(input) || init?.method !== 'GET') {
    throw new Error('Android live status endpoint is not configured');
  }
  init?.signal?.throwIfAborted();
  const result = await CapacitorHttp.get({
    url: androidWebOrigin + input, responseType: 'json', headers: { Accept: 'application/json' },
    connectTimeout: 10_000, readTimeout: 25_000, disableRedirects: true,
  });
  init?.signal?.throwIfAborted();
  const type = new Headers(result.headers).get('content-type');
  return new Response(result.status === 204 || result.status === 304 ? null : JSON.stringify(result.data), {
    status: result.status, headers: type ? { 'Content-Type': type } : undefined,
  });
}
