<script lang="ts">
  import { page } from '$app/state';
  import { useI18n } from '#lib/i18n/context.js';

  const { t } = useI18n();
  const title = $derived(page.status === 404 ? t('errorPage.notFound') : t('errorPage.title'));
</script>

<svelte:head><title>{title} · MapMe</title></svelte:head>

<main>
  <p>{page.status}</p>
  <h1>{title}</h1>
  <a href="/">{t('errorPage.back')}</a>
</main>

<style>
  main {
    min-height: 100dvh;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 0.75rem;
    padding: 2rem;
    text-align: center;
  }
  p {
    margin: 0;
    color: var(--text-secondary);
    font-family: var(--font-mono);
  }
  h1 {
    margin: 0;
  }
  a {
    color: var(--brand-text);
    font-weight: 600;
  }
</style>
