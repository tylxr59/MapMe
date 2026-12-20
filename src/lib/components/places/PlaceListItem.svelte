<script lang="ts">
  import CategoryIcon from '#lib/components/categories/CategoryIcon.svelte';
  import Archive from '@lucide/svelte/icons/archive';
  import Camera from '@lucide/svelte/icons/camera';
  import Heart from '@lucide/svelte/icons/heart';
  import Star from '@lucide/svelte/icons/star';
  import { useI18n } from '#lib/i18n/context.js';
  import type { CategoryDTO, CompactPlaceSummary, PlaceListDTO } from '#lib/types/index.js';

  const { t, number } = useI18n();

  let {
    place,
    category,
    list,
    selected,
    showDivider = true,
    onselect
  }: {
    place: CompactPlaceSummary;
    category: CategoryDTO;
    list: PlaceListDTO;
    selected: boolean;
    showDivider?: boolean;
    onselect: () => void;
  } = $props();
</script>

<button
  class:selected
  class:archived={place.isArchived}
  class:no-divider={!showDivider}
  class="place-row"
  type="button"
  onclick={onselect}
  aria-current={selected ? 'true' : undefined}
  style:--category={category.color}
>
  <span class="category-tile" aria-hidden="true"><CategoryIcon {category} sprite /></span>
  <span class="copy">
    <strong dir="auto">{place.name}</strong>
    <span class="address" dir="auto">{place.address || category.name}</span>
    <span class="meta">
      {#if place.rating}
        <span class="rating">
          <span class="sr-only">{t('common.stars', { count: place.rating })}</span>
          <Star size={13} fill="currentColor" /><span aria-hidden="true">
            {number(place.rating)}
          </span>
        </span>
      {/if}
      <span class="list-name">{list.name}</span>
      {#if place.attachmentCount}
        <span>
          <span class="sr-only">{t('common.photos', { count: place.attachmentCount })}</span>
          <Camera size={13} /> <span aria-hidden="true">{number(place.attachmentCount)}</span>
        </span>
      {/if}
      {#if place.isArchived}<span>
          <Archive size={13} /><span class="sr-only">{t('common.archived')}</span>
        </span>{/if}
    </span>
  </span>
  {#if place.isFavorite}
    <Heart class="favorite" size={16} fill="currentColor" />
    <span class="sr-only">{t('common.favorite')}</span>
  {/if}
</button>

<style>
  .place-row {
    position: relative;
    width: 100%;
    height: 5.5rem;
    display: flex;
    align-items: flex-start;
    gap: 0.85rem;
    padding: 0.95rem 0.75rem;
    text-align: start;
    border: 0;
    border-radius: var(--radius-md);
    background: transparent;
    transition: background 140ms ease;
  }
  .place-row:not(.no-divider)::before {
    content: '';
    position: absolute;
    top: 0;
    inset-inline: 4.25rem 0.75rem;
    height: 1px;
    background: var(--line);
  }
  .place-row:hover {
    background: var(--surface-muted);
  }
  .place-row.selected {
    background: var(--surface-selected);
  }
  .place-row.selected strong {
    color: var(--brand-text);
  }
  .archived strong {
    color: var(--text-secondary);
  }
  .archived .category-tile {
    opacity: 0.6;
  }
  .category-tile {
    display: grid;
    place-items: center;
    flex: none;
    width: 2.7rem;
    height: 2.7rem;
    border-radius: 50%;
    background: color-mix(in srgb, var(--category) 14%, var(--cream));
    color: color-mix(in srgb, var(--category) 86%, var(--text));
  }
  .copy {
    min-width: 0;
    flex: 1;
    display: grid;
    gap: 0.16rem;
  }
  strong,
  .address,
  .list-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  strong {
    font-size: 0.98rem;
    letter-spacing: -0.018em;
    font-weight: 640;
    line-height: 1.32;
  }
  .place-row :global(.favorite) {
    flex: none;
    color: var(--favorite);
    margin-top: 0.18rem;
  }
  .address {
    color: var(--text-secondary);
    font-size: 0.84rem;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    color: var(--ink-muted);
    font-size: 0.765rem;
  }
  .meta > span:not(.list-name) {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 0.2rem;
  }
  .rating {
    color: var(--text-secondary);
    font-weight: 600;
  }
  .rating::after {
    content: '';
    width: 3px;
    height: 3px;
    background: var(--line-strong);
    border-radius: 50%;
    margin-inline-start: 0.35rem;
  }
  .rating :global(svg) {
    color: var(--marigold);
  }
</style>
