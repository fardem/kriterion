/* Kriterion — Pruefstand: Server. Fehler in async-Routen, Schluessel beim Start, volle Platte,
   Bestand einer aelteren oder neueren Version, Geloeschtes und falsche Feldtypen je Route. */
const H = require('./frame.js');
const { until } = require('./dom.js');

/* Laeuft per --require vor dem Server. Die Datei in PROBE_STATE nennt den gestellten Zustand: `full`, `checkpoint`
   und `start` geben die Fehler einer vollen Platte, `error` einen sonstigen Fehler. PROBE_LOG nennt die Abfragen des
   Worker-Threads und die meisten Stuecke eines Exports ohne Pause dazwischen. Aus 15 s ohne Datenfluss wird 1 s. */
const PROBE = `
const fs = require('fs'), http = require('http'), net = require('net');
const { setTimeout: idle } = net.Socket.prototype;
net.Socket.prototype.setTimeout = function (ms, ...rest) { return idle.call(this, ms === 15000 ? 1000 : ms, ...rest); };
const { isMainThread } = require('worker_threads');
const Database = require('module').createRequire(process.cwd() + '/')('better-sqlite3-multiple-ciphers');
const state = () => { try { return fs.readFileSync(process.env.PROBE_STATE, 'utf8'); } catch { return ''; } };
const note = (line) => fs.appendFileSync(process.env.PROBE_LOG, line + '\\n');
const full = () => new Database.SqliteError('database or disk is full', 'SQLITE_FULL');
const statement = Object.getPrototypeOf(new Database(':memory:').prepare('SELECT 1'));
const { run, get } = statement;
statement.run = function (...values) {
  const now = this.readonly ? '' : state();
  if (now === 'full') throw full();
  if (now === 'error') throw new Error('gestellter Fehler');
  return run.apply(this, values);
};
statement.get = function (...values) {
  if (!isMainThread) note('SQL ' + this.source.replace(/\\s+/g, ' '));
  return get.apply(this, values);
};
const { pragma } = Database.prototype;
Database.prototype.pragma = function (text, options) {
  if (/^wal_checkpoint/.test(text) && ['full', 'checkpoint'].includes(state())) throw full();
  if (/^journal_mode/.test(text) && state() === 'start') throw new Database.SqliteError('disk I/O error', 'SQLITE_IOERR_SHMSIZE');
  return pragma.call(this, text, options);
};
const { write } = http.OutgoingMessage.prototype;
let together = 0;
http.OutgoingMessage.prototype.write = function (...values) {
  if (this.req && /^\\/api\\/export/.test(this.req.url)) {
    if (!together++) setImmediate(() => { note('EXPORT ' + together); together = 0; });
  }
  return write.apply(this, values);
};
`;

async function run() {
  const { fs, os, path, spawnSync, Database, __dirname, group, check, equal, open, withCsrf, jar, KEY } = H;
  await H.mainServerReady();
  const net = require('net');
  const zlib = require('zlib');
  const read = (name) => fs.readFileSync(path.join(__dirname, ...name.split('/')), 'utf8');
  const DE = JSON.parse(read('public/languages/de.json'));
  const deText = (key) => DE[key].replace('{entryOne}', DE['vocabulary.entryOne']);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kriterion-server-'));
  const probe = path.join(root, 'probe.js');
  const stateFile = path.join(root, 'zustand');
  const probeLog = path.join(root, 'protokoll');
  fs.writeFileSync(probe, PROBE);
  fs.writeFileSync(probeLog, '');
  const setState = (name) => fs.writeFileSync(stateFile, name);
  setState('');
  const noted = (head) => fs.readFileSync(probeLog, 'utf8').split('\n').filter(z => z.startsWith(head)).map(z => z.slice(head.length));

  const dir = path.join(root, 'data');
  const backupRoot = path.join(root, 'backup');
  fs.mkdirSync(dir);
  fs.mkdirSync(backupRoot);
  const hooks = { NODE_OPTIONS: `--require ${probe}`, PROBE_STATE: stateFile, PROBE_LOG: probeLog };
  let B = null;
  // Die Basis teilt sich das Modul mit release_041 bis release_062; die Module laufen nacheinander.
  const start = async (more = '', where = dir) => {
    if (B) await B.stop();
    B = H.startFurtherServer(where, { ...hooks, BACKUP_DIR: backupRoot, KRITERION_TESTBENCH: `pruefstand:scrypt=1024:mail=40:brake=10${more}` }, 7340);
    await B.ready;
  };
  const pw = 'chef-langes-wort-63';
  const inDb = (fn, where = dir) => {
    const d = open(path.join(where, 'katalog.sqlite'));
    d.pragma('busy_timeout = 4000');
    try { return fn(d); } finally { d.close(); }
  };
  let cookie = '';
  const send = async (method, url, body, cookies = '') => {
    const a = await fetch(B.base + url, { method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: { ...(cookies ? withCsrf(cookies) : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) } })
      .catch(e => ({ status: 0, json: async () => ({ error: e.message }), headers: new Headers() }));
    return { status: a.status, content: await a.json().catch(() => null), answer: a };
  };
  const as = (method, url, body) => send(method, url, body, cookie);
  const login = async () => {
    const r = await send('POST', '/api/login', { user: 'chef', password: pw });
    if (r.status === 200) cookie = jar('', r.answer);
    return r;
  };
  const alive = async () => (await send('GET', '/api/config')).status === 200;
  // Beendet eine Pruefung den Server, laeuft die naechste Gruppe an einem neuen.
  const ready = async () => { if (!await alive()) await start(); await login(); };
  const sendPhoto = async (itemId, content, name) => {
    const fd = new FormData();
    fd.append('photos', new Blob([content], { type: 'image/png' }), name);
    const a = await fetch(B.base + `/api/items/${itemId}/photos`, { method: 'POST', body: fd, headers: withCsrf(cookie) });
    return { status: a.status, content: await a.json().catch(() => null) };
  };
  const png = await require('sharp')({ create: { width: 60, height: 40, channels: 3, background: '#3a6' } }).png().toBuffer();

  group('Anmelden: ein Objekt statt Text beendet den Server nicht');
  {
    await start();
    const wrong = { a: 1 };
    const got = [];
    const ask = async (method, url, body, cookies) => {
      const r = await send(method, url, body, cookies);
      got.push([url.replace('/api/', '') + ' ' + Object.keys(body).filter(k => body[k] === wrong), r.status, r.content?.error]);
    };
    await ask('POST', '/api/setup', { user: wrong, password: pw });
    await ask('POST', '/api/setup', { user: 'chef', password: wrong });
    await send('POST', '/api/setup', { user: 'chef', password: pw });
    await login();
    await as('PUT', '/api/signup/toggle', { an: true });
    await ask('POST', '/api/login', { user: wrong, password: pw });
    await ask('POST', '/api/login', { user: 'chef', password: wrong });
    await ask('POST', '/api/login/second', { ticket: wrong, code: '1' });
    await ask('POST', '/api/login/second', { ticket: 'x', code: wrong });
    await ask('POST', '/api/token/check', { token: wrong });
    await ask('POST', '/api/token/redeem', { token: wrong, password: pw });
    await ask('POST', '/api/token/redeem', { token: 'x', password: wrong });
    await ask('POST', '/api/signup', { name: wrong, address: 'a@beispiel.de' });
    await ask('POST', '/api/signup', { name: 'anna', address: wrong });
    await ask('POST', '/api/signup/confirm', { key: wrong });
    await ask('POST', '/api/two-factor/start', { password: wrong }, cookie);
    await ask('POST', '/api/two-factor/on', { password: pw, code: wrong }, cookie);
    await ask('POST', '/api/two-factor/codes', { password: pw, code: wrong }, cookie);
    await ask('DELETE', '/api/two-factor', { password: pw, code: wrong }, cookie);
    await ask('POST', '/api/confirm', { purpose: 'export', password: wrong }, cookie);
    const bad = got.filter(z => z[1] !== 400 || z[2] !== DE['server.bodyInvalid']);
    check('Einrichtung, Login, zweiter Schritt, Token, Selbstanmeldung, Zwei-Faktor und Freigabe: 400 mit Klartext',
      got.length === 17 && !bad.length, JSON.stringify(bad));
    check('Danach antwortet der Server, und die Anmeldung geht', await alive() && (await login()).status === 200, B.log().slice(-300));
  }

  group('Server: ein Fehler in einer async-Route ergibt 500, der Server laeuft weiter');
  {
    await ready();
    setState('error');
    const failedLogin = await send('POST', '/api/login', { user: 'niemand', password: 'falsch' });
    const failedCheck = await send('POST', '/api/token/check', { token: 'gibt es nicht' });
    setState('');
    check('Login und Token: 500 ohne den Wortlaut des Fehlers',
      failedLogin.status === 500 && failedCheck.status === 500 && !/gestellt/.test(JSON.stringify([failedLogin.content, failedCheck.content])),
      JSON.stringify([failedLogin.status, failedLogin.content, failedCheck.status]));
    check('Der Server laeuft, der Fehler steht im Log', await alive() && /gestellter Fehler/.test(B.log()), B.log().slice(-300));
  }

  group('Server: gzip mit Nullbyte und Rest an die Anmeldung');
  {
    await ready();
    const body = Buffer.concat([zlib.gzipSync('{"user":"x","password":"y"}'), Buffer.from([0])]);
    const rest = Buffer.alloc(300 * 1024, 0x41);
    const { hostname, port } = new URL(B.base);
    const answer = await new Promise((done) => {
      let head = '';
      const s = net.connect(Number(port), hostname, () => {
        s.write('POST /api/login HTTP/1.1\r\nHost: localhost\r\nContent-Type: application/json\r\n' +
          `Content-Encoding: gzip\r\nContent-Length: ${body.length + rest.length}\r\n\r\n`);
        s.write(body);
        // Erst nach der Antwort: der Rest trifft dann einen Entpacker ohne Zuhoerer.
        setTimeout(() => s.write(rest, () => setTimeout(() => s.destroy(), 300)), 200);
      });
      s.on('data', d => { head += d; });
      s.on('error', () => {});
      s.on('close', () => done(head.split('\r\n')[0]));
      setTimeout(() => s.destroy(), 3000);
    });
    check('Der Server antwortet mit 4xx und laeuft weiter', /^HTTP\/1\.1 4\d\d /.test(answer) && await alive(), `${answer} | ${B.log().slice(-300)}`);
  }

  let itemId = null, photoId = null;
  group('Dateiname aus dem Titel: ein Emoji an Stelle 40');
  {
    await ready();
    const title = 'a'.repeat(39) + '\u{1F600}' + 'b'.repeat(10);
    itemId = (await as('POST', '/api/items', { title })).content?.id;
    photoId = (await sendPhoto(itemId, png, 'image.png')).content?.photos?.[0]?.id
      ?? (await as('GET', `/api/items/${itemId}`)).content?.photos?.[0]?.id;
    const raw = await fetch(B.base + `/api/photos/${photoId}/raw`, { headers: withCsrf(cookie) });
    const disposition = raw.headers.get('content-disposition') || '';
    check('Ein Foto ohne eigenen Namen: 200, der Name traegt das ganze Emoji als 40. Zeichen',
      raw.status === 200 && disposition.includes(encodeURIComponent('a'.repeat(39) + '\u{1F600}') + '_'), `${raw.status} ${disposition}`);
    const { setHeader } = require(path.join(__dirname, 'attachments.js'));
    const sent = {};
    try { setHeader({ set: (name, value) => { sent[name] = value; } }, 'halb\ud83d.txt'); }
    catch (e) { sent['Content-Disposition'] = e.message; }
    const header = String(sent['Content-Disposition']);
    check('Ein halbes Emoji im Namen einer Datei: das Ersatzzeichen statt eines Fehlers', header.includes("UTF-8''halb%EF%BF%BD.txt"), header);
  }

  group('Eintrag: geloeschte Kategorie, geloeschtes Kriterium, geloeschter Eintrag');
  {
    await ready();
    const id = (await as('POST', '/api/items', { title: 'Kaffeemaschine' })).content?.id;
    const criterion = (await as('GET', '/api/criteria')).content?.[0]?.id
      ?? (await as('POST', '/api/criteria', { name: 'Klang' })).content?.id;
    const rows = [
      ['Kategorie', await as('PUT', `/api/items/${id}`, { title: 'Muehle', productCategoryId: 99999 }), 'server.categoryGone'],
      ['Kriterium', await as('PUT', `/api/items/${id}/ratings`, { criterionId: 99999, value: 3 }), 'server.criterionGone'],
      ['Kriterium, Bewertung zurueck', await as('PUT', `/api/items/${id}/ratings`, { criterionId: 99999, value: 0 }), 'server.criterionGone'],
      ['Eintrag', await as('PUT', '/api/items/99999/ratings', { criterionId: criterion, value: 3 }), 'server.entryUnknown'],
      ['Eintrag, Kategorie', await as('PUT', '/api/items/99999', { productCategoryId: null }), 'server.entryUnknown']];
    const bad = rows.filter(([, r, key]) => r.status !== 404 || r.content?.error !== deText(key));
    check('Je Route 404 mit dem Satz fuer das Geloeschte', !bad.length,
      JSON.stringify(bad.map(([name, r]) => [name, r.status, r.content?.error])));
    check('Mit geloeschter Kategorie bleibt auch der Titel, wie er war',
      (await as('GET', `/api/items/${id}`)).content?.title === 'Kaffeemaschine');
    const category = (await as('POST', '/api/product-categories', { name: 'Kueche' })).content?.id;
    const set = await as('PUT', `/api/items/${id}`, { productCategoryId: category });
    const none = await as('PUT', `/api/items/${id}`, { productCategoryId: null });
    check('Eine vorhandene Kategorie und keine Kategorie gehen weiter', set.status === 200 && none.status === 200, `${set.status} ${none.status}`);
  }

  group('Titel und Name: eine Zahl statt Text ergibt 400');
  {
    await ready();
    const id = (await as('POST', '/api/items', { title: 'Regal' })).content?.id;
    const day = await as('POST', `/api/items/${id}/test-days`, { day: '2026-11-02', rating: 4 });
    const dayId = day.content?.testDays?.[0]?.id ?? day.content?.id ?? inDb(d => d.prepare('SELECT MAX(id) AS id FROM test_days').get().id);
    const row = async (url) => (await as('GET', url)).content?.[0]?.id;
    const tag = (await as('POST', '/api/tags', { name: 'Metall' })).content?.id;
    const routes = [['PUT', '/api/titles', { publicTitle: 5, appTitle: 6 }], ['POST', '/api/items', { title: 5 }],
      ['PUT', `/api/items/${id}`, { title: 5 }], ['POST', '/api/criteria'], ['PUT', `/api/criteria/${await row('/api/criteria')}`],
      ['POST', '/api/product-categories'], ['PUT', `/api/product-categories/${await row('/api/product-categories')}`],
      ['POST', '/api/tags'], ['PUT', `/api/tags/${tag}`], ['POST', `/api/items/${id}/tags`], ['POST', `/api/test-days/${dayId}/tags`]];
    const got = [];
    for (const [method, url, body = { name: 5 }] of routes) got.push([method, url, (await as(method, url, body)).status]);
    check('Titel, Kriterium, Kategorie, Tag am Eintrag und am Testtag', got.every(z => z[2] === 400),
      JSON.stringify(got.filter(z => z[2] !== 400)));
  }

  group('Anmeldung: „zuletzt gesehen“ hoechstens alle fuenf Minuten');
  {
    await ready();
    const seen = () => inDb(d => d.prepare('SELECT last_seen FROM sessions ORDER BY created_at DESC, rowid DESC LIMIT 1').get().last_seen);
    const setSeen = (minutes) => { inDb(d => d.prepare("UPDATE sessions SET last_seen = datetime('now', ?)").run(`-${minutes} minutes`)); return seen(); };
    const young = setSeen(3);
    await as('GET', '/api/items');
    const kept = seen();
    const old = setSeen(10);
    await as('GET', '/api/items');
    check('Nach 3 Minuten bleibt die Zeit stehen, nach 10 Minuten steht die neue da', kept === young && seen() > old,
      JSON.stringify([young, kept, old, seen()]));
  }

  group('Volle Platte: Lesen geht, Anmelden nennt den Grund');
  {
    await ready();
    await until(null, () => fs.statSync(path.join(dir, 'katalog.sqlite-wal')).size >= 4194304, 15000, 'die Reserve', 200).catch(() => {});
    check('Nach dem Start belegt die WAL-Datei 4 MB, in denen Loeschen auch ohne freien Platz geht',
      fs.statSync(path.join(dir, 'katalog.sqlite-wal')).size >= 4194304, `${fs.statSync(path.join(dir, 'katalog.sqlite-wal')).size} Byte`);
    await H.sendFiles(B.base, cookie, itemId, [{ name: 'notiz.txt', content: Buffer.from('Notiz') }, { name: 'bild.png', content: png }], null);
    const fileId = inDb(d => d.prepare("SELECT id FROM attachments WHERE filename = 'bild.png'").get()?.id);
    const tile = async () => (await fetch(B.base + `/api/attachments/${fileId}/raw?size=thumb`, { headers: withCsrf(cookie) }).catch(() => ({ status: 0 }))).status;
    await tile();
    // Ohne Kachel rechnet der naechste Abruf sie neu und legte sie ab.
    inDb(d => { d.prepare('DELETE FROM attachment_thumbs').run(); d.prepare("UPDATE sessions SET last_seen = datetime('now', '-10 minutes')").run(); });
    setState('full');
    const urls = ['/api/session', '/api/settings', '/api/items', `/api/items/${itemId}`, '/api/users', '/api/security-log', '/api/trash',
      '/api/requests', '/api/stats', `/api/photos/${photoId}/raw`, `/api/attachments/${fileId}/raw`, `/api/attachments/${fileId}/raw?size=thumb`];
    const got = [];
    for (const url of urls) got.push([url, (await fetch(B.base + url, { headers: withCsrf(cookie) }).catch(() => ({ status: 0 }))).status]);
    check('Uebersicht, Eintrag, Fotos, Dateien und Einstellungen: kein Fehler', got.every(z => z[1] === 200),
      JSON.stringify(got.filter(z => z[1] !== 200)));
    check('Dass „zuletzt gesehen“ nicht geschrieben ist, steht im Log', /Session: last_seen not written: database or disk is full/.test(B.log()), B.log().slice(-300));
    const refused = [await send('POST', '/api/login', { user: 'chef', password: pw }), await send('POST', '/api/login', { user: 'chef', password: 'falsch' }),
      await as('POST', '/api/items', { title: 'Neu' }), await as('POST', '/api/users', { username: 'berta', password: 'bertas-langes-wort' })];
    check('Anmelden und Speichern: 507 mit eigenem Satz', refused.every(r => r.status === 507 && r.content?.error === DE['server.diskFull']),
      JSON.stringify(refused.map(r => [r.status, r.content?.error])));
    check('Der Server laeuft weiter und nennt den Grund im Log',
      await alive() && /No space left on the disk \(SQLITE_FULL\): POST \/api\/login/.test(B.log()), B.log().slice(-300));
    setState('');
    check('Mit freiem Platz geht das Anmelden wieder', (await login()).status === 200);
  }

  group('Volle Platte: geloeschte Dateien geben ihren Platz frei');
  {
    await ready();
    const id = inDb(d => d.prepare("SELECT id FROM attachments WHERE filename = 'notiz.txt'").get()?.id);
    const name = inDb(d => d.prepare('SELECT name FROM disk_files WHERE attachment_id = ?').get(id)?.name);
    const there = () => fs.existsSync(path.join(dir, 'files', String(name)));
    await as('DELETE', `/api/attachments/${id}`);
    const inTrash = there();
    const trash = inDb(d => d.prepare('SELECT MAX(id) AS id FROM trash').get().id);
    // Nur der Checkpoint scheitert: fuer die Datenbankdatei fehlt der Platz, die WAL-Datei ist schon belegt.
    setState('checkpoint');
    const gone = await as('DELETE', `/api/trash/${trash}`);
    await until(null, () => !there(), 3000, 'das Loeschen', 50).catch(() => {});
    const removed = !there();
    setState('');
    check('Scheitert der Checkpoint, verschwindet die Datei trotzdem aus data/files/',
      inTrash && gone.status === 204 && removed, JSON.stringify([name, inTrash, gone.status, removed]));
    const extra = (await sendPhoto(itemId, png, 'zweites.png')).content;
    const extraId = (extra?.photos || extra || []).at?.(-1)?.id ?? inDb(d => d.prepare('SELECT MAX(id) AS id FROM photos').get().id);
    await as('DELETE', `/api/photos/${extraId}`);
    const bytes = fs.statSync(path.join(dir, 'katalog.sqlite-wal')).size;
    check('Nach dem Loeschen eines Fotos haelt die WAL-Datei ihre 4 MB', bytes >= 4194304, `${bytes} Byte`);
  }

  group('Volle Platte: Aufraeumen um Mitternacht und Start nennen den Grund');
  {
    await ready();
    await as('PUT', '/api/settings', { backupCleanup: true });
    await start(':midnight=300');
    inDb(d => d.prepare("DELETE FROM settings WHERE key = 'backupCleanupAt'").run());
    setState('full');
    await until(null, () => /Old backups: the cleanup of [\d-]+ is not recorded/.test(B.log()), 5000, 'die Zeile im Log', 50).catch(() => {});
    check('Das Aufraeumen meldet die volle Platte in einem Satz, der Server laeuft',
      /Old backups: the cleanup of [\d-]+ is not recorded \(database or disk is full\)/.test(B.log()) && await alive(), B.log().slice(-300));
    await B.stop();
    B = null;
    setState('start');
    const r = spawnSync(process.execPath, ['server.js'], { cwd: __dirname, encoding: 'utf8', timeout: 20000,
      env: { ...process.env, ...hooks, DATA_DIR: dir, ENCRYPTION_KEY: KEY, PORT: '0' } });
    setState('');
    const text = (r.stdout || '') + (r.stderr || '');
    check('Der Start endet mit 1 und einem Satz statt eines Stacktrace',
      r.status === 1 && /No space left on the disk with .+ \(SQLITE_IOERR_SHMSIZE\)\. Free some space and start again/.test(text) && !/\n\s+at /.test(text),
      `${r.status} ${text.slice(-400)}`);
  }

  group('Start: ein falscher oder fehlender Schluessel neben einer Datenbank');
  {
    const key = path.join(dir, 'encryption.key');
    const tryStart = (env) => {
      const r = spawnSync(process.execPath, ['server.js'], { cwd: __dirname, encoding: 'utf8', timeout: 20000,
        env: { ...process.env, DATA_DIR: dir, PORT: '0', ...env } });
      return { code: r.status, text: (r.stdout || '') + (r.stderr || '') };
    };
    const none = tryStart({ ENCRYPTION_KEY: '' });
    const created = fs.existsSync(key);
    if (created) fs.rmSync(key);
    check('Ohne Schluessel: Ende mit 1, der Grund in einem Satz, encryption.key entsteht nicht',
      none.code === 1 && !created && /No key: .+katalog\.sqlite is there/.test(none.text) && !/\n\s+at /.test(none.text),
      `${none.code} ${created} ${none.text.slice(-300)}`);
    const wrong = tryStart({ ENCRYPTION_KEY: 'ab'.repeat(32) });
    check('Falscher Schluessel in ENCRYPTION_KEY: Ende mit 1, der Satz nennt ENCRYPTION_KEY',
      wrong.code === 1 && /ENCRYPTION_KEY does not open .+katalog\.sqlite/.test(wrong.text) && !/\n\s+at /.test(wrong.text),
      `${wrong.code} ${wrong.text.slice(-300)}`);
    fs.writeFileSync(key, KEY);
    const beside = tryStart({ ENCRYPTION_KEY: 'ab'.repeat(32) });
    fs.rmSync(key);
    check('Oeffnet encryption.key die Datenbank, steht das im Satz', /encryption\.key opens it/.test(beside.text), beside.text.slice(-300));
    const empty = path.join(root, 'leer');
    fs.mkdirSync(empty);
    fs.writeFileSync(path.join(empty, 'katalog.sqlite'), '');
    const fresh = spawnSync(process.execPath, ['-e', "require('./db').db.close()"], { cwd: __dirname, encoding: 'utf8',
      env: { ...process.env, DATA_DIR: empty, ENCRYPTION_KEY: '' } });
    check('Eine Datenbank mit 0 Byte gilt als nicht vorhanden: der Schluessel entsteht',
      fresh.status === 0 && fs.existsSync(path.join(empty, 'encryption.key')), fresh.stderr.slice(-300));
  }

  group('Kachellauf beim Start: gelesen wird zuerst nur die Kachel');
  {
    await start();
    await until(null, () => /Tiles renewed/.test(B.log()), 15000, 'der Lauf', 100).catch(() => {});
    const statements = noted('SQL ').filter(z => /FROM photos WHERE id/.test(z));
    check('Je Foto eine Abfrage nach `thumb`, keine nach `data`',
      statements.length > 0 && statements.every(z => z === 'SELECT thumb FROM photos WHERE id = ?'), JSON.stringify([...new Set(statements)]));
  }

  group('Export: nach jedem Stueck kommen andere Anfragen an die Reihe');
  {
    await login();
    for (let i = 0; i < 8; i++) await as('POST', '/api/items', { title: `Eintrag ${i}` });
    fs.writeFileSync(probeLog, '');
    await as('POST', '/api/confirm', { purpose: 'export', password: pw });
    const r = await as('GET', '/api/export');
    const together = noted('EXPORT ').map(Number);
    check('Nie zwei Stuecke ohne Pause dazwischen; der Export ist vollstaendig',
      r.status === 200 && (r.content?.items || []).length >= 8 && together.length >= 8 && Math.max(...together) === 1,
      JSON.stringify([r.status, r.content?.items?.length ?? r.content, together]));
  }

  group('Upload in Stuecken: eine stumme Verbindung sperrt ihn nicht, eine langsame bleibt');
  {
    // Die Antwort auf ein Stueck wartet laenger als die Frist: sie gilt nur, solange der Rumpf kommt.
    await start(':hold=1500');
    await login();
    const id = (await as('POST', '/api/items', { title: 'Upload' })).content.id;
    const size = 600000;
    const begin = async (filename) => (await as('POST', `/api/items/${id}/uploads`, { filename, size, modified: 5 })).content.id;
    const raw = (uploadId) => {
      const c = net.connect(Number(new URL(B.base).port), '127.0.0.1');
      const state = { c, got: '', closed: false };
      c.on('error', () => {});
      c.on('data', d => { state.got += d; });
      c.on('close', () => { state.closed = true; });
      const head = { ...withCsrf(cookie), 'content-type': 'application/octet-stream', 'upload-offset': '0', 'content-length': size };
      c.write(`PUT /api/uploads/${uploadId} HTTP/1.1\r\nHost: x\r\n${Object.entries(head).map(([k, v]) => `${k}: ${v}\r\n`).join('')}\r\n`);
      return state;
    };
    const piece = (uploadId, offset = '0') => fetch(`${B.base}/api/uploads/${uploadId}`, { method: 'PUT', body: Buffer.alloc(size),
      headers: withCsrf(cookie, { 'content-type': 'application/octet-stream', 'upload-offset': offset }) })
      .then(async a => ({ status: a.status, content: await a.json().catch(() => null) }));

    const slow = raw(await begin('langsam.bin'));
    // Je Pause kuerzer als die Frist, zusammen laenger.
    for (let i = 0; i < 6; i++) {
      slow.c.write(Buffer.alloc(size / 6));
      if (i < 5) await new Promise(done => setTimeout(done, 400));
    }
    await until(null, () => /^HTTP\/1\.1 \d+/.test(slow.got) || slow.closed, 6000, 'die Antwort', 50).catch(() => {});
    check('Kommen immer wieder Daten, geht das Stueck durch, auch wenn es laenger dauert als die Frist',
      /^HTTP\/1\.1 201 /.test(slow.got), slow.got.split('\r\n')[0] || `keine Antwort, geschlossen ${slow.closed}`);
    slow.c.destroy();

    const mute = await begin('stumm.bin');
    const dead = raw(mute);
    dead.c.write(Buffer.alloc(100000));
    // Mit falscher Stelle nimmt der Server nichts an; so ist die stumme Anfrage sicher zuerst da.
    const busy = await until(null, async () => (await piece(mute, '7')).content?.error === DE['server.uploadBusy'],
      1000, 'die Sperre').catch(() => false);
    let last = null;
    await until(null, async () => (last = await piece(mute)).status !== 409, 6000, 'das Ende der Sperre', 100).catch(() => {});
    check('Nach der Frist ohne Daten schliesst der Server die tote Verbindung, der naechste Versuch geht durch',
      busy && last?.status === 201 && dead.closed, `gesperrt ${busy}, dann ${last?.status} ${JSON.stringify(last?.content?.error)} geschlossen ${dead.closed}`);
    dead.c.destroy();
    const source = (name) => fs.readFileSync(path.join(__dirname, ...name.split('/')), 'utf8');
    const idle = Number(/const UPLOAD_IDLE_MS = (\d+);/.exec(source('server.js'))?.[1]);
    const tries = JSON.parse(/const UPLOAD_RETRIES = (\[[^\]]+\]);/.exec(source('public/app.js'))?.[1] || '[]').reduce((n, ms) => n + ms, 0);
    check('Die Frist endet, bevor der Browser seine Versuche aufgebraucht hat', idle > 0 && idle + 5000 < tries, `${idle} ${tries}`);
  }

  group('Backup: Rest eines abgebrochenen Laufs samt -journal, Sperre auf voller Platte');
  {
    const rest = ['kriterion-2026-01-05-10-00-00.sqlite.wird', 'kriterion-2026-01-05-10-00-00.sqlite.wird-journal'];
    const kept = ['kriterion-2026-01-06-10-00-00.sqlite', 'fremd.sqlite.wird-journal'];
    for (const n of [...rest, ...kept]) fs.writeFileSync(path.join(backupRoot, n), 'x');
    fs.mkdirSync(path.join(backupRoot, 'kriterion-files'), { recursive: true });
    require(path.join(__dirname, 'backup.js')).clearBackupRest(backupRoot);
    const there = fs.readdirSync(backupRoot);
    check('Beide Reste sind weg, ein Backup und eine fremde Datei bleiben',
      !rest.some(n => there.includes(n)) && kept.every(n => there.includes(n)), JSON.stringify(there));
    for (const n of kept) fs.rmSync(path.join(backupRoot, n));
    const { takeLock, dropLock } = require(path.join(__dirname, 'backup.js'));
    const { writeSync } = fs;
    let lock = null;
    fs.writeSync = () => { throw Object.assign(new Error('ENOSPC: no space left on device, write'), { code: 'ENOSPC' }); };
    try { lock = takeLock(backupRoot); } catch (e) { lock = e.message; } finally { fs.writeSync = writeSync; }
    check('Auf voller Platte gilt die Sperre auch mit leerem Lockfile, damit das Aufraeumen Platz schafft',
      !!lock && fs.existsSync(lock) && takeLock(backupRoot) === null, String(lock));
    dropLock(lock);
    if (B) await B.stop();
    B = null;
  }

  group('backuptool.js: ein Backup aus einer Version ohne data/files/');
  {
    const { SCHEMA } = require(path.join(__dirname, 'schema.js'));
    const { encLen } = require(path.join(__dirname, 'attachments.js'));
    const LATER = ['attachment_folders', 'folder_open', 'folders', 'attachment_previous', 'disk_files', 'disk_files_gone'];
    const old = path.join(root, 'alt');
    const store = path.join(root, 'alt-backup');
    fs.mkdirSync(old);
    fs.mkdirSync(store);
    const content = Buffer.alloc(5000, 'Notiz aus der Datenbank ');
    const make = (file, title, created) => {
      const d = new Database(file);
      d.pragma("cipher='sqlcipher'");
      d.pragma(`key="x'${KEY}'"`);
      d.exec(SCHEMA);
      for (const name of LATER) d.exec(`DROP TABLE IF EXISTS ${name}`);
      const id = d.prepare('INSERT INTO items (title, created_at) VALUES (?, ?)').run(title, created).lastInsertRowid;
      d.prepare('INSERT INTO attachments (item_id, filename, mime_type, size, data) VALUES (?, ?, ?, ?, ?)')
        .run(id, 'notiz.txt', 'text/plain', content.length, content);
      d.close();
    };
    const chosen = 'kriterion-2026-02-01-10-00-00.sqlite';
    make(path.join(store, chosen), 'Aus dem Backup', '2026-02-01 08:00:00');
    make(path.join(old, 'katalog.sqlite'), 'Laufender Stand', '2026-02-02 08:00:00');
    const tool = (...args) => {
      const r = spawnSync(process.execPath, ['backuptool.js', ...args], { cwd: __dirname, encoding: 'utf8', timeout: 30000,
        env: { ...process.env, DATA_DIR: old, BACKUP_DIR: store, ENCRYPTION_KEY: KEY, TZ: 'Europe/Berlin', KRITERION_TESTBENCH: '' } });
      return { code: r.status, out: (r.stdout || '') + (r.stderr || '') };
    };
    const examined = tool('check', '2026-02-01');
    check('check: Vergleich und Pruefung ohne SQL-Fehler, zurueckspielbar',
      examined.code === 0 && /Einträge nur im Backup \(1\):\s+Aus dem Backup/.test(examined.out) &&
      /Zurückspielen ist möglich/.test(examined.out) && !/no such table/.test(examined.out), examined.out.slice(-500));
    const kb = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(encLen(content.length) / 1024);
    check('Der Platzbedarf rechnet alle Dateien, die der Start umlagert',
      examined.out.includes(`Das Backup trägt Dateien in der Datenbank; der Start lagert ${kb} KB um.`), examined.out.slice(-300));
    const restored = tool('restore', '2026-02-01', '--yes');
    const title = inDb(d => d.prepare('SELECT title FROM items').get().title, old);
    const before = fs.readdirSync(store).filter(n => /\.sqlite$/.test(n) && n !== chosen);
    check('restore: zurueckgespielt, das Backup davor ist angelegt', restored.code === 0 && title === 'Aus dem Backup' && before.length === 1,
      `${title} ${before} ${restored.out.slice(-400)}`);

    group('backuptool.js: ein Rueckweg steht nur da, wenn dieser Lauf ein Backup davor hat');
    const live = path.join(old, 'katalog.sqlite');
    fs.writeFileSync(live, Buffer.alloc(8192, 'unlesbar'));
    const broken = tool('restore', '2026-02-01', '--yes');
    const aside = fs.readdirSync(old).find(n => /^katalog\.sqlite\.vor-/.test(n));
    check('Unlesbare Datenbank: kein Rueckweg auf das Backup eines frueheren Laufs, dafuer die beiseitegelegte Datei',
      broken.code === 0 && /Backup davor:\s+keines, die Datenbank war nicht lesbar/.test(broken.out) && !/Rückweg/.test(broken.out) &&
      !broken.out.includes(before[0]) && !!aside && broken.out.includes(aside), broken.out.slice(-500));
    const noWay = (r) => r.code === 0 && /Backup davor:\s+keines$/m.test(r.out) && !/Rückweg/.test(r.out);
    const resumed = tool('restore', '2026-02-01', '--yes');
    check('Ein zweiter Aufruf, der diesen fortsetzt, nennt es ebenso wenig', noWay(resumed) && /ist schon dieser Stand/.test(resumed.out), resumed.out.slice(-500));
    fs.rmSync(live);
    const none = tool('restore', '2026-02-01', '--yes');
    check('Ohne Datenbank steht auch keiner da', noWay(none), none.out.slice(-500));
  }

  fs.rmSync(root, { recursive: true, force: true });
}

module.exports = run;
if (require.main === module) H.standalone(run, __filename);
