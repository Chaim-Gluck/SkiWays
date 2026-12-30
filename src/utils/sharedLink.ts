/** The part of a link to our own site that the app understands, or null for any other address. */
export function sharedLinkQuery(link: string | null | undefined, origin: string | null): string | null {
  if (!link || !origin) return null;
  try {
    const url = new URL(link);
    return url.origin === origin && url.pathname === '/' && url.search ? url.search : null;
  } catch {
    return null;
  }
}

export interface MapLink {
  resortId?: string;
  lon?: number;
  lat?: number;
  zoom?: number;
  toLat?: number;
  toLon?: number;
  toName?: string;
}

/**
 * Optional map deep-link from the URL, e.g. `?resort=cervinia-zermatt&at=45.897,7.658&z=18`.
 * `at` is "lat,lon". Used to jump the map straight to a spot (e.g. to verify a slope's arrow).
 *
 * A shared-location link additionally carries `to=lat,lon` (a destination to navigate to) and an
 * optional `name` label, e.g. `?resort=cervinia-zermatt&to=45.897,7.658&name=Meet%20here`.
 */
export function parseMapLink(search: string): MapLink {
  const parseLatLon = (v: string | null): [number, number] | undefined => {
    if (!v) return undefined;
    const [a, b] = v.split(',').map((s) => parseFloat(s.trim()));
    return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : undefined;
  };
  try {
    const q = new URLSearchParams(search);
    const resortId = q.get('resort') ?? undefined;
    let lon: number | undefined;
    let lat: number | undefined;
    const at = parseLatLon(q.get('at'));
    if (at) [lat, lon] = at;
    let toLat: number | undefined;
    let toLon: number | undefined;
    const to = parseLatLon(q.get('to'));
    if (to) {
      [toLat, toLon] = to;
      // A shared destination also centres the map there when no explicit `at` was given.
      if (lat == null) [lat, lon] = to;
    }
    const toName = q.get('name') ?? undefined;
    const z = q.get('z');
    const zoom = z != null && Number.isFinite(parseFloat(z)) ? parseFloat(z) : undefined;
    return { resortId, lon, lat, zoom, toLat, toLon, toName };
  } catch {
    return {};
  }
}
