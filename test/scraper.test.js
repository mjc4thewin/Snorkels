import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fetchReading, parseFeed } from '../src/scraper.js';

// Three real readings, saved from the site's feed on 2026-12-13.
const real = JSON.parse(readFileSync(new URL('./fixtures/apron-feed.json', import.meta.url), 'utf8'));
const feed = (...readings) => ({ data: { weather_readings: { data: readings } } });
const answering = (status, body) => async () => ({ ok: status < 300, status, json: async () => body });

test('reads the newest reading out of a real answer from the feed', () => {
  assert.deepEqual(parseFeed(real), {
    newSnowInches: 0.6,
    observedAt: '2026-12-13T14:30',
    lines: ['As of 2:30 PM: total depth 28.3", water 0.07"', '14F, wind 2 mph ESE, gusts 5 mph'],
  });
});

test('picks the newest reading whatever order the feed uses', () => {
  const reversed = feed(...[...real.data.weather_readings.data].reverse());
  assert.equal(parseFeed(reversed).observedAt, '2026-12-13T14:30');
});

test('skips a newest reading that has no New snow figure yet', () => {
  const reading = parseFeed(
    feed(
      { date: '2026-12-14 06:05:00', new_snow: null, total_snow: null },
      { date: '2026-12-14 06:00:00', new_snow: 7.2, total_snow: 34.9, water_content: 0.5 },
    ),
  );
  assert.equal(reading.newSnowInches, 7.2);
  assert.equal(reading.observedAt, '2026-12-14T06:00');
});

test('times are written the way the site shows them', () => {
  const at = (date) => parseFeed(feed({ date, new_snow: 1 })).lines[0];
  assert.equal(at('2026-12-14 00:05:00'), 'As of 12:05 AM');
  assert.equal(at('2026-12-14 12:00:00'), 'As of 12:00 PM');
  assert.equal(at('2026-12-14 16:05:00'), 'As of 4:05 PM');
});

test('missing weather values are left out rather than shown as "null"', () => {
  const reading = parseFeed(
    feed({ date: '2026-12-14 06:00:00', new_snow: 7, total_snow: 30, water_content: null, temperature: 12, wind: null, gusts: null }),
  );
  assert.deepEqual(reading.lines, ['As of 6:00 AM: total depth 30"', '12F']);
});

test('an answer with no usable reading is an error, not a silent "no snow"', () => {
  assert.throws(() => parseFeed(feed()), /no recent Apron reading/);
  assert.throws(() => parseFeed(feed({ date: '2026-12-14 06:00:00', new_snow: null })), /no recent Apron reading/);
  assert.throws(() => parseFeed({ data: {} }), /unexpected shape/);
  assert.throws(() => parseFeed({ errors: [{ message: 'Unknown station' }] }), /reported an error: Unknown station/);
});

test('asks the feed for the Apron station, the way the page does', async () => {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, status: 200, json: async () => real };
  };
  const reading = await fetchReading({ fetchImpl });

  assert.equal(reading.newSnowInches, 0.6);
  assert.equal(calls[0].url, 'https://bridgerbowl.com/api/bridgerbowl-graphql');
  assert.equal(calls[0].options.method, 'POST');
  const sent = JSON.parse(calls[0].options.body);
  assert.equal(sent.variables.station, 'apron');
  assert.match(sent.query, /weather_readings\(station: \$station/);
  assert.match(sent.query, /new_snow/);
});

test('an error from the site is reported with its status', async () => {
  await assert.rejects(fetchReading({ fetchImpl: answering(503, {}) }), /answered with HTTP 503/);
});

test('an unreachable site is reported with the underlying reason', async () => {
  const fetchImpl = async () => {
    throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } });
  };
  await assert.rejects(fetchReading({ fetchImpl }), /Could not reach the Bridger Bowl weather feed \(ENOTFOUND\)/);
});

test('an answer that is not JSON is reported as such', async () => {
  const fetchImpl = async () => ({
    ok: true,
    status: 200,
    json: async () => {
      throw new SyntaxError('Unexpected token <');
    },
  });
  await assert.rejects(fetchReading({ fetchImpl }), /did not answer with JSON/);
});
