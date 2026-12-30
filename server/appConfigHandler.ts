import { statusReply, type StatusReply } from './statusHandler.ts';

/**
 * Switches the owner can change in the server's settings, without releasing the website or the Android app:
 * SATELLITE=off hides the satellite photos. LIVE_OFF=soelden,monterosa-ski stops those live reports.
 * ANDROID_APP=on offers the Google Play link to people who open a shared place in an Android browser;
 * "on, watch" also mentions the watch app, once that is published too.
 */
type Settings = Record<string, string | undefined>;
const setting = (value: string | undefined) => value?.trim().toLowerCase() ?? '';
const list = (value: string | undefined) => setting(value).split(/[\s,;]+/).filter(Boolean);
const liveOff = (env: Settings) => list(env.LIVE_OFF);

export function appConfig(method: string, env: Settings = process.env): StatusReply {
  if (method !== 'GET') return statusReply(405, { error: 'method' }, { Allow: 'GET' });
  const app = list(env.ANDROID_APP);
  return statusReply(200, {
    satellite: setting(env.SATELLITE) !== 'off', liveOff: liveOff(env),
    androidApp: app.includes('on'), watchApp: app.includes('on') && app.includes('watch'),
  });
}

/** Refuses here as well, so a report also stops for app versions that don't know the switch. */
export function liveReportOff(resortId: string | undefined, env: Settings = process.env): StatusReply | undefined {
  return resortId && liveOff(env).includes(resortId) ? statusReply(404, { error: 'resort' }) : undefined;
}
