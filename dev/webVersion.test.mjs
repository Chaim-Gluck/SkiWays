import assert from 'node:assert/strict';
import test from 'node:test';
import { nextWebVersion, readPublishedWebVersion } from '../.github/scripts/web-version.mjs';

const origin = 'https://skiways.example';
const json = (version) => () => Response.json({ version });

test('starts at 1.0.0 and only bumps the patch based on what actually went live', async () => {
  const legacy = () => new Response('<title>SkiWays - navigate the slopes</title>', {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });
  assert.equal(nextWebVersion(await readPublishedWebVersion(origin, legacy)), '1.0.0');
  const published = await readPublishedWebVersion(origin, (url, options) => {
    assert.equal(url.href, `${origin}/web-version.json`);
    assert.match(options.headers['Cache-Control'], /no-cache/);
    assert.equal(options.redirect, 'error');
    return json('1.0.9')();
  });
  assert.equal(nextWebVersion(published), '1.0.10');
  // A failed attempt does not change the live marker; the retry gets the same number.
  assert.equal(nextWebVersion(await readPublishedWebVersion(origin, json('1.0.9'))), '1.0.10');
  assert.equal(nextWebVersion(await readPublishedWebVersion(origin, json('1.0.10'))), '1.0.11');
});

test('allows a higher override and keeps incrementing that release line afterward', () => {
  assert.equal(nextWebVersion('1.0.99', '1.1.0'), '1.1.0');
  assert.equal(nextWebVersion('1.1.0'), '1.1.1');
  for (const version of ['1.0.99', '1.0.10']) {
    assert.throws(() => nextWebVersion('1.0.99', version), /must be higher/);
  }
  for (const version of ['1.2', '01.2.3', 'v1.2.3', '1.2.3\n']) {
    assert.throws(() => nextWebVersion(null, version), /X\.Y\.Z/);
  }
});

test('refuses to reset version numbering on an unreadable or unexpected response', async () => {
  await assert.rejects(readPublishedWebVersion(origin, () => new Response('missing', { status: 404 })), /HTTP 404/);
  await assert.rejects(readPublishedWebVersion(origin, json('bad')), /X\.Y\.Z/);
  await assert.rejects(readPublishedWebVersion(origin, () => new Response('<title>Other site</title>', {
    headers: { 'content-type': 'text/html' },
  })), /did not return a web version marker/);
  await assert.rejects(readPublishedWebVersion(undefined, json('1.0.0')), /WEB_PRODUCTION_ORIGIN/);
  await assert.rejects(readPublishedWebVersion(`${origin}/preview`, json('1.0.0')), /HTTPS origin/);
});
