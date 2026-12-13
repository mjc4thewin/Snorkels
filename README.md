# Bridger Bowl snow alerts

Checks the [Bridger Bowl snow report](https://bridgerbowl.com/snow-report) every
10 minutes and texts a few phones when the 24-hour new snow is over 6 inches.

> **Not ready to deploy yet.** The part that reads the snow report page
> (`parseSnowReport` in `src/scraper.js`) is not written, because the page could
> not be reached while the rest was built. Until it is, a scheduled check stops
> with an error and sends nothing. Everything else works and can be tried with
> `--simulate` (see below).

## The rules

- **Trigger:** the highest 24-hour new snow figure on the report is *over* 6".
  Exactly 6" does not alert.
- **One alert per calendar day**, Mountain Time.
- **A second alert the same day** only when the figure is at least 25% higher
  than the last one texted. After an 8" alert, the next goes out at 10" or more;
  after that one, at 12.5" or more.
- **No repeat of yesterday's report.** The 24-hour figure stays on the page
  overnight, so a new day's first alert also needs the report to have changed
  that day. Otherwise yesterday's number would text everyone just after midnight.
- **If the texts fail**, the next check tries again. If some numbers fail and
  others succeed, the alert counts as sent and the failure is in the logs.

Each text has the headline figure, a few lines from the snow table, and the link
to the snow report.

## Try it

Needs Node.js 22.

```sh
npm install
npm test

# Print the text an alert would send. Needs no Twilio account or database.
node bin/check.js --simulate 9 --dry-run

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
| `ALERT_TIMEZONE` | no | Default `America/Denver` |
| `SNOW_REPORT_URL` | no | Page to read and to link in the text. Default `https://bridgerbowl.com/snow-report` |
| `DRY_RUN` | no | `true` makes scheduled checks log the text instead of sending it |

## Deploy to Heroku

Do this once the page reader is written. Add-on prices are Heroku's and may
change; the database is about $5 a month.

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

`heroku logs --tail` shows each check. A quiet day looks like
`No alert: 3" is not over the 6" threshold.`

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
| `src/scraper.js` | Fetches the page and reads the snow table (**reader not written yet**) |
| `src/rules.js` | Decides whether a reading should alert |
| `src/message.js` | Writes the text |
| `src/sms.js` | Sends it through Twilio |
| `src/store.js` | Remembers what was already alerted, in Postgres |
| `src/config.js` | Reads the settings |
