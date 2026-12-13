import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, recordAlert, snowDay } from '../src/rules.js';

const config = { thresholdInches: 6, increasePercent: 25 };
const reading = (observedAt, newSnowInches) => ({ newSnowInches, observedAt, lines: [] });

/** Runs a sequence of [row time, inches] readings, assuming every alert is delivered. */
function run(steps) {
  let state = null;
  return steps.map(([observedAt, inches]) => {
    const { alert } = evaluate({ state, reading: reading(observedAt, inches), config });
    if (alert) state = recordAlert(alert, new Date());
    return alert?.kind ?? null;
  });
}

test('a snow day runs from 4 PM to 4 PM', () => {
  assert.equal(snowDay('2026-12-13T17:00'), '2026-12-13'); // first hourly row after the reset
  assert.equal(snowDay('2026-12-13T23:00'), '2026-12-13');
  assert.equal(snowDay('2026-12-14T00:00'), '2026-12-13'); // midnight changes nothing
  assert.equal(snowDay('2026-12-14T09:00'), '2026-12-13');
  assert.equal(snowDay('2026-12-14T15:00'), '2026-12-13');
  assert.equal(snowDay('2026-12-14T17:00'), '2026-12-14');
});

test('the 4:00 PM row belongs to the day that is ending', () => {
  assert.equal(snowDay('2026-12-14T16:00'), '2026-12-13');
  assert.equal(snowDay('2026-12-14T16:05'), '2026-12-14');
});

test('snow days cross month and year ends', () => {
  assert.equal(snowDay('2027-01-01T08:00'), '2026-12-31');
  assert.equal(snowDay('2027-03-01T08:00'), '2027-02-28');
});

test('no alert under 6 inches', () => {
  assert.deepEqual(run([['2026-12-13T18:00', 0], ['2026-12-13T19:00', 3], ['2026-12-13T20:00', 5.9]]), [
    null,
    null,
    null,
  ]);
});

test('alerts at exactly 6 inches', () => {
  assert.deepEqual(run([['2026-12-13T21:00', 5.5], ['2026-12-13T22:00', 6]]), [null, 'first']);
});

test('one alert for a storm that builds overnight, across midnight', () => {
  assert.deepEqual(
    run([
      ['2026-12-13T21:00', 4],
      ['2026-12-13T22:00', 6],
      ['2026-12-13T23:00', 6.5],
      ['2026-12-14T00:00', 7],
      ['2026-12-14T06:00', 7.4],
      ['2026-12-14T15:00', 7.4],
    ]),
    [null, 'first', null, null, null, null],
  );
});

test('a second alert in the same snow day at exactly 25% higher', () => {
  assert.deepEqual(run([['2026-12-13T22:00', 8], ['2026-12-14T03:00', 9.9], ['2026-12-14T04:00', 10]]), [
    'first',
    null,
    'increase',
  ]);
});

test('after a second alert, the next one needs 25% more than that', () => {
  assert.deepEqual(
    run([
      ['2026-12-13T22:00', 8],
      ['2026-12-14T02:00', 10],
      ['2026-12-14T05:00', 12],
      ['2026-12-14T08:00', 12.5],
    ]),
    ['first', 'increase', null, 'increase'],
  );
});

test('an increase alert reports the earlier figure', () => {
  const state = { lastAlert: { snowDay: '2026-12-13', inches: 8 } };
  const { alert } = evaluate({ state, reading: reading('2026-12-14T06:00', 11), config });
  assert.deepEqual(alert, { kind: 'increase', inches: 11, previousInches: 8, snowDay: '2026-12-13' });
});

test('after the 4 PM reset, a new storm alerts again', () => {
  assert.deepEqual(
    run([
      ['2026-12-14T06:00', 9],
      ['2026-12-14T17:00', 0],
      ['2026-12-14T23:00', 7],
    ]),
    ['first', null, 'first'],
  );
});

test("an old total still showing at 4 PM does not count as the new day's alert", () => {
  // The newest row can lag: a check just after 4 PM may see the 3 PM or 4 PM row.
  assert.deepEqual(
    run([
      ['2026-12-14T06:00', 9],
      ['2026-12-14T15:00', 9.5],
      ['2026-12-14T16:00', 9.5],
    ]),
    ['first', null, null],
  );
});

test('a row older than the last alert is ignored', () => {
  const state = { lastAlert: { snowDay: '2026-12-14', inches: 7 } };
  const result = evaluate({ state, reading: reading('2026-12-14T09:00', 12), config });
  assert.equal(result.alert, null);
  assert.match(result.reason, /older than the last alert/);
});

test('if the text was not delivered, the next check tries again', () => {
  const first = evaluate({ state: null, reading: reading('2026-12-13T22:00', 9), config });
  assert.equal(first.alert.kind, 'first');
  // Not delivered, so nothing was recorded.
  const retry = evaluate({ state: null, reading: reading('2026-12-13T23:00', 9), config });
  assert.equal(retry.alert.kind, 'first');
});

test('threshold and percentage come from the settings', () => {
  const custom = { thresholdInches: 10, increasePercent: 50 };
  assert.equal(evaluate({ state: null, reading: reading('2026-12-13T22:00', 9), config: custom }).alert, null);
  const first = evaluate({ state: null, reading: reading('2026-12-13T22:00', 12), config: custom });
  assert.equal(first.alert.kind, 'first');
  const state = recordAlert(first.alert, new Date());
  assert.equal(evaluate({ state, reading: reading('2026-12-14T02:00', 17), config: custom }).alert, null);
  assert.equal(evaluate({ state, reading: reading('2026-12-14T02:00', 18), config: custom }).alert.kind, 'increase');
});

test('a reading that is not a number is an error, not a silent "no snow"', () => {
  assert.throws(() => evaluate({ state: null, reading: reading('2026-12-13T22:00', NaN), config }), /not a valid number/);
  assert.throws(
    () => evaluate({ state: null, reading: { observedAt: '2026-12-13T22:00', lines: [] }, config }),
    /not a valid number/,
  );
});

test('a reading without a usable time is an error', () => {
  assert.throws(() => evaluate({ state: null, reading: reading('9:00 AM', 9), config }), /must look like/);
  assert.throws(() => evaluate({ state: null, reading: reading(undefined, 9), config }), /must look like/);
  assert.throws(() => evaluate({ state: null, reading: reading('2026-12-13T25:00', 9), config }), /not a real time/);
});
