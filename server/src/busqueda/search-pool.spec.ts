import { Logger } from '@nestjs/common';
import { jest } from '@jest/globals';
import type { Pool } from 'pg';
import type { ApprovedRuntimePgConfig } from '../config/runtime-database-config';
import { CorpusSearchSourceAdapter } from '../corpus/corpus-search.adapter';
import { PostgresJurisprudenciaSearchAdapter } from './adapters/postgres-jurisprudencia-search.adapter';
import { OpenSearchDocumentRepository } from './opensearch/opensearch-document.repository';

describe('idle search connections after a PostgreSQL interruption', () => {
  // No connections are opened. Simulate pg-pool forwarding errors from idle sockets.
  const config = {
    host: '127.0.0.1',
    port: 1,
    database: 'synthetic',
  } as ApprovedRuntimePgConfig;

  it.each([
    ['corpus', () => new CorpusSearchSourceAdapter(config)],
    ['jurisprudencia', () => new PostgresJurisprudenciaSearchAdapter(config)],
    ['projection', () => new OpenSearchDocumentRepository(config)],
  ] as const)(
    'keeps the process alive for %s without logging database details',
    async (name, create) => {
      const log = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      const adapter = create();
      const pool = (adapter as unknown as { pool: Pool }).pool;
      try {
        expect(pool.totalCount).toBe(0);
        for (let i = 0; i < 2; i++) {
          expect(() =>
            pool.emit('error', new Error('synthetic-private-detail')),
          ).not.toThrow();
        }
        expect(log).toHaveBeenCalledTimes(1);
        expect(log).toHaveBeenCalledWith('SEARCH_IDLE_CONNECTION_LOST ' + name);
        expect(JSON.stringify(log.mock.calls)).not.toContain(
          'synthetic-private-detail',
        );
        expect(pool.totalCount).toBe(0);
      } finally {
        log.mockRestore();
        await adapter.close();
      }
    },
  );
});
