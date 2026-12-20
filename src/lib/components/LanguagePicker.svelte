<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import Languages from '@lucide/svelte/icons/languages';
  import { page } from '$app/state';
  import { useI18n } from '#lib/i18n/context.js';
  import { htmlLang, LOCALE_COOKIE, localeCodes, locales } from '#lib/i18n/locales.js';

  const { t } = useI18n();
  const id = $props.id();
  const oneYear = 31_536_000;

  async function chooseLanguage(value: string) {
    // A cookie lets the server render the first paint in the right language.
    const secure = location.protocol === 'https:' ? '; secure' : '';
    document.cookie = `${LOCALE_COOKIE}=${value}; path=/; max-age=${value ? oneYear : 0}; samesite=lax${secure}`;
    await refreshAll();
  }
</script>

<div class="language">
  <label for={id}><Languages size={17} /> {t('language.label')}</label>
  <select
    {id}
    value={page.data.localePreference ?? ''}
    onchange={(event) => void chooseLanguage(event.currentTarget.value)}
  >
    <option value="">{t('language.automatic')}</option>
    {#each localeCodes as code (code)}
      <option value={code} lang={htmlLang(code)} dir={locales[code].dir}>
        {locales[code].name}
      </option>
    {/each}
  </select>
</div>

<style>
  .language {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;
  }
  label {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--text-secondary);
    font-size: 0.82rem;
    font-weight: 600;
  }
  select {
    min-height: 2.5rem;
    max-width: 100%;
    padding: 0.4rem 0.7rem;
    border: 1px solid var(--input-border);
    border-radius: var(--radius-sm);
    background: var(--input-bg);
    color: var(--text);
    font-size: 0.88rem;
  }
</style>
