<script lang="ts">
  import CategoryIcon from '#lib/components/categories/CategoryIcon.svelte';
  import Archive from '@lucide/svelte/icons/archive';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import Folder from '@lucide/svelte/icons/folder';
  import MapPin from '@lucide/svelte/icons/map-pin';
  import Heart from '@lucide/svelte/icons/heart';
  import Search from '@lucide/svelte/icons/search';
  import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
  import Star from '@lucide/svelte/icons/star';
  import X from '@lucide/svelte/icons/x';
  import type { CategoryDTO, PlaceFilters, PlaceListDTO } from '#lib/types/index.js';
  import { goto } from '$app/navigation';
  import { categoryUrl, filterUrl } from './links';
  import { useI18n } from '#lib/i18n/context.js';

  const { t, number } = useI18n();
  let {
    filters,
    categories,
    lists,
    expanded = $bindable(false)
  }: {
    expanded?: boolean;
    filters: PlaceFilters;
    categories: CategoryDTO[];
    lists: PlaceListDTO[];
  } = $props();

  const selectedList = $derived(lists.find((list) => filters.listIds.includes(list.id)));
  const advancedCount = $derived(
    filters.categoryIds.length + (filters.ratingMin !== null ? 1 : 0) + (filters.archived ? 1 : 0)
  );
  const anyActive = $derived(
    Boolean(filters.query) ||
      filters.listIds.length > 0 ||
      filters.favorite === true ||
      advancedCount > 0
  );

  function href(change: Partial<PlaceFilters>) {
    return filterUrl(filters, change);
  }
</script>

<div class="filters" data-sveltekit-preload-data="off">
  <form method="GET" class="search" role="search" data-sveltekit-reset="false">
    <Search size={19} />
    {#if filters.sort !== 'rating_desc'}<input
        type="hidden"
        name="sort"
        value={filters.sort}
      />{/if}
    <input
      name="q"
      value={filters.query}
      placeholder={t('filters.search')}
      aria-label={t('filters.search')}
      dir="auto"
      autocomplete="off"
      enterkeyhint="search"
    />
    {#if filters.listIds.length}<input
        type="hidden"
        name="lists"
        value={filters.listIds.join(',')}
      />{/if}
    {#if filters.categoryIds.length}<input
        type="hidden"
        name="categories"
        value={filters.categoryIds.join(',')}
      />{/if}
    {#if filters.favorite === true}<input type="hidden" name="favorite" value="true" />{/if}
    {#if filters.archived}<input type="hidden" name="archived" value="true" />{/if}
    {#if filters.ratingMin !== null}<input
        type="hidden"
        name="ratingMin"
        value={filters.ratingMin}
      />{/if}
    {#if filters.query}
      <a
        class="clear-query"
        href={href({ query: '' })}
        aria-label={t('filters.clearSearch')}
        data-sveltekit-reset="false"
      >
        <X size={15} />
      </a>
    {/if}
    <button
      class="filter-toggle"
      class:active={expanded || advancedCount > 0}
      type="button"
      onclick={() => (expanded = !expanded)}
      aria-expanded={expanded}
      aria-controls="advanced-filters"
      title={t('filters.toggle')}
    >
      <SlidersHorizontal size={18} /><span class="sr-only">{t('filters.toggle')}</span>
      {#if advancedCount}
        <span class="count" aria-hidden="true">{number(advancedCount)}</span>
        <span class="sr-only">({t('filters.active', { count: advancedCount })})</span>
      {/if}
    </button>
  </form>

  <nav class="tabs" aria-label={t('common.lists')}>
    <a
      href={href({ listIds: [], favorite: null })}
      aria-current={!filters.listIds.length && !filters.favorite ? 'true' : undefined}
      data-sveltekit-reset="false"
    >
      <MapPin size={16} />
      {t('filters.allPlaces')}
    </a>
    <a
      href={href({ favorite: filters.favorite ? null : true })}
      aria-current={filters.favorite ? 'true' : undefined}
      data-sveltekit-reset="false"
    >
      <Heart size={16} fill={filters.favorite ? 'currentColor' : 'none'} />
      {t('filters.favorites')}
    </a>
    <label class:active={filters.listIds.length > 0}>
      <Folder size={16} /><span>{selectedList?.name ?? t('common.lists')}</span><ChevronDown
        size={13}
      />
      <select
        aria-label={t('filters.byList')}
        value={selectedList?.id ?? ''}
        onchange={(event) => {
          const id = event.currentTarget.value;
          void goto(href({ listIds: id ? [id] : [] }), { reset: false });
        }}
      >
        <option value="">{t('filters.allLists')}</option>
        {#each lists as list (list.id)}
          <option value={list.id}>{list.name}</option>
        {/each}
      </select>
    </label>
  </nav>

  {#if expanded}
    <div class="advanced" id="advanced-filters">
      <div class="group" role="group" aria-labelledby="filter-categories">
        <span class="group-label" id="filter-categories">{t('common.categories')}</span>
        <div class="category-chips">
          {#each categories as category (category.id)}
            {@const active = filters.categoryIds.includes(category.id)}
            <a
              class="chip category"
              href={categoryUrl(filters, category.id)}
              aria-current={active ? 'true' : undefined}
              style:--category={category.color}
              data-sveltekit-reset="false"
            >
              <span class="glyph"><CategoryIcon {category} sprite /></span>{category.name}
            </a>
          {/each}
        </div>
      </div>
      <div class="group row">
        <span class="group-label" aria-hidden="true">{t('common.rating')}</span>
        <div class="segmented" role="group" aria-label={t('filters.minimumRating')}>
          {#each [null, 3, 4, 5] as value (value)}
            <a
              href={href({ ratingMin: value })}
              aria-current={filters.ratingMin === value ? 'true' : undefined}
              data-sveltekit-reset="false"
            >
              {#if value === null}
                {t('filters.any')}
              {:else}
                <span class="sr-only">
                  {value < 5
                    ? t('filters.starsOrMore', { count: value })
                    : t('common.stars', { count: value })}
                </span>
                <span aria-hidden="true" dir="ltr">{number(value)}{value < 5 ? '+' : ''}</span>
                <Star size={11} fill="currentColor" />
              {/if}
            </a>
          {/each}
        </div>
      </div>
      <div class="group row">
        <span class="group-label">{t('filters.show')}</span>
        <a
          class="chip"
          href={href({ archived: !filters.archived })}
          aria-current={filters.archived ? 'true' : undefined}
          data-sveltekit-reset="false"
        >
          <Archive size={13} />
          {t('filters.archivedOnly')}
        </a>
      </div>
      {#if anyActive}
        <a class="reset" href="/" data-sveltekit-reset="false">
          <X size={14} />
          {t('filters.clearAll')}
        </a>
      {/if}
    </div>
  {/if}
</div>

<style>
  .filters {
    display: grid;
    gap: 0.65rem;
    padding: 0 1.25rem;
    grid-template-columns: minmax(0, 1fr);
    border-bottom: 1px solid var(--line);
  }
  .search {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-height: 2.85rem;
    margin: 0;
    padding-block: 0;
    padding-inline: 0.85rem 0.35rem;
    border: 1px solid transparent;
    border-radius: var(--radius-md);
    background: var(--surface-muted);
    color: var(--ink-muted);
    transition:
      border-color 120ms ease,
      box-shadow 120ms ease;
  }
  .search:focus-within {
    border-color: var(--brand-text);
    box-shadow:
      0 0 0 1px var(--brand-text),
      0 0 0 4px var(--focus-ring);
    color: var(--brand-text);
  }
  .search input {
    min-width: 0;
    flex: 1;
    padding: 0.6rem 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--text);
  }
  .clear-query {
    display: grid;
    place-items: center;
    width: 1.6rem;
    height: 1.6rem;
    border-radius: 50%;
    background: var(--surface-muted);
    color: var(--text-secondary);
  }
  .filter-toggle::before {
    content: '';
    position: absolute;
    inset-inline-start: -0.35rem;
    width: 1px;
    height: 1.15rem;
    background: var(--line-strong);
  }
  .filter-toggle {
    position: relative;
    display: grid;
    place-items: center;
    width: 2.2rem;
    height: 2.2rem;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--text-secondary);
    transition:
      background 120ms ease,
      color 120ms ease;
  }
  .filter-toggle:hover,
  .filter-toggle.active {
    background: var(--brand-soft);
    color: var(--brand-text);
  }
  .count {
    position: absolute;
    top: -0.2rem;
    inset-inline-end: -0.2rem;
    min-width: 1.05rem;
    height: 1.05rem;
    display: grid;
    place-items: center;
    padding: 0 0.25rem;
    border: 2px solid var(--input-bg);
    border-radius: 999px;
    background: var(--brand);
    color: white;
    font-size: 0.6rem;
    font-weight: 700;
  }

  .tabs {
    display: flex;
    align-items: stretch;
    justify-content: space-between;
    gap: 0.4rem;
  }
  .tabs a,
  .tabs label {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-width: 0;
    height: 2.9rem;
    gap: 0.38rem;
    color: var(--text-secondary);
    font-size: 0.86rem;
    font-weight: 550;
    white-space: nowrap;
    text-decoration: none;
  }
  .tabs a {
    flex-shrink: 0;
  }
  .tabs label {
    max-width: 32%;
  }
  .tabs label :global(svg) {
    flex-shrink: 0;
  }
  .tabs span {
    text-overflow: ellipsis;
    overflow: hidden;
  }
  .tabs select {
    position: absolute;
    inset: 0;
    width: 100%;
    opacity: 0;
    cursor: pointer;
  }
  .tabs label:focus-within {
    outline: 2px solid var(--brand-text);
  }
  .tabs :is(a:hover, label:hover, [aria-current], .active) {
    color: var(--brand-text);
  }
  .tabs :is([aria-current], .active)::after {
    content: '';
    position: absolute;
    inset: auto 0 -1px;
    height: 3px;
    border-radius: 2px;
    background: var(--brand);
  }
  @media (max-width: 375px) {
    .tabs a :global(svg),
    .tabs label :global(svg:first-child) {
      display: none;
    }
  }
  .chip {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: 0.35rem;
    min-height: 2rem;
    padding: 0.35rem 0.75rem;
    border: 1px solid var(--line-strong);
    border-radius: 999px;
    background: transparent;
    color: var(--text-secondary);
    font-size: 0.8rem;
    font-weight: 550;
    text-decoration: none;
    white-space: normal;
    overflow-wrap: anywhere;
    max-width: 100%;
    transition:
      background 120ms ease,
      border-color 120ms ease,
      color 120ms ease;
  }
  .chip:hover {
    border-color: var(--ink-muted);
    color: var(--text);
  }
  .chip[aria-current='true'] {
    border-color: var(--text);
    background: var(--text);
    color: var(--paper);
  }
  .advanced {
    max-height: 34dvh;
    overflow: auto;
    margin: 0 -0.5rem 0.8rem;
    display: grid;
    gap: 0.85rem;
    padding: 0.85rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--surface-raised);
    animation: reveal 220ms var(--ease-out);
  }
  .group {
    display: grid;
    gap: 0.45rem;
  }
  .group.row {
    grid-template-columns: auto 1fr;
    align-items: center;
    justify-items: start;
  }
  @media (max-width: 355px) {
    .group.row {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .group-label {
    color: var(--ink-muted);
    font-size: 0.68rem;
    font-weight: 650;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .category-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  .chip.category {
    min-height: 1.85rem;
    padding-block: 0.25rem;
    padding-inline: 0.3rem 0.6rem;
    font-size: 0.76rem;
  }
  .glyph {
    width: 1.3rem;
    height: 1.3rem;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: color-mix(in srgb, var(--category) 16%, transparent);
    color: var(--category);
  }
  .glyph :global(svg) {
    width: 0.8rem;
    height: 0.8rem;
  }
  .chip.category[aria-current='true'] {
    /* A tint rather than the full color, because people choose colors that hide white text. */
    border-color: var(--category);
    background: color-mix(in srgb, var(--category) 18%, var(--surface-raised));
    box-shadow: 0 0 0 1px var(--category);
    color: var(--text);
  }
  .segmented {
    display: inline-flex;
    padding: 0.2rem;
    border-radius: var(--radius-sm);
    background: var(--surface-muted);
  }
  .segmented a {
    display: inline-flex;
    align-items: center;
    gap: 0.15rem;
    padding: 0.3rem 0.48rem;
    border-radius: calc(var(--radius-sm) - 0.15rem);
    color: var(--text-secondary);
    font-size: 0.78rem;
    font-weight: 600;
    text-decoration: none;
  }
  .segmented a :global(svg) {
    color: var(--marigold);
  }
  .segmented a[aria-current='true'] {
    background: var(--surface-raised);
    color: var(--text);
    box-shadow:
      0 1px 2px var(--shadow-soft),
      0 0 0 1px var(--line);
  }
  .reset {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    gap: 0.3rem;
    color: var(--danger);
    font-size: 0.78rem;
    font-weight: 600;
    text-decoration: none;
  }
  .reset:hover {
    text-decoration: underline;
  }
  @keyframes reveal {
    from {
      opacity: 0;
      transform: translateY(-4px);
    }
  }
</style>
