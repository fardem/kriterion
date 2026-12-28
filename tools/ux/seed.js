/* Legt work/seed-data einmal an: Server auf leerem Verzeichnis, Setup, Beispieldaten ueber die API,
   Proxy abwarten, Server mit SIGTERM beenden. Aufruf: node tools/ux/seed.js [port] [--fresh]
   Schreibt work/manifest.json. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');
const lib = require('./lib');
const sharp = require(path.join(lib.ROOT, 'node_modules', 'sharp'));

const PORT = Number(process.argv.find(a => /^\d+$/.test(a)) || 20011);
const MEDIA = path.join(lib.WORK, 'media');
const FFMPEG = '/usr/bin/ffmpeg';
const say = (...a) => console.log('[seed]', ...a);

/* ---- Medien ---- */
const PALETTES = [
  ['#1d4e89', '#00b2ca', '#7dcfb6'], ['#6a040f', '#d00000', '#ffba08'], ['#283618', '#606c38', '#dda15e'],
  ['#3a0ca3', '#7209b7', '#f72585'], ['#003049', '#d62828', '#fcbf49'], ['#264653', '#2a9d8f', '#e9c46a'],
  ['#22223b', '#4a4e69', '#c9ada7'], ['#0b132b', '#3a506b', '#5bc0be'], ['#5f0f40', '#9a031e', '#fb8b24'],
  ['#2b2d42', '#8d99ae', '#ef233c'], ['#006d77', '#83c5be', '#ffddd2'], ['#432818', '#99582a', '#ffe6a7']
];
function pictureSvg(w, h, label, n) {
  const [a, b, c] = PALETTES[n % PALETTES.length];
  const s = Math.min(w, h);
  const circles = Array.from({ length: 7 }, (_, i) => {
    const x = ((i * 0.37 + n * 0.11) % 1) * w, y = ((i * 0.61 + n * 0.23) % 1) * h;
    return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(s * (0.08 + (i % 3) * 0.05)).toFixed(0)}" fill="${i % 2 ? c : b}" opacity="0.45"/>`;
  }).join('');
  const fs1 = Math.round(s * 0.075), fs2 = Math.round(s * 0.04);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
    <rect width="100%" height="100%" fill="url(#g)"/>${circles}
    <rect x="${w * 0.06}" y="${h * 0.06}" width="${w * 0.88}" height="${h * 0.88}" fill="none" stroke="${c}" stroke-width="${s * 0.01}"/>
    <text x="50%" y="46%" text-anchor="middle" font-family="Roboto, sans-serif" font-weight="700" font-size="${fs1}" fill="#fff">${label}</text>
    <text x="50%" y="${46 + 8}%" text-anchor="middle" font-family="Roboto, sans-serif" font-size="${fs2}" fill="#fff" opacity="0.85">${w} × ${h}</text>
  </svg>`);
}
let pictureCount = 0;
async function picture(w, h, label, format = 'jpeg') {
  const n = pictureCount++;
  const img = sharp(pictureSvg(w, h, label, n));
  return format === 'png' ? img.png().toBuffer() : img.jpeg({ quality: 88 }).toBuffer();
}

function ffmpeg(args, out) {
  const file = path.join(MEDIA, out);
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return fs.readFileSync(file);
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args, file], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`ffmpeg ${out}: ${r.stderr}`);
  return fs.readFileSync(file);
}
const still = (video, at, out) => ffmpeg(['-ss', String(at), '-i', path.join(MEDIA, video), '-frames:v', '1', '-q:v', '3'], out);

function makeVideos() {
  fs.mkdirSync(MEDIA, { recursive: true });
  const src = (size, d, rate = 30) => ['-f', 'lavfi', '-i', `testsrc2=duration=${d}:size=${size}:rate=${rate}`,
    '-f', 'lavfi', '-i', `sine=frequency=440:duration=${d}`];
  const v = {};
  say('ffmpeg: H.264 1280x720 10 s');
  v.h264 = ffmpeg([...src('1280x720', 10), '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart'], 'testfahrt_h264.mp4');
  say('ffmpeg: H.264 hochkant 720x1280 6 s');
  v.portrait = ffmpeg([...src('720x1280', 6), '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '128k', '-shortest', '-movflags', '+faststart'], 'schwenk_hochkant.mp4');
  say('ffmpeg: HEVC 1920x1080 10 s (braucht Proxy)');
  v.hevc = ffmpeg([...src('1920x1080', 10), '-c:v', 'libx265', '-preset', 'ultrafast', '-tag:v', 'hvc1',
    '-pix_fmt', 'yuv420p', '-x265-params', 'log-level=error', '-c:a', 'aac', '-b:a', '128k', '-shortest',
    '-movflags', '+faststart'], 'testfahrt_hevc_1080p.mp4');
  say('ffmpeg: VP9 WebM 1280x720 6 s (Video am Eintrag)');
  v.webm = ffmpeg([...src('1280x720', 6), '-c:v', 'libvpx-vp9', '-b:v', '1M', '-deadline', 'realtime', '-cpu-used', '8',
    '-c:a', 'libopus', '-shortest'], 'espresso_bezug.webm');
  v.stillH264 = still('testfahrt_h264.mp4', 1, 'still_h264.jpg');
  v.stillPortrait = still('schwenk_hochkant.mp4', 0.6, 'still_portrait.jpg');
  v.stillHevc = still('testfahrt_hevc_1080p.mp4', 1, 'still_hevc.jpg');
  v.stillWebm = still('espresso_bezug.webm', 0.6, 'still_webm.jpg');
  return v;
}

/* Einseitiges PDF mit Text, Offsets der xref gerechnet; `extra`: Bytes eines ungenutzten Objekts, fuer die Dateigroesse. */
function makePdf(lines, extra = 0) {
  const esc = (s) => s.replace(/[\\()]/g, m => '\\' + m);
  const content = 'BT /F1 22 Tf 72 760 Td (' + esc(lines[0]) + ') Tj /F1 12 Tf ' +
    lines.slice(1).map(l => `0 -22 Td (${esc(l)}) Tj`).join(' ') + ' ET';
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  ];
  if (extra) objs.push(`<< /Length ${extra} >>\nstream\n${crypto.randomBytes(extra).toString('latin1')}\nendstream`);
  let out = '%PDF-1.4\n';
  const offsets = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` +
    offsets.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') +
    `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/* ---- Aufrufe der API je Eintrag ---- */
const createItem = async (who, title, description = '') => (await who.call('POST', '/api/items', { title, description })).id;
const rate = async (who, id, list, values) => {
  for (let i = 0; i < list.length; i++) if (values[i]) await who.call('PUT', `/api/items/${id}/ratings`, { criterionId: list[i].id, value: values[i] });
};
const days = async (who, id, list) => { for (const [day, rating] of list) await who.call('POST', `/api/items/${id}/test-days`, { day, rating }); };
const tags = async (who, id, list) => { for (const name of list) await who.call('POST', `/api/items/${id}/tags`, { name }); };
const links = async (who, id, list) => { for (const url of list) await who.call('POST', `/api/items/${id}/links`, { url }); };
const comment = async (who, id, text, extra = {}, images = []) => {
  const fields = [['text', text]];
  if (extra.kind) fields.push(['kind', extra.kind]);
  if (extra.pinned) fields.push(['pinned', '1']);
  if (extra.dueDate) fields.push(['dueDate', extra.dueDate]);
  for (const im of images) fields.push(['images', im]);
  const d = await who.form('POST', `/api/items/${id}/comments`, fields);
  return Math.max(...d.comments.map(c => c.id));
};
const put = (who, id, body) => who.call('PUT', `/api/items/${id}`, body);

/* ---- Ablauf ---- */
async function waitFor(what, test, ms = 300000, step = 1000) {
  const end = Date.now() + ms;
  for (;;) {
    const r = await test();
    if (r) return r;
    if (Date.now() > end) return null;
    await new Promise(z => setTimeout(z, step));
  }
}

async function main() {
  const seed = lib.SEED;
  if (fs.existsSync(seed)) {
    if (!process.argv.includes('--fresh') && fs.existsSync(path.join(seed, 'katalog.sqlite')))
      throw new Error('seed-data existiert schon; neu anlegen mit --fresh');
    fs.rmSync(seed, { recursive: true, force: true });
  }
  fs.mkdirSync(seed, { recursive: true });
  const videos = makeVideos();

  const srv = lib.spawnServer(seed, PORT);
  await srv.ready;
  say(`Server auf ${srv.base}, tmpfs auf /tmp: ${srv.tmpfs}`);
  const notes = [];
  const m = { items: {}, files: {}, photos: {}, comments: {}, folders: {} };
  try {
    const A = new lib.Client(srv.base);
    await A.call('POST', '/api/setup', { user: lib.ADMIN.user, password: lib.ADMIN.password });
    A.cookies.clear();
    await A.login(lib.ADMIN.user, lib.ADMIN.password);
    await A.call('PUT', '/api/settings', { theme: 'device', language: 'de' });
    try { await A.call('PUT', '/api/settings', { languageDefault: 'de' }); }
    catch (e) { notes.push(`languageDefault de: ${e.message}`); }
    await A.call('PUT', '/api/settings', { proxyOn: true });
    await A.call('PUT', '/api/titles', { publicTitle: 'Bewertungskatalog', appTitle: 'Produkttests' })
      .catch(e => notes.push(`Titel: ${e.message}`));

    /* Kategorien und Kriterien */
    const cat = {};
    for (const name of ['Küche', 'Werkzeug', 'Outdoor & Camping'])
      cat[name] = (await A.call('POST', '/api/product-categories', { name })).id;
    await A.call('POST', '/api/criteria', { name: 'Lautstärke', phase: 'after' });
    await A.call('POST', '/api/criteria', { name: 'Ersatzteilversorgung', phase: 'before' });
    const criteria = await A.call('GET', '/api/criteria');
    const after = criteria.filter(c => c.phase === 'after'), before = criteria.filter(c => c.phase === 'before');
    say(`Kriterien: ${criteria.map(c => `${c.name} (${c.phase})`).join(', ')}`);

    /* Zweiter Account */
    await A.call('POST', '/api/users', { username: lib.SECOND.user, password: lib.SECOND.password, role: 'user' });
    const B = new lib.Client(srv.base);
    await B.login(lib.SECOND.user, lib.SECOND.password);
    await B.call('PUT', '/api/settings', { theme: 'device', language: 'de' });

    const photos = async (who, id, specs) => {
      const fields = [];
      for (const [w, h, label] of specs)
        fields.push(['photos', { buffer: await picture(w, h, label), type: 'image/jpeg', name: `${label.replace(/\W+/g, '_')}.jpg` }]);
      return who.form('POST', `/api/items/${id}/photos`, fields);
    };

    /* 1 Akku-Bohrschrauber */
    const drill = await createItem(A, 'Akku-Bohrschrauber 18 V mit zwei Akkus',
      'Kompakter Bohrschrauber für die **Werkstatt** und den Haushalt.\n\n' +
      '- Zwei Akkus mit je 2,0 Ah\n- Schnellladegerät, rund 45 Minuten\n- LED-Arbeitslicht\n\n' +
      '> Drehmoment reicht für 6-mm-Schrauben in Hartholz.\n\nHersteller: [Beispielseite](https://example.com/bohrschrauber)');
    await put(A, drill, { productCategoryId: cat['Werkzeug'], favorite: true });
    await days(A, drill, [['2023-03-14', 4], ['2024-06-02', 5], ['2025-11-20', 4]]);
    await rate(A, drill, after, [5, 4, 4, 5, 4, 3, 4, 5]);
    await rate(A, drill, before, [4, 5, 4, 4]);
    await tags(A, drill, ['Akku', 'Werkstatt', 'Empfehlung']);
    await links(A, drill, ['https://example.com/bohrschrauber', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ']);
    let d = await photos(A, drill, [[4000, 3000, 'Bohrschrauber quer'], [3000, 4000, 'Bohrschrauber hochkant'], [4000, 3000, 'Akkus und Ladegerät']]);
    m.photos.drill = d.photos.map(p => p.id);
    m.items.drill = drill;

    /* 2 Gimbal: Eintrag mit vielen Dateien */
    const gimbal = await createItem(A, 'Kamera-Gimbal für Spiegelreflex – Testaufbau',
      'Dreiachsiger Gimbal bis 3 kg Zuladung. Unter **Dateien** liegen Fotos, Videos, Anleitung und Messwerte.\n\n' +
      '1. Kamera ausbalancieren\n2. Motoren kalibrieren\n3. Testfahrt aufnehmen');
    await put(A, gimbal, { productCategoryId: cat['Werkzeug'] });
    await days(A, gimbal, [['2026-08-30', 4]]);
    await rate(A, gimbal, after, [4, 4, 3, 4, 5, 4, 3, 4]);
    await tags(A, gimbal, ['Video', 'Foto']);
    d = await photos(A, gimbal, [[4000, 3000, 'Gimbal Übersicht'], [3000, 4000, 'Gimbal hochkant']]);
    m.photos.gimbal = d.photos.map(p => p.id);
    const fileList = [
      ['Gimbal_Gesamtansicht.jpg', await picture(4000, 3000, 'Gesamtansicht (JPEG 4000 px)')],
      ['Montageplatte_Detail.png', await picture(2400, 1600, 'Montageplatte (PNG)', 'png')],
      ['Kalibrierung_hochkant.jpg', await picture(3000, 4000, 'Kalibrierung hochkant')],
      ['Akku_und_Ladegerät.jpg', await picture(3000, 2000, 'Akku und Ladegerät')],
      ['Aufbau_Schritt_1.jpg', await picture(2000, 1500, 'Aufbau Schritt 1')],
      ['Aufbau_Schritt_2.jpg', await picture(2000, 1500, 'Aufbau Schritt 2')],
      ['Aufbau_Schritt_3.jpg', await picture(1500, 2000, 'Aufbau Schritt 3')],
      ['Testfahrt_H264.mp4', videos.h264],
      ['Testfahrt_HEVC_1080p.mp4', videos.hevc],
      ['Schwenk_hochkant.mp4', videos.portrait],
      ['Bedienungsanleitung.pdf', makePdf(['Bedienungsanleitung Gimbal', 'Kapitel 1: Auspacken und Lieferumfang',
        'Kapitel 2: Kamera ausbalancieren', 'Kapitel 3: Motoren kalibrieren', 'Kapitel 4: Wartung und Pflege'])],
      ['Notizen_Testlauf.txt', Buffer.from('Notizen zum Testlauf am 30.08.2026\n\n' +
        '- Ausbalancieren dauert beim ersten Mal rund 15 Minuten.\n- Akku hielt 9 Stunden im Normalbetrieb.\n' +
        '- Motor der Neigeachse brummt bei schnellen Schwenks leise.\n\nFazit: gut für Einsteiger, schwer für Reisen.\n', 'utf8')],
      ['Messprotokoll_Gimbal_Stabilisierung_Testreihe_August_2026_mit_allen_Einstellungen_Ergebnissen_und_Anmerkungen_überarbeitete_Fassung.txt',
        Buffer.from('Achse;Abweichung (Grad);Bemerkung\nSchwenken;0,4;ruhig\nNeigen;0,7;leises Brummen\nRollen;0,3;ruhig\n', 'utf8')]
    ];
    for (const [name, buf] of fileList) {
      d = await A.upload(gimbal, name, buf);
      say(`Datei ${name} (${(buf.length / 1024).toFixed(0)} KiB)`);
    }
    const folder = await A.call('POST', `/api/items/${gimbal}/folders`, { name: 'Rohdaten' });
    const folderId = folder.folders.find(f => f.name === 'Rohdaten').id;
    await A.upload(gimbal, 'Messwerte_Achse_1.csv', Buffer.from('Zeit;Winkel\n0;0,0\n1;0,4\n2;0,2\n', 'utf8'), folderId);
    d = await A.upload(gimbal, 'Rohbild_Sensor.jpg', await picture(3000, 2000, 'Rohbild Sensor'), folderId);
    m.folders.gimbalRohdaten = folderId;
    const byName = (n) => d.attachments.find(a => a.filename === n);
    for (const [n, s, dur] of [['Testfahrt_H264.mp4', videos.stillH264, 10], ['Testfahrt_HEVC_1080p.mp4', videos.stillHevc, 10],
                               ['Schwenk_hochkant.mp4', videos.stillPortrait, 6]]) {
      const a = byName(n);
      d = await A.form('PUT', `/api/attachments/${a.id}/still`, [['still', { buffer: s, type: 'image/jpeg', name: 'still.jpg' }], ['duration', dur]]);
    }
    for (const a of d.attachments) m.files[a.filename] = a.id;
    m.items.gimbal = gimbal;
    const pinned = await comment(A, gimbal, 'Bitte vor jeder Testfahrt die Kalibrierung prüfen, sonst driftet die Neigeachse.', { kind: 'report', pinned: true });
    await comment(A, gimbal, 'Messprotokoll ergänzen: Werte für die Rollachse fehlen noch.', { kind: 'task', dueDate: '2026-10-20' });
    m.comments.gimbalPinned = pinned;

    /* 3 sehr langer Titel, ungetestet */
    const pack = await createItem(A, 'Wasserdichter Ultraleicht-Trekkingrucksack mit abnehmbarem Hüftgurt, integrierter Regenhülle, ' +
      'Trinksystem-Halterung und zwölf Fächern für mehrtägige Alpenüberquerungen', 'Noch nicht getestet. Gewicht laut Hersteller 1,1 kg.');
    await put(A, pack, { productCategoryId: cat['Outdoor & Camping'] });
    await rate(A, pack, before, [4, 3, 5, 2]);
    await tags(A, pack, ['Wandern', 'Wunschliste']);
    d = await photos(A, pack, [[3000, 4000, 'Rucksack']]);
    m.items.longTitle = pack;

    /* 4 Umlaute */
    const belt = await createItem(A, 'Größenverstellbare Fahrrad-Gürteltasche „Überall“ für Übergrößen',
      'Tasche für Gürtel und Lenker. *Reißverschluss* läuft schwer, Nähte sind sauber.');
    await put(A, belt, { productCategoryId: cat['Outdoor & Camping'] });
    await days(A, belt, [['2022-09-10', 3], ['2023-05-21', 3]]);
    await rate(A, belt, after, [3, 3, 2, 3, 4]);
    await tags(A, belt, ['Fahrrad']);
    m.items.umlaut = belt;

    /* 5 abgelehnt mit Begruendung */
    const fryer = await createItem(A, 'Heißluftfritteuse XL 8 Liter', 'Große Fritteuse mit zwei Körben.');
    await put(A, fryer, { productCategoryId: cat['Küche'] });
    await days(A, fryer, [['2024-01-15', 2]]);
    await rate(A, fryer, after, [2, 1, 2, 3, 2]);
    await put(A, fryer, { rejected: true, rejectedReason: 'Riecht nach dem ersten Einsatz stark nach Kunststoff; Rückgabe veranlasst.' });
    d = await photos(A, fryer, [[4000, 3000, 'Fritteuse']]);
    m.items.rejected = fryer;

    /* 6 Espressomaschine: Video am Eintrag, Testtage ueber vier Jahre */
    const espresso = await createItem(A, 'Siebträger-Espressomaschine mit Mahlwerk',
      'Siebträger mit integriertem Kegelmahlwerk.\n\n**Einstellungen:** Mahlgrad 8, 18 g auf 36 g in 28 s.\n\n' +
      '- Milchschaum gelingt nach etwas Übung\n- Reinigung täglich, Entkalken monatlich');
    await put(A, espresso, { productCategoryId: cat['Küche'], favorite: true });
    await days(A, espresso, [['2022-12-03', 3], ['2023-07-19', 4], ['2024-02-11', 4], ['2024-11-30', 5], ['2025-06-08', 4], ['2026-07-22', 5]]);
    await rate(A, espresso, after, [5, 5, 4, 4, 5, 4, 4, 3]);
    await rate(A, espresso, before, [5, 4, 3, 5]);
    await tags(A, espresso, ['Kaffee', 'Empfehlung']);
    await links(A, espresso, ['https://example.com/espresso', 'https://example.com/espresso/ersatzteile']);
    d = await photos(A, espresso, [[4000, 3000, 'Espressomaschine'], [3000, 4000, 'Siebträger hochkant']]);
    d = await A.form('POST', `/api/items/${espresso}/videos`, [
      ['video', { buffer: videos.webm, type: 'video/webm', name: 'espresso_bezug.webm' }],
      ['stillFrame', { buffer: videos.stillWebm, type: 'image/jpeg', name: 'still.jpg' }], ['duration', 6]]);
    m.photos.espresso = d.photos.map(p => ({ id: p.id, kind: p.kind || 'image' }));
    m.items.espresso = espresso;
    m.comments.espressoImage = await comment(A, espresso, 'Schaum nach dem dritten Versuch, siehe Foto. @mara magst du die Milch mal testen?', {},
      [{ buffer: await picture(1600, 1200, 'Milchschaum'), type: 'image/jpeg', name: 'milchschaum.jpg' }]);

    /* 7 ungetestet, nur Potenzial */
    const plug = await createItem(A, 'Smarte Steckdose mit Verbrauchsmessung', 'WLAN, App des Herstellers, Messung bis 3680 W.');
    await rate(A, plug, before, [3, 4, 2, 3]);
    await tags(A, plug, ['Smart Home']);
    m.items.untested = plug;

    /* 8 Stirnlampe */
    const lamp = await createItem(A, 'Stirnlampe 1200 Lumen mit Rotlicht', 'Akku über USB-C, wasserdicht nach IPX6.');
    await put(A, lamp, { productCategoryId: cat['Outdoor & Camping'] });
    await days(A, lamp, [['2025-02-02', 4]]);
    await rate(A, lamp, after, [4, 4, 5, 4]);
    d = await photos(A, lamp, [[3000, 4000, 'Stirnlampe']]);

    /* 9 leer: ohne Fotos, ohne Bewertung */
    const plate = await createItem(A, 'Induktionskochplatte, einzeln');
    await put(A, plate, { productCategoryId: cat['Küche'] });
    m.items.empty = plate;

    /* 10 Multimeter */
    const meter = await createItem(A, 'Multimeter mit True RMS', 'Misst Spannung, Strom, Widerstand und Temperatur.');
    await put(A, meter, { productCategoryId: cat['Werkzeug'] });
    await days(A, meter, [['2023-10-08', 4]]);
    await rate(A, meter, after, [4, 5, 4, 4, 3]);
    await tags(A, meter, ['Werkstatt', 'Elektrik']);

    /* 11 Campingkocher */
    const stove = await createItem(A, 'Campingkocher Gas, faltbar', 'Piezozündung, Windschutz, 2600 W.');
    await put(A, stove, { productCategoryId: cat['Outdoor & Camping'] });
    await days(A, stove, [['2024-08-15', 3], ['2025-08-02', 4]]);
    await rate(A, stove, after, [3, 4, 4, 3]);
    d = await photos(A, stove, [[4000, 3000, 'Campingkocher']]);
    await comment(A, stove, 'Ersatzkartusche bestellen.', { kind: 'task', dueDate: '2026-09-30' });

    /* 12 Laser-Entfernungsmesser, kuerzlich */
    const laser = await createItem(A, 'Laser-Entfernungsmesser 50 m', 'Messung auf ±2 mm, Flächen- und Volumenberechnung.');
    await put(A, laser, { productCategoryId: cat['Werkzeug'] });
    await days(A, laser, [['2026-09-28', 5]]);
    await rate(A, laser, after, [5, 4]);
    await comment(A, laser, 'Hält, was es verspricht.', { kind: 'done' });

    /* 13 Eintrag des zweiten Accounts */
    const flask = await createItem(B, 'Thermoskanne 1 l aus Edelstahl', 'Hält Tee **12 Stunden** heiß, Deckel dicht.');
    await put(B, flask, { productCategoryId: cat['Küche'] });
    await days(B, flask, [['2025-12-01', 4]]);
    await rate(B, flask, after, [4, 4, 5]);
    d = await photos(B, flask, [[3000, 4000, 'Thermoskanne']]);
    m.comments.maraOwn = await comment(B, flask, 'Nach drei Monaten noch dicht, Farbe blättert am Boden etwas ab.');
    m.comments.maraOnDrill = await comment(B, drill, 'Habe ihn mir ausgeliehen: der zweite Akku ist praktisch, das Licht blendet etwas.');
    await comment(B, espresso, 'Gerne, ich teste am Wochenende Hafermilch.');
    await rate(B, drill, after, [4, 4, 3]);
    m.items.secondUser = flask;

    /* 14 Papierkorb */
    const kettle = await createItem(A, 'Alter Wasserkocher (doppelt angelegt)', 'Versehentlich doppelt angelegt.');
    await put(A, kettle, { productCategoryId: cat['Küche'] });
    await A.call('DELETE', `/api/items/${kettle}`);
    m.items.trashed = kettle;

    /* Proxy abwarten */
    const hevcId = m.files['Testfahrt_HEVC_1080p.mp4'];
    say(`warte auf den Proxy fuer Datei ${hevcId} ...`);
    const proxy = await waitFor('proxy', async () => {
      const it = await A.call('GET', `/api/items/${gimbal}`);
      const a = it.attachments.find(x => x.id === hevcId);
      if (a && a.proxy) return { ready: true, ...a.proxy };
      const info = await A.call('GET', `/api/attachments/${hevcId}/info`).catch(() => null);
      if (info && info.proxy && info.proxy.state === 'failed') return { ready: false, reason: info.proxy.reason };
      return null;
    }, 600000, 2000);
    if (!proxy) notes.push('Proxy nach 10 min nicht fertig');
    else if (!proxy.ready) notes.push(`Proxy fehlgeschlagen: ${proxy.reason}`);
    say('Proxy:', JSON.stringify(proxy));
    m.proxy = proxy;

    /* Medienanalyse aller Dateien abwarten (Codec, Pixel) */
    await waitFor('media', async () => {
      const it = await A.call('GET', `/api/items/${gimbal}`);
      return !it.attachments.some(a => a.infoSoon) && !it.attachments.some(a => a.thumbSoon);
    }, 120000, 1000);
    const final = await A.call('GET', `/api/items/${gimbal}`);
    m.files = {};
    for (const a of final.attachments) m.files[a.filename] = { id: a.id, preview: a.preview, folder: a.folder,
      proxy: !!a.proxy, still: !!a.still, codec: a.codec || null };
    m.criteria = criteria.map(c => ({ id: c.id, name: c.name, phase: c.phase }));
    m.categories = cat;
    m.notes = notes;
    const all = await A.call('GET', '/api/items');
    m.itemList = all.map(i => ({ id: i.id, title: i.title }));
  } finally {
    const r = await srv.stop();
    say(`Server beendet: ${JSON.stringify(r)}`);
    fs.writeFileSync(path.join(lib.WORK, 'server-seed.log'), srv.log());
  }
  fs.writeFileSync(path.join(lib.WORK, 'seed-result.json'), JSON.stringify(m, null, 2));
  require('./make-manifest').build();
  say('fertig, seed-result.json und manifest.json geschrieben');
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });

module.exports = { ffmpeg, makePdf, waitFor, createItem, rate, days, tags, links, comment, put };
