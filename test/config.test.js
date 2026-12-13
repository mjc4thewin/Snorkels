import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadConfig } from '../src/config.js';

const good = {
  ALERT_PHONE_NUMBERS: '+14065550101, +14065550102,+14065550103',
  TWILIO_ACCOUNT_SID: 'ACtest',
  TWILIO_AUTH_TOKEN: 'secret',
  TWILIO_FROM_NUMBER: '+14065550100',
};

test('defaults: over 6 inches, 25%, Mountain Time, the snow report link', () => {
  const config = loadConfig(good);
  assert.equal(config.thresholdInches, 6);
  assert.equal(config.increasePercent, 25);
  assert.equal(config.timeZone, 'America/Denver');
  assert.equal(config.reportUrl, 'https://bridgerbowl.com/snow-report');
  assert.deepEqual(config.phoneNumbers, ['+14065550101', '+14065550102', '+14065550103']);
});

test('settings can be overridden', () => {
  const config = loadConfig({ ...good, SNOW_THRESHOLD_INCHES: '8', REALERT_INCREASE_PERCENT: '50' });
  assert.equal(config.thresholdInches, 8);
  assert.equal(config.increasePercent, 50);
});

test('missing Twilio settings and bad phone numbers are all listed at once', () => {
  assert.throws(
    () => loadConfig({ ALERT_PHONE_NUMBERS: '406-555-0101' }),
    (err) => {
      assert.match(err.message, /"406-555-0101" must look like \+14065551234/);
      assert.match(err.message, /TWILIO_ACCOUNT_SID is not set/);
      assert.match(err.message, /TWILIO_AUTH_TOKEN is not set/);
      assert.match(err.message, /TWILIO_FROM_NUMBER or TWILIO_MESSAGING_SERVICE_SID/);
      return true;
    },
  );
});

test('a dry run needs no Twilio settings', () => {
  const config = loadConfig({}, { sending: false });
  assert.equal(config.dryRun, true);
});

test('a threshold that is not a number is rejected', () => {
  assert.throws(() => loadConfig({ ...good, SNOW_THRESHOLD_INCHES: 'six' }), /SNOW_THRESHOLD_INCHES must be a number/);
});

test('a misspelled time zone is rejected', () => {
  assert.throws(() => loadConfig({ ...good, ALERT_TIMEZONE: 'America/Devner' }));
});
