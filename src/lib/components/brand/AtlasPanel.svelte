<script lang="ts">
  import Coffee from '@lucide/svelte/icons/coffee';
  import Mountain from '@lucide/svelte/icons/mountain';
  import Utensils from '@lucide/svelte/icons/utensils';
  import BrandMark from './BrandMark.svelte';
  import { useI18n } from '#lib/i18n/context.js';

  const { t } = useI18n();

  const pins = [
    { x: 24, y: 43, color: '#e76846', icon: Utensils },
    { x: 56, y: 30, color: '#176bef', icon: Coffee },
    { x: 74, y: 57, color: '#129973', icon: Mountain }
  ];
</script>

<aside class="atlas" aria-hidden="true">
  <svg class="streets" viewBox="0 0 600 800" preserveAspectRatio="xMidYMid slice">
    <defs>
      <pattern id="blocks" width="100" height="70" patternUnits="userSpaceOnUse">
        <rect width="100" height="70" fill="#e4ecf7" />
        <path d="M0 0H100V70H0ZM50 0V70" fill="none" stroke="#fff" stroke-width="7" />
      </pattern>
    </defs>
    <g transform="rotate(-24 300 400)">
      <rect x="-300" y="-300" width="1200" height="1500" fill="url(#blocks)" />
      <path fill="#bce8d4" d="M4 144H196V276H4ZM404 424H596V626H404ZM104 494H246V626H104Z" />
      <path
        d="M-100 525Q90 425 215 464T450 330 800 225"
        fill="none"
        stroke="#a0d6ff"
        stroke-width="88"
      />
      <path
        d="M-200 280H900M300 -200V980M-100 150 600 800"
        fill="none"
        stroke="#fff"
        stroke-width="16"
      />
    </g>
  </svg>
  {#each pins as pin (pin.x)}
    {@const Icon = pin.icon}
    <span class="pin" style:left={pin.x + '%'} style:top={pin.y + '%'} style:background={pin.color}>
      <Icon size={23} />
    </span>
  {/each}
  <span class="brand"><BrandMark size={38} />MapMe</span>
  <p class="tagline">{t('brand.tagline')}</p>
</aside>

<style>
  .atlas {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    padding: clamp(2rem, 4vw, 4.5rem);
    background: var(--brand-soft);
  }
  .streets,
  .atlas::after {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: -1;
  }
  .atlas::after {
    content: '';
    background: linear-gradient(var(--brand-soft), transparent 27% 56%, var(--brand-soft) 89%);
  }
  .pin {
    position: absolute;
    width: 3.45rem;
    height: 3.45rem;
    display: grid;
    place-items: center;
    color: white;
    border: 4px solid white;
    border-radius: 50% 50% 50% 22%;
    box-shadow: -5px 7px 14px #13274833;
    transform: translate(-50%, -50%) rotate(-45deg);
  }
  .pin :global(svg) {
    transform: rotate(45deg);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    font-weight: 710;
    font-size: 1.55rem;
    letter-spacing: -0.035em;
  }
  .tagline {
    margin: 0;
    white-space: pre-line;
    font-weight: 680;
    font-size: clamp(2rem, 3.35vw, 3.75rem);
    line-height: 1.08;
    letter-spacing: -0.045em;
  }
  .streets {
    filter: var(--streets-filter);
  }
  @media (max-width: 960px) {
    .tagline,
    .pin {
      display: none;
    }
    .atlas {
      padding: 1.3rem;
    }
    .atlas::after {
      background: linear-gradient(90deg, var(--brand-soft) 28%, transparent);
    }
  }
</style>
