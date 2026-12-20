import type { Locale } from '#lib/i18n/locales.js';
import type { Translator } from '#lib/i18n/translator.js';

declare global {
  namespace App {
    interface Locals {
      authenticated: boolean;
      identity: string | null;
      sessionToken: string | null;
      i18n: Translator;
      /** The language chosen in MapMe, or null to follow the browser. */
      localePreference: Locale | null;
    }
  }
}

export {};
