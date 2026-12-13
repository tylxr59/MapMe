<script lang="ts">
  import type { CategoryDTO } from '#lib/types/index.js';

  let {
    category,
    sprite = false
  }: {
    category: Pick<CategoryDTO, 'iconSvg'> & Partial<Pick<CategoryDTO, 'iconName'>>;
    sprite?: boolean;
  } = $props();
</script>

{#if sprite && category.iconName}
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <use href={`#mapme-icon-${category.iconName}`}></use>
  </svg>
{:else}
  <!-- The server builds this SVG from the packaged Lucide icon allowlist. -->
  {@html category.iconSvg}
{/if}
