import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchPage } from '../src/scraper.js';

const url = 'https://bridgerbowl.com/weather/tables/apron';

test('returns the page HTML', async () => {
  const fetchImpl = async () => ({ ok: true, status: 200, text: async () => '<html>hi</html>' });
  assert.equal(await fetchPage(url, fetchImpl), '<html>hi</html>');
});

test('an error page from the site is reported with its status', async () => {
  const fetchImpl = async () => ({ ok: false, status: 503, text: async () => '' });
  await assert.rejects(fetchPage(url, fetchImpl), /answered with HTTP 503/);
});

test('an unreachable site is reported with the underlying reason', async () => {
  const fetchImpl = async () => {
    throw new TypeError('fetch failed', { cause: { code: 'ENOTFOUND' } });
  };
  await assert.rejects(fetchPage(url, fetchImpl), /Could not reach .*\(ENOTFOUND\)/);
});
