import { appendFile, writeFile } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const MARKER = '/web-version.json';
const VERSION_PATTERN = /^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$/u;

function parseVersion(version) {
  const match = typeof version === 'string' && VERSION_PATTERN.exec(version);
  if (!match || match[0] !== version) throw new Error('Expected a web version in X.Y.Z format.');
  return match.slice(1).map(part => BigInt(part));
}

export function nextWebVersion(published, override = '') {
  const current = published === null ? null : parseVersion(published);
  if (override === '') {
    if (!current) return '1.0.0';
    const [major, minor, patch] = current;
    return `${major}.${minor}.${patch + 1n}`;
  }
  const next = parseVersion(override);
  if (current) {
    const firstDifference = next.findIndex((part, index) => part !== current[index]);
    if (firstDifference === -1 || next[firstDifference] < current[firstDifference]) {
      throw new Error(`The requested web version must be higher than the published version (${published}).`);
    }
  }
  return override;
}

export async function readPublishedWebVersion(origin, fetchVersion = fetch) {
  if (!origin) throw new Error('Set the WEB_PRODUCTION_ORIGIN repository variable before deploying.');
  const url = new URL(origin);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('WEB_PRODUCTION_ORIGIN must be an HTTPS origin with no path or credentials.');
  }
  const response = await fetchVersion(new URL(MARKER, url), {
    redirect: 'error',
    headers: { 'Cache-Control': 'no-cache, no-store' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`Reading the published web version failed (HTTP ${response.status}).`);
  const type = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type === 'text/html' && (await response.text()).includes('<title>SkiWays - navigate the slopes</title>')) {
    // The pre-versioning site serves its index as the SPA fallback at this path.
    return null;
  }
  if (type !== 'application/json') throw new Error('The production site did not return a web version marker.');
  const marker = await response.json();
  parseVersion(marker?.version);
  return marker.version;
}

async function main(command) {
  const { WEB_PRODUCTION_ORIGIN, WEB_VERSION_OVERRIDE, VITE_WEB_VERSION, GITHUB_OUTPUT } = process.env;
  if (command === 'resolve') {
    const version = nextWebVersion(await readPublishedWebVersion(WEB_PRODUCTION_ORIGIN), WEB_VERSION_OVERRIDE);
    console.log(`Deploying web version ${version}`);
    await appendFile(GITHUB_OUTPUT, `version=${version}\n`);
  } else if (command === 'write') {
    parseVersion(VITE_WEB_VERSION);
    await writeFile(new URL(`../../dist${MARKER}`, import.meta.url), `${JSON.stringify({ version: VITE_WEB_VERSION })}\n`);
  } else if (command === 'verify') {
    parseVersion(VITE_WEB_VERSION);
    for (let attempt = 0; attempt < 6; attempt++) {
      if (attempt) await setTimeout(5_000);
      if (await readPublishedWebVersion(WEB_PRODUCTION_ORIGIN) === VITE_WEB_VERSION) return;
    }
    throw new Error(`Production did not serve the expected web version ${VITE_WEB_VERSION}.`);
  } else {
    throw new Error('Expected a web version command: resolve, write, or verify.');
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main(process.argv[2]);
}
