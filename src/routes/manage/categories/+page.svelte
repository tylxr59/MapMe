<script lang="ts">
  import { enhance, type SubmitFunction } from '$app/forms';
  import { useI18n } from '#lib/i18n/context.js';
  import AlertTriangle from '@lucide/svelte/icons/alert-triangle';
  import CheckCircle2 from '@lucide/svelte/icons/check-circle-2';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
  import MapPinned from '@lucide/svelte/icons/map-pinned';
  import Plus from '@lucide/svelte/icons/plus';
  import Save from '@lucide/svelte/icons/save';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';
  import CategoryIconPicker from '#lib/components/categories/CategoryIconPicker.svelte';

  const { t, number } = useI18n();
  let { data, form } = $props();
  let showCreate = $state(false);
  let notice: HTMLDivElement;
  const focusNotice: SubmitFunction =
    () =>
    async ({ update }) => {
      await update();
      notice.focus();
    };
  let newIcon = $state('pin');
  let newIconSvg = $state('');
  let newColor = $state('#26734C');
  let draftIcons = $state<Record<string, string>>({});
  let draftIconSvgs = $state<Record<string, string>>({});
  let draftColors = $state<Record<string, string>>({});
  let openCards = $state<Record<string, boolean>>({});

  const defaultPinSvg = $derived(
    data.suggestedIcons.find((icon) => icon.name === 'pin')?.svg ??
      data.suggestedIcons[0]?.svg ??
      ''
  );
  const categoryIcon = (id: string, fallback: string) => draftIcons[id] ?? fallback;
  const categorySvg = (id: string, fallback: string) => draftIconSvgs[id] ?? fallback;
  const categoryColor = (id: string, fallback: string) => draftColors[id] ?? fallback;
  const placeLabel = (count: number) => t('common.places', { count });
  const totalPlaces = () =>
    data.categories.reduce(
      (total: number, category: (typeof data.categories)[number]) =>
        total + (category.placeCount ?? 0),
      0
    );
</script>

<svelte:head><title>{t('common.categories')} · MapMe</title></svelte:head>

<div class="page-heading">
  <div class="heading-copy">
    <h1>{t('common.categories')}</h1>
  </div>

  <div class="heading-actions">
    <div class="overview" role="group" aria-label={t('categories.overview')}>
      <div>
        <strong>{number(data.categories.length)}</strong>
        <span>{t('categories.countLabel', { count: data.categories.length })}</span>
      </div>
      <div>
        <strong>{number(totalPlaces())}</strong>
        <span>{t('categories.placesLabel', { count: totalPlaces() })}</span>
      </div>
    </div>
    <button
      class="primary-button"
      type="button"
      aria-expanded={showCreate}
      aria-controls="new-category"
      onclick={() => (showCreate = !showCreate)}
    >
      {#if showCreate}<X size={17} /> {t('common.close')}{:else}<Plus size={17} />
        {t('categories.add')}{/if}
    </button>
  </div>
</div>

<!-- Focused after a delete, because the button that had focus is gone by then. -->
<div bind:this={notice} class="notice-region" role="status" tabindex="-1">
  {#if form?.message}
    <div class:success={form.success} class:alert={!form.success} class="notice">
      {#if form.success}<CheckCircle2 size={18} />{:else}<AlertTriangle size={18} />{/if}
      <span>{form.message}</span>
    </div>
  {/if}
</div>

{#if showCreate}
  <section class="create-card" id="new-category">
    <div class="create-intro">
      <div class="marker-preview large" style:background={newColor}>
        {@html newIconSvg || defaultPinSvg}
      </div>
      <div>
        <h2>{t('categories.create')}</h2>
      </div>
    </div>

    <form method="POST" action="?/save" use:enhance class="create-form">
      <label class="name-field">
        <span>{t('common.name')}</span>
        <input
          name="name"
          required
          maxlength="80"
          placeholder={t('categories.namePlaceholder')}
          dir="auto"
        />
      </label>
      <div class="icon-field">
        <CategoryIconPicker
          value={newIcon}
          initialSvg={newIconSvg || defaultPinSvg}
          suggestedIcons={data.suggestedIcons}
          onchange={(value, svg) => {
            newIcon = value;
            if (svg) newIconSvg = svg;
          }}
        />
      </div>
      <label class="color-field">
        <span>{t('categories.color')}</span>
        <span class="color-control">
          <input
            name="color"
            type="color"
            value={newColor}
            aria-label={t('categories.markerColor')}
            oninput={(event) => (newColor = event.currentTarget.value)}
          />
          <output>{newColor.toUpperCase()}</output>
        </span>
      </label>
      <button type="submit" class="primary-button create-submit">
        <Plus size={17} />
        {t('categories.add')}
      </button>
    </form>
  </section>
{/if}

<div class="section-heading">
  <h2 id="category-list-heading">{t('categories.yours')}</h2>
</div>

<section class="category-list" aria-labelledby="category-list-heading">
  {#each data.categories as category (category.id)}
    <details
      class="category-card"
      ontoggle={(event) => {
        openCards[category.id] = event.currentTarget.open;
      }}
    >
      <summary>
        <span class="marker-preview" style:background={categoryColor(category.id, category.color)}>
          {@html categorySvg(category.id, category.iconSvg)}
        </span>
        <span class="category-summary">
          <span class="category-name">
            <bdi>{category.name}</bdi>
            {#if category.isSystem}
              <span class="system-badge"><LockKeyhole size={11} /> {t('common.default')}</span>
            {/if}
          </span>
          <span class="category-meta">
            <span>{placeLabel(category.placeCount ?? 0)}</span>
          </span>
        </span>
        <span class="edit-affordance">{t('common.edit')} <ChevronDown size={16} /></span>
      </summary>

      {#if openCards[category.id]}
        <div class="editor">
          <form method="POST" action="?/save" use:enhance class="edit-form">
            <input type="hidden" name="id" value={category.id} />
            <input type="hidden" name="sortOrder" value={category.sortOrder} />
            <label class="name-field">
              <span>{t('common.name')}</span>
              <input name="name" value={category.name} required maxlength="80" dir="auto" />
            </label>
            <div class="icon-field">
              <CategoryIconPicker
                value={categoryIcon(category.id, category.iconName)}
                initialSvg={categorySvg(category.id, category.iconSvg)}
                suggestedIcons={data.suggestedIcons}
                onchange={(value, svg) => {
                  draftIcons[category.id] = value;
                  if (svg) draftIconSvgs[category.id] = svg;
                }}
              />
            </div>
            <label class="color-field">
              <span>{t('categories.color')}</span>
              <span class="color-control">
                <input
                  name="color"
                  type="color"
                  value={category.color}
                  aria-label={t('categories.namedMarkerColor', { name: category.name })}
                  oninput={(event) => {
                    draftColors[category.id] = event.currentTarget.value;
                  }}
                />
                <output>{categoryColor(category.id, category.color).toUpperCase()}</output>
              </span>
            </label>
            <button type="submit" class="primary-button save-button">
              <Save size={16} />
              {t('common.saveChanges')}
            </button>
          </form>

          <div class="editor-footer">
            {#if category.isSystem}
              <p class="system-note">
                <LockKeyhole size={15} />
                {t('categories.systemNote')}
              </p>
            {:else}
              <details class="danger-disclosure">
                <summary><Trash2 size={15} /> {t('categories.delete')}</summary>
                <div class="danger-content">
                  <div>
                    <strong>{t('categories.moveFirst')}</strong>
                    <p>
                      {t('categories.reassignNote', { count: category.placeCount ?? 0 })}
                    </p>
                  </div>
                  <form method="POST" action="?/delete" use:enhance={focusNotice}>
                    <input type="hidden" name="id" value={category.id} />
                    <label>
                      <span>{t('categories.reassignTo')}</span>
                      <select name="replacementId" required>
                        {#each data.categories.filter((item) => item.id !== category.id) as replacement (replacement.id)}
                          <option value={replacement.id}>{replacement.name}</option>
                        {/each}
                      </select>
                    </label>
                    <button type="submit" class="delete-button">
                      <Trash2 size={15} />
                      {t('categories.deleteNamed', { name: category.name })}
                    </button>
                  </form>
                </div>
              </details>
            {/if}
          </div>
        </div>
      {/if}
    </details>
  {:else}
    <div class="empty-state">
      <MapPinned size={28} />
      <h2>{t('categories.empty')}</h2>
      <p>{t('categories.emptyHint')}</p>
      <button type="button" class="primary-button" onclick={() => (showCreate = true)}>
        <Plus size={17} />
        {t('categories.add')}
      </button>
    </div>
  {/each}
</section>

<style>
  .page-heading {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 2rem;
    margin-bottom: 1.5rem;
  }
  h1 {
    margin: 0;
    font-size: clamp(1.7rem, 3vw, 2.15rem);
    letter-spacing: -0.035em;
  }
  .danger-content p,
  .empty-state p {
    color: var(--ink-muted);
    margin: 0;
  }
  .heading-actions {
    display: flex;
    align-items: center;
    gap: 1.25rem;
  }
  .overview {
    display: flex;
    gap: 1.2rem;
  }
  .overview div {
    display: grid;
    gap: 0.05rem;
  }
  .overview strong {
    font-size: 1.05rem;
    line-height: 1;
  }
  .overview span {
    color: var(--ink-muted);
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  button {
    border: 0;
    font-weight: 600;
  }
  .primary-button {
    min-height: 2.55rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    border-radius: 0.65rem;
    background: var(--accent-bg);
    color: var(--accent-text);
    padding: 0.6rem 0.85rem;
    white-space: nowrap;
  }
  .primary-button:hover {
    filter: brightness(1.08);
  }
  .primary-button:focus-visible,
  .delete-button:focus-visible,
  summary:focus-visible,
  input:focus-visible,
  select:focus-visible {
    outline: 2px solid var(--brand-text);
    outline-offset: 2px;
  }
  .notice {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    border: 1px solid transparent;
    border-radius: 0.7rem;
    margin-bottom: 1rem;
    padding: 0.75rem 0.85rem;
    font-size: 0.85rem;
    font-weight: 700;
  }
  .notice.success {
    background: var(--success-bg);
    color: var(--success-text);
  }
  .notice.alert {
    background: var(--danger-bg);
    color: var(--danger-text);
  }
  .create-card {
    border: 1px solid color-mix(in srgb, var(--brand-text) 38%, var(--line));
    border-radius: 1rem;
    background:
      linear-gradient(
        135deg,
        color-mix(in srgb, var(--brand-soft) 45%, transparent),
        transparent 55%
      ),
      var(--cream);
    margin-bottom: 1.5rem;
    padding: 1.1rem;
    box-shadow: 0 8px 28px var(--shadow-soft);
  }
  .create-intro {
    display: flex;
    align-items: center;
    gap: 0.85rem;
    padding-bottom: 1rem;
  }
  .create-intro h2 {
    margin: 0;
    font-size: 1.08rem;
  }
  .marker-preview {
    width: 2.75rem;
    height: 2.75rem;
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    border: 2px solid #ffffff;
    border-radius: 50%;
    color: #ffffff;
    box-shadow: 0 3px 10px #14291d35;
  }
  .marker-preview :global(svg) {
    width: 1.25rem;
    height: 1.25rem;
  }
  .marker-preview.large {
    width: 3.15rem;
    height: 3.15rem;
  }
  .create-form,
  .edit-form {
    display: grid;
    grid-template-columns:
      minmax(180px, 1fr) minmax(300px, 1.8fr) minmax(135px, 0.7fr)
      auto;
    align-items: end;
    gap: 0.75rem;
  }
  label {
    min-width: 0;
    display: grid;
    gap: 0.35rem;
  }
  .icon-field {
    min-width: 0;
  }
  label > span:first-child {
    color: var(--text-secondary);
    font-size: 0.7rem;
    font-weight: 650;
  }
  input,
  select {
    width: 100%;
    min-width: 0;
    min-height: 2.55rem;
    border: 1px solid var(--input-border);
    border-radius: 0.6rem;
    background: var(--input-bg);
    color: var(--text);
    padding: 0.55rem 0.65rem;
  }
  input:hover,
  select:hover {
    border-color: var(--brand-text);
  }
  .color-control {
    min-height: 2.55rem;
    display: flex;
    align-items: center;
    gap: 0.55rem;
    border: 1px solid var(--input-border);
    border-radius: 0.6rem;
    background: var(--input-bg);
    padding-block: 0.28rem;
    padding-inline: 0.3rem 0.55rem;
  }
  .color-control input {
    width: 2.25rem;
    min-height: 1.9rem;
    border: 0;
    border-radius: 0.4rem;
    padding: 0;
    overflow: hidden;
  }
  .color-control output {
    color: var(--text-secondary);
    font-size: 0.72rem;
    font-variant-numeric: tabular-nums;
    font-weight: 700;
  }
  .section-heading {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 1rem;
    margin: 0 0 0.7rem;
  }
  .section-heading h2 {
    margin: 0;
    font-size: 1rem;
  }
  .category-list {
    display: grid;
    gap: 0.65rem;
  }
  .category-card {
    border: 1px solid var(--line);
    border-radius: 0.9rem;
    background: var(--cream);
    box-shadow: 0 2px 10px var(--shadow-soft);
    overflow: hidden;
    transition:
      border-color 150ms ease,
      box-shadow 150ms ease;
  }
  .category-card:hover,
  .category-card[open] {
    border-color: color-mix(in srgb, var(--brand-text) 35%, var(--line));
    box-shadow: 0 6px 20px var(--shadow-soft);
  }
  .category-card > summary {
    min-height: 4.65rem;
    display: flex;
    align-items: center;
    gap: 0.9rem;
    padding: 0.8rem 1rem;
    cursor: pointer;
    list-style: none;
    user-select: none;
  }
  .category-card > summary::-webkit-details-marker,
  .danger-disclosure > summary::-webkit-details-marker {
    display: none;
  }
  .category-summary {
    min-width: 0;
    display: grid;
    flex: 1;
    gap: 0.25rem;
  }
  .category-name {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    font-size: 0.95rem;
    font-weight: 650;
  }
  .category-meta {
    display: flex;
    align-items: center;
    gap: 0.38rem;
    color: var(--ink-muted);
    font-size: 0.72rem;
  }
  .system-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.22rem;
    border-radius: 999px;
    background: var(--badge-bg);
    color: var(--badge-text);
    padding: 0.2rem 0.42rem;
    font-size: 0.62rem;
    font-weight: 650;
  }
  .edit-affordance {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    border-radius: 0.5rem;
    color: var(--text-secondary);
    font-size: 0.75rem;
    font-weight: 600;
  }
  .edit-affordance :global(svg:last-child) {
    margin-inline-start: 0.2rem;
    transition: transform 150ms ease;
  }
  .category-card[open] .edit-affordance :global(svg:last-child) {
    transform: rotate(180deg);
  }
  .editor {
    border-top: 1px solid var(--line);
    background: color-mix(in srgb, var(--surface-muted) 34%, var(--cream));
    padding: 1rem;
  }
  .editor-footer {
    display: flex;
    justify-content: flex-end;
    border-top: 1px solid var(--line);
    margin-top: 1rem;
    padding-top: 0.8rem;
  }
  .system-note {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    color: var(--ink-muted);
    margin: 0;
    font-size: 0.75rem;
  }
  .danger-disclosure {
    width: 100%;
  }
  .danger-disclosure > summary {
    width: max-content;
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin-inline-start: auto;
    color: var(--danger);
    cursor: pointer;
    font-size: 0.73rem;
    font-weight: 600;
    list-style: none;
  }
  .danger-content {
    display: flex;
    align-items: end;
    justify-content: space-between;
    gap: 1.5rem;
    border: 1px solid color-mix(in srgb, var(--danger) 22%, var(--line));
    border-radius: 0.7rem;
    background: var(--danger-soft);
    margin-top: 0.7rem;
    padding: 0.8rem;
  }
  .danger-content strong {
    color: var(--danger);
    font-size: 0.8rem;
  }
  .danger-content p {
    margin-top: 0.2rem;
    font-size: 0.72rem;
  }
  .danger-content form {
    display: flex;
    align-items: end;
    gap: 0.55rem;
  }
  .danger-content select {
    min-width: 150px;
  }
  .delete-button {
    min-height: 2.55rem;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    border-radius: 0.6rem;
    background: var(--danger);
    color: var(--on-danger);
    padding: 0.55rem 0.75rem;
    white-space: nowrap;
  }
  .empty-state {
    display: grid;
    justify-items: center;
    gap: 0.5rem;
    border: 1px dashed var(--input-border);
    border-radius: 1rem;
    color: var(--brand-text);
    padding: 3rem 1rem;
    text-align: center;
  }
  .empty-state h2 {
    color: var(--text);
    margin: 0.25rem 0 0;
    font-size: 1rem;
  }
  .empty-state .primary-button {
    margin-top: 0.5rem;
  }
  @media (max-width: 900px) {
    .create-form,
    .edit-form {
      grid-template-columns: 1.4fr 1fr;
    }
    .icon-field {
      grid-column: 1 / -1;
    }
    .create-submit,
    .save-button {
      grid-column: 1 / -1;
      justify-self: end;
    }
  }
  @media (max-width: 680px) {
    .page-heading {
      align-items: stretch;
      flex-direction: column;
      gap: 1rem;
    }
    .heading-actions {
      justify-content: space-between;
    }
    .create-form,
    .edit-form {
      grid-template-columns: 1fr 1fr;
    }
    .name-field {
      grid-column: 1 / -1;
    }
    .create-submit,
    .save-button {
      width: 100%;
    }
    .category-card > summary {
      gap: 0.7rem;
      padding-inline: 0.8rem;
    }
    .edit-affordance {
      font-size: 0;
      gap: 0.15rem;
    }
    .category-meta span:nth-child(n + 4) {
      display: none;
    }
    .danger-content,
    .danger-content form {
      align-items: stretch;
      flex-direction: column;
    }
    .danger-content select,
    .delete-button {
      width: 100%;
    }
  }
  @media (max-width: 430px) {
    .overview {
      gap: 0.8rem;
    }
    .heading-actions {
      gap: 0.6rem;
    }
    .create-form,
    .edit-form {
      grid-template-columns: 1fr;
    }
    .name-field {
      grid-column: auto;
    }
    .category-meta span:nth-child(n + 2) {
      display: none;
    }
    .marker-preview {
      width: 2.5rem;
      height: 2.5rem;
    }
  }
</style>
