// These run against a stand-in for Twilio. They check the request this app
// builds, not that Twilio accepts it.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sendSms } from '../src/sms.js';

const twilio = { accountSid: 'ACtest', authToken: 'secret', fromNumber: '+14065550100', messagingServiceSid: null };

function fakeFetch(status, json) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return { ok: status >= 200 && status < 300, status, json: async () => json };
  };
  return { fetchImpl, calls };
}

test('posts the text to the account, with the sender, recipient and body', async () => {
  const { fetchImpl, calls } = fakeFetch(201, { sid: 'SM123' });
  const sid = await sendSms({ twilio, to: '+14065550101', body: 'Bridger Bowl: 9" new snow', fetchImpl });

  assert.equal(sid, 'SM123');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://api.twilio.com/2010-04-01/Accounts/ACtest/Messages.json');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(
    calls[0].options.headers.Authorization,
    'Basic ' + Buffer.from('ACtest:secret').toString('base64'),
  );
  const sent = new URLSearchParams(calls[0].options.body);
  assert.equal(sent.get('To'), '+14065550101');
  assert.equal(sent.get('From'), '+14065550100');
  assert.equal(sent.get('Body'), 'Bridger Bowl: 9" new snow');
  assert.equal(sent.has('MessagingServiceSid'), false);
});

test('uses the messaging service instead of a from number when one is set', async () => {
  const { fetchImpl, calls } = fakeFetch(201, { sid: 'SM123' });
  await sendSms({
    twilio: { ...twilio, messagingServiceSid: 'MGtest' },
    to: '+14065550101',
    body: 'hi',
    fetchImpl,
  });
  const sent = new URLSearchParams(calls[0].options.body);
  assert.equal(sent.get('MessagingServiceSid'), 'MGtest');
  assert.equal(sent.has('From'), false);
});

test("a refusal throws with Twilio's own message and code", async () => {
  const { fetchImpl } = fakeFetch(400, { code: 21211, message: "The 'To' number is not a valid phone number." });
  await assert.rejects(
    sendSms({ twilio, to: '+1', body: 'hi', fetchImpl }),
    /HTTP 400: The 'To' number is not a valid phone number\. \(Twilio error 21211\)/,
  );
});
