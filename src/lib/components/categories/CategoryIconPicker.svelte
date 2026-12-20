<script module lang="ts">
  export interface CategoryIconOption {
    name: string;
    svg: string;
  }

  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const iconValidityCache = new Map<string, { valid: boolean; svg: string }>();
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const searchCache = new Map<string, CategoryIconOption[]>();
</script>

<script lang="ts">
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Search from '@lucide/svelte/icons/search';
  import { onDestroy } from 'svelte';
  import { useI18n } from '#lib/i18n/context.js';

  const { t } = useI18n();
  const id = $props.id();

  let {
    value,
    initialSvg = '',
    suggestedIcons = [],
    onchange
  }: {
    value: string;
    initialSvg?: string;
    suggestedIcons?: CategoryIconOption[];
    onchange: (value: string, svg?: string) => void;
  } = $props();

  let query = $state('');
  let matches = $state<CategoryIconOption[]>([]);
  let valid = $state(true);
  let previewSvg = $state('');
  let searchController: AbortController | null = null;
  let checkController: AbortController | null = null;

  const fallbackSvg = $derived(suggestedIcons[0]?.svg ?? initialSvg);

  $effect(() => {
    for (const option of suggestedIcons) {
      if (!iconValidityCache.has(option.name)) {
        iconValidityCache.set(option.name, { valid: true, svg: option.svg });
      }
    }
    if (value && initialSvg && !iconValidityCache.has(value)) {
      iconValidityCache.set(value, { valid: true, svg: initialSvg });
    }
  });

  $effect(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      searchController?.abort();
      matches = suggestedIcons;
      return;
    }
    const cached = searchCache.get(trimmed);
    if (cached) {
      matches = cached;
      return;
    }
    const timer = setTimeout(() => {
      searchController?.abort();
      const controller = new AbortController();
      searchController = controller;
      void fetch(`/api/icons?q=${encodeURIComponent(trimmed)}`, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : null))
        .then((result: { icons?: CategoryIconOption[] } | null) => {
          if (!result?.icons || searchController !== controller) return;
          for (const option of result.icons) {
            iconValidityCache.set(option.name, { valid: true, svg: option.svg });
          }
          searchCache.set(trimmed, result.icons);
          matches = result.icons;
        })
        .catch(() => undefined);
    }, 120);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    const iconName = value.trim().toLowerCase();
    if (!iconName) {
      valid = false;
      previewSvg = fallbackSvg;
      return;
    }
    const cached = iconValidityCache.get(iconName);
    if (cached) {
      valid = cached.valid;
      previewSvg = cached.svg;
      return;
    }
    const timer = setTimeout(() => {
      checkController?.abort();
      const controller = new AbortController();
      checkController = controller;
      void fetch(`/api/icons?check=${encodeURIComponent(iconName)}`, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : null))
        .then((result: { checked?: { valid: boolean; svg: string } } | null) => {
          if (!result?.checked || checkController !== controller) return;
          iconValidityCache.set(iconName, result.checked);
          valid = result.checked.valid;
          previewSvg = result.checked.svg;
          if (result.checked.valid) onchange(iconName, result.checked.svg);
        })
        .catch(() => undefined);
    }, 150);
    return () => clearTimeout(timer);
  });

  onDestroy(() => {
    searchController?.abort();
    checkController?.abort();
  });
</script>

<div class="icon-picker">
  <div class="picker-heading">
    <span>{t('icons.label')}</span>
    <a href="https://lucide.dev/icons/" target="_blank" rel="noreferrer noopener">
      {t('icons.browse')}
      <ExternalLink size={12} />
      <span class="sr-only">{t('common.opensInNewTab')}</span>
    </a>
  </div>

  <div class:invalid={!valid} class="icon-id-field">
    <span class="selected-preview">{@html previewSvg || fallbackSvg}</span>
    <input
      name="iconName"
      {value}
      required
      aria-invalid={!valid}
      aria-label={t('icons.idLabel')}
      aria-describedby={!valid ? `${id}-help` : undefined}
      placeholder={t('icons.idPlaceholder')}
      autocapitalize="none"
      spellcheck="false"
      oninput={(event) => {
        const next = event.currentTarget.value.trim().toLowerCase();
        onchange(next, iconValidityCache.get(next)?.svg);
      }}
    />
  </div>
  {#if !valid}
    <small id={`${id}-help`} class="invalid-help">{t('icons.invalid')}</small>
  {/if}

  <label class="search-field">
    <Search size={15} />
    <input
      bind:value={query}
      type="search"
      placeholder={t('icons.searchPlaceholder')}
      aria-label={t('icons.search')}
    />
  </label>

  <p class="sr-only" role="status">
    {query.trim() ? t('icons.resultCount', { count: matches.length }) : ''}
  </p>
  <div class="icon-results" role="group" aria-label={t('icons.results')}>
    {#each matches as icon (icon.name)}
      <button
        type="button"
        class:selected={value === icon.name}
        aria-pressed={value === icon.name}
        title={icon.name}
        onclick={() => onchange(icon.name, icon.svg)}
      >
        {@html icon.svg}
        <span lang="en" dir="ltr">{icon.name}</span>
      </button>
    {:else}
      <p>{t('icons.noMatches')}</p>
    {/each}
  </div>
</div>

<style>
  .icon-picker {
    min-width: 0;
    display: grid;
    gap: 0.45rem;
  }
  .picker-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  .picker-heading > span {
    color: var(--text-secondary);
    font-size: 0.7rem;
    font-weight: 650;
  }
  .picker-heading a {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    color: var(--brand-text);
    font-size: 0.68rem;
    font-weight: 600;
    text-decoration: none;
  }
  .picker-heading a:hover {
    text-decoration: underline;
  }
  .icon-id-field,
  .search-field {
    min-height: 2.55rem;
    display: flex;
    align-items: center;
    gap: 0.45rem;
    border: 1px solid var(--input-border);
    border-radius: 0.6rem;
    background: var(--input-bg);
    padding: 0 0.55rem;
  }
  .icon-id-field:focus-within,
  .search-field:focus-within {
    border-color: var(--brand-text);
    outline: 2px solid var(--brand-text);
    outline-offset: 2px;
  }
  .icon-id-field.invalid {
    border-color: var(--danger);
  }
  .selected-preview {
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    color: var(--brand-text);
  }
  .selected-preview :global(svg) {
    width: 1.15rem;
    height: 1.15rem;
  }
  input {
    width: 100%;
    min-width: 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--text);
    padding: 0.55rem 0;
  }
  .search-field {
    color: var(--ink-muted);
  }
  .invalid-help {
    color: var(--danger);
    font-size: 0.68rem;
  }
  .icon-results {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(86px, 1fr));
    gap: 0.35rem;
    max-height: 13rem;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: 0.65rem;
    background: var(--surface-muted);
    padding: 0.4rem;
  }
  .icon-results button {
    min-width: 0;
    display: grid;
    justify-items: center;
    gap: 0.28rem;
    border: 1px solid transparent;
    border-radius: 0.48rem;
    background: var(--cream);
    color: var(--text-secondary);
    padding: 0.48rem 0.3rem;
    font-size: 0.61rem;
    cursor: pointer;
  }
  .icon-results button:hover,
  .icon-results button.selected {
    border-color: var(--brand-text);
    background: var(--surface-selected);
    color: var(--brand-text);
  }
  .icon-results button:focus-visible {
    outline: 2px solid var(--brand-text);
    outline-offset: 1px;
  }
  .icon-results button :global(svg) {
    width: 1.15rem;
    height: 1.15rem;
  }
  .icon-results button span {
    width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .icon-results p {
    grid-column: 1 / -1;
    color: var(--ink-muted);
    margin: 0;
    padding: 0.8rem;
    font-size: 0.72rem;
  }
</style>
