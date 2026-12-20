import { getContext, setContext } from 'svelte';
import type { Translator } from './translator.js';

const key = Symbol('i18n');

/** Called once by the root layout. The getter keeps translations reactive to language changes. */
export function provideI18n(current: () => Translator): void {
  const translator: Translator = {
    get locale() {
      return current().locale;
    },
    t: (...args) => current().t(...args),
    number: (...args) => current().number(...args),
    date: (...args) => current().date(...args)
  };
  setContext(key, translator);
}

/** Call during component initialization. The returned functions are safe to destructure. */
export function useI18n(): Translator {
  return getContext<Translator>(key);
}
