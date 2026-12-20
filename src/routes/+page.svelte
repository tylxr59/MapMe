<script lang="ts">
  import CategoryIcon from '#lib/components/categories/CategoryIcon.svelte';
  import CategoryIconSprite from '#lib/components/categories/CategoryIconSprite.svelte';
  import { refreshAll } from '$app/navigation';
  import Ellipsis from '@lucide/svelte/icons/ellipsis';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import LogOut from '@lucide/svelte/icons/log-out';
  import MousePointerClick from '@lucide/svelte/icons/mouse-pointer-click';
  import PanelLeftClose from '@lucide/svelte/icons/panel-left-close';
  import PanelLeftOpen from '@lucide/svelte/icons/panel-left-open';
  import Plus from '@lucide/svelte/icons/plus';
  import Settings from '@lucide/svelte/icons/settings';
  import { categoryUrl } from '#lib/components/filters/links.js';
  import ThemeToggle from '#lib/components/ThemeToggle.svelte';
  import BrandMark from '#lib/components/brand/BrandMark.svelte';
  import FilterBar from '#lib/components/filters/FilterBar.svelte';
  import PlaceMap from '#lib/components/map/PlaceMap.svelte';
  import PlaceList from '#lib/components/places/PlaceList.svelte';
  import type { Component } from 'svelte';
  import type {
    CategoryDTO,
    MapPlace,
    PlaceDetail,
    PlaceListDTO,
    SafeClientConfig
  } from '#lib/types/index.js';
  import { onDestroy, tick } from 'svelte';
  import { isVisible } from '#lib/focus.js';
  import { useI18n } from '#lib/i18n/context.js';

  const { t, number } = useI18n();

  type PlaceDetailsComponentType = Component<{
    place: PlaceDetail;
    onedit: () => void;
    onclose: () => void;
    ondeleted: () => void;
    onchanged: () => void | Promise<void>;
  }>;
  type PlaceEditorComponentType = Component<{
    place?: PlaceDetail | null;
    coordinates: { latitude: number; longitude: number };
    categories: CategoryDTO[];
    lists: PlaceListDTO[];
    config: SafeClientConfig;
    oncoordinates: (coordinates: { latitude: number; longitude: number }) => void;
    onclose: () => void;
    onsaved: (placeId: string) => void;
  }>;

  let PlaceDetailsComponent = $state<PlaceDetailsComponentType | null>(null);
  let PlaceEditorComponent = $state<PlaceEditorComponentType | null>(null);
  let detailsLoader: Promise<void> | null = null;
  let editorLoader: Promise<void> | null = null;

  function loadPlaceDetails(): Promise<void> {
    if (PlaceDetailsComponent) return Promise.resolve();
    detailsLoader ??= import('#lib/components/places/PlaceDetails.svelte').then((module) => {
      PlaceDetailsComponent = module.default;
    });
    return detailsLoader;
  }

  function loadPlaceEditor(): Promise<void> {
    if (PlaceEditorComponent) return Promise.resolve();
    editorLoader ??= import('#lib/components/places/PlaceEditor.svelte').then((module) => {
      PlaceEditorComponent = module.default;
    });
    return editorLoader;
  }

  let { data, form } = $props();
  let selectedId = $state<string | null>(null);
  let selectedPlace = $state<PlaceDetail | null>(null);
  let editorOpen = $state(false);
  let editing = $state(false);
  let draft = $state<{ latitude: number; longitude: number } | null>(null);
  let filtersOpen = $state(false);
  const categoriesById = $derived(
    new Map(data.categories.map((category) => [category.id, category]))
  );
  const listsById = $derived(new Map(data.lists.map((list) => [list.id, list])));
  const quickCategories = $derived(
    data.categories
      .filter((category) => category.placeCount || data.filters.categoryIds.includes(category.id))
      .sort((a, b) => (b.placeCount ?? 0) - (a.placeCount ?? 0) || a.sortOrder - b.sortOrder)
  );
  let sidebarCollapsed = $state(false);
  let mobileSidebarOpen = $state(false);
  let loadingDetail = $state(false);
  let locating = $state(false);
  let locationNotice = $state('');
  let mapCenter = $state({ latitude: 39.5, longitude: -98.35 });
  let locationNoticeTimer: ReturnType<typeof setTimeout> | undefined;
  let detailRequest: AbortController | null = null;
  let mapPane: HTMLElement;
  let collapseButton: HTMLButtonElement;
  let addButton = $state<HTMLButtonElement | null>(null);
  // What had focus before a panel opened, so closing the panel can give it back.
  let panelOpener: HTMLElement | 'add' | null = null;
  let panelOpen = $derived(
    (editorOpen && Boolean(draft)) || Boolean(selectedPlace) || loadingDetail
  );

  const visibleCount = $derived(data.places.length);
  const hiddenMapPlaceId = $derived(editorOpen && editing ? selectedId : null);

  const fallbackCategory: Pick<CategoryDTO, 'id' | 'name' | 'color' | 'iconName' | 'iconSvg'> =
    $derived({
      id: '',
      name: t('defaults.other'),
      color: '#5B6472',
      iconName: 'pin',
      iconSvg: ''
    });

  const mapPlaces = $derived(
    data.places.map((place): MapPlace => ({
      id: place.id,
      name: place.name,
      latitude: place.latitude,
      longitude: place.longitude,
      isFavorite: place.isFavorite,
      isArchived: place.isArchived,
      category: categoriesById.get(place.categoryId) ?? fallbackCategory
    }))
  );

  function rememberPanelOpener() {
    const active = document.activeElement;
    if (active === addButton) panelOpener = 'add';
    else if (active instanceof HTMLElement && !active.closest('.panel')) panelOpener = active;
  }

  async function returnFocusToOpener() {
    const opener = panelOpener;
    panelOpener = null;
    await tick();
    const target = opener === 'add' ? addButton : opener;
    (target !== document.body && isVisible(target) ? target : mapPane).focus({
      preventScroll: true
    });
  }

  function closeDetails() {
    detailRequest?.abort();
    selectedPlace = null;
    selectedId = null;
    void returnFocusToOpener();
  }

  function closeEditor() {
    const editedPlace = editing;
    editorOpen = false;
    draft = null;
    // Cancelling an edit shows the details panel again, which takes focus itself.
    if (!editedPlace) void returnFocusToOpener();
  }

  async function selectPlace(id: string) {
    rememberPanelOpener();
    detailRequest?.abort();
    const controller = new AbortController();
    detailRequest = controller;
    selectedId = id;
    editorOpen = false;
    editing = false;
    draft = null;
    mobileSidebarOpen = false;
    loadingDetail = true;
    try {
      const [response] = await Promise.all([
        fetch(`/api/places/${id}`, {
          cache: 'no-store',
          signal: controller.signal
        }),
        loadPlaceDetails()
      ]);
      const result = await response.json();
      if (detailRequest === controller && selectedId === id) {
        if (response.ok) selectedPlace = result.place;
        else showLocationNotice(result.error ?? t('home.loadFailed'));
      }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        showLocationNotice(t('home.loadFailed'));
      }
    } finally {
      if (detailRequest === controller) {
        detailRequest = null;
        loadingDetail = false;
      }
    }
  }

  function startAdd(coordinates?: { latitude: number; longitude: number }) {
    rememberPanelOpener();
    void loadPlaceEditor();
    draft = coordinates ?? mapCenter;
    selectedId = null;
    selectedPlace = null;
    editing = false;
    editorOpen = true;
  }

  function showLocationNotice(message: string) {
    locationNotice = message;
    clearTimeout(locationNoticeTimer);
    locationNoticeTimer = setTimeout(() => {
      locationNotice = '';
    }, 8_000);
  }

  function startAddAtCurrentLocation() {
    if (locating) return;
    if (!navigator.geolocation) {
      startAdd();
      showLocationNotice(t('home.locationUnavailable'));
      return;
    }

    locating = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        locating = false;
        startAdd({ latitude: coords.latitude, longitude: coords.longitude });
      },
      () => {
        locating = false;
        startAdd();
        showLocationNotice(t('home.locationDenied'));
      },
      {
        enableHighAccuracy: true,
        timeout: 10_000,
        maximumAge: 60_000
      }
    );
  }

  function mapClicked(coordinates: { latitude: number; longitude: number }) {
    if (editorOpen) draft = coordinates;
    else startAdd(coordinates);
  }

  // The button that was pressed disappears with its side of the toggle, so move focus to
  // the matching button on the other side.
  async function focusSidebarToggle(open: boolean) {
    await tick();
    if (open) {
      collapseButton.focus();
      return;
    }
    [...document.querySelectorAll<HTMLElement>('.floating-header button')].find(isVisible)?.focus();
  }

  function toggleSidebar() {
    if (window.matchMedia('(max-width: 760px)').matches) {
      mobileSidebarOpen = !mobileSidebarOpen;
      void focusSidebarToggle(mobileSidebarOpen);
      return;
    }
    sidebarCollapsed = !sidebarCollapsed;
    void focusSidebarToggle(!sidebarCollapsed);
  }

  function handleKeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (mobileSidebarOpen) toggleSidebar();
    // The editor is left open, because closing it would discard unsaved changes.
    else if (selectedPlace && !editorOpen) closeDetails();
  }

  async function saved(placeId: string) {
    editorOpen = false;
    editing = false;
    draft = null;
    await Promise.all([refreshAll(), selectPlace(placeId)]);
  }

  async function deleted() {
    selectedId = null;
    selectedPlace = null;
    panelOpener = null;
    await refreshAll();
    await returnFocusToOpener();
  }

  async function changed() {
    if (!selectedPlace) return;
    const placeId = selectedPlace.id;
    await Promise.all([refreshAll(), selectPlace(placeId)]);
  }

  onDestroy(() => {
    detailRequest?.abort();
    clearTimeout(locationNoticeTimer);
  });
</script>

<svelte:window onkeydown={handleKeydown} />

<svelte:head>
  <title>MapMe · {t('home.title')}</title>
  <meta name="description" content={t('home.description')} />
</svelte:head>

<div class="app-shell">
  <a class="skip-link" href="#map">{t('home.skipToMap')}</a>
  <CategoryIconSprite categories={data.categories} />
  <div class="layout" class:collapsed={sidebarCollapsed} class:drawer-open={mobileSidebarOpen}>
    <aside class="sidebar" aria-label={t('home.sidebar')}>
      <header class="sidebar-header">
        <a class="brand" href="/" data-sveltekit-preload-data="off">
          <BrandMark size={34} />
          <span class="wordmark">MapMe</span>
        </a>
        <button
          bind:this={collapseButton}
          class="icon-button"
          type="button"
          onclick={toggleSidebar}
          aria-label={t('home.collapseSidebar')}
          title={t('home.collapseSidebar')}
          aria-expanded="true"
          aria-controls="places-sidebar-content"
        >
          <PanelLeftClose class="mirror-rtl" size={19} />
        </button>
      </header>
      <div class="sidebar-content" id="places-sidebar-content">
        <FilterBar
          bind:expanded={filtersOpen}
          filters={data.filters}
          categories={data.categories}
          lists={data.lists}
        />
        <PlaceList
          filters={data.filters}
          places={data.places}
          {categoriesById}
          {listsById}
          {selectedId}
          onselect={selectPlace}
        />
      </div>
      <footer class="sidebar-footer">
        <a class="settings" href="/manage/general">
          <Settings size={17} />
          <span>{t('common.settings')}</span>
        </a>
        {#if data.config.authMode === 'password'}
          <form method="POST" action="/logout">
            <button type="submit" aria-label={t('home.signOut')} title={t('home.signOut')}>
              <LogOut class="mirror-rtl" size={17} /><span>{t('home.signOut')}</span>
            </button>
          </form>
        {:else}
          <span class="version" dir="ltr">v{data.config.appVersion}</span>
        {/if}
        <ThemeToggle />
      </footer>
    </aside>

    {#if sidebarCollapsed}
      <header class="floating-header desktop-launcher">
        <button
          class="icon-button"
          type="button"
          onclick={toggleSidebar}
          aria-label={t('home.openSidebar')}
          title={t('home.openSidebar')}
          aria-expanded="false"
          aria-controls="places-sidebar-content"
        >
          <PanelLeftOpen class="mirror-rtl" size={19} />
        </button>
        <a class="brand" href="/">
          <BrandMark size={28} />
          <span class="wordmark">MapMe</span>
        </a>
        <span class="launcher-count" aria-hidden="true">{number(visibleCount)}</span>
        <span class="sr-only">{t('common.places', { count: visibleCount })}</span>
      </header>
    {/if}

    {#if !mobileSidebarOpen && !panelOpen}
      <header class="floating-header mobile-launcher">
        <button
          class="icon-button"
          type="button"
          onclick={toggleSidebar}
          aria-label={t('home.openSidebar')}
          aria-expanded="false"
          aria-controls="places-sidebar-content"
        >
          <PanelLeftOpen class="mirror-rtl" size={19} />
        </button>
        <a class="brand" href="/">
          <BrandMark size={28} />
          <span class="wordmark">MapMe</span>
        </a>
      </header>
    {/if}

    {#if mobileSidebarOpen}
      <button
        class="sidebar-backdrop"
        type="button"
        onclick={toggleSidebar}
        tabindex="-1"
        aria-label={t('home.closeSidebar')}
      ></button>
    {/if}

    <main
      bind:this={mapPane}
      class="map-pane"
      class:panel-open={panelOpen}
      id="map"
      tabindex="-1"
      inert={mobileSidebarOpen}
    >
      <h1 class="sr-only">{t('home.title')}</h1>
      <!-- Before the map, so keyboard users reach these without tabbing past every marker. -->
      {#if !panelOpen}
        <button
          bind:this={addButton}
          class="add"
          type="button"
          onclick={startAddAtCurrentLocation}
          aria-disabled={locating}
          aria-busy={locating}
        >
          {#if locating}
            <LoaderCircle class="spin" size={19} /> <span>{t('home.locating')}</span>
          {:else}
            <Plus size={20} strokeWidth={2.5} /> <span>{t('home.addPlace')}</span>
          {/if}
        </button>
      {/if}
      {#if !panelOpen && !sidebarCollapsed && quickCategories.length}
        <nav
          class="quick-filters"
          aria-label={t('home.mapCategories')}
          data-sveltekit-preload-data="off"
        >
          {#each quickCategories.slice(0, 4) as category (category.id)}
            <a
              href={categoryUrl(data.filters, category.id)}
              aria-current={data.filters.categoryIds.includes(category.id) ? 'true' : undefined}
              data-sveltekit-reset="false"
            >
              <span style:color={category.color}><CategoryIcon {category} sprite /></span><span
                class="category-name"
              >
                {category.name}
              </span>
            </a>
          {/each}
          <button
            class:active={filtersOpen || data.filters.categoryIds.length > 0}
            type="button"
            aria-label={t('home.moreFilters')}
            aria-expanded={filtersOpen}
            aria-controls="advanced-filters"
            onclick={() => {
              if (window.matchMedia('(max-width: 760px)').matches) {
                filtersOpen = true;
                mobileSidebarOpen = true;
                void focusSidebarToggle(true);
              } else filtersOpen = !filtersOpen;
            }}
          >
            <Ellipsis size={18} />
            {t('home.more')}
          </button>
        </nav>
      {/if}
      {#if !panelOpen || editorOpen}
        <div class="map-hint" class:drafting={editorOpen}>
          <MousePointerClick size={14} />
          {#if editorOpen}
            {t('home.hintMove')}
          {:else}
            {t('home.hintAdd')}
          {/if}
        </div>
      {/if}
      <PlaceMap
        places={mapPlaces}
        {selectedId}
        hiddenId={hiddenMapPlaceId}
        {draft}
        tileUrl={data.config.tileUrl}
        tileAttribution={data.config.tileAttribution}
        tileMaxZoom={data.config.tileMaxZoom}
        tileProxyEnabled={data.config.tileProxyEnabled}
        onselect={selectPlace}
        onmapclick={mapClicked}
        onnotice={showLocationNotice}
        onviewportchange={(coordinates) => (mapCenter = coordinates)}
      />
    </main>
    {#if editorOpen && draft}
      {#if PlaceEditorComponent}
        <aside class="panel" aria-label={t(editing ? 'editor.edit' : 'editor.add')}>
          <PlaceEditorComponent
            place={editing ? selectedPlace : null}
            coordinates={draft}
            categories={data.categories}
            lists={data.lists}
            config={data.config}
            oncoordinates={(value) => (draft = value)}
            onclose={closeEditor}
            onsaved={saved}
          />
        </aside>
      {:else}
        <aside class="panel loading" aria-label={t('home.loadingEditor')} aria-busy="true">
          <div class="skeleton">
            <span class="sk sk-title"></span>
            <span class="sk sk-card"></span>
          </div>
        </aside>
      {/if}
    {:else if selectedPlace && PlaceDetailsComponent}
      <aside class="panel" aria-label={t('home.placeDetails')}>
        {#key selectedPlace.id}
          <PlaceDetailsComponent
            place={selectedPlace}
            onedit={() => {
              void loadPlaceEditor();
              editing = true;
              editorOpen = true;
              draft = { latitude: selectedPlace!.latitude, longitude: selectedPlace!.longitude };
            }}
            onclose={closeDetails}
            ondeleted={deleted}
            onchanged={changed}
          />
        {/key}
      </aside>
    {:else if loadingDetail}
      <aside class="panel loading" aria-label={t('home.placeDetails')} aria-busy="true">
        <div class="skeleton">
          <span class="sk sk-hero"></span>
          <span class="sk sk-title"></span>
          <span class="sk sk-line"></span>
          <span class="sk sk-actions"></span>
          <span class="sk sk-card"></span>
        </div>
      </aside>
    {/if}
  </div>

  <p class="sr-only" role="status">
    {#if loadingDetail && !selectedPlace}
      {t('home.loadingPlace')}
    {:else if editorOpen && !PlaceEditorComponent}
      {t('home.loadingEditor')}
    {/if}
  </p>
  <div class="toasts">
    {#if form?.message}<div class="toast error" role="alert">{form.message}</div>{/if}
    <!-- The region has to exist before its text does, or screen readers can miss it. -->
    <div role="status">
      {#if locationNotice}<div class="toast">{locationNotice}</div>{/if}
    </div>
  </div>
</div>

<style>
  .app-shell {
    height: 100dvh;
    overflow: hidden;
    background: var(--paper);
  }
  .layout {
    --sidebar-width: clamp(338px, 28vw, 384px);
    --panel-width: min(440px, 42vw);
    position: relative;
    height: 100%;
    min-height: 0;
    display: grid;
    grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
    transition: grid-template-columns 280ms var(--ease-out);
  }
  .layout.collapsed {
    grid-template-columns: 0 minmax(0, 1fr);
  }

  /* Shared header chrome ---------------------------------------------------------------- */
  .sidebar-header,
  .floating-header {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    background: var(--cream);
  }
  .sidebar-header {
    min-height: 4.9rem;
    justify-content: space-between;
    padding-block: 1rem;
    padding-inline: 1.25rem 0.8rem;
  }
  .icon-button {
    width: 2.4rem;
    height: 2.4rem;
    display: grid;
    flex: 0 0 auto;
    place-items: center;
    border: 0;
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--ink-muted);
    transition:
      background 120ms ease,
      color 120ms ease;
  }
  .icon-button:hover {
    background: var(--surface-muted);
    color: var(--text);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    color: var(--text);
    text-decoration: none;
  }
  .wordmark {
    font-size: 1.48rem;
    font-weight: 720;
    letter-spacing: -0.035em;
    line-height: 1;
  }

  /* Sidebar ---------------------------------------------------------------------------- */
  .sidebar {
    position: relative;
    z-index: 1000;
    min-height: 0;
    display: flex;
    flex-direction: column;
    border-inline-end: 1px solid var(--line);
    background: var(--cream);
    box-shadow: calc(2px * var(--direction)) 0 14px var(--shadow-soft);
    overflow: hidden;
    /* Becomes visible at once when opening, so it can receive focus straight away. */
    transition:
      transform 280ms var(--ease-out),
      visibility 0s;
  }
  .layout.collapsed .sidebar {
    transition:
      transform 280ms var(--ease-out),
      visibility 0s 280ms;
    visibility: hidden;
    transform: translateX(calc(-100% * var(--direction)));
  }
  .sidebar-content {
    min-height: 0;
    display: flex;
    flex: 1;
    flex-direction: column;
  }
  .sidebar-footer {
    container-type: inline-size;
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.55rem 0.6rem;
    border-top: 1px solid var(--line);
  }
  .sidebar-footer a,
  .sidebar-footer button {
    min-height: 2.4rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    border: 0;
    border-radius: var(--radius-sm);
    padding: 0.5rem 0.7rem;
    background: transparent;
    color: var(--text-secondary);
    text-decoration: none;
    font-size: 0.84rem;
    font-weight: 550;
    transition:
      background 120ms ease,
      color 120ms ease;
  }
  .sidebar-footer a:hover,
  .sidebar-footer button:hover {
    background: var(--surface-muted);
    color: var(--text);
  }
  .sidebar-footer form {
    margin: 0;
  }
  @container (max-width: 335px) {
    .sidebar-footer form span {
      display: none;
    }
  }
  @container (max-width: 280px) {
    .version {
      display: none;
    }
    .sidebar-footer a,
    .sidebar-footer button {
      padding-inline: 0.45rem;
    }
  }
  .version {
    color: var(--ink-muted);
    font-family: var(--font-mono);
    font-size: 0.68rem;
  }

  /* Floating launchers (collapsed sidebar / mobile) -------------------------------------- */
  .floating-header {
    position: absolute;
    z-index: 800;
    top: 1rem;
    inset-inline-start: 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-lg);
    padding-block: 0.3rem;
    padding-inline: 0.3rem 0.85rem;
    background: color-mix(in srgb, var(--cream) 92%, transparent);
    backdrop-filter: blur(12px) saturate(1.4);
    box-shadow: var(--shadow-float);
    animation: float-in 320ms var(--ease-out);
  }
  .floating-header .wordmark {
    font-size: 1.2rem;
  }
  .launcher-count {
    min-width: 1.6rem;
    padding: 0.15rem 0.5rem;
    border-radius: 999px;
    background: var(--surface-muted);
    color: var(--text-secondary);
    font-size: 0.72rem;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    text-align: center;
  }
  .mobile-launcher {
    display: none;
  }
  .sidebar-backdrop {
    display: none;
  }

  /* Map ------------------------------------------------------------------------------------ */
  .map-pane {
    position: relative;
    z-index: 0;
    isolation: isolate;
    container-type: inline-size;
    min-width: 0;
    min-height: 0;
    transition: margin-inline-end 300ms var(--ease-out);
  }
  .map-pane:focus {
    outline: none;
  }
  .map-pane.panel-open {
    margin-inline-end: var(--panel-width);
  }
  .quick-filters {
    position: absolute;
    top: 1.45rem;
    inset-inline: 1.25rem 11.5rem;
    z-index: 500;
    display: flex;
    gap: 0.55rem;
    pointer-events: none;
  }
  .quick-filters a,
  .quick-filters button {
    pointer-events: auto;
    border: 0;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.45rem;
    background: var(--cream);
    box-shadow: var(--shadow-float);
    border-radius: 2rem;
    padding: 0.64rem 1rem;
    font-size: 0.85rem;
    font-weight: 560;
    text-decoration: none;
  }
  .quick-filters button {
    flex-shrink: 0;
  }
  .quick-filters .category-name {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .quick-filters button:hover,
  .quick-filters a:hover {
    background: var(--surface-muted);
  }
  .quick-filters button.active,
  .quick-filters a[aria-current] {
    color: var(--brand-text);
    background: var(--brand-soft);
    box-shadow:
      0 0 0 1.5px var(--brand),
      var(--shadow-float);
  }
  .quick-filters span {
    display: flex;
  }
  .quick-filters :global(svg) {
    width: 1.05rem;
    height: 1.05rem;
  }
  .map-hint {
    position: absolute;
    z-index: 500;
    left: 50%;
    bottom: 2.25rem;
    display: flex;
    align-items: center;
    gap: 0.45rem;
    transform: translateX(-50%);
    border-radius: 999px;
    background: var(--header-translucent);
    backdrop-filter: blur(8px);
    color: var(--text-secondary);
    padding-block: 0.55rem 0.5rem;
    padding-inline: 0.75rem 0.9rem;
    font-size: 0.76rem;
    font-weight: 500;
    white-space: nowrap;
    pointer-events: none;
    box-shadow: var(--shadow-float);
    transition: background 200ms ease;
  }
  .map-hint.drafting {
    background: var(--brand);
    color: white;
  }
  .add {
    position: absolute;
    z-index: 600;
    inset-inline-end: 1.25rem;
    top: 1.25rem;
    min-height: 2.95rem;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    border: 0;
    border-radius: 999px;
    background: var(--brand);
    color: var(--accent-text);
    padding-block: 0.8rem;
    padding-inline: 1.1rem 1.35rem;
    font-size: 0.95rem;
    font-weight: 650;
    letter-spacing: -0.005em;
    box-shadow:
      inset 0 1px 0 #ffffff26,
      0 1px 2px #0000001f,
      0 5px 15px -4px color-mix(in srgb, var(--brand) 60%, #000);
    transition:
      transform 200ms var(--ease-spring),
      background 150ms ease,
      box-shadow 200ms ease;
    animation: float-in 320ms var(--ease-out);
  }
  .add:hover {
    background: var(--brand-hover);
    transform: translateY(-2px);
  }
  .add:active {
    transform: translateY(0) scale(0.98);
  }
  .add[aria-disabled='true'] {
    cursor: wait;
    opacity: 0.85;
    transform: none;
  }

  /* Detail / editor panel ------------------------------------------------------------------ */
  .panel {
    position: absolute;
    z-index: 900;
    inset-inline-end: 0;
    top: 0;
    bottom: 0;
    width: var(--panel-width);
    border-inline-start: 1px solid var(--line);
    background: var(--cream);
    box-shadow: calc(-24px * var(--direction)) 0 48px -24px var(--shadow-panel);
    animation: panel-in 300ms var(--ease-out);
  }
  .panel.loading {
    overflow: hidden;
  }
  .skeleton {
    display: grid;
    gap: 0.9rem;
    padding: 0 0 1rem;
  }
  .sk {
    display: block;
    margin: 0 1.25rem;
    border-radius: var(--radius-sm);
    background: linear-gradient(
      100deg,
      var(--surface-muted) 30%,
      color-mix(in srgb, var(--surface-muted) 40%, var(--cream)) 50%,
      var(--surface-muted) 70%
    );
    background-size: 300% 100%;
    animation: shimmer 1.2s linear infinite;
  }
  .sk-hero {
    height: 9rem;
    margin: 0;
    border-radius: 0;
  }
  .sk-title {
    width: 70%;
    height: 1.9rem;
  }
  .sk-line {
    width: 45%;
    height: 0.9rem;
  }
  .sk-actions {
    height: 3.6rem;
  }
  .sk-card {
    height: 10rem;
  }

  /* Toasts --------------------------------------------------------------------------------- */
  .toasts {
    position: fixed;
    z-index: 2000;
    left: 50%;
    bottom: 1.25rem;
    display: grid;
    justify-items: center;
    gap: 0.5rem;
    transform: translateX(-50%);
    pointer-events: none;
  }
  .toast {
    max-width: min(32rem, calc(100vw - 2rem));
    border-radius: var(--radius-md);
    padding: 0.75rem 1rem;
    background: var(--text);
    color: var(--paper);
    font-size: 0.86rem;
    font-weight: 500;
    box-shadow: 0 16px 36px -10px #00000073;
    animation: toast-in 320ms var(--ease-spring);
  }
  .toast.error {
    background: var(--danger);
    color: var(--on-danger);
  }

  @keyframes panel-in {
    from {
      opacity: 0;
      transform: translateX(calc(24px * var(--direction)));
    }
  }
  @keyframes float-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(12px) scale(0.96);
    }
  }
  @keyframes shimmer {
    to {
      background-position: -150% 0;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .layout,
    .sidebar,
    .map-pane,
    .panel,
    .add,
    .floating-header,
    .toast,
    .sk {
      animation: none;
      transition: none;
    }
  }

  @container (max-width: 810px) {
    .quick-filters a:nth-child(n + 4) {
      display: none;
    }
  }
  @container (max-width: 670px) {
    .quick-filters a:nth-child(n + 3) {
      display: none;
    }
  }
  @container (max-width: 540px) {
    .map-hint {
      display: none;
    }
  }
  @container (max-width: 515px) {
    .quick-filters a:nth-child(n + 2) {
      display: none;
    }
  }
  @media (min-width: 761px) and (max-width: 1080px) {
    .layout:has(.panel) {
      grid-template-columns: 0 minmax(0, 1fr);
    }
    .layout:has(.panel) .sidebar,
    .layout:has(.panel) .desktop-launcher {
      visibility: hidden;
    }
  }
  @media (max-height: 550px) {
    .sidebar-content {
      overflow-y: auto;
      flex: none;
    }
    .sidebar {
      overflow-y: auto;
    }
    .sidebar-footer {
      margin-top: auto;
    }
  }
  @media (max-width: 760px) {
    .layout {
      display: block;
      --sheet-height: min(70dvh, 690px);
    }
    .sidebar {
      position: fixed;
      z-index: 1100;
      inset-block: 0;
      inset-inline: 0 auto;
      width: min(384px, calc(100vw - 2.5rem));
      transition:
        transform 280ms var(--ease-out),
        visibility 0s 280ms;
      visibility: hidden;
      transform: translateX(calc(-100% * var(--direction)));
      border-start-end-radius: var(--radius-xl);
      border-end-end-radius: var(--radius-xl);
      box-shadow: calc(24px * var(--direction)) 0 48px -12px var(--shadow-panel);
    }
    .layout.collapsed .sidebar {
      visibility: hidden;
      transform: translateX(calc(-100% * var(--direction)));
    }
    .layout.drawer-open .sidebar,
    .layout.collapsed.drawer-open .sidebar {
      transition:
        transform 280ms var(--ease-out),
        visibility 0s;
      visibility: visible;
      transform: translateX(0);
    }
    .desktop-launcher {
      display: none;
    }
    .mobile-launcher {
      height: 2.95rem;
      display: flex;
      top: max(0.75rem, env(safe-area-inset-top));
      inset-inline-start: 0.75rem;
    }
    .quick-filters {
      display: flex;
      top: 4.6rem;
      left: 0.75rem;
      right: 0.75rem;
    }
    .sidebar-backdrop {
      position: fixed;
      z-index: 1000;
      inset: 0;
      display: block;
      border: 0;
      background: #0b0f0d73;
      backdrop-filter: blur(2px);
      cursor: default;
      animation: float-in 200ms ease;
    }
    .map-pane {
      position: absolute;
      inset: 0;
    }
    .map-pane.panel-open {
      bottom: calc(var(--sheet-height) - 1rem);
      margin-inline-end: 0;
    }
    .map-hint {
      display: none;
    }
    .panel {
      position: fixed;
      z-index: 1200;
      top: auto;
      left: 0;
      right: 0;
      bottom: 0;
      width: 100%;
      height: var(--sheet-height);
      border: 1px solid var(--line);
      border-bottom: 0;
      border-radius: var(--radius-xl) var(--radius-xl) 0 0;
      overflow: hidden;
      box-shadow: 0 -20px 48px -12px var(--shadow-panel);
      animation-name: sheet-in;
    }
    .add {
      inset-inline-end: 0.75rem;
      top: max(0.75rem, env(safe-area-inset-top));
      padding: 0.75rem 1rem;
    }

    @media (min-width: 360px) {
      .quick-filters a:nth-child(2) {
        display: flex;
      }
    }
    @media (max-width: 359px) {
      .mobile-launcher .brand :global(img) {
        display: none;
      }
    }
    @keyframes sheet-in {
      from {
        transform: translateY(40px);
        opacity: 0;
      }
    }
  }
</style>
