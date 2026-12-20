import { error, type RequestHandler } from '@sveltejs/kit';
import { errorMessage } from '#lib/server/i18n.js';
import { assertSameOrigin } from '#lib/server/security/origin.js';
import { confirmRestore } from '#lib/server/backup/restore.js';

export const POST: RequestHandler = async ({ params, request, locals }) => {
  assertSameOrigin(request);
  const token = params.token;
  if (!token || !/^[a-f0-9-]{36}$/.test(token)) throw error(400, 'Invalid restore token');
  try {
    return Response.json({ pending: true, ...(await confirmRestore(token)) });
  } catch (restoreError) {
    return Response.json(
      { error: errorMessage(restoreError, locals.i18n, 'data.stageFailed') },
      { status: 400 }
    );
  }
};
