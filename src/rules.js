// Decides whether a snow reading should trigger an alert. Pure functions, no I/O.
//
// The "New" figure at the Apron station is a running total. It resets to zero at
// 4 PM (closing time) and builds through the night and the next day. So "one alert
// per day" means one per snow day, 4 PM to 4 PM, not midnight to midnight.
//
// A reading is what the scraper returns:
//   { newSnowInches: number, observedAt: 'YYYY-MM-DDTHH:MM', lines: string[] }
// observedAt is the table row's own date and time, in the station's local time.
//
// State is what we remember between runs:
//   { lastAlert: { snowDay, inches, sentAt } | null }

export const RESET_HOUR = 16;
export const EMPTY_STATE = Object.freeze({ lastAlert: null });

const OBSERVED_AT = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * The snow day a reading belongs to, named by the date of the 4 PM reset that
 * started it. Uses the row's own time, not the clock, because the newest row can
 * lag: a check at 4:10 PM may still see the 3 PM or 4 PM row with the old total.
 * A row at exactly 4:00 PM counts toward the day that is ending.
 */
export function snowDay(observedAt) {
  const match = OBSERVED_AT.exec(observedAt ?? '');
  if (!match) throw new Error(`Reading time must look like 2026-12-13T09:00, got "${observedAt}"`);
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  if (hour > 23 || minute > 59) throw new Error(`Reading time is not a real time: "${observedAt}"`);

  const afterReset = hour > RESET_HOUR || (hour === RESET_HOUR && minute > 0);
  // Day 0 of a month is the last day of the month before, so this is safe on the 1st.
  return new Date(Date.UTC(year, month - 1, afterReset ? day : day - 1)).toISOString().slice(0, 10);
}

/**
 * Returns { alert, reason }.
 *   alert  - null, or { kind: 'first' | 'increase', inches, previousInches, snowDay }
 *   reason - one line explaining the decision, for the logs
 */
export function evaluate({ state, reading, config }) {
  const lastAlert = (state ?? EMPTY_STATE).lastAlert;
  const inches = reading.newSnowInches;
  if (!Number.isFinite(inches) || inches < 0) {
    throw new Error(`Snow reading is not a valid number of inches: ${inches}`);
  }
  const day = snowDay(reading.observedAt);

  if (inches < config.thresholdInches) {
    return { alert: null, reason: `${inches}" is under the ${config.thresholdInches}" threshold` };
  }

  // ISO dates sort as text. Guards against the site serving an old row.
  if (lastAlert && day < lastAlert.snowDay) {
    return { alert: null, reason: `the reading (${reading.observedAt}) is older than the last alert` };
  }

  if (lastAlert?.snowDay === day) {
    // Compare as inches x 100 so 8" -> 10" is exactly 25%, with no rounding surprises.
    if (inches * 100 >= lastAlert.inches * (100 + config.increasePercent)) {
      return {
        alert: { kind: 'increase', inches, previousInches: lastAlert.inches, snowDay: day },
        reason: `up ${config.increasePercent}% or more from the ${lastAlert.inches}" already alerted since the 4 PM reset`,
      };
    }
    return {
      alert: null,
      reason: `already alerted at ${lastAlert.inches}" since the 4 PM reset, and ${inches}" is not ${config.increasePercent}% higher`,
    };
  }

  return {
    alert: { kind: 'first', inches, previousInches: null, snowDay: day },
    reason: `first reading of ${config.thresholdInches}" or more since the 4 PM reset`,
  };
}

/** State to save after an alert has actually been delivered. */
export function recordAlert(alert, now) {
  return { lastAlert: { snowDay: alert.snowDay, inches: alert.inches, sentAt: now.toISOString() } };
}
