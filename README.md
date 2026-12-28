# Kriterion

English · [Deutsch](README-de.md) · [Türkçe](README-tr.md)

![Node](https://img.shields.io/badge/Node-22-informational)
![Docker](https://img.shields.io/badge/Docker-Compose-informational)
![Licence](https://img.shields.io/badge/Licence-MIT-informational)

A self-hosted archive for things you collect and assess: devices, materials,
models, prototypes, suppliers. Each entry holds photos, short videos, audio
files, a rating based on your own criteria, comments, test days, links and
files.

![Overview of the entries](docs/screenshots/overview.webp)

Everything stays on your own server: no account with third parties, no
telemetry, no external fonts, no CDN. The database with photos, videos and audio
files is encrypted as a whole (SQLCipher, AES-256). Each file under “Files” is
encrypted individually (AES-256-GCM) in `data/files/`, with its key in the
database.

Built with Node.js, Express, SQLCipher (`better-sqlite3-multiple-ciphers`),
`sharp`, `nodemailer`, `mediainfo.js`, `exif-reader` and ffmpeg. The frontend
uses no framework.

This file covers installing and running Kriterion, the [manual](manual.md)
covers using it.

**Contents**

- [Features](#features)
- [Who it is for](#who-it-is-for)
- [Initial installation](#initial-installation)
- [Configuration](#configuration)
- [The key](#the-key)
- [Backup](#backup)
- [Update](#update)
- [Behind a reverse proxy](#behind-a-reverse-proxy)
- [Document Server](#document-server)
- [Proxies for videos](#proxies-for-videos)
- [Commands on the server](#commands-on-the-server)
- [Troubleshooting](#troubleshooting)
- [Custom scripts against the API](#custom-scripts-against-the-api)
- [How this code was written](#how-this-code-was-written)
- [Licence](#licence)

## Features

| | |
|---|---|
| Entries | title, description, category, tags, links, photos, short videos and audio files |
| Files | up to 2 GB per file, adjustable to 4 GB; an interrupted upload continues; folders, tiles or list, thumbnails also for text, Office and PDF; deleted files stay in the trash for 30 days |
| Video and audio | playback in the browser, continues where it stopped; on request a smaller proxy in H.264, also for `mkv`, `avi`, `wmv` and `flv`; technical details as in MediaInfo |
| Office | view and edit through a [Document Server](#document-server) |
| Rating | your own criteria with 1 to 5 stars and a weight, from these a weighted average |
| Comments | note, report or task with a due date, plus images and videos |
| Test days | dated, with score and tags |
| Compare | several entries side by side, criterion by criterion |
| Search and filter | full text across title, description, category, tags, links and comments; filters can be saved as a view |
| Multiple users | three roles, every contribution with its author, second factor |
| Backup | encrypted, while running, restored with one command; plus a JSON export |
| Languages | English, German, Turkish |

![Entry with photos and rating](docs/screenshots/entry.webp)
![Entries side by side](docs/screenshots/compare.webp)
![Files of an entry](docs/screenshots/files.webp)
<img src="docs/screenshots/phone.webp" alt="Kriterion on a phone" width="300">

## Who it is for

For one person or a small group who know each other, with a server or NAS that
runs Docker. Not for many unknown users.

- Criteria apply to all entries of an installation. Several subject areas need
  several installations.
- The encryption protects the files on the disk, not the users from each other.
  The operator can read everything.
- Without the key the data is lost. There is no recovery.
- Email is optional. Without it, invitation links and reset links are passed on
  by hand.

## Initial installation

Requirement: Docker with Docker Compose, on `amd64` or `arm64`. Kriterion needs
two files:

```bash
mkdir kriterion && cd kriterion
curl -fsSLo docker-compose.yml https://raw.githubusercontent.com/fardem/kriterion/main/docker-compose.example.yml
curl -fsSLo .env https://raw.githubusercontent.com/fardem/kriterion/main/.env.example
docker compose up -d
```

`.env` must exist, even if every value in it stays empty. The image comes from
[Docker Hub](https://hub.docker.com/r/fardem/kriterion). Kriterion is then
reachable at `http://<server>:3100`. On the first visit, the language, a user
name and a password (at least ten characters) are set. This account is the owner
admin. Everything else is set up in the interface, see the [manual](manual.md).

[Restoring a backup](#restoring-a-backup) and [changing the
key](#changing-the-key) need two scripts from the image:

```bash
docker compose run --rm --no-deps kriterion cat backuptool.sh > backuptool.sh
docker compose run --rm --no-deps kriterion cat keytool.sh > keytool.sh
chmod +x backuptool.sh keytool.sh
```

### Building the image yourself

```bash
git clone https://github.com/fardem/kriterion.git && cd kriterion
cp docker-compose.example.yml docker-compose.yml && cp .env.example .env
sed -i 's#image: fardem/kriterion:.*#build: .#' docker-compose.yml
docker compose up -d --build
```

Both scripts are then already in the folder. Update: `git pull`, then the last
line again.

## Configuration

| File | Setting | if empty or unchanged |
|---|---|---|
| `.env` | `ENCRYPTION_KEY`: key of the database | the key is in `data/encryption.key`, see [The key](#the-key) |
| `.env` | `BEHIND_PROXY=1`: reverse proxy with HTTPS in front | direct access, see [Behind a reverse proxy](#behind-a-reverse-proxy) |
| `.env` | `PUBLIC_ADDRESS`: address from outside, such as `https://kriterion.example.com` | no links by email, no self-registration |
| `.env` | `DOCUMENT_SERVER_…` and `INTERNAL_ADDRESS` | no [Document Server](#document-server) |
| `docker-compose.yml` | port, the left one in `"3100:3000"` | 3100 |
| `docker-compose.yml` | backup folder: volume and `BACKUP_DIR` | `./kriterion-backup`, see [Backup](#backup); without `BACKUP_DIR` no backup is possible |
| `docker-compose.yml` | `TZ`: time zone of the log and of the names of new backups | `Europe/Berlin` |
| `docker-compose.yml` | `tmpfs` and `devices`: memory and Quick Sync for the proxies | 2 GB, the CPU converts, see [Proxies for videos](#proxies-for-videos) |

A change takes effect with `docker compose up -d`. An invalid address appears as
a warning in the log; the start continues.

The mail account is set up in the interface, in the “Mail delivery” card. Mail
is only sent encrypted, with SSL/TLS or STARTTLS; if the mail server offers
neither, nothing is sent.

## The key

Without `ENCRYPTION_KEY`, the first start creates a key and stores it as
`data/encryption.key` next to the database. Anyone who copies `data/` then has
the data and the key together. Moving the key into `.env`:

1. Copy the value from `data/encryption.key` or from the “Version and
   encryption” card (visible only to the owner admin).
2. Enter it in `.env`: `ENCRYPTION_KEY=<value>`
3. `docker compose up -d`
4. The log shows `Key loaded from ENCRYPTION_KEY.` Only then delete
   `data/encryption.key`.

Also keep the key in a password manager. **`.env` and `data/` do not belong in
the same backup.** Another value in `.env` does not open the database; only
`keytool.sh` changes the key.

### Changing the key

Needed if someone else may have obtained the key, for example with a copy of
`data/`.

```bash
./keytool.sh show
./keytool.sh change
```

`show` changes nothing. `change` asks first, stops Kriterion, copies `.env` to
`.env.before-key-change-<timestamp>` and `data/` without `data/files/` to
`../kriterion-data-before-key-change-<timestamp>`, changes the key and starts
again. If the change fails, Kriterion stays stopped and the output names the way
back.

- Older backups open only with the old key. It belongs in the password manager;
  it is in the copies, and in `.env` as a comment if it came from there.
- Create a new backup right away. Passwords and sessions stay valid.
- Files in `data/files/` keep their key. Anyone with an old copy of the database
  and the old key can still read them. Protection: delete the file and upload it
  again.

## Backup

| | Backup | Copy of `data/` | JSON export |
|---|---|---|---|
| purpose | emergency, while running | emergency, with the server stopped | moving, passing on |
| complete | yes | yes | no: entries only, files up to the limit “Preview and export up to” |
| readable | only with the key | only with the key | **by anyone, not encrypted** |

Backup and JSON export are started under Settings › Backup. While the database
is being written, Kriterion does not respond; the card names the time
beforehand. For a copy of `data/`, stop Kriterion first (`docker compose stop`).

The backup folder holds one `kriterion-<timestamp>.sqlite` per backup with the
list of its files, and in `kriterion-files/` every file from `data/files/` once.
It needs space for the database and all files. It is better placed outside the
project folder, best on another disk; in `docker-compose.yml`, only the left
side changes:

```yaml
      - ../kriterion-backup:/app/backup
```

### Restoring a backup

- `./backuptool.sh list` shows all backups with time, version, files, key and
  schema.
- `./backuptool.sh show 2` shows the content and the difference from the running
  state.
- `./backuptool.sh check 2` also shows whether the backup can be restored.
- `./backuptool.sh restore 2` checks, asks, stops Kriterion, creates a backup of
  the current state, restores the chosen one and starts again. The output ends
  with the command that leads back. If the running database cannot be read,
  there is no backup of it and no way back.

The selection is the number from `list` (1 is the newest), the time from the
name (`YYYY-MM-DD-hh-mm-ss`, shortened down to the date) or the local time
(`DD.MM.YYYY hh:mm`).

If `restore` fails, Kriterion stays stopped, and the message names the call that
completes it. A backup opens only with the key it was created with: if it is
older than a key change, first enter the old value as `ENCRYPTION_KEY`.

A single deleted file needs no `restore`: in the entry, the owner admin fetches
it back with “Deleted files …” from the trash or from a backup.

## Update

Create a backup first. The [CHANGELOG](CHANGELOG.md) lists what changes; a box
at the top of a version names what there is to do. Then set the new version in
`docker-compose.yml`:

```yaml
    image: fardem/kriterion:0.63.0
```

```bash
docker compose pull && docker compose up -d
```

The “Version and encryption” card shows the version. Then get `backuptool.sh`
and `keytool.sh` again as in the [installation](#initial-installation). A fixed
version is better than `latest`: it only changes when you change it.

**Going back:** set the old version in `docker-compose.yml`, run
`docker compose pull` and restore the backup from before the update with
`./backuptool.sh restore <timestamp>`. This starts the old version.

**From your own build to the image:** create a backup, replace the line
`build: .` in `docker-compose.yml` with the line `image:` from above and run the
command of the update. `data/`, `.env` and the backups stay; the source code in
the folder is no longer needed. The lines from `read_only` to `cap_add` in
`docker-compose.example.yml` restrict the container and are optional.

## Behind a reverse proxy

Expose Kriterion to the outside only over HTTPS, and then set `BEHIND_PROXY=1`
in `.env`. For nginx:

```nginx
server {
    listen 443 ssl;
    server_name kriterion.example.com;
    ssl_certificate     /etc/letsencrypt/live/kriterion.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/kriterion.example.com/privkey.pem;

    client_max_body_size 4g;
    proxy_read_timeout 1h;
    gzip on;
    gzip_types application/json;

    location / {
        proxy_pass http://127.0.0.1:3100;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_request_buffering off;
        proxy_buffering off;
    }
}
```

- `client_max_body_size`: an import sends the whole export file in one request,
  an upload up to 40 photos. Kriterion checks its own limits itself.
- `proxy_read_timeout`: an import with many photos takes several minutes.
  Without this line, nginx reports 504 after 60 s, and the import continues.
- The two `buffering` lines: otherwise nginx stores photos, files and videos
  unencrypted in temporary files.

Kriterion takes the address of the caller from the last entry of
`X-Forwarded-For` if the connection comes from a private network. **Anyone who
reaches port 3100 from there can set the header and get around the sign-in rate
limit.** With the proxy on the same server, `"127.0.0.1:3100:3000"` in
`docker-compose.yml` closes this way. Changing `BEHIND_PROXY` signs out everyone
who is signed in over HTTPS.

**CrowdSec** (AppSec) rejects requests over 10 MB with 403. In NPMplus, create a
location with `~` and the path
`^/api/(import|uploads/[0-9a-f]+|(items|comments)/[0-9]+/(photos|videos|audio|comments|images))$`
under “Custom Locations”, with the same target as the host, and switch on
“Disable Crowdsec Appsec” and “Disable Request Buffering” there. A second one
with `^/api/attachments/[0-9]+/raw$` gets “Disable Response Buffering”. No curly
braces in the path: nginx would read them as a block. For CrowdSec or fail2ban,
`POST /api/login` answers with 401 (wrong name or password), 429 (too many
attempts) and 403 (account locked).

## Document Server

With Euro-Office or OnlyOffice, Kriterion shows and edits `docx`, `doc`, `odt`,
`rtf`, `xlsx`, `xls`, `ods`, `pptx`, `ppt` and `odp`, up to the limit “Preview
and export up to”. Images, PDF and text need no Document Server. Setting it up:
[Euro-Office documentation](https://github.com/Euro-Office/documentation).

**Every Office file and every PDF is stored unencrypted in the cache of the
Document Server**, even if nobody opens it: it renders the thumbnail of the
first page.

On the Document Server, `JWT_SECRET` needs at least 32 characters. In the same
Docker network as Kriterion it also needs `ALLOW_PRIVATE_IP_ADDRESS=true`,
otherwise it fetches no file from there. For this case, in Kriterion's `.env`:

```sh
DOCUMENT_SERVER_ADDRESS=https://office.example.com
DOCUMENT_SERVER_SECRET=<value>
DOCUMENT_SERVER_INTERNAL_ADDRESS=http://euro-office:80
INTERNAL_ADDRESS=http://kriterion:3000
```

`DOCUMENT_SERVER_SECRET` is the value of `JWT_SECRET`. The browser uses
`DOCUMENT_SERVER_ADDRESS`. The two internal addresses are for the way between
the containers; without them, `DOCUMENT_SERVER_ADDRESS` and `PUBLIC_ADDRESS`
apply. Two Compose files need a shared network (`networks:` with
`external: true`).

Then switch the display on under Settings › Installation › “Documents”. “Check
connection” checks the way between the two servers and from the browser.

## Proxies for videos

For videos under “Files”, Kriterion creates a smaller version on request, the
proxy: H.264 with AAC, at most 1080 pixels on the shorter side. The browser
plays the proxy, “Download” delivers the original. The owner admin switches this
on under Settings › Installation › “Proxy” and sets the bit rate there.

A video gets a proxy if one of these applies: more than 1080 pixels on the
shorter side, not H.264 with 8 bit and 4:2:0, audio not AAC, MP3 or Opus, more
than 12 Mbit/s, or the extension `mkv`, `avi`, `wmv` or `flv`. Backup and export
do not contain proxies; Kriterion creates them again.

ffmpeg writes the proxy to `/tmp`, in RAM. Without this line, Kriterion does not
convert:

```yaml
    tmpfs:
      - /tmp:size=2g
```

A proxy that does not fit is not created. 2 GB last for about 50 minutes at
5 Mbit/s, the default. If the server swaps memory to disk, part of the proxy can
end up there unencrypted.

**Quick Sync:** an Intel graphics unit encodes faster. On an N100, one hour of
4K at 60 frames per second took about 30 minutes, with the CPU two to two and a
half hours. In `docker-compose.yml`:

```yaml
    devices:
      - /dev/dri:/dev/dri
```

The server needs the firmware for the kernel driver `i915`: on Debian 12
`firmware-misc-nonfree` (from `bookworm-backports`: `firmware-intel-graphics`),
on Debian 13 `firmware-intel-graphics`; restart the server afterwards. The
“Proxy” card names the driver or the reason why the CPU converts. On `arm64`,
the CPU always converts.

## Commands on the server

These commands run in the folder with `docker-compose.yml` and ask before every
change. They print German text and accept `yes`, `ja` and `evet`. Changes to
users and to the key appear in the security log.

| Command | Effect |
|---|---|
| `docker compose exec kriterion node usertool.js list` | users, role, second factor |
| `docker compose exec kriterion node usertool.js password <name>` | set a new password; all sessions of the user end |
| `docker compose exec kriterion node usertool.js twofactor <name>` | switch off the second factor |
| `docker compose exec kriterion node usertool.js remove <name>` | remove the account; entries and contributions stay |
| `docker compose exec kriterion node usertool.js owner <name>` | make a user an owner admin |
| `./keytool.sh show`, `change` | show or change the key, see [Changing the key](#changing-the-key) |
| `./backuptool.sh list`, `show`, `check`, `restore` | view and restore backups, see [Restoring a backup](#restoring-a-backup) |

If the container is not running, `docker compose run --rm` takes the place of
`docker compose exec`.

## Troubleshooting

The log: `docker compose logs --tail 30 kriterion`

| Situation | Solution |
|---|---|
| Nobody can get in any more | `usertool.js password <name>`, see [Commands on the server](#commands-on-the-server) |
| Phone and recovery codes lost | `usertool.js twofactor <name>` |
| Start stops with `No key:` or `does not open` | enter the key of this database in `.env`; nothing was changed, no new key was created |
| Warning about the key next to the database although `ENCRYPTION_KEY` is set | `.env` was not read; check the file |
| `No space left on the disk` | free up space, start again; nothing is lost |
| `Not enough space to move` at the start | files move from the database to `data/files/`; free up the space the log names |
| `WARNING: this is version …` | an older version runs on a newer database, see [Update](#update) |
| Upload: “larger than the reverse proxy in front lets through” | raise the limit in the proxy (`client_max_body_size`) |
| Upload: “The reverse proxy in front refused the request (403)” | look in the log of the proxy; for CrowdSec see [Behind a reverse proxy](#behind-a-reverse-proxy) |
| Import ends with 504 | it continues: look at the overview after a few minutes, do not start it again |
| Test email: “The mail server does not offer STARTTLS” | choose SSL/TLS in the “Mail delivery” card, usually port 465 |

## Custom scripts against the API

Write requests need a CSRF token. The server sets it at sign-in as the cookie
`kriterion_csrf` (over HTTPS behind a proxy: `__Host-kriterion_csrf`). Its value
goes into the header `x-csrf-token`, otherwise the answer is 403:

```bash
curl -c cookies.txt -X POST http://<server>:3100/api/login \
  -H 'content-type: application/json' -d '{"user":"<name>","password":"<password>"}'
TOKEN=$(awk '/kriterion_csrf/ { print $7 }' cookies.txt)
curl -b cookies.txt -X POST http://<server>:3100/api/items \
  -H 'content-type: application/json' -H "x-csrf-token: $TOKEN" -d '{"title":"<title>"}'
```

| Request | Effect |
|---|---|
| `POST /api/items/<id>/uploads` with `filename`, `size`, `modified` (ms since 1970) | starts an upload; returns `id` and `received` |
| `PUT /api/uploads/<id>` with `content-type: application/octet-stream` and `upload-offset: <received>` | one chunk of 8 MB; the answer to the last one is the entry |
| `PUT /api/attachments/<id>` with `filename` | renames your own file; the extension stays |
| `GET /api/attachments/<id>/info`, `GET /api/photos/<id>/info` | “Info” on images, video, audio, Office and PDF as JSON |

## How this code was written

Written with [Claude Code](https://claude.com/claude-code), August to
December 2026. Idea, concept and design: [Faruk
Demirtaş](https://github.com/fardem). The product photos in the screenshots are
AI-generated.

## Licence

Kriterion is under the MIT licence, see [LICENSE](LICENSE). It may be used,
modified, passed on and sold; the licence text and the copyright notice go with
it. No warranty, no liability.

The Docker image also contains ffmpeg and `libx264` (GPL), `libvips` (LGPL) and
other software under its own licences. [THIRD-PARTY.md](THIRD-PARTY.md) names
each licence, the place of its text in the image and the source code.
