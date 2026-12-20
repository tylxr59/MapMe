<script lang="ts">
  import CategoryIcon from '#lib/components/categories/CategoryIcon.svelte';
  import Archive from '@lucide/svelte/icons/archive';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import Camera from '@lucide/svelte/icons/camera';
  import Check from '@lucide/svelte/icons/check';
  import Copy from '@lucide/svelte/icons/copy';
  import Download from '@lucide/svelte/icons/download';
  import ExternalLink from '@lucide/svelte/icons/external-link';
  import Heart from '@lucide/svelte/icons/heart';
  import ImagePlus from '@lucide/svelte/icons/image-plus';
  import Link2 from '@lucide/svelte/icons/link-2';
  import MapPin from '@lucide/svelte/icons/map-pin';
  import Navigation from '@lucide/svelte/icons/navigation';
  import NotebookPen from '@lucide/svelte/icons/notebook-pen';
  import PenLine from '@lucide/svelte/icons/pen-line';
  import Star from '@lucide/svelte/icons/star';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import { onDestroy, tick } from 'svelte';
  import { focusOnMount } from '#lib/focus.js';
  import { requestErrorMessage } from '#lib/request-error.js';
  import { useI18n } from '#lib/i18n/context.js';
  import type { PlaceDetail } from '#lib/types/index.js';

  const { t, number, date } = useI18n();

  let {
    place,
    onedit,
    onclose,
    ondeleted,
    onchanged
  }: {
    place: PlaceDetail;
    onedit: () => void;
    onclose: () => void;
    ondeleted: () => void;
    onchanged: () => void | Promise<void>;
  } = $props();

  let deleting = $state(false);
  let favoriteBusy = $state(false);
  let uploadInput: HTMLInputElement;
  let addPhotoButton: HTMLButtonElement;
  let deleteButton: HTMLButtonElement;
  let photoMessage = $state('');
  let actionMessage = $state('');
  /** Read out by screen readers for changes that are otherwise only visible. */
  let announcement = $state('');
  let uploading = $state(false);
  let copiedCoordinates = $state<string | null>(null);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  const coordinateText = $derived(`${place.latitude.toFixed(6)}, ${place.longitude.toFixed(6)}`);
  const cover = $derived(place.attachments[0] ?? null);
  const visited = $derived(place.dateVisited ? date(`${place.dateVisited}T12:00:00`) : null);

  function hostname(url: string) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return url;
    }
  }

  onDestroy(() => clearTimeout(copyTimer));

  function copyWithSelection(value: string) {
    const input = document.createElement('textarea');
    input.value = value;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();

    try {
      if (!document.execCommand('copy')) throw new Error('Copy was not accepted');
    } finally {
      input.remove();
    }
  }

  async function copyCoords() {
    try {
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(coordinateText);
        } catch {
          copyWithSelection(coordinateText);
        }
      } else {
        copyWithSelection(coordinateText);
      }

      copiedCoordinates = coordinateText;
      actionMessage = '';
      announcement = t('details.copied');
      clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        copiedCoordinates = null;
        announcement = '';
      }, 2000);
    } catch {
      copiedCoordinates = null;
      actionMessage = t('details.copyFailed');
    }
  }

  async function deletePlace() {
    if (!deleting) {
      deleting = true;
      announcement = t('details.confirmDeleteHint', { name: place.name });
      return;
    }
    actionMessage = '';
    const body = new FormData();
    body.set('id', place.id);
    const response = await fetch('?/deletePlace', { method: 'POST', body }).catch(() => null);
    if (response?.ok) ondeleted();
    else actionMessage = t('details.deleteFailed');
  }

  async function cancelDelete() {
    deleting = false;
    announcement = '';
    await tick();
    deleteButton.focus();
  }

  async function toggleFavorite() {
    if (favoriteBusy) return;
    favoriteBusy = true;
    actionMessage = '';
    try {
      const body = new FormData();
      body.set('id', place.id);
      body.set('isFavorite', String(!place.isFavorite));
      const response = await fetch('?/favoritePlace', { method: 'POST', body }).catch(() => null);
      if (response?.ok) await onchanged();
      else actionMessage = t('details.favoriteFailed');
    } finally {
      favoriteBusy = false;
    }
  }

  async function uploadPhoto(event: Event) {
    const files = (event.currentTarget as HTMLInputElement).files;
    if (!files?.length) return;
    uploading = true;
    photoMessage = '';
    announcement = t('details.uploading');
    let added = 0;
    try {
      for (const file of files) {
        const body = new FormData();
        body.set('photo', file);
        const response = await fetch(`/api/places/${place.id}/attachments`, {
          method: 'POST',
          body
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? t('details.uploadFailed'));
        added += 1;
      }
    } catch (error) {
      photoMessage = requestErrorMessage(error, t('details.uploadFailed'));
    } finally {
      uploading = false;
      uploadInput.value = '';
      announcement = added ? t('details.photosAdded', { count: added }) : '';
    }
    if (added) await onchanged();
  }

  async function removePhoto(id: string) {
    photoMessage = '';
    const response = await fetch(`/api/attachments/${id}`, { method: 'DELETE' }).catch(() => null);
    if (!response?.ok) {
      photoMessage = t('details.removeFailed');
      return;
    }
    announcement = t('details.photoRemoved');
    // The button that had focus disappears with its photo.
    addPhotoButton.focus();
    await onchanged();
  }

  function sendToMaps() {
    const coordinates = `${place.latitude},${place.longitude}`;
    const isAppleDevice = /Macintosh|iPhone|iPad|iPod/.test(navigator.userAgent);

    window.location.href = isAppleDevice
      ? `https://maps.apple.com/?daddr=${encodeURIComponent(coordinates)}`
      : `geo:0,0?q=${encodeURIComponent(`${coordinates} (${place.name})`)}`;
  }
</script>

<article class="details" style:--category={place.category.color}>
  <p class="sr-only" role="status">{announcement}</p>
  <header class="hero" class:has-cover={Boolean(cover)}>
    <div class="hero-art">
      {#if cover}
        <img class="cover" src={cover.thumbnailUrl} alt="" />
      {/if}
    </div>
    <span class="category-badge"><CategoryIcon category={place.category} /></span>
    <button type="button" onclick={onclose} class="close" aria-label={t('details.close')}>
      <X size={18} />
    </button>
  </header>

  <div class="body">
    <div class="title-block">
      <span class="eyebrow">
        {place.category.name} <span aria-hidden="true">·</span>
        {place.list.name}
      </span>
      <h2 title={place.name} dir="auto" tabindex="-1" use:focusOnMount>{place.name}</h2>
      <div class="facts">
        {#if place.rating}
          <span class="stars" role="img" aria-label={t('common.stars', { count: place.rating })}>
            {#each [1, 2, 3, 4, 5] as value (value)}
              <Star
                size={14}
                fill={value <= place.rating ? 'currentColor' : 'none'}
                class={value <= place.rating ? 'on' : 'off'}
              />
            {/each}
          </span>
        {/if}
        {#if visited}<span>
            <CalendarDays size={14} />
            {t('details.visited', { date: visited })}
          </span>{/if}
        {#if place.isArchived}<span class="archived">
            <Archive size={14} />
            {t('common.archived')}
          </span>{/if}
      </div>
    </div>

    <div class="actions">
      <button type="button" class="action primary" onclick={sendToMaps}>
        <span class="action-icon"><Navigation size={18} /></span>
        <span>{t('details.directions')}</span>
      </button>
      <button
        type="button"
        class="action favorite"
        class:active={place.isFavorite}
        aria-pressed={place.isFavorite}
        onclick={toggleFavorite}
        aria-disabled={favoriteBusy}
      >
        <span class="action-icon">
          <Heart size={18} fill={place.isFavorite ? 'currentColor' : 'none'} />
        </span>
        <span>{t('common.favorite')}</span>
      </button>
      <button type="button" class="action" onclick={copyCoords}>
        <span class="action-icon">
          {#if copiedCoordinates === coordinateText}<Check size={18} />{:else}<Copy
              size={18}
            />{/if}
        </span>
        <span>
          {copiedCoordinates === coordinateText
            ? t('details.copied')
            : t('details.copyCoordinates')}
        </span>
      </button>
      <button type="button" class="action" onclick={onedit} aria-label={t('details.editPlace')}>
        <span class="action-icon"><PenLine size={18} /></span>
        <span aria-hidden="true">{t('common.edit')}</span>
      </button>
    </div>

    {#if actionMessage}<p class="action-error" role="alert">{actionMessage}</p>{/if}

    <section class="section">
      <h3><MapPin size={14} /> {t('common.location')}</h3>
      <div class="location">
        {#if place.address}<p class="address" dir="auto">{place.address}</p>{/if}
        <p class="coordinates"><bdi dir="ltr">{coordinateText}</bdi></p>
      </div>
    </section>

    {#if place.description}
      <section class="section">
        <h3><NotebookPen size={14} /> {t('common.notes')}</h3>
        <p class="notes" dir="auto">{place.description}</p>
      </section>
    {/if}

    {#if place.links.length}
      <section class="section">
        <h3><Link2 size={14} /> {t('common.links')}</h3>
        <div class="link-list">
          {#each place.links as link (link.id)}
            <a href={link.url} target="_blank" rel="noreferrer noopener">
              <span class="favicon" aria-hidden="true">
                {hostname(link.url).charAt(0).toUpperCase()}
              </span>
              <span class="link-copy">
                <strong dir="auto">{link.title || hostname(link.url)}</strong>
                <small><bdi dir="ltr">{hostname(link.url)}</bdi></small>
                <span class="sr-only">{t('common.opensInNewTab')}</span>
              </span>
              <ExternalLink size={15} />
            </a>
          {/each}
        </div>
      </section>
    {/if}

    <section class="section">
      <div class="section-row">
        <h3><Camera size={14} /> {t('details.photos')}</h3>
        {#if place.attachments.length}<span class="muted">
            {number(place.attachments.length)}
          </span>{/if}
      </div>
      <input
        bind:this={uploadInput}
        hidden
        id="photo-upload"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onchange={uploadPhoto}
      />
      {#if photoMessage}<p class="photo-error" role="alert">{photoMessage}</p>{/if}
      <div class="photos">
        {#each place.attachments as photo, index (photo.id)}
          <figure>
            <img
              src={photo.thumbnailUrl}
              alt={t('details.photoAlt', { number: index + 1, name: place.name })}
              loading="lazy"
            />
            <figcaption>
              <a
                href={photo.originalUrl}
                aria-label={t('details.downloadFile', { name: photo.originalName })}
              >
                <Download size={14} />
              </a>
              <button
                type="button"
                onclick={() => removePhoto(photo.id)}
                aria-label={t('details.deleteFile', { name: photo.originalName })}
              >
                <Trash2 size={14} />
              </button>
            </figcaption>
          </figure>
        {/each}
        <button
          bind:this={addPhotoButton}
          type="button"
          class="add-photo"
          class:solo={!place.attachments.length}
          onclick={() => !uploading && uploadInput.click()}
          aria-disabled={uploading}
        >
          <ImagePlus size={20} />
          <span>
            {uploading
              ? t('details.uploading')
              : place.attachments.length
                ? t('details.addPhotos')
                : t('details.addFirstPhoto')}
          </span>
        </button>
      </div>
    </section>

    <footer>
      <div class="timestamps">
        <span>{t('details.added', { date: date(place.createdAt) })}</span>
        <span>{t('details.updated', { date: date(place.updatedAt) })}</span>
      </div>
      <div class="danger-zone">
        {#if deleting}
          <button type="button" class="ghost" onclick={cancelDelete}>{t('common.cancel')}</button>
        {/if}
        <button
          bind:this={deleteButton}
          type="button"
          class="delete"
          class:confirm={deleting}
          onclick={deletePlace}
        >
          <Trash2 size={15} />
          {deleting ? t('details.confirmDelete') : t('common.delete')}
        </button>
      </div>
    </footer>
  </div>
</article>

<style>
  .details {
    height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--cream);
    overflow: hidden;
  }

  /* Hero ------------------------------------------------------------------------------- */
  .hero {
    position: relative;
    flex: 0 0 auto;
    height: 4rem;
  }
  .hero:not(.has-cover) .close {
    background: var(--surface-muted);
    color: var(--text-secondary);
  }
  .hero:not(.has-cover) .category-badge {
    bottom: -0.5rem;
    background: color-mix(in srgb, var(--category) 14%, var(--cream));
    color: color-mix(in srgb, var(--category) 85%, var(--text));
    box-shadow: none;
    border: none;
  }
  .hero.has-cover {
    height: 12rem;
    background: var(--surface-sunken);
  }
  .hero-art {
    position: absolute;
    inset: 0;
    overflow: hidden;
  }
  .hero.has-cover .hero-art::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, #0000 40%, #00000059);
  }
  .cover {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: cover;
  }
  .category-badge {
    position: absolute;
    z-index: 1;
    inset-inline-start: 1.25rem;
    bottom: -1.4rem;
    width: 3.4rem;
    height: 3.4rem;
    display: grid;
    place-items: center;
    border: 3px solid var(--cream);
    border-radius: 50%;
    background: var(--category);
    color: white;
    box-shadow: 0 8px 20px -6px color-mix(in srgb, var(--category) 70%, #000);
  }
  .category-badge :global(svg) {
    width: 1.5rem;
    height: 1.5rem;
  }
  .close {
    position: absolute;
    z-index: 2;
    top: 0.85rem;
    inset-inline-end: 0.85rem;
    width: 2.2rem;
    height: 2.2rem;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 50%;
    background: #0000004d;
    backdrop-filter: blur(8px);
    color: white;
    transition: background 120ms ease;
  }
  .close:hover {
    background: #00000080;
  }

  /* Body ------------------------------------------------------------------------------- */
  .body {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: grid;
    align-content: start;
    gap: 1.35rem;
    padding: 0 1.25rem 1.25rem;
  }
  .title-block {
    padding-top: 1.5rem;
  }
  .hero.has-cover + .body .title-block {
    padding-top: 2.1rem;
  }
  .eyebrow {
    /* Mostly text color, so any category color stays readable. */
    color: color-mix(in srgb, var(--category) 35%, var(--text));
    font-size: 0.9rem;
    font-weight: 620;
  }
  h2 {
    display: -webkit-box;
    overflow: hidden;
    margin: 0.3rem 0 0;
    font-size: 1.65rem;
    font-weight: 680;
    letter-spacing: -0.035em;
    line-height: 1.08;
    text-wrap: balance;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.9rem;
    margin-top: 0.6rem;
    color: var(--text-secondary);
    font-size: 0.82rem;
  }
  .facts > span {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .stars {
    gap: 0.1rem !important;
  }
  .stars :global(.on) {
    color: var(--marigold);
  }
  .stars :global(.off) {
    color: var(--line-strong);
  }
  .archived {
    padding: 0.1rem 0.5rem;
    border-radius: 999px;
    background: var(--badge-bg);
  }

  /* Action row -------------------------------------------------------------------------- */
  .actions {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 0.5rem;
    padding-bottom: 1.35rem;
    border-bottom: 1px solid var(--line);
  }
  .action {
    display: grid;
    justify-items: center;
    gap: 0.4rem;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text-secondary);
    font-size: 0.74rem;
    font-weight: 600;
  }
  .action-icon {
    width: 2.9rem;
    height: 2.9rem;
    display: grid;
    place-items: center;
    border: 1px solid var(--line-strong);
    border-radius: 50%;
    background: var(--surface-raised);
    color: var(--text);
    transition:
      transform 200ms var(--ease-spring),
      background 120ms ease,
      border-color 120ms ease;
  }
  .action:hover .action-icon {
    transform: translateY(-2px);
    border-color: var(--ink-muted);
  }
  .action:active .action-icon {
    transform: scale(0.94);
  }
  .action.primary {
    color: var(--brand-text);
  }
  .action.primary .action-icon {
    border-color: var(--brand);
    background: var(--brand);
    color: var(--accent-text);
    box-shadow: 0 8px 18px -8px var(--brand);
  }
  .action.favorite.active {
    color: var(--favorite-text);
  }
  .action.favorite.active .action-icon {
    border-color: transparent;
    background: color-mix(in srgb, var(--favorite) 12%, var(--cream));
    color: var(--favorite);
    animation: pop 360ms var(--ease-spring);
  }
  .action[aria-disabled='true'] {
    opacity: 0.6;
    cursor: wait;
  }

  @media (hover: none) {
    figcaption {
      opacity: 1;
    }
  }

  /* Sections ---------------------------------------------------------------------------- */
  .section {
    display: grid;
    gap: 0.6rem;
  }
  .section-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2:focus {
    outline: none;
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.9rem;
    font-weight: 620;
  }
  .muted {
    color: var(--ink-muted);
    font-size: 0.75rem;
  }
  .location {
    display: grid;
    gap: 0.35rem;
    padding: 0.85rem 0.95rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--surface-raised);
  }
  .address {
    margin: 0;
    color: var(--text);
    font-size: 0.92rem;
    line-height: 1.45;
  }
  .coordinates {
    margin: 0;
    color: var(--ink-muted);
    font-family: var(--font-mono);
    font-size: 0.75rem;
    font-variant-numeric: tabular-nums;
  }
  .notes {
    margin: 0;
    padding-block: 0.1rem;
    padding-inline-start: 1rem;
    border-inline-start: 3px solid color-mix(in srgb, var(--category) 60%, var(--line));
    color: var(--text);
    font-size: 0.95rem;
    line-height: 1.55;
    white-space: pre-wrap;
  }
  .link-list {
    display: grid;
    gap: 0.4rem;
  }
  .link-list a {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding-block: 0.55rem;
    padding-inline: 0.55rem 0.8rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--surface-raised);
    color: var(--ink-muted);
    text-decoration: none;
    transition:
      border-color 120ms ease,
      transform 160ms var(--ease-out);
  }
  .link-list a:hover {
    border-color: var(--line-strong);
    transform: translateX(calc(2px * var(--direction)));
    color: var(--text);
  }
  .favicon {
    width: 2.1rem;
    height: 2.1rem;
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    border-radius: var(--radius-sm);
    background: var(--surface-muted);
    color: var(--text-secondary);
    font-weight: 600;
  }
  .link-copy {
    min-width: 0;
    flex: 1;
    display: grid;
  }
  .link-copy strong,
  .link-copy small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .link-copy strong {
    color: var(--text);
    font-size: 0.86rem;
    font-weight: 600;
  }
  .link-copy small {
    font-size: 0.72rem;
  }

  .photos {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.4rem;
  }
  figure {
    position: relative;
    margin: 0;
    overflow: hidden;
    border-radius: var(--radius-sm);
  }
  .photos img {
    width: 100%;
    display: block;
    aspect-ratio: 1;
    object-fit: cover;
    transition: transform 300ms var(--ease-out);
  }
  figure:hover img {
    transform: scale(1.04);
  }
  figcaption {
    position: absolute;
    inset-inline-end: 0.3rem;
    bottom: 0.3rem;
    display: flex;
    gap: 0.2rem;
    opacity: 0;
    transition: opacity 150ms ease;
  }
  figure:hover figcaption,
  figure:focus-within figcaption {
    opacity: 1;
  }
  figcaption a,
  figcaption button {
    width: 1.75rem;
    height: 1.75rem;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: var(--radius-xs);
    background: #000000a6;
    backdrop-filter: blur(4px);
    color: white;
  }
  .add-photo {
    aspect-ratio: 1;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 0.35rem;
    padding: 0.5rem;
    border: 1.5px dashed var(--line-strong);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--ink-muted);
    font-size: 0.72rem;
    font-weight: 550;
    text-align: center;
    transition:
      border-color 120ms ease,
      color 120ms ease,
      background 120ms ease;
  }
  .add-photo.solo {
    grid-column: 1 / -1;
    aspect-ratio: auto;
    min-height: 5.5rem;
    grid-auto-flow: column;
    gap: 0.55rem;
  }
  .add-photo:hover {
    border-color: var(--brand-text);
    background: var(--surface-raised);
    color: var(--brand-text);
  }
  .action-error,
  .photo-error {
    margin: 0;
    color: var(--danger);
    font-size: 0.78rem;
  }

  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-top: 0.25rem;
    padding-top: 1rem;
    border-top: 1px solid var(--line);
  }
  .timestamps {
    display: grid;
    color: var(--ink-muted);
    font-size: 0.72rem;
    line-height: 1.5;
  }
  .danger-zone {
    display: flex;
    gap: 0.35rem;
  }
  .danger-zone button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 2.2rem;
    padding: 0.4rem 0.8rem;
    border: 1px solid transparent;
    border-radius: var(--radius-sm);
    background: transparent;
    font-size: 0.8rem;
    font-weight: 600;
  }
  .ghost {
    color: var(--text-secondary);
  }
  .ghost:hover {
    background: var(--surface-muted);
  }
  .delete {
    color: var(--danger);
  }
  .delete:hover {
    border-color: color-mix(in srgb, var(--danger) 35%, transparent) !important;
    background: var(--danger-soft) !important;
  }
  .delete.confirm {
    background: var(--danger) !important;
    color: var(--on-danger);
  }

  @keyframes pop {
    40% {
      transform: scale(1.18);
    }
  }

  @media (max-width: 430px) {
    .body {
      padding: 0 1rem 1rem;
    }
    h2 {
      font-size: 1.6rem;
    }
  }
</style>
