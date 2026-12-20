import { error, type RequestHandler } from '@sveltejs/kit';
import { z } from 'zod';
import { privateConfig } from '#lib/server/config/private.js';
import { nominatimProvider } from '#lib/server/geocoding/nominatim.js';

const querySchema = z.string().trim().min(3).max(200);

export const GET: RequestHandler = async ({ url, locals }) => {
  if (!privateConfig.geocodingEnabled) throw error(404, 'Geocoding is disabled');
  const query = querySchema.safeParse(url.searchParams.get('q'));
  if (!query.success) {
    return Response.json({ error: locals.i18n.t('error.geocodeQuery') }, { status: 400 });
  }
  try {
    return Response.json(
      { results: await nominatimProvider.forward(query.data) },
      { headers: { 'cache-control': 'private, max-age=300' } }
    );
  } catch {
    return Response.json({ error: locals.i18n.t('error.geocodeUnavailable') }, { status: 502 });
  }
};
