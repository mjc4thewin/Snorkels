// One check: read the report, decide, text, remember.

import { evaluate, recordAlert } from './rules.js';
import { buildMessage } from './message.js';

const mask = (number) => `...${number.slice(-4)}`;

/**
 * @param getReading  async () => reading (see scraper.js)
 * @param send        async ({ to, body }) => message id
 * @param test        marks the text as a test alert
 * Returns { alerted, delivered, failed }.
 */
export async function runCheck({ config, store, getReading, send, now = new Date(), log = console.log, test = false }) {
  const reading = await getReading();
  const state = await store.load();
  const { alert, state: next, reason } = evaluate({ state, reading, now, config });

  if (!alert) {
    log(`No alert: ${reason}.`);
    if (!config.dryRun) await store.save(next);
    return { alerted: false, delivered: 0, failed: 0 };
  }

  const body = buildMessage({ alert, reading, reportUrl: config.reportUrl, test });

  if (config.dryRun) {
    log(`Dry run (${reason}). This text would go to ${config.phoneNumbers.length} number(s):\n${body}`);
    return { alerted: false, delivered: 0, failed: 0 };
  }

  const results = await Promise.allSettled(config.phoneNumbers.map((to) => send({ to, body })));
  let delivered = 0;
  results.forEach((result, i) => {
    const to = mask(config.phoneNumbers[i]);
    if (result.status === 'fulfilled') {
      delivered += 1;
      log(`Text sent to ${to} (${result.value}).`);
    } else {
      log(`Text to ${to} FAILED: ${result.reason.message}`);
    }
  });

  // If nobody got the text, leave today unalerted so the next run tries again.
  await store.save(delivered > 0 ? recordAlert(next, alert, now, config.timeZone) : next);
  return { alerted: delivered > 0, delivered, failed: results.length - delivered };
}
