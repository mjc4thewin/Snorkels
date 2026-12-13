// Gets the newest hourly reading for the Apron weather station from Bridger
// Bowl's Weather page (Tables tab, "Weather History") and returns it as:
//
//   {
//     newSnowInches: number,  the "New" column: running total since the 4 PM reset
//     observedAt: string,     the row's date and time, e.g. '2026-12-13T09:00' (station local time)
//     lines: string[],        short lines for the text, e.g. the time, Tot, Wtr, Temp, Wind
//   }
//
// What is known about the page, from a screenshot of it:
//   - Choices: Weather Station (use "Apron"), Readings (use "Hourly"), Month, Day, Year.
//   - Columns: Time, Temp, Wind, Gusts, Dir, Hum, New, Tot, Wtr (there may be more).
//   - Newest row first. Values look like 9°F, 3 mph, E, 92%, 0″, 26.2″.
//
// Only the newest row is needed. observedAt must come from that row, not from the
// clock: rules.js uses it to tell which 4 PM-to-4 PM snow day the reading is in.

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
// page's address and markup are unknown. Until this is written against the real
// page, every scheduled check stops here and no alert can go out.
export async function fetchReading() {
  throw new Error(
    'The weather table reader is not written yet (src/scraper.js fetchReading). ' +
      'Use --simulate to try everything else.',
  );
}
