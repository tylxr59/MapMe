<script lang="ts">
  import Monitor from '@lucide/svelte/icons/monitor';
  import Moon from '@lucide/svelte/icons/moon';
  import Sun from '@lucide/svelte/icons/sun';
  import { onMount } from 'svelte';
  import { useI18n } from '#lib/i18n/context.js';

  const { t } = useI18n();

  const choices = [
    { value: 'light', label: 'theme.light', icon: Sun },
    { value: 'system', label: 'theme.system', icon: Monitor },
    { value: 'dark', label: 'theme.dark', icon: Moon }
  ] as const;
  type Theme = (typeof choices)[number]['value'];
  let theme = $state<Theme>('system');

  onMount(() => {
    const saved = document.documentElement.dataset.theme;
    if (saved === 'light' || saved === 'dark') theme = saved;
  });

  function selectTheme(value: Theme) {
    theme = value;
    const root = document.documentElement;
    if (value === 'system') delete root.dataset.theme;
    else root.dataset.theme = value;
    try {
      if (value === 'system') localStorage.removeItem('mapme.theme');
      else localStorage.setItem('mapme.theme', value);
    } catch {
      // Keep the selection for this page even when storage is unavailable.
    }
  }
</script>

<div class="theme-toggle" role="radiogroup" aria-label={t('theme.label')}>
  {#each choices as choice (choice.value)}
    {@const Icon = choice.icon}
    <label title={t(choice.label)}>
      <input
        type="radio"
        name="theme"
        value={choice.value}
        aria-label={t(choice.label)}
        checked={theme === choice.value}
        onchange={() => selectTheme(choice.value)}
      />
      <span><Icon size={17} /></span>
    </label>
  {/each}
</div>

<style>
  .theme-toggle {
    display: flex;
    flex: none;
    margin-inline: auto 0.45rem;
    background: var(--surface-muted);
    border-radius: 999px;
    padding: 3px;
  }
  label {
    position: relative;
  }
  input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  span {
    display: grid;
    place-items: center;
    width: 2.35rem;
    height: 2rem;
    color: var(--ink-muted);
    border-radius: 999px;
    transition:
      color 140ms ease,
      background 140ms ease;
  }
  label:hover span {
    color: var(--text);
  }
  input:checked + span {
    background: var(--surface-raised);
    color: var(--brand-text);
    box-shadow: 0 1px 4px var(--shadow-panel);
  }
  @media (forced-colors: active) {
    input:checked + span {
      background: Highlight;
      color: HighlightText;
    }
  }
  input:focus-visible + span {
    outline: 2px solid var(--brand-text);
    outline-offset: 1px;
  }
  @container (max-width: 280px) {
    span {
      width: 2rem;
    }
  }
</style>
