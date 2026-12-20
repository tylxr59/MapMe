import { createTranslator, type Messages, type Translator } from './translator.js';
import type { Locale } from './locales.js';

// Separate chunks, so a browser only downloads the language it shows.
const loaders: Record<Locale, () => Promise<{ default: Messages }>> = {
  en: () => import('./messages/en.js'),
  zh: () => import('./messages/zh.js'),
  hi: () => import('./messages/hi.js'),
  es: () => import('./messages/es.js'),
  ar: () => import('./messages/ar.js')
};

export async function loadTranslator(locale: Locale): Promise<Translator> {
  return createTranslator(locale, (await loaders[locale]()).default);
}
