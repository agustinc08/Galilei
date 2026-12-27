import { EventEmitter } from 'node:events';
import { OpenSearchDocumentRepository } from './opensearch-document.repository';

describe('OpenSearchDocumentRepository mutation barrier', () => {
  it('locks all source tables and the outbox before capturing the high-water mark', async () => {
    const queries: string[] = [];
    const client = Object.assign(new EventEmitter(), {
      query: jest.fn((sql: string) => {
        queries.push(sql);
        if (sql.includes('pg_advisory_lock'))
          return Promise.resolve({ rows: [{ acquired: true }] });
        if (sql.includes('pg_advisory_unlock'))
          return Promise.resolve({ rows: [{ released: true }] });
        if (sql.includes('MAX("id")'))
          return Promise.resolve({ rows: [{ watermark: '218842' }] });
        return Promise.resolve({ rows: [] });
      }),
      release: jest.fn(),
    });
    const repository = Object.create(
      OpenSearchDocumentRepository.prototype,
    ) as OpenSearchDocumentRepository;
    Object.defineProperty(repository, 'pool', {
      value: { connect: jest.fn().mockResolvedValue(client) },
    });

    await expect(
      repository.withMutationBarrier((_connection, watermark) =>
        Promise.resolve(watermark),
      ),
    ).resolves.toBe('218842');

    const lock = queries.find((sql) => sql.startsWith('LOCK TABLE'));
    expect(lock).toContain('"CorpusDocument"');
    expect(lock).toContain('"PersonalDocumentArchive"');
    expect(lock).toContain('"Sentencia"');
    expect(lock).toContain('"Sumario"');
    expect(lock).toContain('"SearchIndexOutbox"');
    expect(
      queries.findIndex((sql) => sql.startsWith('LOCK TABLE')),
    ).toBeLessThan(queries.findIndex((sql) => sql.includes('MAX("id")')));
    expect(queries).toContain('COMMIT');
    expect(client.release).toHaveBeenCalledTimes(1);
  });
});

it('excludes owner archives from incremental writes, full projections and parity checks', async () => {
  const query = jest.fn((sql: string) => {
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain(
      'FROM "PersonalDocumentArchive" a WHERE a."documentId"=d.id',
    );
    return { rows: [] };
  });
  const repository = Object.create(
    OpenSearchDocumentRepository.prototype,
  ) as OpenSearchDocumentRepository;
  const client = { query } as unknown as Parameters<
    typeof repository.corpusPage
  >[0];
  Object.defineProperty(repository, 'pool', { value: client });
  await repository.corpusPage(client, '', 5);
  await repository.corpusEligibleIdPage(client, '', 5);
  await repository.getCorpusDocument('personal-archive');
  expect(query).toHaveBeenCalledTimes(3);
});

describe('OpenSearchDocumentRepository stale Corpus deletes', () => {
  it('queues deduplicated exact deletes through the outbox', async () => {
    const query = jest
      .fn()
      .mockResolvedValue({ rows: [{ id: '41' }], rowCount: 1 });
    const repository = Object.create(
      OpenSearchDocumentRepository.prototype,
    ) as OpenSearchDocumentRepository;
    Object.defineProperty(repository, 'pool', { value: { query } });

    await expect(
      repository.enqueueDeleteForMissingCorpusDocuments([
        'cmvssujtj0009igic2xfqdxmx',
        'cmvssujtj0009igic2xfqdxmx',
      ]),
    ).resolves.toBe(1);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO "SearchIndexOutbox"'),
      [['cmvssujtj0009igic2xfqdxmx']],
    );
  });

  it('rejects non-Corpus IDs without writing to the outbox', async () => {
    const query = jest.fn();
    const repository = Object.create(
      OpenSearchDocumentRepository.prototype,
    ) as OpenSearchDocumentRepository;
    Object.defineProperty(repository, 'pool', { value: { query } });

    await expect(
      repository.enqueueDeleteForMissingCorpusDocuments([
        'JURISPRUDENCIA:SENTENCIA:41889',
      ]),
    ).rejects.toThrow('SEARCH_ORPHAN_CORPUS_ID_INVALID');
    expect(query).not.toHaveBeenCalled();
  });
});

describe('checked-out projection clients during PostgreSQL interruptions', () => {
  function fixture() {
    const client = Object.assign(new EventEmitter(), {
      query: jest.fn((sql: string) =>
        Promise.resolve({
          rows: [
            {
              acquired: sql.includes('advisory_lock'),
              released: sql.includes('advisory_unlock'),
            },
          ],
        }),
      ),
      release: jest.fn(),
    });
    const repository = Object.create(
      OpenSearchDocumentRepository.prototype,
    ) as OpenSearchDocumentRepository;
    Object.defineProperty(repository, 'pool', {
      value: { connect: () => Promise.resolve(client) },
    });
    return { client, repository };
  }
  it.each(['lock', 'read'])(
    'discards a broken %s connection and never reports success',
    async (mode) => {
      const { client, repository } = fixture();
      const work = () => {
        expect(() =>
          client.emit('error', new Error('private-db-details')),
        ).not.toThrow();
        return Promise.resolve(123);
      };
      const operation =
        mode === 'lock'
          ? repository.withAdvisoryLock(true, work)
          : repository.withReadSnapshot(work);
      await expect(operation).rejects.toThrow('SEARCH_CONNECTION_LOST');
      expect(client.release).toHaveBeenCalledTimes(1);
      expect(client.release).toHaveBeenCalledWith(true);
      expect(client.listenerCount('error')).toBe(0);
    },
  );

  it('discards the connection when the advisory unlock fails', async () => {
    const { client, repository } = fixture();
    const work = () => {
      client.query.mockRejectedValueOnce(new Error('unlock lost'));
      return Promise.resolve(123);
    };
    await expect(repository.withAdvisoryLock(true, work)).rejects.toThrow(
      'unlock lost',
    );
    expect(client.release).toHaveBeenCalledWith(true);
  });

  it('never reports a lost advisory lock as a successful batch', async () => {
    const { client, repository } = fixture();
    await expect(
      repository.withAdvisoryLock(true, () => {
        client.query.mockResolvedValueOnce({
          rows: [{ acquired: false, released: false }],
        });
        return Promise.resolve(123);
      }),
    ).rejects.toThrow('SEARCH_INDEX_LOCK_NOT_HELD');
    expect(client.release).toHaveBeenCalledWith(true);
  });

  it('keeps the application error and discards an unconfirmed rollback', async () => {
    const { client, repository } = fixture();
    const work = () => {
      client.query.mockRejectedValueOnce(new Error('rollback lost'));
      return Promise.reject(new Error('failed index'));
    };
    await expect(repository.withReadSnapshot(work)).rejects.toThrow(
      'failed index',
    );
    expect(client.release).toHaveBeenCalledWith(true);
  });
});
