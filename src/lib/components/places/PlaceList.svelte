<script lang="ts">
  import { goto } from '$app/navigation';
  import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import SearchX from '@lucide/svelte/icons/search-x';
  import { onMount } from 'svelte';
  import { useI18n } from '#lib/i18n/context.js';
  import type {
    CategoryDTO,
    CompactPlaceSummary,
    PlaceFilters,
    PlaceListDTO
  } from '#lib/types/index.js';
  import { filterUrl } from '../filters/links';
  import PlaceListItem from './PlaceListItem.svelte';

  const { t } = useI18n();

  const VIRTUALIZE_THRESHOLD = 60;
  const SSR_INITIAL_ROWS = 40;
  const OVERSCAN_ROWS = 10;
  const DEFAULT_ROW_HEIGHT = 88;

  let {
    places,
    categoriesById,
    listsById,
    filters,
    selectedId,
    onselect
  }: {
    places: CompactPlaceSummary[];
    categoriesById: Map<string, CategoryDTO>;
    listsById: Map<string, PlaceListDTO>;
    filters: PlaceFilters;
    selectedId: string | null;
    onselect: (id: string) => void;
  } = $props();

  let listEl = $state<HTMLDivElement | null>(null);
  let scrollTop = $state(0);
  let viewportHeight = $state(0);
  let rowHeight = $state(DEFAULT_ROW_HEIGHT);

  const virtualized = $derived(places.length > VIRTUALIZE_THRESHOLD);
  const startIndex = $derived.by(() => {
    if (!virtualized) return 0;
    if (!viewportHeight) return 0;
    return Math.max(0, Math.floor(scrollTop / rowHeight) - OVERSCAN_ROWS);
  });
  const endIndex = $derived.by(() => {
    if (!virtualized) return places.length;
    if (!viewportHeight) return Math.min(places.length, SSR_INITIAL_ROWS);
    const visibleCount = Math.ceil(viewportHeight / rowHeight) + OVERSCAN_ROWS * 2;
    return Math.min(places.length, startIndex + visibleCount);
  });
  const visiblePlaces = $derived(places.slice(startIndex, endIndex));
  const totalHeight = $derived(places.length * rowHeight);
  const offsetY = $derived(startIndex * rowHeight);

  const fallbackCategory: CategoryDTO = $derived({
    id: '',
    name: t('defaults.other'),
    iconName: 'pin',
    iconSvg: '',
    color: '#5B6472',
    sortOrder: 999,
    isSystem: true
  });
  const fallbackList: PlaceListDTO = $derived({
    id: '',
    name: t('defaults.saved'),
    sortOrder: 0,
    isSystem: true
  });

  function measureRowHeight() {
    const firstRow = listEl?.querySelector<HTMLElement>('.place-row');
    if (firstRow) {
      const measured = firstRow.getBoundingClientRect().height;
      if (measured > 20) rowHeight = measured;
    }
  }

  onMount(() => {
    if (!listEl) return;
    viewportHeight = listEl.clientHeight;
    measureRowHeight();
    const observer = new ResizeObserver(() => {
      if (!listEl) return;
      viewportHeight = listEl.clientHeight;
      measureRowHeight();
    });
    observer.observe(listEl);
    return () => observer.disconnect();
  });

  // Scroll the selected place into view when selected from the map in a virtualized list.
  $effect(() => {
    if (!virtualized || !selectedId || !listEl || !viewportHeight) return;
    const index = places.findIndex((place) => place.id === selectedId);
    if (index < 0) return;
    const itemTop = index * rowHeight;
    const itemBottom = itemTop + rowHeight;
    if (itemTop < listEl.scrollTop || itemBottom > listEl.scrollTop + viewportHeight) {
      listEl.scrollTop = Math.max(0, itemTop - (viewportHeight - rowHeight) / 2);
      scrollTop = listEl.scrollTop;
    }
  });

  const filtered = $derived(
    Boolean(
      filters.query ||
      filters.listIds.length ||
      filters.categoryIds.length ||
      filters.favorite ||
      filters.archived ||
      filters.ratingMin
    )
  );
  const sorts = $derived({
    rating_desc: t('list.sortRating'),
    updated_desc: t('list.sortRecent'),
    name_asc: t('list.sortName')
  });
</script>

<!-- Always present, so screen readers announce the new total after every search or filter. -->
<p class="sr-only" role="status">{t('common.places', { count: places.length })}</p>

{#if places.length}
  <div class="list-heading">
    <strong aria-hidden="true">{t('common.places', { count: places.length })}</strong>
    <label title={t('list.sortHint')}>
      <ArrowUpDown size={14} />{sorts[filters.sort]}<ChevronDown size={13} />
      <select
        aria-label={t('list.sort')}
        aria-describedby="sort-hint"
        value={filters.sort}
        onchange={(event) =>
          void goto(
            filterUrl(filters, { sort: event.currentTarget.value as PlaceFilters['sort'] }),
            { reset: false }
          )}
      >
        {#each Object.entries(sorts) as [value, label] (value)}
          <option {value}>{label}</option>
        {/each}
      </select>
    </label>
    <span class="sr-only" id="sort-hint">{t('list.sortHint')}</span>
  </div>
  <div
    class="place-list"
    bind:this={listEl}
    onscroll={(event) => {
      if (virtualized) scrollTop = event.currentTarget.scrollTop;
    }}
  >
    {#if virtualized}
      <div class="virtual-spacer" style:height={`${totalHeight}px`}>
        <ul role="list" class="virtual-window" style:transform={`translateY(${offsetY}px)`}>
          {#each visiblePlaces as place, index (place.id)}
            <li aria-setsize={places.length} aria-posinset={startIndex + index + 1}>
              <PlaceListItem
                {place}
                category={categoriesById.get(place.categoryId) ?? fallbackCategory}
                list={listsById.get(place.listId) ?? fallbackList}
                selected={place.id === selectedId}
                showDivider={startIndex + index > 0}
                onselect={() => onselect(place.id)}
              />
            </li>
          {/each}
        </ul>
      </div>
    {:else}
      <ul role="list">
        {#each places as place, index (place.id)}
          <li>
            <PlaceListItem
              {place}
              category={categoriesById.get(place.categoryId) ?? fallbackCategory}
              list={listsById.get(place.listId) ?? fallbackList}
              selected={place.id === selectedId}
              showDivider={index > 0}
              onselect={() => onselect(place.id)}
            />
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{:else}
  <div class="empty" data-sveltekit-preload-data="off">
    {#if filtered}
      <SearchX size={36} />
      <strong>{t('list.noMatches')}</strong>
      <a href="/">{t('list.clear')}</a>
    {:else}
      <svg aria-hidden="true" viewBox="0 0 152 120" width="152">
        <defs>
          <clipPath id="fold">
            <path d="M18 47 56 35 96 47 133 35 145 95 99 109 53 95 6 109Z" />
          </clipPath>
        </defs>
        <g clip-path="url(#fold)">
          <path fill="#dbecff" d="M0 0h152v120H0z" />
          <path fill="#a1e4cb" d="M0 80 38 64 53 95 0 120ZM89 30h60v34l-38 5Z" />
          <path fill="#83caff" d="M92 121 76 63 148 86v38Z" />
          <path
            fill="none"
            stroke="#fff"
            stroke-width="5"
            d="m0 58 150 46M24 22l38 89M4 98 141 45M101 30l36 90"
          />
          <path fill="#1d65c9" opacity=".13" d="m56 35 40 12 3 62-46-14Z" />
        </g>
        <ellipse cx="76" cy="78" rx="13" ry="4" fill="#1151be" opacity=".22" />
        <path
          fill="#176bef"
          stroke="white"
          stroke-width="3"
          d="M76 76S50 50 50 33a26 26 0 0 1 52 0C102 50 76 76 76 76Z"
        />
        <circle fill="white" cx="76" cy="33" r="10" />
      </svg>
      <strong>{t('list.firstPlace')}</strong>
      <span>{t('list.firstPlaceHint')}</span>
    {/if}
  </div>
{/if}

<style>
  .list-heading {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 0.7rem 1.3rem 0.35rem;
    font-size: 0.9rem;
  }
  strong {
    font-weight: 650;
    letter-spacing: -0.015em;
  }
  label {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.35rem;
    height: 2rem;
    color: var(--text-secondary);
    font-size: 0.8rem;
    font-weight: 500;
  }
  label:hover {
    color: var(--brand-text);
  }
  label:focus-within {
    outline: 2px solid var(--brand-text);
  }
  select {
    position: absolute;
    inset: 0;
    width: 100%;
    cursor: pointer;
    opacity: 0;
  }
  .place-list {
    min-height: 0;
    flex: 1;
    overflow: auto;
    padding: 0 0.6rem 0.7rem;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .virtual-spacer {
    position: relative;
    width: 100%;
  }
  .virtual-window {
    position: absolute;
    inset: 0 0 auto 0;
    will-change: transform;
  }
  .empty {
    min-height: 0;
    overflow: auto;
    flex: 1;
    display: grid;
    justify-items: center;
    align-content: safe center;
    gap: 0.55rem;
    padding: 1rem 1rem 3rem;
    text-align: center;
    color: var(--ink-muted);
    font-size: 0.9rem;
  }
  .empty strong {
    color: var(--text);
    font-size: 1.18rem;
    margin-top: 0.5rem;
  }
  .empty span {
    max-width: 15rem;
    line-height: 1.55;
  }
  .empty a {
    color: var(--brand-text);
    text-decoration: none;
    font-weight: 550;
  }
</style>
