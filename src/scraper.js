// Fetches the Bridger Bowl snow report and turns it into a reading:
//
//   {
//     inches24h: number,     the highest 24-hour new snow figure across locations
//     lines: string[],       short lines describing the new snow table, for the text
//     updatedText?: string,  the page's "last updated" text, if it has one
//   }
//
// `lines` and `updatedText` should hold only what employees enter. Anything that
// changes by itself (live temperature, wind) would make every run look like a
// fresh report and defeat the "has the report changed today" check in rules.js.

export async function fetchReading({ reportUrl, fetchImpl = fetch }) {
  let res;
  try {
    res = await fetchImpl(reportUrl, {
      headers: { 'User-Agent': 'snow-alert/1.0', Accept: 'text/html' },
      redirect: 'follow',
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    // fetch's own message is just "fetch failed"; the useful part is in the cause.
    const why = err.cause?.code ?? err.cause?.message ?? err.message;
    throw new Error(`Could not reach the snow report page at ${reportUrl} (${why})`);
  }
  if (!res.ok) throw new Error(`The snow report page answered with HTTP ${res.status}`);
  return parseSnowReport(await res.text());
}

// NOT WRITTEN YET. The page could not be reached while this app was built, so its
// layout is unknown. Until this is filled in against the real page, every
// scheduled check stops here and no alert can go out.
export function parseSnowReport(html) {
  throw new Error(
    'The snow report reader is not written yet (src/scraper.js parseSnowReport). ' +
      'Use --simulate to try everything else.',
  );
}
