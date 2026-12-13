// Sends one text through Twilio's REST API. No SDK needed: it is a single POST.

/** Resolves with the Twilio message id, or throws with Twilio's own error text. */
export async function sendSms({ twilio, to, body, fetchImpl = fetch }) {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twilio.accountSid)}/Messages.json`;

  const params = new URLSearchParams({ To: to, Body: body });
  if (twilio.messagingServiceSid) {
    params.set('MessagingServiceSid', twilio.messagingServiceSid);
  } else {
    params.set('From', twilio.fromNumber);
  }

  const auth = Buffer.from(`${twilio.accountSid}:${twilio.authToken}`).toString('base64');
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
    signal: AbortSignal.timeout(15_000),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = data.code ? ` (Twilio error ${data.code})` : '';
    throw new Error(`Twilio refused the text with HTTP ${res.status}: ${data.message ?? 'no details given'}${code}`);
  }
  return data.sid;
}
