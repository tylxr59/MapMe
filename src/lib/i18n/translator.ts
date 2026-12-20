import type en from './messages/en.js';
import { locales, type Locale } from './locales.js';

export type MessageKey = keyof typeof en;
/** A message that depends on `count`. Languages supply the forms `Intl.PluralRules` asks for. */
export type PluralMessage = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string };
export type Message = string | PluralMessage;
/** Plural messages must stay plural in every language; plain messages must stay plain. */
export type Messages = {
  [Key in MessageKey]: (typeof en)[Key] extends string ? string : PluralMessage;
};
export type MessageParams = Record<string, string | number>;

export interface Translator {
  readonly locale: Locale;
  /** Translates a message, choosing the plural form from `params.count`. */
  t(key: MessageKey, params?: MessageParams): string;
  number(value: number, options?: Intl.NumberFormatOptions): string;
  date(value: string | Date, options?: Intl.DateTimeFormatOptions): string;
}

export function createTranslator(locale: Locale, messages: Messages): Translator {
  const tag = locales[locale].format;
  const numbers = new Intl.NumberFormat(tag);
  const plurals = new Intl.PluralRules(tag);

  return {
    locale,
    t(key, params = {}) {
      const message: Message = messages[key];
      const template =
        typeof message === 'string'
          ? message
          : (message[plurals.select(Number(params.count))] ?? message.other);
      return template.replace(/\{(\w+)\}/g, (placeholder, name: string) => {
        if (!Object.hasOwn(params, name)) return placeholder;
        const value = params[name];
        return typeof value === 'number' ? numbers.format(value) : value;
      });
    },
    number: (value, options) =>
      options ? new Intl.NumberFormat(tag, options).format(value) : numbers.format(value),
    date: (value, options) =>
      new Intl.DateTimeFormat(tag, options ?? { dateStyle: 'medium' }).format(new Date(value))
  };
}
