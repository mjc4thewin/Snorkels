import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildMessage } from '../src/message.js';

const reportUrl = 'https://bridgerbowl.com/weather/snow-report';
const first = (inches) => ({ kind: 'first', inches, previousInches: null, snowDay: '2026-12-13' });

test('first alert: headline, detail lines, then the link', () => {
  const body = buildMessage({
    alert: first(9),
    reading: { newSnowInches: 9, lines: ['As of 6:00 AM: 12F, wind 5 mph W', 'Total depth 34", water 0.6"'] },
    reportUrl,
  });
  assert.equal(
    body,
    'Bridger Bowl: 9" new snow since 4 PM close (Apron station)\n' +
      'As of 6:00 AM: 12F, wind 5 mph W\n' +
      'Total depth 34", water 0.6"\n' +
      reportUrl,
  );
});

test('increase alert says what the earlier figure was', () => {
  const body = buildMessage({
    alert: { kind: 'increase', inches: 12, previousInches: 9, snowDay: '2026-12-13' },
    reading: { newSnowInches: 12, lines: [] },
    reportUrl,
  });
  assert.equal(
    body,
    'Bridger Bowl update: now 12" new snow since 4 PM close (was 9" at the last alert)\n' + reportUrl,
  );
});

test('a test alert is labelled', () => {
  const body = buildMessage({ alert: first(9), reading: { newSnowInches: 9, lines: [] }, reportUrl, test: true });
  assert.ok(body.startsWith('TEST ALERT\n'));
});

test('many detail lines are trimmed but the link always stays', () => {
  const lines = Array.from({ length: 40 }, (_, i) => `Detail line ${i}: some text about the reading`);
  const body = buildMessage({ alert: first(9), reading: { newSnowInches: 9, lines }, reportUrl });
  assert.ok(body.length <= 480, `length was ${body.length}`);
  assert.ok(body.endsWith(reportUrl));
  assert.ok(body.includes('Detail line 0:'));
});

test('the text is plain ASCII', () => {
  const body = buildMessage({
    alert: { kind: 'increase', inches: 12, previousInches: 9, snowDay: '2026-12-13' },
    reading: { newSnowInches: 12, lines: [] },
    reportUrl,
    test: true,
  });
  assert.match(body, /^[\x0a\x20-\x7e]+$/);
});
