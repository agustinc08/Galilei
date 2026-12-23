import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { LocalDocumentStorageAdapter } from './document-storage.adapter';

describe('Content-addressed local storage', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'galilei-blob-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('deduplicates concurrent writes and removes temporary files', async () => {
    const adapter = new LocalDocumentStorageAdapter(root);
    const bytes = Buffer.from('synthetic content');
    const stored = await Promise.all(
      Array.from({ length: 12 }, () => adapter.put('fixture.pdf', bytes)),
    );
    expect(new Set(stored.map(({ storageKey }) => storageKey)).size).toBe(1);
    const key = stored[0].storageKey;
    await expect(adapter.get(key)).resolves.toEqual(bytes);
    await expect(readdir(path.dirname(path.join(root, key)))).resolves.toEqual([
      path.basename(key),
    ]);
  });

  it('preserves a corrupted target for investigation', async () => {
    const adapter = new LocalDocumentStorageAdapter(root);
    const bytes = Buffer.from('synthetic content');
    const { storageKey } = await adapter.put('fixture.pdf', bytes);
    await writeFile(path.join(root, storageKey), 'corrupt');
    await expect(adapter.put('fixture.pdf', bytes)).rejects.toThrow(
      'Storage integrity failure',
    );
    await expect(adapter.get(storageKey)).resolves.toEqual(
      Buffer.from('corrupt'),
    );
  });

  it('reads independent byte ranges and rejects a blob changed after verification', async () => {
    const adapter = new LocalDocumentStorageAdapter(root);
    const bytes = Buffer.alloc(2 * 1024 * 1024, 42);
    const { storageKey, sha256 } = await adapter.put('large.pdf', bytes);
    const range = async (start: number) => {
      const { handle, size } = await adapter.openVerified(storageKey, sha256);
      try {
        expect(size).toBe(bytes.length);
        const sample = Buffer.alloc(128);
        await handle.read(sample, 0, sample.length, start);
        return sample;
      } finally {
        await handle.close();
      }
    };
    await expect(Promise.all([range(0), range(1024)])).resolves.toEqual([
      Buffer.alloc(128, 42),
      Buffer.alloc(128, 42),
    ]);
    await writeFile(
      path.join(root, storageKey),
      Buffer.alloc(bytes.length, 43),
    );
    await expect(adapter.openVerified(storageKey, sha256)).rejects.toThrow(
      'Storage integrity failure',
    );
  });
});
