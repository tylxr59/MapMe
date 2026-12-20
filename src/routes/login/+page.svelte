<script lang="ts">
  import { enhance } from '$app/forms';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
  import AtlasPanel from '#lib/components/brand/AtlasPanel.svelte';
  import LanguagePicker from '#lib/components/LanguagePicker.svelte';
  import { useI18n } from '#lib/i18n/context.js';

  const { t } = useI18n();
  let { form } = $props();
  let submitting = $state(false);
</script>

<svelte:head><title>{t('login.title')} · MapMe</title></svelte:head>

<main class="auth-shell">
  <AtlasPanel />
  <section class="auth-form">
    <div class="inner">
      <span class="eyebrow">{t('login.eyebrow')}</span>
      <h1>{t('login.heading')}</h1>
      <p>{t('login.intro')}</p>
      <form
        method="POST"
        use:enhance={() => {
          submitting = true;
          return async ({ update }) => {
            await update();
            submitting = false;
          };
        }}
      >
        <label for="password">{t('login.password')}</label>
        <div class="password-field" class:invalid={Boolean(form?.message)}>
          <LockKeyhole size={18} />
          <input
            id="password"
            name="password"
            type="password"
            required
            autocomplete="current-password"
            aria-invalid={form?.message ? 'true' : undefined}
            aria-describedby={form?.message ? 'login-error' : undefined}
          />
        </div>
        {#if form?.message}<p class="error" id="login-error" role="alert">{form.message}</p>{/if}
        <button type="submit" disabled={submitting}>
          {t('login.submit')}
          {#if submitting}<LoaderCircle class="spin" size={18} />{:else}<ArrowRight
              class="mirror-rtl"
              size={18}
            />{/if}
        </button>
      </form>
      <div class="language-choice"><LanguagePicker /></div>
    </div>
  </section>
</main>

<style>
  .auth-shell {
    min-height: 100dvh;
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(22rem, 1fr);
    background: var(--cream);
  }
  .auth-form {
    display: grid;
    place-items: center;
    padding: 2rem 1.5rem;
  }
  .inner {
    width: min(100%, 24rem);
    animation: rise 480ms var(--ease-out) both;
  }
  .eyebrow {
    color: var(--brand-text);
    font-size: 0.72rem;
    font-weight: 650;
    letter-spacing: 0.1em;
    text-transform: uppercase;
  }
  h1 {
    margin: 0.5rem 0 0.6rem;
    font-size: 2.3rem;
    font-weight: 680;
    letter-spacing: -0.035em;
    line-height: 1.05;
  }
  p {
    margin: 0;
    color: var(--text-secondary);
    line-height: 1.55;
  }
  form {
    display: grid;
    gap: 0.6rem;
    margin-top: 2rem;
  }
  label {
    font-size: 0.82rem;
    font-weight: 600;
    color: var(--text-secondary);
  }
  .password-field {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0 0.9rem;
    border: 1px solid var(--input-border);
    border-radius: var(--radius-md);
    background: var(--input-bg);
    color: var(--ink-muted);
    transition:
      border-color 120ms ease,
      box-shadow 120ms ease;
  }
  .password-field:focus-within {
    border-color: var(--brand-text);
    box-shadow:
      0 0 0 1px var(--brand-text),
      0 0 0 4px var(--focus-ring);
    color: var(--brand-text);
  }
  .password-field.invalid {
    border-color: var(--danger);
  }
  input {
    width: 100%;
    padding: 0.85rem 0;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--text);
  }
  button {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    min-height: 3rem;
    margin-top: 0.6rem;
    border: 0;
    border-radius: var(--radius-md);
    background: var(--brand);
    color: var(--accent-text);
    font-weight: 600;
    box-shadow:
      inset 0 1px 0 #ffffff26,
      0 10px 22px -12px var(--brand);
    transition:
      background 120ms ease,
      transform 160ms var(--ease-spring);
  }
  button:hover {
    background: var(--brand-hover);
  }
  button:hover :global(svg) {
    translate: calc(2px * var(--direction));
  }
  button :global(svg) {
    transition: translate 160ms ease;
  }
  button:active {
    transform: scale(0.98);
  }
  .language-choice {
    margin-top: 2rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--line);
  }
  .error {
    color: var(--danger);
    font-size: 0.86rem;
    font-weight: 500;
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
  }
  @media (max-width: 960px) {
    .auth-shell {
      grid-template-columns: 1fr;
      grid-template-rows: auto 1fr;
    }
    .auth-form {
      place-items: start center;
      padding-top: 2.5rem;
    }
  }
</style>
