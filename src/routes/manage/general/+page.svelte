<script lang="ts">
  import { enhance } from '$app/forms';
  import Check from '@lucide/svelte/icons/check';
  import Globe2 from '@lucide/svelte/icons/globe-2';
  import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import LanguagePicker from '#lib/components/LanguagePicker.svelte';
  import { useI18n } from '#lib/i18n/context.js';

  const { t } = useI18n();
  let { data, form } = $props();
  // svelte-ignore state_referenced_locally
  let authMode = $state(data.authMode);
  const mismatch = $derived(t('general.originMismatch').split('{origin}'));
</script>

<svelte:head><title>{t('general.title')} · MapMe</title></svelte:head>

<div class="heading">
  <h1>{t('general.title')}</h1>
</div>

<section class="card language-card">
  <LanguagePicker />
  <p>{t('language.hint')}</p>
</section>

<form method="POST" use:enhance>
  <section class="card">
    <div class="section-heading">
      <Globe2 size={21} />
      <div>
        <h2>{t('access.publicAddress')}</h2>
        <p>{t('general.addressHint')}</p>
      </div>
    </div>
    <label for="origin">{t('general.url')}</label>
    <input id="origin" name="origin" type="url" required value={data.origin} dir="ltr" />
    {#if data.currentOrigin !== data.origin}
      <p class="notice">
        {mismatch[0]}<code dir="ltr">{data.currentOrigin}</code>{mismatch[1]}
      </p>
    {/if}
  </section>

  <section class="card">
    <div class="section-heading">
      <ShieldCheck size={21} />
      <div>
        <h2 id="access-heading">{t('access.protection')}</h2>
      </div>
    </div>
    <div class="choices" role="radiogroup" aria-labelledby="access-heading">
      <label class:chosen={authMode === 'password'}>
        <input type="radio" name="authMode" value="password" bind:group={authMode} />
        <span>
          <strong>{t('access.password')}</strong><small>{t('general.passwordHint')}</small>
        </span>
      </label>
      <label class:chosen={authMode === 'none'}>
        <input type="radio" name="authMode" value="none" bind:group={authMode} />
        <span><strong>{t('access.none')}</strong><small>{t('general.noneHint')}</small></span>
      </label>
      <label class:chosen={authMode === 'proxy'}>
        <input type="radio" name="authMode" value="proxy" bind:group={authMode} />
        <span><strong>{t('access.proxy')}</strong><small>{t('general.proxyHint')}</small></span>
      </label>
    </div>

    {#if authMode === 'password'}
      <div class="two-column">
        <div>
          <label for="password"><LockKeyhole size={15} /> {t('general.newPassword')}</label>
          <input
            id="password"
            name="password"
            type="password"
            minlength="8"
            maxlength="1024"
            autocomplete="new-password"
            aria-describedby="password-note"
          />
        </div>
        <div>
          <label for="passwordConfirm">{t('general.confirmNewPassword')}</label>
          <input
            id="passwordConfirm"
            name="passwordConfirm"
            type="password"
            minlength="8"
            maxlength="1024"
            autocomplete="new-password"
            aria-describedby="password-note"
          />
        </div>
      </div>
      <small class="field-note" id="password-note"> {t('general.keepPassword')}</small>
    {:else if authMode === 'proxy'}
      <div class="two-column">
        <div>
          <label for="proxyHeader">{t('access.identityHeader')}</label>
          <input id="proxyHeader" name="proxyHeader" required value={data.proxyHeader} dir="ltr" />
        </div>
        <div>
          <label for="proxyTrustedCidrs">{t('access.trustedNetworks')}</label>
          <input
            id="proxyTrustedCidrs"
            name="proxyTrustedCidrs"
            required
            value={data.proxyTrustedCidrs}
            placeholder="172.18.0.0/16"
            dir="ltr"
          />
        </div>
      </div>
    {/if}
  </section>

  <div role="status">
    {#if form?.message}
      <p class:success={form.success} class="message">{form.message}</p>
    {/if}
  </div>
  <button type="submit"><Check size={17} /> {t('general.save')}</button>
</form>

<style>
  .heading {
    margin-bottom: 1.5rem;
  }
  h1 {
    margin: 0;
  }
  .section-heading p {
    margin: 0;
    color: var(--text-secondary);
  }
  form {
    display: grid;
    gap: 1rem;
    max-width: 48rem;
  }
  .card {
    padding: 1.25rem;
    border: 1px solid var(--line);
    border-radius: 1rem;
    background: var(--cream);
  }
  .language-card {
    max-width: 48rem;
    margin-bottom: 1rem;
  }
  .language-card p {
    margin: 0.6rem 0 0;
    color: var(--text-secondary);
    font-size: 0.82rem;
  }
  .section-heading {
    display: flex;
    gap: 0.7rem;
    color: var(--brand-text);
    margin-bottom: 1.1rem;
  }
  .section-heading h2 {
    margin: 0 0 0.2rem;
    color: var(--text);
    font-size: 1.05rem;
  }
  .section-heading p {
    font-size: 0.85rem;
  }
  label:not(.choices label) {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    margin-bottom: 0.4rem;
    font-size: 0.82rem;
    font-weight: 600;
  }
  input[type='url'],
  input[type='password'],
  input:not([type]) {
    width: 100%;
    min-height: 2.7rem;
    padding: 0.65rem 0.75rem;
    border: 1px solid var(--input-border);
    border-radius: 0.65rem;
    background: var(--input-bg);
  }
  input:focus {
    outline: 2px solid var(--brand-text);
    border-color: var(--brand-text);
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.6rem;
  }
  .choices label {
    display: flex;
    gap: 0.55rem;
    padding: 0.8rem;
    border: 1px solid var(--line);
    border-radius: 0.75rem;
    background: var(--surface-raised);
    cursor: pointer;
  }
  .choices label.chosen {
    border-color: var(--brand-text);
    background: var(--surface-selected);
  }
  .choices input {
    margin-top: 0.2rem;
  }
  .choices span {
    display: grid;
    gap: 0.2rem;
  }
  .choices small,
  .field-note {
    color: var(--text-secondary);
    line-height: 1.35;
  }
  .two-column {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.8rem;
    margin-top: 1rem;
  }
  .field-note {
    display: block;
    margin-top: 0.5rem;
  }
  .notice {
    margin: 0.65rem 0 0;
    padding: 0.65rem;
    border-radius: 0.6rem;
    background: var(--warning-bg);
    color: var(--warning-text);
    font-size: 0.82rem;
  }
  code {
    overflow-wrap: anywhere;
  }
  button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.4rem;
    width: fit-content;
    min-height: 2.75rem;
    padding: 0 1.1rem;
    border: 0;
    border-radius: 0.7rem;
    background: var(--accent-bg);
    color: var(--accent-text);
    font-weight: 650;
  }
  .message {
    margin: 0;
    color: var(--danger);
    font-weight: 700;
  }
  .message.success {
    color: var(--success-text);
  }
  @media (max-width: 650px) {
    .choices,
    .two-column {
      grid-template-columns: 1fr;
    }
  }
</style>
