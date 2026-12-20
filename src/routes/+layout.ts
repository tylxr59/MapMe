import type { LayoutLoad } from './$types';
import { loadTranslator } from '#lib/i18n/load.js';

export const load: LayoutLoad = async ({ data }) => ({
  ...data,
  i18n: await loadTranslator(data.locale)
});
