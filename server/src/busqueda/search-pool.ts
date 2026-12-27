import { Logger } from '@nestjs/common';
import { Pool, type PoolConfig } from 'pg';

const log = new Logger('SearchPool');

export function createSearchPool(
  source: 'corpus' | 'jurisprudencia' | 'projection',
  config: PoolConfig,
): Pool {
  const pool = new Pool(config);
  // pg evicts broken idle clients before emitting this event. A new checkout
  // reconnects normally. Query errors still reject to their original caller.
  let nextWarning = 0;
  pool.on('error', () => {
    const now = Date.now();
    if (now < nextWarning) return;
    nextWarning = now + 30_000;
    log.warn('SEARCH_IDLE_CONNECTION_LOST ' + source);
  });
  return pool;
}
