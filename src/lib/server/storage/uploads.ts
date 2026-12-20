import Busboy from 'busboy';
import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { pipeline } from 'node:stream/promises';
import { createHash, randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { privateConfig } from '#lib/server/config/private.js';
import { storagePaths } from './paths';
import { LocalizedError } from '#lib/server/i18n.js';

export interface StagedUpload {
  path: string;
  originalName: string;
  declaredMime: string;
  bytes: number;
  sha256?: string;
}

function safeOriginalName(value = ''): string {
  const name = value
    .split(/[\\/]/)
    .at(-1)!
    .split('')
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code > 31 && code !== 127;
    })
    .join('')
    .trim()
    .slice(0, 255);
  return name || 'photo';
}

export function streamSinglePhoto(request: Request): Promise<StagedUpload> {
  if (!request.body) return Promise.reject(new LocalizedError('error.photoNone'));
  return new Promise((resolve, reject) => {
    let received = false;
    let resolved = false;
    let uploadPromise: Promise<void> | null = null;
    let staged: StagedUpload | null = null;
    const busboy = Busboy({
      headers: Object.fromEntries(request.headers),
      limits: {
        files: 1,
        fileSize: privateConfig.uploadMaxFileSizeMb * 1024 * 1024,
        fields: 5,
        parts: 6
      }
    });
    const fail = async (error: Error) => {
      if (resolved) return;
      resolved = true;
      if (staged) await rm(staged.path, { force: true }).catch(() => undefined);
      reject(error);
    };
    busboy.on('file', (field, stream, info) => {
      if (field !== 'photo' || received) {
        stream.resume();
        return;
      }
      received = true;
      const path = join(storagePaths.uploadStaging, `${randomUUID()}.upload`);
      const hash = createHash('sha256');
      staged = {
        path,
        originalName: safeOriginalName(info.filename),
        declaredMime: info.mimeType,
        bytes: 0
      };
      stream.on('data', (chunk: Buffer) => {
        if (staged) {
          staged.bytes += chunk.length;
          hash.update(chunk);
        }
      });
      stream.on('limit', () => void fail(new LocalizedError('error.photoSize')));
      uploadPromise = pipeline(stream, createWriteStream(path, { mode: 0o600 })).then(() => {
        if (staged) staged.sha256 = hash.digest('hex');
      });
      uploadPromise.catch((error) => void fail(error));
    });
    busboy.on(
      'error',
      (error) => void fail(error instanceof Error ? error : new Error('Multipart upload failed'))
    );
    busboy.on('finish', async () => {
      if (resolved) return;
      if (!staged || !uploadPromise) return void fail(new LocalizedError('error.photoNone'));
      try {
        await uploadPromise;
        if (staged.bytes === 0) return void fail(new LocalizedError('error.photoEmpty'));
        resolved = true;
        resolve(staged);
      } catch (error) {
        void fail(error instanceof Error ? error : new Error('Upload failed'));
      }
    });
    const stream = Readable.fromWeb(request.body as unknown as NodeReadableStream);
    stream.on('error', (error) => void fail(error));
    stream.pipe(busboy);
  });
}
