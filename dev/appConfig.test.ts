import assert from 'node:assert/strict';
import test from 'node:test';
import { appConfig, liveReportOff } from '../server/appConfigHandler';
import { readAppConfig } from '../src/state/appConfig';

const answer = (env: Record<string, string>) => readAppConfig(JSON.parse(appConfig('GET', env).body));

test('without settings everything stays on, and the store link waits for the release', () => {
  assert.deepEqual(answer({}), { satellite: true, liveOff: [], androidApp: false, watchApp: false });
  assert.deepEqual(answer({ SATELLITE: ' OFF ', LIVE_OFF: 'soelden, Monterosa-Ski', ANDROID_APP: 'on' }),
    { satellite: false, liveOff: ['soelden', 'monterosa-ski'], androidApp: true, watchApp: false });
  assert.equal(answer({ ANDROID_APP: 'on, watch' })?.watchApp, true);
  assert.equal(answer({ ANDROID_APP: 'watch' })?.watchApp, false);
  assert.equal(appConfig('POST', {}).status, 405);
  assert.equal(appConfig('GET', {}).headers['Cache-Control'], 'no-store');
});

test('the server refuses a stopped report itself, and only that one', () => {
  const env = { LIVE_OFF: 'soelden' };
  assert.equal(liveReportOff('soelden', env)?.status, 404);
  assert.equal(liveReportOff('sella-ronda', env), undefined);
  assert.equal(liveReportOff('soelden', {}), undefined);
  assert.equal(liveReportOff(undefined, env), undefined);
});

test('an incomplete answer never changes the switches', () => {
  for (const value of [null, {}, { satellite: true }, { satellite: true, liveOff: 'soelden', androidApp: true, watchApp: true }]) assert.equal(readAppConfig(value), null);
});
