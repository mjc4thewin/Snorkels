// Decides whether a snow reading should trigger an alert. Pure functions, no I/O.
//
// A reading is what the scraper returns:
//   { inches24h: number, lines: string[], updatedText?: string }
//
// State is what we remember between runs:
//   { fingerprint, changedOn, lastAlert: { date, inches, sentAt } | null }

export const EMPTY_STATE = Object.freeze({ fingerprint: null, changedOn: null, lastAlert: null });

/** Calendar date (YYYY-MM-DD) of `now` in the given time zone. */
export function localDate(now, timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/** A string that changes whenever the report on the website changes. */
export function fingerprint(reading) {
  return JSON.stringify([reading.inches24h, reading.lines ?? [], reading.updatedText ?? null]);
}

/**
 * Returns { alert, state, reason }.
 *   alert  - null, or { kind: 'first' | 'increase', inches, previousInches }
 *   state  - what to save if no alert goes out (pass it to recordAlert once one does)
 *   reason - one line explaining the decision, for the logs
 */
export function evaluate({ state, reading, now, config }) {
  const prev = state ?? EMPTY_STATE;
  const inches = reading.inches24h;
  if (!Number.isFinite(inches) || inches < 0) {
    throw new Error(`Snow reading is not a valid number of inches: ${inches}`);
  }

  const today = localDate(now, config.timeZone);
  const fp = fingerprint(reading);
  const next = {
    fingerprint: fp,
    changedOn: fp === prev.fingerprint ? prev.changedOn : today,
    lastAlert: prev.lastAlert,
  };

  if (inches <= config.thresholdInches) {
    return {
      alert: null,
      state: next,
      reason: `${inches}" is not over the ${config.thresholdInches}" threshold`,
    };
  }

  const alertedToday = prev.lastAlert?.date === today ? prev.lastAlert : null;
  if (alertedToday) {
    // Compare as inches x 100 so 8" -> 10" is exactly 25%, with no rounding surprises.
    if (inches * 100 >= alertedToday.inches * (100 + config.increasePercent)) {
      return {
        alert: { kind: 'increase', inches, previousInches: alertedToday.inches },
        state: next,
        reason: `up ${config.increasePercent}% or more from the ${alertedToday.inches}" already alerted today`,
      };
    }
    return {
      alert: null,
      state: next,
      reason: `already alerted today at ${alertedToday.inches}", and ${inches}" is not ${config.increasePercent}% higher`,
    };
  }

  // The 24-hour number stays on the page overnight. Without this check, yesterday's
  // report would text everyone again just after midnight.
  if (next.changedOn !== today) {
    return {
      alert: null,
      state: next,
      reason: `${inches}" is over the threshold, but the report has not changed since ${next.changedOn}`,
    };
  }

  return {
    alert: { kind: 'first', inches, previousInches: null },
    state: next,
    reason: `first reading over ${config.thresholdInches}" today`,
  };
}

/** State to save after an alert has actually been delivered. */
export function recordAlert(state, alert, now, timeZone) {
  return {
    ...state,
    lastAlert: { date: localDate(now, timeZone), inches: alert.inches, sentAt: now.toISOString() },
  };
}
