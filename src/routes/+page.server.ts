import { fail } from '@sveltejs/kit';
import { ZodError } from 'zod';
import type { Actions, PageServerLoad } from './$types';
import type { Translator } from '#lib/i18n/translator.js';
import { formDataObject } from '#lib/schemas/common.js';
import { filtersSchema } from '#lib/schemas/filters.js';
import { placeFavoriteSchema, placeIdSchema, placeInputSchema } from '#lib/schemas/place.js';
import { listCategories } from '#lib/server/db/queries/categories.js';
import { listPlaceLists } from '#lib/server/db/queries/lists.js';
import { listCompactPlaces } from '#lib/server/db/queries/places.js';
import { errorMessage, issueMessage, localizeDefaultName } from '#lib/server/i18n.js';
import {
  createPlace,
  deletePlace,
  setPlaceFavorite,
  updatePlace
} from '#lib/server/services/places.js';

export const load: PageServerLoad = ({ url, locals }) => {
  const parsedFilters = filtersSchema.parse({
    query: url.searchParams.get('q') ?? '',
    listIds: url.searchParams.get('lists') ?? '',
    categoryIds: url.searchParams.get('categories') ?? '',
    favorite: url.searchParams.get('favorite') ?? undefined,
    archived: url.searchParams.get('archived') ?? undefined,
    ratingMin: url.searchParams.get('ratingMin') ?? null,
    sort: url.searchParams.get('sort') ?? 'rating_desc'
  });
  return {
    categories: listCategories().map((item) => localizeDefaultName(item, locals.i18n)),
    lists: listPlaceLists().map((item) => localizeDefaultName(item, locals.i18n)),
    places: listCompactPlaces(parsedFilters),
    filters: parsedFilters
  };
};

function validationFailure(error: unknown, i18n: Translator) {
  if (error instanceof ZodError) {
    return fail(400, {
      success: false,
      message: error.issues.map((issue) => issueMessage(issue, i18n)).join(' · '),
      issues: error.issues
    });
  }
  return fail(400, {
    success: false,
    message: errorMessage(error, i18n, 'error.generic')
  });
}

export const actions = {
  createPlace: async ({ request, locals }) => {
    try {
      const input = placeInputSchema.parse(formDataObject(await request.formData()));
      const place = createPlace(input);
      return { success: true, operation: 'created', placeId: place.id };
    } catch (error) {
      return validationFailure(error, locals.i18n);
    }
  },
  updatePlace: async ({ request, locals }) => {
    try {
      const form = await request.formData();
      const id = placeIdSchema.parse({ id: form.get('id') }).id;
      const input = placeInputSchema.parse(formDataObject(form));
      updatePlace(id, input);
      return { success: true, operation: 'updated', placeId: id };
    } catch (error) {
      return validationFailure(error, locals.i18n);
    }
  },
  favoritePlace: async ({ request, locals }) => {
    try {
      const input = placeFavoriteSchema.parse(formDataObject(await request.formData()));
      setPlaceFavorite(input.id, input.isFavorite);
      return { success: true, operation: 'favorite-updated', placeId: input.id };
    } catch (error) {
      return validationFailure(error, locals.i18n);
    }
  },
  deletePlace: async ({ request, locals }) => {
    try {
      const form = await request.formData();
      const { id } = placeIdSchema.parse({ id: form.get('id') });
      await deletePlace(id);
      return { success: true, operation: 'deleted', placeId: id };
    } catch (error) {
      return validationFailure(error, locals.i18n);
    }
  }
} satisfies Actions;
