#!/usr/bin/env node
// Runs one check. Heroku Scheduler calls this every 10 minutes.
//
//   node bin/check.js                          real check
//   node bin/check.js --dry-run                print the text instead of sending it
//   node bin/check.js --simulate 9             send a TEST text as if 9" had fallen
//   node bin/check.js --simulate 9 --dry-run   print that test text

import { parseArgs } from 'node:util';
import { loadConfig } from '../src/config.js';
import { runCheck } from '../src/check.js';
import { fetchReading } from '../src/scraper.js';
import { sendSms } from '../src/sms.js';
import { openStore, memoryStore } from '../src/store.js';

async function main() {
  const { values } = parseArgs({
    options: {
      'dry-run': { type: 'boolean', default: false },
      simulate: { type: 'string' },
    },
  });
  const dryRun = values['dry-run'] || process.env.DRY_RUN === 'true';
  const simulating = values.simulate !== undefined;
  const config = loadConfig(process.env, { sending: !dryRun });

  let getReading = () => fetchReading();
  if (simulating) {
    const inches = Number(values.simulate);
    if (!Number.isFinite(inches) || inches < 0) {
      throw new Error(`--simulate needs a number of inches, got "${values.simulate}"`);
    }
    getReading = async () => ({
      newSnowInches: inches,
      observedAt: new Date().toISOString().slice(0, 16),
      lines: ['(made-up reading, not from the website)'],
    });
  }

  // A simulated reading must never touch the real alert history.
  let store;
  if (simulating || (dryRun && !config.databaseUrl)) {
    store = memoryStore();
  } else if (config.databaseUrl) {
    store = await openStore(config.databaseUrl);
  } else {
    throw new Error('DATABASE_URL is not set. Add the Heroku Postgres add-on, or use --dry-run.');
  }

  try {
    const result = await runCheck({
      config,
      store,
      getReading,
      send: ({ to, body }) => sendSms({ twilio: config.twilio, to, body }),
      test: simulating,
    });
    if (result.failed > 0) process.exitCode = 1;
  } finally {
    await store.close();
  }
}

main().catch((err) => {
  console.error(`Check failed: ${err.message}`);
  process.exitCode = 1;
});
