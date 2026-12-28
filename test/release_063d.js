/* Kriterion — Pruefstand: Dateien und Dokumente. */
const H = require('./frame.js');
const { buildDom, until, openRequests, placeConfirm, sysSection, DE_TEXTS: DE } = require('./dom.js');

async function run() {
  const { fs, os, path, __dirname, group, check, equal } = H;
  await H.mainServerReady();
  let JSDOM = null;
  try { ({ JSDOM } = require('jsdom')); } catch { JSDOM = null; }
  if (!JSDOM) { check('jsdom steht bereit', false, 'npm install'); return; }
  const read = (name) => fs.readFileSync(path.join(__dirname, ...name.split('/')), 'utf8');
  const EN = JSON.parse(read('public/languages/en.json'));
  const TR = JSON.parse(read('public/languages/tr.json'));
  const css = read('public/style.css');
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const deText = (key, values = {}) => String(DE[key]).replace(/\{(\w+)\}/g, (all, k) => (k in values ? String(values[k]) : all));

  /* ---- Eigener Server ---- */
  // Die Basis teilt sich das Modul mit anderen; die Module laufen nacheinander.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kriterion-063d-'));
  const dir = path.join(root, 'data');
  fs.mkdirSync(dir);
  const pw = 'owner-langes-wort-63';
  const bench = (more = '') => ({ KRITERION_TESTBENCH: `pruefstand:scrypt=1024:ffmpeg=1:qsv=1${more}` });
  let B = null, cookie = '';
  async function start(env = bench()) {
    if (B) await B.stop();
    B = H.startFurtherServer(dir, env, 7340);
    await B.ready;
    const ask = (route) => fetch(B.base + route, { method: 'POST',
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user: 'owner', password: pw }) });
    if (!cookie) await ask('/api/setup');
    cookie = H.jar('', await ask('/api/login'));
  }
  const ask = async (method, url, body) => {
    const a = await fetch(B.base + url, { method, body: body === undefined ? undefined : JSON.stringify(body),
      headers: H.withCsrf(cookie, body === undefined ? {} : { 'content-type': 'application/json' }) });
    return { status: a.status, content: await a.json().catch(() => null) };
  };
  const inDb = (fn) => {
    const d = H.open(path.join(dir, 'katalog.sqlite'));
    d.pragma('busy_timeout = 4000');
    try { return fn(d); } finally { d.close(); }
  };
  const soon = async (test, ms = 8000) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(50)) if (await test()) return true;
    return false;
  };

  /* ---- Eintrag mit Dateien im Browser ---- */
  const file = (id, filename, preview, more = {}) => ({ id, filename, mime_type: '', size: 1000 + id, sort_order: id, preview,
    created_at: '2026-12-01 11:00:00', mine: true, author: null, still: null, duration: null, folder: null, ...more });
  const reply = (o, status = 200) => Promise.resolve({ ok: status < 400, status, json: async () => structuredClone(o) });
  // Wie ein Reverse Proxy: eine Seite statt JSON.
  const refuse = (status) => Promise.resolve({ ok: false, status, json: async () => { throw new SyntaxError('HTML'); } });
  const PAGE = '<html><body><h1>502 Bad Gateway</h1></body></html>';
  const tiles = (w, more = '') => [...w.document.querySelectorAll(`#atts .atile${more}`)];
  const tileNamed = (w, name) => tiles(w).find(t => t.querySelector('.aname')?.textContent === name);
  const menuOf = (w, tile) => {
    tile?.querySelector('.amore')?.click();
    const out = [...w.document.querySelectorAll('.fmenu [role^="menuitem"]')];
    return { labels: out.map(e => e.textContent), items: out };
  };
  const toasts = (w) => [...w.document.querySelectorAll('.toast')].map(x => x.textContent).join(' | ');

  /* `begin(body)` beantwortet den Beginn eines Uploads; `xhrs` sammelt die Stuecke. */
  async function entry({ files = [], uploads = [], hash = '#/item/1', settings = {}, begin, routes } = {}) {
    const m = buildDom(JSDOM, { hash, settings: { filters: null, userCount: 1, ...settings }, extraAttachments: files });
    const w = m.w, xhrs = [], begun = [];
    m.example.uploads = uploads;
    w.eval('UPLOAD_RETRIES.splice(0, 3, 40, 60, 80)');
    w.XMLHttpRequest = class {
      constructor() { this.upload = {}; xhrs.push(this); }
      open(method, url) { this.url = url; }
      setRequestHeader() {}
      send(body) { this.body = body; }
      abort() { this.aborted = true; }
      answer(status, content) {
        this.status = status;
        this.responseText = typeof content === 'string' ? content : JSON.stringify(content);
        this.onload();
      }
    };
    const inner = w.fetch;
    w.fetch = (url, opt = {}) => {
      const u = String(url), method = opt.method || 'GET';
      if (u === '/api/items/1/uploads' && method === 'POST') {
        begun.push(JSON.parse(opt.body));
        return begin?.(begun.length) || reply({ id: String(begun.length).padStart(32, '0'), received: 0 }, 201);
      }
      return routes?.(u, method, opt) || inner(url, opt);
    };
    await until(w, (x) => !!x.document.querySelector('#atts .atile') && openRequests(x) === 0, 3000, 'die Dateien').catch(() => {});
    const pick = (...list) => {
      const input = w.document.getElementById('afile');
      Object.defineProperty(input, 'files', { configurable: true, value: list.map(([name, size, type = 'text/plain', at = 7]) =>
        new w.File(['x'.repeat(size)], name, { type, lastModified: at })) });
      input.onchange({ target: input });
    };
    const pieces = (n) => until(w, () => xhrs.length >= n, 1500, `${n} Stuecke`).catch(() => {});
    // Ein wartender Versuch oder eine offene Antwort liefe sonst im geschlossenen Fenster weiter.
    const shut = async () => {
      await wait(20);
      await until(w, () => openRequests(w) === 0, 1000, 'die offenen Anfragen').catch(() => {});
      w.eval('UPLOADS.splice(0).forEach(u => { u.gone = true; clearTimeout(u.clock); clearInterval(u.tick); })');
      w.close();
    };
    return { m, w, xhrs, begun, pick, pieces, shut };
  }

  group('Upload: eine Antwort des Reverse Proxys ab 502 ist eine weggefallene Verbindung');
  {
    const { w, m, xhrs, begun, pick, pieces, shut } = await entry({ begin: (n) => (n === 1 ? refuse(502) : null) });
    pick(['eins.txt', 100], ['zwei.txt', 200], ['drei.txt', 300]);
    await until(w, () => begun.length === 1 && openRequests(w) === 0, 1000, 'der Beginn').catch(() => {});
    const after502 = [tiles(w, '.failed').length, w.eval('UPLOADS.map(u => u.state)').join()];
    await pieces(1);
    check('502 beim Beginn: keine Datei der Warteschlange scheitert, der Beginn wiederholt sich von selbst',
      equal(after502, [0, 'running,waiting,waiting']) && begun.length === 2 && xhrs.length === 1 && !toasts(w),
      `${JSON.stringify(after502)} ${begun.length} ${xhrs.length} ${toasts(w)}`);
    xhrs[0]?.answer(502, PAGE);
    const lost = [tiles(w, '.failed').length, w.eval('UPLOADS[0].ownLost'), w.eval('UPLOADS[0].retryAt') > 0];
    await pieces(2);
    // Der Server hatte das Stueck angenommen; ohne ownLost gaelte die 409 als zweiter Sender.
    xhrs[1]?.answer(409, { error: DE['server.uploadOffset'], received: 50 });
    const conflict = w.eval('UPLOADS[0].state');
    await pieces(3);
    check('502 fuer ein Stueck: neuer Versuch von selbst; eine 409 danach ist kein zweiter Sender',
      equal(lost, [0, true, true]) && conflict === 'running' && xhrs.length === 3 && !tiles(w, '.failed').length,
      `${JSON.stringify(lost)} ${conflict} ${xhrs.length} ${toasts(w)}`);
    xhrs[2]?.answer(200, { received: 60 });
    await pieces(4);
    xhrs[3]?.answer(524, 'timeout');
    await pieces(5);
    check('Ebenso die eigenen Codes von Cloudflare ab 520', xhrs.length === 5 && !tiles(w, '.failed').length, `${xhrs.length} ${toasts(w)}`);
    xhrs[4]?.answer(507, { error: 'Kein Platz mehr auf dem Server' });
    check('Eine 507 des Servers mit Text ist kein Verbindungsabbruch: die Datei scheitert mit dem Grund',
      tiles(w, '.failed').length === 1 && toasts(w).includes('eins.txt: Kein Platz mehr auf dem Server'), toasts(w));
    await pieces(6);
    xhrs[5]?.answer(201, { ...m.example, attachments: [...m.example.attachments, file(60, 'zwei.txt', 'text')] });
    await pieces(7);
    xhrs[6]?.answer(500, PAGE);
    check('Die Warteschlange laeuft weiter; eine 500 ohne Text bleibt ein Fehler',
      begun.length === 4 && !!tileNamed(w, 'zwei.txt') && tiles(w, '.failed').length === 2, `${begun.length} ${tiles(w, '.failed').length}`);
    await shut();
  }
  {
    const { w, begun, pick, shut } = await entry({ begin: () => reply({ error: 'Kein Platz mehr auf dem Server' }, 507) });
    pick(['eins.txt', 100]);
    await until(w, () => tiles(w, '.failed').length === 1, 1000, 'der Fehler').catch(() => {});
    await wait(100);
    check('Ebenso beim Beginn: die 507 des Servers wird gemeldet und nicht wiederholt',
      begun.length === 1 && toasts(w).includes('Kein Platz mehr auf dem Server'), `${begun.length} ${toasts(w)}`);
    await shut();
  }

  group('Upload: eine Anfrage, die der Browser nach einem Abriss selbst wiederholt, ist kein zweiter Sender');
  {
    const { w, xhrs, pick, pieces, shut } = await entry();
    const busy = (received) => ({ error: DE['server.uploadBusy'], received });
    const state = () => w.eval('UPLOADS.map(u => `${u.state} ${u.received} ${u.retryAt > 0}`)').join();
    pick(['eins.txt', 100]);
    await pieces(1);
    xhrs[0]?.answer(409, busy(0));
    const first = `${xhrs.length} ${state()}`;
    await pieces(2);
    check('Sperrt die abgerissene Anfrage noch das erste Stueck, wartet der naechste Versuch', first === '1 running 0 true' && xhrs.length === 2, `${first} · ${xhrs.length}`);
    xhrs[1]?.answer(200, { received: 40 });
    await pieces(3);
    xhrs[2]?.answer(409, busy(40));
    await pieces(4);
    xhrs[3]?.answer(409, busy(40));
    const still = state();
    await pieces(5);
    check('Ebenso mitten in der Datei, solange der Stand sich nicht bewegt', still === 'running 40 true' && xhrs.length === 5, `${still} · ${xhrs.length} ${toasts(w)}`);
    xhrs[4]?.answer(200, { received: 50 });
    await pieces(6);
    xhrs[5]?.answer(409, busy(70));
    const moved = state();
    await pieces(7);
    check('Kam die Wiederholung an, geht es an der neuen Stelle weiter', moved === 'running 70 true' && xhrs.length === 7 && xhrs[6].body.size === 30, `${moved} · ${xhrs.length} ${xhrs[6]?.body?.size}`);
    xhrs[6]?.answer(409, busy(90));
    check('Bewegt sich der Stand noch einmal ohne eigenes Zutun, laeuft der Upload in einem anderen Fenster',
      tiles(w, '.failed').length === 1 && w.eval('UPLOADS[0].error') === DE['entry.uploadElsewhere'], `${state()} ${w.eval('UPLOADS[0]?.error')}`);
    await shut();
  }

  group('Upload: geht die Antwort auf das letzte Stueck verloren, gilt die gespeicherte Datei');
  {
    let offline = 0;
    const own = file(81, 'da.txt', 'text', { size: 100 });
    const { m, w, xhrs, pick, pieces, shut } = await entry({ files: [own],
      routes: (u, method) => (u === '/api/items/1' && method === 'GET' && offline-- > 0 ? Promise.reject(new Error('weg')) : null) });
    const gone = { error: DE['server.uploadGone'] };
    // Das Stueck `n` (ab 0) kommt an, die Antwort nicht; der naechste Versuch findet den Upload nicht mehr.
    const lose = async (n, name) => {
      pick([name, 100]);
      await pieces(n + 1);
      xhrs[n]?.answer(502, PAGE);
      await pieces(n + 2);
      xhrs[n + 1]?.answer(404, gone);
    };
    const settled = () => until(w, () => !w.eval('UPLOADS.some(u => u.state === "running")') && openRequests(w) === 0, 1500, 'das Ende').catch(() => {});
    const save = (id, name, more) => m.example.attachments.push(file(id, name, 'text', { size: 100, ...more }));
    pick(['letztes.txt', 100]);
    await pieces(1);
    save(90, 'letztes.txt');
    xhrs[0]?.answer(502, PAGE);
    await pieces(2);
    xhrs[1]?.answer(404, gone);
    await settled();
    check('Steht die Datei schon im Eintrag, ist der Upload fertig: keine Fehlerkachel, keine falsche Meldung',
      !!w.document.querySelector('#atts .atile[data-key="f90"]') && !tiles(w, '.failed').length && w.eval('UPLOADS.length') === 0 &&
      toasts(w) === w.t('entry.filesAttached', { n: 1 }), `${tiles(w).map(t => t.dataset.key).join(' ')} ${toasts(w)}`);

    await lose(2, 'da.txt');
    await settled();
    check('Eine gleiche Datei von vor dem Upload zaehlt nicht: er ist abgebrochen',
      tiles(w, '.failed').length === 1 && toasts(w) === `da.txt: ${DE['entry.uploadCancelled']}`, toasts(w));

    save(91, 'fremd.txt', { mine: false });
    await lose(4, 'fremd.txt');
    await settled();
    check('Die gleiche Datei eines anderen Benutzers ebenso wenig', tiles(w, '.failed').length === 2 && toasts(w).startsWith('fremd.txt: '), toasts(w));

    pick(['still.txt', 100]);
    await pieces(7);
    save(92, 'still.txt');
    xhrs[6]?.answer(404, gone);
    await settled();
    check('Wiederholt der Browser die abgerissene Anfrage von selbst, sieht die Seite nur die 404: auch dann ist er fertig',
      !!w.document.querySelector('#atts .atile[data-key="f92"]') && !tiles(w, '.failed').some(t => /still/.test(t.textContent)), toasts(w));

    pick(['netz.txt', 100]);
    await pieces(8);
    save(93, 'netz.txt');
    offline = 1;
    xhrs[7]?.answer(502, PAGE);
    await pieces(9);
    xhrs[8]?.answer(404, gone);
    await pieces(10);
    xhrs[9]?.answer(404, gone);
    await settled();
    check('Scheitert die Nachfrage an der Verbindung, versucht er es weiter',
      !!w.document.querySelector('#atts .atile[data-key="f93"]') && !tiles(w, '.failed').some(t => /netz/.test(t.textContent)), `${xhrs.length} ${toasts(w)}`);

    pick(['zwei.txt', 9e6]);   // mehr als ein Stueck
    await pieces(11);
    xhrs[10]?.answer(409, { error: DE['server.uploadBusy'], received: 0 });
    save(94, 'zwei.txt', { size: 9e6 });
    await pieces(12);
    xhrs[11]?.answer(404, gone);
    await settled();
    check('War ein zweites Fenster mit derselben Datei schneller, ist sie auch hier fertig, nicht „abgebrochen“',
      !!w.document.querySelector('#atts .atile[data-key="f94"]') && !tiles(w, '.failed').some(t => /zwei/.test(t.textContent)), `${xhrs.length} ${toasts(w)}`);

    pick(['doppelt.txt', 100]);
    pick(['doppelt.txt', 100, 'text/plain', 8]);
    await pieces(13);
    save(95, 'doppelt.txt');
    xhrs[12]?.answer(201, m.example);
    await pieces(14);
    xhrs[13]?.answer(404, gone);
    await settled();
    check('Zwei gleiche Dateien nacheinander: die erste gilt nicht als die zweite',
      tiles(w, '.failed').some(t => /doppelt/.test(t.textContent)) && w.eval('UPLOADS.at(-1)?.error') === DE['entry.uploadCancelled'], `${toasts(w)} ${w.eval('UPLOADS.at(-1)?.error')}`);
    await shut();
  }

  group('Upload: „Erneut versuchen“ im Menue einer gescheiterten Datei');
  {
    const { w, begun, pick, shut } = await entry({ begin: () => reply({ error: 'Nein' }, 400) });
    pick(['eins.txt', 100]);
    await until(w, () => tiles(w, '.failed').length === 1, 1000, 'der Fehler').catch(() => {});
    const menu = menuOf(w, tiles(w, '.failed')[0]);
    check('Das Menue einer gescheiterten Datei bietet „Erneut versuchen“ und „Entfernen“, ohne Platzhalter',
      equal(menu.labels, ['Erneut versuchen', 'Entfernen']), menu.labels.join(' | '));
    menu.items[0]?.click();
    await until(w, () => begun.length === 2, 1000, 'der neue Beginn').catch(() => {});
    check('Der Klick startet den Upload neu', begun.length === 2, String(begun.length));
    check('In drei Sprachen ein eigener Text; der Countdown behaelt seinen',
      [DE, EN, TR].every(L => L['entry.uploadAgain'] && !/\{/.test(L['entry.uploadAgain']) && /\{s\}/.test(L['entry.uploadRetry'])),
      [DE, EN, TR].map(L => L['entry.uploadAgain']).join(' | '));
    await shut();
  }

  group('Upload: Restzeit, neuer Versuch und Verfall sind in Kachel und Liste lesbar');
  {
    const { w, xhrs, pick, pieces, shut } = await entry({ uploads: [{ id: 'f'.repeat(32), filename: 'rest.bin', size: 5000, folder: null,
      large: false, created_at: '2026-12-01 10:00:00', touched_at: '2026-12-01 10:00:00', active: false, mine: true, author: null, modified: 7, received: 1000 }] });
    pick(['film.bin', 1000]);
    await pieces(1);
    w.eval(`Object.assign(UPLOADS[0], { sent: 0.5, pace: { at: Date.now() - 60000, bytes: 0 } }); uploadChanged(UPLOADS[0])`);
    const say = (name, box) => tileNamed(w, name)?.querySelector(box)?.textContent;
    const running = [say('film.bin', '.ameta'), say('film.bin', '.anote')];
    check('Laufend: die Liste nennt Prozent, Menge und Restzeit, die Kachel Menge und Restzeit',
      running[0] === `${deText('entry.uploadProgress', { done: '500 B', size: '1000 B' })} · ${w.t('entry.uploadLeft', { n: 1 })}` &&
      running[1] === `50 % · ${running[0]}`, running.join(' | '));
    xhrs[0]?.onerror();
    const retry = say('film.bin', '.anote');
    check('Ohne Verbindung steht der neue Versuch auch in der Liste', retry === `0 % · ${deText('entry.uploadRetry', { s: 1 })}`, retry);
    check('Unterbrochen: Menge und Verfall stehen in beiden Ansichten',
      say('rest.bin', '.ameta') === say('rest.bin', '.anote') && /verfällt/.test(say('rest.bin', '.anote')), say('rest.bin', '.anote'));
    check('Ein offener Upload traegt die Klasse, mit der die Zeile umbricht statt mit „…“ zu enden',
      ['film.bin', 'rest.bin'].every(n => tileNamed(w, n)?.classList.contains('busy')) &&
      /\.atile\.busy \.ameta, \.alist \.atile\.busy \.anote:not\(:empty\) \{ white-space: normal; overflow-wrap: anywhere; \}/.test(css), 'busy');
    await shut();
  }

  group('Upload: eine spaete Antwort macht eine fertige Datei nicht wieder unfertig');
  {
    let still = null;
    const wave = [];
    const { m, w, xhrs, pick, pieces, shut } = await entry({ files: [file(70, 'ton.ogg', 'audio', { size: 900 })], routes: (u, method) => {
      if (u === '/api/attachments/70/waveform' && method === 'PUT') return new Promise(r => { still = r; });
      if (u === `/api/uploads/${'e'.repeat(32)}` && method === 'DELETE') return reply({ error: DE['server.uploadGone'] }, 404);
      return null;
    } });
    const before = structuredClone(m.example);
    wave.push(w.eval('sendWave(1, 70, new Uint8Array(1024))'));
    pick(['neu.txt', 100]);
    await pieces(1);
    const done = { ...before, attachments: [...before.attachments, file(71, 'neu.txt', 'text')], uploads: [] };
    xhrs[0]?.answer(201, done);
    const finished = !!w.document.querySelector('#atts .atile[data-key="f71"]');
    // Der Stand von vor dem Abschluss: ohne die Datei, mit dem offenen Upload.
    still?.(await reply({ ...before, attachments: before.attachments.map(a => (a.id === 70 ? { ...a, peaks: Buffer.alloc(1024, 9).toString('base64') } : a)),
      uploads: [{ id: 'e'.repeat(32), filename: 'neu.txt', size: 100, folder: null, created_at: '2026-12-01 10:00:00',
        touched_at: '2026-12-01 10:00:00', active: false, mine: true, author: null, modified: 7, received: 0 }] }));
    await Promise.all(wave);
    check('Die Wellenform kommt nach dem naechsten Upload an: die fertige Datei bleibt, kein offener Upload erscheint',
      finished && !!w.document.querySelector('#atts .atile[data-key="f71"]') && !tiles(w).some(t => /^s/.test(t.dataset.key)),
      tiles(w).map(t => t.dataset.key).join(' '));
    check('Die Wellenform der eigenen Datei kommt trotzdem an', !!w.document.querySelector('#atts .atile[data-key="f70"] .awave .wave'),
      w.document.querySelector('#atts .atile[data-key="f70"] .apic')?.innerHTML.slice(0, 80));
    const app = read('public/app.js');
    check('Ebenso die beiden Standbilder: nur ihre Datei wird uebernommen',
      (app.match(/(?<!function )tookFile\((?:u\.)?itemId, answer, (?:fresh\.id|fileId)\)/g) || []).length === 3 && !/took\(answer\)/.test(app), 'tookFile');
    // Den Upload gibt es auf dem Server nicht mehr; der Eintrag wird neu geladen.
    w.eval(`UPLOAD_VIEW.took(${JSON.stringify({ ...done, uploads: [{ id: 'e'.repeat(32), filename: 'alt.bin', size: 100, folder: null,
      created_at: '2026-12-01 10:00:00', touched_at: '2026-12-01 10:00:00', active: false, mine: true, author: null, modified: 7, received: 0 }] })})`);
    const answers = placeConfirm(w);
    m.example.uploads = [];
    const ghost = tileNamed(w, 'alt.bin');
    menuOf(w, ghost).items.find(e => e.textContent === DE['entry.uploadStop'])?.click();
    await until(w, () => !tileNamed(w, 'alt.bin'), 1500, 'die Kachel weg').catch(() => {});
    check('„Upload abbrechen“ nach 404: der Eintrag laedt neu, die Kachel verschwindet', !!ghost && !tileNamed(w, 'alt.bin'),
      tiles(w).map(t => t.dataset.key).join(' '));
    answers.disconnect();
    await shut();
  }

  group('Dateien: ein Ordner vom Rechner wird mit einem Satz abgelehnt');
  {
    const { w, begun, shut } = await entry();
    const drop = (entries) => {
      const ev = new w.Event('drop', { bubbles: true, cancelable: true });
      const list = entries.map(([name, folder]) => ({ folder, file: new w.File(['x'], name, { type: folder ? '' : 'text/plain' }) }));
      Object.defineProperty(ev, 'dataTransfer', { value: { types: ['Files'], files: list.map(z => z.file),
        items: list.map(z => ({ kind: 'file', getAsFile: () => z.file, webkitGetAsEntry: () => ({ isDirectory: z.folder }) })) } });
      w.document.querySelector('#atts .agroup').dispatchEvent(ev);
    };
    drop([['Messung', true]]);
    await wait(50);
    const alone = [begun.length, toasts(w)];
    check('Nur ein Ordner: nichts geht hoch, die Meldung sagt, was zu tun ist',
      alone[0] === 0 && !!DE['entry.dropFolder'] && alone[1].includes(DE['entry.dropFolder']), JSON.stringify(alone));
    drop([['Messung', true], ['wert.csv', false]]);
    await until(w, () => begun.length === 1, 1000, 'der Beginn').catch(() => {});
    check('Dateien daneben gehen trotzdem hoch', equal(begun.map(b => b.filename), ['wert.csv']), JSON.stringify(begun));
    await shut();
  }

  group('Dateien: der neue Ordner liegt nach dem Speichern im Fenster');
  {
    const log = [];
    const { m, w, shut } = await entry({ routes: (u, method, opt) => {
      if (u !== '/api/items/1/folders' || method !== 'POST') return null;
      m.example.folders = [{ id: 20, name: JSON.parse(opt.body).name, created_at: '2026-12-02 10:00:00', mine: true, author: null, open: true }];
      return reply(m.example, 201);
    } });
    const back = w.history.back.bind(w.history);
    w.history.back = () => { log.push('zurueck'); back(); };
    w.addEventListener('popstate', () => log.push('angekommen'));
    w.document.getElementById('afolder-new').click();
    w.document.getElementById('nb-name').value = 'Messung';
    w.document.addEventListener('focusin', (e) => { if (e.target.closest?.('.afolder-face')) log.push('Fokus'); });
    w.document.querySelector('.modal [data-yes]').click();
    await until(w, (x) => x.document.activeElement?.classList.contains('afolder-face'), 1500, 'der Fokus').catch(() => {});
    await wait(60);
    check('Der Fokus geht erst zum Ordner, wenn der Dialog aus dem Verlauf ist; sonst nimmt der Browser den Sprung zurueck',
      equal(log, ['zurueck', 'angekommen', 'Fokus']), log.join(' '));
    await shut();
  }

  group('Dateiliste am Tablet: der Name behaelt seinen Platz');
  {
    const at = (px, rem) => {
      const from = css.indexOf(`@container files (max-width: ${px}px) or (max-width: ${rem}rem) {\n`);
      return from < 0 ? '' : css.slice(from, css.indexOf('\n}\n', from));
    };
    const noFrom = at(951, 63.4), noKind = at(680, 51);
    check('Die Breite zaehlt am Block selbst; der Name hat mindestens 7rem',
      /\n#atts \{ container: files \/ inline-size; \}/.test(css) &&
      (css.match(/--acols: 32px minmax\(7rem, 1fr\)/g) || []).length === 4 && !/--acols: 32px minmax\(0, 1fr\)/.test(css), 'container');
    check('Unter 1024 px Fenster, bei großer Schrift frueher, faellt „Hochgeladen von“ weg, in Kopf und Zeilen',
      noFrom.includes('.alist .aface, .alist .acols-face { --acols: 32px minmax(7rem, 1fr) 10.7rem 4.6rem 5.8rem; }') &&
      noFrom.includes('.alist .afrom, .afrom-on .acol-from { display: none; }'), noFrom);
    check('Bei weniger Platz auch „Typ“',
      noKind.includes('.alist .aface, .alist .acols-face { --acols: 32px minmax(7rem, 1fr) 4.6rem 5.8rem; }') &&
      noKind.includes('.alist .akind, .acol[data-sort="type"] { display: none; }') && css.indexOf(noKind) > css.indexOf(noFrom), noKind);
    const { w, shut } = await entry({ settings: { filesView: 'list' }, files: [file(72, 'Messprotokoll_Pruefstand_2026-12-01_lang.pdf', 'pdf')] });
    const box = w.document.getElementById('atts');
    const name = () => w.document.querySelector('#atts .atile[data-key="f72"] .aname');
    let width = 900, tight = true;
    Object.defineProperty(box, 'clientWidth', { configurable: true, get: () => width });
    for (const [key, value] of [['scrollHeight', () => (tight ? 60 : 15)], ['clientHeight', () => 15]])
      Object.defineProperty(w.HTMLElement.prototype, key, { configurable: true, get() { return this.classList.contains('aname-all') ? value() : 0; } });
    width = 700;
    w.dispatchEvent(new w.Event('resize'));
    const turned = name()?.querySelector('.aname-tail')?.textContent || '';
    tight = false;
    width = 900;
    w.dispatchEvent(new w.Event('resize'));
    check('Nach dem Drehen wird neu gekuerzt: schmal in der Mitte mit Endung, breit wieder ganz',
      turned.endsWith('.pdf') && name()?.querySelector('.aname-all')?.textContent === 'Messprotokoll_Pruefstand_2026-12-01_lang.pdf',
      `${turned} · ${name()?.innerHTML}`);
    await shut();
    const narrow = (css.match(/@media \(max-width: 700px\), \(max-height: 500px\) and \(max-width: 960px\) \{\n[\s\S]*?\n\}\n/) || [''])[0];
    check('Am Telefon ist die Angabe unter dem Ordnernamen mit ihrem Rand so breit wie die Zeile',
      /\.afolder-meta \{ flex: 1 1 calc\(100% - 46px\); margin-left: 46px; \}/.test(narrow), 'afolder-meta');
  }

  group('Proxy: der Eintrag nennt einen ausstehenden Proxy');
  {
    await start(bench(':ffmpeghold=1500'));
    const id = (await ask('POST', '/api/items', { title: 'Eintrag D' })).content.id;
    const files = async () => (await ask('GET', `/api/items/${id}`)).content.attachments;
    const named = async (name) => (await files()).find(a => a.filename === name) || {};
    const send = (name, content) => H.sendFiles(B.base, cookie, id, [{ name, content }], null);
    await send('aus.mp4', H.testMp4({ pad: 31 }));
    await soon(async () => (await named('aus.mp4')).codec);
    check('Mit ausgeschaltetem Proxy fehlt das Feld', !('proxySoon' in await named('aus.mp4')), JSON.stringify(await named('aus.mp4')));
    await ask('PUT', '/api/settings', { proxyOn: true });
    const waiting = await named('aus.mp4');
    await send('film.mkv', Buffer.from('kein Video'));
    await soon(async () => (await named('film.mkv')).proxySoon !== true);
    const unread = await named('film.mkv');
    await send('notiz.txt', 'x');
    check('Eingeschaltet steht `proxySoon` an Videos, deren Proxy noch entsteht, sonst an keiner Datei',
      waiting.proxySoon === true && waiting.proxy === null && unread.proxySoon === undefined &&
      (await named('notiz.txt')).proxySoon === undefined, JSON.stringify([waiting, unread]));
    const ready = await soon(async () => (await named('aus.mp4')).proxy, 20000);
    check('Mit dem fertigen Proxy faellt das Feld weg', ready && !('proxySoon' in await named('aus.mp4')), JSON.stringify(await named('aus.mp4')));
    await start(bench(':ffmpegfail=1'));
    await send('kaputt.mp4', H.testMp4({ pad: 32 }));
    const failed = await soon(async () => inDb(d => d.prepare("SELECT COUNT(*) AS n FROM proxy_files WHERE state = 'failed'").get().n) === 1, 20000);
    check('Ein gescheiterter Proxy steht nicht mehr aus', failed && !('proxySoon' in await named('kaputt.mp4')), JSON.stringify(await named('kaputt.mp4')));
  }

  group('Proxy: die offene Seite wartet auf ihn und zeigt ihn');
  {
    const film = file(80, 'film.mkv', 'keine', { proxySoon: true, proxy: null });
    const clip = file(81, 'clip.mp4', 'video', { proxySoon: true, proxy: null, codec: 'HEVC', still: 5, mine: false });
    const { m, w, shut } = await entry({ files: [film, clip] });
    const list = m.example.attachments;
    let asked = [];
    const inner = w.fetch;
    let broken = false;
    w.fetch = (url, opt = {}) => {
      if (String(url) !== '/api/items/1' || (opt.method || 'GET') !== 'GET') return inner(url, opt);
      asked.push(1);
      return broken ? Promise.reject(new TypeError('Netz')) : inner(url, opt);
    };
    // Die Zeit laeuft von Hand: `plan` sammelt die Wartezeiten ab einer Sekunde.
    const plan = [], real = w.setTimeout.bind(w);
    w.setTimeout = (fn, ms, ...more) => (ms >= 2000 ? plan.push({ fn, ms }) + 1e6 : real(fn, ms, ...more));
    const settle = async () => { await wait(5); await until(w, () => openRequests(w) === 0, 1000, 'die Antwort').catch(() => {}); };
    w.eval('UPLOAD_VIEW.wake()');
    const says = ['film.mkv', 'clip.mp4'].map(n => tileNamed(w, n)?.querySelector('.anote')?.textContent);
    check('Die Kachel nennt den ausstehenden Proxy, auch fuer Screenreader',
      equal(says, ['Proxy wird erstellt', 'Proxy wird erstellt']) && tileNamed(w, 'clip.mp4').classList.contains('making') &&
      /Proxy wird erstellt/.test(tileNamed(w, 'clip.mp4').querySelector('.aface').getAttribute('aria-label')) &&
      /\.atile\.missing \.anote:not\(:empty\), \.atile\.making \.anote:not\(:empty\) \{ display: block;/.test(css), says.join(' | '));
    const steps = [];
    for (let k = 0; k < 9; k++) {
      const next = plan.pop();
      steps.push(next?.ms);
      broken = k === 2;
      next?.fn();
      await settle();
    }
    check('Nachgefragt wird mit wachsendem Abstand bis zwei Minuten, auch nach einem Netzfehler',
      equal(steps, [3000, 6000, 12000, 24000, 48000, 96000, 120000, 120000, 120000]) && asked.length === 9, `${steps.join()} ${asked.length}`);
    Object.defineProperty(w.document, 'visibilityState', { configurable: true, value: 'hidden' });
    const before = asked.length;
    plan.pop()?.fn();
    await settle();
    const quiet = asked.length === before && !plan.length;
    Object.defineProperty(w.document, 'visibilityState', { configurable: true, value: 'visible' });
    w.document.dispatchEvent(new w.Event('visibilitychange'));
    check('Bei verdeckter Seite ruht die Nachfrage; wieder sichtbar beginnt sie von vorn', quiet && plan[0]?.ms === 3000,
      `${asked.length - before} ${plan.map(p => p.ms).join()}`);

    tileNamed(w, 'clip.mp4').querySelector('.aface').click();
    await until(w, (x) => !!x.document.querySelector('.lightbox'), 1000, 'das Vollbild').catch(() => {});
    const box = () => w.document.querySelector('.lightbox');
    const player = box().querySelector('.lb-video');
    player.dispatchEvent(new w.Event('error'));
    const why = box().querySelector('.lb-why');
    check('Kann der Browser das Original nicht abspielen, nennt das Vollbild den ausstehenden Proxy',
      !box().querySelector('.lb-unplayable').hidden && !why.hidden && why.textContent === 'Proxy wird erstellt', why.textContent);
    const at = list.findIndex(a => a.id === 81);
    list[at] = { ...list[at], proxySoon: undefined, proxy: { size: 777, width: 1920, height: 1080 } };
    const asFilm = list.findIndex(a => a.id === 80);
    list[asFilm] = { ...list[asFilm], preview: 'video', proxySoon: undefined, proxy: { size: 778, width: 1920, height: 1080 } };
    plan.pop()?.fn();
    await settle();
    check('Der fertige Proxy kommt in das offene Vollbild und spielt dort',
      box().querySelector('.lb-unplayable').hidden && /size=proxy&v=777/.test(player.getAttribute('src') || ''), player.getAttribute('src'));
    check('Danach fragt die Seite nicht mehr nach, die Kachel hat ihren Proxy und die MKV „Öffnen“',
      !plan.length && !tileNamed(w, 'clip.mp4').querySelector('.anote').textContent && !tileNamed(w, 'clip.mp4').classList.contains('making') &&
      menuOf(w, tileNamed(w, 'film.mkv')).labels.includes(DE['entry.openFile']), `${plan.length} ${menuOf(w, tileNamed(w, 'film.mkv')).labels.join()}`);
    await shut();
  }
  {
    const { m, w, shut } = await entry({ files: [file(82, 'laeuft.mp4', 'video', { proxySoon: true, proxy: null, codec: 'HEVC', still: 5, mine: false })] });
    tileNamed(w, 'laeuft.mp4').querySelector('.aface').click();
    await until(w, (x) => !!x.document.querySelector('.lightbox'), 1000, 'das Vollbild').catch(() => {});
    const player = w.document.querySelector('.lb-video'), source = player.getAttribute('src');
    w.eval('LIGHTBOX_FRESH')([{ ...m.example.attachments.find(a => a.id === 82), proxySoon: undefined, proxy: { size: 5, width: 1920, height: 1080 } }]);
    const bar = w.document.querySelector('.lb-source');
    check('Spielt der Browser das Original, laeuft es weiter; der Proxy steht zur Wahl',
      player.getAttribute('src') === source && !bar.hidden && bar.querySelector('.on')?.dataset.source === 'original',
      `${player.getAttribute('src')} ${bar.hidden}`);
    await shut();
  }

  group('Vollbild: der Hinweis auf den Proxy bleibt nicht bei der naechsten Datei stehen');
  {
    const { w, shut } = await entry({ files: [file(83, 'eins.mp4', 'video', { proxySoon: true, proxy: null, still: 5, mine: false }),
      file(84, 'zwei.mp4', 'video', { missing: true, mine: false })] });
    tileNamed(w, 'eins.mp4').querySelector('.aface').click();
    await until(w, (x) => !!x.document.querySelector('.lightbox'), 1000, 'das Vollbild').catch(() => {});
    const box = w.document.querySelector('.lightbox'), said = box.querySelector('.lb-unplayable'), why = said.querySelector('.lb-why');
    box.querySelector('.lb-video').dispatchEvent(new w.Event('error'));
    const first = why.textContent;
    box.querySelector('.lb-nav.next')?.click();
    check('Fehlt die naechste Datei auf dem Server, steht dort nur das, ohne „Herunterladen“',
      first === DE['entry.proxyMaking'] && box.querySelector('.lb-name').textContent === 'zwei.mp4' && !said.hidden && why.hidden && !why.textContent &&
      said.querySelector('p').textContent === DE['server.fileMissing'] && said.querySelector('a').hidden, said.outerHTML);
    await shut();
  }

  group('Textdateien aus Windows: Umlaute in Vorschau und Kachel');
  {
    const lib = require(path.join(__dirname, 'attachments.js'));
    const words = 'Prüfgröße;Wert\r\n„Öl“ – 5 €;3\r\n';
    const ansi = Buffer.from([...words].map(c => ({ '„': 0x84, '“': 0x93, '–': 0x96, '€': 0x80 }[c] ?? c.charCodeAt(0))));
    const le = Buffer.from('\ufeff' + words, 'utf16le'), be = Buffer.from(le).swap16();
    const shown = Object.fromEntries(Object.entries({ ansi, le, be, utf8: Buffer.from(words), bom: Buffer.from('\ufeff' + words) })
      .map(([k, b]) => [k, lib.textPreview(b).text]));
    check('Windows-1252, UTF-16 in beiden Richtungen und UTF-8 mit und ohne Kennung zeigen denselben Text',
      Object.values(shown).every(x => x === words), JSON.stringify(shown));
    const tile = [ansi, le, be].map(b => lib.textTileSvg(b));
    check('Die Kachel ebenso', tile.every(x => x.includes('Prüfgröße;Wert') && x.includes('„Öl“ – 5 €')), tile[0].slice(-160));
    const cut = [0, 1].map(k => lib.textPreview(Buffer.from('x'.repeat(k) + 'ü'.repeat(110000))));
    const cutTile = lib.textTileSvg(Buffer.from('a' + 'ü'.repeat(3000)));
    check('Ein Schnitt mitten im Umlaut macht aus UTF-8 kein Windows-1252',
      cut.every(c => c.shortened && /^x?ü+$/.test(c.text)) && /aü{31}</.test(cutTile), cut.map(c => c.text.slice(-3)).join(' '));
    check('Ein einzelnes Zeichen am Ende aus Windows-1252 bleibt', lib.textPreview(Buffer.from([0x47, 0x72, 0xfc])).text === 'Grü',
      lib.textPreview(Buffer.from([0x47, 0x72, 0xfc])).text);
    const raw = Buffer.from([0x50, 0x4b, 3, 4, 0xfc, 0, 0xe4, 0x41]);
    check('Rein binaerer Inhalt bleibt wie bisher', lib.textPreview(raw).text === 'PK\ufffd\ufffdA', JSON.stringify(lib.textPreview(raw).text));
  }

  group('Dateinamen: Endung und Namensteile bleiben');
  {
    const id = (await ask('POST', '/api/items', { title: 'Namen' })).content.id;
    const send = async (name) => (await H.sendFiles(B.base, cookie, id, [{ name, content: 'x' }], null)).content?.attachments?.map(a => a.filename) || [];
    const long = await send('Messprotokoll_' + 'x'.repeat(230) + '.pdf');
    check('Ein Name ueber 200 Zeichen wird vor der Endung gekuerzt', long.length === 1 && long[0].length === 200 && long[0].endsWith('xx.pdf'), long[0]?.slice(-12));
    const signs = (await send('😀'.repeat(120) + '.txt')).find(n => n.startsWith('😀')) || '';
    check('Nie mitten in einem Zeichen', signs.endsWith('😀.txt') && signs.length <= 200, `${signs.length} ${JSON.stringify(signs.slice(-7))}`);
    const odd = (await send('v1.' + 'y'.repeat(230))).find(n => n.startsWith('v1.')) || '';
    check('Ein langer Rest nach einem Punkt ist keine Endung', odd === 'v1.' + 'y'.repeat(197), String(odd.length));
    const plain = (await send('notiz.txt')) && (await ask('GET', `/api/items/${id}`)).content.attachments.find(a => a.filename === 'notiz.txt');
    const renamed = await ask('PUT', `/api/attachments/${plain.id}`, { filename: 'Messung 1/2' });
    check('Umbenennen: „/“ wird „-“, der Name davor bleibt',
      renamed.content?.attachments?.find(a => a.id === plain.id)?.filename === 'Messung 1-2.txt', JSON.stringify(renamed.content?.error || ''));
  }

  group('Vorschaubild aus dem Document Server: die Seite ab dem Kopf, Folien ganz');
  {
    const sharp = require('sharp');
    // Oben ein roter, unten ein blauer Streifen; bei Folien links und rechts.
    const page = (w, h) => sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } }).composite(
      h > w ? [{ input: { create: { width: w, height: 40, channels: 3, background: '#ff0000' } }, left: 0, top: 0 },
        { input: { create: { width: w, height: 40, channels: 3, background: '#0000ff' } }, left: 0, top: h - 40 }]
        : [{ input: { create: { width: 40, height: h, channels: 3, background: '#ff0000' } }, left: 0, top: 0 },
          { input: { create: { width: 40, height: h, channels: 3, background: '#0000ff' } }, left: w - 40, top: 0 }]).png().toBuffer();
    const pages = { tall: await page(512, 724), wide: await page(512, 288) };
    const fake = { on: true, asked: [] };
    const ds = require('http').createServer(async (req, res) => {
      if (req.method === 'GET' && pages[req.url.slice(1)]) { res.writeHead(200); return res.end(pages[req.url.slice(1)]); }
      let body = '';
      for await (const c of req) body += c;
      if (req.url.startsWith('/converter')) {
        const title = JSON.parse(Buffer.from(JSON.parse(body).token.split('.')[1], 'base64url')).title;
        fake.asked.push(title);
        if (!fake.on) { res.writeHead(502); return res.end(); }
        res.writeHead(200, { 'content-type': 'application/json' });
        return res.end(JSON.stringify(title.startsWith('gesperrt') ? { error: -5 }
          : { endConvert: true, fileUrl: `http://office.invalid/${title.endsWith('.pptx') ? 'wide' : 'tall'}` }));
      }
      res.writeHead(200);
      res.end('true');
    });
    await new Promise(r => ds.listen(0, '127.0.0.1', r));
    const env = { ...bench(), DOCUMENT_SERVER_ADDRESS: 'http://office.invalid', INTERNAL_ADDRESS: 'http://kriterion.invalid',
      DOCUMENT_SERVER_INTERNAL_ADDRESS: `http://127.0.0.1:${ds.address().port}`, DOCUMENT_SERVER_SECRET: 'x'.repeat(40) };
    await start(env);
    await ask('PUT', '/api/settings', { documentServer: true });
    const id = (await ask('POST', '/api/items', { title: 'Seiten' })).content.id;
    const row = (name) => inDb(d => d.prepare(`SELECT t.thumb, a.id FROM attachments a JOIN attachment_thumbs t ON t.attachment_id = a.id
      WHERE a.filename = ?`).get(name));
    await H.sendFiles(B.base, cookie, id, ['brief.docx', 'handbuch.pdf', 'folien.pptx', 'gesperrt.docx', 'werte.csv'].map(name => ({ name, content: 'PK ' + name })), null);
    await soon(() => ['brief.docx', 'handbuch.pdf', 'folien.pptx', 'gesperrt.docx', 'werte.csv'].every(row));
    const look = async (name) => {
      const { data, info } = await sharp(row(name).thumb).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const at = (x, y) => { const k = (y * info.width + x) * 3; return data[k] > 180 && data[k + 2] < 90 ? 'rot' : data[k + 2] > 180 && data[k] < 90 ? 'blau' : 'weiß'; };
      return [info.width, info.height, at(10, 10), at(info.width - 10, info.height - 10)].join(' ');
    };
    const letter = await look('brief.docx'), slides = await look('folien.pptx');
    check('Hochkant steht der Seitenkopf oben, unten faellt der Rest weg', letter === '512 512 rot weiß' && await look('handbuch.pdf') === letter, letter);
    check('Eine Folie ist ganz im Bild, auch in der Kachel', slides === '512 288 rot blau' &&
      /\.apic img\.adoc \{ object-fit: contain; \}/.test(css), slides);

    group('Vorschaubilder von Dokumenten: der Bestand wird einmal erneuert');
    const old = await sharp({ create: { width: 90, height: 90, channels: 3, background: '#00ff00' } }).webp().toBuffer();
    const names = ['brief.docx', 'handbuch.pdf', 'folien.pptx', 'gesperrt.docx', 'werte.csv'];
    const mark = () => inDb(d => d.prepare("SELECT value FROM settings WHERE key = 'documentTilesOld'").get()?.value);
    const fresh = () => names.filter(n => !row(n)?.thumb?.equals(old));
    check('Neue Bilder stehen nicht zum Erneuern an', mark() === '[]', String(mark()));
    inDb(d => {
      d.prepare('UPDATE attachment_thumbs SET thumb = ?').run(old);
      d.prepare("DELETE FROM settings WHERE key = 'documentTilesOld'").run();
    });
    fake.on = false;
    fake.asked.length = 0;
    await start(env);
    const pending = () => { const ids = JSON.parse(mark() || '[]'); return names.filter(n => ids.includes(row(n)?.id)); };
    await soon(() => names.slice(0, 4).every(n => fake.asked.includes(n)) && equal(fresh(), ['werte.csv']));
    const kept = fresh();
    check('Ohne erreichbaren Document Server bleiben die alten; Text rechnet Kriterion selbst neu',
      equal(kept, ['werte.csv']) && equal(pending(), names.slice(0, 4)), `${kept} · ${pending()}`);
    fake.on = true;
    await start(env);
    await soon(() => mark() === '[]');
    check('Mit ihm werden sie ersetzt; lehnt er eine Datei ab, bleibt ihr altes Bild',
      equal(fresh(), names.filter(n => n !== 'gesperrt.docx')) && await look('brief.docx') === letter, `${fresh()} ${mark()}`);
    fake.asked.length = 0;
    await start(env);
    await wait(300);
    check('Danach nicht noch einmal', fake.asked.length === 0 && mark() === '[]', fake.asked.join());
    await new Promise(r => { ds.closeAllConnections?.(); ds.close(r); });
  }

  group('Vollbild: ein Bild, das der Browser nicht lesen kann');
  {
    const shot = (id, name) => file(id, name, 'image', { mime_type: 'image/jpeg' });
    const { w, shut } = await entry({ files: [shot(90, 'defekt.jpg'), shot(91, 'scan.bmp')] });
    tileNamed(w, 'defekt.jpg').querySelector('.aface').click();
    await until(w, (x) => !!x.document.querySelector('.lightbox'), 1000, 'das Vollbild').catch(() => {});
    const box = w.document.querySelector('.lightbox'), img = box.querySelector('.lb-stage img'), said = box.querySelector('.lb-unplayable');
    img.dispatchEvent(new w.Event('error'));
    check('Statt der leeren Buehne ein Satz mit „Herunterladen“, ohne Zoomknopf',
      !said.hidden && said.querySelector('p').textContent === 'Dieses Bild kann der Browser nicht anzeigen' && img.hidden &&
      !said.querySelector('a').hidden && said.querySelector('a').getAttribute('href') === '/api/attachments/90/raw' &&
      said.querySelector('.lb-why').hidden && box.querySelector('.zoom').hidden, said.outerHTML);
    const strip = [...box.querySelectorAll('.lb-thumb')], at = strip.findIndex(b => b.classList.contains('on'));
    strip[at + 1]?.querySelector('img')?.dispatchEvent(new w.Event('error'));
    check('Im Streifen steht die Endung statt des kaputten Bildsymbols',
      !strip[at + 1]?.querySelector('img') && strip[at + 1]?.querySelector('.lb-ext')?.textContent === 'BMP', strip[at + 1]?.innerHTML);
    strip[at + 1]?.click();
    check('Das naechste Bild zeigt sich wieder ohne den Satz', said.hidden && !img.hidden && /attachments\/91\//.test(img.getAttribute('src')),
      img.getAttribute('src'));
    check('In drei Sprachen', [DE, EN, TR].every(L => L['entry.imageUnreadable']), 'entry.imageUnreadable');
    await shut();
  }

  group('Document Server: der Browser erreicht ihn nicht');
  {
    const sentence = 'Der Browser erreicht den Document Server nicht unter office.invalid.';
    const API = 'http://office.invalid/web-apps/apps/api/documents/api.js';
    const routes = (u) => (u.startsWith('/api/attachments/95/office') ? reply({ script: API, host: 'office.invalid', config: { editorConfig: { mode: 'view' } } }) : null);
    const files = [file(95, 'plan.xlsx', 'office')];
    const lose = async (w, times = 1) => {
      const script = () => w.document.querySelector(`head script[src="${API}"]`);
      await until(w, () => !!script(), 1500, 'das Skript').catch(() => {});
      script()?.dispatchEvent(new w.Event('error'));
      await wait(20);
    };
    {
      const { w, shut } = await entry({ files, routes });
      tileNamed(w, 'plan.xlsx').querySelector('.aface').click();
      await lose(w);
      const said = w.document.querySelector('#atts .apreview')?.textContent || '';
      check('Vorschau: ein eigener Satz mit der Adresse statt „kann die Datei nicht anzeigen“, ohne Fußzeile',
        said.includes(sentence) && !said.includes(DE['entry.officeFailed']) && !said.includes('Angezeigt vom'), said);
      await shut();
    }
    {
      const { w, shut } = await entry({ files, routes });
      let onError = null;
      w.location.hash = '#/item/1/file/95';
      await until(w, (x) => !!x.document.querySelector('.fileview'), 1500, 'die Ansicht').catch(() => {});
      await lose(w);
      const doc = () => w.document.querySelector('.fileview-doc')?.textContent, foot = () => w.document.querySelector('.fileview .aoffice-hint');
      check('Eigene Ansicht ebenso; die Fußzeile ist weg', doc()?.includes(sentence) && foot()?.hidden === true, `${doc()} ${foot()?.outerHTML}`);
      w.DocsAPI = { DocEditor: function (id, c) { onError = c.events.onError; this.destroyEditor = () => {}; } };
      w.location.hash = '#/item/1';
      await until(w, (x) => !!x.document.querySelector('#atts .atile') && openRequests(x) === 0, 1500, 'der Eintrag').catch(() => {});
      w.location.hash = '#/item/1/file/95';
      await until(w, () => !!onError, 1500, 'der Editor').catch(() => {});
      onError?.({ data: { errorCode: -1 } });
      check('Lehnt der Document Server die Datei ab, bleibt der bisherige Satz', doc()?.includes(DE['entry.officeFailed']) && foot()?.hidden === true, doc());
      await shut();
    }
    const card = async (extra, load) => {
      const m = buildDom(JSDOM, { documentServer: { rows: [], secret: true, setup: null, on: true },
        documentServerCheck: { key: 'server.docReady', values: { address: 'http://kriterion.invalid' }, ...extra } });
      const w = m.w;
      await until(w, (x) => x.document.getElementById('count') && openRequests(x) === 0, 2000, 'die Uebersicht').catch(() => {});
      await sysSection(w, 'installation');
      if (load) await load(w);
      await until(w, (x) => !!x.document.querySelector('#doc-check .ok-box, #doc-check .warn-box'), 1500, 'die Pruefung').catch(() => {});
      const box = w.document.querySelector('#doc-check > div');
      const out = [box?.className, box?.textContent, w.document.getElementById('doc-check-b').disabled,
        w.document.body.textContent.includes('Jede Office-Datei und jedes PDF geht an den Document Server und liegt danach ganz oder teilweise unverschlüsselt in seinem Zwischenspeicher, auch wenn niemand sie öffnet.')];
      w.close();
      return out;
    };
    const route = { script: API, host: 'office.invalid' };
    const dead = await card(route, lose);
    const fine = await card(route, async (w) => {
      await until(w, () => !!w.document.querySelector(`head script[src="${API}"]`), 1500, 'das Skript').catch(() => {});
      w.DocsAPI = {};
      w.document.querySelector(`head script[src="${API}"]`)?.dispatchEvent(new w.Event('load'));
      await wait(20);
    });
    check('„Verbindung prüfen“ laedt api.js auch im Browser und nennt bei Misserfolg die Adresse',
      equal(dead.slice(0, 3), ['warn-box', sentence, false]) &&
      equal(fine.slice(0, 3), ['ok-box', deText('server.docReady', { address: 'http://kriterion.invalid' }), false]), JSON.stringify([dead, fine]));
    check('Die Karte sagt, dass jede Office-Datei und jedes PDF an den Document Server geht', dead[3], 'card.documentsHintMore');
    check('Der Server nennt dem Browser die Adresse von api.js',
      /res\.json\(\{ \.\.\.await docserver\.check\(\), script: docserver\.apiScript\(\), host: docserver\.scriptHost\(\) \}/.test(read('server.js')), 'Route');
  }

  if (B) await B.stop();
  fs.rmSync(root, { recursive: true, force: true });
}

module.exports = run;
if (require.main === module) H.standalone(run, __filename);
