<script lang="ts">
  import type { CategoryDTO } from '#lib/types/index.js';

  let { categories }: { categories: Array<Pick<CategoryDTO, 'iconName' | 'iconSvg'>> } = $props();

  function svgInner(svg: string): string {
    const start = svg.indexOf('>');
    const end = svg.lastIndexOf('</svg>');
    return start >= 0 && end > start ? svg.slice(start + 1, end) : '';
  }

  const sprites = $derived.by(() => {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const seen = new Set<string>();
    const items: Array<{ iconName: string; body: string }> = [];
    for (const category of categories) {
      if (seen.has(category.iconName)) continue;
      seen.add(category.iconName);
      items.push({ iconName: category.iconName, body: svgInner(category.iconSvg) });
    }
    return items;
  });
</script>

<!-- The server builds these SVG bodies from the packaged Lucide icon allowlist. -->
<svg class="sr-only" aria-hidden="true">
  <defs>
    {#each sprites as sprite (sprite.iconName)}
      <symbol id={`mapme-icon-${sprite.iconName}`} viewBox="0 0 24 24">
        {@html sprite.body}
      </symbol>
    {/each}
  </defs>
</svg>
