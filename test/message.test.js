import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMessage } from '../src/message.js';

const reportUrl = 'https://bridgerbowl.com/snow-report';

test('first alert: headline, table lines, then the link', () => {
  const body = buildMessage({
    alert: { kind: 'first', inches: 9, previousInches: null },
    reading: { inches24h: 9, lines: ['Alpine: 9"', 'Base: 6"'] },
    reportUrl,
  });
  assert.equal(body, 'Bridger Bowl: 9" new snow in the last 24 hrs\nAlpine: 9"\nBase: 6"\n' + reportUrl);
});

test('increase alert says what the earlier figure was', () => {
  const body = buildMessage({
    alert: { kind: 'increase', inches: 12, previousInches: 9 },
    reading: { inches24h: 12, lines: [] },
    reportUrl,
  });
  assert.equal(body, 'Bridger Bowl update: now 12" new snow in 24 hrs (was 9" at the last alert)\n' + reportUrl);
});

test('a test alert is labelled', () => {
  const body = buildMessage({
    alert: { kind: 'first', inches: 9, previousInches: null },
    reading: { inches24h: 9, lines: [] },
    reportUrl,
    test: true,
  });
  assert.ok(body.startsWith('TEST ALERT\n'));
});

test('a long table is trimmed but the link always stays', () => {
  const lines = Array.from({ length: 40 }, (_, i) => `Location ${i}: 9" in 24 hrs, 14" in 72 hrs`);
  const body = buildMessage({
    alert: { kind: 'first', inches: 9, previousInches: null },
    reading: { inches24h: 9, lines },
    reportUrl,
  });
  assert.ok(body.length <= 480, `length was ${body.length}`);
  assert.ok(body.endsWith(reportUrl));
  assert.ok(body.includes('Location 0:'));
});

test('the text is plain ASCII', () => {
  const body = buildMessage({
    alert: { kind: 'increase', inches: 12, previousInches: 9 },
    reading: { inches24h: 12, lines: [] },
    reportUrl,
    test: true,
  });
  assert.match(body, /^[\x0a\x20-\x7e]+$/);
});
