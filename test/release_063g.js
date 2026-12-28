/* Kriterion — Pruefstand: Uebersicht, Dialoge, Tastatur. */
const H = require('./frame.js');
const D = require('./dom.js');
const { buildDom, until, openRequests } = D;

async function run() {
  const { fs, os, path, __dirname, group, check, equal } = H;
  await H.mainServerReady();
  let JSDOM = null;
  try { ({ JSDOM } = require('jsdom')); } catch { JSDOM = null; }
  if (!JSDOM) { check('jsdom ist installiert', false, 'npm install'); return; }
  const read = (name) => fs.readFileSync(path.join(__dirname, ...name.split('/')), 'utf8');
  const app = read('public/app.js');
  const css = read('public/style.css');
  const [DE, EN, TR] = ['de', 'en', 'tr'].map(l => JSON.parse(read(`public/languages/${l}.json`)));
  const listReady = (x) => !!x.document.getElementById('count') && openRequests(x) === 0;
  const entryReady = (x) => !!x.document.querySelector('.block[data-block="kommentare"]') && openRequests(x) === 0;

  /* ---- Suche mit mehreren Woertern ---- */
  group('Suche: jedes Wort muss vorkommen');
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kriterion-063g-'));
    // Schreibt je Abfrage der Volltextsuche auf, wie viele Eintraege sie liefert.
    const probe = path.join(dir, 'probe.js'), sums = path.join(dir, 'probe.txt');
    fs.writeFileSync(sums, '');
    fs.writeFileSync(probe, `const Database = require('module').createRequire(process.cwd() + '/')('better-sqlite3-multiple-ciphers');
      const statement = Object.getPrototypeOf(new Database(':memory:').prepare('SELECT 1')), { all } = statement;
      statement.all = function (...values) {
        const rows = all.apply(this, values);
        if (/ AS f_description/.test(this.source)) require('fs').appendFileSync(${JSON.stringify(sums)}, rows.length + ' ');
        return rows;
      };`);
    const R = H.startFurtherServer(dir, { NODE_OPTIONS: `--require ${probe}` }, 7340);
    await R.ready;
    await R.call('POST', '/api/setup', { user: 'eigen', password: 'eigen-langes-wort-63' });
    const make = async (title, description = '') => (await R.call('POST', '/api/items', { title, description })).content.id;
    const drill = await make('Akku-Bohrschrauber 18 V', 'Mit Koffer und Ladegerät');
    const saw = await make('Stichsäge 750 W', 'Volt: 18, dazu ein Vorsatz');
    const kettle = await make('Wasserkocher', 'Der Akku fehlt. 100 % Edelstahl, Typ C_4');
    await R.call('POST', `/api/items/${saw}/tags`, { name: 'Bosch' });
    await R.call('POST', `/api/items/${saw}/links`, { url: 'https://beispiel.de/blaetter' });
    const find = async (q) => (await R.call('GET', `/api/items?q=${encodeURIComponent(q)}`)).content || [];
    const table = [
      ['akku bohrschrauber', [drill]], ['bohrschrauber akku', [drill]], ['BOHR  koffer', [drill]],
      ['bosch stichsäge', [saw]], ['bosch blaetter vorsatz', [saw]], ['akku', [drill, kettle]], ['akku stichsäge', []],
      ['18 v', [drill]], ['akku 18 v', [drill]], ['v', [drill, saw]],
      ['"akku bohrschrauber"', []], ['„Koffer und Lade“', [drill]], ['“der akku” edelstahl', [kettle]],
      ['"koffer und', [drill]], ['100 %', [kettle]], ['1_0', []], ['c_4', [kettle]], ['%', [kettle]],
      ['""', [drill, saw, kettle]], ['   ', [drill, saw, kettle]]
    ];
    const bad = [];
    for (const [q, want] of table) {
      const got = (await find(q)).map(i => i.id).sort((a, b) => a - b);
      if (!equal(got, [...want].sort((a, b) => a - b))) bad.push(`${q}: ${got} statt ${want}`);
    }
    check('Tabelle: Reihenfolge egal, auch ueber mehrere Felder; „18 v“ und Anfuehrungszeichen als Folge; % und _ woertlich',
      bad.length === 0, bad.join(' · '));
    const at = async (q, id) => (await find(q)).find(i => i.id === id)?.foundAt;
    const [one, two, both] = [await at('bohrschrauber ladegerät', drill), await at('bosch blaetter', saw), await at('akku bohrschrauber', drill)];
    check('Die Fundzeile zeigt das erste Wort, das nicht im Titel steht, sonst wie bei einem Wort; die Zahl zaehlt die uebrigen Quellen',
      one?.source === 'description' && one.text.includes('Ladegerät') && one.others === 1 &&
      two?.source === 'tag' && two.text === 'Bosch' && two.others === 1 && both?.source === 'title' && both.others === 0,
      JSON.stringify([one, two, both]));

    const d = buildDom(JSDOM, {});
    await until(d.w, listReady, 3000, 'die Uebersicht').catch(() => {});
    const marked = (text, term) => d.w.splitAtTerm(text, term).map(p => (p.matched ? `[${p.text}]` : p.text)).join('');
    const got = [marked('Akku-Bohrschrauber 18 V', 'bohrschrauber akku'), marked('Vorrat 18 V', '18 v'),
      marked('Akku und Bohrer', '„akku und“'), marked('Akku, Akkus', 'akku akkus'), marked('Text', '"')];
    check('Jedes Wort ist hervorgehoben, „18 v“ und die Folge in Anfuehrungszeichen als ein Stueck',
      equal(got, ['[Akku]-[Bohrschrauber] 18 V', 'Vorrat [18 V]', '[Akku und] Bohrer', '[Akku], [Akkus]', 'Text']), got.join(' | '));
    const words = (src) => new Function('searchFold', `${src.match(/^const SEARCH_WORDS_MAX = [\s\S]*?(?=^function )/m)?.[0]}
      ${src.match(/^function searchWords\([\s\S]*?^\}/m)?.[0]}; return searchWords;`)((s) => String(s).toLowerCase());
    const samples = ['a b c', 'v 18 akku', 'akku v 18', '"x y" z', '27" monitor', '"a"b c d', '„ab cd', ' ', 'Typ C Kabel'];
    const parts = samples.map(s => JSON.stringify(words(read('server.js'))(s)));
    check('Browser und Server zerlegen gleich',
      equal(parts, samples.map(s => JSON.stringify(words(app)(s)))) &&
      equal(parts, ['["a b c"]', '["v 18","akku"]', '["akku v","18"]', '["x y","z"]', '["27\\"","monitor"]', '["\\"a\\"b c d"]',
        '["ab cd"]', '[]', '["typ c","kabel"]']), parts.join(' '));

    fs.writeFileSync(sums, '');
    await find('bohrschrauber akku');
    const counts = fs.readFileSync(sums, 'utf8');
    check('Ab dem zweiten Wort fragt die Suche nur noch die uebrigen Eintraege ab', counts === '1 1 ', counts);

    // Ein eingefuegter Absatz: gesucht und hervorgehoben werden die ersten zehn verschiedenen Woerter.
    const ten = 'eins zwei drei vier fuenf sechs sieben acht neun zehn';
    const text = await make('Absatz', `${ten} elf`);
    await make('Neun davon', ten.replace('zehn', 'elf'));
    const long = `eins zwei ${ten} elf zwoelf`;
    const cut = marked(`${ten} elf zwoelf`, long);
    check('Es zaehlen die ersten zehn verschiedenen Woerter, in der Suche wie in der Hervorhebung',
      equal((await find(long)).map(i => i.id), [text]) && cut === `${ten.replace(/\S+/g, '[$&]')} elf zwoelf` &&
      [app, read('server.js')].every(src => words(src)(long).length === 10), `${(await find(long)).length} Treffer · ${cut}`);
    d.w.close();
    await R.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  /* ---- Dialoge ---- */
  const key = (w, el, k, more = {}) => {
    const e = new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...more });
    el.dispatchEvent(e);
    return e;
  };
  const top = (w) => [...w.document.querySelectorAll('body > .backdrop')].pop() || null;
  const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));

  group('Ansicht speichern: Enter oeffnet die Rueckfrage und bestaetigt sie nicht');
  {
    const d = buildDom(JSDOM, { settings: { filters: null, views: [{ name: 'Alt', filters: {}, q: '' }] } });
    const w = d.w;
    await until(w, listReady, 3000, 'die Uebersicht').catch(() => {});
    const puts = () => d.sent.filter(r => r.method === 'PUT' && r.body?.views);
    w.document.getElementById('view-save').click();
    const field = top(w).querySelector('#nb-name');
    const empty = key(w, field, 'Enter');
    await tick(5);
    check('Ohne Namen steht „Name fehlt“ am Feld, der Dialog bleibt offen',
      field.isConnected && field.closest('.field').querySelector('.field-err')?.textContent === DE['dialog.viewNameMissing'] &&
      [EN, TR].every(L => L['dialog.viewNameMissing']) && !puts().length, field.closest('.field')?.textContent);
    field.value = 'alt';
    const enter = key(w, field, 'Enter');
    await until(w, (x) => top(x) && !top(x).contains(field), 2000, 'die Rueckfrage').catch(() => {});
    check('Vorhandener Name: der Tastendruck endet im Feld und loest den Knopf der Rueckfrage nicht aus',
      empty.defaultPrevented && enter.defaultPrevented && top(w)?.querySelector('h2')?.textContent === DE['list.replaceViewAsk'].replace('{name}', 'Alt') &&
      w.document.activeElement === top(w).querySelector('[data-yes]') && !puts().length, `${enter.defaultPrevented} ${top(w)?.textContent.trim().slice(0, 60)}`);
    top(w)?.querySelector('[data-yes]')?.click();
    await until(w, () => puts().length === 1, 2000, 'das Speichern').catch(() => {});
    check('Erst die Bestaetigung ersetzt die Ansicht', puts().length === 1 && puts()[0].body.views.length === 1, String(puts().length));
    w.close();
  }

  group('Dialoge: Rolle, Name, Fokus');
  {
    const d = buildDom(JSDOM, { hash: '#/item/1', entryMine: true,
      settings: { filters: null, userCount: 2, isAdmin: true, isOwner: true } });
    const w = d.w, doc = w.document;
    await until(w, entryReady, 4000, 'der Eintrag').catch(() => {});
    w.toast('Meldung', true);
    const opener = doc.getElementById('sys');
    const keys = new Set(), add = doc.addEventListener, remove = doc.removeEventListener;
    doc.addEventListener = function (type, fn, how) { if (type === 'keydown' && how === true) keys.add(fn); return add.call(this, type, fn, how); };
    doc.removeEventListener = function (type, fn, how) { keys.delete(fn); return remove.call(this, type, fn, how); };
    const state = (bd) => {
      const m = bd?.querySelector('.modal');
      return { role: m?.getAttribute('role'), modal: m?.getAttribute('aria-modal'), named: !!m && m.getAttribute('aria-label') === m.querySelector('h2')?.textContent,
        behind: doc.getElementById('app').hasAttribute('inert') && doc.getElementById('version').hasAttribute('inert'),
        free: !bd?.hasAttribute('inert') && !doc.querySelector('.toast')?.hasAttribute('inert'), focus: !!bd?.contains(doc.activeElement) };
    };
    const good = (s) => s.role === 'dialog' && s.modal === 'true' && s.named && s.behind && s.free && s.focus;
    const bad = [];
    const probe = async (name, open, from = opener) => {
      from.focus();
      open(from);
      await until(w, (x) => top(x) && openRequests(x) === 0, 2000, name).catch(() => {});
      await tick(5);
      const s = state(top(w));
      key(w, doc.activeElement, 'Escape');
      await tick(5);
      const back = !top(w) && doc.activeElement === from && !doc.getElementById('app').hasAttribute('inert');
      if (!good(s) || !back) bad.push(`${name}: ${JSON.stringify(s)} zurueck ${back}`);
      while (top(w)) top(w).remove();
      await tick(5);
    };
    await probe('Rueckfrage', () => { w.confirmBox('Titel', 'Text', 'Ja', 'danger'); });
    await probe('Eintrag anlegen', () => w.openCreate());
    await probe('Benutzer loeschen', () => { w.userDeleteDialog('bert', 2, { entries: 1, comments: 2 }); });
    await probe('Neuigkeiten', () => w.showBellPanel());
    await probe('Rechenweg', (b) => b.click(), doc.getElementById('weight-open'));
    await probe('Wer?', (b) => b.click(), doc.getElementById('rwho'));
    await probe('Mailzugang', () => { w.mailDialog({ providerList: [], provider: '', hintAlways: '' }); });
    await D.sysSection(w, 'users');
    await until(w, (x) => !!x.document.getElementById('deleted-users'), 2000, 'die Karte der Benutzer').catch(() => {});
    await probe('Geloeschte Benutzer', (b) => b.click(), doc.getElementById('deleted-users'));
    check('Rolle, Name und Fokus im Dialog, die Seite dahinter gesperrt, Meldungen frei; Escape gibt den Fokus zurueck',
      bad.length === 0, bad.join(' · '));

    check('Kein geschlossener Dialog hoert noch auf Tasten', keys.size === 0, String(keys.size));

    w.confirmBox('Aussen', 'Text', 'Ja', 'accent');
    await tick(5);
    const outer = top(w);
    w.confirmBox('Innen', 'Text', 'Ja', 'danger');
    await tick(5);
    const nested = [outer.hasAttribute('inert'), good(state(top(w)))];
    key(w, doc.activeElement, 'Escape');
    await tick(5);
    check('Verschachtelt: nur der oberste ist frei; danach wieder der aeussere, mit dem Fokus auf seinem Knopf',
      nested.every(Boolean) && top(w) === outer && !outer.hasAttribute('inert') && doc.getElementById('app').hasAttribute('inert') &&
      doc.activeElement === outer.querySelector('[data-yes]'), `${nested} ${doc.activeElement.outerHTML.slice(0, 80)}`);
    top(w).remove();
    await tick(5);
    check('Auch ein Dialog, der ohne openModal() entfernt wird, hinterlaesst keine Sperre',
      !top(w) && !doc.querySelector('[inert]'), doc.querySelector('[inert]')?.outerHTML.slice(0, 80));
    w.confirmBox('Aussen', 'Text', 'Ja', 'accent');
    await tick(5);
    w.showLogin('');
    check('Die Anmeldeseite raeumt den Dialog ab und ist nicht gesperrt',
      !top(w) && !doc.getElementById('app').hasAttribute('inert') && doc.activeElement === doc.getElementById('lu'), doc.getElementById('app').outerHTML.slice(0, 80));
    const own = (app.match(/className = 'backdrop'/g) || []).length;
    check('Nur openModal() baut einen Dialog, dazu „Import läuft“', own === 2, `${own} Stellen`);
    w.close();
  }

  /* ---- Maus ---- */
  const pointer = (w, type, target, x, y, more = {}) => {
    const e = new w.Event(type, { bubbles: true, cancelable: true });
    for (const [k, v] of Object.entries({ pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, clientX: x, clientY: y, ...more }))
      Object.defineProperty(e, k, { value: v });
    target.dispatchEvent(e);
  };

  group('Maus: nur die linke Taste oeffnet, sortiert und schiebt');
  {
    const d = buildDom(JSDOM, { hash: '#/item/1', entryMine: true, settings: { filters: null } });
    const w = d.w, doc = w.document;
    await until(w, entryReady, 4000, 'der Eintrag').catch(() => {});
    const opened = [];
    w.open = (u) => { opened.push(u); };
    const rows = [...doc.querySelectorAll('#links .lrow')];
    const press = (el, button) => { pointer(w, 'pointerdown', el, 0, 0, { button }); pointer(w, 'pointerup', doc, 0, 0, { button }); };
    press(rows[0], 2); press(rows[0], 1);
    doc.elementFromPoint = () => rows[1];
    pointer(w, 'pointerdown', rows[0], 0, 0, { button: 2, buttons: 2 });
    pointer(w, 'pointermove', doc, 0, 40, { button: -1, buttons: 2 });
    pointer(w, 'pointerup', doc, 0, 40, { button: 2 });
    await tick(5);
    const other = [opened.length, d.sent.some(r => /link-order/.test(r.url)), rows[0].className];
    press(rows[0], 0);
    check('Rechte und mittlere Taste oeffnen und sortieren nicht, die linke oeffnet',
      other[0] === 0 && !other[1] && !/dragging/.test(other[2]) && opened.length === 1, JSON.stringify([other, opened]));

    const link = rows[0].querySelector('a'), search = rows.find(r => r.classList.contains('search'));
    const safe = (a) => a.target === '_blank' && a.rel === 'noopener noreferrer' && a.getAttribute('draggable') === 'false';
    const names = [...(search?.querySelectorAll('a.sname') || [])];
    check('Adresse, Suchtext und jeder Anbieter sind Links mit Ziel in neuem Tab; die Zeile hat genau einen Link',
      !!link && safe(link) && /^https?:/.test(link.getAttribute('href')) && link.contains(rows[0].querySelector('.dom')) &&
      rows[0].querySelectorAll('a').length === 1 && names.length === search?.querySelectorAll('.sname').length && names.length > 1 &&
      names.every(a => safe(a) && /^https?:/.test(a.getAttribute('href'))) &&
      search.querySelector('a:not(.sname)')?.getAttribute('href') === names[0].getAttribute('href'),
      rows[0].innerHTML.slice(0, 300));
    opened.length = 0;
    if (link) press(link, 0);
    names.forEach(a => press(a, 0));
    check('Auf dem Link selbst greift nur der Browser, auch beim Halten am Telefon', !!link && opened.length === 0, opened.join(' '));
    w.close();

    const r = buildDom(JSDOM, { hash: '#/item/1', entryMine: false, settings: { filters: null, userCount: 2, isAdmin: false } });
    await until(r.w, entryReady, 4000, 'der Eintrag eines anderen').catch(() => {});
    const seen = [];
    r.w.open = (u) => { seen.push(u); };
    const row = r.w.document.querySelector('#links .lrow');
    r.w.document.addEventListener('click', (e) => e.preventDefault());
    row.querySelector('a')?.click();
    const viaLink = seen.length;
    row.querySelector('.lnum').click();
    check('Ohne Bearbeitungsrecht oeffnet ein Klick auf den Link nicht zusaetzlich die Zeile',
      !row.querySelector('.grip') && viaLink === 0 && seen.length === 1, JSON.stringify([viaLink, seen]));
    r.w.close();
  }
  {
    const items = Array.from({ length: 8 }, (x, i) => ({
      id: i + 1, title: 'Stück ' + (i + 1), rejected: false, tested: true, favorite: false, category: null, tags: [],
      mainPhoto: null, photoCount: 0, linkCount: 0, avgRating: 3, testCount: 1, testAvg: 4, testLast: 4,
      updated_at: '2026-08-01 10:00:00', testDays: [{ id: i, day: `202${3 + (i % 3)}-0${1 + (i % 9)}-15`, rating: (i % 5) + 1 }] }));
    const { w } = buildDom(JSDOM, { overviewItems: items });
    await until(w, (x) => !!x.document.querySelector('#timeline .timeline') && openRequests(x) === 0, 3000, 'die Zeitleiste').catch(() => {});
    w.HTMLElement.prototype.getBoundingClientRect = () => ({ left: 0, top: 0, right: 300, bottom: 60, width: 300, height: 60 });
    w.eval('TIMELINE_SPAN = 120');
    w.setTimelineActive(true);
    const box = w.document.getElementById('timeline');
    const field = () => box.querySelector('.timeline-field'), end = () => w.eval('tl.end');
    const drag = (x, more) => { for (let k = 1; k <= 4; k++) pointer(w, 'pointermove', box, x + k * 20, 30, { button: -1, ...more }); };
    pointer(w, 'pointerdown', field(), 100, 30, { button: 2, buttons: 2 });
    drag(100, { buttons: 2 });
    pointer(w, 'pointerup', box, 180, 30, { button: 2 });
    const right = end();
    pointer(w, 'pointerdown', field(), 100, 30);
    drag(100);
    const left = end();
    drag(180, { buttons: 0 });
    check('Die Zeitleiste schiebt nur mit der linken Taste und nach dem Loslassen ausserhalb nicht weiter',
      right === null && left !== null && end() === left, JSON.stringify([right, left, end()]));
    w.close();
  }


  /* ---- Uebersicht ---- */
  const many = (n, more = () => ({})) => Array.from({ length: n }, (x, i) => ({
    id: i + 1, title: 'Stück ' + (i + 1), rejected: false, tested: i % 2 === 0, favorite: false, category: i % 2 ? { id: 21, name: 'Werkzeug' } : null,
    tags: [], mainPhoto: null, photoCount: 0, linkCount: 0, avgRating: 3, testCount: 0, testAvg: null, testLast: null,
    updated_at: '2026-08-01 10:00:00', testDays: [], openTasks: 0, ...more(i) }));
  /* Antworten auf /api/items; `hold` haelt die Suche an, bis sie gerufen wird. */
  const searchAnswers = (w, hits) => {
    const old = w.fetch, held = [];
    const box = { fail: false, hold: false, release: () => held.splice(0).forEach(f => f()), asked: 0 };
    w.fetch = async (url, opts) => {
      if (!String(url).startsWith('/api/items?q=')) return old(url, opts);
      box.asked++;
      if (box.hold) await new Promise(r => held.push(r));
      if (box.fail) throw new Error('weg');
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => hits };
    };
    return box;
  };

  group('Suche: die Liste bleibt stehen, bis das Ergebnis da ist');
  {
    const all = many(6);
    const d = buildDom(JSDOM, { overviewItems: all, settings: { filters: null } });
    const w = d.w, doc = w.document;
    await until(w, listReady, 3000, 'die Uebersicht').catch(() => {});
    const server = searchAnswers(w, all.slice(0, 2));
    const cards = () => doc.querySelectorAll('#body .card').length;
    let builds = 0;
    new w.MutationObserver(r => r.forEach(m => m.addedNodes.forEach(n => { if (n.classList?.contains('grid')) builds++; })))
      .observe(doc.getElementById('body'), { childList: true });
    const grid = doc.querySelector('#body .grid');
    server.hold = true;
    w.eval("state.search = 'eins'; runSearch()");
    await tick(5);
    const waiting = [doc.querySelector('#body .grid') === grid, grid.classList.contains('searching'), cards(), builds,
      doc.getElementById('count').textContent.includes(DE['list.searchingShort'])];
    server.hold = false; server.release();
    await until(w, () => cards() === 2, 2000, 'das Ergebnis').catch(() => {});
    check('Waehrend der Suche steht dieselbe Liste gedaempft da; ein Neuaufbau je Suche',
      waiting[0] && waiting[1] && waiting[2] === 6 && waiting[3] === 0 && waiting[4] && builds === 1 && cards() === 2,
      JSON.stringify([waiting, builds, cards()]));
    check('Neue Karten blenden sich nicht ein', !/animation/.test((css.match(/^\.card \{[^}]*\}/m) || ['animation'])[0]), 'animation an .card');

    server.fail = true;
    w.eval("state.search = 'zwei'; runSearch()");
    const row = () => doc.querySelector('#body .search-failed');
    await until(w, row, 2000, 'der Suchfehler').catch(() => {});
    const failed = [row()?.textContent.includes(DE['list.searchOffline']), row() === doc.getElementById('body').firstElementChild, cards(),
      doc.getElementById('count').textContent.includes(DE['list.searchOffline'])];
    server.fail = false;
    row()?.querySelector('button')?.click();
    await until(w, () => !row(), 2000, 'der zweite Versuch').catch(() => {});
    await tick(20);
    check('Ein Suchfehler steht als eigene Zeile ueber der Liste, „Noch einmal versuchen“ sucht erneut',
      failed[0] && failed[1] && failed[2] === 2 && !failed[3] && !row() && cards() === 2, JSON.stringify(failed));
    w.close();
  }
  {
    const all = many(6);
    const d = buildDom(JSDOM, { overviewItems: all, settings: { filters: null } });
    const w = d.w, doc = w.document;
    await until(w, listReady, 3000, 'die Uebersicht').catch(() => {});
    const server = searchAnswers(w, all.slice(0, 2));
    const shown = [];
    const look = new w.MutationObserver(() => { const n = doc.querySelectorAll('#body .card').length; if (n && shown.at(-1) !== n) shown.push(n); });
    const back = async (term) => {
      doc.getElementById('app').innerHTML = '';
      look.observe(doc.getElementById('app'), { childList: true, subtree: true });
      shown.length = 0; server.asked = 0;
      w.eval(`state.search = ${JSON.stringify(term)}; renderList()`);
      await until(w, (x) => !!x.document.querySelector('#body > *') && openRequests(x) === 0, 3000, 'die Uebersicht').catch(() => {});
      await tick(20);
      return [shown.join(), server.asked, doc.getElementById('q')?.value];
    };
    const hit = await back('eins');
    check('Zurueck aus einem Treffer erscheint gleich das Ergebnis, nicht erst der ganze Bestand',
      JSON.stringify(hit) === JSON.stringify(['2', 1, 'eins']) && doc.getElementById('count').textContent.startsWith('6 '), JSON.stringify(hit));
    server.fail = true;
    const broken = await back('eins');
    check('Ist die Suche nicht erreichbar, steht der Bestand mit der Fehlerzeile da',
      broken[0] === '6' && !!doc.querySelector('#body .search-failed'), JSON.stringify(broken));
    w.close();
  }

  group('Filterleiste: Rollstand und Fokus bleiben beim Neuzeichnen');
  {
    const d = buildDom(JSDOM, { overviewItems: many(6), settings: { filters: null, views: [{ name: 'Alt', filters: {}, q: '' }] } });
    const w = d.w, doc = w.document;
    await until(w, listReady, 3000, 'die Uebersicht').catch(() => {});
    const rows = () => [...doc.querySelectorAll('#filters .frow .pills:not(.cloud)')];
    rows().forEach((r, i) => { r.scrollLeft = 10 * (i + 1); });
    const before = rows().map(r => r.scrollLeft);
    const pill = (text) => [...doc.querySelectorAll('#filters button.pill')].find(b => b.textContent.startsWith(text));
    pill('Werkzeug').click();
    check('Jede waagrechte Reihe behaelt ihren Rollstand', before.length >= 4 && before.every(Boolean) &&
      JSON.stringify(rows().map(r => r.scrollLeft)) === JSON.stringify(before), `${before} → ${rows().map(r => r.scrollLeft)}`);
    const lost = [];
    for (const [name, get] of [['Kategorie', () => pill('Werkzeug')], ['Getestet', () => doc.querySelector('#f-tested .pill')],
      ['Favoriten', () => doc.getElementById('f-fav')], ['Ansicht', () => pill('Alt')]]) {
      get().focus(); get().click();
      if (doc.activeElement !== get()) lost.push(`${name}: ${doc.activeElement.outerHTML.slice(0, 60)}`);
    }
    const sort = doc.getElementById('f-sort');
    sort.focus(); sort.value = 'title'; sort.onchange();
    if (doc.activeElement !== doc.getElementById('f-sort') || sort.isConnected) lost.push('Sortieren');
    doc.getElementById('q').focus();
    w.drawFilters();
    if (doc.activeElement !== doc.getElementById('q')) lost.push('Suchfeld');
    check('Der Fokus bleibt nach Filterklick, Sortieren und Ansicht auf demselben Bedienelement', lost.length === 0, lost.join(' · '));
    w.close();
  }

  group('Keine Treffer: Filter zuruecksetzen');
  {
    const d = buildDom(JSDOM, { overviewItems: many(4), settings: { filters: { favorite: true, sort: 'title_asc' } } });
    const w = d.w, doc = w.document;
    await until(w, listReady, 3000, 'die Uebersicht').catch(() => {});
    const button = doc.querySelector('#body .empty button');
    const text = button?.textContent;
    button?.click();
    const after = [doc.querySelectorAll('#body .card').length, w.eval('state.filters.sort')];
    w.eval("state.items = []; drawBody()");
    check('Mit aktiven Filtern steht der Knopf da und setzt sie zurueck, die Sortierung bleibt; ohne Filter steht keiner da',
      text === DE['list.resetFilters'].replace('{filtersSet}', '1') && after[0] === 4 && after[1] === 'title_asc' &&
      !!doc.querySelector('#body .empty') && !doc.querySelector('#body .empty button'), JSON.stringify([text, after]));
    w.close();
  }


  group('Offene Aufgaben: die Zahl in der Kopfzeile stimmt ueberall');
  {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kriterion-063g-'));
    const R = H.startFurtherServer(dir, {}, 7340);
    await R.ready;
    await R.call('POST', '/api/setup', { user: 'eigen', password: 'eigen-langes-wort-63' });
    const id = (await R.call('POST', '/api/items', { title: 'Mit Aufgaben' })).content.id;
    for (const kind of ['task', 'task', 'done', 'note']) await R.call('POST', `/api/items/${id}/comments`, { text: 'Text', kind });
    const told = (await R.call('GET', '/api/settings')).content.openTasks;
    check('Die Einstellungen nennen die Zahl der offenen Aufgaben', told === 2, String(told));
    await R.stop();
    fs.rmSync(dir, { recursive: true, force: true });

    const head = (x) => x.document.getElementById('open-count')?.textContent;
    const cold = [];
    for (const hash of ['#/item/1', '#/open', '#/system/personal']) {
      const { w } = buildDom(JSDOM, { hash, entryMine: true, overviewItems: many(3, () => ({ openTasks: 1 })), settings: { filters: null, openTasks: 3 } });
      await until(w, (x) => !!x.document.getElementById('open-count') && openRequests(x) === 0, 3000, hash).catch(() => {});
      cold.push(`${hash} ${head(w)}`);
      if (hash === '#/open') {
        w.document.querySelector('.open-check').click();
        await until(w, (x) => head(x) !== '3', 1000, 'die neue Zahl').catch(() => {});
        cold.push(`abgehakt ${head(w)}`);
      }
      if (hash === '#/item/1') {
        const old = w.fetch;
        w.fetch = async (url, opts) => {
          const res = await old(url, opts);
          if (!/^\/api\/(comments\/65|items\/1)$/.test(String(url))) return res;
          const body = await res.json();
          return { ok: true, status: 200, headers: { get: () => null },
            json: async () => ({ ...body, comments: body.comments.map(c => (c.id === 65 ? { ...c, kind: 'done' } : c)) }) };
        };
        w.document.querySelector('.cmt[data-comment="65"] .mark.task')?.click();
        await until(w, (x) => head(x) !== '3', 1000, 'die neue Zahl').catch(() => {});
        cold.push(`erledigt ${head(w)}`);
      }
      await tick(20);
      w.close();
    }
    check('Beim Direktaufruf steht sie da; Abhaken und Aendern im Eintrag zaehlen sofort mit',
      equal(cold, ['#/item/1 3', 'erledigt 2', '#/open 3', 'abgehakt 2', '#/system/personal 3']), cold.join(' · '));
  }

  group('Vergleich: ein geloeschter Eintrag haelt ihn nicht auf');
  {
    const d = buildDom(JSDOM, { overviewItems: many(3), settings: { filters: null } });
    const w = d.w, doc = w.document;
    await until(w, listReady, 3000, 'die Uebersicht').catch(() => {});
    w.eval('state.compare.clear(); [1, 2, 99].forEach(id => state.compare.add(id))');
    await w.eval('loadAll()');
    const cleaned = w.eval('[...state.compare].join()');
    w.eval('state.compare.delete(2); drawBody()');
    const bar = doc.querySelector('.cmp-bar');
    check('Nummern ohne Eintrag fallen aus der Auswahl; bei einem Eintrag steht, was fehlt',
      cleaned === '1,2' && !!DE['list.compareMin'] && bar.textContent.includes(DE['list.compareMin']) &&
      bar.querySelector('.btn').disabled && bar.querySelector('.btn').title === DE['list.compareMin'], `${cleaned} ${bar?.textContent}`);

    const old = w.fetch, gone = new Set();
    w.fetch = async (url, opts) => {
      const id = Number((/^\/api\/items\/(\d+)$/.exec(String(url)) || [])[1]);
      if (!id) return old(url, opts);
      if (gone.has(id)) return { ok: false, status: 404, headers: { get: () => null }, json: async () => ({ error: 'Eintrag nicht gefunden.' }) };
      const res = await old('/api/items/1', opts);
      return { ok: true, status: 200, headers: { get: () => null }, json: async () => ({ ...(await res.json()), id, title: 'Stück ' + id }) };
    };
    const compare = async (ids, without) => {
      gone.clear(); without.forEach(id => gone.add(id));
      doc.querySelectorAll('.toast').forEach(x => x.remove());
      w.eval(`state.compare.clear(); ${JSON.stringify(ids)}.forEach(id => state.compare.add(id))`);
      w.history.replaceState(null, '', '#/compare');
      await w.renderCompare();
      await until(w, (x) => openRequests(x) === 0 && !!x.document.querySelector('#cg > *, #body > *'), 3000, 'die Ansicht').catch(() => {});
      return [w.location.hash, doc.querySelectorAll('#cg > *').length, w.eval('[...state.compare].join()'), doc.querySelector('.toast')?.textContent || ''];
    };
    const word = (n, thing) => (DE['list.compareGone'] || '').replace('{n}', n).replace('{thing}', thing);
    const two = await compare([1, 2, 3], [2]);
    const one = await compare([1, 2], [2]);
    check('Der Rest wird verglichen, der fehlende genannt; bleibt nur einer, geht es zur Uebersicht',
      two[0] === '#/compare' && two[1] === 2 && two[2] === '1,3' && !!word(1, 'Eintrag') && two[3].includes(word(1, 'Eintrag')) &&
      one[0] === '#/' && one[2] === '1' && one[3].includes(word(1, 'Eintrag')), JSON.stringify([two, one]));
    w.close();
  }

  group('Gibt es einen Eintrag nicht, hilft kein zweiter Versuch');
  {
    const { w } = buildDom(JSDOM, {});
    await until(w, listReady, 3000, 'die Uebersicht').catch(() => {});
    const failed = async (status) => {
      w.fetch = async () => ({ ok: false, status, headers: { get: () => null }, json: async () => ({ error: 'Absage' }) });
      await w.renderDetail(7, '');
      return [w.document.querySelector('.view-failed .hint')?.textContent, !!w.document.getElementById('view-again')];
    };
    const [none, broken] = [await failed(404), await failed(500)];
    check('404 ohne „Noch einmal versuchen“, andere Fehler damit',
      equal(none, [DE['server.entryUnknown'].replace('{entryOne}', 'Eintrag'), false]) && equal(broken, ['Absage', true]), JSON.stringify([none, broken]));
    w.close();
  }


  group('Enge Breiten: Kopfzeile, Filterzeile, lange Woerter');
  {
    const flat = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = (sel, from = flat) => (from.match(new RegExp(`(^|\\n) *${sel.replace(/[.()[\]>+*]/g, '\\$&')} \\{[^}]*\\}`)) || [''])[0];
    const menu = flat.slice(flat.indexOf('@media (max-width: 860px), (max-height: 500px)'));
    check('Bis 860 px klappt die Kopfzeile auch mit Maus ein; darueber weicht der Name, wenn die Schrift gross ist',
      flat.includes('@media (max-width: 860px), (max-height: 500px) and (max-width: 960px),\n       (max-width: 1024px) and (pointer: coarse) {') &&
      /container: masthead \/ inline-size;/.test(rule('.masthead')) &&
      /@container masthead \(max-width: [\d.]+rem\) \{\s*\.masthead \.who \{ display: none; \}\s*\}/.test(flat) &&
      /display: block;/.test(rule('.mast-rest .who', menu)), rule('.masthead'));
    check('Der Schalter „Filter“ bleibt bei Telefon und Tablett',
      /@media \(max-width: 700px\), \(max-height: 500px\) and \(max-width: 960px\),\n {7}\(max-width: 1024px\) and \(pointer: coarse\) \{\s*\.filter-toggle \{ display: inline-flex; \}/.test(flat), 'Regel fehlt');
    check('Beginnt eine Gruppe der Filterzeile in einer neuen Zeile, steht sie buendig',
      !/margin-left/.test(rule('.fgroup')) && rule('.frow > :has(+ .fgroup)').includes('margin-right: 12px') &&
      rule('.frow > :has(+ .pill-sep)').includes('margin-right: 14px') && rule('.frow > .pill-sep').includes('margin-left: 0'), rule('.fgroup'));
    check('Kartentitel und Ablehnungsgrund brechen lange Woerter um; der Titel im Eintrag bleibt am Tablett gross',
      ['.card-title', '.rej-note .rej-why'].every(s => /overflow-wrap: anywhere;/.test(rule(s))) &&
      !/\.title-in[^{}]*\{ font-size: max\(16px/.test(flat), rule('.card-title'));
    check('Die Zahl in einer Filterpille ist nicht mehr durchscheinend, die Zahl der Berichte nimmt den Ton fuer Schrift',
      !/opacity/.test(rule('.pill .n')) && /var\(--accent-text\)/.test(rule('.cnum[data-kind="report"]')), rule('.pill .n'));
  }


  /* ---- Tastatur und Ansage ---- */
  group('Sterne: Pfeiltasten und 1 bis 5, Wert als Text');
  {
    const d = buildDom(JSDOM, { hash: '#/item/1', entryMine: true, settings: { filters: null, userCount: 2 },
      extraPhotos: [{ id: 7, mime_type: 'image/png', focus_x: 50, focus_y: 50, sort_order: 2, kind: 'image', duration: null, filename: 'drei.png' }],
      dayInventory: [{ id: 3, day: '2026-08-01', rating: 4, mine: true, author: { id: 1, name: 'chefin', deleted: false }, tags: [] },
        { id: 4, day: '2026-08-02', rating: 2, mine: false, author: { id: 2, name: 'bert', deleted: false }, tags: [] }] });
    const w = d.w, doc = w.document;
    await until(w, entryReady, 4000, 'der Eintrag').catch(() => {});
    const row = () => doc.querySelector('#ratings .rrow .stars');
    const word = (n) => (DE['entry.starsOf'] || '').replace('{n}', n);
    const name = doc.querySelector('#ratings .rrow .rname')?.firstChild.textContent;
    const start = row();
    check('Eine Sternreihe ist ein Schieber mit Name, Wert und Text',
      start.getAttribute('role') === 'slider' && start.tabIndex === 0 && start.getAttribute('aria-label') === name &&
      [start.getAttribute('aria-valuemin'), start.getAttribute('aria-valuemax'), start.getAttribute('aria-valuenow')].join() === '0,5,3' &&
      !!word(3) && start.getAttribute('aria-valuetext') === word(3) && [EN, TR].every(L => /\{n\}/.test(L['entry.starsOf'] || '')), start.outerHTML.slice(0, 200));
    const values = () => d.sent.filter(r => r.method === 'PUT' && /\/ratings$/.test(r.url)).map(r => r.body.value);
    row().focus();
    const before = doc.querySelector('#viewer img')?.getAttribute('src');
    const right = key(w, row(), 'ArrowRight');
    key(w, row(), 'ArrowRight');
    await until(w, (x) => values().length >= 2 && openRequests(x) === 0, 2000, 'das Speichern').catch(() => {});
    await tick(10);
    const fresh = row();
    check('Zwei schnelle Pfeile zaehlen beide, blaettern keine Fotos, und der Fokus bleibt auf der Reihe',
      right.defaultPrevented && values().join() === '4,5' && doc.querySelector('#viewer img')?.getAttribute('src') === before &&
      fresh !== start && doc.activeElement === fresh, `${values()} ${doc.activeElement.outerHTML.slice(0, 80)}`);
    const from = values().length;
    key(w, row(), '2');
    key(w, row(), 'ArrowLeft', { altKey: true });
    key(w, row(), '7');
    await until(w, (x) => values().length > from && openRequests(x) === 0, 2000, 'das Speichern').catch(() => {});
    await tick(10);
    check('1 bis 5 setzen den Wert, andere Tasten und Alt+Pfeil nicht', values().slice(from).join() === '2', values().join());

    const empty = w.stars(0, (v) => { empty.got = v; }, 'Leer');
    const low = key(w, empty, 'ArrowLeft');
    const untouched = empty.got;
    key(w, empty, 'ArrowUp');
    check('Ohne Wert setzt nur der Pfeil nach oben oder rechts, und die Reihe sagt „Noch nicht bewertet“',
      untouched === undefined && low.defaultPrevented && empty.got === 1 && empty.getAttribute('aria-valuetext') === DE['entry.notRatedYet'], String(empty.got));
    empty.dispatchEvent(new w.MouseEvent('mousedown', { bubbles: true }));
    const pressed = empty.hasAttribute('tabindex');
    await tick(5);
    check('Ein Mausklick gibt der Reihe keinen Fokus, sonst setzten die Pfeiltasten danach Sterne statt zu blaettern',
      !pressed && empty.getAttribute('tabindex') === '0', `${pressed} ${empty.getAttribute('tabindex')}`);
    const days = [...doc.querySelectorAll('#tdays .trow .stars')];
    check('Nur lesbare Reihen sind ein Bild mit Text; der eigene Testtag und der neue sind bedienbar',
      days.length === 2 && days[0].getAttribute('role') === 'slider' && days[1].getAttribute('role') === 'img' &&
      days[1].getAttribute('aria-label')?.includes(word(2)) && !days[1].hasAttribute('tabindex') &&
      doc.querySelector('#tstars .stars')?.getAttribute('role') === 'slider', days.map(x => x.outerHTML.slice(0, 120)).join(' '));
    doc.querySelector('#tstars .stars').focus();
    key(w, doc.activeElement, 'ArrowLeft');
    check('Auch am neuen Testtag bleibt der Fokus', doc.activeElement.closest('#tstars') !== null &&
      doc.activeElement.getAttribute('aria-valuenow') === '3', doc.activeElement.outerHTML.slice(0, 100));
    w.close();
  }

  group('Eintrag: Blockkoepfe, Foto und Schalter per Tastatur');
  {
    const d = buildDom(JSDOM, { hash: '#/item/1', entryMine: true,
      extraPhotos: [{ id: 7, mime_type: 'image/png', focus_x: 50, focus_y: 50, sort_order: 2, kind: 'image', duration: null, filename: 'drei.png' }],
      tags: [{ id: 5, name: 'akku', usage_count: 2, assigned: true }, { id: 6, name: 'leicht', usage_count: 1 }],
      settings: { filters: null } });
    const w = d.w, doc = w.document;
    await until(w, entryReady, 4000, 'der Eintrag').catch(() => {});
    const blocks = [...doc.querySelectorAll('.block[data-block]')].filter(b => !b.hidden);
    const caret = (b) => b.querySelector('.block-head .bcaret');
    const wrong = blocks.filter(b => caret(b)?.tagName !== 'BUTTON' || caret(b).getAttribute('aria-expanded') !== String(!b.classList.contains('closed')) ||
      caret(b).getAttribute('aria-label') !== b.querySelector('.label').textContent);
    const links = doc.querySelector('.block[data-block="links"]');
    caret(links)?.focus?.();
    const was = links.classList.contains('closed');
    caret(links)?.click();
    const turned = links.classList.contains('closed') !== was && caret(links)?.getAttribute('aria-expanded') === String(was) && doc.activeElement === caret(links);
    if (!links.classList.contains('closed')) caret(links)?.click();
    w.openBlock('links');
    check('Jeder Blockkopf hat einen Knopf mit Name und aria-expanded; er klappt um und behaelt den Fokus, auch nach einem Sprung stimmt er',
      blocks.length > 4 && wrong.length === 0 && turned && caret(links)?.getAttribute('aria-expanded') === 'true', `${wrong.length} falsch, ${turned}`);

    const image = () => doc.querySelector('#viewer img');
    const named = image().getAttribute('role') === 'button' && image().tabIndex === 0 && !!image().getAttribute('aria-label');
    image().focus();
    key(w, image(), 'ArrowLeft');
    const kept = doc.activeElement === image() && /photos\/7\//.test(image().getAttribute('src'));
    const space = key(w, image(), ' ');
    await tick(5);
    const open = !!doc.querySelector('.lightbox');
    const strip = [...doc.querySelectorAll('.lb-thumb')];
    const nameless = strip.filter(x => !x.getAttribute('aria-label')).length;
    check('Das Hauptfoto nimmt den Fokus, behaelt ihn beim Blaettern und oeffnet mit Enter oder Leertaste das Vollbild',
      named && kept && space.defaultPrevented && open && strip.length > 1 && nameless === 0 &&
      /\.viewer img:focus-visible \{[^}]*outline-offset: -\d/.test(css), JSON.stringify([named, kept, open, nameless]));
    key(w, doc.activeElement, 'Escape');
    await tick(5);

    const state = (sel) => { const b = doc.querySelector(sel); return b ? `${b.classList.contains('on') || /on-(green|red)/.test(b.className)}/${b.getAttribute('aria-pressed')}` : 'fehlt'; };
    const both = ['#pin', '#sw-test', '#sw-rej', '#tagcloud .pill', '#tagcloud .pill:last-child', '#ckind', '#cpin', '#ctask', '.cmt .mark.pin', '.cmt .mark.task', '.vfocus'];
    check('Favorit, Schalter, Tags und Marken sagen ihren Zustand an',
      both.every(sel => ['true/true', 'false/false'].includes(state(sel))), both.map(s => `${s} ${state(s)}`).join(' · '));
    check('Kategorie und Datum des Testtags haben einen Namen',
      ['#cat', '#tdate'].every(sel => !!doc.querySelector(sel)?.getAttribute('aria-label')), 'aria-label fehlt');
    await tick(5);
    w.close();
  }

  group('Uebersicht: Pillen und Felder sagen, was sie sind');
  {
    const d = buildDom(JSDOM, { overviewItems: many(4, () => ({ tags: [{ id: 5, name: 'akku' }] })), tags: [{ id: 5, name: 'akku', usage_count: 2 }],
      settings: { filters: { tested: 'tested', categoryIds: [21], favorite: false, tagIds: [5] }, userCount: 2, views: [{ name: 'Alt', filters: {}, q: '' }] } });
    const w = d.w, doc = w.document;
    await until(w, listReady, 3000, 'die Uebersicht').catch(() => {});
    const pills = [...doc.querySelectorAll('#filters button.pill:not(.sort-flip)')];
    const off = pills.filter(b => b.getAttribute('aria-pressed') !== String(b.classList.contains('on')));
    check('Jede Filterpille sagt an, ob sie gewaehlt ist; „Sortieren“ hat einen Namen',
      pills.length > 8 && pills.filter(b => b.classList.contains('on')).length >= 4 && off.length === 0 &&
      doc.getElementById('f-sort').getAttribute('aria-label') === DE['list.sort'], off.map(b => b.outerHTML.slice(0, 90)).join(' '));
    w.openCreate();
    check('„Titel“ und „Kurzbeschreibung“ sind mit ihren Feldern verbunden',
      ['nt', 'nd'].every(id => doc.getElementById(id).labels.length === 1), 'label ohne for');
    await tick(5);
    w.close();
    const s = buildDom(JSDOM, { hash: '#/system/personal', settings: { filters: null, isAdmin: true, isOwner: true } });
    await until(s.w, (x) => !!x.document.querySelector('.sys-card .pill') && openRequests(x) === 0, 3000, 'die Einstellungen').catch(() => {});
    const bars = [...s.w.document.querySelectorAll('.sys-card button.pill')];
    const quiet = bars.filter(b => b.getAttribute('aria-pressed') !== String(b.classList.contains('on')));
    const other = bars.find(b => !b.classList.contains('on') && b.closest('[data-bar]'));
    const text = other.textContent, boxId = other.closest('[data-bar]').id;
    other.focus(); other.click();
    await tick(10);
    check('Die Auswahlreihen der Einstellungen ebenso; der Fokus bleibt auf der gewaehlten Pille',
      bars.length > 5 && quiet.length === 0 && s.w.document.activeElement.textContent === text && s.w.document.activeElement.closest(`#${boxId}`) !== null,
      quiet.map(b => b.outerHTML.slice(0, 90)).join(' ') || s.w.document.activeElement.outerHTML.slice(0, 80));
    s.w.close();
  }


  group('Eintrag anlegen: der Text uebersteht eine beendete Sitzung');
  {
    const d = buildDom(JSDOM, { settings: { filters: null } });
    const w = d.w, doc = w.document;
    await until(w, listReady, 3000, 'die Uebersicht').catch(() => {});
    const old = w.fetch;
    let gone = true;
    w.fetch = async (url, opts) => (gone && String(url) === '/api/items' && opts?.method === 'POST'
      ? { ok: false, status: 401, headers: { get: () => null }, json: async () => ({}) } : old(url, opts));
    const fields = () => ['nt', 'nd'].map(id => doc.getElementById(id));
    w.openCreate();
    fields().forEach((f, i) => { f.value = ['Neuer Titel', 'Langer Text'][i]; });
    doc.getElementById('ns').click();
    await until(w, () => !!doc.getElementById('lu'), 2000, 'die Anmeldeseite').catch(() => {});
    await tick(10);
    const login = !!doc.getElementById('lu') && !top(w);
    gone = false;
    await w.renderList();
    w.openCreate();
    const back = fields().map(f => f.value).join('|');
    top(w)?.click();
    const stays = fields().map(f => f?.value).join('|');
    if (!top(w)) w.openCreate();
    key(w, fields()[0], 'Escape');
    await tick(5);
    w.openCreate();
    const after = fields().map(f => f.value).join('|');
    check('Nach der Anmeldung stehen Titel und Beschreibung wieder da; Escape verwirft sie',
      login && back === 'Neuer Titel|Langer Text' && after === '|', JSON.stringify([login, back, after]));
    check('Ein Klick daneben oder Zurueck schliesst den Dialog mit dem wiederhergestellten Text nicht', stays === back, stays);
    await tick(5);
    w.close();
  }
}

module.exports = run;
if (require.main === module) H.standalone(run, __filename);
