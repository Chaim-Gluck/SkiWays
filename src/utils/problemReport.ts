/** Where problem reports go. Built into each release, so changing it needs one. */
export const REPORT_EMAIL = 'skiways.app@gmail.com';

export interface ReportSubject {
  /** The piste or lift, as the map names it. */
  terrain?: string;
  /** Where it was tapped. Never the skier's own position. */
  point?: { lat: number; lon: number };
}

/** A short, readable "Chrome 140 on Windows" from the browser's own description. */
export function browserLabel(userAgent: string): string {
  const system = /iPhone|iPad/.exec(userAgent)?.[0] ?? (/Android/.test(userAgent) ? 'Android' : /Windows/.test(userAgent) ? 'Windows'
    : /Macintosh/.test(userAgent) ? 'Mac' : /Linux/.test(userAgent) ? 'Linux' : '');
  const known = [['Edge', /Edg\w*\/(\d+)/], ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/],
    ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+)/]] as const;
  for (const [name, pattern] of known) {
    const version = pattern.exec(userAgent)?.[1];
    if (version) return [`${name} ${version}`, system].filter(Boolean).join(' on ');
  }
  return system || 'Unknown browser';
}

/** Everything the app adds, line by line. The window shows exactly this before anything is sent. */
export function reportDetails({ terrain, point }: ReportSubject, resort: string | undefined, version: string, device: string): string[] {
  return [
    terrain, resort, point && `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`, `SkiWays ${version} \u00b7 ${device}`,
  ].filter((line): line is string => !!line);
}

export function reportMailto(details: readonly string[], prompt: string): string {
  // The piste or lift, or else the resort. The body has the rest.
  const subject = `SkiWays: ${details.length > 1 ? details[0] : 'problem'}`;
  const body = `${prompt}\n\n\n\n---\n${details.join('\n')}`;
  return `mailto:${REPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/g, '\r\n'))}`;
}
