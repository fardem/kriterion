/* Kriterion — Pruefstand: Anmeldung und Mail. */
const H = require('./frame.js');
const { until, buildDom, openRequests, sysSection, DE_TEXTS: DE } = require('./dom.js');

async function run() {
  const { fs, os, path, __dirname, group, check, equal } = H;
  await H.mainServerReady();
  const { spawnSync } = require('child_process');
  const nodemailer = require(path.join(__dirname, 'node_modules', 'nodemailer'));
  const mail = require(path.join(__dirname, 'mail.js'));
  const read = (name) => fs.readFileSync(path.join(__dirname, ...name.split('/')), 'utf8');
  const EN = JSON.parse(read('public/languages/en.json'));
  const TR = JSON.parse(read('public/languages/tr.json'));
  const ALL = { de: DE, en: EN, tr: TR };
  const app = read('public/app.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kriterion-063f-'));
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  const pw = (name) => `${name}-langes-wort-063`;
  const fill = (text, values) => String(text).replace(/\{(\w+)\}/g, (all, k) => values[k] ?? all);

  /* Ein Server mit eingerichtetem Mailzugang an `E`; der Eigentuemer hat eine Adresse. */
  const instance = async (name, E, env, portBase) => {
    const dir = path.join(root, name);
    fs.mkdirSync(dir);
    const S = H.startFurtherServer(dir, env, portBase);
    await S.ready;
    await S.call('POST', '/api/setup', { user: 'chefin', password: pw('chefin') });
    await S.call('PUT', '/api/settings', { languageDefault: 'de' });
    await S.call('PUT', '/api/account', { oldPassword: pw('chefin'), username: 'chefin', email: 'chefin@beispiel.de' });
    if (E) {
      await S.call('POST', '/api/confirm', { password: pw('chefin'), purpose: 'mail', target: null });
      await S.call('PUT', '/api/mail', { provider: 'eigen', server: '127.0.0.1', port: E.port, secure: false,
        user: 'konto', password: 'geheim-063', sender: 'kriterion@beispiel.de' });
    }
    const db = (work) => { const d = H.open(path.join(dir, 'katalog.sqlite')); try { return work(d); } finally { d.close(); } };
    // Ohne Cookie, wie vor der Anmeldung.
    const post = async (url, body) => {
      const r = await fetch(S.base + url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
      return { status: r.status, content: await r.json().catch(() => null) };
    };
    return { S, db, post };
  };
  const letterTo = (E, address) => E.letters().filter(b => b.head.includes(`To: ${address}`));

  /* ---- Mail ---- */
  const E = H.smtpEmpfaenger('klartext');
  const { S, db, post } = await instance('mail', E, { PUBLIC_ADDRESS: 'https://kriterion.beispiel.de' }, 7340);

  group('Mailversand: STARTTLS verlangt TLS');
  {
    const plain = (await S.call('POST', '/api/mail/test', {})).content;
    check('Bietet der Mailserver kein STARTTLS an, bricht die Testmail ab; die Meldung sagt es in einem Satz',
      plain?.ok === false && plain.reason === DE['mail.errNoTls'] && !plain.testedAt, JSON.stringify([plain?.ok, plain?.reason]));
    check('Der Mailserver bekommt weder Benutzername noch Passwort und keine Mail',
      E.seen.length > 0 && !E.seen.some(z => /^(AUTH|MAIL|RCPT|DATA)/i.test(z.row)) && E.letters().length === 0,
      E.seen.map(z => z.row).join(' | '));
    E.kind = 'ok';
    const safe = (await S.call('POST', '/api/mail/test', {})).content;
    const auth = E.seen.filter(z => /^AUTH/i.test(z.row));
    check('Mit STARTTLS geht die Testmail hinaus, die Anmeldung erst nach dem Handshake',
      safe?.ok === true && !!safe.testedAt && auth.length === 1 && auth[0].secured === true,
      `${safe?.ok} ${safe?.reason} ${JSON.stringify(auth.map(z => z.secured))}`);
    const inner = nodemailer.createTransport, seen = [];
    nodemailer.createTransport = (o) => { seen.push(o); return { sendMail: async () => {}, close: () => {} }; };
    try {
      for (const p of [...mail.PROVIDERS, { key: 'eigen', secure: true }])
        await mail.send({ provider: p.key, server: 'mail.beispiel.de', port: 587, secure: p.secure, user: 'a', password: 'b',
          sender: 'a@beispiel.de' }, 'b@beispiel.de', 'x', 'y');
    } finally { nodemailer.createTransport = inner; }
    check('Jeder Anbieter verschluesselt: SSL/TLS von Anfang an oder STARTTLS als Pflicht; das Zertifikat wird immer geprueft',
      seen.length === mail.PROVIDERS.length + 1 && seen.every(o => o.secure !== o.requireTLS && !o.tls && !o.ignoreTLS),
      seen.map(o => `${o.host} ${o.secure} ${o.requireTLS}`).join(' | '));
  }

  group('Mailversand: Absendername, Testmail ohne PUBLIC_ADDRESS, Umbrueche');
  {
    await S.call('PUT', '/api/titles', { publicTitle: 'Prüfkatalog, Süd', appTitle: 'Intern' });
    await S.call('POST', '/api/mail/test', {});
    const from = (b) => decodeURIComponent(((b?.head || '').match(/^From: (.*(?:\n[ \t].*)*)$/m) || ['', ''])[1]
      .replace(/=\?UTF-8\?Q\?([^?]*)\?=/gi, (all, q) => q.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/g, '%$1')));
    check('Der Absender traegt den oeffentlichen Titel als Namen',
      /^"?Prüfkatalog, Süd"? <kriterion@beispiel\.de>$/.test(from(E.letters().pop())), from(E.letters().pop()));
    check('Mit PUBLIC_ADDRESS kuendigt die Testmail die Links per E-Mail an',
      E.letters().pop()?.core.includes(DE['mail.testLinks']), E.letters().pop()?.core);
    const E2 = H.smtpEmpfaenger('ok');
    const bare = await instance('ohne', E2, {}, 7240);
    await bare.S.call('POST', '/api/mail/test', {});
    const letter = E2.letters().pop()?.core || '';
    check('Ohne PUBLIC_ADDRESS nennt sie stattdessen, was fehlt',
      letter.includes(DE['server.noPublicAddress']) && !letter.includes(DE['mail.testLinks']), letter);
    await bare.S.stop();
    await E2.stop();
    const broken = Object.entries(ALL).flatMap(([code, L]) => ['invite', 'reset', 'confirm', 'test']
      .filter(k => /[^\n.:!?}]\n\p{Ll}/u.test(L[`mail.${k}.body`])).map(k => `${code}/${k}`));
    check('Keine Mail bricht in einer der drei Sprachen mitten im Satz um', broken.length === 0, broken.join(' '));
  }

  group('Registrierung: eine gescheiterte Bestaetigungsmail steht im Protokoll und in „Anfragen“');
  {
    const card = async () => (await S.call('GET', '/api/requests')).content;
    const logged = () => S.log().split('\n').filter(z => /Sign-up: confirmation mail/.test(z));
    const ask = (name) => post('/api/signup', { name, address: `${name}@beispiel.de` });
    await S.call('POST', '/api/mail/test', {});
    await S.call('PUT', '/api/signup/toggle', { an: true });
    E.kind = 'abgewiesen';
    const thanks = await ask('eva');
    await H.logUntil(() => S.log(), /Sign-up: confirmation mail/, 3000);
    const refused = await card();
    check('Lehnt der Mailserver die Anmeldung ab, steht eine Zeile mit Grund im Protokoll, ohne Name und Adresse',
      logged().length === 1 && logged()[0].includes(EN['mail.errAuth']) && !/eva/i.test(logged()[0]), logged().join(' | ') || '(keine Zeile)');
    check('„Anfragen“ nennt Zeitpunkt und Grund, ohne Name und Adresse; die Antwort an den Anfragenden bleibt gleich',
      refused?.mailFailed?.reason === DE['mail.errAuth'] && refused.mailFailed.at?.length === 19 && !/eva/.test(JSON.stringify(refused)) &&
      thanks.content?.message === DE['server.signupThanks'], JSON.stringify(refused?.mailFailed));
    check('Ging gar keine Mail hinaus, ist die Anfrage weg', refused?.used === 0 && refused.mailFailed?.kept === false, JSON.stringify(refused?.used));
    E.kind = 'ok';
    await ask('eva');
    await until(null, () => letterTo(E, 'eva@beispiel.de').length > 0, 3000, 'die Bestaetigung').catch(() => {});
    check('Ist der Mailserver wieder in Ordnung, geht dieselbe Anfrage sofort; der Hinweis verschwindet',
      letterTo(E, 'eva@beispiel.de').length === 1 && (await card())?.mailFailed === null && (await card())?.used === 1,
      `${letterTo(E, 'eva@beispiel.de').length} ${JSON.stringify((await card())?.mailFailed)}`);
    E.kind = 'unbekannt';
    await ask('ute');
    await until(null, () => logged().length > 1, 3000, 'die zweite Zeile').catch(() => {});
    const rejected = await card();
    const before = E.seen.length;
    await ask('ute');
    await wait(200);
    check('Lehnt der Mailserver nur den Empfaenger ab, bleibt die Anfrage stehen; ein zweiter Versuch loest keine Mail aus',
      rejected?.used === 2 && rejected.mailFailed?.kept === true && E.seen.length === before, `${rejected?.used} ${E.seen.length - before}`);
    check('Grund ist dann nur der Code: der Text des Mailservers enthielt die Adresse',
      rejected?.mailFailed?.reason === fill(DE['mail.errRejected'], { code: 550 }) && !/ute@/.test(logged()[1] || 'ute@') && /550/.test(logged()[1]),
      `${rejected?.mailFailed?.reason} · ${logged()[1]}`);
    E.kind = 'ok';
    await S.call('POST', '/api/mail/test', {});
    check('Eine gelungene Testmail nimmt den Hinweis weg', (await card())?.mailFailed === null, JSON.stringify((await card())?.mailFailed));
  }

  group('Registrierung: bei kaputtem Mailzugang zaehlen abgewiesene Anfragen zur Grenze');
  {
    const card = async () => (await S.call('GET', '/api/requests')).content;
    const ask = (name) => post('/api/signup', { name, address: `${name}@beispiel.de` });
    const tries = () => E.seen.filter(z => /^AUTH/i.test(z.row)).length;
    const lines = () => S.log().split('\n').filter(z => /Sign-up: confirmation mail/.test(z)).length;
    const { used, cap } = await card();
    const before = tries(), logged = lines();
    const answers = new Set();
    const said = async (name) => { const r = await ask(name); answers.add(`${r.status} ${r.content?.message}`); };
    E.kind = 'abgewiesen';
    for (const n of [1, 2, 3]) {
      await said('ida');
      await until(null, () => lines() === logged + n, 3000, 'die abgewiesene Mail').catch(() => {});
    }
    check('Dieselbe Person darf nach jeder abgewiesenen Mail sofort neu anfragen', tries() - before === 3, String(tries() - before));
    check('Solange noch Anfragen gehen, sagt „Anfragen“ das auch', (await card()).mailFailed?.paused === false, JSON.stringify((await card()).mailFailed));
    for (let i = 0; i < 25; i++) await said(`fremd${i}`);
    await until(null, async () => lines() - logged >= cap - used && (await card()).used === used, 6000, 'das Ende der Versuche').catch(() => {});
    check('Abgewiesene zaehlen wie offene Anfragen: bei der Grenze ist Schluss, die Antwort bleibt fuer alle gleich',
      tries() - before === cap - used && answers.size === 1, `${tries() - before} Versuche statt ${cap - used} · ${[...answers].join(' | ')}`);
    check('„Anfragen“ nennt, dass vorerst keine mehr angenommen wird', (await card()).mailFailed?.paused === true, JSON.stringify((await card()).mailFailed));
    E.kind = 'ok';
    await said('ida');
    const row = db(d => d.prepare("SELECT 1 FROM requests WHERE username = 'ida'").get());
    await S.call('POST', '/api/mail/test', {});
    await said('ida');
    await until(null, () => letterTo(E, 'ida@beispiel.de').length > 0, 3000, 'die Bestaetigung').catch(() => {});
    check('Nach einer gelungenen Testmail geht die naechste Anfrage wieder, vorher nicht',
      !row && letterTo(E, 'ida@beispiel.de').length === 1 && (await card()).mailFailed === null, `${!!row} ${letterTo(E, 'ida@beispiel.de').length}`);
  }

  /* ---- Anmeldung am Server ---- */
  group('Anmeldung: Leerzeichen am Rand des Benutzernamens');
  {
    await S.call('POST', '/api/users', { username: 'mara', password: pw('mara'), email: 'mara@beispiel.de' });
    const tries = [];
    for (const user of ['mara', 'mara ', ' mara', 'Mara', 'ma ra']) tries.push((await post('/api/login', { user, password: pw('mara') })).status);
    check('„mara “ und „ mara“ melden an wie „mara“; Gross- und Kleinschreibung zaehlt weiter',
      equal(tries, [200, 200, 200, 401, 401]), tries.join(' '));
    await post('/api/login', { user: 'mara', password: pw('mara') });
  }

  group('Anmeldung: das Cookie wird einmal am Tag erneuert');
  {
    const cookie = S.cookieValue();
    const token = (cookie.match(/kriterion_session=([0-9a-f]+)/) || [])[1];
    const get = async (url) => (await fetch(S.base + url, { headers: { cookie } })).headers.getSetCookie();
    const age = (when) => db(d => d.prepare(`UPDATE sessions SET last_seen = datetime('now', ?) WHERE token = ?`).run(when, token));
    const both = (set) => equal(set, [
      `kriterion_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000`,
      `kriterion_csrf=${H.csrfFor(cookie)}; Path=/; SameSite=Lax; Max-Age=2592000`]);
    const today = await get('/api/settings');
    age('-1 day');
    const first = await get('/api/settings'), second = await get('/api/items');
    age('-1 day');
    const start = await get('/api/session'), after = await get('/api/session');
    check('Am selben Tag kommt kein Set-Cookie', today.length === 0, today.join(' | '));
    check('Die erste Antwort am naechsten Tag erneuert beide Cookies auf 30 Tage, die zweite nicht mehr',
      both(first) && second.length === 0, `${first.join(' | ')} · ${second.join(' | ')}`);
    check('Auch die Frage beim Start der Seite zaehlt', both(start) && after.length === 0, start.join(' | '));
    const probe = spawnSync(process.execPath, ['-e', `
      const auth = require(${JSON.stringify(path.join(__dirname, 'auth.js'))});
      const { db } = require(${JSON.stringify(path.join(__dirname, 'db.js'))});
      (async () => {
        const u = await auth.createFirstUser('chefin', 'chefin-langes-wort-063');
        const token = auth.createSession(u.id);
        const ask = (headers) => {
          db.prepare("UPDATE sessions SET last_seen = datetime('now', '-1 day')").run();
          const set = [];
          const res = { append: (k, v) => set.push(...v), status: () => ({ json: () => set.push('Absage') }) };
          auth.requireAuth({ headers, socket: {} }, res, () => {});
          return set.map(z => z.replace(/=[0-9a-f]{64}/, '=…'));
        };
        const secure = ask({ cookie: '__Host-kriterion_session=' + token, 'x-forwarded-proto': 'https' });
        const plain = ask({ cookie: 'kriterion_session=' + token });
        db.prepare("UPDATE users SET status = 'locked'").run();
        const locked = ask({ cookie: 'kriterion_session=' + token });
        console.log('ERGEBNIS ' + JSON.stringify({ secure, plain, locked }));
      })();`], { cwd: __dirname, encoding: 'utf8', timeout: 30000, env: { ...process.env, BEHIND_PROXY: '1',
      DATA_DIR: fs.mkdtempSync(path.join(root, 'proxy-')), ENCRYPTION_KEY: H.KEY } });
    const out = JSON.parse((String(probe.stdout).match(/^ERGEBNIS (.*)$/m) || [null, '{}'])[1]);
    check('Hinter dem Proxy beide mit __Host- und Secure, aus dem Heimnetz ohne; ein gesperrter Account bekommt keine',
      equal(out.secure, ['__Host-kriterion_session=…; HttpOnly; Path=/; SameSite=Lax; Secure; Max-Age=2592000',
        '__Host-kriterion_csrf=…; Path=/; SameSite=Lax; Secure; Max-Age=2592000']) &&
      equal(out.plain, ['kriterion_session=…; HttpOnly; Path=/; SameSite=Lax; Max-Age=2592000',
        'kriterion_csrf=…; Path=/; SameSite=Lax; Max-Age=2592000']) && equal(out.locked, ['Absage']),
      JSON.stringify(out) + String(probe.stderr).slice(-300));
  }

  group('Links zum Zuruecksetzen enden mit einem Passwortwechsel');
  {
    const id = ((await S.call('GET', '/api/users')).content?.users || []).find(u => u.username === 'mara')?.id;
    const link = async () => {
      await S.call('POST', '/api/confirm', { password: pw('chefin'), purpose: 'link', target: id });
      return (await S.call('POST', `/api/users/${id}/token`, { purpose: 'reset' })).content?.token;
    };
    const valid = async (token) => (await post('/api/token/check', { token })).status === 200;
    const left = () => db(d => d.prepare('SELECT COUNT(*) n, COUNT(used_at) used FROM tokens WHERE user_id = ?').get(id));
    // Ein eingeloester Link bleibt als Spur stehen.
    await post('/api/token/redeem', { token: await link(), password: pw('mara') });
    const jar = H.jar('', await fetch(S.base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ user: 'mara', password: pw('mara') }) }));
    const own = await link();
    const put = (body) => fetch(S.base + '/api/account', { method: 'PUT', headers: H.withCsrf(jar, { 'content-type': 'application/json' }),
      body: JSON.stringify({ oldPassword: pw('mara'), ...body }) }).then(r => r.status);
    const nameOnly = [await put({ username: 'mara', email: 'mara2@beispiel.de' }), await valid(own)];
    check('Nur eine neue Adresse: der offene Link gilt weiter', equal(nameOnly, [200, true]), nameOnly.join(' '));
    const passwordNew = [await put({ newPassword: pw('mara') + 'x' }), await valid(own)];
    check('Aendert der Benutzer sein Passwort, gilt der offene Link nicht mehr', equal(passwordNew, [200, false]), passwordNew.join(' '));
    const other = await link();
    await S.call('POST', '/api/confirm', { password: pw('chefin'), purpose: 'password', target: id });
    const byAdmin = [(await S.call('PUT', `/api/users/${id}`, { password: pw('mara') })).status, await valid(other)];
    check('Setzt ein Admin das Passwort, ebenso', equal(byAdmin, [200, false]), byAdmin.join(' '));
    check('Der eingeloeste Link bleibt als Zeile stehen', equal(left(), { n: 1, used: 1 }), JSON.stringify(left()));
  }
  await S.stop();
  await E.stop();

  /* ---- Zweiter Faktor ---- */
  group('Zweiter Faktor: Leerzeichen im Code, abgelaufenes Ticket, Wartezeit');
  {
    // Stellt die Uhr des Servers vor, solange die Datei liegt.
    const flag = path.join(root, 'spaeter'), clock = path.join(root, 'uhr.js');
    fs.writeFileSync(clock, `const real = Date.now, fs = require('fs');
      Date.now = () => real() + (fs.existsSync(${JSON.stringify(flag)}) ? 301000 : 0);`);
    const Z = await instance('faktor', null, { NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --require ${clock}` }, 7300);
    const ZF = require(path.join(__dirname, 'twofactor.js'));
    const spaced = (c) => `${c.slice(0, 3)} ${c.slice(3)}`;
    const begin = (await Z.S.call('POST', '/api/two-factor/start', { password: pw('chefin') })).content;
    const code = (step) => ZF.code(begin?.secret || 'A'.repeat(32), ZF.nowStep() + step);
    const on = await Z.S.call('POST', '/api/two-factor/on', { password: pw('chefin'), code: spaced(code(-1)) });
    check('Beim Einschalten gilt „123 456“', on.status === 200 && on.content?.an === true, `${on.status} ${on.content?.error}`);
    const step1 = async () => (await Z.post('/api/login', { user: 'chefin', password: pw('chefin') })).content;
    const one = await step1();
    const two = await Z.post('/api/login/second', { ticket: one?.ticket, code: spaced(code(0)) });
    check('Beim Anmelden ebenso', two.status === 200, `${two.status} ${two.content?.error}`);
    const confirm = await Z.S.call('POST', '/api/confirm', { password: pw('chefin'), code: spaced(code(1)), purpose: 'export', target: null });
    check('Und bei der zweiten Bestaetigung', confirm.status === 200, `${confirm.status} ${confirm.content?.error}`);
    check('„123 4567“ bleibt falsch', ZF.checkCode(begin.secret, `${code(0)}7`) === null && ZF.isCodeForm('123 45') === false, 'angenommen');

    const tries = () => Z.db(d => d.prepare("SELECT COALESCE(SUM(tries), 0) n FROM login_attempts WHERE who LIKE 'ip:%'").get().n);
    const late = await step1();
    check('Das Ticket gilt 5 Minuten, die zweite Bestaetigung weiter 2',
      late?.seconds === 300 && confirm.content?.seconds === 120, `${late?.seconds} ${confirm.content?.seconds}`);
    fs.writeFileSync(flag, '');
    await step1();   // Ein neues Ticket raeumt abgelaufene ab.
    const expired = await Z.post('/api/login/second', { ticket: late?.ticket, code: '000000' });
    const countExpired = tries();
    fs.rmSync(flag);
    check('Ein abgelaufenes Ticket: „Die Anmeldung ist abgelaufen“, kein Fehlversuch',
      expired.status === 401 && expired.content?.error === DE['server.sessionExpired'] && !expired.content.ticket && countExpired === 0,
      `${expired.status} ${expired.content?.error} ${countExpired}`);
    const twice = await Z.post('/api/login/second', { ticket: late?.ticket, code: '000000' });
    const unknown = await Z.post('/api/login/second', { ticket: 'f'.repeat(64), code: '000000' });
    check('Ein unbekanntes oder verbrauchtes Ticket zaehlt weiter', twice.status === 401 && unknown.status === 401 && tries() === 2, String(tries()));
    await Z.S.stop();
  }

  /* ---- Oberflaeche ---- */
  let JSDOM = null;
  try { ({ JSDOM } = require('jsdom')); } catch { JSDOM = null; }
  if (!JSDOM) { check('jsdom ist installiert', false, 'npm install'); return; }
  const ready = (w, id, what = id) => until(w, (x) => !!x.document.getElementById(id) && openRequests(x) === 0, 3000, what);
  const text = (w, sel) => (w.document.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim();
  const put = (w, values) => { for (const [id, v] of Object.entries(values)) H.setField(w.document, id, v); };
  const click = (w, id) => w.document.getElementById(id)?.click();
  const enter = (w, id) => w.document.getElementById(id)?.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  // Antwortet auf `url` anders als der Mock; ohne `body` wie ein Reverse Proxy ohne JSON.
  const answerWith = (w, url, status, body) => {
    const inner = w.fetch;
    w.fetch = (u, opt) => (u === url ? Promise.resolve({ ok: status < 400, status,
      json: async () => { if (body === undefined) throw new SyntaxError('kein JSON'); return body; } }) : inner(u, opt));
    return () => { w.fetch = inner; };
  };
  const loginPage = async (more = {}) => {
    const d = buildDom(JSDOM, { loggedIn: false, browserLanguages: ['en-GB', 'en'], ...more });
    await ready(d.w, 'lb', 'die Anmeldeseite');
    return d;
  };

  group('Vor der Anmeldung: jede Anfrage schickt die angezeigte Sprache');
  {
    const asked = [];
    const record = (d, urls) => { for (const u of urls) asked.push([u, d.sent.filter(s => s.url === u).pop()?.language]); };
    const a = await loginPage({ loginFactor: true, signup: true });
    put(a.w, { lu: 'chefin', lp: 'chefins-wort-100' });
    click(a.w, 'lb');
    await ready(a.w, 'two-factor-code', 'der zweite Schritt').catch(() => {});
    put(a.w, { 'two-factor-code': '000000' });
    click(a.w, 'two-factor-send');
    await until(a.w, (x) => a.sent.some(s => s.url === '/api/login/second') && openRequests(x) === 0, 3000, 'der Code').catch(() => {});
    a.w.eval('showRequest')();
    put(a.w, { 'req-name': 'eva', 'req-mail': 'eva@beispiel.de' });
    click(a.w, 'req-send');
    await ready(a.w, 'req-thanks', 'der Dank').catch(() => {});
    record(a, ['/api/login', '/api/login/second', '/api/signup']);
    a.w.close();
    const b = buildDom(JSDOM, { loggedIn: false, hash: '#/invite/' + 'd'.repeat(64), browserLanguages: ['en-GB', 'en'] });
    await ready(b.w, 'eb', 'die Einladung');
    put(b.w, { ep: 'ein-langes-passwort', ep2: 'ein-langes-passwort' });
    click(b.w, 'eb');
    await until(b.w, (x) => b.sent.some(s => s.url === '/api/token/redeem') && openRequests(x) === 0, 3000, 'das Einloesen').catch(() => {});
    record(b, ['/api/token/check', '/api/token/redeem']);
    b.w.close();
    const c = buildDom(JSDOM, { loggedIn: false, hash: '#/confirm/' + 'd'.repeat(64), browserLanguages: ['en-GB', 'en'] });
    await ready(c.w, 'confirm-back', 'die Bestaetigung');
    record(c, ['/api/signup/confirm']);
    c.w.close();
    check('Anmeldung, zweiter Schritt, Registrierung, Bestaetigung und Einladung: die Vorgabesprache, nicht die des Browsers',
      asked.length === 6 && asked.every(([, l]) => l === 'de'), asked.map(z => z.join('=')).join(' '));
    const s = buildDom(JSDOM, { loggedIn: false, setup: true, browserLanguages: ['tr-TR', 'tr'] });
    await ready(s.w, 'sb', 'die Einrichtung');
    put(s.w, { su: 'erste', sp: 'ein-langes-passwort', sp2: 'ein-langes-passwort' });
    click(s.w, 'sb');
    await until(s.w, (x) => s.sent.some(z => z.url === '/api/setup') && openRequests(x) === 0, 3000, 'die Einrichtung').catch(() => {});
    check('Die Einrichtung schickt die gewaehlte Sprache', s.sent.find(z => z.url === '/api/setup')?.language === 'tr',
      String(s.sent.find(z => z.url === '/api/setup')?.language));
    s.w.close();
  }

  group('Vor der Anmeldung: eine Antwort des Reverse Proxy ohne JSON');
  {
    const status = (n) => fill(DE['error.serverStatus'], { status: n });
    const d = await loginPage({ loginFactor: true, signup: true });
    const { w } = d;
    const shown = [];
    for (const [n, want] of [[502, status(502)], [504, status(504)], [403, DE['error.proxyDenied']]]) {
      const back = answerWith(w, '/api/login', n);
      put(w, { lu: 'chefin', lp: 'chefins-wort-100' });
      click(w, 'lb');
      await until(w, () => text(w, '.login-error') === want, 1000, 'die Meldung').catch(() => {});
      shown.push([text(w, '.login-error') === want, w.document.getElementById('lu')?.value === 'chefin']);
      back();
    }
    check('Die Anmeldung nennt den Status oder den Reverse Proxy; der Benutzername bleibt',
      equal(shown, [[true, true], [true, true], [true, true]]), JSON.stringify(shown) + text(w, '.login-error'));
    put(w, { lu: 'chefin', lp: 'chefins-wort-100' });
    click(w, 'lb');
    await ready(w, 'two-factor-code', 'der zweite Schritt');
    let back = answerWith(w, '/api/login/second', 502);
    put(w, { 'two-factor-code': '123456' });
    click(w, 'two-factor-send');
    await until(w, () => text(w, '.login-error') === status(502), 1000, 'die Meldung').catch(() => {});
    const second = [text(w, '.login-error'), !!w.document.getElementById('two-factor-code')];
    back();
    put(w, { 'two-factor-code': '123456' });
    click(w, 'two-factor-send');
    await until(w, (x) => !x.document.querySelector('.login-card') && openRequests(x) === 0, 3000, 'die Uebersicht').catch(() => {});
    check('Der zweite Schritt bleibt stehen und nennt dasselbe; danach geht derselbe Code',
      equal(second, [status(502), true]) && !w.document.querySelector('.login-card'), JSON.stringify(second) + text(w, '.login-card').slice(0, 80));
    w.close();
    const c = buildDom(JSDOM, { loggedIn: false, hash: '#/invite/' + '9'.repeat(64) });
    await ready(c.w, 'lb', 'die Anmeldeseite');
    back = answerWith(c.w, '/api/signup/confirm', 502);
    c.w.history.replaceState(null, '', '#/confirm/' + 'd'.repeat(64));
    await c.w.eval('showConfirm')('d'.repeat(64));
    check('Der Bestaetigungslink heisst dann nicht „gilt nicht mehr“', text(c.w, '.login-error') === status(502) && !!c.w.document.getElementById('confirm-again'),
      text(c.w, '.login-error'));
    c.w.close();
  }

  group('Zweiter Schritt: zurueck zur Anmeldung, der Benutzername bleibt, die Wartezeit laeuft');
  {
    const at = async () => {
      const d = await loginPage({ loginFactor: true });
      put(d.w, { lu: 'chefin', lp: 'chefins-wort-100' });
      click(d.w, 'lb');
      await ready(d.w, 'two-factor-code', 'der zweite Schritt');
      return d;
    };
    const a = await at();
    const backLink = a.w.document.getElementById('two-factor-back');
    check('„Zurück zur Anmeldung“ steht da', backLink?.textContent === DE['login.backToSignIn'], text(a.w, '.login-card'));
    backLink?.click();
    check('Der Klick fuehrt zur Anmeldung mit dem Benutzernamen',
      a.w.document.getElementById('lu')?.value === 'chefin' && !a.w.document.querySelector('.login-error'), text(a.w, '.login-card').slice(0, 80));
    a.w.close();
    const b = await at();
    answerWith(b.w, '/api/login/second', 401, { error: DE['server.sessionExpired'] });
    click(b.w, 'two-factor-send');
    await ready(b.w, 'lu', 'die Anmeldung').catch(() => {});
    check('Nach Ablauf steht der Benutzername ebenso da',
      b.w.document.getElementById('lu')?.value === 'chefin' && text(b.w, '.login-error') === DE['server.sessionExpired'], b.w.document.getElementById('lu')?.value);
    b.w.close();
    const c = await at();
    answerWith(c.w, '/api/login/second', 429, { error: 'x', retryIn: 75 });
    click(c.w, 'two-factor-send');
    await ready(c.w, 'lu', 'die Anmeldung').catch(() => {});
    check('Greift die Sperre im zweiten Schritt, zaehlt die Anmeldeseite herunter und sperrt „Anmelden“',
      text(c.w, '.login-error') === fill(DE['login.throttledWait'], { wait: fill(DE['server.waitMinSec'], { m: 1, s: 15 }) }) &&
      c.w.document.getElementById('lb')?.disabled === true && c.w.document.getElementById('lu')?.value === 'chefin', text(c.w, '.login-error'));
    c.w.close();
  }

  group('Einladungs- und Bestaetigungslinks: benutzter Link, Link im offenen Tab');
  {
    const gone = '#/invite/' + '9'.repeat(64);
    const a = buildDom(JSDOM, { loggedIn: true, hash: gone });
    await until(a.w, (x) => !!x.document.getElementById('count') && openRequests(x) === 0, 3000, 'die Uebersicht').catch(() => {});
    check('Ein benutzter Link fuehrt mit gueltiger Sitzung in die Uebersicht und sagt es',
      !!a.w.document.getElementById('count') && !a.w.document.getElementById('lu') && text(a.w, '.toast') === DE['login.alreadySignedIn'] &&
      a.w.location.hash === '#/', `${text(a.w, '.toast')} ${text(a.w, '.login-card').slice(0, 80)}`);
    a.w.close();
    const b = buildDom(JSDOM, { loggedIn: false, hash: gone });
    await ready(b.w, 'lu', 'die Anmeldeseite').catch(() => {});
    check('Ohne Sitzung nennt die Anmeldeseite auch die normale Anmeldung',
      text(b.w, '.login-error') === `${DE['server.linkExpired']} ${DE['login.linkUsedHint']}`, text(b.w, '.login-error'));

    b.w.location.hash = '#/invite/' + 'd'.repeat(64);
    await ready(b.w, 'eb', 'das Formular').catch(() => {});
    check('Eine Einladung im offenen Tab der Anmeldeseite oeffnet das Formular',
      !!b.w.document.getElementById('eb') && b.sent.filter(s => s.url === '/api/token/check').length === 2, text(b.w, '.login-card').slice(0, 80));
    b.w.location.hash = '#/bestaetigung/' + 'd'.repeat(64);
    await ready(b.w, 'confirm-ok', 'die Bestaetigung').catch(() => {});
    check('Ein Bestaetigungslink ebenso, auch in der alten Schreibweise', !!b.w.document.getElementById('confirm-ok'), text(b.w, '.login-card').slice(0, 80));
    b.w.close();

    const c = buildDom(JSDOM, {});
    await ready(c.w, 'count', 'die Uebersicht');
    c.w.openModal('<div class="modal">x</div>', () => {}, null);
    c.w.location.hash = '#/invite/' + 'd'.repeat(64);
    await ready(c.w, 'eb', 'das Formular').catch(() => {});
    check('Angemeldet oeffnet er das Formular statt der Uebersicht; offene Dialoge gehen zu',
      !!c.w.document.getElementById('eb') && !c.w.document.getElementById('count') && !c.w.document.querySelector('.backdrop'),
      text(c.w, '#app').slice(0, 80));
    c.w.close();

    const e = buildDom(JSDOM, { settings: { filters: null, font: 120 } });
    await ready(e.w, 'count', 'die Uebersicht');
    const look = () => [e.w.document.body.classList.contains('login'), e.w.document.documentElement.style.fontSize, e.w.document.title].join(' ');
    const before = look();
    const back = [];
    for (const [link, id] of [['invite', 'eb'], ['confirm', 'confirm-ok']]) {
      e.w.location.hash = `#/${link}/` + 'd'.repeat(64);
      await ready(e.w, id, 'die Seite des Links').catch(() => {});
      const there = !!e.w.document.getElementById(id) && look() !== before;
      e.w.location.hash = '#/open';
      await ready(e.w, 'open-list', '„Offene Aufgaben“').catch(() => {});
      back.push(there && look());
    }
    check('Zurueck vom Link gelten wieder Layout, Schriftgroesse und Titel der Anwendung',
      before.startsWith('false 18') && back.every(z => z === before), `${before} | ${back.join(' | ')}`);
    e.w.close();

    const f = buildDom(JSDOM, { loggedIn: true, hash: '#/invite/' + 'd'.repeat(64) });
    await ready(f.w, 'eb', 'das Formular').catch(() => {});
    f.w.location.hash = '#/open';
    await ready(f.w, 'open-list', '„Offene Aufgaben“').catch(() => {});
    check('Mit dem Link geoeffneter Tab: die naechste Adresse oeffnet die Anwendung', !!f.w.document.getElementById('open-list'), text(f.w, '.login-card').slice(0, 80));
    f.w.close();
    const g = buildDom(JSDOM, { loggedIn: false });
    await ready(g.w, 'lu', 'die Anmeldeseite').catch(() => {});
    g.w.location.hash = '#/invite/' + 'd'.repeat(64);
    await ready(g.w, 'eb', 'das Formular').catch(() => {});
    const form = !!g.w.document.getElementById('eb');
    g.w.location.hash = '#/';
    await ready(g.w, 'lu', 'die Anmeldeseite').catch(() => {});
    check('Abgemeldet fuehrt „Zurück“ vom Link auf die Anmeldeseite, ohne Fehlermeldung',
      form && !!g.w.document.getElementById('lu') && !text(g.w, '.login-error'), `${form} ${text(g.w, '.login-card').slice(0, 80)}`);

    // Die Antwort auf `url` kommt erst mit dem Aufruf, mit `fail` keine.
    const later = (w, url, fail) => {
      const base = w.fetch;
      let go = () => {};
      w.fetch = (u, opt) => (u === url ? new Promise((done, no) => { go = () => (fail ? no(new TypeError('offline')) : done(base(u, opt))); }) : base(u, opt));
      return async () => { w.fetch = base; go(); await wait(60); };
    };
    let answer = later(g.w, '/api/session');
    g.w.location.hash = '#/invite/' + 'd'.repeat(64);
    await ready(g.w, 'eb', 'das Formular').catch(() => {});
    g.w.location.hash = '#/';
    await wait(20);
    g.w.location.hash = '#/invite/' + 'd'.repeat(64);
    await wait(60);
    await answer();
    check('„Zurück“ und gleich „Vor“: das Formular bleibt stehen', !!g.w.document.getElementById('eb') && !g.w.document.getElementById('lu'), text(g.w, '.login-card').slice(0, 80));
    g.w.close();

    const h = buildDom(JSDOM, { settings: { filters: null, font: 120 } });
    await ready(h.w, 'count', 'die Uebersicht');
    const stands = () => [h.w.document.body.classList.contains('login'), h.w.document.documentElement.style.fontSize, h.w.document.title,
      h.w.location.hash, !!h.w.document.getElementById('open-list')].join(' ');
    h.w.location.hash = '#/open';
    await ready(h.w, 'open-list', '„Offene Aufgaben“').catch(() => {});
    const open = stands();
    const slow = [];
    for (const [link, url, fail] of [['invite', '/api/token/check'], ['confirm', '/api/signup/confirm'],
      ['invite', '/api/token/check', true], ['confirm', '/api/signup/confirm', true]]) {
      answer = later(h.w, url, fail);
      h.w.location.hash = `#/${link}/` + 'd'.repeat(64);
      await wait(40);
      h.w.location.hash = '#/open';
      await until(h.w, (x) => !!x.document.getElementById('open-list'), 3000, '„Offene Aufgaben“').catch(() => {});
      await answer();
      slow.push(stands());
    }
    check('Kommt die Antwort zum Link erst, wenn man schon zurueck ist, bleibt die Ansicht stehen',
      open.startsWith('false 18') && slow.every(z => z === open), `${open} | ${slow.join(' | ')}`);

    // Abgelaufen, dann in einem anderen Tab wieder angemeldet.
    h.w.eval('showLogin')('');
    h.w.location.hash = '#/';
    await ready(h.w, 'count', 'die Uebersicht').catch(() => {});
    h.w.location.hash = '#/open';
    await ready(h.w, 'open-list', '„Offene Aufgaben“').catch(() => {});
    check('Nach der Anmeldung in einem anderen Tab steht die naechste Ansicht nicht im Layout der Anmeldeseite', stands() === open, `${stands()} | ${open}`);
    h.w.close();

    const k = buildDom(JSDOM, { loggedIn: true, hash: '#/confirm/' + 'd'.repeat(64) });
    await ready(k.w, 'confirm-ok', 'die Bestaetigung').catch(() => {});
    const done = !!k.w.document.getElementById('confirm-ok');
    k.w.location.hash = '#/open';
    await ready(k.w, 'open-list', '„Offene Aufgaben“').catch(() => {});
    check('Nach dem Bestaetigen im selben Tab oeffnet die naechste Adresse die Anwendung', done && !!k.w.document.getElementById('open-list'), `${done} ${text(k.w, '.login-card').slice(0, 80)}`);
    k.w.close();
  }

  group('Enter speichert in „Mein Account“, „Passwort“, „Neuer Benutzer“ und im Codefeld');
  {
    const d = buildDom(JSDOM, { hash: '#/system' });
    const { w } = d;
    await until(w, (x) => !!x.document.querySelector('.sys-grid') && openRequests(x) === 0, 3000, 'die Einstellungen');
    const dialogs = [];
    for (const id of ['acc-user', 'acc-mail']) {
      enter(w, id);
      dialogs.push(!!w.document.getElementById('confirm-pass'));
      w.document.querySelector('.backdrop [data-no]')?.click();
    }
    check('„Mein Account“: Enter in beiden Feldern oeffnet die Passwortfrage', equal(dialogs, [true, true]), dialogs.join(' '));
    put(w, { 'acc-old': 'altes-wort-100', 'acc-new': 'neues-wort-1000', 'acc-new2': 'neues-wort-1000' });
    enter(w, 'acc-new2');
    await until(w, (x) => openRequests(x) === 0, 3000, 'das Speichern').catch(() => {});
    check('„Passwort“: Enter speichert', d.sent.some(s => s.url === '/api/account' && s.method === 'PUT' && s.body?.newPassword === 'neues-wort-1000'), 'keine Anfrage');
    await until(w, (x) => !!x.document.getElementById('two-factor-on') && openRequests(x) === 0, 3000, 'der zweite Faktor');
    w.eval('showSecret')({ secret: 'A'.repeat(32), groups: 'AAAA', row: 'otpauth://x', digits: 6, seconds: 30 });
    const field = w.document.getElementById('two-factor-check');
    check('Das Codefeld der Einrichtung nimmt „123 456“ ganz auf', field?.maxLength >= 7, String(field?.maxLength));
    put(w, { 'two-factor-check': '123 456' });
    enter(w, 'two-factor-check');
    check('Im Codefeld: Enter wirkt wie „Einschalten“', !!w.document.getElementById('confirm-pass'), 'kein Dialog');
    w.document.querySelector('.backdrop [data-no]')?.click();
    await sysSection(w, 'users');
    put(w, { 'user-name': 'neu', 'user-mail': 'neu@beispiel.de' });
    enter(w, 'user-mail');
    await until(w, (x) => openRequests(x) === 0, 3000, 'das Anlegen').catch(() => {});
    check('„Neuer Benutzer“: Enter legt an', d.sent.some(s => s.url === '/api/users' && s.method === 'POST' && s.body?.username === 'neu'), 'keine Anfrage');
    w.close();
  }

  group('Karten: Hinweis in „Anfragen“, Satzende am Link, ein Hinweis unter den Wiederherstellungscodes');
  {
    const d = buildDom(JSDOM, { requestsStatus: { an: true, deliveryReady: true, deliveryReason: '', cap: 20, hours: 24, requests: [],
      mailFailed: { at: '2026-12-24 09:00:00', reason: DE['mail.errAuth'], kept: false } } });
    const { w } = d;
    await ready(w, 'count', 'die Uebersicht');
    await sysSection(w, 'users');
    const box = () => text(w, '#signup-mail-failed');
    check('„Anfragen“ nennt Zeit und Grund und dass die Anfrage neu gestellt werden kann',
      box().includes(DE['mail.errAuth']) && box().includes(w.eval('fmtDate')('2026-12-24 09:00:00')) && box().includes(DE['card.signupMailGone']), box());
    w.eval('drawRequests')({ an: true, used: 1, cap: 20, hours: 24, requests: [], mailFailed: { at: '2026-12-24 09:00:00', reason: 'x', kept: true } });
    check('Blieb die Anfrage stehen, nennt er die Wartezeit', box().includes(fill(DE['card.signupMailKept'], { hours: 24 })), box());
    w.eval('drawRequests')({ an: true, used: 0, cap: 20, hours: 24, requests: [], mailFailed: { at: '2026-12-24 09:00:00', reason: 'x', kept: false, paused: true } });
    check('Sind es zu viele, sagt er, dass erst eine Testmail neue Anfragen zulaesst',
      [DE, EN, TR].every(L => L['card.signupMailPaused']) && box().includes(fill(DE['card.signupMailPaused'], { hours: 24 })) && !box().includes(DE['card.signupMailGone']), box());
    w.eval('drawRequests')({ an: true, used: 0, cap: 20, hours: 24, requests: [], mailFailed: null });
    check('Ohne gescheiterte Mail steht er nicht da', box() === '' && !!w.document.getElementById('signup-mail-failed'), box());
    const row = (reason) => { w.eval('showLink')({ token: 'd'.repeat(64), delivery: 'fehlgeschlagen', deliveryReason: reason }); return text(w, '.user-send-fail'); };
    check('Der Grund am Link endet mit genau einem Punkt, auch ein Text des Mailservers ohne Punkt',
      row(DE['mail.errAuth']).includes(`${DE['mail.errAuth']} ${DE['card.passLinkByHand']}`) &&
      row('Message failed: 550 abgelehnt').includes(`550 abgelehnt. ${DE['card.passLinkByHand']}`), `${row(DE['mail.errAuth'])} | ${row('Message failed: 550 abgelehnt')}`);
    w.close();
    check('Unter den Wiederherstellungscodes steht ohne Rechte nur noch ein Satz',
      Object.values(ALL).every(L => !('card.twoFactorAskAdmin' in L)) && !app.includes('twoFactorAskAdmin'), 'twoFactorAskAdmin');
    check('Der Dialog sagt, wann ein frueherer Link endet: mit dem Einloesen des neuen',
      /sobald der neue eingelöst ist/.test(DE['card.oldLinkVoid']) && /once the new one is used/.test(EN['card.oldLinkVoid']) &&
      /Yeni bağlantı kullanıldığında/.test(TR['card.oldLinkVoid']), [DE, EN, TR].map(L => L['card.oldLinkVoid']).join(' | '));
    check('Tuerkisch heisst die Karte wie ueberall „Kullanıcılar“', TR['card.users'] === 'Kullanıcılar' && TR['card.checkUsers'] === TR['card.users'], TR['card.users']);
  }

  group('Eine stehende Meldung rueckt nach oben, sobald ein Dialog aufgeht');
  {
    const css = read('public/style.css');
    const at = (part) => css.indexOf(part);
    check('Bei offenem Dialog steht jede Meldung oben, auch eine aeltere; die Regel schlaegt die der Vergleichsleiste',
      /\nbody \.toast\.top, body:has\(\.backdrop\) \.toast \{ top: calc\(16px \+ env\(safe-area-inset-top\)\); bottom: auto; \}/.test(css) &&
      at('body:has(.backdrop) .toast {') > at('body:has(.cmp-bar) .toast {'), 'Regel fehlt');
  }
  fs.rmSync(root, { recursive: true, force: true });
}

module.exports = run;
if (require.main === module) H.standalone(run, __filename);
