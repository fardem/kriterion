# Testumgebung für die Oberfläche

Startet Kriterion auf einer Kopie fester Beispieldaten und öffnet angemeldete
Seiten in Microsoft Edge in fünf Gerätegrößen. Für Prüfungen im Browser
und die Bilder der README. Alles Erzeugte liegt in `tools/ux/work/` und ist
nicht im Repository.

## Einrichten, einmal je Container

```sh
sh tools/ux/setup.sh          # als root: Edge, Roboto, Noto Color Emoji, rund 30 s
node tools/ux/seed.js         # Beispieldaten nach work/seed-data, rund 30 s
node tools/ux/check.js        # Probelauf, Screenshots nach work/shots/aufbau/
```

`seed.js` bricht ab, wenn `work/seed-data` schon da ist; neu mit `--fresh`.
`work/key.txt` ist der `ENCRYPTION_KEY` der Beispieldaten. Wird er gelöscht,
muss `seed.js --fresh` laufen.

## Dateien

| Datei | Inhalt |
|---|---|
| `lib.js` | `startCopy`, `DEVICES`, `launch`, `newPage`, `open`, `settled`, `shot`, `measure` |
| `seed.js` | legt Medien, Beispieldaten und `work/manifest.json` an |
| `make-manifest.js` | schreibt `work/manifest.json` aus `work/seed-result.json` |
| `check.js` | Probelauf |
| `screenshots.js` | schreibt die fünf Bilder nach `docs/screenshots/` aus eigenen englischen Beispieldaten und den Fotos in `photos/`, rund 40 s; `node tools/ux/screenshots.js 20150 entry` nur eines |
| `photos/` | 15 Produktfotos für `screenshots.js`, von einer KI erzeugt, 1600 × 1200 |
| `setup.sh` | Browser und Schriften |
| `tmpfs-run.sh` | startet den Server per `unshare` mit tmpfs auf `/tmp` wie im Container; ohne tmpfs legt Kriterion keine Proxys an |
| `work/manifest.json` | Zugangsdaten, IDs der Einträge und Dateien, Adressen der Ansichten |

## Ablauf

1. Port wählen, im Bereich 20100 bis 20999. Die Spanne 3900 bis 17679 gehört
   `npm test`.
2. `startCopy(port)` kopiert `work/seed-data`, startet den Server und meldet
   `admin` an. Nicht je Screenshot neu anmelden: die Anmeldung ist gedrosselt.
3. `newPage(browser, gerät, { colorScheme })` öffnet eine Seite mit den Cookies.
4. `open(page, '#/item/2')` wechselt die Ansicht und wartet, bis keine Anfrage
   mehr läuft.
5. `shot(page, bereich, name)` speichert nach `work/shots/<bereich>/<name>.png`.
6. `stop()` beendet den Server und löscht die Kopie.

```js
const lib = require('./tools/ux/lib.js');
const m = require('./tools/ux/work/manifest.json');

(async () => {
  const s = await lib.startCopy(20150);
  const browser = await lib.launch();
  try {
    for (const device of ['desktop', 'tabletHoch', 'telefon']) {
      const page = await lib.newPage(browser, device, { colorScheme: 'dark' });
      await lib.open(page, m.beispiele.vollbildProxyVideo, { settle: 1500 });
      await lib.shot(page, 'vollbild', device);
      console.log(await lib.measure(page, '.lightbox .lb-btn:not([hidden])'));
      await page.context().close();
    }
  } finally {
    await browser.close();
    await s.stop();
  }
})();
```

Maße mit `measure(page, selector)` oder `getBoundingClientRect()` nehmen, nicht
am Screenshot schätzen.

## Geräte (`lib.DEVICES`)

| Name | Viewport | Faktor | Eingabe |
|---|---|---|---|
| `desktop` | 1440 × 900 | 1 | Maus |
| `tabletHoch` | 820 × 1180 | 2 | Touch |
| `tabletQuer` | 1180 × 820 | 2 | Touch |
| `telefon` | 411 × 891 | 2,625 | Touch |
| `telefonKlein` | 360 × 780 | 3 | Touch |

## Beispieldaten

- Accounts `admin` (Eigentümer-Admin) und `mara` (Benutzer);
  `startCopy(port, { user: 'mara' })` meldet `mara` an.
- 13 Einträge und 1 im Papierkorb, 3 Kategorien, Testtage von 2022 bis 2026.
- Eintrag 2 (Gimbal): 15 Dateien, Ordner „Rohdaten“ mit 2 Dateien, HEVC-Video
  mit Proxy, PDF, Text, eine Datei mit langem Namen.
- Eintrag 6 (Espresso): Video in der Bildleiste, Kommentar mit Bild.
- Audiodateien gibt es nicht; für Audio eigene Dateien mit ffmpeg erzeugen und
  mit `s.client.upload()` hochladen.

## Kein Befund

- `launch()` nimmt Edge. Mit `launch({ engine: 'chromium' })` läuft das
  Chromium von Playwright; dort steht bei H.264 „nicht abspielbar“.
- Element- und Ganzseiten-Screenshots schalten in Edge die Touch-Emulation ab.
  Für Maße am Touchgerät Viewport-Screenshots mit `clip` nehmen.
- Beide Accounts stehen auf „Wie Gerät“, damit `colorScheme` wirkt.
- Änderungen über die Oberfläche treffen nur die Kopie in `work/runs/`.
