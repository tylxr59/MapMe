<p align="center">
  <img src="static/favicon.svg" alt="MapMe logo" width="96" height="96">
</p>

<h1 align="center">MapMe</h1>

<p align="center">
  A private, self-hosted map for saving and organizing the places you want to remember.
</p>

<p align="center">
  <a href="https://github.com/tylxr59/MapMe/releases/latest">Latest release</a> ·
  <a href="https://github.com/tylxr59/MapMe/pkgs/container/mapme">Docker image</a> ·
  <a href="docs/deployment.md">Deployment guide</a> ·
  <a href="LICENSE">MIT License</a>
</p>

---

MapMe is a personal place-bookmarking app built around a map. Save restaurants, trailheads, scenic pull-offs, shooting ranges, or anywhere else worth finding again with photos, notes, ratings, and custom categories. It runs in a single container with one `/data` directory, with no ads, analytics, or external database.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/map-dark.png">
  <img src="docs/screenshots/map-light.png" alt="MapMe showing saved places in Seattle, with a searchable sidebar and category pins on the map" width="100%">
</picture>

## Highlights

- **Map-first browsing.** Filter the map by category, list, or rating. Favorites have a heart on their pin and appear first whether you sort by rating, recent updates, or name.
- **Light and dark modes.** Choose a theme beside Settings or let MapMe follow your device.
- **Custom categories and rich entries.** Save coordinates, addresses, visit dates, ratings, notes, links, photos, and Lucide category icons.
- **Private tiles and optional search.** Proxies and caches OpenStreetMap tiles through your own server, with rate-limited Nominatim address lookup.
- **Portable data and verified backups.** Import from GeoJSON, CSV, KML, or GPX (including OsmAnd Favorites); export GeoJSON/CSV or create checksummed ZIP backups anytime.
- **Five languages.** English, 简体中文, हिन्दी, Español, and العربية, chosen from your browser or in Settings. [Add another](docs/translations.md).
- **Accessible.** Built for keyboards and screen readers, and tested against WCAG 2.2 AA rules with axe.
- **Flexible access.** Choose a shared password, trusted-proxy auth, or no sign-in on a private network during first-run setup.

## On mobile

<p align="center">
  <img src="docs/screenshots/mobile-map.png" alt="Seattle map with clustered places and category filters" width="32%">
  <img src="docs/screenshots/mobile-library.png" alt="Mobile sidebar with saved places, ratings, and favorites" width="32%">
  <img src="docs/screenshots/mobile-details.png" alt="Kerry Park in dark mode with its favorite pin, rating, and directions" width="32%">
</p>

## Quick start

Open `http://your-server:3000` after starting to finish first-run setup in the browser (no environment variables needed). Finish setup before exposing MapMe to an untrusted network, and never point two containers at the same `/data` directory.

### Docker

```sh
docker run -d --name mapme --restart unless-stopped \
  -p 3000:3000 -v mapme-data:/data \
  ghcr.io/tylxr59/mapme:latest
```

### Docker Compose

Uses the [`compose.yaml`](compose.yaml) in this repo:

```sh
curl -O https://raw.githubusercontent.com/tylxr59/MapMe/main/compose.yaml
docker compose up -d
```

### Unraid

Download the template from the Unraid terminal:

```sh
wget -O /boot/config/plugins/dockerMan/templates-user/my-mapme.xml \
  https://raw.githubusercontent.com/tylxr59/MapMe/main/unraid/mapme.xml
```

Then go to **Docker → Add Container**, choose **MapMe** from the **Template** dropdown, and click **Apply**.

See [docs/deployment.md](docs/deployment.md) for manual Unraid setup, Nginx Proxy Manager / reverse proxy config, environment variables, and CLI backup restores.

## Troubleshooting

- **Check container health:** Run `curl http://localhost:3000/healthz` and `docker logs mapme`.
- **Large backup restores fail behind a proxy:** Raise your proxy's upload body limit (see [docs/deployment.md](docs/deployment.md#nginx-proxy-manager)).
- **Address search returns nothing:** Nominatim may be rate-limited or disabled; map clicks, coordinates, and manual addresses still work.
- **Everyone was signed out:** Changing access settings under **Settings → General** invalidates existing sessions by design.

## License

MIT. See [LICENSE](LICENSE). Built on [OpenStreetMap](https://www.openstreetmap.org/), [Leaflet](https://leafletjs.com/), and [Lucide](https://lucide.dev/).
