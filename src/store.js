// Remembers the alert state between runs. Heroku dynos lose their files on every
// restart, so the state lives in one row of a Postgres table.

import pg from 'pg';

const TABLE = `
  CREATE TABLE IF NOT EXISTS snow_alert_state (
    id integer PRIMARY KEY CHECK (id = 1),
    state jsonb NOT NULL,
    updated_at timestamptz NOT NULL DEFAULT now()
  )`;

export async function openStore(databaseUrl) {
  const { hostname } = new URL(databaseUrl);
  const local = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '';
  const client = new pg.Client({
    connectionString: databaseUrl,
    // Heroku Postgres requires SSL and uses a self-signed certificate.
    ssl: local ? false : { rejectUnauthorized: false },
  });
  await client.connect();
  await client.query(TABLE);

  return {
    async load() {
      const { rows } = await client.query('SELECT state FROM snow_alert_state WHERE id = 1');
      return rows[0]?.state ?? null;
    },
    async save(state) {
      await client.query(
        `INSERT INTO snow_alert_state (id, state) VALUES (1, $1)
         ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
        [JSON.stringify(state)],
      );
    },
    async close() {
      await client.end();
    },
  };
}

/** Keeps state only for the length of one run. Used for dry runs and test texts. */
export function memoryStore(initial = null) {
  let state = initial;
  return {
    async load() {
      return state;
    },
    async save(next) {
      state = next;
    },
    async close() {},
  };
}
