// Reads settings from environment variables (Heroku config vars).

const E164 = /^\+[1-9]\d{6,14}$/;

function number(value, fallback, name) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) throw new Error(`${name} must be a number of zero or more, got "${value}"`);
  return n;
}

/**
 * @param env      usually process.env
 * @param sending  false for a dry run, where Twilio settings are not needed
 */
export function loadConfig(env = process.env, { sending = true } = {}) {
  const config = {
    reportUrl: env.SNOW_REPORT_URL || 'https://bridgerbowl.com/snow-report',
    thresholdInches: number(env.SNOW_THRESHOLD_INCHES, 6, 'SNOW_THRESHOLD_INCHES'),
    increasePercent: number(env.REALERT_INCREASE_PERCENT, 25, 'REALERT_INCREASE_PERCENT'),
    timeZone: env.ALERT_TIMEZONE || 'America/Denver',
    databaseUrl: env.DATABASE_URL || null,
    dryRun: !sending,
    phoneNumbers: (env.ALERT_PHONE_NUMBERS ?? '')
      .split(',')
      .map((n) => n.trim())
      .filter(Boolean),
    twilio: {
      accountSid: env.TWILIO_ACCOUNT_SID || null,
      authToken: env.TWILIO_AUTH_TOKEN || null,
      fromNumber: env.TWILIO_FROM_NUMBER || null,
      messagingServiceSid: env.TWILIO_MESSAGING_SERVICE_SID || null,
    },
  };

  // Fails early on a typo such as "America/Devner".
  new Intl.DateTimeFormat('en-CA', { timeZone: config.timeZone });

  if (sending) {
    const problems = [];
    if (config.phoneNumbers.length === 0) problems.push('ALERT_PHONE_NUMBERS is not set');
    for (const n of config.phoneNumbers) {
      if (!E164.test(n)) problems.push(`ALERT_PHONE_NUMBERS: "${n}" must look like +14065551234`);
    }
    if (!config.twilio.accountSid) problems.push('TWILIO_ACCOUNT_SID is not set');
    if (!config.twilio.authToken) problems.push('TWILIO_AUTH_TOKEN is not set');
    if (!config.twilio.fromNumber && !config.twilio.messagingServiceSid) {
      problems.push('set TWILIO_FROM_NUMBER or TWILIO_MESSAGING_SERVICE_SID');
    }
    if (problems.length > 0) throw new Error(`Settings problem:\n- ${problems.join('\n- ')}`);
  }

  return config;
}
