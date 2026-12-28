/* Schreibt die fuenf Bilder fuer README und Docker Hub nach docs/screenshots/: Server auf leerem Verzeichnis,
   englische Beispieldaten ueber die API, Zeitstempel in der Datenbank, Aufnahmen. Die Fotos in photos/ hat eine KI erzeugt.
   Aufruf: node tools/ux/screenshots.js [port] [name ...], ohne Namen alle fuenf. */
const fs = require('fs');
const path = require('path');
const lib = require('./lib');
const { ffmpeg, makePdf, waitFor, createItem, rate, days, tags, links, comment, put } = require('./seed');
const sharp = require(path.join(lib.ROOT, 'node_modules', 'sharp'));
const Database = require(path.join(lib.ROOT, 'node_modules', 'better-sqlite3-multiple-ciphers'));

const PORT = Number(process.argv.find(a => /^\d+$/.test(a)) || 20021);
const DATA = path.join(lib.WORK, 'screenshot-data');
const OUT = path.join(lib.ROOT, 'docs', 'screenshots');
const say = (...a) => console.log('[screenshots]', ...a);

const photo = (name) => fs.readFileSync(path.join(__dirname, 'photos', `${name}.jpg`));

/* ---- Beispieldaten ---- */
const PASSWORD = 'Kriterion-Demo-2026';
const AFTER = ['Appearance', 'Workmanship', 'Functionality', 'Cleaning', 'Quietness'];
const BEFORE = ['Value for money', 'Spare parts'];

/* `after` und `before` in der Reihenfolge der Kriterien; `created` und `changed` als UTC. */
const ITEMS = {
  machine: { by: 'Nora', title: 'Espresso machine with single boiler', category: 'Espresso', favorite: true,
    created: '2024-02-10 17:42', changed: '2026-12-20 09:15', pictures: ['espressoMachine', 'machineSide', 'portafilter', 'cupAbove'],
    tags: ['Everyday', 'Repairable', 'Compact'],
    text: 'Heats up in **nine minutes** and holds its temperature well for two drinks in a row.\n\n' +
      '- Dose 18 g, yield 36 g in 28 seconds\n- Backflush weekly, descale every three months\n- Steam is strong enough for one jug at a time',
    links: ['https://example.com/espresso-machine/manual', 'https://example.com/espresso-machine/spare-parts'],
    days: { Nora: [['2024-02-17', 3], ['2026-03-14', 5], ['2026-12-19', 5]], Ben: [['2025-01-12', 4]] },
    after: { Nora: [5, 5, 4, 4, 3], Ben: [4, 5, 5, 4, 3], Ida: [5, 4, 4, 3, 3] }, before: { Nora: [4, 5] } },
  handGrinder: { by: 'Ben', title: 'Hand grinder with steel burrs', category: 'Grinders', favorite: true,
    created: '2024-05-04 08:20', changed: '2026-12-18 18:05', pictures: ['handGrinder'], tags: ['Quiet', 'Travel'],
    text: 'Forty turns for one espresso, twenty for filter coffee. Fits into a jacket pocket.', links: ['https://example.com/hand-grinder'],
    days: { Ben: [['2024-05-11', 4], ['2025-08-02', 5]], Nora: [['2026-10-03', 5]] },
    after: { Nora: [4, 5, 4, 5, 5], Ben: [4, 5, 5, 4, 5] }, before: { Nora: [5, 4], Ben: [4, 4] } },
  kettle: { by: 'Nora', title: 'Gooseneck kettle, 0.9 litres', category: 'Brewers',
    created: '2025-01-18 10:31', changed: '2026-12-13 11:40', pictures: ['kettle'], tags: ['Everyday', 'Gift idea'],
    text: 'Pours a thin, even stream. The base keeps the water warm for half an hour.', links: ['https://example.com/kettle'],
    days: { Nora: [['2025-01-25', 4], ['2026-05-17', 4]], Ida: [['2026-11-29', 5]] },
    after: { Nora: [5, 4, 5, 4, 4], Ida: [5, 4, 4, 4, 4] }, before: { Nora: [3, 3] } },
  compactGrinder: { by: 'Nora', title: 'Compact conical grinder', category: 'Grinders',
    created: '2025-03-29 14:12', changed: '2026-12-06 16:22', pictures: ['compactGrinder'], tags: ['Compact', 'Loud'],
    rejected: 'Too coarse for espresso even on the finest setting, and the grounds stick to the bin.',
    text: 'Bought as a second grinder for decaf.', links: ['https://example.com/compact-grinder'],
    days: { Nora: [['2025-04-05', 3], ['2025-10-12', 2]] },
    after: { Nora: [3, 3, 2, 3, 2], Ben: [4, 3, 2, 2, 2] }, before: { Nora: [5, 2], Ben: [4, 2] } },
  lever: { by: 'Ben', title: 'Lever espresso maker', category: 'Espresso',
    created: '2024-11-02 19:08', changed: '2026-11-28 20:10', pictures: ['leverMaker'], tags: ['Quiet', 'Repairable'],
    text: 'No pump and no electronics. Needs practice, then the result is excellent.', links: ['https://example.com/lever'],
    days: { Ben: [['2024-11-09', 3], ['2025-12-07', 4]], Nora: [['2026-07-11', 4]] },
    after: { Nora: [5, 5, 4, 4, 5], Ben: [5, 5, 4, 5, 5] }, before: { Nora: [3, 5] } },
  canister: { by: 'Ida', title: 'Vacuum canister for beans', category: 'Accessories',
    created: '2026-11-15 12:55', changed: '2026-11-22 13:30', pictures: ['canister'], tags: ['Wishlist'],
    text: 'Holds 500 g. Ida saw it at a roastery.', links: ['https://example.com/canister'], days: {}, after: {}, before: { Nora: [4, 3], Ida: [5, 3] } },
  carafe: { by: 'Ida', title: 'Pour-over carafe with cone', category: 'Brewers', favorite: true,
    created: '2024-08-24 09:47', changed: '2026-11-14 10:02', pictures: ['pourOver'], tags: ['Quiet', 'Easy to clean', 'Gift idea'],
    text: 'Three cups in four minutes. The cone takes standard paper filters.', links: ['https://example.com/carafe'],
    days: { Ida: [['2024-09-01', 5]], Nora: [['2025-03-16', 4], ['2026-08-30', 5]] },
    after: { Nora: [5, 4, 5, 5, 5], Ida: [5, 4, 5, 5, 5] }, before: { Nora: [5, 4] } },
  flatGrinder: { by: 'Nora', title: 'Flat burr grinder, 64 mm', category: 'Grinders',
    created: '2025-09-06 15:26', changed: '2026-11-08 17:48', pictures: ['flatGrinder'], tags: ['Everyday', 'Repairable'],
    text: 'Stepless adjustment, ten seconds for a double shot.', links: ['https://example.com/flat-grinder'],
    days: { Nora: [['2025-09-13', 4], ['2026-01-24', 5], ['2026-11-07', 5]], Ben: [['2026-06-06', 5]] },
    after: { Nora: [4, 5, 5, 3, 3], Ben: [5, 5, 5, 4, 3] }, before: { Nora: [3, 5], Ben: [3, 5] } },
  press: { by: 'Ida', title: 'French press, 1 litre', category: 'Brewers',
    created: '2024-03-23 08:14', changed: '2026-10-25 09:20', pictures: ['frenchPress'], tags: ['Everyday'],
    text: 'Good for guests. The mesh lets some fines through.', links: ['https://example.com/french-press'],
    days: { Ida: [['2024-03-30', 4]], Nora: [['2025-05-10', 3]] },
    after: { Nora: [4, 4, 3, 3, 5], Ida: [4, 4, 4, 3, 5] }, before: { Nora: [4, 4] } },
  scale: { by: 'Ben', title: 'Coffee scale with timer', category: 'Accessories',
    created: '2025-02-08 16:33', changed: '2026-10-11 14:44', pictures: ['scale'], tags: ['Compact', 'Everyday'],
    text: 'Reads to a tenth of a gram and starts the timer by itself.', links: ['https://example.com/scale'],
    days: { Ben: [['2025-02-15', 4]], Nora: [['2026-02-21', 4]] },
    after: { Nora: [4, 3, 5, 5], Ben: [4, 4, 5, 5] }, before: { Nora: [4, 2] } },
  milkJug: { by: 'Nora', title: 'Milk jug, 350 ml', category: 'Accessories',
    created: '2024-06-15 11:09', changed: '2026-09-19 12:12', pictures: ['milkJug'], tags: ['Easy to clean'],
    text: 'The sharp spout helps with latte art.', links: ['https://example.com/milk-jug'],
    days: { Nora: [['2024-06-22', 4], ['2025-11-15', 4]] }, after: { Nora: [4, 4, 4, 5] }, before: { Nora: [4, 0] } },
  moka: { by: 'Ben', title: 'Moka pot for six cups', category: 'Brewers',
    created: '2026-08-01 18:30', changed: '2026-08-16 19:05', pictures: ['mokaPot'], tags: ['Travel', 'Wishlist'],
    text: 'For the camping stove.', links: ['https://example.com/moka-pot'], days: {}, after: {}, before: { Nora: [4, 4], Ben: [5, 4] } }
};

const COMMENTS = [
  ['machine', 'Nora', '2026-03-14 10:26', 'New shower screen fitted. The flow is even again and the shots taste sweeter.', { kind: 'report', pinned: true }],
  ['machine', 'Ben', '2026-11-30 19:41', '@Nora setting 7 on the flat burr grinder gives me the same 28 seconds, with more crema than the hand grinder.', {}],
  ['kettle', 'Nora', '2026-12-13 11:40', 'Descale before the holidays.', { kind: 'task', dueDate: '2027-01-15' }]
];

/* Dateien am Eintrag `machine`: Ordner, Name, Benutzer, Zeitpunkt, Inhalt. */
async function machineFiles() {
  const still = await sharp(photo('espressoMachine')).extract({ left: 480, top: 505, width: 720, height: 405 })
    .resize(1280, 720).png().toBuffer();
  const stillFile = path.join(lib.WORK, 'media', 'shot.png');
  fs.mkdirSync(path.dirname(stillFile), { recursive: true });
  fs.writeFileSync(stillFile, still);
  const pour = ffmpeg(['-loop', '1', '-framerate', '25', '-i', stillFile, '-f', 'lavfi', '-i', 'anoisesrc=color=brown:amplitude=0.2', '-t', '34',
    '-vf', 'noise=alls=9:allf=t', '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '3M', '-pix_fmt', 'yuv420p', '-c:a', 'aac',
    '-movflags', '+faststart'], 'first_shot.mp4');
  const sound = ffmpeg(['-f', 'lavfi', '-i', 'anoisesrc=color=pink:amplitude=0.5:duration=48', '-af', 'tremolo=f=0.4:d=0.8',
    '-c:a', 'aac', '-b:a', '160k'], 'pump.m4a');
  const text = (...rows) => Buffer.from(rows.join('\n') + '\n', 'utf8');
  return { still, list: [
    [null, 'User manual.pdf', 'Nora', '2024-02-10 17:50', makePdf(['User manual', 'Setting up', 'First use', 'Cleaning and descaling'], 1843200)],
    [null, 'First shot.mp4', 'Nora', '2024-02-17 09:12', pour],
    [null, 'Dial-in notes.txt', 'Nora', '2025-06-21 08:35', text('Dial-in notes', '', 'Medium roast: setting 7, 18 g in, 36 g out, 28 s', 'Dark roast: setting 9, 17 g in, 34 g out, 25 s',
      'Decaf: setting 6, 18 g in, 34 g out, 30 s')],
    [null, 'Pump noise after descaling.m4a', 'Ben', '2026-03-14 10:31', sound],
    [null, 'Temperature log.csv', 'Ben', '2026-03-14 11:02', text('minute;group;boiler', ...Array.from({ length: 90 }, (_, i) => `${i};${(92 - 60 * Math.exp(-i / 4)).toFixed(1)};${(118 - 90 * Math.exp(-i / 3)).toFixed(1)}`))],
    ['Paperwork', 'Invoice.pdf', 'Nora', '2024-02-10 17:52', makePdf(['Invoice', 'Espresso machine with single boiler'], 86000)],
    ['Paperwork', 'Warranty card.pdf', 'Nora', '2024-02-10 17:53', makePdf(['Warranty card', 'Two years from the date of purchase'], 214000)],
    ['Gasket replacement', 'Old gasket.jpg', 'Ben', '2026-03-14 10:05', photo('portafilter')],
    ['Gasket replacement', 'Reassembled.jpg', 'Ben', '2026-03-14 10:22', photo('espressoMachine')]
  ] };
}

async function seed(srv) {
  const people = {};
  const signIn = async (user) => { const c = new lib.Client(srv.base); await c.login(user, PASSWORD); people[user] = c; };
  await new lib.Client(srv.base).call('POST', '/api/setup', { user: 'Nora', password: PASSWORD });
  await signIn('Nora');
  const owner = people.Nora;
  await owner.call('PUT', '/api/settings', { languageDefault: 'en', language: 'en', potentialMode: true });
  await owner.call('PUT', '/api/titles', { publicTitle: 'Coffee Gear', appTitle: 'Coffee Gear' });
  for (const username of ['Ben', 'Ida']) {
    await owner.call('POST', '/api/users', { username, password: PASSWORD, role: 'user' });
    await signIn(username);
  }

  const categories = {}, ids = {};
  for (const name of [...new Set(Object.values(ITEMS).map(i => i.category))])
    categories[name] = (await owner.call('POST', '/api/product-categories', { name })).id;
  const present = (await owner.call('GET', '/api/criteria')).map(c => c.name);
  for (const [phase, names] of [['after', AFTER], ['before', BEFORE]])
    for (const name of names) if (!present.includes(name)) await owner.call('POST', '/api/criteria', { name, phase });
  const criteria = await owner.call('GET', '/api/criteria');
  const list = (names) => names.map(n => criteria.find(c => c.name === n));

  for (const [key, it] of Object.entries(ITEMS)) {
    const who = people[it.by];
    const id = ids[key] = await createItem(who, it.title, it.text);
    await put(who, id, { productCategoryId: categories[it.category] });
    if (it.favorite) await put(owner, id, { favorite: true });
    await who.form('POST', `/api/items/${id}/photos`, it.pictures.map(name =>
      ['photos', { buffer: photo(name), type: 'image/jpeg', name: `${name}.jpg` }]));
    for (const [user, tested] of Object.entries(it.days)) await days(people[user], id, tested);
    for (const [user, values] of Object.entries(it.after)) await rate(people[user], id, list(AFTER), values);
    for (const [user, values] of Object.entries(it.before)) await rate(people[user], id, list(BEFORE), values);
    await tags(who, id, it.tags);
    await links(who, id, it.links);
    if (it.rejected) await put(who, id, { rejected: true, rejectedReason: it.rejected });
  }

  const stamps = [];
  for (const [key, user, at, text, extra] of COMMENTS)
    stamps.push(['comments', await comment(people[user], ids[key], text, extra), at]);

  const { still, list: files } = await machineFiles();
  const folders = {};
  for (const [folder, filename, user, at, bytes] of files) {
    if (folder && !folders[folder])
      folders[folder] = (await people[user].call('POST', `/api/items/${ids.machine}/folders`, { name: folder })).folders.find(f => f.name === folder).id;
    const d = await people[user].upload(ids.machine, filename, bytes, folder ? folders[folder] : null);
    stamps.push(['attachments', d.attachments.find(a => a.filename === filename).id, at]);
  }
  for (const [name, id] of Object.entries(folders)) await owner.call('PUT', `/api/folders/${id}/open`, { open: name !== 'Paperwork' });
  const film = (await owner.call('GET', `/api/items/${ids.machine}`)).attachments.find(a => a.filename.endsWith('.mp4'));
  await owner.form('PUT', `/api/attachments/${film.id}/still`, [['still', { buffer: still, type: 'image/png', name: 'still.png' }], ['duration', 34]]);
  const ready = await waitFor('media', async () =>
    !(await owner.call('GET', `/api/items/${ids.machine}`)).attachments.some(a => a.infoSoon || a.thumbSoon), 60000, 500);
  if (!ready) throw new Error('Dateien nach 60 s nicht fertig gelesen');
  return { ids, stamps };
}

/* Alles entsteht in einer Minute; Datum und Reihenfolge kommen aus ITEMS, COMMENTS und machineFiles().
   Ohne Zeile in attachment_changes zeigt die Dateiliste created_at. */
function setTimes({ ids, stamps }) {
  const db = new Database(path.join(DATA, 'katalog.sqlite'));
  try {
    db.pragma("cipher='sqlcipher'");
    db.pragma(`key="x'${lib.KEY}'"`);
    for (const [key, it] of Object.entries(ITEMS))
      db.prepare('UPDATE items SET created_at = ?, updated_at = ? WHERE id = ?').run(it.created + ':00', it.changed + ':00', ids[key]);
    for (const [table, id, at] of stamps) db.prepare(`UPDATE ${table} SET created_at = ? WHERE id = ?`).run(at + ':00', id);
    db.prepare('DELETE FROM attachment_changes').run();
  } finally { db.close(); }
}

/* ---- Aufnahmen ---- */
lib.DEVICES.desktop2x = { ...lib.DEVICES.desktop, deviceScaleFactor: 2 };
lib.DEVICES.phone2x = { ...lib.DEVICES.telefon, deviceScaleFactor: 2 };

/* Unterkante des letzten Treffers von `selector` im Dokument, in CSS-Pixeln. */
const bottomOf = (page, selector, nth = -1) =>
  page.locator(selector).nth(nth).evaluate(e => Math.ceil(e.getBoundingClientRect().bottom + scrollY));

async function save(page, name, clip, margin = 0) {
  await page.evaluate(() => document.activeElement?.blur());
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  const background = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const png = await page.screenshot({ fullPage: true, clip });
  const file = path.join(OUT, `${name}.webp`);
  const edge = margin * 2;
  await sharp(png).extend({ top: edge, bottom: edge, left: edge, right: edge, background }).webp({ quality: 82, effort: 6 }).toFile(file);
  say(`${name}.webp`, `${Math.round(fs.statSync(file).size / 1024)} KB`);
}
const fromTop = (height) => ({ x: 0, y: 0, width: 1440, height });

const SHOTS = {
  async overview(desktop) {
    await lib.open(desktop, '#/', { settle: 800 });
    await save(desktop, 'overview', fromTop(await bottomOf(desktop, '.card:nth-child(8)') + 12));
  },
  async entry(desktop, ids) {
    await lib.open(desktop, `#/item/${ids.machine}`, { settle: 800 });
    await save(desktop, 'entry', fromTop(await bottomOf(desktop, '[data-block="kommentare"]') + 18));
  },
  async files(desktop, ids) {
    await lib.open(desktop, `#/item/${ids.machine}`, { settle: 800 });
    const block = desktop.locator('[data-block="dateien"]');
    // Vorschaubilder laden erst im sichtbaren Bereich.
    await block.scrollIntoViewIfNeeded();
    await lib.settled(desktop, 800);
    const { x, y, width, height } = await block.evaluate(e => {
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y + scrollY, width: r.width, height: r.height };
    });
    await save(desktop, 'files', { x: x - 4, y: y - 4, width: width + 8, height: height + 8 }, 20);
  },
  async compare(desktop) {
    await lib.open(desktop, '#/', { settle: 800 });
    for (const key of ['handGrinder', 'flatGrinder', 'compactGrinder'])
      await desktop.locator('.card', { hasText: ITEMS[key].title }).locator('.pick-box').click();
    await desktop.locator('.cmp-bar .btn').click();
    await lib.settled(desktop, 800);
    await save(desktop, 'compare', fromTop(await bottomOf(desktop, '.cmp-col') + 28));
  },
  async phone(phone) {
    await lib.open(phone, '#/', { settle: 800 });
    await save(phone, 'phone', { x: 0, y: 0, width: 411, height: await bottomOf(phone, '.card', 1) + 9 });
  }
};

async function main() {
  const wanted = process.argv.slice(2).filter(a => SHOTS[a]);
  fs.rmSync(DATA, { recursive: true, force: true });
  fs.mkdirSync(DATA, { recursive: true });
  fs.mkdirSync(OUT, { recursive: true });
  let srv = lib.spawnServer(DATA, PORT, { tmpfs: false }), browser = null;
  try {
    await srv.ready;
    const seeded = await seed(srv);
    say('Beispieldaten angelegt');
    await srv.stop();
    setTimes(seeded);
    srv = lib.spawnServer(DATA, PORT, { tmpfs: false });
    await srv.ready;
    const client = new lib.Client(srv.base);
    await client.login('Nora', PASSWORD);
    await client.call('PUT', '/api/settings', { filesView: 'list', theme: 'device',
      blocks: { side: ['bewertung', 'potenzial', 'kategorie', 'tags'], bottom: ['beschreibung', 'testtage', 'links', 'kommentare', 'dateien'],
        closed: ['tags'] } });
    // Datumsfelder richten sich nach LANGUAGE, nicht nach `locale`.
    browser = await lib.launch({ env: { ...process.env, LANGUAGE: 'en_GB' } });
    const session = { base: srv.base, cookies: client.playwrightCookies() };
    for (const name of wanted.length ? wanted : Object.keys(SHOTS)) {
      const page = await lib.newPage(browser, name === 'phone' ? 'phone2x' : 'desktop2x', {
        colorScheme: name === 'compare' ? 'light' : 'dark', locale: 'en-GB', session });
      await SHOTS[name](page, seeded.ids);
      await page.context().close();
    }
  } finally {
    if (browser) await browser.close();
    await srv.stop();
    fs.rmSync(DATA, { recursive: true, force: true });
  }
}

main().catch(e => { console.error(e); process.exit(1); });
