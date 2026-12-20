import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { fileTypeFromFile } from 'file-type';
import sharp from 'sharp';
import type { AttachmentDTO } from '#lib/types/index.js';
import { getDatabase } from '#lib/server/db/driver.js';
import { transaction } from '#lib/server/db/transaction.js';
import { mapAttachment, type AttachmentRow } from '#lib/server/db/queries/attachments.js';
import { privateConfig } from '#lib/server/config/private.js';
import { safeStoragePath, storagePaths } from './paths';
import type { StagedUpload } from './uploads';
import { mutationLock } from '#lib/server/mutation-lock.js';
import { LocalizedError } from '#lib/server/i18n.js';

const acceptedTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp']
]);

async function sha256File(path: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

export async function processPhoto(placeId: string, staged: StagedUpload): Promise<AttachmentDTO> {
  let originalPath: string | null = null;
  let thumbnailPath: string | null = null;
  try {
    // Perform expensive file inspection, hashing, and Sharp resizing outside mutationLock.
    const detected = await fileTypeFromFile(staged.path);
    const extension = detected ? acceptedTypes.get(detected.mime) : undefined;
    if (!detected || !extension) throw new LocalizedError('error.photoType');
    if (
      staged.declaredMime &&
      staged.declaredMime !== 'application/octet-stream' &&
      staged.declaredMime !== detected.mime
    ) {
      throw new LocalizedError('error.photoTypeMismatch');
    }
    const image = sharp(staged.path, {
      failOn: 'error',
      limitInputPixels: 40_000_000,
      sequentialRead: true,
      animated: false
    });
    const metadata = await image.metadata();
    if (!metadata.width || !metadata.height) throw new LocalizedError('error.photoDimensions');
    if ((metadata.pages ?? 1) > 1) throw new LocalizedError('error.photoAnimated');

    const id = randomUUID();
    const storageName = `${randomUUID()}.${extension}`;
    const thumbnailStorageName = `${randomUUID()}.webp`;
    originalPath = safeStoragePath(storagePaths.originals, storageName);
    thumbnailPath = safeStoragePath(storagePaths.thumbnails, thumbnailStorageName);
    const [sha256] = await Promise.all([
      staged.sha256 ? Promise.resolve(staged.sha256) : sha256File(staged.path),
      sharp(staged.path, { limitInputPixels: 40_000_000, sequentialRead: true })
        .rotate()
        .resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82, effort: 4 })
        .toFile(thumbnailPath)
    ]);

    return await mutationLock.runExclusive(async () => {
      const database = getDatabase();
      if (!database.prepare('SELECT 1 FROM places WHERE id = ?').get(placeId)) {
        throw new LocalizedError('error.placeMissing');
      }
      const count = database
        .prepare('SELECT count(*) AS count FROM attachments WHERE place_id = ?')
        .get(placeId) as { count: number };
      if (count.count >= privateConfig.uploadMaxFilesPerPlace) {
        throw new LocalizedError('error.photoLimit', {
          count: privateConfig.uploadMaxFilesPerPlace
        });
      }
      await rename(staged.path, originalPath!);
      const now = new Date().toISOString();
      const row = transaction((db) => {
        const order = db
          .prepare(
            'SELECT coalesce(max(sort_order), -1) + 1 AS next_order FROM attachments WHERE place_id = ?'
          )
          .get(placeId) as { next_order: number };
        db.prepare(
          `INSERT INTO attachments (
             id, place_id, storage_name, thumbnail_storage_name, original_name, media_type,
             size_bytes, width, height, sha256, sort_order, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          id,
          placeId,
          storageName,
          thumbnailStorageName,
          staged.originalName,
          detected.mime,
          staged.bytes,
          metadata.width!,
          metadata.height!,
          sha256,
          order.next_order,
          now
        );
        return db
          .prepare('SELECT * FROM attachments WHERE id = ?')
          .get(id) as unknown as AttachmentRow;
      });
      return mapAttachment(row);
    });
  } catch (error) {
    if (originalPath) await rm(originalPath, { force: true }).catch(() => undefined);
    if (thumbnailPath) await rm(thumbnailPath, { force: true }).catch(() => undefined);
    throw error;
  } finally {
    await rm(staged.path, { force: true }).catch(() => undefined);
  }
}

export async function removePhoto(id: string): Promise<void> {
  return mutationLock.runExclusive(() => removePhotoUnlocked(id));
}

async function removePhotoUnlocked(id: string): Promise<void> {
  const row = transaction((database) => {
    const attachment = database.prepare('SELECT * FROM attachments WHERE id = ?').get(id) as
      AttachmentRow | undefined;
    if (!attachment) throw new LocalizedError('error.photoMissing');
    database.prepare('DELETE FROM attachments WHERE id = ?').run(id);
    return attachment;
  });
  await Promise.all([
    rm(safeStoragePath(storagePaths.originals, row.storage_name), { force: true }),
    rm(safeStoragePath(storagePaths.thumbnails, row.thumbnail_storage_name), { force: true })
  ]);
}
