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
