/* Schreibt work/manifest.json aus work/seed-result.json. seed.js ruft es am Ende auf. */
const fs = require('fs');
const path = require('path');
const lib = require('./lib');

function build() {
  const r = JSON.parse(fs.readFileSync(path.join(lib.WORK, 'seed-result.json'), 'utf8'));
  const title = (id) => (r.itemList.find(i => i.id === id) || {}).title || null;
  const f = (name) => ({ id: r.files[name].id, name, preview: r.files[name].preview, codec: r.files[name].codec,
    proxy: r.files[name].proxy, folder: r.files[name].folder });
  const gimbal = r.items.gimbal;
  const espressoPhotos = r.photos.espresso;
  const topMedia = Object.entries(r.files).filter(([, a]) => a.folder == null && (a.preview === 'image' || a.preview === 'video'));
  const byTitle = (t) => (r.itemList.find(i => i.title.startsWith(t)) || {}).id;
  const m = {
    beschreibung: 'Beispieldaten fuer Screenshots von Kriterion. Erzeugt von seed.js, gestartet mit lib.startCopy(port).',
    zugang: {
      admin: { user: lib.ADMIN.user, password: lib.ADMIN.password, rolle: 'Eigentuemer (erster Account, Rolle owner)' },
      zweiterAccount: { user: lib.SECOND.user, password: lib.SECOND.password, rolle: 'Benutzer (user)' },
      hinweis: 'startCopy(port) meldet admin an; startCopy(port, { user: "mara" }) den zweiten Account. ' +
        'Beide Accounts haben die Darstellung "Wie Geraet": das Farbschema folgt colorScheme von Playwright.'
    },
    titel: { oeffentlich: 'Bewertungskatalog', app: 'Produkttests' },
    kategorien: r.categories,
    kriterien: r.criteria,
    eintraege: {
      drill: { id: r.items.drill, title: title(r.items.drill),
        inhalt: '3 Fotos (quer, hochkant, quer), Favorit, 3 Testtage 2023-2025, Bewertung und Potenzial, 3 Tags, 2 Links, ' +
          'Beschreibung mit Fett, Liste, Zitat und Link, Kommentar und Bewertung von mara',
        photos: r.photos.drill, comments: { vonMara: r.comments.maraOnDrill } },
      gimbal: { id: gimbal, title: title(gimbal),
        inhalt: `${Object.keys(r.files).length} Dateien, davon ${topMedia.length} Bilder und Videos ohne Ordner (Vollbild zaehlt "x / ${topMedia.length}"), ` +
          'Ordner "Rohdaten" mit 2 Dateien, H.264-Video, HEVC-Video mit Proxy, Hochkant-Video, PDF, Text, Datei mit langem Namen, ' +
          '2 Fotos, angehefteter Kommentar (Meldung), Aufgabe mit Faelligkeit 20.10.2026',
        photos: r.photos.gimbal, folder: r.folders.gimbalRohdaten, comments: { angeheftet: r.comments.gimbalPinned } },
      espresso: { id: r.items.espresso, title: title(r.items.espresso),
        inhalt: '2 Fotos und 1 Video (WebM VP9) in der Bildleiste, Favorit, 6 Testtage 2022-2026 (Zeitleiste), Kommentar mit Bild und Erwaehnung @mara, Antwort von mara',
        photos: espressoPhotos.filter(p => p.kind !== 'video').map(p => p.id),
        video: (espressoPhotos.find(p => p.kind === 'video') || {}).id,
        comments: { mitBild: r.comments.espressoImage } },
      longTitle: { id: r.items.longTitle, title: title(r.items.longTitle), inhalt: 'sehr langer Titel, ungetestet, nur Potenzial, 1 Foto hochkant' },
      umlaut: { id: r.items.umlaut, title: title(r.items.umlaut), inhalt: 'Umlaute und Anfuehrungszeichen im Titel, 2 Testtage 2022-2023, ohne Foto' },
      rejected: { id: r.items.rejected, title: title(r.items.rejected), inhalt: 'abgelehnt mit Begruendung, 1 Testtag, 1 Foto' },
      untested: { id: r.items.untested, title: title(r.items.untested), inhalt: 'ungetestet, ohne Kategorie, nur Potenzial' },
      lamp: { id: byTitle('Stirnlampe'), title: title(byTitle('Stirnlampe')), inhalt: '1 Foto hochkant, 1 Testtag' },
      empty: { id: r.items.empty, title: title(r.items.empty), inhalt: 'nur Titel und Kategorie: leere Bloecke' },
      meter: { id: byTitle('Multimeter'), title: title(byTitle('Multimeter')), inhalt: '1 Testtag, Tags, ohne Foto' },
      stove: { id: byTitle('Campingkocher'), title: title(byTitle('Campingkocher')), inhalt: '2 Testtage, 1 Foto, ueberfaellige Aufgabe (30.09.2026)' },
      laser: { id: byTitle('Laser'), title: title(byTitle('Laser')), inhalt: 'Testtag 28.09.2026, erledigte Aufgabe' },
      secondUser: { id: r.items.secondUser, title: title(r.items.secondUser),
        inhalt: 'Eintrag von mara mit Foto, Testtag, Bewertung und eigenem Kommentar', comments: { vonMara: r.comments.maraOwn } },
      trashed: { id: r.items.trashed, title: 'Alter Wasserkocher (doppelt angelegt)', inhalt: 'im Papierkorb (Einstellungen > Bestand > Papierkorb)' }
    },
    dateien: {
      eintrag: gimbal,
      proxyVideo: f('Testfahrt_HEVC_1080p.mp4'),
      h264Video: f('Testfahrt_H264.mp4'),
      hochkantVideo: f('Schwenk_hochkant.mp4'),
      grossesJpeg: f('Gimbal_Gesamtansicht.jpg'),
      hochkantJpeg: f('Kalibrierung_hochkant.jpg'),
      png: f('Montageplatte_Detail.png'),
      pdf: f('Bedienungsanleitung.pdf'),
      text: f('Notizen_Testlauf.txt'),
      langerName: f(Object.keys(r.files).find(n => n.startsWith('Messprotokoll'))),
      ordner: { id: r.folders.gimbalRohdaten, name: 'Rohdaten', dateien: Object.entries(r.files).filter(([, a]) => a.folder != null).map(([n, a]) => ({ id: a.id, name: n })) },
      alle: Object.entries(r.files).map(([n, a]) => ({ id: a.id, name: n, preview: a.preview, folder: a.folder, proxy: a.proxy }))
    },
    proxy: r.proxy,
    adressen: {
      anmeldung: { hash: '#/', hinweis: 'ohne Cookies: Kontext ohne newPage-Cookies oeffnen' },
      uebersicht: '#/',
      eintrag: '#/item/{id}',
      eintragMitSuchbegriff: '#/item/{id}?q={begriff}',
      kommentar: '#/item/{id}?c={kommentarId}',
      fotoVollbild: '#/item/{id}/photo/{fotoId}',
      dateiVollbild: { hash: '#/item/{id}/file/{dateiId}', hinweis: 'Bild oder Video: oeffnet das Vollbild im Eintrag; PDF und Text: eigene Dateiansicht' },
      dateiBearbeiten: '#/item/{id}/file/{dateiId}/edit',
      ordner: '#/item/{id}/folder/{ordnerId}',
      offeneAufgaben: '#/open',
      vergleich: { hash: '#/compare', hinweis: 'Auswahl liegt nur im Speicher: in der Uebersicht mindestens 2 Eintraege zum Vergleich waehlen, dann die Leiste unten' },
      einstellungen: {
        start: '#/system',
        persoenlich: '#/system/personal',
        bestand: '#/system/inventory',
        benutzer: '#/system/users',
        datenbank: '#/system/database',
        backup: '#/system/backup',
        installation: '#/system/installation'
      },
      papierkorb: { hash: '#/system/inventory', hinweis: 'Karte "Papierkorb" im Abschnitt "Bestand"' },
      proxyKarte: { hash: '#/system/installation', hinweis: 'Karte "Proxy" im Abschnitt "Installation"' }
    },
    beispiele: {
      eintragMitDateien: `#/item/${gimbal}`,
      dateienOrdner: `#/item/${gimbal}/folder/${r.folders.gimbalRohdaten}`,
      vollbildProxyVideo: `#/item/${gimbal}/file/${r.files['Testfahrt_HEVC_1080p.mp4'].id}`,
      vollbildGrossesJpeg: `#/item/${gimbal}/file/${r.files['Gimbal_Gesamtansicht.jpg'].id}`,
      vollbildFoto: `#/item/${r.items.drill}/photo/${r.photos.drill[0]}`,
      vollbildVideoAmEintrag: `#/item/${r.items.espresso}/photo/${(espressoPhotos.find(p => p.kind === 'video') || {}).id}`,
      pdfAnsicht: `#/item/${gimbal}/file/${r.files['Bedienungsanleitung.pdf'].id}`,
      textAnsicht: `#/item/${gimbal}/file/${r.files['Notizen_Testlauf.txt'].id}`,
      kommentarMitBild: `#/item/${r.items.espresso}?c=${r.comments.espressoImage}`,
      abgelehnt: `#/item/${r.items.rejected}`,
      langerTitel: `#/item/${r.items.longTitle}`
    },
    beobachtungenBeimAnlegen: [
      'Die mitgelieferten Kriterien heissen auf einer neuen Installation englisch (Appearance, Workmanship, Functionality): ' +
        'server.js legt sie in languageBase() = en an, auch wenn die Oberflaeche deutsch ist. Die eigenen heissen deutsch.',
      ...(r.notes || [])
    ],
    umgebung: [
      'Browser: lib.launch() nimmt Microsoft Edge (Chromium 154), weil das Chromium von Playwright kein H.264 abspielt; ' +
        'mit lib.launch({ engine: "chromium" }) erscheint bei H.264-Videos "nicht abspielbar" -- das ist kein Befund.',
      'Schriften: Roboto als system-ui und sans-serif (wie Android), Noto Color Emoji fuer Emoji (/etc/fonts/local.conf).',
      'Der Server laeuft per unshare mit tmpfs auf /tmp wie im Container; sonst zeigt die Karte "Proxy" "kein tmpfs".',
      'Heute ist der 05.10.2026; Faelligkeiten und Testtage beziehen sich darauf.'
    ]
  };
  fs.writeFileSync(path.join(lib.WORK, 'manifest.json'), JSON.stringify(m, null, 2) + '\n');
  return m;
}

if (require.main === module) { build(); console.log('manifest.json geschrieben'); }
module.exports = { build };
