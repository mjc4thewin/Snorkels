# Bridger Bowl snow alerts

Checks Bridger Bowl's Apron weather station every 10 minutes and texts a few
phones when 6 inches or more of new snow has built up since the 4 PM close.

> **Status:** reading the snow figure and deciding when to alert are tested
> against Bridger Bowl's real data. Sending texts has only been tested against a
> stand-in for Twilio, and the app has not been deployed to Heroku yet.

## Where the number comes from

The Apron station's Weather History table:
<https://bridgerbowl.com/weather/tables/apron>

That page loads its rows by script from the site's own data feed, so the app asks
the feed directly, with the same request the page sends. The feed has a reading
every 5 minutes. The app uses the newest one, which is also what the top row of
the page's Hourly table shows for New, Tot and Wtr.

The app alerts on the **New** figure. It is a running total: it resets to zero
just after 4 PM, when the lifts close, and builds through the night and the next
day. In the feed's history the 4:00 PM reading still carries the old total and
the 4:05 PM reading is back to zero.

New counts depth gained above the depth at that reset. If the snowpack settles
overnight, fresh snow has to make up the settling before New starts to rise.

## The rules

- **Trigger:** New is 6" or more.
- **One alert per snow day.** A snow day runs 4 PM to 4 PM, matching the reset, so
  a storm that builds overnight sends one text, not a second one at midnight.
- **A second alert in the same snow day** only when New is at least 25% higher
  than the last figure texted. After a 6" alert, the next goes out at 7.5" or
  more; after an 8" alert, at 10" or more.
- **After the 4 PM reset**, the next build-up to 6" alerts again.
- **If the texts fail**, the next check tries again. If some numbers fail and
  others succeed, the alert counts as sent and the failure is in the logs.

Each text has the new snow figure, a few details from the same table row, and the
link to the snow report.

## Try it

Needs Node.js 22.

```sh
npm install
npm test

# Print the text an alert would send. Needs no Twilio account or database.
node bin/check.js --simulate 9 --dry-run

# Read the real feed and print what a check would do, without sending anything.
node bin/check.js --dry-run

# Send a real TEST text to every number (needs the Twilio settings below).
node --env-file=.env bin/check.js --simulate 9
```

`--simulate` uses a made-up reading and never touches the saved alert history,
so it is safe to run at any time.

## Settings

Set these as Heroku config vars. For local runs, copy `.env.example` to `.env`.

| Variable | Needed | What it is |
| --- | --- | --- |
| `ALERT_PHONE_NUMBERS` | yes | Who gets the texts. Comma-separated, with country code: `+14065550101,+14065550102` |
| `TWILIO_ACCOUNT_SID` | yes | From the Twilio console |
| `TWILIO_AUTH_TOKEN` | yes | From the Twilio console |
| `TWILIO_FROM_NUMBER` | one of these | Your Twilio phone number, e.g. `+14065550100` |
| `TWILIO_MESSAGING_SERVICE_SID` | one of these | Use instead of a from number if you set up a Messaging Service |
| `DATABASE_URL` | yes | Set automatically by the Heroku Postgres add-on |
| `SNOW_THRESHOLD_INCHES` | no | Default `6` |
| `REALERT_INCREASE_PERCENT` | no | Default `25` |
| `SNOW_REPORT_URL` | no | The link put in each text. Default `https://bridgerbowl.com/weather/snow-report` |
| `DRY_RUN` | no | `true` makes scheduled checks log the text instead of sending it |

The 4 PM reset time is `RESET_HOUR` in `src/rules.js`.

## Deploy to Heroku

Add-on prices are Heroku's and may change; the database is about $5 a month.

```sh
heroku create your-app-name
heroku addons:create heroku-postgresql:essential-0
heroku addons:create scheduler:standard

heroku config:set \
  ALERT_PHONE_NUMBERS=+1...,+1...,+1... \
  TWILIO_ACCOUNT_SID=... \
  TWILIO_AUTH_TOKEN=... \
  TWILIO_FROM_NUMBER=+1...

git push heroku HEAD:main

# Confirm the texts arrive, then see what a real check would send.
heroku run -- node bin/check.js --simulate 9
heroku run -- node bin/check.js --dry-run
```

Then schedule it: run `heroku addons:open scheduler`, add a job with the command
`node bin/check.js`, and set it to run every 10 minutes.

`heroku logs --tail` shows each check. A quiet check looks like
`No alert: 3" is under the 6" threshold.` The site's feed fails now and then; that
check logs `Check failed: ...` and the next one, 10 minutes later, tries again.

There is no web page and nothing runs between checks, so `heroku ps` should show
no dynos.

## About Twilio

US carriers block texts from numbers that are not registered. A regular Twilio
number needs "A2P 10DLC" registration and a toll-free number needs toll-free
verification. Twilio's console walks you through either one; allow several days
for approval, and test with `--simulate` once it is done.

## Where things are

| File | What it does |
| --- | --- |
| `bin/check.js` | The command Heroku Scheduler runs |
| `src/scraper.js` | Gets the newest Apron reading from Bridger Bowl's weather feed |
| `src/rules.js` | Decides whether a reading should alert |
| `src/message.js` | Writes the text |
| `src/sms.js` | Sends it through Twilio |
| `src/store.js` | Remembers what was already alerted, in Postgres |
| `src/config.js` | Reads the settings |
