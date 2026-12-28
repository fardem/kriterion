# Kriterion — Entscheidungen

Was fest entschieden ist, was abgelehnt wurde, woran man hängen bleibt und was
offen ist. Jede Zeile gilt für den heutigen Stand. „Abgelehnt“ heißt: geprüft und
nicht gewollt; neu gebaut wird es nur, wenn der Betreiber es verlangt. Aufbau und
Datenmodell stehen in `Entwicklung.md`.

## Produkt und Bewertung

- Jeder Account sieht jeden Eintrag. Private Einträge wären ein Umbau von
  Übersicht, Suche, Glocke, Verweisen und Export, kein Filter an einer Route.
- Potenzial, Bewertung und Testtage sind drei getrennte Zahlen. Ein Kriterium
  behält seine Phase nach dem Anlegen; ein Wechsel verschöbe vergebene Sterne
  still in den anderen Durchschnitt.
- Der Durchschnitt wird an zwei Stellen gerechnet: `totalAverage()` in
  `server.js` und `ownAverage()` in `public/app.js` (Vergleich). Eine Änderung
  geht in beide.
- Verfasser, Durchschnittsspalte, „Meine · Alle“ und „Wer?“ zeigt die Oberfläche
  erst ab zwei Accounts (`multipleUsers()`). Einen Schalter dafür gibt es nicht.
  Jede neue Ansicht mit einem und mit mehreren Accounts prüfen.
- „Getestet“ und „Abgelehnt“ sind zwei unabhängige Merkmale. Ein neuer Testtag
  setzt „Getestet“, auch am Eintrag eines anderen; das ist gewollt.
- Die Lizenz ist MIT: kein npm-Paket unter GPL oder AGPL. ffmpeg läuft als
  eigener Prozess und steht in `THIRD-PARTY.md`.

Abgelehnt:

- Gesamtnote aus Potenzial, Bewertung und Testtagen.
- Persönliche Gewichte: derselbe Eintrag hätte je Leser einen anderen Schnitt.
- Wählbare Skala: der Vergleich hebt je Kriterium den höchsten Wert hervor, das
  geht nur mit derselben Skala.
- Gewicht aus der Reihenfolge: ein verschobenes oder gelöschtes Kriterium änderte
  still alle Gewichte (`renumberCriteria()`).
- Kriterien je Kategorie: mehrere Sachgebiete heißen mehrere Installationen.
- Zustand „entfällt“ an einem Kriterium: `ratings` hat eine Zeile je Benutzer,
  zwei Benutzer könnten sich widersprechen. `0` heißt nicht bewertet.
- Verlauf der Bewertungen: die Zeitreihe sind die Testtage.
- Zwei Einträge zusammenführen: gleiche Tags, Testtage und Bewertungen stoßen
  dabei zusammen. Es bleibt beim Hinweis auf ähnliche Titel.
- Suche nach Wortgrenzen und Häkchen für einzelne Felder: bei Typnummern
  verschwiege eine Wortgrenze Treffer.
- Favicon an Links: der Browser jedes Lesers holte es vom fremden Server. Fremde
  Adressen lädt die Oberfläche nur vom eingerichteten Document Server.
- Bezeichnung oder Gruppe an Links.

## Rechte

- An jedem Eintrag darf jeder beitragen: Kommentar, Bewertung, Testtag, Link,
  Datei, Ordner. Titel, Beschreibung, Kategorie, Tags, Bilder, „Getestet“ und
  „Abgelehnt“ ändern nur der Verfasser des Eintrags und der Admin
  (`entryAuthorOnly`, `AUTHOR_ONLY_FIELDS`).
- Kategorien, Tags und Kriterien wirken an allen Einträgen: umbenennen und löschen
  darf sie nur der Admin. Neue Kategorien und Tags legt jeder an, solange
  `categoriesFreeCreate` und `tagsFreeCreate` an sind.
- Export, Import, Backup, Wiederherstellen, Mailzugang, Sicherheitsprotokoll,
  Rollen und die Schlüssel in `OWNER_KEYS` gehören dem Eigentümer-Admin. Die
  übrigen Einstellungen der Installation ändert jeder Admin.
- Ein Admin löscht fremde Kommentare, Dateien, Ordner, Links, Testtage und
  Bewertungen, ändert ihren Inhalt aber nicht: Löschen prüft `mayChange()`, Ändern
  `selfOnly()`. Eine fremde Office-Datei bearbeitet auch er nur mit „Bearbeiten
  durch alle“ (`mayEditFile()`).
- Den Eintrag eines anderen und an fremden Kommentaren Art, Anpinnen und Datum darf
  ein Admin ändern. Die Begründung einer Ablehnung schreibt nur um, wer abgelehnt
  hat.
- Alle Prüfungen einer Anfrage laufen vor dem ersten Schreibvorgang.
- Wer etwas nicht darf, sieht den Knopf nicht (`mayEdit()`); die Route prüft
  trotzdem selbst. Was jemand nicht sehen darf, steht nicht in der Antwort.
- Welcher Benutzer welche Sterne vergeben hat, liefert nur
  `GET /api/items/:id/votes`, und nur an Admins; außerdem steht es in der
  Exportdatei. Alle anderen Antworten nennen höchstens Schnitt und Anzahl. Testtage
  zeigen ihren Verfasser jedem.
- Die Liste der Accounts bekommt nur der Admin, deshalb gibt es keine
  Vorschlagsliste für `@name`.
- Die E-Mail-Adresse eines bestehenden Accounts ändert nur der Benutzer selbst;
  `PUT /api/users/:id` nimmt keine an. Den Rücksetzlink bekommt der Admin in der
  Antwort, damit er ihn auch ohne Mailversand weitergeben kann.
- Ein gelöschter Account verliert seinen Namen (`deleted-<id>`). Der umkehrbare
  Weg ist Sperren.

Abgelehnt:

- Registrierung ohne Freigabe durch einen Admin, auch als Einstellung.
- Den zweiten Faktor für andere verlangen oder in der Oberfläche ausschalten: Ein
  Admin, der ihn ausschaltet und danach ein neues Passwort setzt, käme in den
  fremden Account. Ausschalten können ihn der Benutzer selbst und
  `usertool.js twofactor <Name>`; Sperren lässt ihn stehen.
- Ein Merkmal „Eigentümer“ neben `users.role`: zwei Spalten könnten sich
  widersprechen.

## Sicherheit und Anmeldung

- `BEHIND_PROXY` und `PUBLIC_ADDRESS` stehen nur in der `.env`. Ein übernommener
  Admin-Account könnte sie sonst umstellen.
- Links in E-Mails entstehen nur aus `PUBLIC_ADDRESS`, nie aus dem `Host`-Header,
  den der Aufrufer bestimmt. Ohne `PUBLIC_ADDRESS` geht kein Link per E-Mail
  hinaus.
- Der Schlüssel eines Links steht hinter `#` und geht nur im Rumpf einer
  POST-Anfrage an den Server; in Pfad oder Query stünde er im Protokoll des
  Reverse Proxys. Gespeichert ist er als SHA-256 ohne Salz, sonst ließe er sich
  nicht nachschlagen.
- Routen vor der Anmeldung verraten nicht, ob ein Name oder eine Adresse
  existiert: gleicher Text, gleicher Status, gleiche Dauer. Langsames läuft nach
  der Antwort. Auch ungültige Links bekommen alle dieselbe Absage.
- Fehlversuche sperren die IP-Adresse; je Name wird die Anmeldung nur langsamer.
  Mit einer Sperre je Name könnte jeder Fremde einen Account aussperren.
  Hingenommen: eine gelungene Anmeldung setzt den Zähler der Adresse zurück.
- Vor jedem `createSession()` wird der zweite Faktor geprüft. Bei der Anmeldung
  steht `noteSuccess()` erst hinter dem zweiten Faktor; das richtige Passwort
  allein löschte sonst den Zähler für geratene Codes.
- Je Anfrage gilt genau ein Cookiename, gelesen über `sessionToken(req)`. Ein
  Rückfall auf den Namen ohne `__Host-` machte das Präfix wirkungslos. Nur
  `POST /api/logout` liest beide und beendet beide Sitzungen.
- Das Sicherheitsprotokoll speichert Nummern und feste Merkmale, nie Namen,
  Adressen oder freien Text. Ein ins Namensfeld getipptes Passwort stünde sonst
  dort. Keine Zeile bekommen das Absenden und Bestätigen einer Registrierung und
  Versuche, die mit 429 abgewiesen werden; Annehmen und Ablehnen stehen darin.
- 401, 403 und 429 von `POST /api/login` behalten ihre getrennte Bedeutung:
  fail2ban und CrowdSec werten sie im Protokoll des Proxys aus.
- Entwürfe stehen in `sessionStorage`, nicht in `localStorage`. Auf einem
  geteilten Gerät blieben sie sonst lesbar.
- Der Container läuft als root, eingeschränkt durch `read_only`,
  `cap_drop: ALL` und sechs Rechte in der Compose-Datei. Ohne root kann Kriterion
  ffmpeg nicht unter der Benutzernummer 65534 starten, und es gibt keine Proxys
  für Videos.

Abgelehnt:

- Fremde Bilder in Kommentaren und Beschreibungen (`![…](…)`): sie verrieten dem
  fremden Server die Adresse jedes Lesers.
- QR-Code für den zweiten Faktor: neue Abhängigkeit oder eigener Encoder.
- Passwort über eine Umgebungsvariable oder die Einrichtungsseite zurücksetzen.
  Der Notweg ist `usertool.js password <Name>`.
- Schlüsselwechsel und Zurückspielen eines ganzen Backups in der Oberfläche: die
  Datenbank darf dabei nicht offen sein. Es bleibt bei `keytool.sh` und
  `backuptool.sh`.
- Liste vertrauenswürdiger Proxys: eine falsche Liste zählt alle Besucher unter
  der Adresse des Proxys, und ein Angreifer sperrt alle aus.

Stolpersteine:

- `auth.log()` verwirft die ganze Zeile, wenn der Vorgang nicht in `EVENTS` oder
  das Merkmal nicht in `DETAILS` steht. Der Grund erscheint nur im
  Containerprotokoll. Dazu gehören `LOG_GROUPS` und in der Oberfläche
  `EVENT_WORD` und `DETAIL_WORD`.
- Der zweite Faktor bleibt bei SHA-1, 6 Ziffern und 30 Sekunden. Google
  Authenticator liest andere Angaben ohne Meldung falsch.
- Ein leeres Passwortfeld im Mailzugang übernimmt das gespeicherte Passwort nur
  bei gleichem Anbieter, Benutzernamen und Server. Sonst ließe es sich an einen
  fremden Mailserver schicken.
- Die Formatierung der Kommentare läuft auch im Server, über Texte bis 2 MB. Eine
  neue Formatierung braucht lineare Laufzeit und eine Grenze für die
  Verschachtelung (`MARKUP_DEPTH`).

## E-Mail

- Es gibt vier Mails, alle als reinen Text: Einladung, Zurücksetzen des
  Passworts, Bestätigung der E-Mail-Adresse bei der Registrierung und die
  Testmail. Neuigkeiten zeigt die Glocke, eine Absage an Anfragende gibt es nicht.
- Die Testmail geht immer an die Adresse des eigenen Accounts. Mit freiem
  Empfänger wäre der Knopf ein offener Mailverteiler.
- Die Frist setzt `Promise.race` in `mail.send()`. Der `socketTimeout` von
  nodemailer beginnt mit jedem empfangenen Byte neu.
- Abgelehnt: Versand über die HTTPS-Schnittstelle eines Dienstes. Ob eine Mail im
  Spam landet, entscheiden SPF, DKIM und DMARC der Domain.

## Datenbank

- Neue Angaben zu einer vorhandenen Tabelle bekommen eine eigene Tabelle mit
  Fremdschlüssel, keine neue Spalte. Der Start legt fehlende Tabellen an, fehlende
  Spalten nicht. Eine fehlende Zeile dort muss ein gültiger Zustand sein.
- Eine Nummer wird nie neu vergeben (`AUTOINCREMENT`). Der Papierkorb bringt
  Einträge mit alten Nummern zurück; Verweise zeigten sonst auf fremde Zeilen.
- Ein gelöschter Eintrag ist aus `items` weg und liegt als Paket in `trash`. Ein
  Merkmal „gelöscht“ bräuchte eine Bedingung in jeder Abfrage.
- Eine nicht gesetzte Einstellung hat keine Zeile, die Vorgabe entsteht beim
  Lesen. Eine gespeicherte Vorgabe fröre den Wert ein; so ist es nur bei
  `title_public` und `title_app`, die der erste Start anlegt.
- Was ein Admin für alle einstellt, steht in `settings`. In die Umgebung (`.env`,
  Compose-Datei) gehören nur Adressen, Port, Zeitzone, Pfade, Secrets und
  `BEHIND_PROXY`.
- Ein neuer Schlüssel in `PUT /api/settings` gehört dem Admin; persönliche kommen
  in `PERSONAL_KEYS`, die des Eigentümer-Admins in `OWNER_KEYS`.
- `items.updated_at` ändert sich nur, wenn ein Benutzer etwas am Eintrag speichert.
  Favorit, geöffneter Ordner, Stelle im Video, Vorschaubild und Wellenform rufen
  `touch` nicht auf; der Eintrag spränge sonst bei allen nach oben.
- Neue PUT-Routen: ein fehlendes Feld behält seinen Wert, ein ungültiges oder
  unveränderliches gibt 400. Ältere weichen ab: `…/editing`, `/api/signup/toggle`
  und `…/ratings` lesen ein fehlendes Feld als aus oder 0.

Abgelehnt:

- FTS5 und `LIKE` für die Suche: der Trigramm-Index findet ein oder zwei Zeichen
  nicht, `LIKE` faltet nur ASCII. Es bleibt bei `instr()` mit `kkl`.
- Tabelle für Meldungen und Lesestand je Meldung: die Glocke rechnet aus einem
  Zeitpunkt je Account (`bellSeen`).
- Eigene Tabelle für Kacheln der Fotos: kaum schneller, dafür zweite Schreib- und
  Lesewege samt Export, Import und Papierkorb.

Stolpersteine:

- Jede Abfrage, die Bewertungen zählt oder mittelt, braucht `value > 0`. Eine
  zurückgenommene Bewertung bleibt als Zeile mit 0 stehen.
- Spalten, die leer sein dürfen (`user_id`, `rejected_by`), mit `IS` und `IS NOT`
  vergleichen. `NULL != 1` ist nicht wahr, die Zeile fehlt ohne Meldung. In
  `UNIQUE` gilt `NULL` als verschieden.
- `INSERT OR REPLACE` löscht die alte Zeile samt Kindern und löst keinen
  Lösch-Trigger aus. Wo etwas daran hängt, gilt `ON CONFLICT … DO UPDATE`.
- `photos` enthält Bilder, Videos und Audiodateien. Jede Abfrage legt über `kind`
  fest, welche sie meint.
- Eine neue Tabelle mit Daten je Account braucht ein eigenes DELETE in
  `removeUser()`: die Zeile in `users` bleibt, `ON DELETE CASCADE` greift nicht.
  Eine neue Art von Beitrag gehört auch in `options.posts` und
  `countInventory()`.
- Ein geänderter Vorgabewert einer Textspalte in `schema.js` legt in jedem Bestand
  die Tabelle neu an (`renewDefaults()`), bei `photos` mit allen Bildern.
- Ein `UPDATE` an einer Zeile mit Blob schreibt sie ganz neu, sobald sich ihre
  Länge ändert, und `substr()` auf einem Blob liest ihn ganz. Oft geänderte Werte
  stehen deshalb in eigenen Tabellen, Abfragen über viele Zeilen lesen aus einem
  Index.
- `better-sqlite3` ist synchron: jede Abfrage hält den Event Loop an. Läufe über
  alle Fotos und die Prüfung der Datenbank gehören in `batchrun.js`. Vorschaubilder
  von Dokumenten, MediaInfo, Proxys und Umlagerung laufen als Warteschlange in
  `server.js`, eine Datei nach der anderen.
- Was ein Bestandslauf erzeugt hat, darf danach nicht mehr als fällig gelten; sonst
  rechnet jeder Start neu. Das prüft der Lauf je Zeile (`isUncropped()`), die
  Auswahl enthält alle.
- `bellSeen` liegt eine Sekunde vor der Serverzeit, weil `datetime('now')` nur
  Sekunden kennt. Lieber zweimal melden als gar nicht.
- Einige gespeicherte Werte sind deutsch und bleiben es: Blocknamen
  (`potenzial`, `testtage`), `ja`/`nein` in Filtern und Ansichten,
  `eigen1` bis `eigen3`. Unbekannte Werte fallen beim Lesen still heraus.
- Tabellen in JavaScript, die mit einem gesendeten Schlüssel gefragt werden, über
  `hasOwnProperty` fragen; `constructor` gälte sonst als Treffer.

## Export, Import und Backup

- Die Exportdatei bleibt JSON mit Base64. Der Export schreibt Dateiinhalte in
  Stücken, der Import legt Inhalte ab 1 Mio. Zeichen (`SPILL_FROM`) in eine Datei
  statt in den String des Eintrags: Node und Chromium erlauben je String rund
  536 Millionen Zeichen, das sind 384 MB Dateien.
- Eine neue Angabe bekommt ein eigenes, freiwilliges Feld; vorhandene behalten
  ihre Form. Eine ältere Installation nimmt auch Dateien mit höherer Formatnummer.
- Benutzer stehen mit Namen in der Datei. Der Import legt nie einen Account an;
  unbekannte Namen fallen an den Einspielenden und werden gemeldet.
- Nur der Papierkorb darf beim Einspielen eine Datei auf der Platte beim Namen
  nennen (`data_stored`). `/api/import` übergeht das Feld.
- Der Import wandelt PNG nicht um; die eine Anfrage dauerte sonst ein Vielfaches.
- Alter und Reihenfolge der Backups kommen aus der Änderungszeit der Datei, nicht
  aus dem Namen.
- Das Löschen alter Backups ist ab Werk aus. Ohne Schalter und mit fester Frist
  löscht Kriterion den Papierkorb (`TRASH_DAYS`), das Sicherheitsprotokoll
  (`LOG_DAYS`), abgelaufene Links, unbestätigte Registrierungen, ungenutzte
  Sitzungen, Zähler der Anmeldebremse und abgebrochene Uploads.
- Kriterion legt nie selbst einen Schalter um; fehlt eine Voraussetzung, nennt die
  Karte den Grund.

Abgelehnt:

- Fortschrittsanzeige für Export und Import: die Größe eines Exports ist vorher
  nur geschätzt, und der Import antwortet erst, wenn er fertig ist.
- Backups packen: verschlüsselte Seiten werden dabei nicht kleiner.
- Ordner je Backup: eine Datei gehört zu mehreren Backups und liegt nur einmal in
  `kriterion-files/`.
- `../kriterion-backup` als Vorgabe: zwei Installationen nebeneinander teilten sich
  den Ordner. Das Aufräumen wählt nach Dateiname und Alter und löschte die Backups
  der anderen. Als eigene Wahl bleibt der Pfad empfohlen.

Stolpersteine:

- Eine neue Angabe an einem Eintrag gehört in `entryAsBundle()` und in den Import:
  bei Fotos, Dateien und Medien in Kommentaren liest `importPrepare()` sie, und
  `importEntries()` schreibt sie; alles andere steht nur in `importEntries()`. Der
  Papierkorb nutzt für ganze Einträge dieselben Funktionen; fehlt sie dort, geht
  sie beim Wiederherstellen verloren.
- Eine Angabe an einer Datei gehört auch in `fileIntoTrash()` und
  `fileFromTrash()` sowie in `entryFiles()` und `fileFromBackup()`. Einzeln
  gelöschte und aus einem Backup geholte Dateien gehen diesen Weg.
- In `exportEnvelope()` bleibt `items` das letzte Feld. `exportHead()` schneidet
  `]}` vom Ende ab.
- Ein Backup entsteht nur mit `VACUUM INTO`. `db.backup()` scheitert an der
  verschlüsselten Datenbank.
- Bricht ein Neustart ein Backup ab, entfernt Kriterion `kriterion-files/.lock`
  selbst: beim Beenden, sonst beim Start, wenn eine Datei `.sqlite.wird` daliegt.
  Nur nach einem harten Abbruch ohne sie, etwa beim Aufräumen alter Backups, bleibt
  das Lockfile stehen. Kriterion antwortet dann bis zu 24 Stunden mit 409; von Hand
  löschen, wenn sicher kein Backup läuft.

## Dateien, Bilder und Videos

- Kacheln (`thumb`) von Fotos, Videos und Bilddateien sind fertig zugeschnitten und
  werden mit `cover` gezeigt, Vorschaubilder von Dokumenten mit `contain`: eine
  Folie bleibt ganz. Die mittlere Fassung (`medium`) wird nie beschnitten; an ihr
  wählt der Benutzer den Ausschnitt.
- Bilder in Kommentaren behalten kein Original. Sie laufen über
  `encodeCommentImage()`, nicht über `makeVariants()`.
- Ein Video wird nie von selbst ganz geladen. Das tut nur „Ganz laden“; der Player
  hat dabei keine Quelle, sonst überträgt der Browser alles zweimal.
- `disk_files.large` hält fest, ob eine Datei beim Hochladen über der Grenze lag.
  Eine spätere Änderung der Grenze setzt das Merkmal nicht neu.
- Document Server: der Schlüssel im Editor (`editorKey()`) wechselt erst am Ende
  einer Sitzung. Wechselte er vorher, überschriebe ein zweiter Bearbeiter den
  ersten.
- Der Callback des Document Servers speichert auch, wenn dieser inzwischen
  ausgeschaltet ist. Eine laufende Bearbeitung ginge sonst verloren.

Abgelehnt:

- Bilder je nach Herkunft (Strg+V oder Datei) anders ablegen: der Server sieht die
  Herkunft nicht.
- `nearLossless` für die Ableitungen: sechsmal so groß. AVIF: langsamer, und
  ältere Browser zeigen es nicht.
- Eigene Steuerleiste für Videos und umgewandelte Fassungen für Audio.

Stolpersteine:

- Eine neue Datei unter `data/files/` entsteht so: Name in `DISK_WRITING`, nach
  `upload/` schreiben, Zeile mit `commitFull()`, dann `moveIntoPlace()`. In anderer
  Reihenfolge löscht der Aufräumlauf sie, oder nach einem Stromausfall fehlt die
  Zeile. Ausnahmen: Beim Upload in Stücken schützt die Zeile in `uploads` den Namen;
  ein Proxy entsteht direkt unter `proxy/` und wird bei Verlust neu gerechnet.
- Scheitert das Vorschaubild eines Dokuments vorübergehend, kommt die Nummer in
  `TILES_FAILED`; scheitert MediaInfo, in `MEDIA_FAILED` oder `PHOTO_MEDIA_FAILED`.
  Der stündliche Lauf versucht es wieder.
- `sharp` wertet nur das letzte `.resize()` einer Kette aus.
- Kann sich ein Bild oder Proxy unter derselben Nummer ändern, trägt seine Adresse
  `v=`; der Browser hält sonst bis zu sieben Tage die alte Fassung. Solche Adressen
  bauen nur `imageSource()`, `fileTileSource()` und `proxySource()`.
- Eine neue Route, die mehr als 10 MB annimmt, gehört in den Pfad für CrowdSec in
  allen drei README und als Hinweis ins CHANGELOG.

## Oberfläche

- Die Übersicht lädt alle Einträge; Filter, Sortierung und die Zahlen an den
  Filtern rechnet der Browser. Abgelehnt sind Seitenzahlen und Teilabrufe.
- Status und Sortierung sind unabhängig. Favoriten und Neues stehen nicht von
  selbst oben: für Favoriten gibt es einen Filter, Neues zeigt die Glocke.
- Eine Filterpille ohne Treffer wird gedämpft und bleibt anklickbar. Ein Knopf
  neben anderen, der gerade nicht gilt, wird deaktiviert, nicht ausgeblendet.
  Ausgenommen sind „Auswählen“, wenn es nichts zu wählen gibt, „Verschieben nach …“
  in der Auswahlleiste und die Knöpfe im Vollbild.
- Fett ist nur `**`, kursiv nur `_`, ein Zeilenumbruch bleibt ein Umbruch.
  Vorhandene Texte sähen sonst anders aus.
- „Abbrechen“ bricht den ganzen Vorgang ab und löst nie etwas aus. Eine Wahl
  zwischen zwei Wegen bekommt zwei Knöpfe mit Verben.
- Escape schließt einen Dialog auch mit getipptem Text, ein Klick daneben und Zurück
  im Browser nur ohne. Solange „Abbrechen“ während einer Anfrage gesperrt ist,
  schließt keiner der drei Wege.
- Jede Einstellung entsteht mit `setting()`: ein Satz, der Rest unter „Mehr“. Was
  ein Admin nicht ändern darf, steht dort als Text.
- Die Adresse eines Kommentars trägt seine Id. Die angezeigte Nummer rückt nach,
  wenn ein früherer gelöscht wird.

Abgelehnt:

- Taste oder Wischgeste zum nächsten Eintrag: Pfeiltasten und Wischen wechseln das
  Bild, die Tasten Bild auf und Bild ab rollen die Seite.
- Suchfeld in den Einstellungen und am Telefon in Unteransichten.
- Editor aus einer Bibliothek: Kommentar und Beschreibung bleiben ein `<textarea>`
  mit Knopfleiste.
- „Rückgängig“ nach dem Löschen eines Fotos oder Eintrags.
- Größere Trefferflächen für Sterne und Pillen am Telefon.
- Drittes Farbschema, Umschalter in der Kopfzeile, helles Vollbild. Vorgabe ist das
  dunkle Schema; „Auto“ folgt dem Betriebssystem.
- Filter „Neu seit …“ neben der Glocke: zwei Anzeigen widersprachen sich.

Stolpersteine:

- `http://<Server>:3100` im Heimnetz ist kein sicherer Kontext:
  `navigator.clipboard` und `navigator.wakeLock` fehlen. Kopiert wird über
  `copyText()`.
- Nach jedem `await` prüft eine zeichnende Funktion, ob ihre Ansicht noch steht:
  `VIEW_RUN` in Ansichten, `isConnected` am Element, `cardOpen()` in den
  Einstellungen.
- Dialoge nur über `openModal()`. Jeder legt einen Eintrag im Verlauf an; wer
  danach die Ansicht wechselt, wartet auf `dialogSettled()`.
- Eine Adresse ohne Wechsel der Ansicht setzt `history.replaceState()`.
  `location.hash` zeichnet ein zweites Mal.
- Vor dem Entfernen eines Betrachters oder Editors `destroyEditor()` rufen; er
  bliebe am Document Server verbunden. `drawAtts()` leert `#atts` nie.
- `String.replace()` deutet `$&` im Ersatztext. Fremden Text als Funktion
  übergeben.
- Maße für Text in rem oder em: die Schriftgröße ist von 80 bis 120 % einstellbar.
- Eine Route, die die Oberfläche anfragt, liefert bei 403 und 413 JSON mit dem Text
  in `error`. Fehlt er, meldet die Oberfläche, der Reverse Proxy habe abgewiesen.

## Sprache

- Deutsch ist die Vorlage. Englisch und Türkisch folgen in Inhalt, Platzhaltern
  und Zahl der Sätze.
- Türkisch setzt nach einer Zahl die Einzahl (`_afterNumber` in der Sprachdatei).
  Das Wort zu einer Zahl liefert nur `counted()`, für Vokabeln `vThing()`,
  `vTime()`, `vReport()`, `vTask()` und `vRating()`. `plural()` beachtet
  `_afterNumber` nicht.
- Im Türkischen hängt nie eine Endung an einem Platzhalter; ein festes Wort
  daneben trägt sie.
- „Löschen“ heißt: danach weg. „Entfernen“ heißt: aus einer Liste, der Gegenstand
  bleibt. Englisch Delete und Remove, türkisch Sil und Kaldır.
- Feste Wörter im Türkischen: Eintrag Öğe (nicht Kayıt), Kriterium Ölçüt (nicht
  Kriter), Bewertung Değerlendirme, Note Puan, Backup Yedekleme, Tag Etiket,
  Passwort Parola (nicht Şifre), Anfrage Başvuru. „Kayıt“ bleibt für die
  Registrierung und als Wort, das eine Endung trägt. Anrede mit sen, ohne „lütfen“.
- Feste Wörter im Englischen: Eintrag Entry (nicht Item), Bewertung Rating (nicht
  Review), Note Score, Papierkorb Trash, Einladungslink invitation link, Bestand
  Inventory. Schreibweise en-GB, email ohne Bindestrich.

Stolpersteine:

- Umbenennen schickt in `language` die in der Karte gewählte Sprache
  (`namesLanguage()`), auch wenn dort ein Rückfall steht. Gewicht ändern schickt die
  Sprache, aus der der gezeigte Name stammt. Ohne `language` überschreibt der Server
  den Namen der Grundzeile.
- Felder für Namen je Sprache zeigen nur den Namen, der in dieser Sprache
  gespeichert ist; ein Rückfall steht als Platzhalter. Als Wert im Feld legte
  „Speichern“ ihn als Namen dieser Sprache ab.
- Für Wortgrenzen `(?<![\p{L}\p{N}_])` mit dem Flag `u` statt `\b`: ş, ğ und ü
  sind für `\b` keine Wortzeichen.
- Überschriften mit `İ` sind auf GitHub kein Ziel für Sprungmarken.

## Betrieb

- Verlässlich über Versionen bleiben: Datenverzeichnis, Exportformat, Schlüssel der
  `.env`, die Befehle von `usertool.js`, `keytool.sh` und `backuptool.sh` und die
  in der README genannten Anfragen für Skripte. Alle anderen Routen dürfen sich
  mit der Oberfläche ändern.
- Express bleibt auf Hauptversion 4, bis eine Sicherheitslücke den Wechsel
  verlangt.
- In der Compose-Datei steht der Port als feste Zahl. Eine Variable wurde auf
  einem Zielsystem nicht aufgelöst, der Container war nicht erreichbar.
- Der Fingerprint deckt die Module des Servers, `batchrun.js`, `package.json` und
  `public/`, nicht die Werkzeuge für die Befehlszeile.

## Prüfstand

- `npm test` startet keinen Browser. jsdom rechnet kein Layout und wendet keine
  CSP an; Umbruch, Überlauf und Ziehen werden mit `tools/ux/` in Edge geprüft.
- Der Mock in `test/dom.js` und der gestellte Document Server belegen nichts über
  die Gegenseite. Jedes neue Feld auch an der echten Antwort prüfen, jede Änderung
  an `docserver.js` gegen einen echten Document Server.
- Rechte mit einem Account ohne Adminrolle prüfen, daneben den Erfolgsfall und
  einen Blick in die Datenbank.
- Zu jeder Prüfung auf Abwesenheit gehört eine auf Anwesenheit im selben
  Ausschnitt. Über einer leeren Liste ist jede Verneinung wahr.
- Fällt eine Zusage weg, wird ihre Prüfung umgeschrieben, nicht gelöscht. Feste
  Zahlen (Routen, Rückbauten, Wartezeiten) werden nachgezogen, nicht gelockert.
- Zeitstempel in Testdaten rechnen gegen die Uhr, nie als festes Datum; Sitzungen,
  Links und Papierkorb haben mitlaufende Fristen.
- Gewartet wird mit `until()` oder `logUntil()` und Obergrenze, nicht mit fester
  Zeit.
- Zwei Läufe zugleich brauchen verschiedene `PORT_OFFSET` (0, 3500, 7000, 10500).
  Die meisten `test/release_*.js` nutzen die Portbasis 7340, auch zwei einzeln
  gestartete Module stören sich also.
- `counterproof.js` arbeitet auf `git archive HEAD`: erst committen, und während
  des Laufs weder committen noch `npm test` starten. Ob die rote Prüfung die
  gemeinte ist, sagt nur der Vergleich mit `expected`.
- Ein Rückbau macht eine Stelle wirkungslos, statt sie zu entfernen. Bleibt er
  stumm, fehlt eine Prüfung, oder die Zeile bewirkt nichts.
- Eine einzelne Gegenprobe geht schneller von Hand: Arbeitsbaum kopieren, Suchtext
  ersetzen, `node test/<Modul>.js "<Gruppe>"`.
- `npm test` wird ohne Änderung am Code rot, wenn `npm audit` eine neue Lücke
  meldet. Gegenproben deshalb mit `NPM_CONFIG_OFFLINE=true` fahren.
- Viele Prüfungen lesen `public/style.css` als Text samt Kommentaren. Kommentare
  schreiben geprüfte Selektoren nicht aus.

## Offen

Fehler:

- `LANGUAGES[…]` in `server.js` lässt `constructor` als Sprache durch.
- `tMarks()` in `public/app.js` übergibt den Ersatztext als String; ein Pfad mit
  `$&` erscheint verstümmelt.
- Tippt jemand einen neuen Kommentar, während der vorige noch gesendet wird, und
  scheitert das Senden, ist der Text des vorigen verloren. Dessen Bild hängt dann am
  neuen Text.
- In „Ansicht speichern“, „Mailzugang“, „Eintrag anlegen“, „Datei umbenennen“ und
  beim Anlegen und Bearbeiten eines Ordners ist „Abbrechen“ während der Anfrage
  nicht gesperrt, anders als in `passwordDialog()`. Escape oder „Abbrechen“ schließt
  den Dialog; gespeichert wird trotzdem, oft sichtbar erst beim nächsten Zeichnen.
- Der Kommentar zu `folders.test_day_id` in `schema.js` ist überholt: zwei Routen
  setzen die Spalte.
- `--accent` als Kante misst im hellen Schema auf Weiß 2,61 : 1, die Grenze ist 3 : 1.
  Rund 25 Regeln nutzen es so, etwa `.cmt.report` und `.thumb.current`.
- Eine Adresse, die auf der offenen Anmeldeseite in denselben Tab eingegeben wird,
  ist nach dem Anmelden vergessen; es kommt die Übersicht.
- Weiße Schrift auf Rot misst im dunklen Schema 3,41 : 1 (Fehlermeldungen,
  Fehlerzustand einer Datei).

Grenzen, die bekannt sind:

- Exportdateien vor Austauschformat 24 nennen keine Nummern; Verweise darin können
  nach einem Umzug auf falsche Einträge zeigen.
- Zwei Kopien einer Installation aus demselben Backup haben dieselbe Kennung.
  Legt man danach in beiden Einträge an, kann ein Verweis beim Import den falschen
  treffen.
- Ist die WAL-Datei auf voller Platte schon voll beschrieben, scheitert auch das
  Löschen mit 507.
- Kommentare haben keinen Abgleich mit einem neueren Stand; die letzte Speicherung
  gewinnt. Bilder eines Entwurfs gehen beim Verlassen verloren, mit Hinweis.
- Antwortet eine Netzfreigabe gar nicht, lädt der Reiter „Backup“, bis sie es tut.
- Öffnet eine Adresse das Vollbild beim Laden, kann Zurück in Chrome den Eintrag
  verlassen.

Nicht geprüft:

- Image für arm64, `release.yml` auf GitHub, Quick Sync mit den Rechten der
  Compose-Datei, das Datumsfeld in Firefox und Safari, ein echter Document Server
  am Telefon, HDR-Videos und `mkv` mit mehreren Spuren im Proxy.
- Die türkischen Texte hat kein Muttersprachler gelesen. „küçük resim“ und „kapak
  resmi“, „özgün“ und „orijinal“ stehen nebeneinander; je Sache soll ein Wort
  bleiben.

Ideen:

- Node 24 und die nächste Hauptversion des SQLite-Treibers, bevor der Support für
  Node 22 im April 2027 endet.
- Umsortieren per Tastatur; heute geht es nur mit Maus und Finger.
- Vorschau im Papierkorb vor dem Wiederherstellen.
- Große Bestände stückweise zeichnen und Antworten der API komprimieren; lohnt
  erst ab mehreren hundert Einträgen.
