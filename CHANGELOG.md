# Changelog

All notable changes to Kriterion, kept short for the people who run it.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

> A box above the changes of a version means there is something to do when updating.
> Yanked versions are marked `[YANKED]`.

## [0.63.0] - 2026-12-26

Fingerprint `ee9ab7e7` — previously `52edcf83`.

> Kriterion now comes as an image: create a backup, then replace `build: .` in `docker-compose.yml` with `image: fardem/kriterion:0.63.0`. `data/`, `.env` and backups stay.
> Get `backuptool.sh` and `keytool.sh` again; the README shows the command.
> Mail is only sent with SSL/TLS or STARTTLS. A mail server that offers neither no longer works.
> The previews of all documents are made once more after the update, one after the other.
> Moving to another installation: update first, then export again. Older export files do not name the numbers that links between entries need.

### Added

- Images for `linux/amd64` and `linux/arm64` on Docker Hub: `fardem/kriterion`.
- If someone else has changed the description meanwhile, both texts are shown, with "Reload" and "Save anyway".
- Unsaved text in title and description stays in the browser tab, also after a reload or a new login.
- The search finds entries that contain every word (up to ten), even in different fields; quotation marks search the exact phrase.
- Photos can be dropped on the whole left column, images and videos on a comment, an export file on "Choose export file".
- Tiles, list and full screen show "Creating proxy"; the finished proxy appears without reloading.
- "Check connection" under "Documents" also tests the way from the browser to the Document Server.
- Enter saves in "My account", "Password", "New user", "Title", "Vocabulary" and "Search engines".
- Stars, block headers, the main photo and the drop fields work with the keyboard; screen readers hear names and states.
- The log warns when an older version opens a database that a newer version has used.

### Changed

- `docker-compose.example.yml` runs the container read-only and without extra privileges.
- The image is about 12 % smaller to download and contains the licence texts.
- Sessions end after 30 days without use, no longer 30 days after the login.
- The second step of the login has 5 minutes instead of 2, and a way back.
- A wrong password or code is shown at the field; the dialog stays open.
- Links to entries are saved without the address of the installation and work under each of its addresses.
- The preview of a document shows the first page from its top, slides as a whole.
- Up to a width of 860 pixels, the menu replaces the header with a mouse too.
- `keytool.sh` and `usertool.js` ask before every change; `ja`, `yes` and `evet` count.
- The parts of an export are called "Download"; the Turkish button no longer says "Upload".
- API: a photo upload with some unreadable photos answers 201 with `unreadable` instead of 400.
- README a third shorter, `DOCKERHUB.md` new, the manual describes this version.
- This changelog is shorter: 0.42.0 to 0.61.0 stand in one line each; the versions before 0.41.1 were never published and are gone.

### Fixed

- Entries and files fetched back from the trash keep their number, so links and bookmarks work again; only for those deleted from this version on.
- Files of an entry fetched back from the trash keep their dates and who saved them last; only if deleted from this version on.
- AVIF photos can be uploaded; so far they were refused with "Only image files are allowed."
- Deleting an account also deletes its open folders and its positions in videos; leftovers go at the next start.
- Import: links between entries pointed to wrong entries afterwards; contributions of unknown users could replace your own.
- A second import could start while one was running; behind a proxy, a running import looked like a failed one.
- With a wrong or missing key next to a database, the start names the reason and creates no new key.
- With a full disk, viewing goes on, saving names the reason, and deleting makes room.
- An upload continues by itself when Kriterion restarts behind a reverse proxy; "Try again" is back in the menu.
- An upload whose last answer gets lost counts as finished instead of "The upload was cancelled."
- One unreadable photo no longer stops the whole selection; the message names it. Large selections go out in parts.
- The file list names its files on a tablet, too.
- Text and CSV files from Windows show umlauts correctly.
- A typed due date is saved with Enter or on leaving the field; the date picker no longer saves half a date.
- A late answer in the settings no longer brings you back from the next view; a renamed criterion keeps its new name when its weight changes.
- Saving a card in the settings no longer discards changes in other cards; Escape discards a new name under "Inventory".
- "Old backups" shows a new backup at once, and "check" checks the backup of its row.
- A slow backup folder no longer stops Kriterion for everyone while the settings are open.
- `backuptool.sh` also restores backups from versions before 0.48.0.
- `usertool.js` names the reason for a refusal; `backuptool.sh restore` names a way back only if there is one.
- `keytool.sh change` keeps the owner of `.env`; without root, Kriterion did not start again afterwards.
- Dialogs keep the keyboard focus; Enter no longer confirms a question that it has opened itself.
- The list stays in place while searching; a failed search says so.
- Links open with the middle mouse button; a right click no longer opens or moves anything.

### Security

- A login request with a wrong field type, or a damaged compressed request, could stop the server without an account.
- Mail over STARTTLS could go out unencrypted if the mail server offered no TLS.
- A new password ends open invitation and reset links; redeeming a link ends earlier ones.
- `multer`, `nodemailer`, `body-parser`, `qs` and `semver` updated because of known vulnerabilities.

## [0.62.3] - 2026-10-15

Fingerprint `52edcf83` — previously `03503904`.

> Installations from before 0.24.1: the first start rebuilds every table whose defaults are still German, such as `users` with `'aktiv'`, and needs free space for a copy of it. The log names each table and the rows corrected.

### Fixed

- Databases from before 0.24.1 gave new accounts the status `aktiv` and photos the type `bild`: ✓ on a request said "This user is not active.", and such photos did not count.
- The start rebuilds these tables with the defaults of the schema and corrects rows with the old value. Links, sessions and photos stay; with a column missing, it rebuilds nothing.

## [0.62.2] - 2026-10-15

Fingerprint `03503904` — previously `15f13403`.

### Changed

- The "Type" column names 4K and 8K by their lines, such as "2160p30" and "4320p60", like "1080p30".
- In the list under "Files", codec and resolution line up in each folder, so every "·" stands below the one above.
- The README names ffmpeg in the Docker image, built with `libx264` under the GPL, and what to pass on with a built image.

### Fixed

- Approving a request could leave the account without a link while the request stayed open; every further ✓ said "This username already exists."
- ✓ now creates account, link and removal of the request in one step. It continues such a half approval; a name that belongs to another account can only be rejected.

## [0.62.1] - 2026-10-11

Fingerprint `15f13403` — previously `9c61c2fd`.

### Fixed

- `npm test` failed in the published repository with 2 of 8,717 checks: `test/selfcheck.js` read a development file that is not published.

## [0.62.0] - 2026-10-09

Fingerprint `9c61c2fd` — previously `158d91ee`.

### Added

- In the file list on a phone, videos and audio show their length between size and date.
- The "Type" column names resolution and frame rate of videos, such as "H.264 · 1080p30 · 2:41"; "4K" from 2160 lines, "i" for interlaced video.

### Changed

- The timeline names its controls and "Show all" in a line below it; above it only "mine" and "others" remain, so it starts right below "Filter".
- The touch hint of the active timeline is shorter: "Two fingers zoom · double-tap ends".
- Durations from one hour on show hours, such as "1:02:33" instead of "62:33".
- The details of existing videos are read once more in the background to learn their scan type.

## 0.42.0 to 0.61.0 — not published on their own

Installations of 0.41.1 get these changes with 0.62.0 or later.

> The first start moves all files from the database to `data/files/`; without room for them plus 1 GB, it does not start. Copy `data/files/` together with `data/`.
> The backup folder needs room for all files. Backups in a subfolder are no longer listed: move them into the mounted folder.
> "File under “Files”" is a new upload limit (default 2048 MB); set it under "Upload limits".
> Behind NPMplus, replace the locations with those from the README, "Behind a reverse proxy".
> Proxies for videos need `/tmp` in RAM, Quick Sync also `/dev/dri` (README, "Proxies for videos").
> If the old interface still shows after the update, reload once without cache (Ctrl+Shift+R).

- 0.61.0: Exports and imports take entries of any size; the timeline switches on with a double click or double tap; the first tap on a dot shows title and score.
- 0.60.0: "Password" is a card of its own; the "Backup" card judges the folder by its location on the host; one button shows the sort direction in words.
- 0.59.0: Own controls for audio with a level meter and the waveform as a slider; new card "Detail view"; old backups are cleaned up at midnight.
- 0.58.0: Photos and videos keep their file names; audio files with the photos; upload limit "Audio"; export format 23.
- 0.57.2: "Names in:" and "Words in:" choose the language to rename in; "Copy all" for recovery codes; new backups are named after the local time.
- 0.57.1: The timeline zooms; setup offers the language; errors stay until ✕; a locked sign-in page counts down.
- 0.57.0: Audio files under "Files" play with cover and waveform; two fingers zoom a photo in full screen.
- 0.56.9: One set of rules for buttons: orange for the main action, red only where data is lost; links to folders become markers.
- 0.56.8: Unsent comments survive a reload; dialogs and settings ask before typed text is lost; a restore finds category and tags by number.
- 0.56.7: Images under "Files" show in a version with 1,600 pixels; the search finds categories in every language.
- 0.56.6: Buttons for what you may not change are hidden; a transaction waits up to 5 seconds instead of failing with "database is locked".
- 0.56.5: The overview filter "◆ ★" is a bar "None · Partial · 👍".
- 0.56.4: Full screen zooms to 100 % where you click; for IPv6, the sign-in limit counts the whole /64 network.
- 0.56.3: `X-Forwarded-For` is read only from the own network; parallel sign-in attempts no longer get through before the lock.
- 0.56.2: "Extended info" is called "Info".
- 0.56.1: Own values are one filter group; full screen closes with Back and fits a phone in landscape.
- 0.56.0: The proxy bit rate can be set from 1 to 8 Mbit/s; existing proxies are replaced in the background.
- 0.55.1: "Info" shows the bit rates of a proxy.
- 0.55.0: Proxies for videos with Quick Sync or the CPU; "Reconcile" lists files without a reference and missing files; settings are sorted into sections.
- 0.54.0: "Rename …" for files; details of documents and the EXIF of images; filters "Potential" and "Rating" by your own stars.
- 0.53.0: Deleted files go to the trash and can be fetched back from backups; README and manual in three languages.
- 0.52.0: "Files" sorts, and groups by type; codec, resolution and bit rates of images and videos.
- 0.51.0: `backuptool.sh` lists, checks and restores backups; every backup writes a list of its files.
- 0.50.0: Every file is stored encrypted under `data/files/` and uploaded in chunks; videos resume where you stopped; `POST /api/items/:id/attachments` is gone.
- 0.49.0: "Tiles" and "List" under "Files"; thumbnails for documents, for which a Document Server fetches every Office file and PDF once.
- 0.48.0: Folders with a test day; uploads continue after an interruption; export format 22.
- 0.47.1: Security updates of `nodemailer` and `multer`.
- 0.47.0: Folders under "Files"; export format 21.
- 0.46.0: Videos under "Files" play in full screen and have a thumbnail.
- 0.45.0: "Files" shows tiles; upload by dropping; an entry holds 100 files instead of 20.
- 0.44.2: The link list shows the account in a column of its own.
- 0.44.1: "Copy link" on the large image of an entry.
- 0.44.0: The address of a file or photo in a text becomes a reference.
- 0.43.2: A pencil marks files you may edit; "Documents" in "Personal".
- 0.43.1: Browsers load the new interface right after an update.
- 0.43.0: Office files can be edited through the Document Server; the previous version is kept; export format 20.
- 0.42.3: A full-screen button in a file's own view.
- 0.42.2: A file's own view has no Kriterion header.
- 0.42.1: Office files open in their own view; umlauts in names of uploaded files are correct.
- 0.42.0: Word, Excel, PowerPoint and OpenDocument files can be viewed through a Document Server.

## [0.41.1] - 2026-09-25

Fingerprint `dcbfdfb6` — previously `d5aaeb21`.

### Added

- The set-password page says an admin can create a new link; the README explains how to restore a Backup.

### Changed

- Interface texts are aligned in German, English and Turkish; the role with all rights is "Owner admin".
- "Account" replaces "Zugang" and "Konto"; upload hints name the configured limit.
- The README covers installation and operation, the manual covers usage.

### Fixed

- Several English and Turkish sentences were cut off or ungrammatical.
- `.env.example` pointed to the "Encryption" card for the key value; it is on the "Metrics" card.

0.41.1 is the first public version.
