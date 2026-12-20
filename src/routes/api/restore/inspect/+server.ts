import type { RequestHandler } from '@sveltejs/kit';
import { rm } from 'node:fs/promises';
import { errorMessage } from '#lib/server/i18n.js';
import { assertSameOrigin } from '#lib/server/security/origin.js';
import { inspectRestore } from '#lib/server/backup/restore.js';
import { streamRestoreUpload } from '#lib/server/backup/upload.js';

export const POST: RequestHandler = async ({ request, locals }) => {
  assertSameOrigin(request);
  let upload: Awaited<ReturnType<typeof streamRestoreUpload>> | null = null;
  try {
    upload = await streamRestoreUpload(request);
    const inspection = await inspectRestore(upload.path);
    return Response.json({
      inspection: {
        token: inspection.token,
        manifest: inspection.manifest,
        expiresAt: inspection.expiresAt
      }
    });
  } catch (restoreError) {
    return Response.json(
      { error: errorMessage(restoreError, locals.i18n, 'error.backupInvalid') },
      { status: 400 }
    );
  } finally {
    if (upload) await rm(upload.path, { force: true }).catch(() => undefined);
  }
};
