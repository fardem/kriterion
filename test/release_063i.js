/* Kriterion — Pruefstand: Texte. */
const H = require('./frame.js');
const D = require('./dom.js');
const { buildDom, until, openRequests, sysSection } = D;

async function run() {
  const { fs, path, __dirname, group, check } = H;
  await H.mainServerReady();
  let JSDOM = null;
  try { ({ JSDOM } = require('jsdom')); } catch { JSDOM = null; }
  const [DE, EN, TR] = ['de', 'en', 'tr'].map(code =>
    JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'languages', `${code}.json`), 'utf8')));
  const textsOf = (file) => Object.entries(file)
    .flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : Object.values(v).map(s => [k, s])));
  const found = (file, re) => textsOf(file).filter(([, s]) => re.test(s)).map(([k]) => k);
  const threeLanguages = [{ code: 'de', name: 'Deutsch', isDefault: true, active: true },
    { code: 'en', name: 'English', isDefault: false, active: true },
    { code: 'tr', name: 'Türkçe', isDefault: false, active: true }];
  const idle = (w, what) => until(w, (x) => openRequests(x) === 0, 3000, what).catch(() => {});
  const overview = async (language = 'de', extra = {}, more = {}) => {
    const d = buildDom(JSDOM, { settings: { filters: null, language, languages: threeLanguages,
      userCount: 3, isAdmin: true, isOwner: true, ...more }, ...extra });
    await until(d.w, (x) => !!x.document.getElementById('count') && openRequests(x) === 0, 3000, 'die Uebersicht');
    return d;
  };
  const entry = async (language = 'de', extra = {}) => {
    const d = buildDom(JSDOM, { hash: '#/item/1', settings: { filters: null, language, languages: threeLanguages, userCount: 1 }, ...extra });
    await until(d.w, (x) => !!x.document.getElementById('viewer') && !!x.document.getElementById('ctext') && openRequests(x) === 0,
      3000, 'der Eintrag');
    return d;
  };
  const words = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

  group('Einzahl: ein Backup, ein Name, ein Foto');
  {
    const { w } = await overview();
    const t = w.eval('t');
    const keeps = [];
    for (const code of ['de', 'en', 'tr']) {
      await w.eval('loadLanguage')(code);
      keeps.push(...[1, 2].map(n => t('card.cleanupKeepsHint', { n, bytes: '1 MB' })));
    }
    check('Ein Backup mit altem Schluessel: „löscht es nicht“, „does not delete it“, „onu silmez“; bei zweien die Mehrzahl',
      ['löscht es nicht.', 'löscht sie nicht.', 'does not delete it.', 'does not delete them.', 'onu silmez.', 'bunları silmez.']
        .every((end, i) => keeps[i].endsWith(end)), keeps.join(' | '));
    const say = async (code, key, values) => { await w.eval('loadLanguage')(code); return t(key, values); };
    const gaps = [await say('de', 'card.languageDefaultNow', { language: 'English', list: '1 Name in Kategorien' }),
      await say('de', 'card.languageGaps', { language: 'English', list: '1 Name in Kategorien' })];
    check('Fehlt in der Vorgabesprache ein Name, steht nicht „fehlen 1 Name“ da',
      gaps.every(s => s.endsWith('fehlt noch: 1 Name in Kategorien.')), gaps.join(' | '));
    const goes = [await say('de', 'entry.alsoGoes', { what: '1 Foto' }), await say('en', 'entry.alsoGoes', { what: '1 photo' }),
      await say('de', 'card.replaceLoses', { counts: '1 Video' }), await say('en', 'card.replaceLoses', { counts: '1 video' })];
    check('Eintrag loeschen und „Ersetzen“: kein „gehen 1 Foto mit“, „1 photo go with it“, „gehen verloren: 1 Video“',
      !/gehen|\bgo\b|\bthem\b|\bthese\b/.test(goes.join(' ')) && goes[0].includes('1 Foto') && goes[3].includes('1 video'), goes.join(' | '));
    const lone = [await say('en', 'card.categoryDeleteHint', { name: 'Tool', usage_count: 1, thing: 'Entry' }),
      await say('en', 'dialog.withForeignPosts', { n: 1 }), await say('de', 'server.cleanupAllYoungest', { n: 1, keep: 1 }),
      await say('en', 'server.cleanupAllYoungest', { n: 1, keep: 1 }), await say('de', 'card.importUnknownHint', { names: 'anna' }),
      await say('en', 'card.importUnknownHint', { names: 'anna' })];
    check('Ein Eintrag ist nicht „they“, ein Beitrag nicht „on it“, ein Backup nicht unter „den jüngsten 1“, ein Verfasser nicht „diese“',
      !/they|on it|jüngsten 1|1 most recent|Diese Verfasser|These authors/.test(lone.join(' ')), lone.join(' | '));
    w.close();
  }

  group('Rechenweg: der Satz zur gleichen Gewichtung');
  {
    const notes = [];
    for (const code of ['de', 'en', 'tr']) {
      const { w } = await entry(code, { calculationEqual: 3.5 });
      w.document.getElementById('weight-open')?.click();
      await idle(w, 'der Rechenweg');
      notes.push(words(w.document.getElementById('calc-same-note')));
      w.close();
    }
    check('Englisch „counted equally“, Tuerkisch „eşit sayılsaydı“, Deutsch „gleich“',
      /^Zählte jedes Kriterium gleich, stünde hier/.test(notes[0]) && /^If every criterion counted equally, this would be/.test(notes[1]) &&
      /^Her ölçüt eşit sayılsaydı, burada/.test(notes[2]), notes.join(' | '));
  }

  group('Türkisch: eine Sache heißt überall gleich, Anrede mit du');
  {
    const other = [['ölçüt', /kriter(?!ion)/i], ['Genel görünüm', /genel bakış/i], ['resim', /görsel/i],
      ['zaman çizgisi', /zaman çizelge/i]];
    const hits = other.map(([word, re]) => [word, found(TR, re)]).filter(([, keys]) => keys.length);
    check('Keine zweite Bezeichnung fuer Kriterium, Uebersicht, Bild und Zeitleiste',
      !hits.length, hits.map(([word, keys]) => `${word}: ${keys.join(' ')}`).join(' · '));
    check('Die vier Woerter stehen wirklich in der Datei',
      other.every(([word]) => textsOf(TR).some(([, s]) => s.toLocaleLowerCase('tr').includes(word.toLocaleLowerCase('tr')))), '');
    const formal = found(TR, /(?:diğiniz|dığınız|sınız|siniz|sunuz|sünüz)(?!\p{L})|(?<!\p{L})(?:sarın|dokunun)(?!\p{L})/iu);
    check('Kein Text siezt', !formal.length, formal.join(' '));
    const { w } = await overview('tr');
    await sysSection(w, 'users');
    const tab = [...w.document.querySelectorAll('.pill, .sys-tab, a, button')].some(b => words(b) === 'Kullanıcılar');
    const cards = [...w.document.querySelectorAll('.sys-card h3')].map(words);
    check('Reiter und Karte heissen „Kullanıcılar“', tab && cards.includes('Kullanıcılar') && !cards.includes('Kullanıcı'),
      `${tab} ${cards.join(' | ')}`);
    w.close();
  }

  group('Export in Teilen: Türkisch „İndir“, nicht „Yükle“');
  {
    const { w } = await overview('tr');
    const base = w.fetch;
    const plan = { targetSize: 1048576, parts: [1, 2].map(nr => ({ nr, from: nr, to: nr, count: 1, bytes: 900000 })) };
    w.fetch = (url, opt) => (/^\/api\/export\/plan/.test(String(url))
      ? Promise.resolve({ ok: true, status: 200, headers: { get: () => null }, json: async () => plan })
      : base(url, opt));
    await sysSection(w, 'backup');
    w.document.getElementById('ex-plan')?.click();
    await until(w, (x) => !!x.document.getElementById('ex-part-list'), 3000, 'die Teile').catch(() => {});
    const box = words(w.document.getElementById('ex-plan-out'));
    check('Knopf je Teil, Hinweis und Freigabeknopf sagen herunterladen',
      [...w.document.querySelectorAll('.ex-part-load')].map(words).join('|') === '↓ İndir|↓ İndir' &&
      /indir/i.test(words(w.document.getElementById('ex-confirm'))) && !/yükle/i.test(box), box || '(leer)');
    w.close();
    const keys = ['card.load', 'card.partLoaded', 'card.partsConfirmed', 'card.confirmOnce', 'card.exportPasswordHint', 'card.exportCodeHint'];
    const wrong = textsOf(TR).filter(([k, s]) => keys.includes(k) && (/yükle/i.test(s) || !/[iİ]ndir/.test(s))).map(([k]) => k);
    check('Auch „indirildi“ und der Satz mit dem Zwei-Faktor-Code', !wrong.length, wrong.join(' '));
  }

  group('Einstellungen: Mailzugang, Protokollfilter, Benutzer löschen');
  {
    const shown = [];
    for (const [code, extra] of [['en', {}], ['en', { mailStatus: {} }], ['de', {}], ['tr', {}]]) {
      const { w } = await overview(code, { publicAddress: 'https://kriterion.example', ...extra });
      await sysSection(w, 'installation');
      if (!w.document.getElementById('mail-setup')) await sysSection(w, 'users');
      const button = w.document.getElementById('mail-setup');
      button?.click();
      await until(w, (x) => !!x.document.getElementById('mail-dialog'), 2000, 'der Dialog').catch(() => {});
      shown.push(`${words(button)} = ${words(w.document.querySelector('#mail-dialog h2'))}`);
      if (code === 'en' && !extra.mailStatus) {
        await sysSection(w, 'users');
        const pills = [...w.document.querySelectorAll('.pill')].map(b => b.firstChild?.textContent.trim());
        check('Englisch heisst der Protokollfilter „Users“ wie die Karte',
          pills.includes('Users') && !pills.includes('User'), pills.join(' | '));
      }
      w.close();
    }
    check('Knopf und Dialog nennen einen ganzen Satz: „Change mail account“, „Set up mail account“',
      shown.join(' | ') === 'Change mail account = Change mail account | Set up mail account = Set up mail account | ' +
        'Mailzugang ändern = Mailzugang ändern | Posta hesabını değiştir = Posta hesabını değiştir', shown.join(' | '));

    const { w } = await overview();
    w.eval(`userDeleteDialog('mara', 2, { entries: 1, comments: 2 })`);
    await until(w, (x) => !!x.document.getElementById('delete-user'), 2000, 'der Dialog');
    const line = words(w.document.getElementById('bl-posts')?.closest('label'));
    check('Benutzer loeschen: der Name der Eintraege steht im Nominativ',
      line === 'Auch Beiträge von „mara“ löschen (Einträge anderer Benutzer): 2 Kommentare', line);
    w.close();
  }

  group('Bildausschnitt: bei Touch ein eigener Hinweis');
  {
    const hint = async (touch) => {
      const { w } = await entry();
      w.matchMedia = (q) => ({ matches: touch && /pointer: coarse/.test(q), addEventListener() {}, removeEventListener() {} });
      w.document.querySelector('.vfocus')?.click();
      const text = words(w.document.getElementById('crop-hint'));
      w.close();
      return text;
    };
    const [finger, mouse] = [await hint(true), await hint(false)];
    check('Touch nennt den Zoom statt Ecke und Kante, die Maus behaelt den alten Satz',
      /Zoom/.test(finger) && /^Außerhalb ziehen/.test(finger) && !/Ecke|Kante/.test(finger) && /Ecke und Kante/.test(mouse),
      `${finger} | ${mouse}`);
    const css = fs.readFileSync(path.join(__dirname, 'public/style.css'), 'utf8');
    check('Der Schieber „Zoom“ traegt die Schriftfarbe fuer dunklen Grund',
      /\.vzoom label \{ color: var\(--on-photo\);/.test(css) && /\.vzoom \.vzoom-value \{\s+color: var\(--on-photo\);/.test(css),
      (css.match(/\.vzoom label [^\n]*/) || [''])[0]);
  }

  group('Reduzierte Bewegung: „+ Kommentar“ und der Sprung zum Benutzer rollen nicht weich');
  {
    const jump = async (reduced) => {
      const { w } = await entry();
      const way = [];
      w.matchMedia = (q) => ({ matches: reduced && /prefers-reduced-motion/.test(q), addEventListener() {}, removeEventListener() {} });
      w.HTMLElement.prototype.scrollIntoView = function (o) { way.push(o?.behavior || 'auto'); };
      w.document.getElementById('cjump')?.click();
      await sysSection(w, 'users');
      way.push('|');
      w.document.querySelector('.log-jump')?.click();
      w.close();
      return way.join('');
    };
    const [still, soft] = [await jump(true), await jump(false)];
    check('Mit der Einstellung des Systems ohne `smooth`, sonst weich',
      still === 'auto|auto' && soft === 'smooth|smooth', `${still} ${soft}`);
  }

  group('Kleine Texte: Dokumente am Rechner, Username, „z. B.“');
  {
    check('Die Karte „Dokumente“ sagt, dass das Farbschema am Rechner gilt',
      /am Rechner/.test(DE['card.documentsThemeHint']) && /on the computer/.test(EN['card.documentsThemeHint']) &&
      /bilgisayarda/.test(TR['card.documentsThemeHint']), DE['card.documentsThemeHint']);
    check('Englisch heisst es „username“, und die Pruefung sagt „No errors found“',
      !found(EN, /user name/i).length && /^No errors found/.test(EN['card.maintCheckOk']) && !found(EN, /In order, /).length,
      `${found(EN, /user name/i).join(' ')} ${EN['card.maintCheckOk']}`);
    check('„z. B.“ bricht nicht um', !found(DE, /z\. B\./).length && found(DE, /z\.\u00a0B\./).length === 3,
      found(DE, /z\. B\./).join(' '));
  }
}

module.exports = run;
if (require.main === module) H.standalone(run, __filename);
