/* Kriterion — Pruefstand: Einstellungen. */
const H = require('./frame.js');
const D = require('./dom.js');
const { buildDom, until, openRequests, sysSection } = D;

async function run() {
  const { fs, os, path, __dirname, group, check } = H;
  const wait = (ms) => new Promise(r => setTimeout(r, ms));
  await H.mainServerReady();
  let JSDOM = null;
  try { ({ JSDOM } = require('jsdom')); } catch { JSDOM = null; }
  const read = (name) => fs.readFileSync(path.join(__dirname, ...name.split('/')), 'utf8');
  const DE = JSON.parse(read('public/languages/de.json'));
  const EN = JSON.parse(read('public/languages/en.json'));
  const threeLanguages = [{ code: 'de', name: 'Deutsch', isDefault: true, active: true },
    { code: 'en', name: 'English', isDefault: false, active: true },
    { code: 'tr', name: 'Türkçe', isDefault: false, active: true }];
  const overviewReady = (x) => !!x.document.getElementById('count') && openRequests(x) === 0;
  const calm = (w, what) => until(w, (x) => openRequests(x) === 0, 3000, what).catch(() => {});
  const section = async (key, more = {}, extra = {}) => {
    const d = buildDom(JSDOM, { settings: { filters: null, language: 'de', languages: threeLanguages, ...more }, ...extra });
    d.w.scrollBy = () => {};
    await until(d.w, overviewReady, 3000, 'die Uebersicht');
    await sysSection(d.w, key);
    return d;
  };
  const key = (w, el, name) => el?.dispatchEvent(new w.KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));
  const event = (w, el, name) => el?.dispatchEvent(new w.Event(name, { bubbles: true, cancelable: true }));
  const type = (w, el, value) => { if (!el) return; el.focus(); el.value = value; event(w, el, 'input'); };
  // Antworten dieser Wege kommen erst nach `ms`, wie ueber eine langsame Leitung.
  const slowly = (w, pattern, ms) => {
    const base = w.fetch;
    w.fetch = (url, opt) => (pattern.test(String(url)) ? wait(ms).then(() => base(url, opt)) : base(url, opt));
  };

  group('Bestand: Escape verwirft, zwei Namen nacheinander, gleicher Name in zwei Sprachen');
  {
    const { w, sent } = await section('inventory');
    const doc = w.document;
    const rowOf = (id) => doc.querySelector(`#mcats .mrow[data-mid="${id}"]`);
    const pen = (id) => { rowOf(id)?.querySelector('.ed')?.click(); return rowOf(id)?.querySelector('.medit'); };
    const puts = () => sent.filter(r => r.method === 'PUT' && /product-categories/.test(r.url));
    const dropped = pen(21);
    type(w, dropped, 'Werkz');
    key(w, dropped, 'Escape');
    await until(w, (x) => !x.document.querySelector('.medit') && openRequests(x) === 0, 3000, 'die Liste').catch(() => {});
    // jsdom loest beim Entfernen eines Felds kein blur aus, der Browser schon.
    event(w, dropped, 'blur');
    await calm(w, 'keine Anfrage');
    check('Escape beim Umbenennen schickt nichts, auch nicht ueber das blur des entfernten Felds; der Name bleibt',
      puts().length === 0 && !doc.querySelector('.toast') && rowOf(21)?.querySelector('.mname')?.textContent === 'Werkzeug',
      JSON.stringify(puts()));

    slowly(w, /product-categories|criteria|tags|settings/, 40);
    const first = pen(21);
    type(w, first, 'Werkzeuge');
    key(w, first, 'Enter');
    const second = pen(22);
    type(w, second, 'Mat');
    await until(w, (x) => !!x.document.querySelector('.toast') && openRequests(x) === 0, 3000, 'der erste Name').catch(() => {});
    await wait(150);
    const stays = !!second?.isConnected && second.value === 'Mat';
    type(w, second, 'Materialien');
    key(w, second, 'Enter');
    await until(w, (x) => !x.document.querySelector('.medit') && openRequests(x) === 0, 3000, 'die neue Liste').catch(() => {});
    check('Antwortet der Server auf den ersten Namen, bleibt das zweite Feld offen; beide Namen kommen vollstaendig an',
      stays && puts().map(r => r.body.name).join('|') === 'Werkzeuge|Materialien' && !doc.querySelector('.medit') &&
      [...doc.querySelectorAll('#mcats .mname')].map(z => z.textContent).join('|') === 'Werkzeuge|Materialien',
      `${stays} ${puts().map(r => r.body.name).join('|')}`);
    w.close();

    // Ohne Verzoegerung: mousedown nimmt dem ersten Feld den Fokus, der Klick trifft danach noch denselben Stift.
    const fast = await section('inventory');
    const row = (id) => fast.w.document.querySelector(`#mcats .mrow[data-mid="${id}"]`);
    row(21).querySelector('.ed').click();
    const field = row(21).querySelector('.medit');
    type(fast.w, field, 'Geraete');
    const target = row(22).querySelector('.ed');
    const mouse = (name) => target.dispatchEvent(new fast.w.MouseEvent(name, { bubbles: true, cancelable: true }));
    mouse('mousedown');
    field.blur();
    await until(fast.w, (x) => !!x.document.querySelector('.toast') && openRequests(x) === 0, 3000, 'der erste Name').catch(() => {});
    await wait(30);
    const sameKnob = target.isConnected;
    mouse('mouseup'); mouse('click');
    await wait(60);
    check('Der Klick auf den Stift der naechsten Zeile oeffnet ihr Feld, auch wenn der erste Name in dem Moment gespeichert ist',
      sameKnob && !!row(22)?.querySelector('.medit') && fast.w.document.activeElement?.className === 'medit',
      `${sameKnob} ${row(22)?.textContent.replace(/\s+/g, ' ').trim()}`);
    fast.w.close();

    const other = await section('inventory');
    [...other.w.document.querySelectorAll('#ncatlang .pill')].find(b => b.firstChild.textContent === 'English')?.click();
    await until(other.w, (x) => x.eval('NAMES_SHOWN') === 'en' && openRequests(x) === 0 && !!x.document.querySelector('#mcats .mfallback'), 3000, 'English').catch(() => {});
    other.w.document.querySelector('#mcats .ed')?.click();
    const same = other.w.document.querySelector('#mcats .medit');
    type(other.w, same, 'Werkzeug');
    key(other.w, same, 'Enter');
    await until(other.w, (x) => !x.document.querySelector('.medit') && openRequests(x) === 0, 3000, 'die Liste').catch(() => {});
    check('Lautet der Name in zwei Sprachen gleich, wird er fuer die gezeigte Sprache eingetragen',
      other.sent.some(r => r.method === 'PUT' && r.body?.name === 'Werkzeug' && r.body?.language === 'en'),
      JSON.stringify(other.sent.filter(r => r.method === 'PUT')));
    other.w.close();
  }

  group('Bestand: das Gewicht geht mit dem neuen Namen hinaus');
  {
    const { w, sent } = await section('inventory');
    const doc = w.document, rowOf = (id) => doc.querySelector(`#mcrits .mrow[data-mid="${id}"]`);
    const puts = () => sent.filter(r => r.method === 'PUT' && /criteria\/\d+$/.test(r.url)).map(r => [r.body.name, r.body.weight, r.body.language].join(':'));
    const rename = (id, name) => { rowOf(id)?.querySelector('.ed')?.click(); const f = rowOf(id)?.querySelector('.medit'); type(w, f, name); return f; };
    const weigh = (id, value) => { const f = rowOf(id)?.querySelector('.mweight-field'); type(w, f, value); event(w, f, 'change'); };
    const done = () => until(w, (x) => !x.document.querySelector('.medit') && openRequests(x) === 0, 3000, 'die Liste').catch(() => {});
    slowly(w, /criteria/, 60);
    key(w, rename(7, 'Geräusch'), 'Enter');
    weigh(7, '2');
    await wait(200);
    await done();
    check('Umbenennen und gleich das Gewicht aendern: beide Anfragen nennen den neuen Namen',
      puts().join(' ') === 'Geräusch::de Geräusch:2:de', puts().join(' '));

    const plain = w.fetch;
    // Das Gewicht kommt erst an, wenn die Liste nach der Umbenennung schon neu dasteht.
    w.fetch = (url, opt) => (/"weight"/.test(opt?.body || '') ? wait(400).then(() => plain(url, opt)) : plain(url, opt));
    const old = rowOf(9);
    key(w, rename(9, 'Am Ende'), 'Enter');
    weigh(9, '1,2');
    await until(w, () => !old.isConnected && openRequests(w) === 0, 2000, 'die neue Liste').catch(() => {});
    const early = rowOf(9)?.querySelector('.mweight-field')?.value;
    await until(w, () => rowOf(9)?.querySelector('.mweight-field')?.value === '1,2' && openRequests(w) === 0, 2000, 'das Gewicht').catch(() => {});
    w.fetch = plain;
    check('Steht die Liste vor der Antwort auf das Gewicht neu da, zeigt sie danach das gespeicherte',
      early === '0,5' && rowOf(9)?.querySelector('.mweight-field')?.value === '1,2', `${early} ${rowOf(9)?.querySelector('.mweight-field')?.value}`);

    [...doc.querySelectorAll('#mcrits-lang .pill')].find(b => b.firstChild.textContent === 'English')?.click();
    await until(w, (x) => x.eval('NAMES_SHOWN') === 'en' && !!x.document.querySelector('#mcrits .mfallback') && openRequests(x) === 0, 3000, 'English').catch(() => {});
    sent.length = 0;
    key(w, rename(8, 'Then'), 'Enter');
    weigh(8, '1,5');
    await wait(200);
    await done();
    check('Ebenso in einer Sprache, die noch keinen Namen hatte', puts().join(' ') === 'Then::en Then:1.5:en', puts().join(' '));

    sent.length = 0;
    const base = w.fetch;
    let refuse = true;
    w.fetch = (url, opt) => (refuse && /criteria\/9$/.test(url) && opt?.method === 'PUT'
      ? Promise.resolve({ ok: false, status: 409, json: async () => ({ error: 'Name vergeben' }) }) : base(url, opt));
    key(w, rename(9, 'Then'), 'Enter');
    // Ein Name in Arbeit haelt die Liste an; die Zeile ist noch die alte.
    rename(7, 'Halb');
    await until(w, (x) => !!x.document.querySelector('.toast.err') && openRequests(x) === 0, 3000, 'die Absage').catch(() => {});
    refuse = false;
    weigh(9, '1,7');
    await wait(200);
    await done();
    check('Lehnt der Server den Namen ab, geht das Gewicht wieder mit dem alten hinaus',
      puts().filter(z => /:1\.7:/.test(z)).join(' ') === 'Am Ende:1.7:de', puts().join(' '));
    w.close();
  }

  group('Neuzeichnen: geaenderte Felder anderer Karten bleiben stehen, die gespeicherte Karte ist neu');
  {
    const d = await section('personal');
    const { w, sent } = d, doc = w.document;
    const at = (id) => doc.getElementById(id);
    const marked = (id) => !!at(id)?.closest('.sys-card')?.classList.contains('unsaved');
    const drawn = (old) => until(w, (x) => !old.isConnected && !!x.document.querySelector('.sys-grid') && openRequests(x) === 0,
      4000, 'die neu gezeichneten Karten').catch(() => {});
    // Laenger als die Zeit bis „Laedt …“, das den alten Inhalt entfernt.
    slowly(w, /^\/api\/account$/, 450);
    type(w, at('acc-mail'), 'neu@beispiel.de');
    type(w, at('acc-old'), 'altes-passwort');
    w.showAgainCodes(['1111-2222', '3333-4444']);
    let grid = doc.querySelector('.sys-grid');
    [...doc.querySelectorAll('#lang .pill')].find(b => b.textContent === 'English')?.click();
    await drawn(grid);
    check('Sprache umschalten laesst geaenderte Felder stehen, die Karten bleiben „nicht gespeichert“',
      w.eval('LANGUAGE') === 'en' && at('acc-mail')?.value === 'neu@beispiel.de' && at('acc-old')?.value === 'altes-passwort' &&
      marked('acc-mail') && marked('acc-old') && at('acc-mail').closest('.sys-card').querySelector('h3').dataset.unsaved === EN['card.unsaved'],
      `${at('acc-mail')?.value} ${at('acc-old')?.value} ${marked('acc-mail')}`);
    check('Die Wiederherstellungscodes bleiben dabei ebenfalls stehen',
      [...doc.querySelectorAll('.two-factor-codes span')].map(z => z.textContent).join(' ') === '1111-2222 3333-4444',
      doc.querySelector('#two-factor-codebox')?.textContent.slice(0, 80));
    type(w, at('acc-mail'), 'chefin@beispiel.de');
    check('Der Ausgangswert ist der gespeicherte: zurueckgetippt ist die Karte nicht mehr geaendert', !marked('acc-mail'), '');

    type(w, at('acc-mail'), 'neu@beispiel.de');
    grid = doc.querySelector('.sys-grid');
    at('acc-save')?.click();
    await until(w, (x) => !!x.document.getElementById('confirm-pass'), 2000, 'die Passwortfrage').catch(() => {});
    await D.confirmImDom(d, 'chefins-wort-100');
    await drawn(grid);
    const kept = [at('acc-old')?.value, marked('acc-old'), at('acc-mail')?.value, marked('acc-mail')];
    type(w, at('acc-new'), 'ganz-neues-wort'); type(w, at('acc-new2'), 'ganz-neues-wort');
    grid = doc.querySelector('.sys-grid');
    at('pw-save')?.click();
    await drawn(grid);
    check('„Mein Account“ speichern laesst das Passwortfeld stehen; „Passwort“ speichern leert die eigenen Felder',
      JSON.stringify(kept) === JSON.stringify(['altes-passwort', true, 'neu@beispiel.de', false]) &&
      sent.some(r => r.method === 'PUT' && r.body?.newPassword === 'ganz-neues-wort') &&
      ['acc-old', 'acc-new', 'acc-new2'].every(id => at(id)?.value === '') && !marked('acc-old'),
      `${JSON.stringify(kept)} ${['acc-old', 'acc-new', 'acc-new2'].map(id => at(id)?.value).join('|')}`);

    w.showSecret({ secret: 'GEZD', groups: 'GEZD', row: 'otpauth://totp/x', digits: 6 });
    type(w, at('two-factor-check'), '123456');
    check('Das Codefeld beim Einschalten des zweiten Faktors macht die Karte nicht zu „nicht gespeichert“', !marked('acc-user'), '');
    w.close();
  }

  group('Vokabular: die Karte Titel bleibt stehen, der Wechsel der Sprache fragt');
  {
    const { w } = await section('installation', { vocabulariesOwn: { de: { entryOne: 'Maschine' }, en: { entryOne: 'Machine' }, tr: {} } });
    const doc = w.document, at = (id) => doc.getElementById(id);
    const drawn = (old) => until(w, (x) => !old.isConnected && !!x.document.querySelector('.sys-grid') && openRequests(x) === 0,
      3000, 'die neu gezeichneten Karten').catch(() => {});
    const pill = (name) => [...doc.querySelectorAll('#vlang .pill')].find(b => b.firstChild.textContent === name);
    const ask = () => until(w, (x) => !!x.document.querySelector('.backdrop [data-yes]'), 1500, 'die Rueckfrage').catch(() => {});
    type(w, at('tp'), 'Neuer Titel');
    type(w, at('v1'), 'Apparat');
    let grid = doc.querySelector('.sys-grid');
    at('vsave')?.click();
    await drawn(grid);
    check('„Vokabular speichern“ laesst den getippten Titel stehen; das Vokabular zeigt den gespeicherten Stand',
      at('tp')?.value === 'Neuer Titel' && at('tp').closest('.sys-card').classList.contains('unsaved') &&
      !at('v1').closest('.sys-card').classList.contains('unsaved'), `${at('tp')?.value} ${at('v1')?.value}`);

    type(w, at('v1'), 'Geraet');
    pill('English')?.click();
    await ask();
    const question = doc.querySelector('.backdrop h2')?.textContent;
    doc.querySelector('.backdrop [data-no]')?.click();
    await wait(60);
    const stays = question === DE['card.discardAsk'] && at('v1')?.value === 'Geraet' && w.eval('NAMES_SHOWN') !== 'en';
    grid = doc.querySelector('.sys-grid');
    pill('English')?.click();
    await ask();
    doc.querySelector('.backdrop [data-yes]')?.click();
    await drawn(grid);
    check('Der Wechsel der Sprache fragt bei geaenderten Woertern; „Abbrechen“ bleibt, „Verwerfen“ zeigt die andere Sprache',
      stays && w.eval('NAMES_SHOWN') === 'en' && at('v1')?.value === 'Machine' && at('tp')?.value === 'Neuer Titel',
      `${question} ${stays} ${at('v1')?.value} ${at('tp')?.value}`);

    type(w, at('v1'), 'Unit');
    grid = doc.querySelector('.sys-grid');
    w.eval("LANGUAGES.find(a => a.code === 'en').active = false; renderSystem()");
    await drawn(grid);
    check('Faellt die gezeigte Sprache aus dem Vorrat, landen ihre Woerter nicht in den Feldern einer anderen',
      !!at('v1') && at('v1').value !== 'Unit' && !at('v1').closest('.sys-card').classList.contains('unsaved'), at('v1')?.value);
    w.close();
  }

  group('Suchmaschinen: Eingetipptes bleibt bei einem Fehler und beim Klick in die Liste');
  {
    const d = await section('installation');
    const { w, sent } = d, doc = w.document, at = (id) => doc.getElementById(id);
    const base = w.fetch;
    let refuse = true;
    w.fetch = (url, opt) => (url === '/api/settings' && opt?.method === 'PUT' && JSON.parse(opt.body).searchOwn
      ? (sent.push({ method: 'PUT', url, body: JSON.parse(opt.body) }), Promise.resolve(refuse
        ? { ok: false, status: 400, json: async () => ({ error: 'Vorlage' }) }
        : { ok: true, status: 200, json: async () => ({ searchProviders: w.eval('SEARCH_PROVIDERS').map(a =>
          a.key === 'eigen2' ? { ...a, name: 'Zweite', template: 'https://zwei.beispiel.de/?q=%s', present: true } : a) }) }))
      : base(url, opt));
    const texts = () => ['se-name-2', 'se-vorlage-2'].map(id => at(id)?.value).join(' ');
    const marked = () => !!at('engines')?.closest('.sys-card')?.classList.contains('unsaved');
    type(w, at('se-name-2'), 'Zweite');
    type(w, at('se-vorlage-2'), 'zwei.beispiel.de/?q=%s');
    const tick = doc.querySelector('#engines .engine[data-k="google"] input');
    tick.checked = true; event(w, tick, 'change');
    await until(w, (x) => !!x.document.querySelector('.toast') && openRequests(x) === 0, 2000, 'die Antwort').catch(() => {});
    const afterTick = [texts(), marked()];
    at('se-save')?.click();
    await until(w, (x) => [...x.document.querySelectorAll('.toast')].some(z => z.textContent.includes('Vorlage')), 2000, 'der Fehler').catch(() => {});
    check('Nach einem Haken in der Liste und nach einem Fehler stehen die Felder noch da, die Karte bleibt „nicht gespeichert“',
      afterTick[0] === 'Zweite zwei.beispiel.de/?q=%s' && afterTick[1] && texts() === 'Zweite zwei.beispiel.de/?q=%s' && marked(),
      `${JSON.stringify(afterTick)} ${texts()} ${marked()}`);
    refuse = false;
    at('se-save')?.click();
    await until(w, () => !marked(), 2000, 'gespeichert').catch(() => {});
    check('Nach dem Speichern zeigen die Felder den Stand des Servers', texts() === 'Zweite https://zwei.beispiel.de/?q=%s' && !marked(), texts());
    await wait(20);   // auch wenn die Karte schon vor der Antwort als gespeichert gilt
    w.close();
  }

  group('Bestaetigung: ein falsches Passwort steht am Feld, der Dialog bleibt offen');
  {
    const d = await section('users', { isAdmin: true, isOwner: true, twoFactor: true });
    const { w, sent } = d, doc = w.document, at = (id) => doc.getElementById(id);
    const row = [...doc.querySelectorAll('#musers .mrow')].find(z => z.querySelector('.mname')?.textContent.includes('carla'));
    const role = row?.querySelector('.user-role-sel');
    if (role) { role.value = 'admin'; event(w, role, 'change'); }
    await until(w, (x) => !!x.document.getElementById('confirm-pass'), 2000, 'die Passwortfrage').catch(() => {});
    const first = at('confirm-pass');
    const labels = ['confirm-pass', 'confirm-code'].every(id => doc.querySelector(`.modal label[for="${id}"]`));
    const errorAt = (id) => at(id)?.closest('.field')?.querySelector('.field-err')?.textContent;
    const press = async () => { doc.querySelector('.backdrop [data-yes]')?.click(); await calm(w, 'die Antwort'); await wait(20); };
    type(w, first, 'falsch-falsch');
    await press();
    check('Rolle aendern mit falschem Passwort: derselbe Dialog, der Fehler am Feld, keine Meldung am Rand, nichts geaendert',
      labels && !!first && at('confirm-pass') === first && errorAt('confirm-pass') === 'Das Passwort stimmt nicht.' && doc.activeElement === first &&
      !doc.querySelector('.toast') && !sent.some(r => r.method === 'PUT' && r.url === '/api/users/3'),
      `${labels} ${errorAt('confirm-pass')} ${doc.querySelector('.toast')?.textContent}`);
    const base = w.fetch;
    let reply = { ok: false, status: 403, json: async () => ({ error: DE['login.codeWrong'], twoFactor: true }) };
    w.fetch = (url, opt) => (url === '/api/confirm' && reply ? (reply === 'offline' ? Promise.reject(new Error('weg')) : Promise.resolve(reply)) : base(url, opt));
    type(w, first, D.DOM_PASSWORD);
    type(w, at('confirm-code'), '000000');
    await press();
    const codeError = errorAt('confirm-code'), passClean = !errorAt('confirm-pass');
    reply = 'offline';
    type(w, at('confirm-code'), '123456');
    await press();
    const lineError = at('confirm-pass') === first && errorAt('confirm-pass');
    check('Ein falscher Code steht am Codefeld; ohne Verbindung bleibt der Dialog ebenfalls offen',
      codeError === DE['login.codeWrong'] && passClean && lineError === DE['login.serverUnreachable'], `${codeError} ${passClean} ${lineError}`);
    reply = null;
    await press();
    check('Mit richtigem Passwort geht es im selben Dialog weiter',
      !at('confirm-pass') && sent.some(r => r.method === 'PUT' && r.url === '/api/users/3' && r.body?.role === 'admin'), '');
    w.close();

    const me = await section('personal');
    const find = (id) => me.w.document.getElementById(id);
    const basePersonal = me.w.fetch;
    let refusal = { ok: false, status: 403, json: async () => ({ error: DE['login.oldPasswordWrong'] }) };
    me.w.fetch = (url, opt) => (url === '/api/account' && opt?.method === 'PUT' && refusal ? Promise.resolve(refusal) : basePersonal(url, opt));
    const save = async (pass) => {
      type(me.w, find('confirm-pass'), pass);
      me.w.document.querySelector('.backdrop [data-yes]')?.click();
      await calm(me.w, 'die Antwort'); await wait(20);
    };
    type(me.w, find('acc-user'), 'chefin2');
    find('acc-save')?.click();
    await until(me.w, (x) => !!x.document.getElementById('confirm-pass'), 2000, 'die Passwortfrage').catch(() => {});
    await save('falsch-falsch');
    const kept = find('confirm-pass')?.closest('.field').querySelector('.field-err')?.textContent;
    refusal = { ok: false, status: 400, json: async () => ({ error: DE['login.usernameTaken'] }) };
    await save(D.DOM_PASSWORD);
    check('„Mein Account“: falsches Passwort bleibt im Dialog, ein vergebener Name schliesst ihn und behaelt die Eingabe',
      kept === DE['login.oldPasswordWrong'] && !find('confirm-pass') && find('acc-user')?.value === 'chefin2' &&
      [...me.w.document.querySelectorAll('.toast')].some(z => z.textContent.includes(DE['login.usernameTaken'])), `${kept} ${!!find('confirm-pass')}`);
    me.w.close();
  }

  group('Bestaetigung: solange die Anfrage laeuft, bleibt der Dialog stehen');
  {
    const d = await section('personal');
    const { w } = d, doc = w.document, at = (id) => doc.getElementById(id);
    const base = w.fetch;
    let answer = null;
    w.fetch = (url, opt) => (url === '/api/account' && opt?.method === 'PUT'
      ? new Promise(r => { answer = (reply) => r(reply || base(url, opt)); }) : base(url, opt));
    const ask = async () => {
      answer = null;
      at('acc-save')?.click();
      await until(w, (x) => !!x.document.getElementById('confirm-pass'), 2000, 'die Passwortfrage').catch(() => {});
      // Ohne `input`, sonst haelt schon der getippte Text den Dialog bei einem Klick daneben offen.
      at('confirm-pass').value = D.DOM_PASSWORD;
      doc.querySelector('.backdrop [data-yes]')?.click();
      await wait(10);
    };
    const tries = [['Escape', () => key(w, at('confirm-pass'), 'Escape')], ['Abbrechen', () => doc.querySelector('.backdrop [data-no]')?.click()],
      ['daneben', () => doc.querySelector('.backdrop')?.click()], ['Zurueck', () => w.history.back()]];
    type(w, at('acc-user'), 'chefin2');
    await ask();
    const open = [];
    for (const [name, act] of tries) { act(); await wait(40); if (!at('confirm-pass')) open.push(name); }
    const sent = !!answer;
    answer?.();
    await until(w, (x) => !x.document.getElementById('confirm-pass') && openRequests(x) === 0, 3000, 'die Antwort').catch(() => {});
    check('Escape, „Abbrechen“, ein Klick daneben und Zurueck schliessen ihn nicht; danach zeigt die Karte das Ergebnis',
      sent && open.length === 0 && w.eval('NAME') === 'chefin2' && !doc.querySelector('.sys-card.unsaved') &&
      doc.querySelector('.toast')?.textContent === DE['list.saved'], `${sent} ${open} ${w.eval('NAME')} ${doc.querySelector('.toast')?.textContent}`);

    await ask();
    answer?.({ ok: false, status: 403, json: async () => ({ error: DE['login.oldPasswordWrong'] }) });
    await until(w, (x) => !!x.document.querySelector('.field-err'), 2000, 'der Fehler').catch(() => {});
    const wrong = !!at('confirm-pass');
    doc.querySelector('.backdrop [data-no]')?.click();
    await wait(10);
    check('Nach einem falschen Passwort laesst er sich wieder schliessen', wrong && !at('confirm-pass'), `${wrong} ${!!at('confirm-pass')}`);

    await ask();
    answer?.({ ok: false, status: 401, headers: { get: () => null }, json: async () => ({}) });
    await until(w, (x) => !!x.document.getElementById('lu'), 2000, 'die Anmeldeseite').catch(() => {});
    await wait(10);
    check('Endet dabei die Sitzung, steht die Anmeldeseite ohne Dialog da',
      !!at('lu') && !doc.querySelector('.backdrop') && !at('app').hasAttribute('inert'), doc.querySelector('.backdrop')?.textContent.slice(0, 60));
    w.close();
  }

  group('Einstellungen: Felder werden vor der Passwortfrage geprueft');
  {
    const d = await section('users', { isAdmin: true, isOwner: true });
    const { w, sent } = d, doc = w.document, at = (id) => doc.getElementById(id);
    const errorAt = (id) => at(id)?.closest('.field')?.querySelector('.field-err')?.textContent;
    const row = [...doc.querySelectorAll('#musers .mrow')].find(z => z.querySelector('.mname')?.textContent.includes('carla'));
    row?.querySelector('.user-pass-btn')?.click();
    await until(w, (x) => !!x.document.getElementById('np-pass'), 2000, 'das neue Passwort').catch(() => {});
    type(w, at('np-pass'), 'kurz');
    doc.querySelector('.backdrop [data-yes]')?.click();
    await wait(30);
    const short = errorAt('np-pass'), asked = !!at('confirm-pass');
    type(w, at('np-pass'), 'lang-genug-1');
    key(w, at('np-pass'), 'Enter');
    await until(w, (x) => !!x.document.getElementById('confirm-pass'), 2000, 'die Passwortfrage').catch(() => {});
    check('„Passwort vorgeben“: ein zu kurzes Passwort steht am Feld, erst danach fragt der Dialog nach dem eigenen',
      short === DE['login.passwordTooShort'].replace('{min}', '10') && !asked && !!at('confirm-pass') && !at('np-pass'), `${short} ${asked}`);
    doc.querySelector('.backdrop [data-no]')?.click();
    await wait(30);

    at('mail-setup')?.click();
    await until(w, (x) => !!x.document.getElementById('mail-dialog'), 2000, 'der Dialog').catch(() => {});
    const provider = at('mail-provider');
    provider.value = 'eigen'; event(w, provider, 'change');
    type(w, at('mail-server'), ''); type(w, at('mail-port'), '99999'); type(w, at('mail-user'), ''); type(w, at('mail-sender'), 'kein-absender');
    at('mail-save')?.click();
    await wait(30);
    const all = ['mail-server', 'mail-port', 'mail-user', 'mail-pass', 'mail-sender'].map(errorAt);
    check('„Mailzugang“: jedes falsche Feld nennt seinen Fehler, der Fokus steht im ersten, das Passwort wird nicht gefragt',
      JSON.stringify(all) === JSON.stringify([DE['mail.serverMissing'], DE['mail.portRange'].replace('{min}', '1').replace('{max}', '65535'),
        DE['mail.userMissing'], DE['mail.passwordMissing'], DE['mail.senderInvalid']]) && !at('confirm-pass') && doc.activeElement === at('mail-server'),
      JSON.stringify(all));
    // Anbieter und Benutzername unveraendert: das gespeicherte Passwort gilt weiter, das leere Feld ist richtig.
    provider.value = 'gmx'; event(w, provider, 'change');
    type(w, at('mail-user'), 'instanz@gmx.de'); type(w, at('mail-sender'), 'anders@gmx.de');
    at('mail-save')?.click();
    await until(w, (x) => !!x.document.getElementById('confirm-pass'), 2000, 'die Passwortfrage').catch(() => {});
    const kept = !!at('confirm-pass');
    doc.querySelectorAll('.backdrop')[1]?.querySelector('[data-no]')?.click();
    await wait(30);
    provider.value = ''; event(w, provider, 'change');
    at('mail-save')?.click();
    await until(w, (x) => !!x.document.getElementById('confirm-pass'), 2000, 'die Passwortfrage').catch(() => {});
    check('Ohne neues Passwort bei gleichem Benutzernamen und bei „kein Versand“ ist nichts zu beanstanden',
      kept && !!at('confirm-pass') && !sent.some(r => r.url === '/api/mail' && r.method === 'PUT'), `${kept} ${!!at('confirm-pass')}`);
    w.close();

    const me = await section('personal');
    const find = (id) => me.w.document.getElementById(id);
    const lineOf = (id) => find(id)?.closest('.field')?.querySelector('.field-err')?.textContent;
    type(me.w, find('acc-mail'), 'ohne-domain@');
    find('acc-save')?.click();
    await wait(30);
    const address = [lineOf('acc-mail'), !!find('confirm-pass')];
    me.w.showSecret({ secret: 'GEZD', groups: 'GEZD', row: 'otpauth://totp/x', digits: 6 });
    find('two-factor-done')?.click();
    await wait(30);
    check('„Mein Account“ und „Zweiter Faktor“: falsche Adresse und leerer Code stehen am Feld, ohne Passwortfrage',
      address[0] === DE['login.emailInvalid'] && !address[1] && lineOf('two-factor-check') === DE['login.codeWrong'] && !find('confirm-pass'),
      `${address} ${lineOf('two-factor-check')}`);
    me.w.close();
  }

  group('Abgleich und Papierkorb: Namen sind zu lesen');
  {
    const maintenance = { unknown: ['a'.repeat(32), 'alt', 'b'.repeat(32), 'notiz.txt', 'c'.repeat(32)].map(name =>
      ({ name, kind: 'file', size: 100, files: null, at: '2026-10-02 08:00:00', free: true, why: 'foreign' })),
    missing: [{ name: 'd'.repeat(32), filename: 'Prüfbericht Akku.pdf', folder: 'Ordner W', item: { id: 1, title: 'Eintrag W' }, place: 'entry', copy: true }],
    dbFree: 0, folder: true, check: { ok: true, quick: ['ok'], keys: [], ms: 480 } };
    const d = await section('database', { isAdmin: true, isOwner: true }, { maintenance });
    const { w, sent } = d, doc = w.document;
    doc.getElementById('maint-run')?.click();
    await until(w, (x) => !!x.document.getElementById('maint-unknown') && openRequests(x) === 0, 3000, 'die Liste').catch(() => {});
    const missing = doc.querySelector('#maint-missing .mrow');
    check('Der volle Name steht im `title`: bei Dateien ohne Verweis, bei fehlenden am Eintrag und an der Datei',
      [...doc.querySelectorAll('#maint-unknown .mname')].every(z => z.title === z.textContent && z.title) &&
      missing?.querySelector('.mname')?.title === 'Eintrag W' && missing.querySelector('.mcount')?.title === 'Prüfbericht Akku.pdf · Ordner W',
      doc.querySelector('#maint-unknown .mname')?.outerHTML);
    const css = read('public/style.css');
    check('Die Erklaerung steht in eigener Zeile, der Name bekommt den Platz; im Papierkorb steht er allein in seiner Zeile und bricht um',
      css.includes('#cleanup-list .mrow, #maint-out .mrow { flex-wrap: wrap;') && css.includes('#cleanup-list .mrow .mfiles, #maint-out .mrow .mfiles { flex: 0 0 100%;') &&
      /#maint-missing \.mrow \.mcount \{ flex: 1 1 0; min-width: 0; overflow: hidden;/.test(css) &&
      /\.mrow\.trash \.mname \{ flex: 1 0 100%; white-space: normal; overflow-wrap: anywhere;/.test(css), '');
    doc.getElementById('maint-all')?.click();
    doc.getElementById('maint-delete')?.click();
    await until(w, (x) => !!x.document.querySelector('.backdrop [data-yes]'), 2000, 'die Rueckfrage').catch(() => {});
    const text = doc.querySelector('.backdrop p')?.textContent;
    doc.querySelector('.backdrop [data-no]')?.click();
    await wait(30);
    doc.querySelectorAll('.maint-pick').forEach((x, i) => { x.checked = i === 1; event(w, x, 'change'); });
    doc.getElementById('maint-delete')?.click();
    await until(w, (x) => !!x.document.querySelector('.backdrop [data-yes]'), 2000, 'die Rueckfrage').catch(() => {});
    const one = doc.querySelector('.backdrop p')?.textContent;
    check('Die Rueckfrage nennt die ersten drei Namen und die Zahl der weiteren; eine einzelne Datei nur mit ihrem Namen',
      text === `${'a'.repeat(32)}, alt, ${'b'.repeat(32)} und 2 weitere. ${DE['card.maintDeleteHint']}` &&
      one === `alt. ${DE['card.maintDeleteHint']}` && !sent.some(r => r.method === 'DELETE'), `${text} | ${one}`);
    w.close();
  }

  group('Karten: Enter speichert, Beschriftungen sind verknuepft, der Fokus bleibt');
  {
    const d = await section('personal', { isAdmin: true, isOwner: true });
    const { w } = d, doc = w.document;
    const named = (ids) => ids.filter(id => !doc.getElementById(id)?.labels?.length);
    let open = named(['acc-user', 'acc-mail', 'acc-old', 'acc-new', 'acc-new2']);
    const pill = (box, at) => doc.getElementById(box)?.querySelectorAll('.pill')[at];
    pill('theme', 1)?.focus();
    pill('theme', 1)?.click();
    await calm(w, 'das Farbschema');
    check('Nach der Wahl eines Farbschemas liegt der Fokus noch auf der Pille; sie ist gewaehlt',
      doc.activeElement === pill('theme', 1) && pill('theme', 1).classList.contains('on') &&
      doc.querySelectorAll('#theme .pill.on').length === 1, doc.activeElement?.outerHTML.slice(0, 80));
    const send = w.fetch;
    const answer = JSON.stringify({ error: 'abgelehnt' });
    w.fetch = (url, opt) => (/"font"/.test(opt?.body || '')
      ? Promise.resolve({ ok: false, status: 500, headers: { get: () => null }, json: async () => JSON.parse(answer), text: async () => answer }) : send(url, opt));
    const size = [...doc.querySelectorAll('#fsize .pill')].findIndex(b => b.classList.contains('on'));
    pill('fsize', 0)?.click();
    const early = pill('fsize', 0)?.classList.contains('on');
    await until(w, (x) => !!x.document.querySelector('.toast.err'), 2000, 'der Fehler').catch(() => {});
    check('Eine Pille wechselt sofort und faellt zurueck, wenn das Speichern scheitert',
      size > 0 && early && pill('fsize', size).classList.contains('on') && doc.querySelectorAll('#fsize .pill.on').length === 1, `${size} ${early}`);
    w.fetch = send;
    const old = pill('lang', 1);
    old?.focus();
    old?.click();
    await until(w, (x) => x.document.querySelector('#lang .pill') !== old && x.document.querySelectorAll('#lang .pill.on')[0]?.textContent === 'English' &&
      openRequests(x) === 0, 3000, 'die Sprache').catch(() => {});
    check('Auch nach dem Wechsel der Sprache, der die ganze Seite neu zeichnet',
      pill('lang', 1) !== old && doc.activeElement === pill('lang', 1), doc.activeElement?.outerHTML.slice(0, 80));
    w.close();

    const s = await section('installation', { isAdmin: true, isOwner: true });
    const sd = s.w.document;
    open = open.concat(['tp', 'ta2'].filter(id => !sd.getElementById(id)?.labels?.length));
    check('Jede Beschriftung in „Mein Account“, „Passwort“ und „Titel“ gehoert zu ihrem Feld', open.length === 0, open.join(', '));
    const puts = () => s.sent.filter(r => r.method === 'PUT');
    const enterIn = async (id, value) => {
      const n = puts().length, field = sd.getElementById(id);
      type(s.w, field, value);
      key(s.w, field, 'Enter');
      await calm(s.w, id);
      return puts().slice(n);
    };
    const title = await enterIn('ta2', 'Werkstatt');
    const words = await enterIn('v2', 'Geraete');
    const engine = await enterIn('se-vorlage-1', 'https://a.example.com/?q=%s');
    const engineName = await enterIn('se-name-1', 'Forum');
    check('Enter in einem Feld speichert „Titel“, „Vokabular“ und „Suchmaschinen“, je genau einmal',
      title.length === 1 && /titles/.test(title[0].url) && words.length === 1 && /vocabulary/.test(JSON.stringify(words[0])) &&
      engine.length === 1 && /searchOwn/.test(JSON.stringify(engine[0])) && engineName.length === 1,
      JSON.stringify([title, words, engine, engineName]).slice(0, 300));
    s.w.close();
  }

  group('Ablagefelder: mit der Tastatur erreichbar, der Import nimmt eine abgelegte Datei an');
  {
    const css = read('public/style.css');
    const hidden = (css.match(/\n\.drop input \{([^}]*)\}/) || [])[1] || '';
    check('Das Dateifeld ist nur unsichtbar, nicht `display: none`; der Fokus zeichnet den Rahmen des Felds',
      !/display/.test(hidden) && /opacity: 0/.test(hidden) && /position: absolute/.test(hidden) &&
      /\n\.drop \{[^}]*position: relative/.test(css) && /\.drop:has\(input:focus-visible\) \{/.test(css), hidden);
    const { w, sent } = await section('backup', { isAdmin: true, isOwner: true });
    const doc = w.document, field = doc.getElementById('imp-drop');
    const dropped = (name, files) => {
      const e = new w.Event(name, { bubbles: true, cancelable: true });
      e.dataTransfer = { files };
      field?.dispatchEvent(e);
      return e.defaultPrevented;
    };
    const over = dropped('dragover', []) && field.classList.contains('over');
    dropped('dragleave', []);
    const left = !field?.classList.contains('over');
    const nothing = dropped('drop', []) && !doc.querySelector('.backdrop');
    const taken = dropped('drop', [new w.File(['{"items":[]}'], 'export.json', { type: 'application/json' })]);
    await until(w, (x) => !!x.document.querySelector('.backdrop'), 2000, 'der Dialog').catch(() => {});
    check('Eine Datei auf „Exportdatei auswählen“ oeffnet den Import-Dialog statt der Datei im Browser; ohne Datei geschieht nichts',
      over && left && nothing && taken && !!doc.querySelector('.backdrop') && !sent.some(r => r.method === 'POST' && /import/.test(r.url)),
      `${over} ${left} ${nothing} ${taken} ${doc.querySelector('.backdrop')?.textContent.slice(0, 80)}`);
    w.close();
    const e = buildDom(JSDOM, { settings: { filters: null, language: 'de' } });
    await until(e.w, overviewReady, 3000, 'die Uebersicht').catch(() => {});
    e.w.location.hash = '#/item/1';
    await until(e.w, (x) => !!x.document.getElementById('drop') && openRequests(x) === 0, 3000, 'der Eintrag').catch(() => {});
    const on = () => [...e.w.document.querySelectorAll('#thumbs .thumb')].findIndex(z => z.classList.contains('current'));
    const before = on();
    e.w.document.getElementById('file')?.focus();
    key(e.w, e.w.document.getElementById('file'), 'ArrowRight');
    check('Mit dem Fokus auf dem Ablagefeld der Fotos blaettern die Pfeiltasten weiter',
      e.w.document.activeElement?.id === 'file' && before === 0 && on() === 1, `${e.w.document.activeElement?.id} ${before} ${on()}`);
    e.w.close();
  }

  group('Import: ist die Sitzung zu Ende, bleibt die Anmeldeseite frei');
  {
    const { w } = await section('backup', { isAdmin: true, isOwner: true });
    const base = w.fetch;
    w.fetch = (url, opt) => (String(url) === '/api/users'
      ? Promise.resolve({ ok: false, status: 401, headers: { get: () => null }, json: async () => ({}) }) : base(url, opt));
    const field = w.document.getElementById('imp');
    Object.defineProperty(field, 'files', { configurable: true, value: [new w.File(['{"items":[]}'], 'export.json', { type: 'application/json' })] });
    event(w, field, 'change');
    await until(w, (x) => !!x.document.getElementById('lu'), 2000, 'die Anmeldeseite').catch(() => {});
    await wait(60);
    check('Der Dialog „Import“ legt sich nicht ueber die Anmeldeseite',
      !!w.document.getElementById('lu') && !w.document.querySelector('.backdrop') && !w.document.getElementById('app').hasAttribute('inert'),
      w.document.querySelector('.backdrop')?.textContent.slice(0, 80));
    w.close();
  }

  group('Mailversand: nach der Testmail stimmen beide Karten, der Erfolg steht gruen');
  {
    const requestsStatus = { an: false, deliveryReady: false, deliveryReason: 'keine Testmail', requests: [], cap: 200, hours: 24 };
    const d = await section('users', { isAdmin: true, isOwner: true }, { publicAddress: 'https://kriterion.beispiel.de', requestsStatus,
      mailStatus: { provider: 'gmx', server: 'mail.gmx.net', port: 587, secure: false, user: 'instanz@gmx.de', sender: 'instanz@gmx.de',
        passwordSet: true, testedAt: '2026-08-20 08:30:00' } });
    const { w, sent } = d, doc = w.document;
    const tested = () => [...doc.querySelectorAll('.kv')].find(z => z.textContent.includes(DE['card.lastTestedOk']))?.querySelector('.v')?.textContent;
    check('„Zuletzt erfolgreich getestet“ steht im Format der Seite und in Ortszeit, nicht als Rohwert',
      tested() === w.fmtDate('2026-08-20 08:30:00') && !/2026-08-20/.test(tested()), tested());
    check('Vorher: „Registrierung einschalten“ fehlt, die Karte nennt den Grund',
      !doc.querySelector('#signup-toggle:not([hidden])') && !!doc.getElementById('signup-notready'), '');
    w.showLink({ token: 'abc123', username: 'neu', purpose: 'invite', delivery: 'aus' });
    const link = () => doc.getElementById('user-link-field')?.value;
    const before = link();
    type(w, doc.getElementById('user-name'), 'halb');
    doc.getElementById('mail-test')?.click();
    requestsStatus.deliveryReady = true; requestsStatus.deliveryReason = '';
    await until(w, (x) => !!x.document.getElementById('signup-toggle') && !!x.document.getElementById('mail-result')?.textContent && openRequests(x) === 0, 3000, 'die Testmail').catch(() => {});
    check('Nach der Testmail nennt „Mailversand“ die neue Zeit und „Anfragen“ bietet das Einschalten an',
      tested() === w.fmtDate('2026-08-25 12:00:00') && !!doc.querySelector('#signup-toggle:not([hidden])') && !doc.getElementById('signup-notready'), tested());
    check('Der Link, der nur einmal zu sehen ist, und das halb ausgefuellte Feld bleiben stehen',
      !!before && link() === before && doc.getElementById('user-name')?.value === 'halb', `${before} ${link()}`);
    const box = doc.querySelector('#mail-result > p');
    check('Der Erfolg steht in `ok-box`, nicht in der roten `warn-box`; ungenutztes CSS dazu ist weg',
      box?.classList.contains('ok-box') && !box.classList.contains('warn-box') && !/mail-ok/.test(read('public/style.css') + read('public/app.js')), box?.className);
    doc.getElementById('signup-toggle')?.click();
    await until(w, () => sent.some(r => r.url === '/api/signup/toggle'), 2000, 'das Einschalten').catch(() => {});
    check('Der neue Knopf schaltet die Registrierung ein', sent.some(r => r.url === '/api/signup/toggle' && r.body?.an === true), '');
    await calm(w, 'die Antwort');
    await wait(20);
    w.close();

    const f = await section('users', { isAdmin: true, isOwner: true }, { publicAddress: 'https://kriterion.beispiel.de', mailError: true });
    f.w.document.getElementById('mail-test')?.click();
    await until(f.w, (x) => !!x.document.getElementById('mail-result')?.textContent, 2000, 'der Fehler').catch(() => {});
    check('Eine gescheiterte Testmail bleibt rot', !!f.w.document.querySelector('#mail-result > .warn-box') &&
      !f.w.document.querySelector('#mail-result > .ok-box'), f.w.document.getElementById('mail-result')?.innerHTML.slice(0, 120));
    f.w.close();
  }

  group('Sicherheitsprotokoll: frisch nach eigenen Vorgaengen, Zeilen auf einer Hoehe');
  {
    const d = await section('users', { isAdmin: true, isOwner: true });
    const { w, sent } = d, doc = w.document;
    const logs = () => sent.filter(r => String(r.url).startsWith('/api/security-log'));
    check('Beim Oeffnen des Reiters eine Abfrage', logs().length === 1, String(logs().length));
    doc.querySelector('#log-filter [data-group="failed"]')?.click();
    await calm(w, 'der Filter');
    type(w, doc.getElementById('user-name'), 'neuer');
    doc.getElementById('user-create')?.click();
    await until(w, () => logs().length > 2, 2000, 'das Protokoll').catch(() => {});
    check('Nach dem Anlegen eines Benutzers holt die Karte das Protokoll neu, mit dem gewaehlten Filter',
      logs().length === 3 && logs()[2].url === '/api/security-log?group=failed', logs().map(r => r.url).join(' '));
    await calm(w, 'keine Anfrage');
    doc.querySelector('#musers .user-x')?.click();
    await until(w, (x) => !!x.document.querySelector('.backdrop [data-yes]'), 2000, 'der Dialog').catch(() => {});
    doc.querySelector('.backdrop [data-yes]')?.click();
    await until(w, (x) => !!x.document.getElementById('confirm-pass'), 2000, 'die Passwortfrage').catch(() => {});
    const n = logs().length;
    const pass = doc.getElementById('confirm-pass');
    if (pass) { pass.value = 'falsch'; doc.querySelector('.backdrop [data-yes]').click(); }
    await until(w, () => logs().length > n, 2000, 'das Protokoll').catch(() => {});
    check('Auch nach einem falschen Passwort in der Bestaetigung', !!pass && logs().length === n + 1, `${n} ${logs().length}`);
    w.close();

    const slow = await section('users', { isAdmin: true, isOwner: true });
    const base = slow.w.fetch;
    slow.w.fetch = (url, opt) => (/group=failed/.test(String(url)) ? wait(120).then(() => base(url, opt)) : base(url, opt));
    slow.w.document.querySelector('#log-filter [data-group="failed"]')?.click();
    slow.w.document.querySelector('#log-filter [data-group="inventory"]')?.click();
    await wait(200);
    await calm(slow.w, 'beide Antworten');
    const shown = [...slow.w.document.querySelectorAll('#log-list .log-row')].map(z => z.dataset.event);
    check('Eine spaete Antwort ueberschreibt die neuere Ansicht nicht',
      shown.length > 0 && shown.every(z => z === 'export'), shown.join(' '));
    slow.w.close();
    check('Jede Zelle fuellt die Hoehe der Zeile und zentriert ihren Inhalt; so stehen Name, Vorgang und Zeit gleich hoch',
      /\n\.log-row > \* \{[^}]*align-self: stretch; display: flex; align-items: center;/.test(read('public/style.css')), '');
  }

  group('Titel, Regeln zum Aufraeumen und Importergebnis');
  {
    const d = await section('installation', { isAdmin: true, isOwner: true });
    const doc = d.w.document;
    type(d.w, doc.getElementById('ta2'), 'Werkstatt');
    const base = d.w.fetch;
    d.w.fetch = (url, opt) => (String(url) === '/api/titles' && opt?.method === 'PUT'
      ? Promise.resolve({ ok: true, status: 200, headers: { get: () => null }, json: async () => JSON.parse(opt.body), text: async () => opt.body }) : base(url, opt));
    doc.getElementById('tsave')?.click();
    await until(d.w, (x) => !!x.document.querySelector('.toast'), 2000, 'das Speichern').catch(() => {});
    check('„Titel speichern“ aendert auch die Kopfzeile', doc.querySelector('.masthead .brand h1')?.textContent === 'Werkstatt',
      doc.querySelector('.masthead .brand h1')?.textContent);
    check('Das Importergebnis setzt bei 1 die Einzahl, in drei Sprachen',
      d.w.importSum?.({ items: 1, photos: 1, videos: 1, audios: 1, attachments: 1 }) === '1 Eintrag, 1 Foto, 1 Video, 1 Audio, 1 Datei übernommen' &&
      d.w.importSum({ items: 2, photos: 3, attachments: 0 }) === '2 Einträge, 3 Fotos, 0 Videos, 0 Audios, 0 Dateien übernommen' &&
      ['de', 'en', 'tr'].every(l => /\{list\}/.test(JSON.parse(read(`public/languages/${l}.json`))['card.importedCounts'])),
      d.w.importSum?.({ items: 1, photos: 1, videos: 1, audios: 1, attachments: 1 }));
    d.w.close();

    const b = await section('backup', { isAdmin: true, isOwner: true });
    const bd = b.w.document, keep = bd.getElementById('cleanup-keep');
    const old = keep?.value, fetchB = b.w.fetch;
    const refuse = { ok: false, status: 400, headers: { get: () => null }, json: async () => ({ error: 'zu gross' }), text: async () => '{"error":"zu gross"}' };
    b.w.fetch = (url, opt) => ((String(url) === '/api/settings' && opt?.method === 'PUT' && /"backupKeep":21/.test(opt.body)) || /keep=21/.test(String(url))
      ? Promise.resolve(refuse) : fetchB(url, opt));
    const previews = () => b.sent.filter(r => /^\/api\/backup\?keep=/.test(String(r.url)));
    type(b.w, keep, '21');
    event(b.w, keep, 'change');
    await until(b.w, () => previews().length > 0, 2000, 'die Vorschau').catch(() => {});
    check('Ein abgelehnter Wert bei „Mindestens behalten“ springt auf den gespeicherten zurueck, die Vorschau auch',
      keep?.value === old && previews().length === 1 && previews()[0].url.includes(`keep=${old}&`), `${old} ${keep?.value} ${previews().map(r => r.url).join(' ')}`);
    type(b.w, keep, '5');
    event(b.w, keep, 'change');
    await until(b.w, () => b.sent.some(r => r.method === 'PUT' && r.body?.backupKeep === 5), 2000, 'das Speichern').catch(() => {});
    await calm(b.w, 'keine Anfrage');
    type(b.w, keep, '21');
    event(b.w, keep, 'change');
    await wait(60);
    check('Nach dem Speichern von 5 springt er auf 5 zurueck', keep?.value === '5', keep?.value);
    check('Die Karte „Backup“ nennt den Ordner kriterion-files/ als Teil des Backups',
      !!bd.querySelector('#backup-box')?.textContent.includes('kriterion-files/'), bd.querySelector('#backup-box')?.textContent.slice(0, 200));
    b.w.close();
  }

  /* ---- Server ---- */
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kriterion-063e-'));
  // Eine Zone, in der jetzt ein anderer Tag ist als in UTC.
  const zone = new Date().getUTCHours() < 12 ? 'Etc/GMT+12' : 'Etc/GMT-14';
  fs.mkdirSync(path.join(root, 'data'));
  const B = H.startFurtherServer(path.join(root, 'data'), { KRITERION_TESTBENCH: 'pruefstand:scrypt=1024:mail=40:brake=10', TZ: zone }, 7340);
  await B.ready;
  const password = 'owner-langes-wort-063';
  await B.call('POST', '/api/setup', { user: 'owner', password });

  group('Exportdatei: der Name schreibt Umlaute um und nennt den Tag in Ortszeit');
  {
    const nameOf = async (title) => {
      await B.call('PUT', '/api/titles', { publicTitle: 'Test', appTitle: title });
      await B.call('POST', '/api/confirm', { password, purpose: 'export', target: null });
      const a = await fetch(`${B.base}/api/export?photos=0`, { headers: { cookie: B.cookieValue() } });
      await a.text();
      return (String(a.headers.get('content-disposition')).match(/filename="([^"]*)"/) || [])[1];
    };
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date());
    const german = await nameOf('Öffentlich Größe Übung'), turkish = await nameOf('IŞIK Çağrı İğne ılık'), none = await nameOf('日本');
    check('„Öffentlich Größe Übung“ und türkische Buchstaben bleiben lesbar; ohne lateinische Buchstaben heißt sie kriterion',
      german === `oeffentlich-groesse-uebung-export-${day}.json` && turkish === `isik-cagri-igne-ilik-export-${day}.json` &&
      none === `kriterion-export-${day}.json`, `${german} ${turkish} ${none}`);
  }

  group('Server: falsches Passwort und falscher Code sind an der Antwort zu erkennen');
  {
    const wrong = await B.call('PUT', '/api/account', { oldPassword: 'falsch-falsch-falsch', username: 'anders' });
    const taken = await B.call('PUT', '/api/account', { oldPassword: password, username: 'owner', email: 'keine-adresse' });
    check('PUT /api/account: falsches Passwort 403 wie bei den anderen Bestaetigungen, eine falsche Angabe 400',
      wrong.status === 403 && wrong.content?.error === DE['login.oldPasswordWrong'] && taken.status === 400, JSON.stringify([wrong, taken]));
    const zf = require(path.join(__dirname, 'twofactor.js'));
    const start = await B.call('POST', '/api/two-factor/start', { password });
    const on = await B.call('POST', '/api/two-factor/on', { password, code: zf.code(start.content.secret, zf.nowStep()) });
    const pass = await B.call('DELETE', '/api/two-factor', { password: 'falsch', code: '000000' });
    const code = await B.call('DELETE', '/api/two-factor', { password, code: 'abc' });
    check('Ein falscher Code beim Aendern des zweiten Faktors traegt `twoFactor` wie bei /api/confirm, ein falsches Passwort nicht',
      on.status === 200 && pass.status === 403 && pass.content?.twoFactor === undefined && code.status === 403 && code.content?.twoFactor === true,
      JSON.stringify([on.status, pass, code]));
  }


  await B.stop();
  fs.rmSync(root, { recursive: true, force: true });

  group('Backup: die Liste nach „Backup anlegen“, „prüfen“ nennt den Namen, die Abfrage übersteht einen Aussetzer');
  {
    const d = await section('backup', { isAdmin: true, isOwner: true });
    const { w, sent } = d, doc = w.document;
    const names = () => [...doc.querySelectorAll('#cleanup-list .mrow .mname')].map(z => z.textContent.trim());
    const before = names().length;
    doc.getElementById('backup-run')?.click();
    await until(w, (x) => !!x.document.querySelector('.toast') && !!x.document.getElementById('backup-run') &&
      !x.document.getElementById('backup-run').disabled && openRequests(x) === 0, 3000, 'das Backup').catch(() => {});
    check('Nach „Backup anlegen“ ohne neue Dateien steht das neue Backup in „Alte Backups“',
      names().length === before + 1, `${before} → ${names().length}`);
    const second = doc.querySelectorAll('.backup-check')[1];
    second?.click();
    await calm(w, 'die Pruefung');
    const asked = sent.filter(r => r.url === '/api/backup/check').pop()?.body;
    check('„prüfen“ schickt den Dateinamen der Zeile, nicht ihre Nummer',
      JSON.stringify(asked) === JSON.stringify({ file: 'kriterion-2026-08-20-03-00-00.sqlite' }), JSON.stringify(asked));

    // Die Dateikopie laeuft: die erste Abfrage scheitert, die zweite haengt, danach ist das Backup fertig.
    const base = w.fetch;
    let asks = 0, copying = true;
    const status = async () => {
      const r = await (await base('/api/backup')).json();
      return { ok: true, status: 200, json: async () => ({ ...r, copy: copying
        ? { running: true, done: 0, total: 3, bytesDone: 0, bytesTotal: 100 } : { running: false, file: 'kriterion-x.sqlite' } }) };
    };
    w.fetch = (url, opt) => {
      if (url !== '/api/backup' || (opt?.method || 'GET') !== 'GET') return base(url, opt);
      asks++;
      if (asks === 2) return Promise.reject(new Error('weg'));
      if (asks === 3) return wait(3000).then(status);
      return status();
    };
    w.renderSystem();
    await until(w, (x) => !!x.document.getElementById('backup-copy'), 3000, 'die laufende Kopie').catch(() => {});
    await until(w, () => asks === 3, 6000, 'die Abfrage nach dem Aussetzer').catch(() => {});
    await wait(2500);
    const inFlight = asks;
    copying = false;
    await until(w, (x) => !!x.document.getElementById('backup-run') && !x.document.getElementById('backup-run').disabled, 8000, 'das Ende').catch(() => {});
    check('Scheitert eine Abfrage, fragt die Karte weiter, immer nur eine auf einmal, und zeigt am Ende den fertigen Stand',
      asks >= 4 && inFlight === 3 && !doc.getElementById('backup-copy') && doc.getElementById('backup-run')?.disabled === false, `${asks} ${inFlight}`);
    w.close();
  }

  group('Späte Antwort: sie holt die verlassenen Einstellungen nicht zurück');
  {
    // Haelt passende Anfragen an, bis die Rueckgabe gerufen wird.
    const hold = (w, wanted) => {
      const base = w.fetch, held = [];
      w.fetch = (url, opt = {}) => (wanted(String(url), opt.method || 'GET')
        ? new Promise(r => held.push(r)).then(() => base(url, opt)) : base(url, opt));
      return () => held.splice(0).forEach(r => r());
    };
    const change = (url, method) => method !== 'GET';
    const admin = { isAdmin: true, isOwner: true };
    const seen = (w) => `${w.location.hash} ${!!w.document.getElementById('count')} ${!!w.document.querySelector('.sys-grid')}`;
    const press = (w, id) => w.document.getElementById(id)?.click();
    const fill = (w, values) => Object.entries(values).forEach(([id, v]) => { w.document.getElementById(id).value = v; });
    const listThere = (w) => until(w, (x) => !!x.document.getElementById('count') && openRequests(x) === 0, 2000, 'die Uebersicht').catch(() => {});
    // `first`: die Antwort kommt, waehrend die Uebersicht noch laedt.
    const run = async (name, act, url, first) => {
      const { w, sent } = await section(name, admin);
      const answer = hold(w, change), list = first ? hold(w, (u) => /^\/api\/items(\?|$)/.test(u)) : () => {};
      act(w);
      w.location.hash = '#/';
      if (first) await wait(20); else await listThere(w);
      answer();
      const answered = await until(w, (x) => sent.some(r => r.method !== 'GET' && r.url === url) && openRequests(x) === 0, 2000, 'die Antwort').catch(() => false);
      await wait(40);
      list();
      await listThere(w);
      const out = `${!!answered} ${seen(w)}`;
      w.close();
      return out;
    };
    const stays = 'true #/ true false';
    const after = await run('backup', (w) => press(w, 'backup-run'), '/api/backup', false);
    check('„Backup anlegen“ und zurueck: kommt die Antwort nach der Uebersicht, bleibt diese stehen', after === stays, after);
    const before = await run('backup', (w) => press(w, 'backup-run'), '/api/backup', true);
    check('Ebenso, wenn die Antwort vor der Uebersicht kommt und die Karte noch dasteht', before === stays, before);
    const others = [
      ['personal', (w) => { fill(w, { 'acc-old': 'altes-passwort', 'acc-new': 'neues-passwort-1', 'acc-new2': 'neues-passwort-1' }); press(w, 'pw-save'); }, '/api/account'],
      ['personal', (w) => [...w.document.querySelectorAll('#lang .pill')].find(b => b.textContent === 'Türkçe')?.click(), '/api/settings'],
      ['installation', (w) => press(w, 'vsave'), '/api/settings'],
      ['inventory', (w) => press(w, 'pot-mode'), '/api/settings'],
      ['database', (w) => w.document.querySelector('[data-store-pick]:not([aria-checked="true"], :checked, .on)')?.click(), '/api/settings']
    ];
    const jumped = [];
    for (const [name, act, url] of others) {
      const out = await run(name, act, url, true);
      if (out !== stays) jumped.push(`${name} ${url}: ${out}`);
    }
    check('Dasselbe nach „Passwort“, Sprache, „Vokabular“, Modus fuer Potenzial und Bildformat', jumped.length === 0, jumped.join(' · '));

    const l = await section('personal', admin);
    const leave = JSON.parse(read('public/languages/tr.json'))['list.signOut'];
    const turkish = hold(l.w, change);
    [...l.w.document.querySelectorAll('#lang .pill')].find(b => b.textContent === 'Türkçe')?.click();
    l.w.location.hash = '#/';
    await listThere(l.w);
    turkish();
    const spoken = await until(l.w, (x) => x.document.getElementById('app').textContent.includes(leave) && openRequests(x) === 0, 2000, 'die neue Sprache').catch(() => false);
    check('Sprache gewechselt und weitergegangen: die neue Ansicht steht in der neuen Sprache', !!spoken && seen(l.w) === '#/ true false',
      `${seen(l.w)} ${l.w.document.getElementById('app').textContent.slice(0, 80)}`);
    l.w.close();

    const d = await section('backup', admin);
    const answer = hold(d.w, change);
    press(d.w, 'backup-run');
    d.w.location.hash = '#/system/users';
    await until(d.w, (x) => !!x.document.getElementById('musers') && openRequests(x) === 0, 2000, 'der Reiter „Benutzer“').catch(() => {});
    const grid = d.w.document.querySelector('.sys-grid');
    answer();
    await until(d.w, () => d.sent.some(r => r.method === 'POST' && r.url === '/api/backup') && openRequests(d.w) === 0, 2000, 'das Backup').catch(() => {});
    await wait(60);
    check('Ein anderer Reiter wird nicht neu gezeichnet; die Meldung erscheint trotzdem',
      !!d.w.document.getElementById('musers') && grid.isConnected && !!d.w.document.querySelector('.toast'), seen(d.w));
    d.w.close();
  }

  group('Backup-Ordner: nur für seinen Reiter, einmal je Anfrage und ohne den Server anzuhalten');
  {
    const perTab = {};
    for (const tab of ['personal', 'inventory', 'users', 'database', 'backup', 'installation']) {
      const d = await section(tab, { isAdmin: true, isOwner: true });
      perTab[tab] = d.sent.filter(r => r.url === '/api/backup').length;
      d.w.close();
    }
    check('Nur der Reiter „Backup“ fragt nach /api/backup',
      JSON.stringify(perTab) === JSON.stringify({ personal: 0, inventory: 0, users: 0, database: 0, backup: 1, installation: 0 }), JSON.stringify(perTab));

    const root2 = fs.mkdtempSync(path.join(os.tmpdir(), 'kriterion-063e-slow-'));
    const share = path.join(root2, 'share'), log = path.join(root2, 'fs.log'), slow = path.join(root2, 'slow');
    fs.mkdirSync(path.join(root2, 'data')); fs.mkdirSync(path.join(share, 'kriterion-files'), { recursive: true });
    const copyName = (c) => c.repeat(32);
    for (const [i, day] of ['2026-08-20', '2026-08-21', '2026-08-22'].entries()) {
      const name = path.join(share, `kriterion-${day}-03-00-00`);
      fs.writeFileSync(name + '.sqlite', 'x'.repeat(100 + i));
      fs.writeFileSync(name + '.files', `# version 0.60.0\n${copyName('a')} 5\n${i ? copyName(String(i)) + ' 7\n' : ''}`);
      const at = new Date(Date.UTC(2026, 7, 20 + i, 3));
      fs.utimesSync(name + '.sqlite', at, at);
    }
    for (const [name, size] of [['a', 5], ['1', 7], ['2', 7]]) fs.writeFileSync(path.join(share, 'kriterion-files', copyName(name)), 'y'.repeat(size));
    // Jeder Zugriff auf den Ordner dauert 120 ms und steht im Protokoll, wie auf einer Netzfreigabe.
    fs.writeFileSync(path.join(root2, 'slow.js'), `
      const fs = require('fs');
      const SHARE = ${JSON.stringify(share)}, LOG = ${JSON.stringify(log)}, SLOW = ${JSON.stringify(slow)}, HOLD = 120;
      const exists = fs.existsSync, append = fs.appendFileSync;
      const hit = (p) => typeof p === 'string' && p.startsWith(SHARE) && exists(SLOW);
      for (const name of ['readdirSync', 'lstatSync', 'statSync', 'readFileSync', 'realpathSync']) {
        const own = fs[name];
        fs[name] = Object.assign(function (p, ...more) {
          if (hit(p)) { append(LOG, 'sync ' + p + '\\n'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, HOLD); }
          return own.call(fs, p, ...more);
        }, own);
      }
      let running = 0;
      for (const name of ['readdir', 'lstat', 'stat', 'readFile', 'realpath']) {
        const own = fs.promises[name];
        fs.promises[name] = async (p, ...more) => {
          if (!hit(p)) return own.call(fs.promises, p, ...more);
          append(LOG, (running++ ? 'both ' : 'async ') + name + ' ' + p + '\\n');
          await new Promise(r => setTimeout(r, HOLD));
          running--;
          return own.call(fs.promises, p, ...more);
        };
      }`);
    const S = H.startFurtherServer(path.join(root2, 'data'), { BACKUP_DIR: share, NODE_OPTIONS: `--require ${path.join(root2, 'slow.js')}`,
      KRITERION_TESTBENCH: 'pruefstand:scrypt=1024:mail=40:brake=10' }, 7340);
    await S.ready;
    await S.call('POST', '/api/setup', { user: 'owner', password });
    const plain = (await S.call('GET', '/api/backup?keep=1&days=7')).content;
    fs.writeFileSync(slow, '');
    const start = Date.now();
    const both = [S.call('GET', '/api/backup?keep=1&days=7'), S.call('GET', '/api/backup')].map(p => p.then(r => ({ r, ms: Date.now() - start })));
    await wait(60);
    const from = Date.now();
    const other = await S.call('GET', '/api/config');
    const otherMs = Date.now() - from;
    const [first, second] = await Promise.all(both);
    fs.unlinkSync(slow);
    const lines = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : [];
    check('Ein langsamer Ordner haelt andere Anfragen nicht an; gelesen wird asynchron und nacheinander, auch bei zwei Anfragen',
      other.status === 200 && otherMs < 600 && first.ms > 1000 && second.ms > first.ms && lines.every(z => z.startsWith('async ')),
      `${otherMs} ms, ${first.ms} ms, ${second.ms} ms, ${lines.filter(z => !z.startsWith('async ')).slice(0, 4).join(' | ')}`);
    check('Je Anfrage einmal: zweimal der Ordner und zweimal kriterion-files/',
      lines.filter(z => z === `async readdir ${share}`).length === 2 &&
      lines.filter(z => z === `async readdir ${path.join(share, 'kriterion-files')}`).length === 2, lines.filter(z => /readdir/.test(z)).join(' | '));
    const files = plain?.cleanup?.files || [];
    check('Die Antwort nennt dieselben Zahlen: Liste, Dateien je Backup, Ablage und was die Regel freigibt',
      plain?.number === 3 && files.map(z => `${z.file.slice(10, 20)}:${z.files?.count}:${z.files?.bytes}:${z.files?.onlyCount}:${z.files?.onlyBytes}`).join(' ') ===
        '2026-08-22:2:12:1:7 2026-08-21:2:12:1:7 2026-08-20:1:5:0:0' &&
      JSON.stringify(plain.cleanup.store) === JSON.stringify({ count: 3, bytes: 19 }) && plain.cleanup.matched.length === 2 && plain.cleanup.copyBytes === 7 &&
      JSON.stringify(first.r.content?.cleanup) === JSON.stringify(plain.cleanup), JSON.stringify(plain?.cleanup).slice(0, 400));
    const freed = (await S.call('GET', `/api/backup?freed=${encodeURIComponent('kriterion-2026-08-22-03-00-00.sqlite')}`)).content;
    const unknown = await S.call('POST', '/api/backup/check', { file: '../data/katalog.sqlite' });
    const known = await S.call('POST', '/api/backup/check', { file: 'kriterion-2026-08-21-03-00-00.sqlite' });
    check('`freed` zaehlt nur Kopien, die kein anderes Backup nennt; „prüfen“ nimmt nur Namen aus der Liste',
      freed?.freed === 7 && unknown.status === 404 && known.status === 200 && known.content?.bytes === 101, JSON.stringify([freed?.freed, unknown, known]));
    await S.stop();
    fs.renameSync(share, share + '-weg');
    const Q = H.startFurtherServer(path.join(root2, 'data'), { BACKUP_DIR: share, KRITERION_TESTBENCH: 'pruefstand:scrypt=1024:mail=40:brake=10' }, 7340);
    await Q.ready;
    await Q.call('POST', '/api/login', { user: 'owner', password });
    const gone = (await Q.call('GET', '/api/backup')).content;
    fs.writeFileSync(share, 'eine Datei');
    const file = (await Q.call('GET', '/api/backup')).content;
    check('Fehlt der Ordner oder ist er eine Datei, sagt die Karte das wie bisher',
      gone?.configured === false && gone.reason === DE['server.backupDirGone'].replace('{folder}', share) &&
      file?.configured === false && file.reason === DE['server.backupDirNotDir'].replace('{folder}', share), JSON.stringify([gone?.reason, file?.reason]));
    await Q.stop();
    fs.rmSync(root2, { recursive: true, force: true });
  }
}

module.exports = run;
if (require.main === module) H.standalone(run, __filename);
