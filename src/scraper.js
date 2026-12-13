// Gets the newest reading for the Apron weather station, the same numbers shown on
// https://bridgerbowl.com/weather/tables/apron, and returns it as:
//
//   {
//     newSnowInches: number,  the "New" column: running total since the 4 PM reset
//     observedAt: string,     the reading's own date and time, e.g. '2026-12-13T14:30'
//     lines: string[],        short lines for the text: time, Tot, Wtr, Temp, Wind
//   }
//
// The page does not contain the table. Its rows are loaded by script from the
// site's own data feed, so this asks the feed directly, with the request the page
// itself sends. The feed has a reading every 5 minutes, in Mountain Time. The top
// row of the page's Hourly table shows the newest of these for New, Tot and Wtr.

const FEED_URL = 'https://bridgerbowl.com/api/bridgerbowl-graphql';

const QUERY = `query WeatherReadings($station: String!, $dateRange: DateRange, $first: Int) {
  weather_readings(station: $station, date_range: $dateRange, first: $first) {
    data {
      date
      temperature
      wind
      wind_direction
      gusts
      humidity
      pressure
      new_snow
      total_snow
      water_content
    }
  }
}`;

const READING_DATE = /^(\d{4}-\d{2}-\d{2}) (\d{2}):(\d{2}):\d{2}$/;
const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];

export async function fetchReading({ fetchImpl = fetch } = {}) {
  let res;
  try {
    res = await fetchImpl(FEED_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'snow-alert/1.0' },
      // The last hour of readings, in case the very newest one is incomplete.
      body: JSON.stringify({ query: QUERY, variables: { station: 'apron', first: 12 } }),
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    // fetch's own message is just "fetch failed"; the useful part is in the cause.
    const why = err.cause?.code ?? err.cause?.message ?? err.message;
    throw new Error(`Could not reach the Bridger Bowl weather feed (${why})`);
  }
  if (!res.ok) throw new Error(`The Bridger Bowl weather feed answered with HTTP ${res.status}`);

  let payload;
  try {
    payload = await res.json();
  } catch {
    throw new Error('The Bridger Bowl weather feed did not answer with JSON');
  }
  return parseFeed(payload);
}

/** Turns the feed's answer into a reading. Throws if it has no usable Apron reading. */
export function parseFeed(payload) {
  if (payload?.errors?.length) {
    throw new Error(`The Bridger Bowl weather feed reported an error: ${payload.errors[0].message}`);
  }
  const readings = payload?.data?.weather_readings?.data;
  if (!Array.isArray(readings)) throw new Error('The Bridger Bowl weather feed answered in an unexpected shape');

  // The feed dates sort correctly as text. Newest first.
  const newest = readings
    .filter((r) => typeof r?.new_snow === 'number' && READING_DATE.test(r?.date ?? ''))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!newest) throw new Error('The Bridger Bowl weather feed has no recent Apron reading with a New snow figure');

  const [, date, hour, minute] = READING_DATE.exec(newest.date);
  return {
    newSnowInches: newest.new_snow,
    observedAt: `${date}T${hour}:${minute}`,
    lines: describe(newest, Number(hour), minute),
  };
}

function describe(r, hour, minute) {
  const has = (value) => typeof value === 'number';
  const clock = `${hour % 12 || 12}:${minute} ${hour < 12 ? 'AM' : 'PM'}`;

  const snow = [];
  if (has(r.total_snow)) snow.push(`total depth ${r.total_snow}"`);
  if (has(r.water_content)) snow.push(`water ${r.water_content}"`);

  const weather = [];
  if (has(r.temperature)) weather.push(`${r.temperature}F`);
  if (has(r.wind)) {
    const from = has(r.wind_direction) ? ` ${COMPASS[Math.round(r.wind_direction / 22.5) % 16]}` : '';
    weather.push(`wind ${r.wind} mph${from}`);
  }
  if (has(r.gusts)) weather.push(`gusts ${r.gusts} mph`);

  const lines = [snow.length ? `As of ${clock}: ${snow.join(', ')}` : `As of ${clock}`];
  if (weather.length) lines.push(weather.join(', '));
  return lines;
}
