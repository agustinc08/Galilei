import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  PayloadTooLargeException,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { Request } from 'express';
import type { Options, StorageEngine } from 'multer';
import { Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { finalize } from 'rxjs';

const mib = 1024 * 1024;
const maxBufferedBytes =
  positiveSetting('BJC_DOCUMENT_UPLOAD_BATCH_MIB', 40, 100) * mib;
const maxActive = positiveSetting('BJC_DOCUMENT_UPLOAD_CONCURRENCY', 2, 4);
export const documentUploadPolicy = {
  concurrency: maxActive,
  maxBatchBytes: maxBufferedBytes,
  maxFileBytes: Math.min(20 * mib, maxBufferedBytes),
};
const requests = new WeakMap<Request, { bytes: number }>();
let active = 0;

@Injectable()
export class DocumentUploadCapacityInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    if (active >= maxActive) {
      http
        .getResponse<import('express').Response>()
        .setHeader('Retry-After', '1');
      throw new ServiceUnavailableException(
        'Hay varias cargas en curso. Volvé a intentar.',
      );
    }
    active += 1;
    requests.set(request, { bytes: 0 });
    return next.handle().pipe(
      finalize(() => {
        requests.delete(request);
        active -= 1;
      }),
    );
  }
}

const storage: StorageEngine = {
  _handleFile(request, file, done) {
    const budget = requests.get(request);
    if (!budget) {
      file.stream.resume();
      done(new ServiceUnavailableException('No se pudo iniciar la carga.'));
      return;
    }
    const chunks: Buffer[] = [];
    let size = 0;
    // Keep consuming the rejected part so Multer can complete safely.
    let exceeded = false;
    const sink = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        if (!exceeded && budget.bytes + chunk.length <= maxBufferedBytes) {
          budget.bytes += chunk.length;
          size += chunk.length;
          chunks.push(chunk);
        } else {
          exceeded = true;
        }
        callback();
      },
    });
    void pipeline(file.stream, sink).then(
      () => {
        if (exceeded) {
          done(
            new PayloadTooLargeException(
              'Los archivos superan el tamaño total permitido por carga.',
            ),
          );
        } else {
          done(null, { buffer: Buffer.concat(chunks, size), size });
        }
      },
      (error: Error) => done(error),
    );
  },
  _removeFile(_request, file, done) {
    delete (file as Partial<Express.Multer.File>).buffer;
    done(null);
  },
};

export const boundedDocumentUpload = {
  storage,
  defParamCharset: 'utf8',
  limits: {
    fileSize: documentUploadPolicy.maxFileBytes,
    files: 20,
    fields: 8,
    parts: 29,
    fieldSize: 8 * 1024,
    fieldArrayIndexLimit: 20,
  },
} satisfies Options;

function positiveSetting(key: string, fallback: number, maximum: number) {
  const value = Number(process.env[key]);
  return Number.isInteger(value) && value > 0
    ? Math.min(value, maximum)
    : fallback;
}
