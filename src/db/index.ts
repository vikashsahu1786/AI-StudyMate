import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_POOL_ERROR_CODES = new Set([
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
]);

function isTransientIdleDisconnect(err: Error & { code?: string }): boolean {
  const message = err.message || '';
  return (
    (err.code ? TRANSIENT_POOL_ERROR_CODES.has(err.code) : false) ||
    message.includes('Connection terminated unexpectedly') ||
    message.includes('Client has encountered a connection error') ||
    message.includes('terminating connection due to administrator command')
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env.SQL_HOST,
      user: process.env.SQL_USER,
      password: process.env.SQL_PASSWORD,
      database: process.env.SQL_DB_NAME,
      max: 10,
      idleTimeoutMillis: 15000,
      connectionTimeoutMillis: 15000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });

    global._postgresPool.on('error', (err: Error & { code?: string }) => {
      // Cloud SQL Developer edition scales to zero and closes idle TCP sockets;
      // pg.Pool automatically discards the idle client and reconnects on the next query.
      if (isTransientIdleDisconnect(err)) {
        console.warn(`Idle SQL pool client closed (${err.code || err.message}); pool will reconnect on next query.`);
        return;
      }
      console.error('SQL pool error:', err.message);
    });
  }
  return global._postgresPool;
};

const pool = createPool();

export const db = drizzle(pool, { schema });
