import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { parseMapLink, sharedLinkQuery } from '../src/utils/sharedLink';

const site = 'https://example.com';

test('the app opens only links to a place on our own site', () => {
  assert.equal(sharedLinkQuery(site + '/?resort=soelden&to=46.9,10.9&name=Hut', site), '?resort=soelden&to=46.9,10.9&name=Hut');
  for (const link of [site, site + '/privacy.html?x=1', 'https://example.com.evil.net/?to=1,2', 'http://example.com/?to=1,2', 'nonsense', null, undefined]) {
    assert.equal(sharedLinkQuery(link, site), null, String(link));
  }
  assert.equal(sharedLinkQuery(site + '/?to=1,2', null), null);
});

test('the site names the Play app with complete fingerprints', () => {
  const [{ relation, target }] = JSON.parse(readFileSync(new URL('../public/.well-known/assetlinks.json', import.meta.url), 'utf8'));
  assert.deepEqual(relation, ['delegate_permission/common.handle_all_urls']);
  assert.equal(target.package_name, 'com.skiways.app');
  assert.equal(new Set(target.sha256_cert_fingerprints).size, 3);
  for (const print of target.sha256_cert_fingerprints) assert.match(print, /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
});

test('a shared link gives the place, its name and its resort', () => {
  assert.deepEqual(parseMapLink('?resort=soelden&to=46.9,10.9&name=Rifugio+Boch'),
    { resortId: 'soelden', lat: 46.9, lon: 10.9, zoom: undefined, toLat: 46.9, toLon: 10.9, toName: 'Rifugio Boch' });
  assert.equal(parseMapLink('?resort=soelden&to=here').toLat, undefined);
  assert.equal(parseMapLink('').resortId, undefined);
});
