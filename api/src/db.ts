import 'dotenv/config';
import pg from 'pg';

const { Pool, types } = pg;

// Parse PostgreSQL NUMERIC (OID 1700) directly as JS float
types.setTypeParser(1700, (val: string) => parseFloat(val));

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error(
    'DATABASE_URL environment variable is required. Copy api/.env.example to api/.env and set your credentials.'
  );
}

export const pool = new Pool({
  connectionString,
});

export async function withTransaction<T>(
  fn: (client: pg.PoolClient) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
