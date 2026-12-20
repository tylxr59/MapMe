/**
 * Every language MapMe ships. To add one, create `messages/<code>.ts`, list it here, and
 * register its loader in `load.ts` and its dictionary in `#lib/server/i18n.ts`.
 * TypeScript reports any message the new dictionary is missing.
 */
export const locales = {
  en: { name: 'English', dir: 'ltr', format: 'en' },
  zh: { name: '简体中文', dir: 'ltr', format: 'zh-CN' },
  hi: { name: 'हिन्दी', dir: 'ltr', format: 'hi-IN-u-nu-latn' },
  es: { name: 'Español', dir: 'ltr', format: 'es' },
  // Pin the digits so Node.js and the browser render the same text during hydration.
  ar: { name: 'العربية', dir: 'rtl', format: 'ar-u-nu-latn' }
} as const satisfies Record<string, { name: string; dir: 'ltr' | 'rtl'; format: string }>;

export type Locale = keyof typeof locales;

export const defaultLocale: Locale = 'en';
export const localeCodes = Object.keys(locales) as Locale[];
export const LOCALE_COOKIE = 'mapme.locale';

/** The BCP 47 tag for `<html lang>`. Chinese names its script so browsers pick the right glyphs. */
export function htmlLang(locale: Locale): string {
  return locale === 'zh' ? 'zh-Hans' : locale;
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && Object.hasOwn(locales, value);
}

/** Picks the best supported language from an `Accept-Language` header. */
export function negotiateLocale(header: string | null | undefined): Locale {
  if (!header) return defaultLocale;
  const ranked = header
    .slice(0, 1_000)
    .split(',')
    .map((entry, index) => {
      const [tag, ...parameters] = entry.trim().split(';');
      const quality = parameters
        .map((value) => /^\s*q=([\d.]+)\s*$/.exec(value)?.[1])
        .find(Boolean);
      return {
        language: tag.trim().toLowerCase().split('-')[0],
        quality: quality === undefined ? 1 : Number(quality),
        index
      };
    })
    .filter((entry) => entry.quality > 0)
    .sort((a, b) => b.quality - a.quality || a.index - b.index);
  return ranked.map((entry) => entry.language).find(isLocale) ?? defaultLocale;
}
