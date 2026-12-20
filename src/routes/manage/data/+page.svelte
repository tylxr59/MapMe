<script lang="ts">
  import { refreshAll } from '$app/navigation';
  import ArchiveArrowUp from '@lucide/svelte/icons/archive-arrow-up';
  import DatabaseBackup from '@lucide/svelte/icons/database-backup';
  import Download from '@lucide/svelte/icons/download';
  import FileJson from '@lucide/svelte/icons/file-json';
  import FileSpreadsheet from '@lucide/svelte/icons/file-spreadsheet';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Upload from '@lucide/svelte/icons/upload';
  import { focusOnMount } from '#lib/focus.js';
  import { requestErrorMessage } from '#lib/request-error.js';
  import { SvelteSet } from 'svelte/reactivity';
  import type { BackupManifest, ImportPreview } from '#lib/types/index.js';

  import { useI18n } from '#lib/i18n/context.js';

  const { t, number, date } = useI18n();
  const dateTime = { dateStyle: 'medium', timeStyle: 'short' } as const;
  let { data } = $props();
  let importFile: HTMLInputElement;
  let restoreFile: HTMLInputElement;
  let preview = $state<ImportPreview | null>(null);
  const included = new SvelteSet<number>();
  const copies = new SvelteSet<number>();
  let importMessage = $state('');
  let importBusy = $state(false);
  let createBackupButton: HTMLButtonElement;
  let backupBusy = $state(false);
  let backupMessage = $state('');
  let restoreInspection = $state<{
    token: string;
    manifest: BackupManifest;
    expiresAt: string;
  } | null>(null);
  let restoreMessage = $state('');
  let restoreBusy = $state(false);

  async function readApiResponse<T extends { error?: string }>(
    response: Response,
    fallbackMessage: string
  ): Promise<T> {
    const body = await response.text();
    let result: T;
    try {
      result = JSON.parse(body) as T;
    } catch {
      if (!response.ok) throw new Error(body.trim() || fallbackMessage);
      throw new Error(fallbackMessage);
    }
    if (!response.ok) throw new Error(result.error ?? fallbackMessage);
    return result;
  }

  async function previewImport() {
    const file = importFile.files?.[0];
    if (!file) return;
    importBusy = true;
    importMessage = '';
    try {
      const body = new FormData();
      body.set('file', file);
      const response = await fetch('/api/imports/preview', { method: 'POST', body });
      const result = await readApiResponse<{ preview: ImportPreview; error?: string }>(
        response,
        t('data.previewFailed')
      );
      preview = result.preview;
      included.clear();
      for (const record of preview!.records) {
        if (record.valid && !record.duplicateOf) included.add(record.index);
      }
      copies.clear();
    } catch (error) {
      importMessage = requestErrorMessage(error, t('data.previewFailed'));
    } finally {
      importBusy = false;
    }
  }

  function toggleSet(set: SvelteSet<number>, index: number, checked: boolean) {
    if (checked) set.add(index);
    else set.delete(index);
  }

  async function commitImport() {
    if (!preview) return;
    importBusy = true;
    try {
      const response = await fetch(`/api/imports/${preview.token}/commit`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ include: [...included], copyDuplicates: [...copies] })
      });
      const result = await readApiResponse<{
        imported: number;
        skipped: number;
        error?: string;
      }>(response, t('data.importFailed'));
      importMessage = t('data.imported', {
        count: result.imported,
        skipped: result.skipped
      });
      preview = null;
      importFile.value = '';
    } catch (error) {
      importMessage = requestErrorMessage(error, t('data.importFailed'));
    } finally {
      importBusy = false;
    }
  }

  async function createBackup() {
    backupBusy = true;
    backupMessage = '';
    try {
      const response = await fetch('/api/backups', { method: 'POST' });
      const result = await readApiResponse<{
        backup: { filename: string };
        error?: string;
      }>(response, t('data.backupFailed'));
      backupMessage = t('data.backupCreated', { name: result.backup.filename });
      await refreshAll();
    } catch (error) {
      backupMessage = requestErrorMessage(error, t('data.backupFailed'));
    } finally {
      backupBusy = false;
    }
  }

  async function deleteBackup(id: string) {
    if (!confirm(t('data.confirmDeleteBackup', { name: id }))) return;
    const response = await fetch(`/api/backups/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    }).catch(() => null);
    if (!response?.ok) {
      backupMessage = t('data.backupDeleteFailed');
      return;
    }
    await refreshAll();
    backupMessage = t('data.backupDeleted', { name: id });
    // The button that had focus disappears with its backup.
    createBackupButton.focus();
  }

  async function inspectRestore() {
    const file = restoreFile.files?.[0];
    if (!file) return;
    restoreBusy = true;
    restoreMessage = '';
    try {
      const body = new FormData();
      body.set('file', file);
      const response = await fetch('/api/restore/inspect', { method: 'POST', body });
      const result = await readApiResponse<{
        inspection: {
          token: string;
          manifest: BackupManifest;
          expiresAt: string;
        };
        error?: string;
      }>(response, t('data.inspectFailed'));
      restoreInspection = result.inspection;
    } catch (error) {
      restoreMessage = requestErrorMessage(error, t('data.inspectFailed'));
    } finally {
      restoreBusy = false;
    }
  }

  async function confirmRestore() {
    if (!restoreInspection) return;
    restoreBusy = true;
    try {
      const response = await fetch(`/api/restore/${restoreInspection.token}/confirm`, {
        method: 'POST'
      });
      const result = await readApiResponse<{
        rollbackBackup: string;
        error?: string;
      }>(response, t('data.stageFailed'));
      restoreMessage = t('data.staged', { name: result.rollbackBackup });
      restoreInspection = null;
    } catch (error) {
      restoreMessage = requestErrorMessage(error, t('data.stageFailed'));
    } finally {
      restoreBusy = false;
    }
  }
</script>

<svelte:head><title>{t('data.title')} · MapMe</title></svelte:head>
<div class="heading">
  <h1>{t('data.title')}</h1>
</div>

{#if data.authMode === 'none'}
  <div class="warning">
    {t('data.noAuth')}
  </div>
{/if}

<div class="section-grid">
  <section class="card">
    <FileJson size={22} />
    <h2>GeoJSON</h2>
    <p>{t('data.geojsonHint')}</p>
    <a href="/api/exports/places.geojson"><Download size={16} /> {t('data.exportGeojson')}</a>
  </section>
  <section class="card">
    <FileSpreadsheet size={22} />
    <h2>CSV</h2>
    <p>{t('data.csvHint')}</p>
    <a href="/api/exports/places.csv"><Download size={16} /> {t('data.exportCsv')}</a>
  </section>
</div>

<section class="card wide">
  <Upload size={22} />
  <h2>{t('data.import')}</h2>
  <p>
    {t('data.importHint')}
  </p>
  <div class="controls">
    <input
      bind:this={importFile}
      type="file"
      aria-label={t('data.importFile')}
      accept=".geojson,.json,.csv,.kml,.gpx"
    />
    <button type="button" onclick={previewImport} disabled={importBusy} aria-busy={importBusy}>
      {#if importBusy}<LoaderCircle class="spin" size={16} />{/if}
      {t('data.previewImport')}
    </button>
  </div>
  <small>{t('data.importLimit', { size: data.importMaxSizeMb, records: 10_000 })}</small>
  <div role="status">
    {#if importMessage}<p class="message">{importMessage}</p>{/if}
  </div>
  {#if preview}
    <div class="preview-summary" tabindex="-1" use:focusOnMount>
      <strong>{t('data.records', { count: preview.total })}</strong>
      <span>{t('data.valid', { count: preview.valid })}</span>
      <span>{t('data.invalid', { count: preview.invalid })}</span>
      <span>{t('data.duplicates', { count: preview.duplicates })}</span>
    </div>
    <ul role="list" class="preview-table" aria-label={t('data.previewImport')}>
      {#each preview.records as record (record.index)}
        {@const name = record.place?.name ?? record.sourceLabel}
        <li class:invalid={!record.valid} class:duplicate={Boolean(record.duplicateOf)}>
          <label class="record">
            <input
              type="checkbox"
              disabled={!record.valid}
              checked={included.has(record.index)}
              onchange={(event) => toggleSet(included, record.index, event.currentTarget.checked)}
            />
            <span>
              <strong dir="auto">{name}</strong><small>
                {record.errors[0] ??
                  record.duplicateOf?.reason ??
                  record.warnings[0] ??
                  t('data.ready')}
              </small>
            </span>
          </label>
          {#if record.duplicateOf}
            <label class="copy">
              <input
                type="checkbox"
                aria-label={t('data.importCopyOf', { name })}
                checked={copies.has(record.index)}
                onchange={(event) => {
                  toggleSet(copies, record.index, event.currentTarget.checked);
                  if (event.currentTarget.checked) included.add(record.index);
                }}
              />
              {t('data.importCopy')}
            </label>
          {/if}
        </li>
      {/each}
    </ul>
    <button
      type="button"
      class="commit"
      onclick={commitImport}
      disabled={importBusy || !included.size}
    >
      {t('data.importSelected', { count: included.size })}
    </button>
  {/if}
</section>

<section class="card wide">
  <DatabaseBackup size={22} />
  <h2>{t('data.backups')}</h2>
  <p>{t('data.backupsHint')}</p>
  <button
    bind:this={createBackupButton}
    type="button"
    onclick={createBackup}
    disabled={backupBusy}
    aria-busy={backupBusy}
  >
    {#if backupBusy}<LoaderCircle class="spin" size={16} />{/if}
    {t('data.createBackup')}
  </button>
  <div role="status">
    {#if backupMessage}<p class="message">{backupMessage}</p>{/if}
  </div>
  <ul role="list" class="backup-list">
    {#each data.backups as backup (backup.id)}
      <li>
        <span>
          <strong><bdi dir="ltr">{backup.filename}</bdi></strong><small>
            <bdi>
              {number(backup.size / 1024 / 1024, {
                minimumFractionDigits: 1,
                maximumFractionDigits: 1
              })} MiB
            </bdi>
            · {date(backup.createdAt, dateTime)}
          </small>
        </span>
        <a
          href={`/api/backups/${encodeURIComponent(backup.id)}`}
          aria-label={t('details.downloadFile', { name: backup.filename })}
        >
          <Download size={16} />
        </a>
        <button
          type="button"
          onclick={() => deleteBackup(backup.id)}
          aria-label={t('details.deleteFile', { name: backup.filename })}
        >
          <Trash2 size={16} />
        </button>
      </li>
    {/each}
  </ul>
</section>

<section class="card wide danger-zone">
  <ArchiveArrowUp size={22} />
  <h2>{t('data.restore')}</h2>
  <p>
    {t('data.restoreHint')}
  </p>
  <div class="controls">
    <input
      bind:this={restoreFile}
      type="file"
      aria-label={t('data.backupFile')}
      accept=".zip,application/zip"
    />
    <button type="button" onclick={inspectRestore} disabled={restoreBusy} aria-busy={restoreBusy}>
      {t('data.inspect')}
    </button>
  </div>
  <small>{t('data.restoreLimit', { size: data.restoreMaxSizeMb })}</small>
  {#if restoreInspection}
    <div class="restore-confirm" tabindex="-1" use:focusOnMount>
      <strong>{t('data.validBackup')}</strong>
      <span>
        {t('data.backupSummary', {
          date: date(restoreInspection.manifest.createdAt, dateTime),
          schema: restoreInspection.manifest.schemaVersion,
          count: restoreInspection.manifest.attachmentCount
        })}
      </span>
      <button type="button" onclick={confirmRestore} disabled={restoreBusy}>
        {t('data.stage')}
      </button>
    </div>
  {/if}
  <div role="status">
    {#if restoreMessage}<p class="message">{restoreMessage}</p>{/if}
  </div>
</section>

<style>
  .heading {
    margin-bottom: 1.5rem;
  }
  .warning {
    margin-bottom: 1rem;
    border: 1px solid var(--warning-border);
    border-radius: 0.65rem;
    background: var(--warning-bg);
    color: var(--warning-text);
    padding: 0.75rem;
    font-size: 0.82rem;
  }
  .section-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
    margin-bottom: 1rem;
  }
  .section-grid .card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }
  .section-grid .card a {
    margin-top: auto;
  }
  .card {
    border: 1px solid var(--line);
    border-radius: 0.85rem;
    background: var(--cream);
    padding: 1.25rem;
  }
  .card > :global(svg) {
    color: var(--brand-text);
  }
  .card h2 {
    margin: 0.45rem 0 0.25rem;
    font-size: 1rem;
  }
  .card p {
    color: var(--ink-muted);
    font-size: 0.84rem;
    line-height: 1.45;
  }
  .card a,
  .card button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    border: 0;
    border-radius: 0.5rem;
    background: var(--accent-bg);
    color: var(--accent-text);
    padding: 0.58rem 0.7rem;
    text-decoration: none;
    font-weight: 600;
    font-size: 0.78rem;
  }
  .wide {
    margin-bottom: 1rem;
  }
  .controls {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    flex-wrap: wrap;
  }
  .controls input {
    flex: 1;
    min-width: min(15rem, 100%);
    max-width: 100%;
    border: 1px solid var(--input-border);
    border-radius: 0.5rem;
    padding: 0.25rem;
    background: var(--input-bg);
    color: var(--text-secondary);
    font-size: 0.82rem;
  }
  .controls input::file-selector-button {
    margin-inline-end: 0.65rem;
    padding: 0.38rem 0.7rem;
    border: 0;
    border-radius: var(--radius-xs);
    background: var(--surface-muted);
    color: var(--text);
    font: inherit;
    font-weight: 560;
    cursor: pointer;
  }
  .controls input:hover::file-selector-button {
    background: var(--brand-soft);
    color: var(--brand-text);
  }
  small {
    color: var(--ink-muted);
  }
  .message {
    border-radius: 0.5rem;
    background: var(--success-bg);
    padding: 0.65rem;
    color: var(--success-text) !important;
  }
  .preview-summary {
    display: flex;
    gap: 0.8rem;
    flex-wrap: wrap;
    margin: 1rem 0 0.5rem;
    font-size: 0.78rem;
  }
  .preview-table,
  .backup-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .preview-table {
    max-height: 24rem;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: 0.6rem;
  }
  .preview-table > li {
    display: flex;
    gap: 0.6rem;
    align-items: center;
    padding: 0.55rem;
    border-bottom: 1px solid var(--line);
    font-size: 0.78rem;
  }
  .record {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 0.6rem;
    align-items: center;
  }
  .preview-table li.invalid {
    background: var(--danger-bg);
  }
  .preview-table li.duplicate {
    background: var(--warning-bg);
  }
  .preview-table span {
    flex: 1;
    display: grid;
  }
  .preview-table .copy {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .commit {
    margin-top: 0.7rem;
  }
  .backup-list {
    margin-top: 0.7rem;
  }
  .backup-list > li {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.55rem 0;
    border-top: 1px solid var(--line);
  }
  .backup-list span {
    flex: 1;
    display: grid;
    min-width: 0;
  }
  .backup-list strong {
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .backup-list a,
  .backup-list button {
    width: 2rem;
    height: 2rem;
    justify-content: center;
    padding: 0;
  }
  .backup-list button {
    background: var(--danger-soft);
    color: var(--danger);
  }
  .danger-zone {
    border-color: var(--danger);
  }
  .restore-confirm {
    display: grid;
    gap: 0.35rem;
    margin-top: 0.8rem;
    border: 1px solid var(--danger);
    border-radius: 0.6rem;
    padding: 0.7rem;
  }
  .restore-confirm button {
    justify-self: start;
    background: var(--danger);
    color: var(--on-danger);
  }
  :global(.spin) {
    animation: spin 1s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  @media (max-width: 650px) {
    .section-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
