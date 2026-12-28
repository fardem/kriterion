# Regeln für Claude in diesem Projekt

Dieses Repository ist öffentlich: Branches, Commits, Pull Requests und
CI-Läufe sind sofort für alle sichtbar. Zwei Dokumente gehören dazu:
`Doku/Entwicklung.md` beschreibt, was gebaut ist und wie veröffentlicht wird,
`Doku/Entscheidungen.md`, was fest entschieden ist, was abgelehnt wurde, woran
man hängen bleibt und was offen ist. Vor einer Änderung die Stellen dazu lesen.

## 1. Sprache

Deutsch, sachlich, kurz. Gilt für Chat, Commits, Pull Requests, Kommentare und
`Doku/`. Im Chat duzen wir uns. Dokumentation und Commits kommen ohne Anrede
aus.

README und Anleitung gibt es in drei Sprachen. Hauptfassung ist Englisch:
`README.md` und `manual.md`. Dazu kommen `README-de.md` und `manual-de.md`
deutsch, `README-tr.md` und `manual-tr.md` türkisch. Jede Änderung geht in alle
drei Fassungen. Nur englisch sind das CHANGELOG, `DOCKERHUB.md`,
`THIRD-PARTY.md` und die Kommentare in `.env.example` und
`docker-compose.example.yml`: wer das Image von Docker Hub nimmt, liest nur sie.

- Ein Sachverhalt pro Satz.
- Normale Fachbegriffe: Repository, Branch, Commit, Datenbank, Tabelle, Spalte,
  Migration, Test, Dialog.
- Zahlen, Dateinamen und Zeilennummern statt Andeutungen.
- Bei einem Fehler: was ist passiert, wo, warum.
- Fettdruck nur für Ergebnisse und Zahlen, auf die es ankommt. Keine Sätze in
  Großbuchstaben.

Nicht:

- Metaphern für technische Dinge.
- Gehobene oder literarische Formulierungen, Erzählform, rhetorische Fragen.
- Slang.
- Erklärungen, nach denen niemand gefragt hat.

| statt | besser |
|---|---|
| „Eine Vorlage gibt es im Haus nicht" | „Im Repository gibt es keine Vorlage" |
| „die Papiere nachziehen" | „CHANGELOG, README und `Doku/` aktualisieren" |
| „Drei Wächter halten es fest" | „Drei Tests prüfen das" |
| „mit einer Latte je Datei" | „mit einem Grenzwert je Datei" |
| „die Grenze ist nicht verschoben, sie ist fort" | „Die Prüfung vor `db.exec(SCHEMA)` entfällt" |

### Begriffe

Für Dinge der Oberfläche gilt der Name aus `public/languages/de.json`, nicht der
aus dem Code. Beispiel: „Einstellungen", nicht „Systembereich". In englischen
und türkischen Texten gilt der Name aus `en.json` und `tr.json`.

Gängige englische IT-Begriffe bleiben englisch, auch in der Oberfläche: Update,
Backup, Migration, Account, Link, Cookie, Login. Sie werden nicht eingedeutscht.

Diese Eigennamen bleiben: `Prüfstand` (`testbench.js`), `Gegenprobe` und
`Rückbau` (`counterproof.js`), `Stolperstein`. Neue Begriffe dieser Art werden
nicht erfunden.

`testbench.js` meldet diese Wörter in Kommentaren, in `Doku/*.md`, in den
README-Dateien, den Anleitungen und im CHANGELOG:

| nicht | sondern |
|---|---|
| Keks, Umstieg, Abbild, Sperrdatei | Cookie, Migration, Image, Lockfile |
| Doppelgänger, mehrteilig, Zweigname | Mock, Multipart, Branchname |
| Rückschritt, Ereignisschleife | Downgrade, Event Loop |
| Zeichenkette, Abdruck, Faden | String, Fingerprint, Thread |
| Auffangnetz | Rückfall (`db.js`), Fehler-Handler (`server.js`) |
| Grundausstattung | Vorgabewerte, die mitgelieferten Kriterien |

Wird ein alter Wortlaut zitiert, steht er in Rückstrichen auf einer Zeile. Der
Filter prüft keinen Code in Rückstrichen.

## 2. Was in einen Text gehört

Ein Text beschreibt die Stelle, an der er steht. Das gilt für Kommentare,
Konfigurationsdateien, README-Abschnitte und Texte der Oberfläche.

- Nur was der Leser an dieser Stelle braucht, um richtig zu handeln. Ein Satz,
  ohne den niemand einen Fehler macht, wird gestrichen.
- Was an anderer Stelle eingestellt oder getan wird, steht dort und nicht hier.
- Keine Inhalte aus der README kopieren. Höchstens ein Verweis auf den Abschnitt.
- Das Innenleben nur nennen, wenn der Leser es für eine Entscheidung braucht.
- Warnungen nur bei Datenverlust oder Folgen für die Sicherheit.

### Konfigurationsdateien

`.env.example`, `docker-compose.example.yml`, `Dockerfile`. Je Einstellung
höchstens vier Zeilen, meist reichen zwei. Sie nennen:

1. Name und Wirkung.
2. Was gilt, wenn der Wert leer ist oder fehlt.
3. Wann und wie man ihn ändert, falls das nicht offensichtlich ist.

```sh
# BEHIND_PROXY -- 1 if a reverse proxy with HTTPS is in front.
# Empty: Kriterion is reached directly (port 3100).
# BEHIND_PROXY=
```

## 3. Kommentare

Gilt für jeden Kommentar in JavaScript, CSS, HTML, Shell, SQL und YAML, in
jeder Runde, bis der Betreiber die Regel ändert. Wird eine Zeile geändert,
wird ihr Kommentar mit angepasst oder gelöscht.

`test/selfcheck.js` setzt Obergrenzen für Kommentarzeilen je Datei, lange
Blöcke und Betonung in Großbuchstaben. Nach dem Kürzen senkt
`node tools/comments.js --write` sie auf den neuen Stand. Angehoben werden sie
nur mit Begründung im Commit.

### Wann ein Kommentar steht

Nur, wenn der Code eine Frage offenlässt:

- warum diese Lösung und nicht die naheliegende
- eine Bedingung von außen: Browserfehler, Grenze von SQLite, Verhalten einer
  Bibliothek
- Einheit oder Herkunft einer Zahl
- eine Reihenfolge, die nicht vertauscht werden darf
- eine Stelle, die zusammen mit einer anderen geändert werden muss, mit
  Datei- und Bezeichnername

Sagt ein besserer Name oder eine Konstante dasselbe, wird umbenannt statt
kommentiert.

### Form

- Ein Satz, höchstens drei Zeilen. Nie mehr Kommentar als Code darunter.
- Präsens, beschreibt den jetzigen Stand.
- Stichwort- und Infinitivstil sind erlaubt: „Neue Spalten auch hier eintragen."
- Keine Betonung durch Großbuchstaben. Groß bleiben nur Abkürzungen und
  SQL-Schlüsselwörter.
- Keine Überschrift im Kommentar. Abschnittsmarken in langen Dateien stehen in
  einer Zeile: `/* ---- Filter ---- */`.
- Keine Metaphern, keine Sätze mit „Wer …, der …", keine Anrede.
- Länger darf nur eine Tabelle gemessener Werte sein: eine Zeile, was gemessen
  wurde, dann die Werte, kein Fließtext darum.

### Was nicht in einen Kommentar gehört

Das steht in Git, im Pull Request oder in `Doku/Entscheidungen.md`:

- was vorher dort stand, was „berichtigt" wurde, wer was entschieden hat
- die Abwägung
- Versionsnummern und Nummern von Pull Requests, Aufträgen oder Befunden
- Verweise auf `Doku/`

Außerdem nicht: die Wiederholung der Zeile darunter und die Wiedergabe dessen,
was eine andere Datei tut. Dort genügen Datei- und Bezeichnername.

### Beispiele aus dem Repository

| statt | besser |
|---|---|
| `server.js`: „UEBER EINER UNVOLLSTAENDIGEN DATENBANK WIRD BEIM START NICHTS GESCHRIEBEN. Der Kasten in db.js sagt beides zu: die Instanz startet, und nichts wird geaendert. Was hier schreibt, koennte ueber einer fehlenden Spalte weder das eine noch das andere halten." | „Bei fehlenden Spalten schreibt der Start nichts in die Datenbank." |
| `public/app.js`: „GEFRAGT WIRD DER BESTAND UND NICHT DIE GEZEIGTE MENGE: eine Suche ohne Treffer ist kein leerer Bestand, und "Noch nichts erfasst" waere dort die falsche Auskunft." | „`state.inventory` statt `list`: eine Suche ohne Treffer ist kein leerer Bestand." |
| `public/app.js`: „Der Deckel wird GESAGT und nicht durch einen fehlenden Knopf angedeutet: ein Knopf, der einfach nicht mehr da ist, sieht aus wie ein Fehler." | „Bei `VIEWS_CAP` einen Hinweis zeigen; ein fehlender Knopf sähe aus wie ein Fehler." |
| `public/app.js`: „---- DER RUECKSETZER FUER DIE FILTERLEISTE ---- ER STAND BIS HIERHER NIRGENDS." | „---- Filter zurücksetzen ----" |
| `db.js`: „Wer in der Uebersicht eine Spalte ergaenzt, ergaenzt sie AUCH HIER -- eine Pruefung haelt die Liste und PHOTO_SPALTEN gegeneinander." | „Muss alle Spalten aus `PHOTO_COLUMNS` in `server.js` enthalten, sonst liest SQLite die ganze Zeile." |

Gemessene Werte, kurz:

```js
/* kind steht hinter drei Blobs; ohne Index liest jede Abfrage die ganze Zeile.
   312 MB, 400 Zeilen: kind gruppiert 1338,8 ms, mit Index 0,1 ms.
   Nur `kind IS ?` nutzt den Index, `kind != ?` nicht. */
```

### Keine Versionsnummern, keine Verweise auf `Doku/`

In ausgelieferten Dateien steht keine Versionsnummer und kein Verweis auf eine
Datei aus `Doku/`, weder mit Pfad noch mit Namen. `Doku/` steht nicht im Image.
Verhalten wird ohne Nummer beschrieben: „es wird nicht migriert", nicht „ab
0.33.0 wird nicht migriert". Auch Gruppen und Prüfungen im Prüfstand heißen
nach dem, was sie prüfen, ohne Versionsnummer.

Ausgeliefert sind: die neunzehn JavaScript-Module (siebzehn im Hauptordner,
`public/app.js`, `public/theme.js`), `keytool.sh`, `backuptool.sh`,
`public/style.css`, `public/index.html`, `public/favicon.svg`, die drei
Sprachdateien, `.env.example`, `docker-compose.example.yml`, `Dockerfile`,
`README.md`, `README-de.md`, `README-tr.md`, `manual.md`, `manual-de.md`,
`manual-tr.md`, `DOCKERHUB.md`, `THIRD-PARTY.md`, `LICENSE`.

Ausnahmen:

- die eigene Version in `package.json` und in der Ausgabe des Servers
- dieselbe Version im Image `fardem/kriterion:<Version>` in
  `docker-compose.example.yml` und in den drei README-Dateien
- die Version von ffmpeg in `ARG FFMPEG` im `Dockerfile` und in
  `THIRD-PARTY.md`; die Prüfsumme in `ADD --checksum` gehört zu ihr
- `1.1.1970` in `twofactor.js`, die SVG-Pfade `-1.8.3l` und `1.8.3H9` in
  `public/app.js`, `keepachangelog.com/en/1.1.0/` und `14.03.2026` in den
  drei Anleitungen (keine Versionsangaben)

Tests in `test/source.js` prüfen beide Regeln.

## 4. Ablauf

- Entwicklung auf dem Branch, der in der Aufgabe genannt ist.
- Vor jedem Push läuft `npm test` vollständig. Das Ergebnis wird genannt.
- Commit: erste Zeile sagt, was geändert wurde, höchstens 72 Zeichen. Nach
  einer Leerzeile der Grund, wenn er nicht offensichtlich ist.
- Pull Request nur, wenn er verlangt wurde.

### Offenes und Entschiedenes

- Neue Fehler und Ideen kommen in den Abschnitt „Offen" von
  `Doku/Entscheidungen.md`, je Punkt eine Zeile. Was gebaut ist, fällt dort weg.
- Was fest entschieden oder abgelehnt wird, kommt mit einem Satz Begründung in
  `Doku/Entscheidungen.md`. Ändert sich eine Entscheidung, wird die Zeile
  ersetzt, nicht ergänzt.
- Der Text des Pull Requests sagt, was sich ändert, warum und was geprüft ist.
  Eigene Dokumente je Version gibt es nicht.
- In kein Dokument und in keinen Commit kommen Zugangsdaten, private Hosts,
  Mailadressen oder Namen von Benutzern.

### Fragen an den Betreiber

- Vor der ersten Zeile Code steht fest, was der Betreiber entscheiden muss.
  Diese Fragen werden zuerst gestellt; gebaut wird mit allen Antworten.
- Gefragt wird in Fragetafeln (`AskUserQuestion`): höchstens vier Fragen je
  Tafel, die empfohlene Antwort zuerst und mit „(Empfohlen)", zu jeder
  Antwort eine Zeile, was sie bewirkt.
- Wird eine Tafel weggeklickt, wird nicht gebaut. Die Tafel kommt noch einmal,
  wenn der Betreiber es verlangt.
- Kommt beim Bauen eine neue Frage auf, wird sie ebenso als Fragetafel
  gestellt. Antwortet niemand, gilt der einfachere Weg, der kein Verhalten
  ändert.

## 5. Versionen

- Jede Version startet einen Bestand ab 0.41.1, der ersten öffentlichen.
- Das Schema darf wachsen. Eine Migration wird nur geschrieben, wenn sonst ein
  Bestand ab 0.41.1 nicht startet.
- Eine neue Version ändert `package.json`, `package-lock.json`, das Image in
  `docker-compose.example.yml` und in den drei README-Dateien und das CHANGELOG
  zusammen. Ablauf bis zum Image: `Doku/Entwicklung.md`, „Veröffentlichen".
- Ein eigener Abschnitt im CHANGELOG steht nur für veröffentlichte Versionen.
- Es gibt kein 1.0.0. „Vor 1.0.0" ist kein Argument.

## 6. Zahlen

Gemessen wird am fertigen Stand, nicht an einem Zwischenstand.
