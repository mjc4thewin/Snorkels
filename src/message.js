// Builds the text message. Plain ASCII only: other characters make carriers
// split a text into many more (billed) segments.

const MAX_LENGTH = 480; // about three text segments

/** `alert` comes from rules.evaluate; `reading.lines` are short lines describing the table row. */
export function buildMessage({ alert, reading, reportUrl, test = false }) {
  const headline =
    alert.kind === 'increase'
      ? `Bridger Bowl update: now ${alert.inches}" new snow since 4 PM close (was ${alert.previousInches}" at the last alert)`
      : `Bridger Bowl: ${alert.inches}" new snow since 4 PM close (Apron station)`;

  const top = test ? ['TEST ALERT', headline] : [headline];
  const details = [...(reading.lines ?? [])];

  // If there are many detail lines, drop them from the end rather than lose the link.
  let body = [...top, ...details, reportUrl].join('\n');
  while (body.length > MAX_LENGTH && details.length > 0) {
    details.pop();
    body = [...top, ...details, reportUrl].join('\n');
  }
  return body;
}
