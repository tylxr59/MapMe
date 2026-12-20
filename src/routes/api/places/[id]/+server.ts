import { error, type RequestHandler } from '@sveltejs/kit';
import { uuidSchema } from '#lib/schemas/common.js';
import { localizeDefaultName } from '#lib/server/i18n.js';
import { getPlace } from '#lib/server/db/queries/places.js';

export const GET: RequestHandler = ({ params, locals }) => {
  const id = uuidSchema.safeParse(params.id);
  if (!id.success) throw error(400, 'Invalid place ID');
  const place = getPlace(id.data);
  if (!place) throw error(404, 'Place not found');
  return Response.json({
    place: {
      ...place,
      category: localizeDefaultName(place.category, locals.i18n),
      list: localizeDefaultName(place.list, locals.i18n)
    }
  });
};
