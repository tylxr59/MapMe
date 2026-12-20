# Translations

MapMe ships in English, Simplified Chinese, Hindi, Spanish, and Arabic (right-to-left). It follows the browser's language until someone picks one on the sign-in page, during setup, or under **Settings → General**. The choice is a cookie named `mapme.locale`, so it applies to that browser only.

The translations were machine-written and have not been reviewed by native speakers. Corrections are welcome.

## What is translated

- All interface text, accessible names, announcements, dates, numbers, and the errors people can act on.
- The categories and lists MapMe creates, until someone renames them. They stay in English in the database, exports, and backups.
- Place names, notes, and custom categories or lists are never translated.
- Technical details, such as why a ZIP file could not be read, stay in English in parentheses after a translated summary.
- Category icon search uses Lucide's English icon names.

## Change a translation

Each language is one file in `src/lib/i18n/messages/`. Keep placeholders such as `{name}`. Messages with a count are objects with the plural forms [`Intl.PluralRules`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/PluralRules) uses for that language; `other` is required and covers any form left out.

## Add a language

1. Copy `messages/en.ts` to `messages/<code>.ts`, translate it, and end it with `} satisfies Messages;` like the other languages.
2. Add the language to `src/lib/i18n/locales.ts`, including its text direction.
3. Register it in `src/lib/i18n/load.ts` (browser) and `src/lib/server/i18n.ts` (server).
4. Run `npm run check` and `npm test`. They report missing messages and mismatched placeholders.

## Use a message in code

```svelte
<script lang="ts">
  import { useI18n } from '#lib/i18n/context.js';
  const { t, number, date } = useI18n();
</script>

<p>{t('common.places', { count: 3 })}</p>
```

On the server, use `locals.i18n`. Throw `LocalizedError` for problems the user can fix, and turn caught errors into text with `errorMessage`.
