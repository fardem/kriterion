# Kriterion

[English](README.md) · Deutsch · [Türkçe](README-tr.md)

![Node](https://img.shields.io/badge/Node-22-informational)
![Docker](https://img.shields.io/badge/Docker-Compose-informational)
![Lizenz](https://img.shields.io/badge/Lizenz-MIT-informational)

Ein selbstgehostetes Archiv für Dinge, die man sammelt und beurteilt: Geräte,
Materialien, Modelle, Prototypen, Bezugsquellen. Jeder Eintrag trägt Fotos,
Kurzvideos, Audiodateien, eine Bewertung nach eigenen Kriterien, Kommentare,
Testtage, Links und Dateien.

![Übersicht der Einträge](docs/screenshots/overview.webp)

Alles bleibt auf dem eigenen Server: kein Konto bei Dritten, keine Telemetrie,
keine externen Schriftarten, kein CDN. Die Datenbank mit Fotos, Videos und
Audiodateien ist als Ganzes verschlüsselt (SQLCipher, AES-256). Jede Datei unter
„Dateien“ liegt einzeln verschlüsselt (AES-256-GCM) unter `data/files/`, ihr
Schlüssel in der Datenbank.

Gebaut mit Node.js, Express, SQLCipher (`better-sqlite3-multiple-ciphers`),
`sharp`, `nodemailer`, `mediainfo.js`, `exif-reader` und ffmpeg. Das Frontend
kommt ohne Framework aus.

Diese Datei beschreibt Installation und Betrieb, das [Handbuch](manual-de.md)
die Bedienung.

**Inhalt**

- [Funktionen](#funktionen)
- [Für wen](#für-wen)
- [Erstinstallation](#erstinstallation)
- [Konfiguration](#konfiguration)
- [Der Schlüssel](#der-schlüssel)
- [Backup](#backup)
- [Update](#update)
- [Hinter einem Reverse Proxy](#hinter-einem-reverse-proxy)
- [Document Server](#document-server)
- [Proxys für Videos](#proxys-für-videos)
- [Befehle auf dem Server](#befehle-auf-dem-server)
- [Fehlerbehebung](#fehlerbehebung)
- [Eigene Skripte an der Schnittstelle](#eigene-skripte-an-der-schnittstelle)
- [Wie dieser Code entstanden ist](#wie-dieser-code-entstanden-ist)
- [Lizenz](#lizenz)

## Funktionen

| | |
|---|---|
| Einträge | Titel, Beschreibung, Kategorie, Tags, Links, Fotos, Kurzvideos und Audiodateien |
| Dateien | bis 2 GB je Datei, einstellbar bis 4 GB; ein unterbrochener Upload läuft weiter; Ordner, Kacheln oder Liste, Vorschaubilder auch für Text, Office und PDF; gelöschte Dateien bleiben 30 Tage im Papierkorb |
| Video und Audio | Wiedergabe im Browser, weiter an der letzten Stelle; auf Wunsch ein kleinerer Proxy in H.264, auch für `mkv`, `avi`, `wmv` und `flv`; technische Angaben wie in MediaInfo |
| Office | ansehen und bearbeiten über einen [Document Server](#document-server) |
| Bewerten | eigene Kriterien mit 1 bis 5 Sternen und einem Gewicht, daraus ein gewichteter Schnitt |
| Kommentare | Notiz, Bericht oder Aufgabe mit Fälligkeitsdatum, dazu Bilder und Videos |
| Testtage | mit Datum, Note und Tags |
| Vergleichen | mehrere Einträge nebeneinander, Kriterium für Kriterium |
| Suchen und filtern | Volltext über Titel, Beschreibung, Kategorie, Tags, Links und Kommentare; Filter als Ansicht speicherbar |
| Mehrere Benutzer | drei Rollen, jeder Beitrag mit Verfasser, zweiter Faktor |
| Backup | verschlüsselt, im laufenden Betrieb, zurückgespielt mit einem Befehl; dazu ein JSON-Export |
| Sprachen | Englisch, Deutsch, Türkisch |

![Eintrag mit Fotos und Bewertung](docs/screenshots/entry.webp)
![Einträge nebeneinander](docs/screenshots/compare.webp)
![Dateien eines Eintrags](docs/screenshots/files.webp)
<img src="docs/screenshots/phone.webp" alt="Kriterion auf dem Telefon" width="300">

## Für wen

Für eine Person oder eine kleine Gruppe, die sich kennt, mit einem Server oder
NAS, auf dem Docker läuft. Nicht für viele fremde Nutzer.

- Kriterien gelten für alle Einträge einer Installation. Mehrere Sachgebiete
  brauchen mehrere Installationen.
- Die Verschlüsselung schützt die Dateien auf der Platte, nicht die Benutzer
  voreinander. Der Betreiber kann alles lesen.
- Ohne den Schlüssel sind die Daten verloren. Es gibt keine Wiederherstellung.
- E-Mail ist optional. Ohne sie werden Einladungs- und Rücksetzlinks von Hand
  weitergegeben.

## Erstinstallation

Voraussetzung: Docker mit Docker Compose, auf `amd64` oder `arm64`. Kriterion
braucht zwei Dateien:

```bash
mkdir kriterion && cd kriterion
curl -fsSLo docker-compose.yml https://raw.githubusercontent.com/fardem/kriterion/main/docker-compose.example.yml
curl -fsSLo .env https://raw.githubusercontent.com/fardem/kriterion/main/.env.example
docker compose up -d
```

Die `.env` muss da sein, auch wenn jeder Wert darin leer bleibt. Das Image kommt
von [Docker Hub](https://hub.docker.com/r/fardem/kriterion). Kriterion ist
danach unter `http://<server>:3100` erreichbar. Beim ersten Aufruf werden
Sprache, Benutzername und Passwort (mindestens zehn Zeichen) gesetzt. Dieser
Account ist der Eigentümer-Admin. Alles Weitere wird in der Oberfläche
eingerichtet, siehe [Handbuch](manual-de.md).

[Backup zurückspielen](#backup-zurückspielen) und [Den Schlüssel
wechseln](#den-schlüssel-wechseln) brauchen zwei Skripte aus dem Image:

```bash
docker compose run --rm --no-deps kriterion cat backuptool.sh > backuptool.sh
docker compose run --rm --no-deps kriterion cat keytool.sh > keytool.sh
chmod +x backuptool.sh keytool.sh
```

### Das Image selbst bauen

```bash
git clone https://github.com/fardem/kriterion.git && cd kriterion
cp docker-compose.example.yml docker-compose.yml && cp .env.example .env
sed -i 's#image: fardem/kriterion:.*#build: .#' docker-compose.yml
docker compose up -d --build
```

Beide Skripte liegen dann schon im Ordner. Update: `git pull`, danach die letzte
Zeile noch einmal.

## Konfiguration

| Datei | Einstellung | wenn leer oder unverändert |
|---|---|---|
| `.env` | `ENCRYPTION_KEY`: Schlüssel der Datenbank | der Schlüssel liegt in `data/encryption.key`, siehe [Der Schlüssel](#der-schlüssel) |
| `.env` | `BEHIND_PROXY=1`: Reverse Proxy mit HTTPS davor | direkter Zugriff, siehe [Hinter einem Reverse Proxy](#hinter-einem-reverse-proxy) |
| `.env` | `PUBLIC_ADDRESS`: Adresse von außen, etwa `https://kriterion.example.com` | keine Links per E-Mail, keine Registrierung |
| `.env` | `DOCUMENT_SERVER_…` und `INTERNAL_ADDRESS` | kein [Document Server](#document-server) |
| `docker-compose.yml` | Port, links in `"3100:3000"` | 3100 |
| `docker-compose.yml` | Backup-Ordner: Volume und `BACKUP_DIR` | `./kriterion-backup`, siehe [Backup](#backup); ohne `BACKUP_DIR` ist kein Backup möglich |
| `docker-compose.yml` | `TZ`: Zeitzone des Protokolls und der Namen neuer Backups | `Europe/Berlin` |
| `docker-compose.yml` | `tmpfs` und `devices`: Arbeitsspeicher und Quick Sync für die Proxys | 2 GB, die CPU wandelt um, siehe [Proxys für Videos](#proxys-für-videos) |

Eine Änderung gilt nach `docker compose up -d`. Eine ungültige Adresse steht als
Warnung im Protokoll; der Start läuft weiter.

Der Mailzugang wird in der Oberfläche eingerichtet, in der Karte „Mailversand“.
Mails gehen nur verschlüsselt hinaus, mit SSL/TLS oder STARTTLS; bietet der
Mailserver keines davon an, wird nichts verschickt.

## Der Schlüssel

Ohne `ENCRYPTION_KEY` erzeugt der erste Start einen Schlüssel und legt ihn als
`data/encryption.key` neben die Datenbank. Wer `data/` kopiert, hat dann Daten
und Schlüssel zusammen. Den Schlüssel in die `.env` übernehmen:

1. Den Wert aus `data/encryption.key` oder aus der Karte „Version und
   Verschlüsselung“ kopieren (nur für den Eigentümer-Admin sichtbar).
2. In die `.env` eintragen: `ENCRYPTION_KEY=<value>`
3. `docker compose up -d`
4. Im Protokoll steht `Key loaded from ENCRYPTION_KEY.` Erst dann
   `data/encryption.key` löschen.

Den Schlüssel zusätzlich im Passwortspeicher aufbewahren. **`.env` und `data/`
gehören nicht ins selbe Backup.** Ein anderer Wert in der `.env` öffnet die
Datenbank nicht; den Schlüssel wechselt nur `keytool.sh`.

### Den Schlüssel wechseln

Nötig, wenn der Schlüssel in fremde Hände geraten sein kann, etwa mit einer
Kopie von `data/`.

```bash
./keytool.sh show
./keytool.sh change
```

`show` ändert nichts. `change` fragt zuerst nach, hält Kriterion an, kopiert die
`.env` nach `.env.before-key-change-<timestamp>` und `data/` ohne `data/files/`
nach `../kriterion-data-before-key-change-<timestamp>`, wechselt den Schlüssel
und startet wieder. Scheitert der Wechsel, bleibt Kriterion angehalten, und die
Ausgabe nennt den Rückweg.

- Ältere Backups öffnen sich nur mit dem alten Schlüssel. Er gehört in den
  Passwortspeicher; er steht in den Kopien, und auskommentiert in der `.env`,
  wenn er von dort kam.
- Sofort ein neues Backup anlegen. Passwörter und Anmeldungen bleiben gültig.
- Dateien unter `data/files/` behalten ihren Schlüssel. Wer eine alte Kopie der
  Datenbank und den alten Schlüssel hat, kann sie weiter lesen. Schutz: Datei
  löschen und neu hochladen.

## Backup

| | Backup | Kopie von `data/` | JSON-Export |
|---|---|---|---|
| wofür | Notfall, im laufenden Betrieb | Notfall, bei angehaltenem Server | Umzug, Weitergabe |
| vollständig | ja | ja | nein: nur Einträge, Dateien bis zur Grenze „Vorschau und Export bis“ |
| lesbar | nur mit dem Schlüssel | nur mit dem Schlüssel | **für jeden, nicht verschlüsselt** |

Backup und JSON-Export werden unter Einstellungen › Backup ausgelöst. Solange
die Datenbank geschrieben wird, antwortet Kriterion nicht; die Karte nennt die
Dauer vorher. Für eine Kopie von `data/` Kriterion zuerst anhalten
(`docker compose stop`).

Im Backup-Ordner liegt je Backup eine `kriterion-<timestamp>.sqlite` mit der
Liste ihrer Dateien, dazu in `kriterion-files/` jede Datei aus `data/files/`
einmal. Er braucht Platz für die Datenbank und alle Dateien. Besser liegt er
außerhalb des Projektordners, am besten auf einem anderen Datenträger; in der
`docker-compose.yml` ändert sich nur die linke Seite:

```yaml
      - ../kriterion-backup:/app/backup
```

### Backup zurückspielen

- `./backuptool.sh list` nennt alle Backups mit Zeit, Version, Dateien,
  Schlüssel und Schema.
- `./backuptool.sh show 2` zeigt den Inhalt und den Unterschied zum laufenden
  Stand.
- `./backuptool.sh check 2` zeigt dazu, ob sich das Backup zurückspielen lässt.
- `./backuptool.sh restore 2` prüft, fragt nach, hält Kriterion an, legt ein
  Backup des aktuellen Stands an, spielt das gewählte zurück und startet wieder.
  Die Ausgabe endet mit dem Befehl für den Rückweg. Ist die laufende Datenbank
  nicht lesbar, gibt es davon kein Backup und keinen Rückweg.

Die Auswahl ist die Nummer aus `list` (1 ist das jüngste), die Zeit aus dem
Namen (`YYYY-MM-DD-hh-mm-ss`, gekürzt bis zum Datum) oder die Ortszeit
(`DD.MM.YYYY hh:mm`).

Scheitert `restore`, bleibt Kriterion angehalten, und die Meldung nennt den
Aufruf, der es zu Ende führt. Ein Backup öffnet sich nur mit dem Schlüssel, mit
dem es entstand: ist es älter als ein Schlüsselwechsel, zuerst den alten Wert
als `ENCRYPTION_KEY` eintragen.

Eine einzelne gelöschte Datei braucht kein `restore`: der Eigentümer-Admin holt
sie im Eintrag mit „Gelöschte Dateien …“ aus dem Papierkorb oder aus einem
Backup zurück.

## Update

Vorher ein Backup anlegen. Was sich ändert, steht im [CHANGELOG](CHANGELOG.md);
ein Kasten am Anfang einer Version nennt, was zu tun ist. Dann in der
`docker-compose.yml` die neue Version eintragen:

```yaml
    image: fardem/kriterion:0.63.0
```

```bash
docker compose pull && docker compose up -d
```

Die Karte „Version und Verschlüsselung“ zeigt die Version. Danach
`backuptool.sh` und `keytool.sh` neu holen wie bei der
[Erstinstallation](#erstinstallation). Eine feste Version ist besser als
`latest`: sie wechselt nur, wenn sie geändert wird.

**Zurück zur alten Version:** in der `docker-compose.yml` die alte Version
eintragen, `docker compose pull` ausführen und das Backup von vor dem Update mit
`./backuptool.sh restore <timestamp>` zurückspielen. Das startet die alte
Version.

**Vom selbst gebauten Image zum fertigen:** ein Backup anlegen, in der
`docker-compose.yml` die Zeile `build: .` durch die Zeile `image:` von oben
ersetzen und den Befehl des Updates ausführen. `data/`, `.env` und die Backups
bleiben; der Quelltext im Ordner wird nicht mehr gebraucht. Die Zeilen von
`read_only` bis `cap_add` in der `docker-compose.example.yml` schränken den
Container ein und sind freiwillig.

## Hinter einem Reverse Proxy

Nach außen nur über HTTPS, und dann `BEHIND_PROXY=1` in der `.env`. Für nginx:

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

- `client_max_body_size`: ein Import schickt die ganze Exportdatei in einer
  Anfrage, ein Upload bis zu 40 Fotos. Seine eigenen Grenzen prüft Kriterion
  selbst.
- `proxy_read_timeout`: ein Import mit vielen Fotos dauert mehrere Minuten. Ohne
  diese Zeile meldet nginx nach 60 s den Fehler 504, und der Import läuft
  weiter.
- Die zwei Zeilen mit `buffering`: sonst legt nginx Fotos, Dateien und Videos
  unverschlüsselt in Zwischendateien ab.

Die Adresse des Aufrufers nimmt Kriterion aus dem letzten Eintrag von
`X-Forwarded-For`, wenn die Verbindung aus einem privaten Netz kommt. **Wer von
dort den Port 3100 erreicht, kann den Header setzen und die Anmeldebremse
umgehen.** Läuft der Proxy auf demselben Server, schließt
`"127.0.0.1:3100:3000"` in der `docker-compose.yml` diesen Weg. Das Umstellen
von `BEHIND_PROXY` meldet alle ab, die über HTTPS angemeldet sind.

**CrowdSec** (AppSec) weist Anfragen über 10 MB mit 403 ab. In NPMplus unter
„Custom Locations“ eine Location mit `~` und dem Pfad
`^/api/(import|uploads/[0-9a-f]+|(items|comments)/[0-9]+/(photos|videos|audio|comments|images))$`
anlegen, Ziel wie beim Host, und dort „Disable Crowdsec Appsec“ und „Disable
Request Buffering“ einschalten. Eine zweite mit `^/api/attachments/[0-9]+/raw$`
bekommt „Disable Response Buffering“. Im Pfad keine geschweiften Klammern: nginx
läse sie als Block. Für CrowdSec oder fail2ban antwortet `POST /api/login` mit
401 (Name oder Passwort falsch), 429 (zu viele Versuche) und 403 (Account
gesperrt).

## Document Server

Mit Euro-Office oder OnlyOffice zeigt und bearbeitet Kriterion `docx`, `doc`,
`odt`, `rtf`, `xlsx`, `xls`, `ods`, `pptx`, `ppt` und `odp`, bis zur Grenze
„Vorschau und Export bis“. Bilder, PDF und Text brauchen keinen Document Server.
Einrichten: [Dokumentation von
Euro-Office](https://github.com/Euro-Office/documentation).

**Jede Office-Datei und jedes PDF liegt unverschlüsselt im Zwischenspeicher des
Document Servers**, auch wenn niemand sie öffnet: er rechnet das Vorschaubild
der ersten Seite.

Am Document Server braucht `JWT_SECRET` mindestens 32 Zeichen. Im selben
Docker-Netz wie Kriterion braucht er außerdem `ALLOW_PRIVATE_IP_ADDRESS=true`,
sonst holt er von dort keine Datei. Für diesen Fall in der `.env` von Kriterion:

```sh
DOCUMENT_SERVER_ADDRESS=https://office.example.com
DOCUMENT_SERVER_SECRET=<value>
DOCUMENT_SERVER_INTERNAL_ADDRESS=http://euro-office:80
INTERNAL_ADDRESS=http://kriterion:3000
```

`DOCUMENT_SERVER_SECRET` ist der Wert von `JWT_SECRET`. Der Browser nutzt
`DOCUMENT_SERVER_ADDRESS`. Die zwei internen Adressen gelten zwischen den
Containern; ohne sie gelten `DOCUMENT_SERVER_ADDRESS` und `PUBLIC_ADDRESS`. Zwei
Compose-Dateien brauchen ein gemeinsames Netz (`networks:` mit
`external: true`).

Danach die Anzeige unter Einstellungen › Installation › „Dokumente“ einschalten.
„Verbindung prüfen“ prüft dort den Weg zwischen den beiden Servern und den des
Browsers.

## Proxys für Videos

Für Videos unter „Dateien“ legt Kriterion auf Wunsch eine kleinere Fassung an,
den Proxy: H.264 mit AAC, an der kürzeren Seite höchstens 1080 Pixel. Der
Browser spielt den Proxy, „Herunterladen“ liefert das Original. Der
Eigentümer-Admin schaltet das unter Einstellungen › Installation › „Proxy“ ein
und stellt dort die Bitrate ein.

Einen Proxy bekommt ein Video, wenn eines zutrifft: mehr als 1080 Pixel an der
kürzeren Seite, nicht H.264 mit 8 Bit und 4:2:0, Ton nicht AAC, MP3 oder Opus,
mehr als 12 Mbit/s oder die Endung `mkv`, `avi`, `wmv` oder `flv`. Backup und
Export enthalten keine Proxys; Kriterion legt sie neu an.

ffmpeg schreibt den Proxy nach `/tmp`, in den Arbeitsspeicher. Ohne diese Zeile
wandelt Kriterion nicht um:

```yaml
    tmpfs:
      - /tmp:size=2g
```

Ein Proxy, der nicht hineinpasst, entsteht nicht. 2 GB reichen bei 5 Mbit/s, der
Vorgabe, für rund 50 Minuten. Lagert der Server Arbeitsspeicher auf die Platte
aus, kann ein Teil des Proxys dort unverschlüsselt landen.

**Quick Sync:** eine Intel-Grafik kodiert schneller. Auf einem N100 brauchte
eine Stunde 4K mit 60 Bildern je Sekunde rund 30 Minuten, mit der CPU zwei bis
zweieinhalb Stunden. In der `docker-compose.yml`:

```yaml
    devices:
      - /dev/dri:/dev/dri
```

Der Server braucht die Firmware für den Kernel-Treiber `i915`: unter Debian 12
`firmware-misc-nonfree` (aus `bookworm-backports`: `firmware-intel-graphics`),
unter Debian 13 `firmware-intel-graphics`; danach den Server neu starten. Die
Karte „Proxy“ nennt den Treiber oder den Grund, warum die CPU umwandelt. Auf
`arm64` wandelt immer die CPU um.

## Befehle auf dem Server

Diese Befehle laufen im Ordner mit der `docker-compose.yml` und fragen vor jeder
Änderung nach. Ihre Ausgaben sind deutsch; sie nehmen `ja`, `yes` und `evet`.
Änderungen an Benutzern und am Schlüssel stehen im Sicherheitsprotokoll.

| Befehl | Wirkung |
|---|---|
| `docker compose exec kriterion node usertool.js list` | Benutzer, Rolle, zweiter Faktor |
| `docker compose exec kriterion node usertool.js password <name>` | neues Passwort setzen; alle Sitzungen des Benutzers enden |
| `docker compose exec kriterion node usertool.js twofactor <name>` | zweiten Faktor ausschalten |
| `docker compose exec kriterion node usertool.js remove <name>` | Account entfernen; Einträge und Beiträge bleiben |
| `docker compose exec kriterion node usertool.js owner <name>` | einen Benutzer zum Eigentümer-Admin machen |
| `./keytool.sh show`, `change` | Schlüssel anzeigen oder wechseln, siehe [Den Schlüssel wechseln](#den-schlüssel-wechseln) |
| `./backuptool.sh list`, `show`, `check`, `restore` | Backups ansehen und zurückspielen, siehe [Backup zurückspielen](#backup-zurückspielen) |

Läuft der Container nicht, steht `docker compose run --rm` an der Stelle von
`docker compose exec`.

## Fehlerbehebung

Das Protokoll: `docker compose logs --tail 30 kriterion`

| Lage | Lösung |
|---|---|
| Niemand kommt mehr herein | `usertool.js password <name>`, siehe [Befehle auf dem Server](#befehle-auf-dem-server) |
| Telefon und Wiederherstellungscodes verloren | `usertool.js twofactor <name>` |
| Der Start bricht mit `No key:` oder `does not open` ab | den Schlüssel dieser Datenbank in die `.env` eintragen; nichts wurde geändert, kein neuer Schlüssel ist entstanden |
| Warnung zum Schlüssel neben der Datenbank, obwohl `ENCRYPTION_KEY` gesetzt ist | die `.env` wurde nicht gelesen; Datei prüfen |
| `No space left on the disk` | Platz schaffen, neu starten; es geht nichts verloren |
| `Not enough space to move` beim Start | Dateien ziehen aus der Datenbank nach `data/files/`; den Platz schaffen, den das Protokoll nennt |
| `WARNING: this is version …` | eine ältere Version läuft auf einer neueren Datenbank, siehe [Update](#update) |
| Upload: „größer, als der Reverse Proxy davor durchlässt“ | die Grenze im Proxy anheben (`client_max_body_size`) |
| Upload: „Der Reverse Proxy davor hat die Anfrage abgewiesen (403)“ | im Protokoll des Proxys nachsehen; bei CrowdSec siehe [Hinter einem Reverse Proxy](#hinter-einem-reverse-proxy) |
| Der Import endet mit 504 | er läuft weiter: nach einigen Minuten in die Übersicht sehen, nicht noch einmal starten |
| Testmail: „Der Mailserver bietet kein STARTTLS an“ | in der Karte „Mailversand“ SSL/TLS wählen, meist Port 465 |

## Eigene Skripte an der Schnittstelle

Schreibende Anfragen brauchen einen CSRF-Token. Der Server setzt ihn beim
Anmelden als Cookie `kriterion_csrf` (über HTTPS hinter einem Proxy:
`__Host-kriterion_csrf`). Sein Wert gehört in den Header `x-csrf-token`, sonst
kommt 403:

```bash
curl -c cookies.txt -X POST http://<server>:3100/api/login \
  -H 'content-type: application/json' -d '{"user":"<name>","password":"<password>"}'
TOKEN=$(awk '/kriterion_csrf/ { print $7 }' cookies.txt)
curl -b cookies.txt -X POST http://<server>:3100/api/items \
  -H 'content-type: application/json' -H "x-csrf-token: $TOKEN" -d '{"title":"<title>"}'
```

| Anfrage | Wirkung |
|---|---|
| `POST /api/items/<id>/uploads` mit `filename`, `size`, `modified` (ms seit 1970) | beginnt einen Upload; liefert `id` und `received` |
| `PUT /api/uploads/<id>` mit `content-type: application/octet-stream` und `upload-offset: <received>` | ein Stück von 8 MB; die Antwort auf das letzte ist der Eintrag |
| `PUT /api/attachments/<id>` mit `filename` | benennt die eigene Datei um; die Endung bleibt |
| `GET /api/attachments/<id>/info`, `GET /api/photos/<id>/info` | „Infos“ zu Bildern, Video, Audio, Office und PDF als JSON |

## Wie dieser Code entstanden ist

Geschrieben mit [Claude Code](https://claude.com/claude-code), August bis
Dezember 2026. Idee, Konzept und Entwurf: [Faruk
Demirtaş](https://github.com/fardem). Die Produktfotos in den Screenshots hat eine
KI erzeugt.

## Lizenz

Kriterion steht unter der MIT-Lizenz, siehe [LICENSE](LICENSE). Es darf benutzt,
verändert, weitergegeben und verkauft werden; Lizenztext und
Urheberrechtsvermerk gehen mit. Keine Gewährleistung, keine Haftung.

Das Docker-Image enthält außerdem ffmpeg und `libx264` (GPL), `libvips` (LGPL)
und weitere Software unter eigenen Lizenzen. [THIRD-PARTY.md](THIRD-PARTY.md)
nennt je Lizenz, wo ihr Text im Image liegt und wo der Quelltext ist.
