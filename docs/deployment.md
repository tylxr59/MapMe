# Deployment, proxies, and backups

## Persistent data

Everything lives under `/data`:

```text
/data/
├── database.sqlite (+ -wal, -shm)
├── uploads/
├── tile-cache/     # disposable, excluded from backups
└── backups/
```

Never run multiple MapMe containers against the same `/data` directory.

## Unraid

### From the template

Download the template from the Unraid terminal:

```sh
wget -O /boot/config/plugins/dockerMan/templates-user/my-mapme.xml \
  https://raw.githubusercontent.com/tylxr59/MapMe/main/unraid/mapme.xml
```

Then go to **Docker → Add Container**, choose **MapMe** under **Template**, and click **Apply**.

### By hand

Only the image, port, and data path are required (no Compose or env vars needed):

| Field      | Value                                |
| ---------- | ------------------------------------ |
| Name       | `MapMe`                              |
| Repository | `ghcr.io/tylxr59/mapme:latest`       |
| Port       | Host `3000` → Container `3000`       |
| Path       | `/mnt/user/appdata/mapme/` → `/data` |

## Reverse proxy

MapMe respects forwarded host and protocol headers during first-run setup.

### Nginx Proxy Manager

1. Create a **Proxy Host** forwarding over `http` to MapMe on port `3000`.
2. Enable SSL and **Force SSL**, then complete first-run setup via the final `https://` URL.
3. Keep port `3000` private if the proxy should be the only entry point.

To allow large ZIP backup restores, add this under the **Advanced** tab:

```nginx
client_max_body_size 2100m;
proxy_request_buffering off;
```

### Trusted proxy authentication

Use MapMe's built-in password option for ordinary setups. Choose **Reverse proxy** access mode only when an authenticating proxy sets the configured identity header (`Remote-User` by default), and restrict direct access to port `3000` so only trusted CIDR ranges can reach it.

## Environment variables

Normal setups use the browser setup wizard. Advanced overrides for storage, tiles, geocoding, caches, uploads, and bootstrap auth are documented in [`.env.example`](../.env.example).

> Do not enable `GEOCODING_AUTOCOMPLETE` against the public Nominatim endpoint; OSM's usage policy forbids autocomplete on public Nominatim.

## Restoring a backup via CLI

If database damage prevents the UI from starting, restore a ZIP backup from a temporary container (the previous DB and uploads are kept under `/data/backups/rollback-*`):

```sh
docker run --rm -it \
  -v /path/to/mapme-data:/data \
  ghcr.io/tylxr59/mapme:latest \
  restore-backup /data/backups/mapme-backup-....zip
```
