import { fail } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { categoryIconSvg, searchCategoryIcons } from '#lib/icons/category-icons.js';
import { categoryDeleteSchema, categorySchema } from '#lib/schemas/category.js';
import { listCategories } from '#lib/server/db/queries/categories.js';
import { errorMessage, localizeDefaultName, storedDefaultName } from '#lib/server/i18n.js';
import { deleteCategory, saveCategory } from '#lib/server/services/categories.js';

const suggestedIcons = searchCategoryIcons('', 36).map((name) => ({
  name,
  svg: categoryIconSvg(name)
}));

export const load: PageServerLoad = ({ locals }) => ({
  categories: listCategories().map((item) => localizeDefaultName(item, locals.i18n)),
  suggestedIcons
});

export const actions = {
  save: async ({ request, locals }) => {
    const { t } = locals.i18n;
    const form = Object.fromEntries(await request.formData());
    if (!form.id && form.sortOrder === undefined) {
      const categories = listCategories();
      form.sortOrder = String(
        categories.length > 0
          ? Math.max(...categories.map((category) => category.sortOrder)) + 10
          : 0
      );
    }
    const parsed = categorySchema.safeParse(form);
    if (!parsed.success)
      return fail(400, { message: t('categories.checkFields'), issues: parsed.error.issues });
    try {
      saveCategory({
        ...parsed.data,
        name: storedDefaultName(parsed.data.id, parsed.data.name, locals.i18n)
      });
      return {
        success: true,
        message: t(parsed.data.id ? 'categories.saved' : 'categories.added')
      };
    } catch (error) {
      return fail(400, {
        message: errorMessage(error, locals.i18n, 'categories.saveFailed')
      });
    }
  },
  delete: async ({ request, locals }) => {
    const { t } = locals.i18n;
    const parsed = categoryDeleteSchema.safeParse(Object.fromEntries(await request.formData()));
    if (!parsed.success) return fail(400, { message: t('categories.chooseReplacement') });
    try {
      deleteCategory(parsed.data.id, parsed.data.replacementId);
      return { success: true, message: t('categories.deleted') };
    } catch (error) {
      return fail(400, {
        message: errorMessage(error, locals.i18n, 'categories.deleteFailed')
      });
    }
  }
} satisfies Actions;
