import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMadonnaStatusHandler } from '../server/madonnaStatusHandler.ts';
import { OperatorBackoff } from '../server/madonnaUpstream.ts';
import { createStatusHandler } from '../server/statusHandler.ts';
import madonnaStatus from '../server/swa/madonna-status/index.ts';
import { MADONNA_LIFTS_URL, MADONNA_STATUS_PATH, requestManagedMadonnaStatus, type MadonnaPreview } from '../src/dev/madonnaStatus.ts';
import { PilotRequestError } from '../src/dev/statusRequest.ts';

const START = Date.parse('2026-11-29T10:00:00.000Z');
const unexpectedLog = (message: string) => assert.fail(message);

function snapshot(lifts: number, pistes = lifts): MadonnaPreview {
  const iso = (time: number) => new Date(time).toISOString();
  return {
    version: 1, sourceUpdatedAt: null, fetchedAt: iso(Math.max(lifts, pistes)),
    pageFetchedAt: { lifts: iso(lifts), pistes: iso(pistes) },
    items: [{
      id: '["lift","100"]', sourceId: '100', area: 'madonna', kind: 'lift', ref: '1',
      name: 'Example lift', sourceType: 'Cabinovia', rawStatus: 'Chiuso', rawCode: '0',
      hours: null, period: null, lengthM: null, dropM: null,
    }],
  };
}

test('the server fetches on GET only', async () => {
  let loads = 0;
  const handler = createMadonnaStatusHandler({
    now: () => START, load: async () => { loads++; return snapshot(START); },
  });
  const wrongMethod = await handler('POST', unexpectedLog);
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.Allow, 'GET');
  assert.equal(loads, 0);
  assert.equal((await handler('GET', unexpectedLog)).status, 200);
  assert.equal(loads, 1);
});

test('the Azure entry point fetches on demand without an enable setting', async t => {
  const fetcher = t.mock.method(globalThis, 'fetch', async (url: string) => {
    assert.equal(url, MADONNA_LIFTS_URL);
    return new Response(null, { status: 503 });
  });
  const response = await madonnaStatus({ log: { error() {} } }, { method: 'GET' });
  assert.equal(fetcher.mock.callCount(), 1);
  assert.equal(response.status, 503);
  assert.deepEqual(JSON.parse(response.body), { error: 'upstream' });
});

test('requests coalesce per instance and refresh only on demand without renewing retrieval timestamps', async () => {
  let time = START;
  let loads = 0;
  const handler = createMadonnaStatusHandler({
    now: () => time, load: async () => { loads++; return snapshot(time); },
  });
  const responses = await Promise.all(Array.from({ length: 10 }, () => handler('GET', unexpectedLog)));
  assert.equal(loads, 1);
  for (const response of responses) {
    assert.equal(response.status, 200);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.deepEqual(JSON.parse(response.body), snapshot(START));
  }
  time += 59_999;
  assert.deepEqual(JSON.parse((await handler('GET', unexpectedLog)).body), snapshot(START));
  assert.equal(loads, 1);
  time++;
  assert.deepEqual(JSON.parse((await handler('GET', unexpectedLog)).body), snapshot(time));
  assert.equal(loads, 2);
});

test('a report from before opening is not served after it', async () => {
  const opening = Date.parse('2026-11-19T07:30:00.000Z');
  let time = opening - 10_000;
  let loads = 0;
  const handler = createMadonnaStatusHandler({ now: () => time, load: async () => { loads++; return snapshot(time); } });
  assert.equal((await handler('GET', unexpectedLog)).status, 200);
  time = opening;
  assert.equal((await handler('GET', unexpectedLog)).status, 503);
  assert.equal(loads, 1);
  time += 50_000;
  assert.deepEqual(JSON.parse((await handler('GET', unexpectedLog)).body), snapshot(time));
  assert.equal(loads, 2);
});

test('an upstream failure does not return stale data and honors the operator backoff', async () => {
  let time = START;
  let loads = 0;
  const messages: string[] = [];
  const log = (message: string) => { messages.push(message); };
  const handler = createMadonnaStatusHandler({
    now: () => time, load: async () => {
      if (++loads === 2) throw new OperatorBackoff(429, '180', time);
      return snapshot(time);
    },
  });
  assert.equal((await handler('GET', log)).status, 200);
  time += 60_000;
  const [a, b] = await Promise.all([handler('GET', log), handler('GET', log)]);
  assert.equal(a.status, 503);
  assert.deepEqual(a, b);
  assert.deepEqual(JSON.parse(a.body), { error: 'upstream' });
  assert.equal(a.headers['Retry-After'], '180');
  assert.equal(messages.length, 1);
  time += 179_999;
  assert.equal((await handler('GET', log)).status, 503);
  assert.equal(loads, 2);
  time++;
  assert.equal((await handler('GET', log)).status, 200);
  assert.equal(loads, 3);
});

test('a first failure may be retried soon; repeated ones wait the full minute', async () => {
  for (const create of [
    (load: () => Promise<MadonnaPreview>, now: () => number) => createMadonnaStatusHandler({ load, now }),
    (load: () => Promise<MadonnaPreview>, now: () => number) => createStatusHandler({ label: 'Fixture', load, now, freshUntil: () => START + 86_400_000 }),
  ]) {
    let time = START;
    let loads = 0;
    let working = false;
    const get = create(async () => {
      loads++;
      if (!working) throw new Error('timed out');
      return snapshot(time);
    }, () => time);
    const ask = async (wait: number) => { time += wait; return (await get('GET', () => {})).status; };
    assert.equal(await ask(0), 503);
    assert.notEqual(await ask(9_999), 200);
    assert.equal(loads, 1);
    assert.equal(await ask(1), 503);
    await ask(59_999);
    assert.equal(loads, 2);
    working = true;
    assert.equal(await ask(1), 200);
    assert.equal(loads, 3);
  }
});

test('the managed client uses the fixed same-origin GET and handles an unavailable API', async () => {
  const signal = new AbortController().signal;
  assert.deepEqual(await requestManagedMadonnaStatus(signal, async (url, init) => {
    assert.equal(url, MADONNA_STATUS_PATH);
    assert.equal(init?.method, 'GET');
    assert.equal(init.mode, 'same-origin');
    assert.equal(init.credentials, 'omit');
    assert.equal(init.headers, undefined);
    return Response.json(snapshot(START));
  }), snapshot(START));
  await assert.rejects(requestManagedMadonnaStatus(signal, async () => new Response(null, { status: 404 })),
    error => error instanceof PilotRequestError && error.code === 'unavailable');
});
