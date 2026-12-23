import { createHash, randomUUID } from 'node:crypto';
import {
  access,
  link,
  mkdir,
  open,
  readFile,
  stat,
  unlink,
} from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';

export type StoredDocument = {
  storageKey: string;
  sha256: string;
  sizeBytes: number;
};

export interface DocumentStorageAdapter {
  readonly root?: string;
  put(filename: string, content: Buffer): Promise<StoredDocument>;
  get(storageKey: string): Promise<Buffer>;
  isAvailable?(): Promise<boolean>;
}

export class StoragePublicationError extends Error {
  constructor(cause: unknown) {
    super(
      'El almacenamiento no admite la publicación atómica de este archivo.',
      { cause },
    );
  }
}

export class LocalDocumentStorageAdapter implements DocumentStorageAdapter {
  readonly root: string;
  private readonly verified = new Map<string, string>();
  constructor(
    root = process.env.BJC_CORPUS_STORAGE_PATH ||
      path.resolve(process.cwd(), '../_dev-corpus-storage'),
  ) {
    this.root = path.resolve(root);
  }

  async put(filename: string, content: Buffer): Promise<StoredDocument> {
    const sha256 = createHash('sha256').update(content).digest('hex');
    const ext =
      path
        .extname(filename)
        .toLowerCase()
        .replace(/[^.a-z0-9]/gu, '')
        .slice(0, 11) || '.bin';
    const storageKey = `${sha256.slice(0, 2)}/${sha256}${ext}`;
    const target = this.resolveKey(storageKey);
    await mkdir(path.dirname(target), { recursive: true });
    const stored = { storageKey, sha256, sizeBytes: content.byteLength };
    const verifyExisting = async () => {
      const existing = await readFile(target);
      if (createHash('sha256').update(existing).digest('hex') !== sha256)
        throw new Error('Storage integrity failure.');
    };
    try {
      await verifyExisting();
      return stored;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }

    const temporary = `${target}.${randomUUID()}.tmp`;
    const handle = await open(temporary, 'wx', 0o600);
    try {
      try {
        await handle.writeFile(content);
        await handle.sync();
      } finally {
        await handle.close();
      }
      try {
        // A hard link publishes the complete file without replacing an existing key.
        await link(temporary, target);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST')
          throw new StoragePublicationError(error);
        await verifyExisting();
      }
    } finally {
      await unlink(temporary);
    }
    return stored;
  }

  async get(storageKey: string) {
    return readFile(this.resolveKey(storageKey));
  }

  async openVerified(storageKey: string, expectedSha256: string) {
    return this.openVerifiedPath(this.resolveKey(storageKey), expectedSha256);
  }

  /** For absolute paths already authorized by the caller's document lookup. */
  async openVerifiedPath(target: string, expectedSha256: string) {
    const handle = await open(target, 'r');
    const identity = async () => {
      const info = await handle.stat({ bigint: true });
      if (!info.isFile() || info.size > BigInt(Number.MAX_SAFE_INTEGER))
        throw new Error('Invalid stored document.');
      return {
        fingerprint: [
          expectedSha256,
          info.dev,
          info.ino,
          info.size,
          info.mtimeNs,
          info.ctimeNs,
        ].join(':'),
        size: Number(info.size),
      };
    };
    try {
      const before = await identity();
      if (this.verified.get(target) !== before.fingerprint) {
        const hash = createHash('sha256');
        for await (const chunk of handle.createReadStream({
          start: 0,
          autoClose: false,
        }))
          hash.update(chunk as Buffer);
        if (
          hash.digest('hex') !== expectedSha256 ||
          (await identity()).fingerprint !== before.fingerprint
        )
          throw new Error('Storage integrity failure.');
        this.verified.delete(target);
        this.verified.set(target, before.fingerprint);
        if (this.verified.size > 1024) {
          const oldest = this.verified.keys().next().value;
          if (oldest) this.verified.delete(oldest);
        }
      }
      return { handle, size: before.size };
    } catch (error) {
      await handle.close();
      throw error;
    }
  }

  async isAvailable() {
    try {
      const info = await stat(this.root);
      if (!info.isDirectory()) return false;
      await access(this.root, constants.R_OK | constants.W_OK);
      return true;
    } catch {
      return false;
    }
  }

  private resolveKey(storageKey: string) {
    if (!/^[a-f0-9]{2}\/[a-f0-9]{64}\.[a-z0-9]{1,10}$/u.test(storageKey)) {
      throw new Error('Storage key inválida.');
    }
    const target = path.resolve(this.root, storageKey);
    if (!target.startsWith(`${this.root}${path.sep}`))
      throw new Error('Storage key fuera de la raíz permitida.');
    return target;
  }
}
