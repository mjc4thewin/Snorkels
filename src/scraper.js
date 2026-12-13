// Gets the newest reading for the Apron weather station from Bridger Bowl's
// "Weather History" table (TABLE_URL below) and returns it as:
//
//   {
//     newSnowInches: number,  the "New" column: running total since the 4 PM reset
//     observedAt: string,     the row's date and time, e.g. '2026-12-13T09:00' (station local time)
//     lines: string[],        short lines for the text, e.g. the time, Tot, Wtr, Temp, Wind
//   }
//
// What is known about the page, from a screenshot and a web search (it has not
// been loaded from this code yet):
//   - Choices: Weather Station (Apron), Readings (5 Min or Hourly), Month, Day, Year.
//   - Columns: Time, Temp, Wind, Gusts, Dir, Hum, New, Tot, Wtr (there may be more).
//   - Newest row first. Values look like 9°F, 3 mph, E, 92%, 0″, 26.2″.
//   - The rows are loaded by script: the page's own HTML only says "Loading
//     weather history...". So the reader has to call the data feed the page
//     calls, which is still to be found.
//
// Only the newest row is needed. observedAt must come from that row, not from the
// clock: rules.js uses it to tell which 4 PM-to-4 PM snow day the reading is in.

export const TABLE_URL = 'https://bridgerbowl.com/weather/tables/apron';

/** Fetches a page and returns its HTML, with errors that say what went wrong. */
export async function fetchPage(url, fetchImpl = fetch) {
  let res;
  try {
    res = await fetchImpl(url, {
      headers: { 'User-Agent': 'snow-alert/1.0', Accept: 'text/html' },
      redirect: 'follow',
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    // fetch's own message is just "fetch failed"; the useful part is in the cause.
    const why = err.cause?.code ?? err.cause?.message ?? err.message;
    throw new Error(`Could not reach ${url} (${why})`);
  }
  if (!res.ok) throw new Error(`${url} answered with HTTP ${res.status}`);
  return res.text();
}

// NOT WRITTEN YET. The site could not be reached while this app was built, so the
// data feed behind the table is unknown. Until this is written against the real
// thing, every scheduled check stops here and no alert can go out.
export async function fetchReading() {
  throw new Error(
    'The weather table reader is not written yet (src/scraper.js fetchReading). ' +
      'Use --simulate to try everything else.',
  );
}
