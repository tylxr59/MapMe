<script lang="ts">
  import { enhance, type SubmitFunction } from '$app/forms';
  import { useI18n } from '#lib/i18n/context.js';
  import AlertTriangle from '@lucide/svelte/icons/alert-triangle';
  import CheckCircle2 from '@lucide/svelte/icons/check-circle-2';
  import ChevronDown from '@lucide/svelte/icons/chevron-down';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
  import Plus from '@lucide/svelte/icons/plus';
  import Save from '@lucide/svelte/icons/save';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';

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
  const placeLabel = (count: number) => t('common.places', { count });
  const totalPlaces = () =>
    data.lists.reduce(
      (total: number, list: (typeof data.lists)[number]) => total + (list.placeCount ?? 0),
      0
    );
</script>

<svelte:head><title>{t('common.lists')} · MapMe</title></svelte:head>

<div class="page-heading">
  <h1>{t('common.lists')}</h1>
  <div class="heading-actions">
    <div class="overview" role="group" aria-label={t('lists.overview')}>
      <div>
        <strong>{number(data.lists.length)}</strong><span>
          {t('lists.countLabel', { count: data.lists.length })}
        </span>
      </div>
      <div>
        <strong>{number(totalPlaces())}</strong><span>
          {t('categories.placesLabel', { count: totalPlaces() })}
        </span>
      </div>
    </div>
    <button
      class="primary-button"
      type="button"
      aria-expanded={showCreate}
      aria-controls="new-list"
      onclick={() => (showCreate = !showCreate)}
    >
      {#if showCreate}<X size={17} /> {t('common.close')}{:else}<Plus size={17} />
        {t('lists.add')}{/if}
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
  <section class="create-card" id="new-list" aria-label={t('lists.add')}>
    <div class="list-symbol"><ListChecks size={21} /></div>
    <form method="POST" action="?/save" use:enhance class="create-form">
      <label>
        <span>{t('common.name')}</span>
        <input
          name="name"
          required
          maxlength="80"
          placeholder={t('lists.namePlaceholder')}
          dir="auto"
        />
      </label>
      <button type="submit" class="primary-button"><Plus size={17} /> {t('lists.add')}</button>
    </form>
  </section>
{/if}

<div class="section-heading"><h2 id="lists-heading">{t('lists.yours')}</h2></div>

<section class="list-grid" aria-labelledby="lists-heading">
  {#each data.lists as list (list.id)}
    <details class="list-card">
      <summary>
        <span class="list-symbol"><ListChecks size={19} /></span>
        <span class="list-summary">
          <span class="list-name">
            <bdi>{list.name}</bdi>
            {#if list.isSystem}
              <span class="system-badge"><LockKeyhole size={11} /> {t('common.default')}</span>
            {/if}
          </span>
          <span class="list-meta">{placeLabel(list.placeCount ?? 0)}</span>
        </span>
        <span class="edit-affordance">{t('common.edit')} <ChevronDown size={16} /></span>
      </summary>

      <div class="editor">
        <form method="POST" action="?/save" use:enhance class="edit-form">
          <input type="hidden" name="id" value={list.id} />
          <input type="hidden" name="sortOrder" value={list.sortOrder} />
          <label>
            <span>{t('common.name')}</span>
            <input name="name" value={list.name} required maxlength="80" dir="auto" />
          </label>
          <button type="submit" class="primary-button">
            <Save size={16} />
            {t('common.saveChanges')}
          </button>
        </form>

        <div class="editor-footer">
          {#if list.isSystem}
            <p class="system-note">
              <LockKeyhole size={15} />
              {t('lists.systemNote')}
            </p>
          {:else}
            <details class="danger-disclosure">
              <summary><Trash2 size={15} /> {t('lists.delete')}</summary>
              <div class="danger-content">
                <p>{t('lists.moveNote', { count: list.placeCount ?? 0 })}</p>
                <form method="POST" action="?/delete" use:enhance={focusNotice}>
                  <input type="hidden" name="id" value={list.id} />
                  <label>
                    <span>{t('lists.moveTo')}</span>
                    <select name="replacementId" required>
                      {#each data.lists.filter((item) => item.id !== list.id) as replacement (replacement.id)}
                        <option value={replacement.id}>{replacement.name}</option>
                      {/each}
                    </select>
                  </label>
                  <button type="submit" class="delete-button">
                    <Trash2 size={15} />
                    {t('categories.deleteNamed', { name: list.name })}
                  </button>
                </form>
              </div>
            </details>
          {/if}
        </div>
      </div>
    </details>
  {/each}
</section>

<style>
  .page-heading,
  .heading-actions,
  .overview,
  .create-card,
  .create-form,
  summary,
  .list-name,
  .edit-form,
  .system-note,
  .danger-content form,
  .notice {
    display: flex;
    align-items: center;
  }
  .page-heading {
    justify-content: space-between;
    gap: 2rem;
    margin-bottom: 1.5rem;
  }
  h1 {
    margin: 0;
    font-size: clamp(1.7rem, 3vw, 2.15rem);
    letter-spacing: -0.035em;
  }
  .heading-actions {
    gap: 1.25rem;
  }
  .overview {
    gap: 1.2rem;
  }
  .overview div {
    display: grid;
    gap: 0.05rem;
  }
  .overview strong {
    line-height: 1;
  }
  .overview span,
  label span {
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
    padding: 0.6rem 0.85rem;
    background: var(--accent-bg);
    color: var(--accent-text);
    white-space: nowrap;
  }
  .notice {
    gap: 0.55rem;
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
    gap: 0.85rem;
    border: 1px solid color-mix(in srgb, var(--brand-text) 38%, var(--line));
    border-radius: 1rem;
    margin-bottom: 1.5rem;
    padding: 1rem;
    background: var(--cream);
    box-shadow: 0 8px 28px var(--shadow-soft);
  }
  .create-form,
  .edit-form {
    flex: 1;
    gap: 0.75rem;
  }
  label {
    flex: 1;
    display: grid;
    gap: 0.3rem;
  }
  input,
  select {
    width: 100%;
    border: 1px solid var(--input-border);
    border-radius: 0.58rem;
    padding: 0.65rem 0.7rem;
    background: var(--input-bg);
    color: var(--text);
  }
  .section-heading {
    margin: 1.5rem 0 0.65rem;
  }
  .section-heading h2 {
    margin: 0;
    font-size: 1rem;
  }
  .list-grid {
    display: grid;
    gap: 0.7rem;
  }
  .list-card {
    border: 1px solid var(--line);
    border-radius: 0.9rem;
    overflow: hidden;
    background: var(--cream);
  }
  .list-card > summary {
    gap: 0.8rem;
    min-height: 4.5rem;
    padding: 0.8rem 1rem;
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  .list-symbol {
    width: 2.65rem;
    height: 2.65rem;
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    border-radius: 50%;
    background: var(--surface-selected);
    color: var(--brand-text);
  }
  .list-summary {
    min-width: 0;
    flex: 1;
    display: grid;
    gap: 0.2rem;
  }
  .list-name {
    gap: 0.4rem;
    font-weight: 650;
  }
  .list-meta {
    color: var(--ink-muted);
    font-size: 0.75rem;
  }
  .system-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    border-radius: 999px;
    padding: 0.2rem 0.4rem;
    background: var(--surface-muted);
    color: var(--text-secondary);
    font-size: 0.65rem;
  }
  .edit-affordance {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    color: var(--brand-text);
    font-size: 0.75rem;
    font-weight: 600;
  }
  .editor {
    border-top: 1px solid var(--line);
    padding: 1rem;
    background: var(--surface-muted);
  }
  .editor-footer {
    margin-top: 0.9rem;
  }
  .system-note {
    gap: 0.4rem;
    margin: 0;
    color: var(--ink-muted);
    font-size: 0.78rem;
  }
  .danger-disclosure > summary {
    gap: 0.35rem;
    color: var(--danger-text);
    cursor: pointer;
    font-size: 0.78rem;
    font-weight: 600;
  }
  .danger-content {
    margin-top: 0.75rem;
    border: 1px solid var(--danger-border);
    border-radius: 0.7rem;
    padding: 0.8rem;
    background: var(--danger-bg);
  }
  .danger-content p {
    margin: 0 0 0.75rem;
    color: var(--danger-text);
    font-size: 0.78rem;
  }
  .danger-content form {
    gap: 0.65rem;
  }
  .delete-button {
    min-height: 2.55rem;
    border-radius: 0.6rem;
    padding: 0.6rem 0.8rem;
    background: var(--danger);
    color: var(--on-danger);
  }
  @media (max-width: 650px) {
    .page-heading,
    .create-card,
    .create-form,
    .edit-form,
    .danger-content form {
      align-items: stretch;
      flex-direction: column;
    }
    .page-heading {
      gap: 1rem;
    }
    .heading-actions {
      justify-content: space-between;
    }
    .edit-affordance {
      font-size: 0;
    }
  }
</style>
