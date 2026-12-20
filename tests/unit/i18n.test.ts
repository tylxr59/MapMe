import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { isLocale, localeCodes, negotiateLocale } from '#lib/i18n/locales.js';
import type { Message, MessageKey } from '#lib/i18n/translator.js';
import { placeInputSchema } from '#lib/schemas/place.js';
import {
  customIssueMessage,
  dictionaries,
  errorMessage,
  getTranslator,
  issueMessage,
  localizeDefaultName,
  LocalizedError,
  storedDefaultName
} from '#lib/server/i18n.js';

const forms = (message: Message) =>
  typeof message === 'string' ? { other: message } : (message as Record<string, string>);
const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]);

describe('dictionaries', () => {
  it.each(localeCodes)('%s defines every message with the same values to fill in', (locale) => {
    const dictionary = dictionaries[locale];
    expect(Object.keys(dictionary).sort()).toEqual(Object.keys(dictionaries.en).sort());
    for (const key of Object.keys(dictionaries.en) as MessageKey[]) {
      const expected = new Set(Object.values(forms(dictionaries.en[key])).flatMap(placeholders));
      for (const [form, text] of Object.entries(forms(dictionary[key]))) {
        expect(text.trim(), `${locale} ${key}`).not.toBe('');
        const actual = new Set(placeholders(text));
        // Forms for an exact number may spell the count out instead of showing it.
        if (['zero', 'one', 'two'].includes(form) && expected.has('count')) actual.add('count');
        // Overview labels sit under their number, so no language includes it.
        expect(actual, `${locale} ${key} (${form})`).toEqual(
          expected.has('count') || !actual.has('count') ? expected : new Set()
        );
      }
    }
  });

  it('matches the names the migrations give default categories and lists', () => {
    const sql = ['001_initial.sql', '003_place_lists_and_links.sql']
      .map((file) => readFileSync(`migrations/${file}`, 'utf8'))
      .join('\n');
    const seeds = [...sql.matchAll(/\('([0-9a-f-]{36})', '([^']+)', '[^']+', /g)];
    expect(seeds).toHaveLength(11);
    for (const [, id, name] of seeds) {
      const shown = localizeDefaultName({ id, name }, getTranslator('es')).name;
      expect(shown, name).not.toBe(name);
      expect(storedDefaultName(id, shown, getTranslator('es'))).toBe(name);
    }
  });
});

describe('language selection', () => {
  it.each([
    ['es-MX,es;q=0.9,en;q=0.8', 'es'],
    ['zh-TW', 'zh'],
    ['fr-FR,fr;q=0.9,ar;q=0.4,en;q=0.5', 'en'],
    ['de, hi;q=0.3', 'hi'],
    ['ar;q=0, es', 'es'],
    ['fr', 'en'],
    ['', 'en'],
    [null, 'en']
  ])('negotiates %j as %s', (header, expected) => {
    expect(negotiateLocale(header)).toBe(expected);
  });

  it('accepts only shipped languages', () => {
    expect(isLocale('ar')).toBe(true);
    for (const value of ['fr', '', 'toString', '__proto__', undefined]) {
      expect(isLocale(value)).toBe(false);
    }
  });
});

describe('translator', () => {
  it('chooses plural forms by language', () => {
    const english = getTranslator('en');
    expect(english.t('common.places', { count: 1 })).toBe('1 place');
    expect(english.t('common.places', { count: 1_200 })).toBe('1,200 places');
    const arabic = getTranslator('ar');
    expect([0, 1, 2, 3, 11, 100].map((count) => arabic.t('common.places', { count }))).toEqual([
      'لا توجد أماكن',
      'مكان واحد',
      'مكانان',
      '3 أماكن',
      '11 مكانًا',
      '100 مكان'
    ]);
  });

  it('inserts values literally and leaves missing ones visible', () => {
    const { t } = getTranslator('en');
    expect(t('data.backupCreated', { name: '$& {name}' })).toBe('Created $& {name}');
    expect(t('general.originMismatch')).toContain('{origin}');
  });
});

describe('server messages', () => {
  const spanish = getTranslator('es');

  it('translates expected errors and keeps English in the logs', () => {
    const error = new LocalizedError('error.photoLimit', { count: 20 });
    expect(error.message).toBe('A place may have at most 20 photos');
    expect(errorMessage(error, spanish, 'details.uploadFailed')).toBe(
      'Un lugar puede tener como máximo 20 fotos'
    );
  });

  it('summarizes technical errors without losing their detail', () => {
    expect(errorMessage(new Error('Invalid ZIP'), spanish, 'error.backupInvalid')).toBe(
      'Este archivo no es una copia de seguridad de MapMe válida (Invalid ZIP)'
    );
    expect(
      errorMessage(
        new Error('UNIQUE constraint failed: lists.normalized_name'),
        spanish,
        'lists.saveFailed'
      )
    ).toBe('Ese nombre ya está en uso.');
  });

  it('names the field a validation problem belongs to', () => {
    const result = placeInputSchema.safeParse({
      name: '',
      latitude: 91,
      longitude: 0,
      categoryId: '00000000-0000-4000-8000-000000000008',
      listId: '00000000-0000-4000-8000-000000000101',
      dateVisited: '2024-02-30',
      links: [{ title: '', url: 'ftp://example.com' }]
    });
    expect(result.error!.issues.map((issue) => issueMessage(issue, spanish))).toEqual([
      'Nombre: este campo es obligatorio',
      'Latitud: debe ser como máximo 90',
      'Fecha de visita: debe ser una fecha real con el formato AAAA-MM-DD',
      'Enlaces: debe ser una URL HTTP o HTTPS válida'
    ]);
    expect(customIssueMessage(result.error!.issues[0], spanish)).toBeUndefined();
  });

  it('does not translate a default category someone renamed', () => {
    const renamed = { id: '00000000-0000-4000-8000-000000000001', name: 'Diners' };
    expect(localizeDefaultName(renamed, spanish)).toBe(renamed);
    expect(storedDefaultName(renamed.id, 'Diners', spanish)).toBe('Diners');
    expect(storedDefaultName(undefined, 'Restaurante', spanish)).toBe('Restaurante');
  });
});
