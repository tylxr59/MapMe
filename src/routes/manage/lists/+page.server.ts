import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { listDeleteSchema, listSchema } from '#lib/schemas/list.js';
import { listPlaceLists } from '#lib/server/db/queries/lists.js';
import { errorMessage, localizeDefaultName, storedDefaultName } from '#lib/server/i18n.js';
import { deletePlaceList, savePlaceList } from '#lib/server/services/lists.js';

export const load: PageServerLoad = ({ locals }) => ({
  lists: listPlaceLists().map((item) => localizeDefaultName(item, locals.i18n))
});

export const actions = {
  save: async ({ request, locals }) => {
    const { t } = locals.i18n;
    const form = Object.fromEntries(await request.formData());
    if (!form.id && form.sortOrder === undefined) {
      const lists = listPlaceLists();
      form.sortOrder = String(
        lists.length > 0 ? Math.max(...lists.map((list) => list.sortOrder)) + 10 : 0
      );
    }
    const parsed = listSchema.safeParse(form);
    if (!parsed.success) {
      return fail(400, { message: t('lists.checkFields'), issues: parsed.error.issues });
    }
    try {
      savePlaceList({
        ...parsed.data,
        name: storedDefaultName(parsed.data.id, parsed.data.name, locals.i18n)
      });
      return {
        success: true,
        message: t(parsed.data.id ? 'lists.saved' : 'lists.added')
      };
    } catch (error) {
      return fail(400, {
        message: errorMessage(error, locals.i18n, 'lists.saveFailed')
      });
    }
  },
  delete: async ({ request, locals }) => {
    const { t } = locals.i18n;
    const parsed = listDeleteSchema.safeParse(Object.fromEntries(await request.formData()));
    if (!parsed.success) return fail(400, { message: t('lists.chooseReplacement') });
    try {
      deletePlaceList(parsed.data.id, parsed.data.replacementId);
      return { success: true, message: t('lists.deleted') };
    } catch (error) {
      return fail(400, {
        message: errorMessage(error, locals.i18n, 'lists.deleteFailed')
      });
    }
  }
} satisfies Actions;
