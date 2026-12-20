# AGENTS.md

## Stack

SvelteKit + TypeScript on Node.js 24, Leaflet (+ `leaflet.markercluster`), SQLite with FTS5, Zod validation, Sharp for images, and Playwright for E2E tests.

## Commands

```sh
cp .env.example .env
npm install
npm run dev

# Full local verification suite
npm run format:check
npm run lint
npm run check
npm test
npm run build
npm run test:e2e
```

## Conventions and pitfalls

- **Strict server boundaries.** Keep all database access under `src/lib/server/db`, validate server inputs with Zod, and add schema changes as immutable numbered files under `migrations/` (never edit applied migrations).
- **OSM & Nominatim politeness.** Always proxy raster tiles through MapMe's own origin with proper attribution and HTTP caching; never prefetch map areas; never enable `GEOCODING_AUTOCOMPLETE` against public Nominatim (1 req/sec global cap).
- **Backup & restore safety.** ZIP backups contain a consistent SQLite snapshot, uploads, SHA-256 checksums, and a manifest, and intentionally exclude `tile-cache/`. Restores must stage and verify before activating on restart, retaining `rollback-*`.
- **Single-writer SQLite.** Assume one container per `/data` directory. Changing auth credentials must invalidate existing sessions.
- **Translated, accessible UI.** Put user-facing text in every `src/lib/i18n/messages/*.ts` file and read it with `t()`; never hardcode it. Use logical CSS properties (`inset-inline-start`, `margin-inline`) so Arabic mirrors. New controls need an accessible name, and new pages or panels need an `expectAccessible` check in the E2E tests. See `docs/translations.md`.
- **Privacy.** No telemetry, analytics, or unrequested outbound network calls.

## Releases

Push a `v<version>` tag (e.g. `v1.2.3`). CI runs the test suite and publishes multi-arch (`linux/amd64`, `linux/arm64`) images with SBOM and provenance to `ghcr.io/tylxr59/mapme` (`1.2.3`, `1.2`, `1`, `latest`; prereleases publish only their exact tag).
