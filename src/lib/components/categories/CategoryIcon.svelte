<script lang="ts">
  import type { CategoryDTO } from '#lib/types/index.js';

  let { category }: { category: Pick<CategoryDTO, 'iconSvg'> } = $props();
</script>

<!-- The server builds this SVG from the packaged Lucide icon allowlist. -->
{@html category.iconSvg}
