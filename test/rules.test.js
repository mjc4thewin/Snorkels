import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, recordAlert, localDate } from '../src/rules.js';

const config = { thresholdInches: 6, increasePercent: 25, timeZone: 'America/Denver' };

// Bridger Bowl is on Mountain Time: 7 hours behind UTC in winter.
const at = (mountainTime) => new Date(`${mountainTime}-07:00`);
const reading = (inches24h, lines = [`Alpine: ${inches24h}"`]) => ({ inches24h, lines });

/** Runs a sequence of [time, inches] checks, assuming every alert is delivered. */
function run(steps) {
  let state = null;
  return steps.map(([time, inches]) => {
    const now = at(time);
    const result = evaluate({ state, reading: reading(inches), now, config });
    state = result.alert ? recordAlert(result.state, result.alert, now, config.timeZone) : result.state;
    return result.alert?.kind ?? null;
  });
}

test('the calendar day is Mountain Time, not UTC', () => {
  assert.equal(localDate(new Date('2026-12-14T06:30:00Z'), 'America/Denver'), '2026-12-13');
  assert.equal(localDate(new Date('2026-12-14T07:30:00Z'), 'America/Denver'), '2026-12-14');
});

test('no alert at or below 6 inches', () => {
  assert.deepEqual(run([['2026-12-13T06:00', 0], ['2026-12-13T06:10', 5], ['2026-12-13T06:20', 6]]), [
    null,
    null,
    null,
  ]);
});

test('alerts once when the report goes over 6 inches', () => {
  assert.deepEqual(run([['2026-12-13T06:00', 3], ['2026-12-13T06:10', 7], ['2026-12-13T06:20', 7]]), [
    null,
    'first',
    null,
  ]);
});

test('a just-over reading such as 6.5 inches alerts', () => {
  assert.deepEqual(run([['2026-12-13T06:00', 6.5]]), ['first']);
});

test('no second alert the same day for a rise under 25%', () => {
  assert.deepEqual(run([['2026-12-13T06:00', 8], ['2026-12-13T09:00', 9], ['2026-12-13T12:00', 9.9]]), [
    'first',
    null,
    null,
  ]);
});

test('a second alert the same day at exactly 25% higher', () => {
  const result = run([['2026-12-13T06:00', 8], ['2026-12-13T09:00', 10]]);
  assert.deepEqual(result, ['first', 'increase']);
});

test('after a second alert, the next one needs 25% more than that', () => {
  assert.deepEqual(
    run([
      ['2026-12-13T06:00', 8],
      ['2026-12-13T09:00', 10],
      ['2026-12-13T12:00', 12],
      ['2026-12-13T15:00', 12.5],
    ]),
    ['first', 'increase', null, 'increase'],
  );
});

test('an increase alert reports the earlier figure', () => {
  const now = at('2026-12-13T09:00');
  const state = { fingerprint: 'x', changedOn: '2026-12-13', lastAlert: { date: '2026-12-13', inches: 8 } };
  const { alert } = evaluate({ state, reading: reading(11), now, config });
  assert.deepEqual(alert, { kind: 'increase', inches: 11, previousInches: 8 });
});

test("yesterday's unchanged report does not alert again after midnight", () => {
  assert.deepEqual(
    run([
      ['2026-12-13T06:00', 9],
      ['2026-12-13T23:50', 9],
      ['2026-12-14T00:00', 9],
      ['2026-12-14T05:00', 9],
    ]),
    ['first', null, null, null],
  );
});

test('a new report the next day alerts again', () => {
  assert.deepEqual(
    run([
      ['2026-12-13T06:00', 9],
      ['2026-12-14T00:00', 9],
      ['2026-12-14T05:30', 11],
    ]),
    ['first', null, 'first'],
  );
});

test('the next day counts as changed when only another table line changes', () => {
  const day1 = at('2026-12-13T06:00');
  const first = evaluate({ state: null, reading: reading(9, ['Alpine: 9" / 24 hr, 9" / 72 hr']), now: day1, config });
  const state = recordAlert(first.state, first.alert, day1, config.timeZone);
  const second = evaluate({
    state,
    reading: reading(9, ['Alpine: 9" / 24 hr, 18" / 72 hr']),
    now: at('2026-12-14T05:30'),
    config,
  });
  assert.equal(second.alert?.kind, 'first');
});

test('a report that changed earlier today alerts once it passes 6 inches', () => {
  assert.deepEqual(run([['2026-12-13T05:00', 4], ['2026-12-13T08:00', 7]]), [null, 'first']);
});

test('if the text was not delivered, the next run tries again', () => {
  const first = evaluate({ state: null, reading: reading(9), now: at('2026-12-13T06:00'), config });
  assert.equal(first.alert.kind, 'first');
  // Not delivered, so the state is saved without recordAlert.
  const retry = evaluate({ state: first.state, reading: reading(9), now: at('2026-12-13T06:10'), config });
  assert.equal(retry.alert?.kind, 'first');
});

test('threshold and percentage come from the settings', () => {
  const custom = { thresholdInches: 10, increasePercent: 50, timeZone: 'America/Denver' };
  const now = at('2026-12-13T06:00');
  assert.equal(evaluate({ state: null, reading: reading(9), now, config: custom }).alert, null);
  const first = evaluate({ state: null, reading: reading(12), now, config: custom });
  assert.equal(first.alert.kind, 'first');
  const state = recordAlert(first.state, first.alert, now, custom.timeZone);
  const later = at('2026-12-13T09:00');
  assert.equal(evaluate({ state, reading: reading(17), now: later, config: custom }).alert, null);
  assert.equal(evaluate({ state, reading: reading(18), now: later, config: custom }).alert.kind, 'increase');
});

test('a reading that is not a number is an error, not a silent "no snow"', () => {
  const now = at('2026-12-13T06:00');
  assert.throws(() => evaluate({ state: null, reading: reading(NaN), now, config }), /not a valid number/);
  assert.throws(() => evaluate({ state: null, reading: { lines: [] }, now, config }), /not a valid number/);
});
