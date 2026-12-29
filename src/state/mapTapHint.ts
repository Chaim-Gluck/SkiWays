const KEY = 'skiwaze.mapTapHintSeen';

/** The "tap a piste or lift" hint is for newcomers: once used or closed, it never returns. */
export function mapTapHintSeen(): boolean {
  try { return localStorage.getItem(KEY) !== null; } catch { return true; }
}

export function rememberMapTapHint(): void {
  try { localStorage.setItem(KEY, '1'); } catch { /* It may show again next visit. */ }
}
