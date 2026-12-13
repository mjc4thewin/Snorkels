import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCheck } from '../src/check.js';
import { memoryStore } from '../src/store.js';

const baseConfig = {
  reportUrl: 'https://bridgerbowl.com/weather/snow-report',
  thresholdInches: 6,
  increasePercent: 25,
  dryRun: false,
  phoneNumbers: ['+14065550101', '+14065550102', '+14065550103'],
};

/** A little world: one store, a list of texts sent, and a check(row time, inches) helper. */
function setup({ config = baseConfig, failFor = [] } = {}) {
  const store = memoryStore();
  const texts = [];
  const logs = [];
  const send = async ({ to, body }) => {
    if (failFor.includes(to)) throw new Error('carrier rejected it');
    texts.push({ to, body });
    return 'SM1';
  };
  const check = (observedAt, inches) =>
    runCheck({
      config,
      store,
      send,
      log: (line) => logs.push(line),
      getReading: async () => ({ newSnowInches: inches, observedAt, lines: [`Total depth 30"`] }),
    });
  return { store, texts, logs, check, failFor };
}

test('texts all three numbers once, with the figure and the link', async () => {
  const { texts, check } = setup();
  const result = await check('2026-12-14T06:00', 9);

  assert.deepEqual(result, { alerted: true, delivered: 3, failed: 0 });
  assert.deepEqual(texts.map((t) => t.to), baseConfig.phoneNumbers);
  assert.match(texts[0].body, /9" new snow since 4 PM close/);
  assert.match(texts[0].body, /https:\/\/bridgerbowl\.com\/weather\/snow-report$/);
});

test('checks every 10 minutes through a whole snow day send one round of texts', async () => {
  const { texts, check } = setup();
  const two = (n) => String(n).padStart(2, '0');
  // 4:10 PM on the 13th through 4:00 PM on the 14th.
  for (let minutes = 16 * 60 + 10; minutes <= 40 * 60; minutes += 10) {
    const day = minutes < 24 * 60 ? 13 : 14;
    await check(`2026-12-${day}T${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`, 9);
  }
  assert.equal(texts.length, 3);
});

test('a second round goes out in the same snow day only after a 25% rise', async () => {
  const { texts, check } = setup();
  await check('2026-12-13T22:00', 8);
  await check('2026-12-14T02:00', 9);
  assert.equal(texts.length, 3);
  await check('2026-12-14T05:00', 10);
  assert.equal(texts.length, 6);
  assert.match(texts[5].body, /now 10" new snow since 4 PM close \(was 8" at the last alert\)/);
});

test('the next snow day gets its own alert', async () => {
  const { texts, check } = setup();
  await check('2026-12-14T06:00', 9);
  await check('2026-12-14T17:00', 0);
  await check('2026-12-15T05:00', 7);
  assert.equal(texts.length, 6);
});

test('nothing is sent below the threshold', async () => {
  const { texts, check } = setup();
  const result = await check('2026-12-14T06:00', 4);
  assert.deepEqual(result, { alerted: false, delivered: 0, failed: 0 });
  assert.equal(texts.length, 0);
});

test('one bad number does not stop the others, and does not cause repeats', async () => {
  const { texts, logs, check } = setup({ failFor: ['+14065550102'] });
  const result = await check('2026-12-14T06:00', 9);
  assert.deepEqual(result, { alerted: true, delivered: 2, failed: 1 });
  assert.ok(logs.some((line) => line.includes('...0102 FAILED: carrier rejected it')));

  await check('2026-12-14T07:00', 9);
  assert.equal(texts.length, 2);
});

test('if every text fails, the next check tries again', async () => {
  const world = setup({ failFor: [...baseConfig.phoneNumbers] });
  const result = await world.check('2026-12-14T06:00', 9);
  assert.deepEqual(result, { alerted: false, delivered: 0, failed: 3 });

  world.failFor.length = 0; // Twilio recovers
  await world.check('2026-12-14T07:00', 9);
  assert.equal(world.texts.length, 3);
});

test('a dry run prints the text, sends nothing and remembers nothing', async () => {
  const { store, texts, logs, check } = setup({ config: { ...baseConfig, dryRun: true } });
  await check('2026-12-14T06:00', 9);
  assert.equal(texts.length, 0);
  assert.equal(await store.load(), null);
  assert.ok(logs[0].includes('Bridger Bowl: 9" new snow since 4 PM close'));
});

test('full phone numbers never appear in the logs', async () => {
  const { logs, check } = setup();
  await check('2026-12-14T06:00', 9);
  for (const number of baseConfig.phoneNumbers) {
    assert.ok(!logs.join('\n').includes(number));
  }
});

test('a failed read of the page sends nothing and surfaces the error', async () => {
  const texts = [];
  await assert.rejects(
    runCheck({
      config: baseConfig,
      store: memoryStore(),
      send: async (t) => texts.push(t),
      getReading: async () => {
        throw new Error('the weather page answered with HTTP 503');
      },
      log: () => {},
    }),
    /HTTP 503/,
  );
  assert.equal(texts.length, 0);
});
