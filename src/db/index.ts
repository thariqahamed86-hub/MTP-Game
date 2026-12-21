import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_PG_CODES = new Set([
  '57P01', // admin_shutdown
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  '08006', // connection_failure
  'ECONNRESET',
  'EPIPE',
  'ETIMEDOUT',
]);

export function isTransientPgDisconnect(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string };
  if (typeof e.code === 'string' && TRANSIENT_PG_CODES.has(e.code)) return true;
  const msg = typeof e.message === 'string' ? e.message : '';
  return (
    msg.includes('Connection terminated unexpectedly') ||
    msg.includes('Connection terminated due to connection timeout') ||
    msg.includes('Client has encountered a connection error') ||
    msg.includes('terminating connection due to administrator command')
  );
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      connectionTimeoutMillis: 15000,
      // Retire idle clients proactively before Cloud SQL scale-to-zero or NAT proxies drop them
      idleTimeoutMillis: 20000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err) => {
      if (isTransientPgDisconnect(err)) {
        // pg.Pool automatically evicts dead idle clients and reconnects on the next query
        console.warn(`SQL pool recycled idle client after disconnect: ${err.message}`);
        return;
      }
      console.error('Unexpected SQL pool error:', err.message || String(err));
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });
