import type { RequestHandler } from './$types';
import { createBackup, listBackups } from '#lib/server/backup/create.js';
import { errorMessage } from '#lib/server/i18n.js';
import { assertSameOrigin } from '#lib/server/security/origin.js';

export const GET: RequestHandler = async () => Response.json({ backups: await listBackups() });

export const POST: RequestHandler = async ({ request, locals }) => {
  assertSameOrigin(request);
  try {
    return Response.json({ backup: await createBackup() }, { status: 201 });
  } catch (backupError) {
    return Response.json(
      { error: errorMessage(backupError, locals.i18n, 'data.backupFailed') },
      { status: 500 }
    );
  }
};
