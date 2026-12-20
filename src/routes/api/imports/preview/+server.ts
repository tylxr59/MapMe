import type { RequestHandler } from '@sveltejs/kit';
import { privateConfig } from '#lib/server/config/private.js';
import { errorMessage } from '#lib/server/i18n.js';
import { stageImport } from '#lib/server/import/common.js';
import { assertSameOrigin } from '#lib/server/security/origin.js';

export const POST: RequestHandler = async ({ request, locals }) => {
  assertSameOrigin(request);
  const { t } = locals.i18n;
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File)) {
    return Response.json({ error: t('error.importNone') }, { status: 400 });
  }
  if (file.size > privateConfig.importMaxSizeMb * 1024 * 1024) {
    return Response.json(
      { error: t('error.importSize', { size: privateConfig.importMaxSizeMb }) },
      { status: 413 }
    );
  }
  try {
    return Response.json({ preview: await stageImport(file, locals.i18n) }, { status: 201 });
  } catch (importError) {
    return Response.json(
      { error: errorMessage(importError, locals.i18n, 'error.importParse') },
      { status: 400 }
    );
  }
};
