<script lang="ts">
  import '../styles.css';
  import { provideI18n } from '#lib/i18n/context.js';
  import { htmlLang, locales } from '#lib/i18n/locales.js';
  let { data, children } = $props();

  provideI18n(() => data.i18n);

  // The server renders these for the first page. Keep them current after a language change.
  $effect(() => {
    document.documentElement.lang = htmlLang(data.locale);
    document.documentElement.dir = locales[data.locale].dir;
  });
</script>

{@render children()}
