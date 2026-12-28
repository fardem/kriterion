/* Kriterion — Pruefstand: Eintrag. */
const H = require('./frame.js');
const D = require('./dom.js');
const { buildDom, until, openRequests } = D;

async function run() {
  const { fs, path, sharp, __dirname, group, check, equal, call, withCsrf, BASE } = H;
  await H.mainServerReady();
  const read = (name) => fs.readFileSync(path.join(__dirname, ...name.split('/')), 'utf8');
  const [DE, EN, TR] = ['de', 'en', 'tr'].map(l => JSON.parse(read(`public/languages/${l}.json`)));
  const everywhere = (...keys) => keys.every(k => DE[k] && EN[k] && TR[k]);
  const form = async (url, files, fields = {}) => {
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields)) fd.append(k, v);
    for (const f of files) fd.append(f.field, new Blob([f.content], { type: f.type }), f.name);
    const a = await fetch(BASE + url, { method: 'POST', headers: withCsrf(H.cookie), body: fd });
    return { status: a.status, content: await a.json().catch(() => null) };
  };
  const newItem = async (title, description = '') => (await call('POST', '/api/items', { title, description })).content;

  /* ---- Beschreibung am Server ---- */
  group('Beschreibung: ein neuerer Stand wird nicht still ueberschrieben');
  {
    const it = await newItem('Messgerät', 'Basistext.');
    const url = `/api/items/${it.id}`;
    const now = async () => (await call('GET', url)).content;
    await call('PUT', url, { description: 'Basistext. Messwert 0,4 W.', descriptionBefore: 'Basistext.' });
    const late = await call('PUT', url, { description: 'Basistext. Garantie 2 Jahre.', descriptionBefore: 'Basistext.', favorite: true, tested: true });
    const after = await now();
    check('Ausgangstext veraltet: 409 mit dem neueren Text; nichts aus der Anfrage ist gespeichert',
      late.status === 409 && late.content.description === 'Basistext. Messwert 0,4 W.' &&
      late.content.error === DE['server.descriptionChanged'] && everywhere('server.descriptionChanged') &&
      after.description === 'Basistext. Messwert 0,4 W.' && !after.favorite && !after.tested,
      `${late.status} ${JSON.stringify(late.content).slice(0, 160)} · ${after.description} ${after.favorite} ${after.tested}`);
    const again = await call('PUT', url, { description: 'Beides.', descriptionBefore: late.content.description });
    const same = await call('PUT', url, { description: 'Beides.', descriptionBefore: 'Basistext.' });
    check('Mit dem gelieferten Text gelingt es; derselbe Text ein zweites Mal ist kein Widerspruch',
      again.status === 200 && again.content.description === 'Beides.' && same.status === 200, `${again.status} ${same.status}`);
    const link = { description: `Siehe ${BASE}/#/item/3 dazu.`, descriptionBefore: 'Beides.' };
    const short = await call('PUT', url, link), twice = await call('PUT', url, link);
    check('Auch wenn der Server einen Verweis darin gekuerzt hat, ist derselbe Text kein Widerspruch',
      short.content.description === 'Siehe #/item/3 dazu.' && twice.status === 200 && twice.content.description === 'Siehe #/item/3 dazu.',
      `${short.status} ${short.content.description} ${twice.status}`);
    const plain = await call('PUT', url, { description: 'Ohne Angabe.' });
    const other = await call('PUT', url, { title: 'Neuer Name', descriptionBefore: 'egal' });
    check('Ohne Ausgangstext oder ohne Beschreibung wird wie bisher gespeichert',
      plain.status === 200 && plain.content.description === 'Ohne Angabe.' && other.status === 200 && other.content.title === 'Neuer Name',
      `${plain.status} ${other.status}`);
  }

  /* ---- Fotos am Server ---- */
  const JPG = await sharp({ create: { width: 12, height: 12, channels: 3, background: '#884422' } }).jpeg().toBuffer();
  const photo = (name, content = JPG, type = 'image/jpeg') => ({ field: 'photos', name, content, type });
  const heic = (name, type = 'image/heic') => photo(name, Buffer.concat([Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1'), Buffer.alloc(400, 7)]), type);
  group('Fotos: lesbare werden gespeichert, die uebrigen genannt');
  {
    const it = await newItem('Fotos gemischt');
    const url = `/api/items/${it.id}/photos`;
    const mixed = await form(url, [photo('eins.jpg'), heic('IMG_1234.heic'), photo('drei.jpg'), heic('ohne-typ.heic', ''), photo('brief.txt', Buffer.from('Text'), 'text/plain')]);
    check('Zwei von fuenf sind lesbar: 201, beide in der Reihenfolge der Auswahl gespeichert, die drei anderen mit Namen',
      mixed.status === 201 && equal(mixed.content.photos.map(p => p.filename), ['eins.jpg', 'drei.jpg']) &&
      equal([...(mixed.content.unreadable || [])].sort(), ['IMG_1234.heic', 'brief.txt', 'ohne-typ.heic']),
      `${mixed.status} ${JSON.stringify(mixed.content.unreadable)} ${mixed.content.photos?.map(p => p.filename)} ${mixed.content.error}`);
    const none = await form(url, [heic('a.heic'), heic('b.heic')]);
    const count = (await call('GET', `/api/items/${it.id}`)).content.photos.length;
    check('Keine lesbar: 400 mit Grund und Namen, nichts gespeichert',
      none.status === 400 && none.content.error === DE['server.imagesOnly'] && equal(none.content.unreadable, ['a.heic', 'b.heic']) && count === 2,
      `${none.status} ${JSON.stringify(none.content).slice(0, 160)} ${count}`);
    const good = await form(url, [photo('vier.jpg')]);
    check('Alle lesbar: keine Liste in der Antwort', good.status === 201 && good.content.unreadable === undefined && good.content.photos.length === 3, `${good.status}`);
  }

  group('Fotos: AVIF wird angenommen, HEIC nicht');
  {
    const it = await newItem('Fotos in AVIF');
    const AVIF = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#228844' } }).avif().toBuffer();
    const MIF1 = Buffer.from(AVIF);
    MIF1.write('mif1', 8, 'latin1');
    const HEIC = Buffer.from('AAAAHGZ0eXBoZWljAAAAAG1pZjFoZWljbWlhZgAAAXxtZXRhAAAAAAAAACFoZGxyAAAAAAAAAABwaWN0AAAAAAAAAAAAAAAAAAAAACJpbG9jAAAAAERAAAEAAQAAAAABoAABAAAAAAAA' +
      'ACYAAAAjaWluZgAAAAAAAQAAABVpbmZlAgAAAAABAABodmMxAAAAAA5waXRtAAAAAAABAAAA/GlwcnAAAADcaXBjbwAAAHVodmNDAQNwAAAAkAAAAAAAHvAA/P34+AAADwNgAAEAGEAB' +
      'DAH//wNwAAADAJAAAAMAAAMAHroCQGEAAQApQgEBA3AAAAMAkAAAAwAAAwAeoCCBBZbqrprm4CGgwIAAAAyAAAADAIRiAAEABkQBwXPBiQAAABNjb2xybmNseAABAA0ABoAAAAAUaXNw' +
      'ZQAAAAAAAABAAAAAQAAAAChjbGFwAAAAEAAAAAEAAAAQAAAAAf///9AAAAAC////0AAAAAIAAAAQcGl4aQAAAAADCAgIAAAAGGlwbWEAAAAAAAAAAQABBYECAwWEAAAALm1kYXQAAAAi' +
      'KAGvBBITTOD46cJoP9Xv+apTSryftKsr40mfd7EYkqn/oA==', 'base64');
    const sent = await form(`/api/items/${it.id}/photos`, [photo('wiese.avif', AVIF, 'image/avif'), photo('echt.heic', HEIC, 'image/heic'),
      photo('mif1.avif', MIF1, 'image/avif')]);
    const added = sent.content?.photos || [];
    check('Beide AVIF stehen im Eintrag, auch das mit der Hauptmarke mif1; das HEIC wird mit Namen abgelehnt',
      sent.status === 201 && equal(added.map(p => p.filename), ['wiese.avif', 'mif1.avif']) && equal(sent.content.unreadable, ['echt.heic']),
      `${sent.status} ${sent.content?.error} ${added.map(p => p.filename)} ${JSON.stringify(sent.content?.unreadable)}`);
    const get = async (size, nr = 0) => {
      const a = await fetch(`${BASE}/api/photos/${added[nr]?.id}/raw?size=${size}`, { headers: withCsrf(H.cookie, {}) });
      const buf = Buffer.from(await a.arrayBuffer());
      return { status: a.status, type: a.headers.get('content-type'), buf, meta: buf.length ? await sharp(buf).metadata().catch(() => null) : null };
    };
    const full = await get('full'), small = await get('thumb'), other = await get('full', 1);
    check('Ausgeliefert wird das Original als image/avif, die Kachel entsteht wie bei jedem Foto',
      full.status === 200 && full.type === 'image/avif' && full.buf.equals(AVIF) && other.type === 'image/avif' &&
      small.status === 200 && small.meta?.format === 'webp',
      `${full.status} ${full.type} ${other.type} ${full.buf.length}/${AVIF.length} ${small.status} ${small.type} ${small.meta?.format}`);
  }

  /* ---- Datumsangaben am Server ---- */
  group('Faelligkeit und Testtag: Jahre vor 1970 werden mit Text abgelehnt');
  {
    const it = await newItem('Datum');
    const tooEarly = (r) => r.status === 400 && r.content.error === DE['server.dateTooEarly'];
    const day = (d) => call('POST', `/api/items/${it.id}/test-days`, { day: d, rating: 3 });
    const answers = await Promise.all(['0026-10-20', '1969-12-31', '2025-02-31', '2025-13-45', '0000-00-00', '20.10.2026'].map(day));
    check('Testtag im Jahr 26 oder 1969: Meldung; Tage, die es nicht gibt: „Ungültiges Datum.“; nichts gespeichert',
      everywhere('server.dateTooEarly') && tooEarly(answers[0]) && tooEarly(answers[1]) &&
      [2, 3, 5].every(i => answers[i].status === 400 && answers[i].content.error === DE['server.dateInvalid']) && answers[4].status === 400 &&
      (await call('GET', `/api/items/${it.id}`)).content.testDays.length === 0, answers.map(a => `${a.status} ${a.content.error}`).join(' | '));
    const first = await day('1970-01-01');
    check('Der 1. Januar 1970 geht', first.status === 201 && first.content.testDays[0].day === '1970-01-01', `${first.status}`);
    const fd = (due) => form(`/api/items/${it.id}/comments`, [], { text: 'Aufgabe', kind: 'task', dueDate: due });
    const made = await fd('2027-01-20'), refused = await fd('0202-01-20');
    const id = made.content.comments[0].id;
    const put = (due) => call('PUT', `/api/comments/${id}`, { dueDate: due });
    const changed = [await put('0202-01-20'), await put('0002-01-20'), await put('1969-12-31')];
    const kept = (await call('GET', `/api/items/${it.id}`)).content.comments.find(c => c.id === id).dueDate;
    const free = await put(null);
    check('Faelligkeit im Jahr 202, 2 oder 1969: Meldung beim Anlegen und beim Aendern, das alte Datum bleibt; leer entfernt es',
      made.status === 201 && tooEarly(refused) && changed.every(tooEarly) && kept === '2027-01-20' &&
      free.status === 200 && free.content.comments.find(c => c.id === id).dueDate === null,
      `${refused.status} ${refused.content.error} · ${changed.map(c => c.status + ' ' + c.content.error).join(' | ')} · ${kept}`);

    const shared = () => fetch(BASE + '/api/confirm', { method: 'POST', headers: { ...withCsrf(H.cookie), 'content-type': 'application/json' },
      body: JSON.stringify({ password: H.PASSWORD, purpose: 'import', target: null }) });
    await shared();
    const doc = { version: 23, items: [{ title: 'Von frueher', testDays: [{ day: '0026-10-20', rating: 2 }, { day: '1965-05-05', rating: 4 }],
      comments: [{ text: 'alt', kind: 'task', dueDate: '1965-05-05' }] }] };
    const imported = await form('/api/import', [{ field: 'file', name: 'export.json', type: 'application/json', content: JSON.stringify(doc) }], { mode: 'merge' });
    const old = async () => {
      const row = (await call('GET', '/api/items')).content.find(i => i.title === 'Von frueher');
      return row && (await call('GET', `/api/items/${row.id}`)).content;
    };
    const whole = (e) => equal(e?.testDays.map(d => d.day), ['1965-05-05', '0026-10-20']) && e?.comments[0].dueDate === '1965-05-05';
    const before = await old();
    await call('DELETE', `/api/items/${before?.id}`);
    const lying = (await call('GET', '/api/trash')).content.rows.find(z => z.title === 'Von frueher');
    const back = await call('POST', `/api/trash/${lying?.id}/restore`);
    check('Import und Papierkorb nehmen Daten vor 1970 weiter an',
      imported.status < 300 && whole(before) && back.status < 300 && whole(await old()),
      `${imported.status} ${JSON.stringify(imported.content).slice(0, 120)} ${JSON.stringify(before?.testDays?.map(d => d.day))} ${back.status}`);
  }

  /* ---- Im Browser ---- */
  let JSDOM = null;
  try { ({ JSDOM } = require('jsdom')); } catch { JSDOM = null; }
  if (!JSDOM) { check('jsdom ist installiert', false, 'npm install'); return; }
  const css = read('public/style.css');
  const tick = (ms = 0) => new Promise(r => setTimeout(r, ms));
  const entryReady = (x) => !!x.document.querySelector('#cmts .cmt') && !!x.document.getElementById('testblock')?.firstElementChild &&
    openRequests(x) === 0;
  const answer = (o, status = 200) => ({ ok: status < 400, status, json: async () => JSON.parse(JSON.stringify(o)) });
  /* Der Eintrag liegt hier und nicht im Mock: so aendert ihn auch ein „anderer Tab“. `S.reply` beantwortet eine
     schreibende Anfrage anders; `S.log` fuehrt sie auf. */
  async function openEntry(more = {}) {
    const d = buildDom(JSDOM, { hash: '#/item/1', settings: { filters: null, userCount: 1 }, ...more });
    const w = d.w, doc = w.document;
    await until(w, entryReady, 4000, 'der Eintrag');
    const mock = w.fetch;
    const S = { d, w, doc, log: [], reply: null, item: JSON.parse(JSON.stringify(await (await mock('/api/items/1', {})).json())) };
    w.fetch = async (url, opt = {}) => {
      const method = opt.method || 'GET';
      if (method === 'GET') return url === '/api/items/1' ? answer(S.item) : mock(url, opt);
      const body = typeof opt.body === 'string' ? JSON.parse(opt.body) : opt.body;
      const row = { method, url, body };
      S.log.push(row);
      const own = S.reply && await S.reply(row);
      if (own) return own;
      if (method === 'PUT' && url === '/api/items/1') {
        if (body.description !== undefined && body.descriptionBefore !== undefined && S.item.description !== body.descriptionBefore)
          return answer({ error: DE['server.descriptionChanged'], description: S.item.description }, 409);
        const { descriptionBefore, productCategoryId, rejectedReason, ...core } = body;
        // Wie der Server Verweise kuerzt.
        if (core.description) core.description = core.description.replaceAll(`${BASE}/#/item/`, '#/item/');
        Object.assign(S.item, core, rejectedReason === undefined ? {} : { rejected_reason: rejectedReason });
        return answer(S.item);
      }
      return mock(url, opt);
    };
    S.again = async () => { w.route(); await until(w, entryReady, 4000, 'der Eintrag'); await tick(5); };
    S.type = (el, text) => { el.value = text; el.dispatchEvent(new w.Event('input', { bubbles: true })); };
    S.key = (el, key) => { const e = new w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }); el?.dispatchEvent(e); return e; };
    S.asks = () => { const e = new w.Event('beforeunload', { cancelable: true }); w.dispatchEvent(e); return e.defaultPrevented; };
    S.drafts = () => Object.keys(w.sessionStorage).filter(k => k.startsWith('kriterion-draft-'));
    S.toast = () => doc.querySelector('.toast')?.textContent || '';
    S.quiet = () => tick(15);
    S.sent = (url) => S.log.filter(r => r.url === url);
    S.close = () => w.close();
    await S.again();
    return S;
  }
  const desc = (S) => S.doc.getElementById('desc');
  const clash = (S) => S.doc.getElementById('desc-clash');
  const read1 = (S) => S.doc.getElementById('descview');
  const openDesc = (S) => { read1(S).click(); return desc(S); };
  const leave = async (S, el) => { el.blur(); await S.quiet(); };
  const puts = (S) => S.sent('/api/items/1').map(r => r.body);

  group('Beschreibung: der Browser nennt den Text, den der Server zuletzt geliefert hat');
  {
    const S = await openEntry();
    const T0 = S.item.description;
    S.type(openDesc(S), `Siehe ${BASE}/#/item/3 dazu.`);
    await leave(S, desc(S));
    const first = puts(S)[0];
    S.type(openDesc(S), desc(S).value + ' Und mehr.');
    await leave(S, desc(S));
    const second = puts(S)[1];
    check('Beim Speichern geht der Ausgangstext mit; danach gilt der Text aus der Antwort, auch wenn der Server ihn gekuerzt hat',
      first?.descriptionBefore === T0 && second?.descriptionBefore === 'Siehe #/item/3 dazu.' &&
      second?.description === 'Siehe #/item/3 dazu. Und mehr.' && S.item.description === second?.description && S.toast() === DE['list.saved'],
      JSON.stringify(puts(S)));
    // Beim Wechsel des Fensters verliert das Feld den Fokus, bleibt aber activeElement und offen.
    openDesc(S);
    const away = () => { desc(S).dispatchEvent(new S.w.FocusEvent('focusout', { bubbles: true })); return S.quiet(); };
    S.type(desc(S), `${BASE}/#/item/4`);
    await away();
    await away();
    const still = puts(S).length;
    S.type(desc(S), `${BASE}/#/item/4 weiter`);
    await away();
    check('Bleibt das Feld offen, wird derselbe Text nicht noch einmal geschickt und der naechste baut auf der Antwort auf',
      still === 3 && !desc(S).hidden && puts(S).length === 4 && puts(S)[3].descriptionBefore === '#/item/4' && S.item.description === '#/item/4 weiter',
      `${still} ${JSON.stringify(puts(S).slice(2))}`);
    // Waehrend des Speicherns weitergeschrieben und wieder verlassen.
    let release;
    S.reply = (r) => (r.body.description === 'eins' ? new Promise(done => { release = () => done(null); }) : null);
    S.type(desc(S), 'eins');
    await leave(S, desc(S));
    S.type(openDesc(S), 'eins zwei');
    await leave(S, desc(S));
    const waiting = puts(S).length;
    release?.();
    await S.quiet();
    check('Wieder geoeffnet, waehrend gespeichert wird: der Text bleibt im Feld und geht danach mit dem richtigen Ausgangstext hinaus',
      waiting === 5 && puts(S).length === 6 && puts(S)[5].descriptionBefore === 'eins' && S.item.description === 'eins zwei' && !S.drafts().length,
      `${waiting} ${JSON.stringify(puts(S).slice(4))} ${S.drafts()}`);
    S.close();
  }

  group('Beschreibung: neuerer Stand, eigener Text bleibt im Feld');
  {
    const S = await openEntry();
    // Ein anderer Tab hat gespeichert; dieser speichert danach nur den Favoriten.
    S.item.description = 'Am Telefon ergaenzt.';
    S.doc.getElementById('pin').click();
    await S.quiet();
    const shown = read1(S).textContent, filled = openDesc(S).value;
    S.type(desc(S), 'Am Telefon ergaenzt. Und am PC.');
    await leave(S, desc(S));
    check('Der alte Tab speichert zwischendurch etwas anderes: Ansicht und Feld zeigen den neueren Text, darauf wird aufgebaut',
      shown === 'Am Telefon ergaenzt.' && filled === 'Am Telefon ergaenzt.' && S.item.description === 'Am Telefon ergaenzt. Und am PC.' && clash(S)?.hidden === true,
      `${shown} | ${filled} | ${S.item.description}`);

    openDesc(S);
    const mine = 'Mein langer Text.';
    S.type(desc(S), mine);
    S.item.description = 'Neuer von anderswo.';
    S.doc.getElementById('pin').click();   // die Antwort bringt den neueren Stand, waehrend das Feld offen ist
    await S.quiet();
    const n = puts(S).length;
    await leave(S, desc(S));
    const buttons = clash(S)?.querySelectorAll('button') || [];
    check('Weicht der Stand ab: der eigene Text bleibt im Feld, darueber der neuere mit Satz und beiden Knoepfen',
      puts(S).length === n + 1 && S.item.description === 'Neuer von anderswo.' && desc(S).value === mine && !desc(S).hidden &&
      !read1(S).hidden && read1(S).textContent === 'Neuer von anderswo.' && clash(S)?.hidden === false &&
      clash(S).textContent.includes(DE['entry.descClash']) && equal([...buttons].map(b => b.textContent), [DE['entry.descReload'], DE['entry.descForce']]) &&
      everywhere('entry.descClash', 'entry.descReload', 'entry.descForce'),
      `${puts(S).length - n} ${desc(S).value} | ${read1(S).textContent} | ${clash(S)?.textContent}`);
    await leave(S, desc(S));
    read1(S).click();
    S.doc.getElementById('descedit').click();
    await S.quiet();
    check('Bis zur Wahl speichert das Verlassen des Feldes nicht, und kein Klick ersetzt den eigenen Text; die Seite fragt beim Verlassen',
      puts(S).length === n + 1 && desc(S).value === mine && clash(S)?.hidden === false && S.asks(), `${puts(S).length - n} ${desc(S).value}`);
    buttons[1]?.click();
    await S.quiet();
    check('„Trotzdem speichern“ ersetzt den neueren Text und raeumt Entwurf und Hinweis weg',
      puts(S).at(-1).descriptionBefore === 'Neuer von anderswo.' && S.item.description === mine && clash(S)?.hidden === true &&
      desc(S).hidden && read1(S).textContent === mine && !S.drafts().length && !S.asks(), JSON.stringify(puts(S).at(-1)));

    S.type(openDesc(S), 'Wird verworfen.');
    S.item.description = 'Dritter Stand.';
    await leave(S, desc(S));
    clash(S)?.querySelector('button')?.click();
    await S.quiet();
    check('„Neu laden“ nimmt den neueren Text und verwirft den eigenen',
      S.item.description === 'Dritter Stand.' && desc(S).hidden && read1(S).textContent === 'Dritter Stand.' && clash(S)?.hidden === true &&
      !S.drafts().length && openDesc(S).value === 'Dritter Stand.', `${read1(S).textContent} ${S.drafts()}`);

    S.type(openDesc(S), 'Beim Hinausgehen.');
    S.item.description = 'Vierter Stand.';
    desc(S).blur();
    S.w.location.hash = '#/';
    await until(S.w, (x) => !!x.document.getElementById('count') && openRequests(x) === 0, 3000, 'die Uebersicht').catch(() => {});
    await S.quiet();
    const said = S.toast();
    S.w.location.hash = '#/item/1';
    await until(S.w, entryReady, 3000, 'der Eintrag').catch(() => {});
    await S.quiet();
    check('Beim Wechsel in die Uebersicht abgelehnt: die Meldung nennt Eintrag und Grund, beim Zurueckkommen stehen beide Texte da',
      said.includes(S.item.title) && said.includes(DE['server.descriptionChanged']) && everywhere('entry.descKept') &&
      desc(S)?.value === 'Beim Hinausgehen.' && clash(S)?.hidden === false && S.item.description === 'Vierter Stand.', `${said} | ${desc(S)?.value}`);
    S.close();
  }

  group('Beschreibung und Titel: Entwurf im Tab');
  {
    const S = await openEntry();
    const T0 = S.item.description;
    S.type(openDesc(S), 'Halb fertig');
    const kept = S.drafts();
    const asked = S.asks();
    await S.again();
    check('Neu geladen: das Feld ist offen, traegt den Text und hat den Fokus; vorher fragt der Browser nach',
      asked && kept.length === 1 && kept[0].endsWith('-desc-1') && !desc(S).hidden && desc(S).value === 'Halb fertig' &&
      S.doc.activeElement === desc(S) && S.asks() && !puts(S).length, `${asked} ${kept} ${desc(S).hidden} ${desc(S).value}`);
    S.item.description = 'Inzwischen anders.';
    await S.again();
    check('Ein Entwurf ueber einem neueren Stand speichert nicht, sondern zeigt beide Texte',
      desc(S).value === 'Halb fertig' && clash(S)?.hidden === false && read1(S).textContent === 'Inzwischen anders.' && !puts(S).length,
      `${desc(S).value} | ${read1(S).textContent} ${JSON.stringify(puts(S))}`);
    S.item.description = T0;
    await S.again();
    await leave(S, desc(S));
    check('Ueber demselben Stand speichert ihn das Verlassen des Feldes; danach ist kein Entwurf mehr da',
      S.item.description === 'Halb fertig' && puts(S).at(-1)?.descriptionBefore === T0 && !S.drafts().length && !S.asks(), JSON.stringify(puts(S)));
    S.type(openDesc(S), 'weg damit');
    S.key(desc(S), 'Escape');
    await S.quiet();
    check('Escape verwirft Text und Entwurf', !S.drafts().length && !S.asks() && desc(S).hidden && S.item.description === 'Halb fertig', `${S.drafts()}`);

    const title = () => S.doc.getElementById('title');
    title().focus();
    S.type(title(), 'Neuer Titel');
    const titleAsks = S.asks();
    await S.again();
    const back = title().value, focus = S.doc.activeElement === title();
    await leave(S, title());
    check('Der Titel hat denselben Entwurf und wird beim Verlassen gespeichert',
      titleAsks && back === 'Neuer Titel' && focus && S.item.title === 'Neuer Titel' && !S.drafts().length && !S.asks(), `${titleAsks} ${back} ${focus} ${S.item.title}`);
    S.type(title(), 'Mein Entwurf');
    S.item.title = 'Von anderswo';
    await S.again();
    check('Ueber einem neueren Titel steht der neuere im Feld; die Meldung nennt den eigenen',
      title().value === 'Von anderswo' && S.toast().includes('Mein Entwurf') && everywhere('entry.titleChanged') && !S.drafts().length &&
      puts(S).filter(b => b.title).length === 1, `${title().value} | ${S.toast()}`);
    S.item.title = 'Noch neuer';
    S.doc.getElementById('pin').click();
    await S.quiet();
    title().focus();
    await leave(S, title());
    check('Eine Antwort mit neuerem Titel aendert das Feld; Hineinklicken und Verlassen speichert nichts',
      title().value === 'Noch neuer' && puts(S).filter(b => b.title).length === 1, `${title().value} ${JSON.stringify(puts(S).at(-1))}`);
    S.close();
  }

  group('Titel, Beschreibung und Ablehnungsgrund: die Eingabe uebersteht einen Fehler');
  {
    const S = await openEntry({ rejection: { at: '2026-08-01 10:00:00', reason: 'alt', author: { id: 1, name: 'chefin', deleted: false } } });
    const title = S.doc.getElementById('title'), reason = S.doc.getElementById('rej-reason'), row = S.doc.getElementById('rej-reason-row');
    S.reply = () => { throw new TypeError('offline'); };
    title.focus();
    S.type(title, 'Getippter Titel');
    await leave(S, title);
    const titleSaid = S.toast();
    S.type(openDesc(S), 'Getippter Text');
    await leave(S, desc(S));
    S.doc.querySelector('#rej-badge .ed').click();
    reason.value = 'Getippter Grund';
    await leave(S, reason);
    check('Server nicht erreichbar: Titel, Beschreibung und Grund stehen weiter im offenen Feld, die Seite fragt beim Verlassen',
      titleSaid === DE['login.serverUnreachable'] && title.value === 'Getippter Titel' && desc(S).value === 'Getippter Text' && !desc(S).hidden &&
      reason.value === 'Getippter Grund' && !row.hidden && S.asks(), `${titleSaid} ${title.value} | ${desc(S).value} | ${reason.value} ${row.hidden}`);
    S.reply = null;
    S.doc.getElementById('pin').click();
    await S.quiet();
    S.doc.getElementById('sw-test').click();
    await S.quiet();
    const held = reason.value;
    for (const el of [title, desc(S), reason]) { el.focus(); await leave(S, el); }
    check('Danach speichert das naechste Verlassen jedes Feldes; ein Neuzeichnen dazwischen aendert den Grund nicht',
      held === 'Getippter Grund' && S.item.title === 'Getippter Titel' && S.item.description === 'Getippter Text' && S.item.rejected_reason === 'Getippter Grund' &&
      row.hidden && !S.asks() && !S.drafts().length, `${held} ${S.item.title} ${S.item.description} ${S.item.rejected_reason} ${row.hidden} ${S.drafts()}`);
    S.reply = () => answer({ error: 'Ändern dürfen nur der Verfasser und der Admin.' }, 403);
    title.focus();
    S.type(title, 'Fremder Titel');
    await leave(S, title);
    S.doc.querySelector('#rej-badge .ed').click();
    reason.value = 'Fremder Grund';
    await leave(S, reason);
    check('Ohne Recht (403) stehen die gespeicherten Werte wieder da', title.value === 'Getippter Titel' && row.hidden && !S.asks(),
      `${title.value} ${row.hidden}`);
    S.close();
  }

  /* ---- Fotos im Browser ---- */
  const file = (w, name, type, size = 10) => {
    const f = new w.File(['x'], name, { type });
    Object.defineProperty(f, 'size', { value: size });
    return f;
  };
  const MB = 1048576;
  const pick = (S, files) => {
    const input = S.doc.getElementById('file');
    Object.defineProperty(input, 'files', { configurable: true, value: files });
    input.dispatchEvent(new S.w.Event('change'));
  };
  const dropText = (S) => S.doc.getElementById('drop-text').textContent;
  const bundles = (S) => S.sent('/api/items/1/photos').map(r => r.body.getAll('photos').map(f => f.name));

  group('Fotos: Pakete bis 50 MB und 40 Stueck, ein Fehler haelt die folgenden nicht auf');
  {
    const S = await openEntry();
    const parts = (sizes) => S.w.photoBundles(sizes.map((mb, i) => ({ name: `${i}`, size: mb * MB }))).map(b => b.length);
    const cases = [[Array(25).fill(4.5), [11, 11, 3]], [Array(85).fill(0.1), [40, 40, 5]], [[60, 1, 60, 60], [1, 1, 1, 1]],
      [[25, 25, 1], [2, 1]], [[], []], [[80], [1]]];
    const got = cases.map(([sizes]) => parts(sizes));
    check('Hoechstens 50 MB und 40 Stueck je Paket, mindestens eine Datei', equal(got, cases.map(c => c[1])), JSON.stringify(got));

    const saved = (r, bad = []) => answer({ ...S.item, ...(bad.length ? { unreadable: bad } : {}) }, 201);
    S.reply = (r) => {
      if (r.url !== '/api/items/1/photos') return null;
      const names = r.body.getAll('photos').map(f => f.name);
      if (names.includes('b0.jpg')) return answer({ error: 'Unbekannter Fehler.' }, 500);
      if (names.every(n => n.endsWith('.heic'))) return answer({ error: DE['server.imagesOnly'], unreadable: names }, 400);
      return saved(r, names.filter(n => n.endsWith('.heic')));
    };
    pick(S, [file(S.w, 'a1.jpg', 'image/jpeg', 20 * MB), file(S.w, 'IMG_1.heic', 'image/heic', 20 * MB),
      file(S.w, 'b0.jpg', 'image/jpeg', 30 * MB), file(S.w, 'b1.jpg', 'image/jpeg', 10 * MB),
      file(S.w, 'c.heic', '', 30 * MB), file(S.w, 'd.jpg', 'image/jpeg', 30 * MB)]);
    await until(S.w, () => bundles(S).length === 4 && S.toast() && dropText(S) === DE['entry.addMediaHint'], 3000, 'die Pakete').catch(() => {});
    const text = S.toast();
    check('Vier Pakete gehen hinaus, auch nach einem Fehler im zweiten; die Meldung nennt Zahl, unlesbare und gescheiterte Dateien',
      equal(bundles(S), [['a1.jpg', 'IMG_1.heic'], ['b0.jpg', 'b1.jpg'], ['c.heic'], ['d.jpg']]) &&
      text.includes('2 Fotos hinzugefügt') && /IMG_1\.heic und c\.heic/.test(text) && text.includes('JPEG') &&
      /b0\.jpg und b1\.jpg/.test(text) && text.includes('Unbekannter Fehler.') && !!S.doc.querySelector('.toast.err') &&
      everywhere('entry.photosUnreadable', 'entry.heicHint', 'entry.uploadsFailed'), `${JSON.stringify(bundles(S))} · ${text}`);

    S.log.length = 0;
    S.reply = (r) => (r.url === '/api/items/1/photos' ? answer({ error: DE['server.imagesOnly'], unreadable: r.body.getAll('photos').map(f => f.name) }, 400) : null);
    pick(S, Array.from({ length: 8 }, (_, i) => file(S.w, `n${i}.bmp`, 'image/bmp')));
    await until(S.w, () => S.toast().includes('n0.bmp'), 2000, 'die Meldung').catch(() => {});
    check('Nichts lesbar: kein „hinzugefügt“, fuenf Namen und die Zahl der uebrigen, HEIC nur bei HEIC',
      S.toast().includes('n0.bmp, n1.bmp, n2.bmp, n3.bmp, n4.bmp und 3 weitere') && !S.toast().includes('hinzugefügt') && !S.toast().includes('HEIC'), S.toast());
    S.reply = (r) => (r.url === '/api/items/1/photos' ? answer({ error: 'Kein Platz mehr.' }, 507) : null);
    pick(S, [file(S.w, 'x.jpg', 'image/jpeg')]);
    await until(S.w, () => S.toast() === 'Kein Platz mehr.', 2000, 'die Meldung').catch(() => {});
    check('Gelingt gar nichts, steht nur der Grund da', S.toast() === 'Kein Platz mehr.', S.toast());
    S.reply = saved;
    pick(S, [file(S.w, 'y.jpg', 'image/jpeg')]);
    await until(S.w, () => S.toast() === '1 Foto hinzugefügt', 2000, 'die Meldung').catch(() => {});
    check('Alles lesbar: Meldung wie bisher', S.toast() === '1 Foto hinzugefügt' && !S.doc.querySelector('.toast.err'), S.toast());
    S.close();
  }

  group('Fotos: laufende Uploads werden gezaehlt');
  {
    const S = await openEntry();
    const open = [];
    S.reply = (r) => (r.url === '/api/items/1/photos' ? new Promise(done => open.push(() => done(answer(S.item, 201)))) : null);
    pick(S, [file(S.w, 'eins.jpg', 'image/jpeg')]);
    await S.quiet();
    pick(S, [file(S.w, 'zwei.jpg', 'image/jpeg')]);
    await S.quiet();
    const during = dropText(S), asks = S.asks();
    open[0]?.();
    await S.quiet();
    const half = dropText(S), asksHalf = S.asks();
    open[1]?.();
    await S.quiet();
    check('Zwei Uploads zugleich: der Kasten meldet sie bis zum letzten und zeigt danach wieder seinen Satz; so lange fragt die Seite beim Verlassen',
      open.length === 2 && during === DE['entry.uploading'] && asks && half === DE['entry.uploading'] && asksHalf &&
      dropText(S) === DE['entry.addMediaHint'] && !S.asks(), `${during} ${asks} | ${half} ${asksHalf} | ${dropText(S)} ${S.asks()}`);
    S.close();
  }

  /* ---- Ablegen ---- */
  const drag = (S, el, type, files, types = ['Files'], items = []) => {
    const e = new S.w.Event(type, { bubbles: true, cancelable: true });
    e.dataTransfer = { files, types, items, dropEffect: '' };
    el.dispatchEvent(e);
    return e.defaultPrevented;
  };
  group('Ablegen: ganze linke Spalte und Kommentar, andere Dateien mit Meldung');
  {
    const S = await openEntry();
    S.reply = (r) => (r.url === '/api/items/1/photos' ? answer(S.item, 201) : null);
    const $ = (sel) => S.doc.querySelector(sel);
    const column = $('#viewer').parentElement;
    const jpg = () => [file(S.w, 'foto.jpg', 'image/jpeg')];
    const taken = [];
    for (const sel of ['#viewer', '#thumbs', '#drop', '#media .hint']) {
      const el = $(sel);
      const enter = !!el && drag(S, el, 'dragenter', []) && drag(S, el, 'dragover', []), lit = column.classList.contains('over');
      const drop = !!el && drag(S, el, 'drop', jpg());
      await S.quiet();
      taken.push(`${sel} ${enter} ${lit} ${drop} ${column.classList.contains('over')} ${bundles(S).length}`);
    }
    check('Bild, Leiste, Kasten und Hinweis nehmen Dateien an; die Spalte ist dabei umrandet, jede Datei geht einmal hinaus',
      equal(taken, ['#viewer', '#thumbs', '#drop', '#media .hint'].map((sel, i) => `${sel} true true true false ${i + 1}`)) &&
      /\.media-col\.over/.test(css), taken.join(' | '));
    drag(S, $('#viewer'), 'dragenter', []);
    drag(S, $('#thumbs'), 'dragenter', []);
    drag(S, $('#viewer'), 'dragleave', []);
    const inside = column.classList.contains('over');
    drag(S, $('#thumbs'), 'dragleave', []);
    check('Der Rand bleibt beim Wechsel innerhalb der Spalte und geht beim Verlassen', inside && !column.classList.contains('over'), `${inside}`);
    const n = bundles(S).length;
    const text = drag(S, $('#viewer'), 'dragover', [], ['text/plain']) || drag(S, $('#viewer'), 'drop', [], ['text/plain']);
    const own = $('#viewer img');
    own.dispatchEvent(new S.w.Event('dragstart', { bubbles: true }));
    const self = drag(S, $('#viewer'), 'dragover', [], ['text/uri-list', 'Files']) || drag(S, $('#viewer'), 'drop', jpg(), ['text/uri-list', 'Files']);
    own.dispatchEvent(new S.w.Event('dragend', { bubbles: true }));
    await S.quiet();
    check('Gezogener Text und das eigene Bild der Seite werden nicht angenommen', !text && !self && bundles(S).length === n, `${text} ${self} ${bundles(S).length - n}`);

    drag(S, $('#viewer'), 'drop', [file(S.w, 'brief.pdf', 'application/pdf')]);
    await S.quiet();
    const only = S.toast(), sentOnly = bundles(S).length;
    drag(S, $('#drop'), 'drop', [file(S.w, 'brief.pdf', 'application/pdf'), ...jpg(), file(S.w, 'IMG.HEIC', '')]);
    await until(S.w, () => S.toast().includes('2 Fotos'), 2000, 'die Meldung').catch(() => {});
    check('Eine nicht passende Datei wird mit Namen genannt, die passenden kommen an; eine HEIC ohne Typ gilt als Foto',
      only.includes('brief.pdf') && only.includes(DE['dialog.files']) && sentOnly === n && everywhere('entry.dropWrongKind') &&
      equal(bundles(S).at(-1), ['foto.jpg', 'IMG.HEIC']) && S.toast().includes('2 Fotos hinzugefügt') && S.toast().includes('brief.pdf'), `${only} · ${S.toast()}`);

    const withFolder = async (el, files) => {
      const all = [...files, file(S.w, 'Urlaub', '')];
      drag(S, el, 'drop', all, ['Files'], all.map(f => ({ kind: 'file', getAsFile: () => f, webkitGetAsEntry: () => ({ isDirectory: f.name === 'Urlaub' }) })));
      await S.quiet();
      return S.toast();
    };
    const before1 = bundles(S).length;
    const alone = await withFolder($('#viewer'), []), sentAlone = bundles(S).length;
    const both = await withFolder($('#viewer'), jpg());
    check('Ein Ordner wird abgelehnt, auch neben einem Foto; das Foto kommt an',
      alone === DE['entry.dropFolder'] && sentAlone === before1 && equal(bundles(S).slice(before1), [['foto.jpg']]) &&
      both.includes('1 Foto hinzugefügt') && both.includes(DE['entry.dropFolder']) && !both.includes('Urlaub'), `${alone} · ${both}`);

    const form1 = $('.cmt-form');
    const over = drag(S, $('#ctext'), 'dragenter', []) && drag(S, $('#ctext'), 'dragover', []) && form1.classList.contains('over');
    S.w.URL.createObjectURL ||= () => 'blob:x';
    S.w.URL.revokeObjectURL ||= () => {};
    const dropped = drag(S, $('#ctext'), 'drop', [...jpg(), file(S.w, 'liste.xlsx', 'application/zip')]);
    await S.quiet();
    check('Am Kommentarfeld kommen Bilder als Anhang dazu, eine andere Datei wird genannt',
      over && dropped && !form1.classList.contains('over') && S.doc.querySelectorAll('#cnew-imgs .cmt-img').length === 1 && S.toast().includes('liste.xlsx') &&
      /\.cmt-form\.over/.test(css), `${over} ${dropped} ${S.doc.querySelectorAll('#cnew-imgs .cmt-img').length} ${S.toast()}`);
    const block = S.doc.querySelector('.block[data-block="dateien"]');
    const before = S.log.length;
    S.reply = () => new Promise(() => {});   // der Upload bleibt unterwegs
    const files = drag(S, block, 'dragenter', []) && drag(S, block, 'drop', [file(S.w, 'plan.pdf', 'application/pdf')]);
    await until(S.w, () => S.log.length > before, 2000, 'der Upload').catch(() => {});
    check('Der Block „Dateien“ nimmt seine Dateien weiter selbst', files && S.log.slice(before).every(r => !/photos/.test(r.url)) &&
      !column.classList.contains('over') && S.log[before]?.url === '/api/items/1/uploads', `${files} ${S.log.slice(before).map(r => r.url)}`);
    S.close();
    const F = await openEntry({ entryMine: false, settings: { filters: null, userCount: 2, isAdmin: false, isOwner: false } });
    const foreign = drag(F, F.doc.getElementById('viewer'), 'dragover', []);
    check('Ohne Recht am Eintrag nimmt die Spalte nichts an', !foreign && !F.doc.getElementById('drop'), String(foreign));
    F.close();
  }

  group('Kommentar-Entwurf: Art, Anheften und fehlende Bilder');
  {
    const S = await openEntry();
    const $ = (id) => S.doc.getElementById(id);
    S.w.URL.createObjectURL ||= () => 'blob:x';
    S.w.URL.revokeObjectURL ||= () => {};
    const attach = () => { drag(S, $('ctext'), 'drop', [file(S.w, 'foto.jpg', 'image/jpeg')]); return S.quiet(); };
    await attach();
    const asked = S.asks();
    S.type($('ctext'), 'Bitte pruefen');
    $('ctask').click();
    $('cpin').click();
    await S.again();
    check('Zurueck am Eintrag: Text, „Aufgabe“ und Anheften sind wieder da, statt der Bilder steht der Hinweis',
      $('ctext').value === 'Bitte pruefen' && $('ctask').classList.contains('on') && $('cpin').classList.contains('on') &&
      $('cnew-imgs').textContent === DE['entry.draftImagesGone'] && everywhere('entry.draftImagesGone'),
      `${$('ctext').value} ${$('ctask').className} ${$('cpin').className} ${$('cnew-imgs').textContent}`);
    check('Beim Verlassen der Seite wird auch gefragt, wenn nur Bilder angehaengt sind', asked, String(asked));
    await S.again();
    const twice = $('cnew-imgs').textContent;
    await attach();
    check('Der Hinweis uebersteht ein zweites Mal und geht, sobald ein Bild angehaengt ist',
      twice === DE['entry.draftImagesGone'] && !$('cnew-imgs').textContent && S.doc.querySelectorAll('#cnew-imgs .cmt-img').length === 1, `${twice}`);
    S.reply = (r) => (r.url === '/api/items/1/comments' ? answer(S.item, 201) : null);
    $('cadd').click();
    await S.quiet();
    const body = S.sent('/api/items/1/comments')[0]?.body;
    check('Gesendet wird mit Art und Anheften; danach ist kein Entwurf mehr da',
      body?.get('kind') === 'task' && body?.get('pinned') === '1' && !S.drafts().length && !S.asks() && !$('ctask').classList.contains('on'), `${body?.get('kind')} ${S.drafts()}`);
    $('ckind').click();
    await S.again();
    check('Eine Art ohne Text und Bild ist kein Entwurf', !S.drafts().length && !$('ckind').classList.contains('on'), `${S.drafts()}`);
    S.close();
  }

  group('Faelligkeit: Auswahl im Kalender sofort, Getipptes bei Enter oder beim Verlassen');
  {
    const S = await openEntry();
    S.item.comments = S.item.comments.map(c => (c.id === 65 ? { ...c, dueDate: '2027-01-20' } : c));
    S.reply = (r) => {
      if (r.url !== '/api/comments/65') return null;
      if (r.body.dueDate && r.body.dueDate < '1970') return answer({ error: DE['server.dateTooEarly'] }, 400);
      S.item.comments = S.item.comments.map(c => (c.id === 65 ? { ...c, dueDate: r.body.dueDate } : c));
      return answer(S.item);
    };
    await S.again();
    const row = () => S.doc.querySelector('#cmts .cmt[data-comment="65"]');
    const field = () => row().querySelector('.cmt-due-in');
    const begin = () => { row().querySelector('.cmt-due')?.click(); return field(); };
    const change = (value) => { const f = field(); if (!f) return S.quiet(); f.value = value; f.dispatchEvent(new S.w.Event('input', { bubbles: true })); f.dispatchEvent(new S.w.Event('change', { bubbles: true })); return S.quiet(); };
    const sent = () => S.sent('/api/comments/65').map(r => r.body.dueDate);
    const min = begin()?.min;
    await change('2027-02-03');
    check('Auswahl im Kalender: sofort gespeichert, das Feld schliesst', equal(sent(), ['2027-02-03']) && !field() && min === '1970-01-01', `${sent()} ${min}`);

    S.key(begin(), '1');
    await change('2027-02-01');
    S.key(field(), '5');
    await change('2027-02-15');
    const open = !!field(), during = sent().length;
    S.key(field(), 'Enter');
    await S.quiet();
    check('Getippt: erst Enter speichert, und zwar einmal den ganzen Tag',
      open && during === 1 && equal(sent(), ['2027-02-03', '2027-02-15']) && !field(), `${open} ${during} ${sent()}`);
    S.key(begin(), '7');
    await change('2027-03-07');
    field()?.blur();
    await S.quiet();
    check('Getippt und verlassen: gespeichert', sent().at(-1) === '2027-03-07' && !field(), String(sent()));
    const n = sent().length;
    S.key(begin(), '9');
    await change('2027-03-09');
    S.key(field(), 'Escape');
    await S.quiet();
    begin()?.blur();
    await S.quiet();
    check('Escape verwirft; Verlassen ohne Aenderung speichert nichts', sent().length === n && !field() && row().querySelector('.cmt-due')?.textContent.includes('07.03'), `${sent()}`);
    S.key(begin(), 'Backspace');
    if (field()) Object.defineProperty(field(), 'validity', { value: { badInput: true } });
    await change('');
    field()?.blur();
    await S.quiet();
    check('Ein halb getipptes Datum loescht das alte nicht, sondern wird gemeldet', sent().length === n && S.toast() === DE['server.dueInvalid'], `${sent()} ${S.toast()}`);
    begin();
    await change('');
    check('Leeren im Kalender entfernt das Datum', sent().length === n + 1 && sent().at(-1) === null, String(sent()));
    S.key(begin(), '2');
    await change('0202-01-20');
    field()?.blur();
    await S.quiet();
    check('Ein Jahr vor 1970: die Meldung des Servers', S.toast() === DE['server.dateTooEarly'], S.toast());
    check('Auch der Testtag beginnt am 1. Januar 1970', S.doc.getElementById('tdate')?.min === '1970-01-01', S.doc.getElementById('tdate')?.min);
    S.close();
  }

  /* Haelt die naechste passende Anfrage zurueck, bis `release()` sie an den Server gibt. */
  const hold = (S, fits) => {
    const go = [];
    S.reply = (r) => (fits(r) ? new Promise(done => go.push(() => done(null))) : null);
    return { count: () => go.length, release: async (other = null) => { S.reply = other; go.splice(0).forEach(f => f()); await S.quiet(); } };
  };
  const toList = async (S) => {
    S.w.location.hash = '#/';
    await until(S.w, (x) => !!x.document.getElementById('count') && openRequests(x) === 0, 3000, 'die Uebersicht');
    await S.quiet();
  };
  const toEntry = async (S, n = 1) => {
    S.w.location.hash = `#/item/${n}`;
    await tick(40);
  };
  const entryBack = (S) => until(S.w, entryReady, 3000, 'der Eintrag').then(() => S.quiet());
  const isText = (r) => r.method === 'PUT' && r.body.description !== undefined;
  const isTitle = (r) => r.method === 'PUT' && r.body.title !== undefined;

  group('Beschreibung und Titel: was waehrend des Speicherns geschieht');
  {
    const S = await openEntry();
    let wait = hold(S, isText);
    S.type(openDesc(S), 'Neu mit viel Text');
    await leave(S, desc(S));
    openDesc(S);
    S.key(desc(S), 'Escape');
    await S.quiet();
    await wait.release();
    check('Escape, waehrend gespeichert wird: der gesendete Text gilt, der alte wird nicht zurueckgeschrieben',
      S.item.description === 'Neu mit viel Text' && puts(S).length === 1 && read1(S).textContent === 'Neu mit viel Text' && desc(S).hidden && !S.drafts().length,
      `${S.item.description} ${JSON.stringify(puts(S))}`);

    wait = hold(S, isText);
    S.type(openDesc(S), 'Zweiter Text');
    await leave(S, desc(S));
    S.type(openDesc(S), 'Zweiter Text und Unfertiges');
    S.key(desc(S), 'Escape');
    await wait.release((r) => { if (isText(r)) throw new TypeError('offline'); });
    S.reply = null;
    const n = puts(S).length;
    check('Escape verwirft nur, was nach dem Senden getippt ist', S.item.description === 'Zweiter Text' && n === 2 && desc(S).value === 'Zweiter Text',
      `${S.item.description} ${desc(S).value} ${n}`);

    let fail;
    S.reply = (r) => (isText(r) ? new Promise((done, no) => { fail = () => no(new TypeError('offline')); }) : null);
    S.type(openDesc(S), 'Dritter Text');
    await leave(S, desc(S));
    S.key(openDesc(S), 'Escape');
    fail();
    await S.quiet();
    check('Scheitert das Speichern nach Escape, steht der gesendete Text wieder im offenen Feld',
      !desc(S).hidden && desc(S).value === 'Dritter Text' && S.toast() === DE['login.serverUnreachable'] && S.drafts().length === 1, `${desc(S).value} ${S.toast()} ${S.drafts()}`);
    S.reply = null;
    await leave(S, desc(S));

    wait = hold(S, isText);
    S.type(openDesc(S), 'Vierter Text');
    await leave(S, desc(S));
    S.type(openDesc(S), 'Dritter Text');
    await leave(S, desc(S));
    await wait.release();
    check('Von Hand auf den alten Text zurueckgestellt und verlassen: er wird gespeichert', S.item.description === 'Dritter Text' && !S.drafts().length, `${S.item.description} ${S.drafts()}`);

    // Beim Wechsel des Fensters bleibt das Feld offen und activeElement.
    wait = hold(S, isText);
    openDesc(S);
    S.type(desc(S), 'Fenster eins');
    const away = () => { desc(S).dispatchEvent(new S.w.FocusEvent('focusout', { bubbles: true })); return S.quiet(); };
    await away();
    S.type(desc(S), 'Fenster zwei');
    await away();
    await wait.release();
    check('Weitergeschrieben und das Fenster gewechselt: auch der zweite Text wird gespeichert', S.item.description === 'Fenster zwei' && !S.drafts().length, `${S.item.description} ${S.drafts()}`);
    S.key(desc(S), 'Escape');

    wait = hold(S, isText);
    S.type(openDesc(S), 'Mein Text');
    await leave(S, desc(S));
    const comment = S.doc.getElementById('ctext');
    comment.focus();
    S.item.description = 'Von anderswo';
    await wait.release();
    check('Wer schon einen Kommentar tippt, behaelt den Fokus; der Widerspruch steht im Block und als Meldung da',
      S.doc.activeElement === comment && clash(S)?.hidden === false && desc(S).value === 'Mein Text' && S.toast() === DE['server.descriptionChanged'],
      `${S.doc.activeElement?.id} ${clash(S)?.hidden} ${S.toast()}`);
    clash(S).querySelector('button').click();
    await S.quiet();

    const title = () => S.doc.getElementById('title');
    wait = hold(S, isTitle);
    title().focus();
    S.type(title(), 'Titel neu');
    await leave(S, title());
    title().focus();
    S.key(title(), 'Escape');
    await S.quiet();
    await wait.release();
    title().focus();
    await leave(S, title());
    check('Escape im Titel, waehrend er gespeichert wird: der gesendete Titel gilt',
      S.item.title === 'Titel neu' && title().value === 'Titel neu' && S.log.filter(isTitle).length === 1 && !S.drafts().length, `${S.item.title} ${title().value} ${S.log.filter(isTitle).length} ${S.drafts()}`);
    S.close();
  }

  group('Beschreibung: „Trotzdem speichern“ ersetzt nur den gezeigten Stand');
  {
    const S = await openEntry();
    S.type(openDesc(S), 'Meiner');
    S.item.description = 'Erster Stand';
    await leave(S, desc(S));
    S.item.description = 'Zweiter Stand';
    S.reply = (r) => (r.url === '/api/items/1/comments' ? answer(S.item, 201) : null);
    S.type(S.doc.getElementById('ctext'), 'Dazu etwas');
    S.doc.getElementById('cadd').click();
    await S.quiet();
    clash(S).querySelector('#desc-force').click();
    await S.quiet();
    const held = S.item.description, shown = read1(S).textContent;
    check('Ein dritter Stand kam mit einem Kommentar: die Wahl erscheint noch einmal und zeigt ihn',
      held === 'Zweiter Stand' && shown === 'Zweiter Stand' && clash(S).hidden === false && desc(S).value === 'Meiner', `${held} | ${shown} | ${clash(S).hidden}`);
    clash(S).querySelector('#desc-force').click();
    await S.quiet();
    check('Danach gilt die Wahl', S.item.description === 'Meiner' && clash(S).hidden, S.item.description);
    S.close();
  }

  group('Beschreibung und Titel: weg und zurueck, bevor gespeichert ist');
  {
    const S = await openEntry();
    let wait = hold(S, isText);
    S.type(openDesc(S), 'Teil eins');
    await leave(S, desc(S));
    await toList(S);
    await toEntry(S);
    const early = !!S.doc.getElementById('desc');
    await wait.release();
    await entryBack(S);
    check('Der Eintrag laedt erst, wenn der Text gespeichert ist', !early && S.item.description === 'Teil eins' && read1(S).textContent === 'Teil eins' && !S.drafts().length,
      `${early} ${S.item.description} ${read1(S)?.textContent} ${S.drafts()}`);
    S.type(openDesc(S), 'Teil eins und zwei');
    const kept = S.drafts().length;
    await leave(S, desc(S));
    check('Weiterschreiben gibt danach keinen Widerspruch gegen den eigenen Text', kept === 1 && S.item.description === 'Teil eins und zwei' && clash(S).hidden, `${kept} ${S.item.description}`);

    const title = () => S.doc.getElementById('title');
    wait = hold(S, isTitle);
    title().focus();
    S.type(title(), 'Titel eins');
    await leave(S, title());
    await toList(S);
    await toEntry(S);
    await wait.release();
    await entryBack(S);
    title().focus();
    S.type(title(), 'Titel eins und zwei');
    const titleKept = S.drafts().length;
    await leave(S, title());
    check('Ebenso beim Titel', titleKept === 1 && S.item.title === 'Titel eins und zwei' && !S.drafts().length, `${titleKept} ${S.item.title} ${S.drafts()}`);

    wait = hold(S, isText);
    S.type(openDesc(S), 'Dagegen');
    await leave(S, desc(S));
    await toList(S);
    await toEntry(S);
    S.item.description = 'Von anderswo';
    await wait.release();
    await entryBack(S);
    check('Kommt der Widerspruch erst beim Zurueckkommen, steht die Wahl da und keine Meldung fuers naechste Oeffnen',
      clash(S)?.hidden === false && desc(S).value === 'Dagegen' && read1(S).textContent === 'Von anderswo' && !S.toast(), `${clash(S)?.hidden} ${desc(S)?.value} ${S.toast()}`);
    clash(S)?.querySelector('button').click();

    // Antwortet der Server lange nicht, kommt der Eintrag trotzdem.
    wait = hold(S, isText);
    S.type(openDesc(S), 'Langsam');
    await leave(S, desc(S));
    await toList(S);
    await toEntry(S);
    const came = await until(S.w, entryReady, 5000, 'der Eintrag trotz laufendem Speichern').then(() => true, () => false);
    if (came) S.type(desc(S), 'Langsam und mehr');
    await wait.release();
    const draft = S.drafts().map(k => JSON.parse(S.w.sessionStorage.getItem(k)).text);
    check('Kommt die Antwort erst, wenn hier schon mehr steht, bleibt dieser Entwurf', came && equal(draft, ['Langsam und mehr']) && S.item.description === 'Langsam', `${draft} ${S.item.description}`);
    if (!came) await entryBack(S);
    await leave(S, desc(S));
    check('Und er wird ohne Widerspruch gegen den eigenen Text gespeichert', clash(S).hidden && S.item.description === 'Langsam und mehr' && !S.drafts().length, `${clash(S).hidden} ${S.item.description} ${S.drafts()}`);

    wait = hold(S, isText);
    S.type(openDesc(S), 'Erster');
    await leave(S, desc(S));
    await toList(S);
    await toEntry(S);
    const both = await until(S.w, entryReady, 5000, 'der Eintrag trotz laufendem Speichern').then(() => true, () => false);
    if (both) {
      S.type(desc(S), 'Erster und zweiter');
      await leave(S, desc(S));
    }
    await wait.release();
    check('Speichern beide Ansichten zugleich, geht der zweite Text nicht verloren', both && desc(S).value === 'Erster und zweiter', `${both} ${desc(S)?.value} ${S.item.description}`);
    S.close();
  }

  group('Beschreibung: „nicht gespeichert“ nur, wenn der Text noch offen ist');
  {
    const S = await openEntry();
    S.type(openDesc(S), 'Meiner');
    S.item.description = 'Anderer';
    await leave(S, desc(S));
    await S.again();   // neue Anmeldung: dieselbe Adresse, kein hashchange
    clash(S).querySelector('#desc-force').click();
    await S.quiet();
    await toList(S);
    check('Nach neuer Anmeldung und „Trotzdem speichern“ kommt beim Weggehen keine Meldung', S.item.description === 'Meiner' && !S.toast().includes(DE['server.descriptionChanged']), S.toast());

    await toEntry(S);
    await entryBack(S);
    S.type(openDesc(S), 'Geheim');
    S.item.description = 'Noch ein anderer';
    await leave(S, desc(S));
    S.w.draftsClear();   // Abmelden; danach meldet sich jemand anders an
    await toList(S);
    check('Nach dem Abmelden erfaehrt der naechste Benutzer nichts vom Text des vorigen', !S.toast(), S.toast());

    await toEntry(S);
    await entryBack(S);
    S.reply = () => { throw new TypeError('offline'); };
    S.type(openDesc(S), 'Vertippt');
    await leave(S, desc(S));
    S.reply = null;
    S.type(desc(S), S.item.description);
    await leave(S, desc(S));
    await toList(S);
    check('Von Hand zurueckgenommen: keine Meldung', !S.toast(), S.toast());
    S.close();
  }

  group('Faelligkeit: der Klick nach dem Tippen kommt an');
  {
    const S = await openEntry();
    S.item.comments = S.item.comments.map(c => (c.id === 65 ? { ...c, dueDate: '2027-01-20', pinned: false } : c));
    S.reply = (r) => {
      if (r.url !== '/api/comments/65') return null;
      S.item.comments = S.item.comments.map(c => (c.id === 65 ? { ...c, ...r.body } : c));
      return answer(S.item);
    };
    await S.again();
    const row = () => S.doc.querySelector('#cmts .cmt[data-comment="65"]');
    row().querySelector('.cmt-due').click();
    const field = row().querySelector('.cmt-due-in');
    S.key(field, '1');
    field.value = '2027-02-15';
    field.dispatchEvent(new S.w.Event('change', { bubbles: true }));
    const pin = row().querySelector('.pin');
    const mouse = (type) => pin.dispatchEvent(new S.w.MouseEvent(type, { bubbles: true, cancelable: true }));
    mouse('mousedown');
    field.blur();
    await tick(30);
    const there = pin.isConnected;
    mouse('mouseup');
    if (there) mouse('click');
    await tick(30);
    const c = S.item.comments.find(x => x.id === 65);
    check('Datum getippt, dann „Anheften“ gedrueckt: beides ist gespeichert', there && c.dueDate === '2027-02-15' && c.pinned === true, `${there} ${c.dueDate} ${c.pinned}`);

    S.item.comments = S.item.comments.map(x => (x.id === 66 ? { ...x, kind: 'task' } : x));
    await S.again();
    const other = () => S.doc.querySelector('#cmts .cmt[data-comment="66"] .cmt-due-in');
    row().querySelector('.cmt-due').click();
    const next = row().querySelector('.cmt-due-in');
    S.key(next, '1');
    next.value = '2027-03-16';
    next.dispatchEvent(new S.w.Event('change', { bubbles: true }));
    next.blur();
    S.doc.querySelector('#cmts .cmt[data-comment="66"] .cmt-due').click();
    await S.quiet();
    check('Datum getippt, dann „Fällig“ der naechsten Aufgabe: deren Feld bleibt offen, das erste Datum steht am Knopf',
      !!other() && S.item.comments.find(x => x.id === 65).dueDate === '2027-03-16' && row().querySelector('.cmt-due').textContent === S.w.fmtDay('2027-03-16') &&
      row().querySelector('.cmt-due').className === 'link-btn cmt-due on due-later', `${!!other()} ${row().querySelector('.cmt-due')?.outerHTML}`);

    // Der Server laesst sich Zeit.
    const isDue = (r) => r.url === '/api/comments/65';
    const due = () => S.item.comments.find(x => x.id === 65).dueDate;
    const typed = (value) => {
      row().querySelector('.cmt-due').click();
      const at = row().querySelector('.cmt-due-in');
      S.key(at, '1');
      at.value = value;
      at.dispatchEvent(new S.w.Event('change', { bubbles: true }));
      return at;
    };
    const slow = (ok = true) => {
      let go;
      S.reply = (r) => (!isDue(r) ? null : new Promise((done, no) => {
        go = () => {
          if (!ok) return no(new TypeError('offline'));
          S.item.comments = S.item.comments.map(x => (x.id === 65 ? { ...x, ...r.body } : x));
          done(answer(S.item));
        };
      }));
      return async () => { S.reply = null; go?.(); await S.quiet(); };
    };
    let go = slow();
    typed('2027-04-17').blur();
    await tick(30);
    const label = row().querySelector('.cmt-due').textContent;
    row().querySelector('.cmt-due').click();
    const reopened = row().querySelector('.cmt-due-in'), shown = reopened.value;
    await go();
    reopened.blur();
    await S.quiet();
    check('Vor der Antwort gleich wieder geoeffnet: das Feld zeigt das neue Datum und schreibt das alte nicht zurueck',
      label === S.w.fmtDay('2027-04-17') && shown === '2027-04-17' && due() === '2027-04-17', `${label} ${shown} ${due()}`);

    go = slow(false);
    typed('2027-05-18').blur();
    await tick(30);
    await go();
    check('Scheitert das Speichern, steht wieder das alte Datum da', row().querySelector('.cmt-due').textContent === S.w.fmtDay('2027-04-17') && !!S.toast(),
      `${row().querySelector('.cmt-due').textContent} ${S.toast()}`);

    const fails = [];
    S.reply = (r) => (isDue(r) ? new Promise((done, no) => fails.push(() => no(new TypeError('offline')))) : null);
    typed('2027-05-18').blur();
    await tick(30);
    typed('2027-05-19').blur();
    await tick(30);
    for (const no of fails) { no(); await tick(30); }
    S.reply = null;
    check('Scheitern zwei Aenderungen nacheinander, steht das zuletzt gespeicherte Datum da',
      fails.length === 2 && row().querySelector('.cmt-due').textContent === S.w.fmtDay('2027-04-17'), `${fails.length} ${row().querySelector('.cmt-due').textContent}`);

    const redraw = () => S.w.eval('UPLOAD_VIEW').commentDone(S.w.JSON.parse(JSON.stringify(S.item)), { text: '-', images: [], count: 0 });
    // Neu gezeichnet aus demselben Stand, wie nach „Abbrechen“ in einem anderen Kommentar.
    await S.again();
    go = slow(false);
    typed('2027-05-20').blur();
    await tick(30);
    S.doc.querySelector('#cmts .cmt[data-comment="61"] .ed').click();
    S.doc.querySelector('#cmts .cmt[data-comment="61"] .cancel').click();
    await tick(30);
    await go();
    check('Auch in einer inzwischen neu gezeichneten Liste', row().querySelector('.cmt-due').textContent === S.w.fmtDay('2027-04-17'), row().querySelector('.cmt-due').textContent);

    // Die Antwort auf das Datum kennt das Anheften noch nicht, das sie ueberholt hat.
    const early = JSON.parse(JSON.stringify(S.item));
    let late;
    S.reply = (r) => (isDue(r) ? new Promise(done => { late = () => done(answer({ ...early, comments: early.comments.map(x => (x.id === 65 ? { ...x, ...r.body } : x)) })); }) : null);
    typed('2027-05-21').blur();
    await tick(30);
    S.item.comments = S.item.comments.map(x => (x.id === 65 ? { ...x, dueDate: '2027-05-21' } : x.id === 66 ? { ...x, kind: 'done' } : x));
    const state = () => S.doc.querySelector('#cmts .cmt[data-comment="66"]').className;
    redraw();
    await tick(30);
    const fresh = state();
    late();
    S.reply = null;
    await S.quiet();
    check('Eine ueberholte Antwort zeichnet keinen aelteren Stand', state() === fresh && row().querySelector('.cmt-due').textContent === S.w.fmtDay('2027-05-21'),
      `${fresh} | ${state()} ${row().querySelector('.cmt-due').textContent}`);

    S.reply = (r) => {
      if (!isDue(r)) return null;
      S.item.comments = S.item.comments.map(x => (x.id === 65 ? { ...x, ...r.body } : x));
      return answer(S.item);
    };
    const old = typed('2027-06-19');
    redraw();
    old.dispatchEvent(new S.w.FocusEvent('blur'));   // der Browser meldet es, sobald das Feld aus der Seite faellt
    await S.quiet();
    check('Wird die Liste bei offenem Feld neu gezeichnet, zeigt sie danach das gespeicherte Datum',
      !old.isConnected && due() === '2027-06-19' && row().querySelector('.cmt-due').textContent === S.w.fmtDay('2027-06-19'), `${due()} ${row().querySelector('.cmt-due').textContent}`);
    S.close();
  }

  group('Kommentar senden und weggehen');
  {
    const S = await openEntry();
    const $ = (id) => S.doc.getElementById(id);
    S.w.URL.createObjectURL ||= () => 'blob:x';
    S.w.URL.revokeObjectURL ||= () => {};
    const isComment = (r) => r.url === '/api/items/1/comments';
    let finish;
    const start = async (text) => {
      S.reply = (r) => (isComment(r) ? new Promise((done, no) => { finish = (ok) => {
        if (!ok) return no(new TypeError('offline'));
        S.item.comments = [...S.item.comments, { ...S.item.comments[0], id: 900 + S.log.length, text, images: [], videos: [], mentions: [] }];
        done(answer(S.item, 201));
      }; }) : null);
      drag(S, $('ctext'), 'drop', [file(S.w, 'foto.jpg', 'image/jpeg')]);
      await S.quiet();
      S.type($('ctext'), text);
      $('ckind').click();
      $('cadd').click();
      await S.quiet();
      await toList(S);
    };
    const box = () => `${$('ctext').value}|${$('cnew-imgs').textContent}|${$('ckind').classList.contains('on')}|${$('cadd').disabled}`;
    await start('Gesendet A');
    finish(true);
    await S.quiet();
    const drafts = S.drafts().length;
    await toEntry(S);
    await entryBack(S);
    check('Kam er an, ist das Feld nach der Rueckkehr leer, ohne Hinweis und ohne Art', drafts === 0 && box() === '||false|false', `${drafts} ${box()}`);

    await start('Gesendet B');
    await toEntry(S);
    await entryBack(S);
    const during = box();
    finish(true);
    await S.quiet();
    check('Zurueck, waehrend er noch gesendet wird: kein zweites Senden, kein Hinweis; danach ist das Feld leer und der Kommentar da',
      during === 'Gesendet B||true|true' && box() === '||false|false' && $('cmts').textContent.includes('Gesendet B') && !S.drafts().length, `${during} · ${box()} ${S.drafts()}`);

    await start('Gesendet C');
    await toEntry(S);
    await entryBack(S);
    finish(false);
    await S.quiet();
    check('Scheitert er, bleibt der Text, und der Hinweis nennt die fehlenden Bilder',
      box() === `Gesendet C|${DE['entry.draftImagesGone']}|true|false` && S.toast() === DE['login.serverUnreachable'], `${box()} ${S.toast()}`);

    await start('Gesendet C');
    await toEntry(S);
    await entryBack(S);
    S.type($('ctext'), 'Schon der naechste');
    finish(true);
    await S.quiet();
    const openBox = box(), open = openBox === 'Schon der naechste||false|false';
    await start('Gesendet D');
    await toEntry(S);
    await entryBack(S);
    S.type($('ctext'), 'Und noch einer');
    await toList(S);
    finish(true);
    await S.quiet();
    await toEntry(S);
    await entryBack(S);
    check('Ein inzwischen begonnener Kommentar bleibt, auch wenn man wieder weg ist, ohne Art und Hinweis des gesendeten', open && box() === 'Und noch einer||false|false', `${openBox} · ${box()} ${S.drafts()}`);

    S.type($('ctext'), '');
    await start('Gesendet E');
    await toEntry(S);
    await entryBack(S);
    S.type($('ctext'), 'Mit eigenem Bild');
    drag(S, $('ctext'), 'drop', [file(S.w, 'eigen.jpg', 'image/jpeg')]);
    await S.quiet();
    await toList(S);
    finish(true);
    await S.quiet();
    await toEntry(S);
    await entryBack(S);
    check('Hatte der begonnene ein eigenes Bild, sagt der Hinweis, dass es fehlt', box() === `Mit eigenem Bild|${DE['entry.draftImagesGone']}|false|false`, box());
    S.type($('ctext'), '');

    // Ohne den Eintrag zu verlassen: Text, Bild und Marken des naechsten Kommentars.
    if ($('ckind').classList.contains('on')) $('ckind').click();
    S.reply = (r) => (isComment(r) ? new Promise(done => { finish = () => done(answer(S.item, 201)); }) : null);
    const shots = () => S.doc.querySelectorAll('#cnew-imgs .cmt-img').length;
    S.type($('ctext'), 'Bericht A');
    drag(S, $('ctext'), 'drop', [file(S.w, 'a.jpg', 'image/jpeg')]);
    $('ckind').click();
    $('cpin').click();
    await S.quiet();
    $('cadd').click();
    await S.quiet();
    S.type($('ctext'), 'Notiz B');
    drag(S, $('ctext'), 'drop', [file(S.w, 'b.jpg', 'image/jpeg')]);
    await S.quiet();
    const both = shots();
    finish();
    await S.quiet();
    check('Waehrend des Sendens weitergeschrieben: das neue Bild bleibt, Art und Anheften gehen mit dem gesendeten',
      both === 2 && shots() === 1 && $('ctext').value === 'Notiz B' && !$('ckind').classList.contains('on') && !$('cpin').classList.contains('on'), `${both} ${shots()} ${box()} ${$('cpin').className}`);
    S.close();
  }

  group('Kommentar bearbeiten: abgelehnte Dateien stehen in der Schlussmeldung');
  {
    const S = await openEntry();
    const own = S.doc.querySelector('#cmts .cmt .ed').closest('.cmt');
    const cid = own.dataset.comment;
    own.querySelector('.ed').click();
    S.reply = (r) => (/\/api\/comments\/\d+\/images$/.test(r.url) ? answer(S.item, 201) : null);
    const area = () => S.doc.querySelector(`#cmts .cmt[data-comment="${cid}"] .cmt-edit`);
    const all = [file(S.w, 'foto.jpg', 'image/jpeg'), file(S.w, 'doc.pdf', 'application/pdf'), file(S.w, 'Urlaub', '')];
    drag(S, area(), 'drop', all, ['Files'], all.map(f => ({ kind: 'file', getAsFile: () => f, webkitGetAsEntry: () => ({ isDirectory: f.name === 'Urlaub' }) })));
    await S.quiet();
    check('Bild, PDF und Ordner zusammen: das Bild ist angehaengt, PDF und Ordner stehen in derselben Meldung',
      S.toast().includes(DE['entry.imagesAttached'].one) && S.toast().includes('doc.pdf') && S.toast().includes(DE['entry.dropFolder']) && !!S.doc.querySelector('.toast.err'), S.toast());
    S.reply = () => { throw new TypeError('offline'); };
    drag(S, area(), 'drop', all.slice(0, 2));
    await S.quiet();
    check('Auch neben einem Fehler', S.toast().includes(DE['login.serverUnreachable']) && S.toast().includes('doc.pdf'), S.toast());
    S.close();
  }

  group('Fotos: neue Anmeldung und Rueckkehr waehrend des Hochladens');
  {
    const S = await openEntry();
    S.reply = (r) => (r.url === '/api/items/1/photos' ? answer(S.item, 201) : null);
    await S.again();   // neue Anmeldung: dieselbe Adresse, kein hashchange
    const paste = new S.w.Event('paste', { bubbles: true, cancelable: true });
    paste.clipboardData = { files: [file(S.w, 'image.png', 'image/png')] };
    S.doc.activeElement?.blur();
    S.doc.body.dispatchEvent(paste);
    await S.quiet();
    let seeks = 0;
    const seek = S.w.seekVideo;
    S.w.seekVideo = () => { seeks++; return true; };
    S.key(S.doc.body, 'ArrowRight');
    S.w.seekVideo = seek;
    check('Nach neuer Anmeldung geht ein eingefuegtes Bild einmal hinaus, und eine Taste wirkt einmal', bundles(S).length === 1 && seeks === 1, `${bundles(S).length} ${seeks}`);

    let finish;
    S.reply = (r) => (r.url === '/api/items/1/photos' ? new Promise(done => { finish = () => {
      S.item.photos = [...S.item.photos, { ...S.item.photos[0], id: 990 }];
      done(answer(S.item, 201));
    }; }) : null);
    const tiles = () => S.doc.querySelectorAll('#thumbs .thumb').length;
    const before = tiles();
    pick(S, [file(S.w, 'neu.jpg', 'image/jpeg')]);
    await S.quiet();
    await toList(S);
    await toEntry(S);
    await entryBack(S);
    const during = dropText(S);
    finish();
    await S.quiet();
    await S.quiet();
    check('Weg und zurueck: der Kasten zeigt den laufenden Upload, danach steht das Foto in der Leiste',
      during === DE['entry.uploading'] && dropText(S) === DE['entry.addMediaHint'] && tiles() === before + 1, `${during} | ${dropText(S)} | ${before} ${tiles()}`);
    S.close();
  }
}

module.exports = run;
if (require.main === module) H.standalone(run, __filename);
