import { error, type RequestHandler } from '@sveltejs/kit';
import { uuidSchema } from '#lib/schemas/common.js';
import { errorMessage } from '#lib/server/i18n.js';
import { assertSameOrigin } from '#lib/server/security/origin.js';
import { streamSinglePhoto } from '#lib/server/storage/uploads.js';
import { processPhoto } from '#lib/server/storage/photos.js';

export const POST: RequestHandler = async ({ params, request, locals }) => {
  assertSameOrigin(request);
  const id = uuidSchema.safeParse(params.id);
  if (!id.success) throw error(400, 'Invalid place ID');
  try {
    const staged = await streamSinglePhoto(request);
    const attachment = await processPhoto(id.data, staged);
    return Response.json({ attachment }, { status: 201 });
  } catch (uploadError) {
    return Response.json(
      { error: errorMessage(uploadError, locals.i18n, 'details.uploadFailed') },
      { status: 400 }
    );
  }
};
