import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLabel, REPORT_EMAIL, reportDetails, reportMailto } from '../src/utils/problemReport';

test('a report names the terrain, the resort and the version, and survives the email link', () => {
  const details = reportDetails({ terrain: 'Piste 72 \u00b7 Variante Boch', point: { lat: 46.219, lon: 10.852 } }, 'Madonna di Campiglio', '1.9.1', 'Android 16');
  assert.deepEqual(details, ['Piste 72 \u00b7 Variante Boch', 'Madonna di Campiglio', '46.21900, 10.85200', 'SkiWays 1.9.1 \u00b7 Android 16']);
  const link = new URL(reportMailto(details, 'What happened?'));
  assert.equal(link.pathname, REPORT_EMAIL);
  assert.equal(link.searchParams.get('subject'), 'SkiWays: Piste 72 \u00b7 Variante Boch');
  assert.match(link.searchParams.get('body')!, /^What happened\?[\s\S]*---\r\nPiste 72[\s\S]*Android 16$/);
  assert.equal(new URL(reportMailto(reportDetails({}, 'S\u00f6lden', '1.9.1', 'x'), '')).searchParams.get('subject'), 'SkiWays: S\u00f6lden');
});

test('the browser is described in plain words', () => {
  assert.equal(browserLabel('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0'), 'Edge 140 on Windows');
  assert.equal(browserLabel('Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36'), 'Samsung Internet 28 on Android');
  assert.equal(browserLabel('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari 18 on iPhone');
  assert.equal(browserLabel(''), 'Unknown browser');
});
