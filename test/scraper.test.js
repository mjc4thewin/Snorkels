import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchReading } from '../src/scraper.js';

const reportUrl = 'https://bridgerbowl.com/snow-report';

test('an error page from the site is reported with its status', async () => {
  const fetchImpl = async () => ({ ok: false, status: 503, text: async () => '' });
  await assert.rejects(fetchReading({ reportUrl, fetchImpl }), /answered with HTTP 503/);
});

test('an unreachable site is reported with the underlying reason', async () => {
  const fetchImpl = async () => {
    throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } });
  };
  await assert.rejects(fetchReading({ reportUrl, fetchImpl }), /Could not reach the snow report page .*\(ENOTFOUND\)/);
});
