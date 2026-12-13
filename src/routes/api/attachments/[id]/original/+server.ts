import { error, type RequestHandler } from '@sveltejs/kit';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { uuidSchema } from '#lib/schemas/common.js';
import { attachmentById } from '#lib/server/db/queries/attachments.js';
import { safeStoragePath, storagePaths } from '#lib/server/storage/paths.js';
import { etagMatches } from '#lib/server/tiles/cache.js';

function contentDispositionFilename(name: string): string {
  const fallback = name.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 100) || 'photo';
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

export const GET: RequestHandler = async ({ params, request }) => {
  const id = uuidSchema.safeParse(params.id);
  if (!id.success) throw error(400, 'Invalid photo ID');
  const photo = attachmentById(id.data);
  if (!photo) throw error(404, 'Photo not found');
  const etag = `"${photo.sha256}"`;
  const headers: Record<string, string> = {
    'content-type': photo.media_type,
    'content-disposition': contentDispositionFilename(photo.original_name),
    'cache-control': 'private, max-age=3600',
    etag,
    'x-content-type-options': 'nosniff'
  };
  if (etagMatches(request.headers.get('if-none-match'), etag)) {
    return new Response(null, { status: 304, headers });
  }
  try {
    const filePath = safeStoragePath(storagePaths.originals, photo.storage_name);
    const info = await stat(filePath);
    headers['content-length'] = String(info.size);
    return new Response(Readable.toWeb(createReadStream(filePath)) as ReadableStream, { headers });
  } catch {
    throw error(404, 'Photo file not found');
  }
};
