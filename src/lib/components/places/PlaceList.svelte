<script lang="ts">
  import { goto } from '$app/navigation';
  import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import SearchX from '@lucide/svelte/icons/search-x';
  import type { PlaceFilters, PlaceSummary } from '#lib/types/index.js';
  import { filterUrl } from '../filters/links';
  import PlaceListItem from './PlaceListItem.svelte';

  let {
    places,
    filters,
    selectedId,
    onselect
  }: {
    places: PlaceSummary[];
    filters: PlaceFilters;
    selectedId: string | null;
    onselect: (id: string) => void;
  } = $props();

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
  const sorts = { rating_desc: 'Top rated', updated_desc: 'Recent', name_asc: 'Name' };
</script>

{#if places.length}
  <div class="list-heading">
    <strong aria-live="polite">{places.length} {places.length === 1 ? 'place' : 'places'}</strong>
    <label title="Favorites appear first in each sort order">
      <ArrowUpDown size={14} />{sorts[filters.sort]}<ChevronDown size={13} />
      <select
        aria-label="Sort places"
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
  </div>
  <div class="place-list">
    {#each places as place (place.id)}
      <PlaceListItem
        {place}
        selected={place.id === selectedId}
        onselect={() => onselect(place.id)}
      />
    {/each}
  </div>
{:else}
  <div class="empty">
    {#if filtered}
      <SearchX size={36} />
      <strong>No matching places</strong>
      <a href="/">Clear search and filters</a>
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
      <strong>Save your first place</strong>
      <span>Choose a spot on the map or use Add place to save your location.</span>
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
