import type { IncomingMessage } from 'node:http';

const LOCAL_ADDRESSES = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export function localRequest(req: IncomingMessage): boolean {
  if (!LOCAL_ADDRESSES.has(req.socket.remoteAddress ?? '') || !req.headers.host) return false;
  try {
    const target = new URL(`http://${req.headers.host}`);
    if (!LOCAL_HOSTS.has(target.hostname) || target.username || target.password
        || target.pathname !== '/' || target.search || target.hash
        || /[/\\?#\s]/.test(req.headers.host)) return false;
    const origin = req.headers.origin;
    if (origin) {
      const caller = new URL(origin);
      if (!['http:', 'https:'].includes(caller.protocol) || caller.origin !== origin || caller.host !== target.host) return false;
    }
    const site = req.headers['sec-fetch-site'];
    return (!site || site === 'same-origin') && req.headers['x-skiways-pilot'] === 'manual';
  } catch {
    return false; // Malformed Host/Origin is an access denial, never a proxy target.
  }
}
