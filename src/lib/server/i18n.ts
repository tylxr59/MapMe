import type { core } from 'zod';
import ar from '#lib/i18n/messages/ar.js';
import en from '#lib/i18n/messages/en.js';
import es from '#lib/i18n/messages/es.js';
import hi from '#lib/i18n/messages/hi.js';
import zh from '#lib/i18n/messages/zh.js';
import type { Locale } from '#lib/i18n/locales.js';
import {
  createTranslator,
  type MessageKey,
  type MessageParams,
  type Messages,
  type Translator
} from '#lib/i18n/translator.js';

export const dictionaries: Record<Locale, Messages> = { en, zh, hi, es, ar };

const translators = new Map<Locale, Translator>();

export function getTranslator(locale: Locale): Translator {
  let translator = translators.get(locale);
  if (!translator) {
    translator = createTranslator(locale, dictionaries[locale]);
    translators.set(locale, translator);
  }
  return translator;
}

export const english = getTranslator('en');

/**
 * An error the user can act on. `message` stays in English for logs; request handlers turn
 * it into the reader's language with `errorMessage`.
 */
export class LocalizedError extends Error {
  constructor(
    readonly key: MessageKey,
    readonly params?: MessageParams
  ) {
    super(english.t(key, params));
    this.name = 'LocalizedError';
  }
}

/** Translates an error. Technical errors keep their English detail after a translated summary. */
export function errorMessage(error: unknown, { t }: Translator, fallback: MessageKey): string {
  if (error instanceof LocalizedError) return t(error.key, error.params);
  if (!(error instanceof Error) || !error.message) return t(fallback);
  if (/UNIQUE constraint failed: \w+\.normalized_name/.test(error.message)) {
    return t('error.duplicateName');
  }
  return `${t(fallback)} (${error.message})`;
}

type Issue = core.$ZodIssue;

const fieldKeys = new Set<string>(Object.keys(en).filter((key) => key.startsWith('field.')));

function issueText(issue: Issue, { t }: Translator): string {
  if (issue.code === 'custom') {
    const key = issue.params?.i18n as MessageKey | undefined;
    return t(key ?? 'issue.invalid');
  }
  if (issue.code === 'too_small') {
    return issue.origin === 'number'
      ? t('issue.minimum', { limit: Number(issue.minimum) })
      : t('issue.required');
  }
  if (issue.code === 'too_big') {
    const limit = Number(issue.maximum);
    if (issue.origin === 'string') return t('issue.tooLong', { limit });
    if (issue.origin === 'array') return t('issue.tooMany', { limit });
    return t('issue.maximum', { limit });
  }
  return t('issue.invalid');
}

/** Describes a validation problem and names the field it belongs to. */
export function issueMessage(issue: Issue, translator: Translator): string {
  const key = `field.${String(issue.path[0])}`;
  return translator.t('issue.field', {
    field: translator.t(fieldKeys.has(key) ? (key as MessageKey) : 'field.other'),
    message: issueText(issue, translator)
  });
}

/** Returns the translated message a schema attached to an issue, if it has one. */
export function customIssueMessage(
  issue: Issue | undefined,
  translator: Translator
): string | undefined {
  return issue?.code === 'custom' && issue.params?.i18n ? issueText(issue, translator) : undefined;
}

// Categories and lists created by the migrations. Their names are stored in English and shown
// in the reader's language until someone renames them.
const defaultNames = new Map<string, MessageKey>([
  ['00000000-0000-4000-8000-000000000001', 'defaults.restaurant'],
  ['00000000-0000-4000-8000-000000000002', 'defaults.hiking'],
  ['00000000-0000-4000-8000-000000000003', 'defaults.coffee'],
  ['00000000-0000-4000-8000-000000000004', 'defaults.shopping'],
  ['00000000-0000-4000-8000-000000000005', 'defaults.scenic'],
  ['00000000-0000-4000-8000-000000000006', 'defaults.photography'],
  ['00000000-0000-4000-8000-000000000007', 'defaults.entertainment'],
  ['00000000-0000-4000-8000-000000000008', 'defaults.other'],
  ['00000000-0000-4000-8000-000000000101', 'defaults.saved'],
  ['00000000-0000-4000-8000-000000000102', 'defaults.wantToGo'],
  ['00000000-0000-4000-8000-000000000103', 'defaults.visited']
]);

export function localizeDefaultName<T extends { id: string; name: string }>(
  item: T,
  { t }: Translator
): T {
  const key = defaultNames.get(item.id);
  return key && item.name === english.t(key) ? { ...item, name: t(key) } : item;
}

/** Reverses `localizeDefaultName`, so saving an untouched name does not rename it for everyone. */
export function storedDefaultName(id: string | undefined, name: string, { t }: Translator): string {
  const key = id && defaultNames.get(id);
  return key && name === t(key) ? english.t(key) : name;
}
