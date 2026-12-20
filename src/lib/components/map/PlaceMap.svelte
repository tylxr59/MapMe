<script lang="ts">
  import 'leaflet/dist/leaflet.css';
  import 'leaflet.markercluster/dist/MarkerCluster.css';
  import LoaderCircle from '@lucide/svelte/icons/loader-circle';
  import LocateFixed from '@lucide/svelte/icons/locate-fixed';
  import Scan from '@lucide/svelte/icons/scan';
  import heartSvg from 'lucide-static/icons/heart.svg?raw';
  import { onMount } from 'svelte';
  import { useI18n } from '#lib/i18n/context.js';
  import type { MapPlace } from '#lib/types/index.js';

  const { t, number } = useI18n();

  // Begin fetching the Leaflet chunk as soon as this module evaluates in the browser
  // rather than waiting for full page hydration + onMount().
  const leafletPromise = typeof window !== 'undefined' ? import('leaflet') : null;

  let {
    places,
    selectedId = null,
    hiddenId = null,
    draft = null,
    tileUrl,
    tileAttribution,
    tileMaxZoom,
    tileProxyEnabled,
    onselect,
    onnotice,
    onmapclick,
    onviewportchange
  }: {
    places: MapPlace[];
    selectedId?: string | null;
    hiddenId?: string | null;
    draft?: { latitude: number; longitude: number } | null;
    tileUrl: string;
    tileAttribution: string;
    tileMaxZoom: number;
    tileProxyEnabled: boolean;
    onselect: (id: string) => void;
    onnotice: (message: string) => void;
    onmapclick: (coordinates: { latitude: number; longitude: number }) => void;
    onviewportchange?: (coordinates: { latitude: number; longitude: number }) => void;
  } = $props();

  interface MarkerRecord {
    marker: import('leaflet').Marker;
    place: MapPlace;
    signature: string;
    tooltipBound: boolean;
    hidden: boolean;
  }

  let container: HTMLDivElement;
  let map: import('leaflet').Map | null = null;
  let cluster: import('leaflet').MarkerClusterGroup | null = null;
  let draftMarker: import('leaflet').Marker | null = null;
  let leaflet: typeof import('leaflet') | null = null;
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const markersById = new Map<string, MarkerRecord>();
  let appliedSelectedId: string | null = null;
  let appliedHiddenId: string | null = null;
  let initialTileState = $state<'loading' | 'slow' | 'ready'>('loading');
  let locating = $state(false);
  const placeFocusZoom = 15;

  function saveViewport() {
    if (!map) return;
    const point = map.getCenter();
    localStorage.setItem(
      'mapme.viewport',
      JSON.stringify({ center: [point.lat, point.lng], zoom: map.getZoom() })
    );
    onviewportchange?.({ latitude: point.lat, longitude: point.lng });
  }

  function fitPlaces() {
    if (!map || !places.length) return;
    map.fitBounds(
      places.map((place) => [place.latitude, place.longitude]),
      {
        paddingTopLeft: [52, 135],
        paddingBottomRight: [80, 80],
        maxZoom: Math.min(tileMaxZoom, placeFocusZoom)
      }
    );
  }

  function centerOnCurrentLocation(silent = false) {
    if (!map || locating) return;
    if (!navigator.geolocation) {
      if (!silent) onnotice(t('map.locationUnavailable'));
      return;
    }

    locating = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        locating = false;
        if (!map) return;
        map.setView([coords.latitude, coords.longitude], Math.max(map.getZoom(), 13));
        saveViewport();
      },
      () => {
        if (!silent) onnotice(t('map.locationDenied'));
        locating = false;
      },
      {
        enableHighAccuracy: false,
        timeout: 10_000,
        maximumAge: 300_000
      }
    );
  }

  function markerHtml(place: MapPlace, isSelected: boolean): string {
    const classes = ['mapme-marker-wrap'];
    if (isSelected) classes.push('is-selected');
    if (place.isArchived) classes.push('is-archived');
    const badge = place.isFavorite
      ? `<span class="mapme-favorite" aria-hidden="true">${heartSvg}</span>`
      : '';
    return `<div class="${classes.join(' ')}" style="--pin:${place.category.color}"><div class="mapme-marker">${place.category.iconSvg}${badge}</div></div>`;
  }

  function createMarkerIcon(place: MapPlace, isSelected: boolean) {
    return leaflet!.divIcon({
      html: markerHtml(place, isSelected),
      className: '',
      iconSize: [34, 34],
      iconAnchor: [17, 34],
      popupAnchor: [0, -34]
    });
  }

  function placeSignature(place: MapPlace): string {
    return `${place.latitude}|${place.longitude}|${place.name}|${place.isFavorite ? 1 : 0}|${place.isArchived ? 1 : 0}|${place.category.color}|${place.category.iconName}`;
  }

  function clusterIcon(group: import('leaflet').MarkerCluster) {
    const count = group.getChildCount();
    const size = count < 10 ? 36 : count < 50 ? 42 : 50;
    const tier = count < 10 ? 'is-small' : count < 50 ? 'is-medium' : 'is-large';
    return leaflet!.divIcon({
      // Leaflet makes each cluster a button, so this text is also its accessible name.
      html: `<div class="mapme-cluster ${tier}"><span aria-hidden="true">${number(count)}</span><span class="sr-only">${t('common.places', { count })}</span></div>`,
      className: 'marker-cluster',
      iconSize: [size, size]
    });
  }

  function focusPin(latitude: number, longitude: number, zoom?: number) {
    if (!map) return;
    // The mobile sheet changes the map height before ResizeObserver fires. A pan
    // started with the old dimensions can finish underneath the sheet.
    map.invalidateSize({ animate: false, debounceMoveend: true });
    const animate = !window.matchMedia('(max-width: 760px), (prefers-reduced-motion: reduce)')
      .matches;
    map.setView([latitude, longitude], zoom ?? map.getZoom(), { animate });
  }

  function bindTooltipLazily(record: MarkerRecord) {
    if (record.tooltipBound) return;
    record.tooltipBound = true;
    // Leaflet renders strings as HTML, so pass the name as text.
    const content = document.createElement('span');
    content.dir = 'auto';
    content.textContent = record.place.name;
    record.marker.bindTooltip(content, {
      direction: 'top',
      offset: [0, record.place.isFavorite ? -46 : -30],
      className: 'mapme-tooltip'
    });
  }

  function isActivationKey(event: KeyboardEvent): boolean {
    return event.key === 'Enter' || event.key === ' ';
  }

  function markerTitle(place: MapPlace): string {
    return place.isFavorite ? t('map.favoriteMarker', { name: place.name }) : place.name;
  }

  function updateMarkerVisual(record: MarkerRecord, isSelected: boolean) {
    record.marker.setIcon(createMarkerIcon(record.place, isSelected));
    record.marker.setZIndexOffset(isSelected ? 500 : 0);
    const title = markerTitle(record.place);
    record.marker.options.title = title;
    const element = record.marker.getElement();
    if (element) element.title = title;
  }

  function syncMarkers() {
    if (!leaflet || !map || !cluster) return;
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const nextIds = new Set<string>();
    const toAdd: import('leaflet').Marker[] = [];
    const toRemove: import('leaflet').Marker[] = [];

    for (const place of places) {
      nextIds.add(place.id);
      const signature = placeSignature(place);
      const existing = markersById.get(place.id);
      const isSelected = place.id === appliedSelectedId;
      const shouldHide = place.id === appliedHiddenId;

      if (!existing) {
        const marker = leaflet.marker([place.latitude, place.longitude], {
          icon: createMarkerIcon(place, isSelected),
          title: markerTitle(place),
          zIndexOffset: isSelected ? 500 : 0
        });
        const record: MarkerRecord = {
          marker,
          place,
          signature,
          tooltipBound: false,
          hidden: shouldHide
        };
        marker.on('mouseover', () => {
          bindTooltipLazily(record);
          marker.openTooltip();
        });
        marker.on('click', () => onselect(place.id));
        // Leaflet makes markers focusable buttons but only wires up the pointer.
        marker.on('keydown', (event) => {
          if (!isActivationKey(event.originalEvent)) return;
          event.originalEvent.preventDefault();
          onselect(place.id);
        });
        markersById.set(place.id, record);
        if (!shouldHide) toAdd.push(marker);
      } else if (existing.signature !== signature) {
        const moved =
          existing.place.latitude !== place.latitude ||
          existing.place.longitude !== place.longitude;
        existing.place = place;
        existing.signature = signature;
        if (moved) existing.marker.setLatLng([place.latitude, place.longitude]);
        updateMarkerVisual(existing, isSelected);
        if (existing.tooltipBound) {
          existing.marker.unbindTooltip();
          existing.tooltipBound = false;
        }
      }
    }

    for (const [id, record] of markersById) {
      if (!nextIds.has(id)) {
        if (!record.hidden) toRemove.push(record.marker);
        markersById.delete(id);
        if (appliedSelectedId === id) appliedSelectedId = null;
        if (appliedHiddenId === id) appliedHiddenId = null;
      }
    }

    if (toRemove.length) cluster.removeLayers(toRemove);
    if (toAdd.length) cluster.addLayers(toAdd);
    syncSelection();
    syncHidden();
  }

  function syncSelection() {
    if (!leaflet || !map || !cluster) return;
    if (appliedSelectedId === selectedId) return;
    const previous = appliedSelectedId ? markersById.get(appliedSelectedId) : undefined;
    if (previous) updateMarkerVisual(previous, false);
    if (!selectedId) {
      appliedSelectedId = null;
      return;
    }
    const next = markersById.get(selectedId);
    if (!next) {
      appliedSelectedId = null;
      return;
    }
    updateMarkerVisual(next, true);
    focusPin(next.place.latitude, next.place.longitude, Math.min(placeFocusZoom, tileMaxZoom));
    appliedSelectedId = selectedId;
  }

  function syncHidden() {
    if (!leaflet || !map || !cluster) return;
    if (appliedHiddenId === hiddenId) return;
    const previous = appliedHiddenId ? markersById.get(appliedHiddenId) : undefined;
    if (previous && previous.hidden) {
      previous.hidden = false;
      cluster.addLayer(previous.marker);
    }
    if (!hiddenId) {
      appliedHiddenId = null;
      return;
    }
    const next = markersById.get(hiddenId);
    if (!next) {
      appliedHiddenId = null;
      return;
    }
    if (!next.hidden) {
      next.hidden = true;
      cluster.removeLayer(next.marker);
    }
    appliedHiddenId = hiddenId;
  }

  function refreshDraft() {
    if (!leaflet || !map) return;
    if (!draft) {
      if (draftMarker) {
        draftMarker.remove();
        draftMarker = null;
      }
      return;
    }
    if (!draftMarker) {
      draftMarker = leaflet
        .marker([draft.latitude, draft.longitude], {
          draggable: true,
          // Only dragging does anything here. The editor's coordinate fields are the
          // keyboard alternative, so keep this out of the tab order.
          keyboard: false,
          zIndexOffset: 1000,
          icon: leaflet.divIcon({
            html: '<div class="mapme-marker-wrap"><div class="mapme-marker mapme-draft-marker"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"></path><path d="M5 12h14"></path></svg></div></div>',
            className: '',
            iconSize: [34, 34],
            iconAnchor: [17, 34]
          })
        })
        .addTo(map);
      draftMarker.on('dragend', () => {
        const point = draftMarker!.getLatLng();
        onmapclick({ latitude: point.lat, longitude: point.lng });
      });
    } else {
      draftMarker.setLatLng([draft.latitude, draft.longitude]);
    }
    focusPin(draft.latitude, draft.longitude);
  }

  $effect(() => {
    void places;
    syncMarkers();
  });

  $effect(() => {
    void selectedId;
    syncSelection();
  });

  $effect(() => {
    void hiddenId;
    syncHidden();
  });

  $effect(() => {
    void draft;
    refreshDraft();
  });

  onMount(() => {
    let destroyed = false;
    let resizeObserver: ResizeObserver | undefined;
    let slowTileTimer: ReturnType<typeof setTimeout> | undefined;
    void (async () => {
      const leafletModule = await (leafletPromise ?? import('leaflet'));
      leaflet = leafletModule.default;
      if (destroyed) return;
      const saved = localStorage.getItem('mapme.viewport');
      let center: [number, number] = [39.5, -98.35];
      let zoom = 4;
      if (saved) {
        try {
          const value = JSON.parse(saved);
          if (Array.isArray(value.center) && Number.isFinite(value.zoom)) {
            center = value.center;
            zoom = value.zoom;
          }
        } catch {
          // Ignore an invalid local preference.
        }
      }
      const animate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      map = leaflet.map(container, {
        zoomControl: false,
        zoomAnimation: animate,
        fadeAnimation: animate,
        markerZoomAnimation: animate
      });
      if (!saved && places.length) fitPlaces();
      else map.setView(center, zoom);
      let initialTileLoaded = false;
      const tileLayer = leaflet.tileLayer(tileUrl, {
        attribution: tileAttribution,
        maxZoom: tileMaxZoom,
        referrerPolicy: 'origin'
      });
      tileLayer.on('tileload', () => {
        initialTileLoaded = true;
      });
      tileLayer.on('tileerror', () => {
        if (initialTileState !== 'ready') initialTileState = 'slow';
      });
      tileLayer.on('load', () => {
        if (!initialTileLoaded) {
          initialTileState = 'slow';
          return;
        }
        initialTileState = 'ready';
        clearTimeout(slowTileTimer);
      });
      slowTileTimer = setTimeout(() => {
        if (initialTileState !== 'ready') initialTileState = 'slow';
      }, 8_000);
      tileLayer.addTo(map);
      leaflet.control
        .zoom({
          position: 'bottomright',
          zoomInTitle: t('map.zoomIn'),
          zoomOutTitle: t('map.zoomOut')
        })
        .addTo(map);
      leaflet.control.scale({ position: 'bottomleft', imperial: false }).addTo(map);
      // Start visible tile requests before loading the marker clustering plugin.
      await import('leaflet.markercluster');
      if (destroyed) return;
      cluster = leaflet.markerClusterGroup({
        showCoverageOnHover: false,
        maxClusterRadius: 48,
        chunkedLoading: true,
        animate,
        iconCreateFunction: clusterIcon
      });
      // The plugin opens clusters with Enter. Buttons are expected to work with Space too.
      cluster.on('clusterkeydown', (event) => {
        const { originalEvent, layer } = event as unknown as {
          originalEvent: KeyboardEvent;
          layer: import('leaflet').MarkerCluster;
        };
        if (originalEvent.key !== ' ') return;
        originalEvent.preventDefault();
        layer.zoomToBounds();
        container.focus();
      });
      map.addLayer(cluster);
      map.on('click', (event) =>
        onmapclick({ latitude: event.latlng.lat, longitude: event.latlng.lng })
      );
      map.on('moveend', saveViewport);
      const initialCenter = map.getCenter();
      onviewportchange?.({ latitude: initialCenter.lat, longitude: initialCenter.lng });
      if (!saved) centerOnCurrentLocation(true);
      syncMarkers();
      refreshDraft();
      resizeObserver = new ResizeObserver(() =>
        // Keep the visual center fixed while side panels slide in and out.
        map?.invalidateSize({ pan: true, animate: false, debounceMoveend: true })
      );
      resizeObserver.observe(container);
    })();
    return () => {
      destroyed = true;
      clearTimeout(slowTileTimer);
      resizeObserver?.disconnect();
      markersById.clear();
      appliedSelectedId = null;
      appliedHiddenId = null;
      map?.remove();
      map = null;
      cluster = null;
    };
  });
</script>

<div class="map-shell">
  <!-- Leaflet positions everything from the left, whatever the page direction. -->
  <div class="map" bind:this={container} dir="ltr" role="region" aria-label={t('map.label')}></div>
  <div class="map-tools">
    {#if places.length}
      <button
        type="button"
        onclick={fitPlaces}
        aria-label={t('map.fitPlaces')}
        title={t('map.fitPlaces')}
      >
        <Scan size={19} />
      </button>
    {/if}
    <button
      type="button"
      onclick={() => centerOnCurrentLocation()}
      disabled={locating}
      aria-label={t('map.myLocation')}
      title={t('map.myLocation')}
    >
      {#if locating}<LoaderCircle class="spin" size={18} />{:else}<LocateFixed size={18} />{/if}
    </button>
  </div>
  {#if initialTileState !== 'ready'}
    <div
      class="tile-status"
      class:slow={initialTileState === 'slow'}
      role="status"
      aria-live="polite"
      data-testid="tile-status"
    >
      <span class="tile-spinner" aria-hidden="true"></span>
      <span>
        <strong>
          {initialTileState === 'slow' ? t('map.slowTiles') : t('map.loadingTiles')}
        </strong>
        {#if initialTileState === 'slow'}
          <small>{t('map.keepTrying')}</small>
        {:else if tileProxyEnabled}
          <small>{t('map.tilesCached')}</small>
        {/if}
      </span>
    </div>
  {/if}
</div>

<style>
  .map-shell {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 0;
  }

  .map {
    width: 100%;
    height: 100%;
    min-height: 0;
  }

  .map-tools {
    position: absolute;
    z-index: 800;
    bottom: 8rem;
    right: 1.25rem;
    display: grid;
    gap: 0.55rem;
  }
  .map-tools button {
    width: 2.5rem;
    height: 2.5rem;
    display: grid;
    place-items: center;
    border: 1px solid var(--line);
    border-radius: var(--radius-md);
    background: var(--cream);
    color: var(--text-secondary);
    box-shadow: var(--shadow-float);
    transition:
      background 120ms ease,
      color 120ms ease;
  }

  .map-tools button:hover {
    background: var(--surface-muted);
    color: var(--brand-text);
  }

  .tile-status {
    position: absolute;
    z-index: 1000;
    top: 5.5rem;
    left: 50%;
    display: flex;
    max-width: min(28rem, calc(100% - 2rem));
    align-items: center;
    gap: 0.75rem;
    padding-block: 0.65rem;
    padding-inline: 0.8rem 1rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: color-mix(in srgb, var(--cream) 90%, transparent);
    box-shadow: var(--shadow-float);
    color: var(--text);
    pointer-events: none;
    transform: translateX(-50%);
    backdrop-filter: blur(10px) saturate(1.4);
    animation: tile-status-in 320ms var(--ease-out);
  }

  .tile-status.slow {
    border-color: color-mix(in srgb, var(--marigold) 55%, var(--line));
  }

  .tile-status span:last-child {
    display: grid;
    gap: 0.05rem;
  }

  .tile-status strong {
    font-size: 0.82rem;
    font-weight: 600;
    line-height: 1.25;
  }

  .tile-status small {
    color: var(--text-secondary);
    font-size: 0.72rem;
    line-height: 1.3;
  }

  .tile-spinner {
    width: 1rem;
    height: 1rem;
    flex: 0 0 auto;
    border: 2px solid color-mix(in srgb, var(--brand-text) 22%, transparent);
    border-top-color: var(--brand-text);
    border-radius: 50%;
    animation: tile-spin 0.8s linear infinite;
  }

  .tile-status.slow .tile-spinner {
    border-color: color-mix(in srgb, var(--marigold) 25%, transparent);
    border-top-color: var(--marigold);
  }

  @media (max-width: 760px) {
    :global(.map-pane.panel-open) .map-tools,
    :global(.map-pane.panel-open) .map :global(.leaflet-control-zoom),
    :global(.map-pane.panel-open) .map :global(.leaflet-control-scale) {
      display: none;
    }
    :global(.map-pane.panel-open) .map :global(.leaflet-control-attribution) {
      bottom: 1rem;
    }
    .tile-status {
      top: 8.75rem;
      width: max-content;
    }
    .map-tools {
      right: 0.8rem;
    }
  }
  @keyframes tile-spin {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes tile-status-in {
    from {
      opacity: 0;
      transform: translate(-50%, -6px);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .tile-spinner {
      animation: none;
      border-color: var(--brand-text);
    }
  }
</style>
