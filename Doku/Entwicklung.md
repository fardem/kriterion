# Kriterion — Entwicklung

Aufbau, Datenmodell, Sicherheit der Auslieferung, Oberfläche, Prüfstand und
Veröffentlichen. Feste Entscheidungen, Stolpersteine und offene Punkte stehen in
`Entscheidungen.md`, die Regeln für Texte und Code in `CLAUDE.md`, der Betrieb in
`README.md`, die Bedienung in `manual-de.md`.

## Aufbau des Ordners

| Datei | Inhalt |
|---|---|
| `server.js` | Routen und Auslieferung |
| `auth.js` | Anmeldung, Sitzungen, Token, Sicherheitsprotokoll |
| `db.js` | Verbindung zur verschlüsselten Datei, Prüfung beim Start |
| `schema.js` | Schema der Datenbank und der Vergleich eines Backups damit |
| `backup.js` | Backups am Ablageort: Ort, Liste, Regel, Lockfile, Kopie der Dateien |
| `keys.js` | Schlüssel lesen, erzeugen, prüfen |
| `attachments.js` | Anhänge: Auslieferung, Vorschau, Verschlüsselung der Dateien auf der Platte |
| `docserver.js` | Document Server: Betrachter, Editor, Vorschaubilder |
| `images.js` | Bildableitungen: Kachel und mittlere Variante |
| `batchrun.js` | Bestandsläufe in einem eigenen Thread |
| `mail.js` | Versand über SMTP |
| `twofactor.js` | zweiter Faktor, TOTP nach RFC 6238 |
| `log.js` | Containerprotokoll: Zeitstempel und Name |
| `usertool.js` | Zugangsverwaltung auf dem Server |
| `keytool.js`, `keytool.sh` | Schlüsselwechsel bei angehaltener Instanz |
| `backuptool.js`, `backuptool.sh` | Backups ansehen und zurückspielen |
| `videoproxy.js` | Proxys für Videos: Auswahl, Weg, Aufruf von ffmpeg, Test von Quick Sync |
| `public/` | `index.html`, `app.js`, `style.css`, `theme.js`, `favicon.svg`, drei Sprachdateien |
| `test/`, `testbench.js`, `counterproof.js` | Prüfstand und Gegenproben |
| `tools/comments.js`, `tools/segments.js` | zählen Kommentarzeilen, trennen Code von Text; der Prüfstand nutzt beide |
| `tools/dictionary.json` | deutsche Namensteile; der Prüfstand sucht damit deutsche Bezeichner im Code |
| `tools/ux/` | Testumgebung für Prüfungen in Edge; `screenshots.js` erzeugt die Bilder |
| `docs/screenshots/` | die fünf Bilder für README und Docker Hub |
| `.github/workflows/` | Prüfstand bei jedem Push, Image bei einem Tag |

Das Frontend kommt ohne Framework und ohne Build aus. Sieben
Laufzeitabhängigkeiten, festgelegt über `package-lock.json`; dazu ffmpeg im
Image.

## Datenmodell

Die Datei heißt `katalog.sqlite`. Der Name bleibt auch nach einer Umbenennung
des Projekts: ein anderer Name ließe den Start eine leere Neuinstallation
annehmen.

Jede Transaktion beginnt mit `BEGIN IMMEDIATE` (`open()` in `db.js`). Mit
`BEGIN` scheitert eine Transaktion, die erst liest und dann schreibt, sofort mit
`SQLITE_BUSY`, wenn eine andere Verbindung schreibt: der Worker in
`batchrun.js`, `usertool.js` oder ein Test. Der Busy-Timeout von 5 s greift dann
nicht. Gemessen: 1 ms statt 5.016 ms.

Die Startschritte in `db.js` laufen nur im Haupt-Thread: Schema, Prüfung der
Spalten, Neubau von Tabellen mit alten Vorgabewerten (`renewDefaults()`, nur
wenn keine Spalte fehlt), Indizes, Trigger, Adressen gelöschter Accounts,
Rückfall auf den Eigentümer, Vorgaben und Version in `settings`, Nummerierung
der Kriterien. Der Worker in `batchrun.js` öffnet nur die Verbindung.
`usertool.js` und `keytool.js` führen die Startschritte aus; sie müssen
wiederholbar bleiben. `backuptool.js` lädt `db.js` nicht.

- `items`: Titel, Beschreibung, Getestet- und Abgelehnt-Merkmal, Kategorie. Zur
  Ablehnung gehören `rejected_at`, `rejected_reason` und `rejected_by`; alle
  drei dürfen leer sein. `items.favorite` wird nicht beschrieben.
- `item_pins`: Favoriten je Benutzer und Eintrag, nur für markierte Einträge.
  Der Papierkorb hält im Eintrag die Namen aller bestehenden Accounts mit
  Favorit (`favorites`); beim Wiederherstellen bekommt jeder seinen zurück. Die
  Exportdatei nennt nur den eigenen (`favorite`), der Import liest `favorites`
  nicht.
- `photos`: Original, Kachel, mittlere Variante, Reihenfolge. `focus_x`,
  `focus_y` und `zoom` steuern den quadratischen Ausschnitt der Vorschau; das
  Original wird nicht geschnitten. Videos und Audiodateien stehen in derselben
  Tabelle (`kind`: `image`, `video`, `audio`); `data` ist dann die Datei, `thumb`
  und `medium` kommen aus Standbild oder Cover.
- `photo_names`: Name beim Hochladen; ohne Zeile gilt ein Ersatzname.
  `photo_waveforms`: Wellenform einer Audiodatei der Bildleiste, wie
  `attachment_waveforms`.
- `links`: Adressen mit Reihenfolge und Verfasser.
- `test_days`, `test_day_tags`: ein Testtag je Eintrag, Tag und Benutzer, mit
  Gesamtnote und eigenen Tags.
- `rating_criteria`, `ratings`: gemeinsame Kriterien mit Reihenfolge, Gewicht
  (`weight`, 0,2 bis 2, Vorgabe 1) und `phase` (`before` für Potenzial, `after`
  für Bewertung). Ein Name ist über beide Phasen eindeutig. `ratings.set_at`
  hält die letzte Setzung für die Glocke und hat keinen Vorgabewert;
  eingespielte Bewertungen stehen ohne Zeitpunkt da.
- `product_categories`, `tags`, `item_tags`.
- `category_names`, `criterion_names`: Namen von Kategorien und Kriterien je
  Sprache. Ohne Zeile gilt der Name der Grundtabelle.
- `comments`: Art (`kind`), Anpinnung (`pinned`), Fälligkeit (`due_date`, Text
  `JJJJ-MM-TT`, `NULL` ohne Datum), Bearbeitungszeitpunkt und `images_removed`,
  die Zahl der Bilder und Videos, die ein anderer als der Verfasser entfernt hat.
- `comment_mentions`: wen ein Kommentar markiert, als Nummer des Accounts; ein
  frei gewordener Name zeigte sonst auf den Falschen. `handle` ist die
  Schreibweise im Text.
- `comment_images`, `comment_videos`: Bilder und Videos in Kommentaren, Videos
  mit Standbild und Dauer.
- `attachments`: angehängte Dateien mit Verfasser. Der Inhalt liegt unter
  `data/files/` (`disk_files`); `data` ist `x''`. Dateien aus alten
  Datenbanken mit Inhalt in `data` legt `relocate()` nach dem Start dorthin;
  vor `listen` prüft `relocationRoom()` den Platz und beendet den Start mit
  Code 1, wenn er für diese Dateien und `DB_SPARE` nicht reicht.
- `attachment_editing`: Bearbeiten über den Document Server: `edit_all`
  („Bearbeiten durch alle“) und die Zähler `revision` (Teil des Schlüssels im
  Editor, steigt am Ende einer Sitzung) und `saves` (Teil des Schlüssels im
  Betrachter, steigt mit jeder gespeicherten Fassung). `revision` steigt auch beim
  Zurückholen aus dem Papierkorb und bei der ersten Speicherung einer Sitzung aus
  der Zeit davor: ein Schlüssel steht nie für zwei Fassungen.
- `attachment_previous`: die Fassung vor der letzten Bearbeitung, eine je
  Datei. `session_key` ist die Sitzung, deren erste Speicherung sie abgelegt
  hat. Nicht im Export.
- `attachment_thumbs`: Kachel einer Bild-, Video- oder Audiodatei, 512 × 512 WebP
  wie bei Fotos. Entsteht beim ersten Abruf von `?size=thumb`, bei einem Video aus
  dem Standbild, bei Audio aus dem Cover; `thumb` ist `NULL`, wenn `sharp` die
  Datei nicht lesen kann. Nicht im Export. Dazu das
  Vorschaubild eines Dokuments: Text als SVG über `sharp`, Office und PDF als
  PNG der ersten Seite vom Document Server (`docserver.firstPage()`). Es
  entsteht nur in der Warteschlange `docTilesSoon()`, nie beim Abruf: beim
  Hochladen, nach dem Speichern aus dem Editor und dem Tausch mit der vorigen
  Fassung, nach Import und Papierkorb, nach dem Start, stündlich und beim
  Einschalten des Document Servers. `NULL` steht, wenn der Document Server mit
  `-3`, `-5`, `-9` oder `-10` absagt, `sharp` kein Bild liefert oder die Datei über
  „Vorschau und Export bis“ (`large`) liegt.
- `attachment_mediums`: Fassung einer Bilddatei mit 1.600 px an der langen
  Seite, WebP, für Vollbild und Vorschau (`?size=medium`). Entsteht beim ersten
  Abruf. `medium` ist `NULL`, wenn das Bild nicht größer ist, animiert ist oder
  `sharp` es nicht lesen kann; dann liefert `/raw` das Original zum Anzeigen.
  Nicht im Export und nicht im Papierkorb.
- `attachment_stills`: Standbild und Dauer eines Videos unter „Dateien“, im
  Browser erzeugt, 1600 px WebP. Setzen darf nur, wer die Datei hochgeladen
  hat (`PUT /api/attachments/:id/still`, nur für Videos). Bei Audiodateien
  das eingebettete Cover, geschrieben von `makeMedia()`: JPEG und PNG bis
  `limitBytes('photo')` unverändert, andere Formate über `sharp` als JPEG. Bei
  mehreren Covern gilt das erste. Im Papierkorb und im Export.
- `attachment_waveforms`: Wellenform einer Audiodatei, 1.024 Werte der
  mittleren Lautstärke (RMS) je Abschnitt zu je 1 Byte; `waveSvg()` zeichnet
  das Mittel je Balken hoch 1,5. Werte anderer Länge gelten als fehlend
  (`wavePeaksOut()`). Der Browser berechnet sie mit Web Audio (`decodeAudioData`) beim
  Hochladen; fehlt sie, holt sie der Browser dessen nach, der die Datei
  hochgeladen hat. Setzen darf nur er (`PUT /api/attachments/:id/waveform`).
  Gespeichert werden Werte und kein Bild: das Vollbild zeichnet sie in den
  Farben des Farbschemas mit Abspielkopf. Im Papierkorb, im Export und im
  Backup.
- `attachment_media`: die Infos zu einem Bild, Video oder einer Audiodatei als JSON
  (`general`, `video`, `audio`, `image`, `orientation`, `exif`), gelesen mit
  `mediainfo.js` in der Warteschlange `mediaSoon()`: nach dem Upload, nach
  Import und Papierkorb, beim Start und stündlich für alle Dateien ohne Zeile.
  Nicht lesbare stehen in `MEDIA_FAILED` und warten bis zum nächsten stündlichen
  Lauf. Ausrichtung und EXIF liest `sharp` mit `exif-reader` aus dem
  ersten Stück (1 MiB); `orientation` steht immer da, eine Zeile ohne sie liest
  die Warteschlange bei Bildern einmal nach. GPS steht nur als `gps: true` oder
  `false`, ohne Koordinaten.
  Fehlt die Zeile, liest `GET /api/attachments/:id/info` sofort.
  `inMediaTurn()` lässt immer nur eine Analyse laufen. Nicht im Export und
  nicht im Papierkorb.
- `attachment_changes`: je Datei höchstens eine Zeile mit `file_modified`
  (`File.lastModified` beim Hochladen, UTC), `saved_at` und `saved_by` (die
  letzte Speicherung im Document Server, `users[0]` des Rückrufs, nur wenn die
  Nummer ein Account ist). Eine eigene Tabelle statt neuer Spalten an
  `attachments`: eine fehlende Spalte meldet `schemaDifferences()`, eine fehlende
  Tabelle legt der Start an. Reist im Papierkorb in `content` mit, ebenso
  `attachments.created_at` und beide Zähler aus `attachment_editing`; nicht im Export.
  „Infos“ zu Dokumenten liest `GET /api/attachments/:id/info` bei jedem Aufruf
  aus Kriterion und aus der Datei (`documentFacts()` in `attachments.js`).
- `photo_media`: dasselbe für Fotos, Videos und Audiodateien des Eintrags, aus
  `photos.data` einmal ganz gelesen (`makePhotoMedia()`). Dieselbe Warteschlange
  nimmt sie nach den Dateien: nach dem Upload und nach einem Import, beim Start
  und stündlich für Fotos ohne Zeile. Fehlt die Zeile, liest
  `GET /api/photos/:id/info` sofort. Nicht im Export.
- `folders`: Ordner unter „Dateien“ mit Name (1 bis 80 Zeichen), Verfasser und
  Zeitpunkt; `AUTOINCREMENT`, damit ein Upload auf einen gelöschten Ordner nie
  in einem neuen mit derselben Nummer landet. `test_day_id`: ein eigener
  Testtag desselben Eintrags, je Testtag höchstens ein Ordner (`UNIQUE`); wird
  der Testtag gelöscht, bleibt der Ordner (`ON DELETE SET NULL`). Im Export
  steht `testDay` als Stelle im Feld `testDays`.
- `folder_open`: je Account und Ordner eine Zeile, wenn der Ordner offen steht;
  ohne Zeile ist er zu. Das Anlegen eines Ordners legt die Zeile für den
  Verfasser an. Nicht im Export.
- `video_positions`: die gemerkte Stelle je Account und Video oder Audiodatei in
  Sekunden, mit genau einer von `attachment_id`, `photo_id` und `comment_video_id`
  (je ein Teilindex `UNIQUE`). Unter 10 s und im letzten Stück (5 %, mindestens 10
  s) löscht `PUT /api/video-positions` die Zeile. Nicht im Export.
- `attachment_folders`: je Datei höchstens ein Ordner; ohne Zeile steht sie
  ohne Ordner. Im Export steht je Datei `folder` als Stelle im Feld `folders`
  des Eintrags.
- `import_numbers`: Nummer in einer Exportdatei (`old`) und Nummer hier
  (`fresh`), je Quelle und Art. Ein weiterer Teil desselben Exports findet so
  die Einträge, auf die seine Texte verweisen. „Ersetzen“ leert die Tabelle.
- `uploads`: offene Uploads in Stücken mit Name unter `data/files/upload/`,
  Schlüssel (`file_key`), angenommenen Bytes (`received`) und letzter Anfrage
  (`touched_at`). Verfällt nach 24 h ohne Anfrage, nach 15 min ohne erste.
- `disk_files`: je Datei auf der Platte eine Zeile mit Name aus 32 Hexzeichen,
  Klartextgröße, Stückgröße (1 MiB), `large` für Dateien über „Vorschau und Export
  bis“ und `file_key`. Besitzer ist genau einer von `attachment_id` (aktuelle
  Fassung), `previous_of` (vorige Fassung) und `trash_id` (Papierkorb).
  `attachments.data` und `attachment_previous.data` sind dann `x''`.
- `disk_files_gone`: die Löschliste. `sweepDisk()` in `server.js` löscht die Dateien
  dieser Namen erst nach einem vollständigen Checkpoint; fehlt dafür der Platz,
  genügt ein fsync der WAL-Datei. Ein Proxy steht dort als `proxy/<Name>`. Ohne die
  Liste löschen `sweepUploadDir()` und `sweepProxyDir()` Dateien ohne Zeile unter
  `upload/` und `proxy/`, dazu `DELETE /api/files/unknown` und
  `backuptool.js restore`.
- `proxy_files`: je Datei auf der Platte höchstens ein Proxy, Schlüssel ist
  `disk_file_id`. `state` ist `ready` mit Name unter `data/files/proxy/`,
  Größe, `file_key` und Pixeln, oder `failed` mit `reason` (letzte Zeile von
  ffmpeg, `tmpSpace`, `space` oder `timeout`) und ohne Datei. Die Zeile hängt
  an `disk_files` und nicht an `attachments`: im Papierkorb behält
  `disk_files` die Datei über `trash_id`, beim Wiederherstellen bekommt sie die
  neue Nummer des Anhangs. `ON DELETE CASCADE` löscht die Zeile mit der Datei;
  der Trigger `proxy_files_gone` trägt den Namen in die Löschliste ein. Das Backup
  enthält die Zeilen, aber nicht die Dateien; `proxyFilesThere()` löscht beim Start
  Zeilen ohne Datei, und der Proxy entsteht neu. Nicht im Export.
- `proxy_rates`: das `-b:v`, mit dem ein Proxy entstand, Schlüssel ist
  `disk_file_id` von `proxy_files` mit `ON DELETE CASCADE`. Eine eigene Tabelle,
  weil einer bestehenden Datenbank eine neue Spalte in `proxy_files` fehlte.
  Fehlt die Zeile oder weicht der Wert von `videoBitRate()` ab, gilt der Proxy als
  veraltet.

**Trigger auf `disk_files`**, beim Start angelegt und bei abweichendem Text
ersetzt: `disk_files_orphaned` trägt eine Zeile ohne Besitzer in die Löschliste
ein und löscht sie; `disk_files_held` verhindert, dass eine lebende Datei ihren
Besitzer wechselt, außer zur vorigen Fassung derselben Datei; `disk_files_kept`
verhindert das Löschen einer Zeile mit Besitzer. `recursive_triggers` bleibt 0.

**Verzeichnisse:** `data/files/<Name>` hält je Datei die Stücke, jedes mit
AES-256-GCM verschlüsselt (Nonce aus Stücknummer, AAD der Name), 16 Bytes Marke
je Stück. `data/files/upload/` hält Uploads und Dateien, die noch nicht
committet sind, `data/files/proxy/` die Proxys, verschlüsselt wie die Dateien. Alle
drei Verzeichnisse haben den Modus `0700`. Im Backup-Ordner stehen die Kopien unter
`kriterion-files/`, dazu je Backup eine Liste `kriterion-<zeitpunkt>.files`. Das
Lockfile `kriterion-files/.lock` gilt während eines Backups, beim Zurückholen und
Löschen von Dateien, beim Aufräumen alter Backups und während
`backuptool.js restore`.

- `settings`: globale Einstellungen, darunter Titel, Vokabular, Suchmaschinen
  und das Verfahren der Bildablage (`imageStore`).
- `user_settings`: siebzehn persönliche Schlüssel je Benutzer (`PERSONAL_KEYS`),
  darunter Filter, Ansichten, Bezugspunkt der Glocke, Farbschema,
  Schriftgröße, Blockanordnung und Kacheln oder Liste (`filesView`).
- `users`: scrypt-Hash, Rolle (`user` < `admin` < `owner`), Adresse, Status,
  letzte Anmeldung. Gelöschte Benutzer bleiben als Zeile mit
  `status = deleted` und dem Namen `deleted-<id>`.
- `sessions`: aktive Anmeldungen. Die Karte „Meine Sitzungen" adressiert sie
  über eine abgeleitete Kennung, nie über den Sitzungsschlüssel.
- `login_attempts`: Zähler der Anmeldebremse je Adresse (IPv6 je /64) und je
  Name. Liegt in der Datenbank, damit ein Neustart eine Sperre nicht aufhebt.
  Zeilen ohne neuen Versuch werden nach einer Stunde gelöscht.
- `tokens`: Einladungs- und Rücksetzlinks, gespeichert als SHA-256. Sieben Tage
  gültig, nach dem ersten Öffnen noch 15 Minuten (`startTokenDeadline()`), einmal
  einlösbar; abgelaufene Zeilen werden nach dreißig Tagen gelöscht.
- `requests`: Anfragen der Registrierung. Unbestätigte verfallen nach 24
  Stunden. Höchstens zwanzig offene, je Adresse eine.
- `two_factor`, `two_factor_codes`: TOTP-Geheimnis im Klartext (es wird
  nachgerechnet, nicht verglichen) und acht Wiederherstellungscodes als
  SHA-256. Verbrauchte Codes bleiben als Zeile stehen. Hier läuft keine Frist.
- `security_log`: Zeitpunkt, Vorgang, Handelnder, Ziel und ein Merkmal aus
  einer festen Liste. Kein Freitext, keine Adresse. Leeres `actor` heißt
  „über `usertool.js` oder `keytool.js`“, außer bei `login.fail` und bei
  `backup.delete` mit dem Merkmal `daily` (Aufräumen um Mitternacht). 180 Tage.
- `trash`, `trash_bytes`: Papierkorb. Je gelöschtem Eintrag eine Zeile mit dem
  Paket im Austauschformat, die Bytes aus der Datenbank (Fotos, Videos,
  Kommentarbilder, Standbilder) in der zweiten Tabelle. Dateien auf der Platte
  bleiben über `disk_files.trash_id`; das Paket nennt ihren Namen (`data_stored`).
  Eine einzeln gelöschte Datei ist eine Zeile mit `content.kind = 'file'`: Eintrag
  (Nummer, `created_at`, Titel), Ordner, Verfasser und Angaben der Datei als
  JSON. Standbild und Inhalt aus der Datenbank stehen als Teil 0 und 1 in
  `trash_bytes`; der Inhalt auf der Platte bleibt über `disk_files.trash_id`.
  Außer dem Papierkorb lesen „Gelöschte Dateien …“
  (`GET /api/items/:id/deleted-files`), `GET /api/stats` für die Größe und
  `GET /api/maintenance` für fehlende Dateien diese Tabellen.

Verfasser tragen sieben Tabellen: `items`, `comments`, `test_days`, `ratings`,
`links`, `attachments`, `folders`, jeweils in `user_id`. `items.rejected_by` gibt
ein Recht: die Begründung umschreiben darf nur dieser Account.
`attachment_changes.saved_by`, `trash.deleted_by`, `security_log.actor` und
`security_log.target` halten einen Vorgang fest, kein Recht. `ON DELETE SET NULL`
greift nur bei einem `DELETE` von Hand. Bestand ohne Verfasser bleibt ohne
Verfasser. `mayChange()` lässt dort nur Admins zu (Eintrag ändern, Beiträge
löschen), `selfOnly()` niemanden (Kommentartext, Note, Datei- und Ordnername).

## Sicherheit der Auslieferung

Keine hochgeladene Datei darf im Browser als Webseite laufen. Änderungen an
`attachments.js` müssen diese Punkte halten:

1. Der vom Browser gemeldete Typ wird gespeichert und angezeigt, aber nie
   ausgeliefert. Der ausgelieferte Typ kommt unter „Dateien“ aus einer eigenen
   Liste nach Dateiendung.
2. Unbekanntes geht als `application/octet-stream` hinaus. Die Liste enthält
   kein HTML, XHTML, XML und SVG.
3. `Content-Disposition: attachment` ist die Vorgabe. `inline` nur für Bilder,
   Videos, Audiodateien und PDF (`INLINE_ALLOWED`) und bei Dateien unter „Dateien“
   nur auf ausdrückliche Anforderung. Medien der Bildleiste und in Kommentaren
   gehen immer `inline` hinaus, mit dem Typ aus den ersten Bytes
   (`setImageHeader()`).
4. `X-Content-Type-Options: nosniff`, auch für die ganze Anwendung.
5. `Content-Security-Policy: default-src 'none'; sandbox` auf jeder
   Anlagen-Antwort (`securityRule()`); Audio und Video dazu `media-src 'self'`,
   sonst spielt die Datei direkt im Tab nicht. PDF: Punkt 8.
6. Der Dateiname im Header wird bereinigt: keine Zeilenumbrüche, keine
   Anführungszeichen, Umlaute über `filename*=UTF-8''`.
7. Text, Markdown, CSV und Log gehen als JSON hinaus und werden als Text in die
   Seite gesetzt.
8. PDF läuft in einem `iframe` ohne `sandbox`-Attribut; Chrome und Edge
   sperren ihren PDF-Betrachter in einem solchen Frame. Den Schutz gibt die
   Antwort: `Content-Security-Policy: default-src 'none'; sandbox allow-scripts`
   (`securityRule()` in `attachments.js`). Das Dokument bekommt damit eine
   leere Herkunft und liest weder Cookies noch die Seite der Anwendung.
   Geprüft am 6. Oktober 2026 in Edge 154: PDF sichtbar, `document.cookie` und
   `parent.document` ergeben `SecurityError`.

Fotos: beim Hochladen entscheidet `sharp`. Nur JPEG, PNG, WebP, GIF, TIFF und AVIF
werden angenommen (`gridImage()`). AVIF meldet `sharp` als `heif`, HEIC auch, kann es
aber nicht lesen; den Unterschied nennt `typeFromBytes()` an den Marken in `ftyp`.
Animiertes AVIF liest `sharp` nicht. Beim Ausliefern entscheiden die ersten Bytes,
nicht die Spalte `photos.mime_type`.

Videos: MP4, M4V und MOV an `ftyp`, WebM am EBML-Kopf. `typeFromBytes()` liest bei
`ftyp` auch die kompatiblen Marken, höchstens 256 Bytes. Das Standbild läuft durch
dieselbe Prüfung wie ein Foto.

Audio: unter „Dateien“ kommt der Typ aus der Endung (`AUDIO_TYPES` in
`attachments.js`). In der Bildleiste entscheidet der Inhalt (`audioContent()` in
`server.js`); die Endung zählt nur bei `m4a` und `weba`. Das
Cover liest `mediainfo.js` mit `coverData`; `coverStill()` in `server.js`
nimmt es nur, wenn `sharp` es als Bild liest.

Bilder in Kommentaren gehen durch `sharp` und werden neu kodiert gespeichert.
Anhänge werden nicht nach Typ gefiltert; eine Positivliste ließe sich durch
Umbenennen umgehen. Die Sicherheit hängt an der Auslieferung.

Content-Security-Policy der Anwendung (`CSP_APP` in `server.js`):
`default-src 'self'`, `img-src 'self' data: blob:`, `script-src 'self'`,
`frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'none'`,
`frame-src 'self'` für die PDF-Vorschau, `media-src 'self' blob:` für das
Standbild vor dem Hochladen. `style-src` enthält `'unsafe-inline'`, weil die
Oberfläche `style="…"`-Attribute setzt; `script-src` enthält es nicht. Ist
`DOCUMENT_SERVER_ADDRESS` gesetzt, steht diese Adresse zusätzlich in `script-src`
und `frame-src`.

Links im Kommentartext: die Zerlegung erkennt nur `http://`, `https://`, `www.` und
die Kurzform `#/item/<Nummer>` (`COMMENT_LINK`). Vor dem Setzen von `href` wird
zusätzlich gegen `MARKUP_TARGET` geprüft: `http(s)://` oder diese Kurzform.
Text kommt über `createTextNode`, nie über `innerHTML`. Beide Prüfungen sind im
Prüfstand einzeln abgedeckt.

Die `.docx`-Vorschau entpackt mit `zlib` und liest `word/document.xml` als
Text.

## Kurzvideos

Das Standbild erzeugt der Browser beim Hochladen und schickt es mit; für
Kurzvideos läuft kein ffmpeg. MediaInfo liest nur die Angaben für „Infos“. Folge:
ein Kurzvideo, das der Browser nicht abspielt, lässt sich nicht hochladen. ffmpeg
im Image wandelt nur Videos unter „Dateien“ um (Abschnitt „Proxys“).

Vorgabe 20 MB je Video. Gemessen: 50 MB aus der verschlüsselten Datenbank zu
lesen dauert rund 0,5 s, weil SQLite eine BLOB-Zeile ganz in den Speicher
liest. Ausgeliefert wird in Ranges.

## Proxys

Ein Video unter „Dateien“ bekommt einen Proxy, wenn `needsProxy()` in
`videoproxy.js` es verlangt; die Angaben kommen aus `attachment_media`. Die
Warteschlange `proxySoon()` nimmt frisch analysierte und gerade abgespielte
Videos vor den Bestand, den Bestand beim Einschalten, nach einer neuen Bitrate
und stündlich, fehlgeschlagene nur beim Start. Im Bestand kommen veraltete
Proxys nach den fehlenden. Es läuft immer eine Umwandlung, mit Priorität 19
über `nice -n 19`.
`os.setPriority()` reicht dafür nicht: Docker gibt root kein `CAP_SYS_NICE`, und
ffmpeg läuft unter einer anderen Nummer.

- **Bitrate:** `videoBitRate(base, v)` rechnet aus der Einstellung `proxyRate`
  (Mbit/s für 1920 × 1080 bei 30 Bildern je Sekunde, 1 bis 8, Vorgabe 5) mit
  Pixeln des Proxys und Bildrate im Verhältnis, höchstens 10 Mbit/s.
  `proxyPixels()` steht in `videoproxy.js` neben der Skalierung `SCALE`.
- **Ersatz:** Ein veralteter Proxy spielt weiter, bis der neue fertig ist.
  Schlägt der neue fehl, bleibt der alte, und `PROXY_KEPT` hält das Video bis
  zum Neustart oder zur nächsten Bitrate aus der Warteschlange; in die Tabelle
  kommt kein Fehler. Nach dem Tausch hält `holdFormer()` den alten Proxy eine
  Stunde für Anfragen mit seinem `v`: Ein laufendes Abspielen läse sonst ab der
  nächsten Anfrage die neue Datei hinter dem `moov` der alten. Danach löscht ihn
  `sweepProxyDir()`, nach einem Neustart sofort.
- **Weg:** A dekodiert und kodiert mit Quick Sync, B dekodiert mit der CPU und
  kodiert mit Quick Sync, C nur mit der CPU (`libx264`). Scheitert A, folgt B.
  `probe()` prüft Quick Sync einmal je Start mit zwei Sekunden `testsrc2`.
- **ffmpeg** läuft nur, wenn Kriterion root ist, unter der Nummer 65534 mit der
  Gruppe von `/dev/dri/renderD128` und mit leerer Umgebung. Es liest das
  Original über `http://127.0.0.1:<Port>/<Marke>`, Port und Marke je Lauf;
  `originalServer()` entschlüsselt Stück für Stück. Es schreibt in ein
  Verzeichnis unter `/tmp` mit den Rechten 0700. Ohne `tmpfs` unter `/tmp`
  wandelt Kriterion nicht um.
- **Danach** verschlüsselt `sealProxy()` die Ausgabe wie einen Upload nach
  `data/files/proxy/` und löscht das Verzeichnis. Abbruch nach der Dauer des
  Videos mal 4 plus 10 Minuten, beim Ausschalten und beim Beenden.
- **Auslieferung:** `?size=proxy` an `/raw` über `sendDiskFile()`; fehlt die
  Datei oder lässt sie sich nicht entschlüsseln, fällt die Zeile weg, und das
  Video wartet wieder. `proxyFilesThere()` tut dasselbe beim Start für Zeilen
  ohne Datei, etwa nach dem Zurückspielen eines Backups.
- **Infos:** `proxyInfo()` misst bei jedem Aufruf die Bitraten von
  Video und Audio am fertigen Proxy: `proxyRates()` liest ihn mit
  `sealedReader()` wie `readPartsOf()` eine Datei und gibt ihn an MediaInfo,
  in der Reihe der Analysen (`inMediaTurn()`). Gespeichert wird nichts.
- **Die vier Endungen** `mkv`, `avi`, `wmv` und `flv` analysiert die
  Warteschlange; als Video gelten sie erst mit fertigem Proxy
  (`playsAsVideo()`).

Im Prüfstand ersetzt `test/ffmpeg.js` ffmpeg: es liest das Original über die
Adresse und schreibt eine kleine MP4 mit dem SHA-256 des Originals, der
Umgebung, der Priorität und den Argumenten. Ihr `moov` gibt in `stsz` die
Größen an, aus denen MediaInfo die verlangten `-b:v` und `-b:a` errechnet.

## Telefon: Breite der Seite

Ist ein Element breiter als der Bildschirm, wird am Telefon die ganze Seite so
breit. Chrome legt dann auch `position: fixed` in dieser Breite an, das Vollbild
eingeschlossen; man sieht nur einen Ausschnitt. Gefunden mit der Knopfzeile im
Kopf von „Dateien“ (707 px, Seite 719 statt 412 px). Seither:

- Zeilen mit Knöpfen brechen um (`flex-wrap`), statt `flex-shrink: 0` zu tragen.
- Solange das Vollbild offen ist, rollt auch `html` nicht
  (`html:has(> body.lb-open)`); nur `html` und `body` zusammen halten die
  Breite bei der des Bildschirms.
- Im Vollbild rollt der Streifen nur sich selbst; `scrollIntoView()` rollte
  auch die Seite.

Prüfen in Chromium mit `Emulation.setDeviceMetricsOverride` (412 × 915,
`mobile: true`): `innerWidth` und `document.documentElement.scrollWidth` müssen
412 sein.

## Vollbild: Verlauf, Fokus und Gesten

- `openLightbox()` legt mit `history.pushState()` einen Eintrag mit derselben
  Adresse und `{ lightbox: n }` an. `popstate` schließt das Vollbild, außer der
  Eintrag, auf dem der Browser danach steht, ist der eigene.
- ✕, Esc und das Löschen des letzten Bildes nehmen den Eintrag mit
  `history.back()` zurück. Ein Wechsel der Adresse löst vor `hashchange`
  ebenfalls `popstate` aus (Chromium 1194, jsdom); `route()` ruft dafür nichts.
- Beim Öffnen werden alle Kinder von `body` außer Meldungen `inert`. Dialoge und
  Meldungen, die danach aufgehen, bleiben frei. Den Fokus bekommt das Vollbild
  selbst (`tabindex="-1"`), ohne Rahmen; Tab erreicht ✕ als ersten Knopf. Die
  Leertaste spielt Video und Audio, solange der Fokus auf dem Vollbild selbst
  steht; auf ✕ schließt sie. Beim Schließen geht der Fokus an das Element zurück,
  das ihn vorher hatte.
- Ein Wisch zählt nur mit einem Finger. Auf dem Video zählt er außer im
  unteren Streifen mit der Zeitleiste (60 px); auf der Wellenform einer
  Audiodatei zählt er nicht. Neben das Bild schließt nur ein Klick, dessen
  `pointerdown` von der Maus kam.
- Zoom: Das Bild wird über `width` vergrößert, die Bühne rollt. Am Desktop
  zeigt ein Klick das Original in 100 %; Ziehen verschiebt, ein Klick mit
  weniger als 5 px Bewegung kehrt zurück. Der Doppeltipp führt auf das
  2,5-Fache der eingepassten Größe, höchstens auf das Original in
  Gerätepixeln. Zwei Finger zoomen mit `transform` und Ursprung zwischen den
  Fingern; die Seite selbst zoomt nicht (`touch-action: pan-x pan-y` am Vollbild).
  Über der Größe der 1.600-px-Fassung lädt das Original. Bis es geladen ist,
  bleibt die bisherige Fassung stehen; nach 300 ms erscheint eine
  Ladeanzeige.
- Pfeile am Touchgerät: über Fotos verschwinden sie nach 3 s ohne Berührung
  (`.lb-idle`), während ein Video spielt sofort (`.lb-playing`). Ein Tipp aufs
  Bild oder Video zeigt sie 3 s lang (`.lb-arrows`). Der Doppeltipp zeigt sie
  nicht.
- Knopfleiste am Telefon: eine Zeile, waagrecht rollbar, ohne Rollbalken.
  `.more-before` und `.more-after` blenden den Rand über 24 px aus. 9 px
  Abstand: mit Roboto ragt bei 411 px und einem Video mit Proxy der letzte
  Knopf zu 51 % heraus.

## Bildablage

Fotos werden unverändert gespeichert. Ausnahme ist PNG: je nach Verfahren wird
es als WebP abgelegt.

| Verfahren | Wirkung |
|---|---|
| PNG | keine Umkodierung |
| WebP verlustfrei | `nearLossless` 60, Vorgabe |
| WebP verlustbehaftet | Qualität 90, nur für Fotos sinnvoll |

Gemessen an 100 Bildschirmfotos: WebP verlustfrei ist rund zwei Drittel kleiner
als PNG, größte Abweichung eines Farbwerts 2 von 255. Verlustbehaftet ist bei
Text ein Vielfaches größer als verlustfrei (VP8 gegen VP8L). Ein PNG, das als
WebP größer wäre, bleibt PNG.

Kachel 512 × 512 (Qualität 82) und mittlere Variante 1600 px lange Kante
(Qualität 78), beide immer WebP. Sie kosten rund 7 % mehr Speicher und sparen
beim Blättern etwa den Faktor 100 an Übertragung.

## Reverse Proxy: Cookies je Anfrage

Ohne `BEHIND_PROXY` liest Kriterion keinen `X-Forwarded-`Header, jede Anfrage gilt
als direkt. Mit `BEHIND_PROXY` hängen Cookiename, `Secure` und
`Strict-Transport-Security` an `X-Forwarded-Proto` der einzelnen Anfrage
(`viaProxy()` in `auth.js`):

| | über HTTPS | direkt über HTTP |
|---|---|---|
| Sitzungscookie | `__Host-kriterion_session` | `kriterion_session` |
| CSRF-Cookie | `__Host-kriterion_csrf` | `kriterion_csrf` |
| `Secure` | ja | nein |
| `Strict-Transport-Security` | `max-age=31536000` | nein |

Aus `X-Forwarded-For` gilt der letzte Eintrag: der Proxy hängt die Gegenstelle
hinten an. Gelesen wird der Kopf nur, wenn die Verbindung aus dem eigenen Netz
kommt (`PRIVATE_PEER` in `auth.js`: Loopback, private Netze, 100.64.0.0/10, ULA,
Link-local); sonst gilt die Adresse der Verbindung.

**Anmeldebremse.** Ein Zähler je Benutzername verzögert nur und sperrt nie. Die
Sperre, ihr Zähler und die Warteschlange gelten je Adresse, bei IPv6 je /64
(`addressBlock()` in `auth.js`); eine Adresse mit IPv4-Teil (`::ffff:a.b.c.d`)
zählt einzeln. Je Adresse läuft nur eine Prüfung von Passwort oder Code zur
Zeit (`brakeTurn()` in `server.js`): zwischen `checkThrottle()` und
`noteFailure()` liegt scrypt, parallele Anfragen sähen sonst denselben
Zählerstand. Das gilt für die Anmeldung, den zweiten Schritt, `/api/confirm`,
`PUT /api/account` und die Routen des zweiten Faktors. Eine gelungene Anmeldung,
`/api/confirm` und das Einlösen eines Links setzen den Zähler der Adresse zurück, der
Bestätigungslink der Registrierung nicht.

## Prüfstand

```bash
npm install                  # holt zusätzlich jsdom
npm test
node testbench.js Rechte     # nur Gruppen mit „Rechte" im Namen
TESTBENCH_TIME=1 npm test    # Zeit je Gruppe
```

Der Prüfstand startet echte Server mit verschlüsselten Datenbanken in
temporären Verzeichnissen. `./data` bleibt unberührt. Am Ende stehen die zehn
teuersten Gruppen.

`npm test` endet rot, wenn eine Prüfung scheitert oder ein Modul abbricht.
Ein Abbruch steht als „✗ Das Modul … ist abgebrochen“ im Log und in der Liste
„ROT“ am Ende.

`counterproof.js` baut einzelne Stellen zurück und prüft, dass der zugehörige
Test scheitert: `node counterproof.js 2 2062 2063`. Die erste Zahl ist die Zahl
der Spuren (1 bis 4), danach folgen Nummern oder Teile von Namen. Eine einzelne
Zahl gilt als Zahl der Spuren. Jede Gegenprobe lässt den ganzen Prüfstand
laufen, rund 10 min. Ein Hintergrundbefehl in Claude Code endet ohne eigenes
`timeout` nach 30 min.

### Prüfen im Browser

Prüfungen in Edge laufen mit der Testumgebung in `tools/ux/`: Beispieldaten,
fünf Gerätegrößen, Edge mit H.264. Einrichten und Ablauf stehen in
`tools/ux/README.md`. Edge und die Schriften installiert `tools/ux/setup.sh`
einmal je Container.

### Prüfschalter

Senkt Kosten, die beim Prüfen nur Zeit kosten. Gelesen wird nur diese Form:

```
KRITERION_TESTBENCH=pruefstand:scrypt=1024:mail=40:brake=10
```

| Wert | senkt | Untergrenze |
|---|---|---|
| `scrypt=<N>` | Kostenstufe von scrypt (ausgeliefert 16384) | 1024, Zweierpotenz |
| `mail=<Teiler>` | die drei Mailfristen (20 s, 7 s, 7 s) | 100 ms |
| `brake=<Teiler>` | Wartezeit der Anmeldebremse, nicht ihre Schwellen | 10 ms |

Für die Dateien auf der Platte, nur in `server.js`:

| Wert | Wirkung |
|---|---|
| `free=<MB>` | freier Platz statt `statfs` |
| `statfail=1` | `statfs` scheitert |
| `clock=<s>` | die Uhr der Uploads geht so viele Sekunden vor |
| `hold=<ms>` | Halt vor dem Schreiben unter `upload/`, in der Umlagerung, vor dem Schreiben des Imports und vor jeder Kopie des Backups |
| `midnight=<ms>` | Abstand der Läufe, die alte Backups löschen, statt um Mitternacht |
| `mountinfo=1` | Datei `mountinfo` neben `DATA_DIR` statt `/proc/self/mountinfo` |
| `spill=<Zeichen>` | Länge, ab der der Import einen Base64-String in eine Datei schreibt, statt 1.048.576 |
| `run=<ms>` | Abstand der Läufe statt einer Stunde |
| `relocate=<ms>` | Wartezeit, bis die Umlagerung eine gescheiterte Datei wieder versucht, statt einer Minute |
| `checkwait=<ms>` | Wartezeit von `GET /api/maintenance` auf die Prüfung der Datenbank statt 20 s |
| `ffmpeg=1` | `test/ffmpeg.js` statt ffmpeg, ohne root und ohne `tmpfs` |
| `proxyhold=<ms>` | Frist, in der ein ersetzter Proxy bleibt, statt einer Stunde |

Für `backuptool.js`: `stop=<Schritt>` bricht `restore` nach Schritt 3, 5 oder 6
ab.

Für `test/ffmpeg.js`:

| Wert | Wirkung |
|---|---|
| `qsv=1` | Quick Sync kodiert; `qsv=2` nur ohne feste Bitrate; ohne Wert startet der Treiber nicht |
| `ffmpegfail=1` | jede Umwandlung scheitert; `ffmpegfail=2` nur Weg A |
| `ffmpeghold=<ms>` | Halt vor dem Schreiben |

Ein gesetzter Schalter steht beim Start im Protokoll (`TEST SWITCH ACTIVE`).

## Knöpfe und Hinweise

Gilt für jede Stelle der Oberfläche, auch für neue. Die prüfbaren Regeln hält
die Gruppe „Knopfarten“ in `test/release_056.js` fest; eine Ausnahme braucht
dort einen Eintrag.

1. Primär `.btn.btn-accent`: die eine Hauptaktion einer Einheit (Dialog,
   Formular, Karte, Abschnitt, Editor), beschriftet mit einem Verb. Nie für
   Schließen oder Löschen.
2. Sekundär `.btn`: Nebenaktion auf gleicher Ebene und der Knopf neben einem
   Feld („+ Anlegen“, „+ Hinzufügen“, „+ Bild/Video“).
3. `.btn.btn-ghost`: „Abbrechen“, wenn der Dialog eine Aktion anbietet,
   „Schließen“, wenn er nur etwas zeigt.
4. Gefahr `.btn.btn-danger`: jede Aktion mit Datenverlust, auch in Karten und
   Leisten. `confirmBox()` bekommt `kind` immer: `'danger'` nur bei
   Datenverlust, sonst `'accent'`. Bei `'danger'` steht der Fokus auf
   „Abbrechen“.
5. Symbolknopf mit Rahmen (`.icon-btn`, `.lb-btn`): Werkzeuge und ✕ zum
   Schließen einer Ebene, oben rechts.
6. Zeilenaktion `.mact` in einer Größe: Stift, ✕ nur für Schließen, Leeren und
   Entfernen aus einer Zuordnung (Tag, Ansicht, Sitzung), Papierkorb
   (`ICON_DELETE`) für Löschen. In Listen der Einstellungen am Desktop mit
   Deckkraft 0,5, über der Zeile ganz; im Eintrag und mit Touch immer ganz.
7. Text-Link `.link-btn`: Navigation und harmlose Auswahl. Nie „Speichern“.
   „Löschen“ nur als roter Link in der Auswahlleiste.
8. Genau ein Wert aus 2 bis 5: verbundene Leiste `.pills.seg`, solange sie in
   eine Zeile passt, sonst Pillen. Eingeschaltet orange gefüllt, auch
   „Kacheln · Liste“. Mehrere Werte: getrennte `.pill`.
   Häkchen sind orange (`accent-color`).
9. Felder: `.select` sieht aus wie `.input.input-sm`, außer `.asort` und
   `.user-role-sel`. In `.row-in` mit `.input` sind Feld und Knopf gleich hoch.
10. Einzelwerte speichern sofort. Formulare mit mehreren Feldern oder Passwort
    haben „Speichern“ und zeigen „nicht gespeichert“.
11. Deaktiviert: eine Regel für alle Bedienelemente, Deckkraft 0,42 und
    `cursor: not-allowed`, kein Hover.
12. Rot (`.warn-box`, `.mail-bad`) nur für Fehler und Gefahr. Hinweise ohne
    Gefahr stehen in `.plain-box`; eine freiwillige Funktion, die aus ist,
    steht in `.mail-off`.
13. Reihenfolge: Dialoge und Eintrag rechtsbündig [Neben] [Abbrechen]
    [Primär], Karten linksbündig [Primär] [Abbrechen] [Neben]. Import:
    [Abbrechen] [Ersetzen] [Zusammenführen]. Dialoge schließen mit Escape,
    nur der oberste, und haben kein ✕.
14. Maße hängen am Zeiger (`(pointer: coarse)`), Hover-Regeln stehen in
    `@media (hover: hover)`.
15. Am Telefon ist ein Dialog ein Blatt von unten mit Knöpfen in voller Breite;
    außerhalb von Dialogen behalten Knöpfe ihre natürliche Breite.

Symbole sind SVG mit `currentColor`, keine farbigen Emojis.

Meldungen (`toast()` in `public/app.js`): Fehler tragen ✕ und bleiben bis ✕
oder zum Wechsel der Ansicht (`viewKey()`), Erfolg und Hinweise stehen 60 ms
je Zeichen, 2,6 bis 8 s. Bei offenem Dialog steht die Meldung oben. Ein Fehler
zu einem Feld in einem Dialog geht über `fieldError()` an das Feld, nicht in
eine Meldung; `nameBox()` nimmt dafür `send(name)`.

Wechsel der Ansicht: `loadingLater(run)` lässt den alten Inhalt samt Kopfzeile
stehen und zeigt „Lädt …“ erst nach 300 ms unter der Kopfzeile. Eintrag,
Einstellungen, Vergleich, offene Aufgaben und Dateiansicht nutzen es;
`renderList()` behält den alten Inhalt ohne Hinweis.

Filterleiste: eine zweite Gruppe in derselben Zeile steht in `.fgroup`
(`secondLabel()`); am Telefon löst `display: contents` sie ins Raster auf.
Waagrecht rollende Reihen bekommen `.more-before` und `.more-after` von
`markEdges()`, auch die Knopfleiste im Vollbild.

Zeitleiste: `TIMELINE_SPAN` ist die Spanne in Tagen je Account
(`timelineSpan` in `user_settings`; `null` drei Jahre, `0` alles, sonst 91 bis
36.600). Ein Doppelklick oder Doppeltipp schaltet sie aktiv und wieder aus
(`setTimelineActive()`). Aktiv ändern Rad, Ziehen, zwei Finger und der
Rollbalken `tl.end` und die Spanne; Esc beendet und setzt `tl.end` zurück.

Blöcke im Eintrag: gespeichert gleich `BLOCK_SIDE_BEFORE` heißt nie verschoben;
`blocks()` in `server.js` und `takeBlocks()` in `public/app.js` geben dann
`BLOCK_DEFAULT.side` zurück.

## Farben

Alle Farben sind Variablen in `public/style.css`: `:root` ist das dunkle Schema,
`:root[data-theme="light"]` das helle.

- Orange: Bedienung und Berichte. Gold: Bewertung und Anpinnen. Blau: Aufgaben
  und @-Erwähnungen. Grün: getestet, erledigt, gespeichert. Rot: Löschen, Fehler,
  abgelehnt, überfällig. Ein neuer Zustand unterscheidet sich in der Form
  (gefüllt, umrandet), nicht durch eine neue Farbe.
- Gemessen wird gegen die Fläche, auf der die Farbe liegt: Text mindestens
  4,5 : 1, Ränder von Eingabefeldern und Zeichen mit Bedeutung 3 : 1. `--line` und
  `--line-2` trennen nur und liegen darunter.
- Im hellen Schema ist `--bg` der strengere Grund, nicht die weiße Karte. Auf
  `--surface-3` liegen `--muted`, `--faint` und `--red` in beiden Schemata unter
  4,5, im hellen auch `--accent-text`, `--gold`, `--blue` und `--green`; dort
  halten nur `--text` und `--text-2`.
- Auf Orange steht `--on-accent`, nie Weiß (2,61 : 1). Orange Schrift nimmt
  `--accent-text`, der Rand einer gefüllten Orangefläche `--accent-edge`. Neue
  Kanten nehmen nicht `--accent`.
- Zeichen auf Fotos nehmen `--on-photo`, `--on-photo-strong` oder `--badge-…`; sie
  sind in beiden Schemata gleich.
- Das Vollbild ist immer dunkel. Kommt eine Variable des hellen Schemas dort vor,
  braucht sie eine eigene Zeile in `[data-theme="light"] .lightbox`. Das gilt auch
  für abgeleitete wie `--blue-dim`: sonst gilt der Wert, der aus den hellen Farben
  berechnet ist.
- Flächen, Linien und Grautöne haben einen Farbton um 210° mit geringer Sättigung.
- Die Marke steht an zwei Stellen, die zusammen geändert werden: `MARK()` in
  `public/app.js` und `public/favicon.svg` mit festen Farben.
- Das Schema gehört dem Account. `localStorage` merkt es nur für den ersten
  Bildaufbau und die Anmeldeseite (`public/theme.js`).

## Texte der Oberfläche

Die Wörter aus dem Vokabular werden in jeden Text eingesetzt, ohne Geschlecht
und Fall zu kennen. Neue Texte halten sich deshalb an:

- Plural im Nominativ und Akkusativ: „die Einträge".
- Einzahl ohne Begleiter: „Eintrag löschen", „+ Eintrag".
- Kein Dativ Plural: „bei allen Objekten" würde zu „bei allen Objekte".
- Keine Einzahl mit Artikel oder Beiwort: „ein neuer Eintrag" würde zu „ein
  neuer Maschine".
- Kein zusammengesetztes Wort mit einem Vokabularwort: „Potenzial: Kriterien",
  nicht „Potenzialkriterien".

Eine Sprache kommt als Datei `public/languages/<BCP-47-Kennung>.json` dazu, etwa
`pt-BR.json`. Pflicht ist `"_locale"` (für Datum, Zahl, Mehrzahl). `"_name"` ist
der Eigenname der Sprache; fehlt er, nennt ihn `Intl.DisplayNames`.
`"_afterNumber": "one"` gehört dazu, wenn die Sprache nach einer Zahl die Einzahl
setzt, wie Türkisch. Fehlende Schlüssel fallen auf die Vorgabesprache zurück. Eine
unbrauchbare Datei wird übergangen; der Grund steht im Protokoll
(`docker compose logs kriterion | grep '\[languages\]'`).

Englisch setzt ein Vokabularwort mitten im Satz klein ein: nach einem
Buchstaben, einer Ziffer, `,`, `;`, `)` oder einem anderen Platzhalter und einem
Leerzeichen (`fillSentence()` in `public/app.js`, `t()` in `server.js`). Nach
einem Anführungszeichen oder „+ “ bleibt es groß, als Beschriftung.

Bei der Einrichtung wird die gewählte Sprache Vorgabesprache und Sprache des
ersten Accounts; die drei mitgelieferten Kriterien bekommen ihre Namen in ihr,
solange sie unverändert sind (`seedCriteriaIn()` in `server.js`).

Ein Satz steht ganz in einem Schlüssel. Betonte Wörter stehen darin zwischen
`**…**`; `tH()` macht daraus Fettdruck, `t()` lässt die Zeichen weg. Jede
Sprache betont im selben Satz gleich viele Stellen. `mail.*` und `server.*`
tragen kein `**`, weil der Server sie als reinen Text einsetzt.

## Veröffentlichen

Entwickelt wird auf einem Branch, nach `main` geht es über einen Pull Request.
`main` ist der Stand der letzten oder der nächsten Version. Ein Tag baut das
Image; ein Push auf `main` allein veröffentlicht nichts.

1. Im Pull Request der Version: `package.json`, `package-lock.json`, das Image in
   `docker-compose.example.yml` und in den drei README-Dateien, oben im
   CHANGELOG ein Abschnitt mit Version, Datum und Fingerprint. Den Fingerprint
   nennt die Karte „Version und Verschlüsselung“ oder
   `GITHUB_REF_TYPE=tag node test/release_029.js`. Er ändert sich mit jeder
   Zeile in den Modulen des Servers und unter `public/`, deshalb zuletzt
   eintragen.
2. `npm test` vollständig, dann Merge.
3. Auf GitHub: Releases → „Draft a new release“ → Tag `<Version>` ohne „v“ →
   „Create new tag on publish“ → Target `main`. Der Text ist der Abschnitt aus
   dem CHANGELOG. Nicht lange warten: `docker-compose.example.yml` auf `main`
   nennt schon das neue Image.
4. Der Tag startet `release.yml` (Actions → Release): Tag gegen `package.json`,
   Prüfstand, Bau für amd64 und arm64 mit Start im Container, zuletzt die Tags
   `x.y.z`, `x.y` und `latest` und die Beschreibung aus `DOCKERHUB.md`. Bis zum
   letzten Schritt ist auf Docker Hub nichts Neues zu sehen.
5. Nachsehen: `docker buildx imagetools inspect fardem/kriterion:<Version>`
   nennt amd64 und arm64.

Einen Lauf wiederholen: Actions → Release → „Run workflow“, unter „Use workflow
from“ den neuesten Tag wählen, nicht `main`; der Lauf setzt `latest` auf ihn.

Das Secret `DOCKERHUB_TOKEN` (Settings → Secrets and variables → Actions) ist
ein Personal access token von Docker Hub mit den Rechten Read, Write, Delete;
Delete braucht die Beschreibung der Seite.
