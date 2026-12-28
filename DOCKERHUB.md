# Kriterion

A self-hosted archive for things you collect and assess: devices, materials,
models, prototypes, suppliers. Each entry holds photos, short videos, audio
files, a rating based on your own criteria, comments, test days, links and
files.

![Overview of the entries](https://raw.githubusercontent.com/fardem/kriterion/main/docs/screenshots/overview.webp)

- Compare, filter and search entries; interface in English, German and Turkish
- Several users with three roles and a second factor
- Database and files encrypted (AES-256), encrypted backups while running
- Files up to 2 GB each, adjustable to 4 GB; videos also as a smaller proxy
- Optional: Office files through Euro-Office or OnlyOffice
- No account with third parties, no telemetry

## Start

```bash
mkdir kriterion && cd kriterion
curl -fsSLo docker-compose.yml https://raw.githubusercontent.com/fardem/kriterion/main/docker-compose.example.yml
curl -fsSLo .env https://raw.githubusercontent.com/fardem/kriterion/main/.env.example
docker compose up -d
```

Open `http://<server>:3100` and create the first account. The key of the
database is in `data/encryption.key`; without it the data is lost.

Or without any file from GitHub, in the folder that is to hold the data:

```bash
docker run -d --name kriterion --restart unless-stopped -p 3100:3000 \
  -v "$PWD/data:/app/data" -v "$PWD/kriterion-backup:/app/backup" \
  -e BACKUP_DIR=/app/backup -e TZ=Europe/Berlin --tmpfs /tmp:size=2g \
  fardem/kriterion
```

To update, run `docker pull fardem/kriterion` and `docker rm -f kriterion`, then
the same command again in the same folder.

Two scripts restore a backup and change the key. They need the installation with
Compose and are in the image:

```bash
docker compose run --rm --no-deps kriterion cat backuptool.sh > backuptool.sh
docker compose run --rm --no-deps kriterion cat keytool.sh > keytool.sh
chmod +x backuptool.sh keytool.sh
```

## Tags

| Tag | |
|---|---|
| `x.y.z` | one version; recommended |
| `x.y` | the newest version of a series |
| `latest` | the newest version |

Images for `linux/amd64` and `linux/arm64`.

## Update

Create a backup first (Settings › Backup) and read the
[changes](https://github.com/fardem/kriterion/blob/main/CHANGELOG.md). Then set
the new version in `docker-compose.yml` and run:

```bash
docker compose pull && docker compose up -d
```

To go back, set the old version, run `docker compose pull` and restore the
backup from before the update with `./backuptool.sh restore <timestamp>`.

## Volumes, port and settings

| | |
|---|---|
| `/app/data` | database, files and key |
| `/app/backup` | backups; the path is in `BACKUP_DIR` |
| `/tmp` | `tmpfs`, for the proxies of videos |
| port `3000` | HTTP; put a reverse proxy with HTTPS in front for access from outside |
| `ENCRYPTION_KEY` | key of the database; empty: `data/encryption.key` |
| `BEHIND_PROXY` | `1` behind a reverse proxy with HTTPS |
| `PUBLIC_ADDRESS` | address from outside, needed for email and self-registration |

[`docker-compose.example.yml`](https://github.com/fardem/kriterion/blob/main/docker-compose.example.yml)
and [`.env.example`](https://github.com/fardem/kriterion/blob/main/.env.example)
list all settings. The README has a complete block for
[nginx](https://github.com/fardem/kriterion#behind-a-reverse-proxy).

![Entry with photos and rating](https://raw.githubusercontent.com/fardem/kriterion/main/docs/screenshots/entry.webp)

![Entries side by side](https://raw.githubusercontent.com/fardem/kriterion/main/docs/screenshots/compare.webp)

![Files of an entry](https://raw.githubusercontent.com/fardem/kriterion/main/docs/screenshots/files.webp)

## Links

- [Source code and README](https://github.com/fardem/kriterion)
- [Manual](https://github.com/fardem/kriterion/blob/main/manual.md)
- [Report a problem](https://github.com/fardem/kriterion/issues)

## Licence

Kriterion is under the MIT licence. The image also contains ffmpeg and `libx264`
(GPL), `libvips` (LGPL) and other software under its own licences:
[THIRD-PARTY.md](https://github.com/fardem/kriterion/blob/main/THIRD-PARTY.md).
