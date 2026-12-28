/* Kriterion — Pruefstand: Papierkorb, Import, Verweise. */
const H = require('./frame.js');
const { buildDom, until, openRequests, sysSection, confirmImDom } = require('./dom.js');

async function run() {
  const { fs, os, path, crypto, __dirname, group, check, equal, open, jar, withCsrf } = H;
  const DE = JSON.parse(fs.readFileSync(path.join(__dirname, 'public', 'languages', 'de.json'), 'utf8'));
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', 'base64');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kriterion-063b-'));
  const pw = (user) => user + '-langes-wort-63';

  /* Ein Server mit Accounts und Rufern je Account; der Name des Verzeichnisses traegt die Installation. */
  async function instance(name, env = {}, users = ['owner'], portBase = 7340) {
    const dir = path.join(root, name);
    fs.mkdirSync(dir, { recursive: true });
    const S = H.startFurtherServer(dir, env, portBase);
    await S.ready;
    const cookies = {};
    const as = async (who, method, url, body, headers = {}) => {
      const form = body instanceof FormData;
      const a = await fetch(S.base + url, { method,
        headers: withCsrf(cookies[who], { ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers }),
        body: form ? body : body ? JSON.stringify(body) : undefined });
      return { status: a.status, content: await a.json().catch(() => null) };
    };
    const login = async (user) => {
      cookies[user] = jar('', await fetch(S.base + '/api/login', { method: 'POST',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify({ user, password: pw(user) }) }));
    };
    await fetch(S.base + '/api/setup', { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ user: 'owner', password: pw('owner') }) });
    await login('owner');
    for (const user of users.filter(u => u !== 'owner')) {
      await as('owner', 'POST', '/api/users', { username: user, password: pw(user), role: 'user' });
      await login(user);
    }
    const inDb = (fn) => {
      const d = open(path.join(dir, 'katalog.sqlite'));
      d.pragma('busy_timeout = 4000');
      d.pragma('foreign_keys = ON');
      try { return fn(d); } finally { d.close(); }
    };
    const shared = (purpose, target = null) => as('owner', 'POST', '/api/confirm', { password: pw('owner'), purpose, target });
    const download = async (query) => {
      await shared('export', new URLSearchParams(query).get('part'));
      return (await fetch(`${S.base}/api/export?${query}`, { headers: withCsrf(cookies.owner, {}) })).json();
    };
    const upload = async (doc, mode = 'merge') => {
      await shared('import');
      const fd = new FormData();
      fd.append('file', new Blob([JSON.stringify(doc)]), 'export.json');
      fd.append('mode', mode);
      return as('owner', 'POST', '/api/import', fd);
    };
    const item = async (title, description = '') => (await as('owner', 'POST', '/api/items', { title, description })).content.id;
    const photo = async (id) => {
      const fd = new FormData();
      fd.append('photos', new Blob([PNG], { type: 'image/png' }), 'bild.png');
      const r = await as('owner', 'POST', `/api/items/${id}/photos`, fd);
      return r.content.photos[r.content.photos.length - 1].id;
    };
    const comment = async (id, text, who = 'owner') => {
      const fd = new FormData();
      fd.append('text', text);
      const r = await as(who, 'POST', `/api/items/${id}/comments`, fd);
      return Math.max(...r.content.comments.map(c => c.id));
    };
    const file = async (id, filename, folderId = null) => {
      const r = await H.sendFiles(S.base, cookies.owner, id, [{ name: filename, content: `Inhalt ${filename}` }], folderId);
      return r.content.attachments.find(a => a.filename === filename).id;
    };
    const folder = async (id, name2) => (await as('owner', 'POST', `/api/items/${id}/folders`, { name: name2 }))
      .content.folders.find(f => f.name === name2).id;
    const detail = async (id) => (await as('owner', 'GET', `/api/items/${id}`)).content;
    const refs = async (query) => (await as('owner', 'GET', `/api/comment-refs?${query}`)).content;
    const restore = async (title) => {
      const row = (await as('owner', 'GET', '/api/trash')).content.rows.find(z => z.title === title);
      return as('owner', 'POST', `/api/trash/${row?.id}/restore`);
    };
    return { S, as, login, inDb, download, upload, item, photo, comment, file, folder, detail, refs, restore };
  }

  const ids = (list) => (list || []).map(x => x.id).sort((a, b) => a - b);
  const bodyOf = (d) => ({ photos: ids(d?.photos), files: ids(d?.attachments), folders: ids(d?.folders), comments: ids(d?.comments) });

  group('Papierkorb: ein Eintrag kommt mit allen Nummern zurueck');
  // Laeuft neben den anderen, also mit eigenem Portfenster.
  const A = await instance('a', { PUBLIC_ADDRESS: 'https://kriterion.beispiel.de' }, ['owner', 'mara'], 7240);
  {
    const lamp = await A.item('Stirnlampe');
    const shot = await A.photo(lamp);
    const box = await A.folder(lamp, 'Belege');
    const bill = await A.file(lamp, 'rechnung.txt', box);
    const remark = await A.comment(lamp, 'Leuchtet weit');
    const before = bodyOf(await A.detail(lamp));
    const other = await A.item('Kochplatte', `Siehe [Lampe](#/item/${lamp})`);
    await A.as('owner', 'DELETE', `/api/items/${lamp}`);
    const between = await A.item('Dazwischen');
    await A.photo(between);
    const back = await A.restore('Stirnlampe');
    const now = await A.detail(lamp);
    check('Eintrag, Foto, Datei, Ordner und Kommentar tragen ihre alten Nummern, die Datei liegt im Ordner',
      back.content?.itemId === lamp && now?.title === 'Stirnlampe' && equal(bodyOf(now), before) &&
      now.attachments?.[0]?.folder === box, `${back.content?.itemId} ${lamp} ${JSON.stringify(now && bodyOf(now))} ${JSON.stringify(before)}`);
    const found = await A.refs(`items=${lamp}&photos=${shot}&files=${bill}&folders=${box}&ids=${remark}`);
    check('Jeder Verweis auf den Eintrag und seine Teile findet sein Ziel',
      equal(found.map(r => r.key).sort(), [`c${remark}`, `f${bill}`, `i${lamp}`, `o${box}`, `p${shot}`]) &&
      found.every(r => r.itemId === lamp), JSON.stringify(found));
    const later = await A.item('Danach');
    const laterPhoto = await A.photo(later);
    check('Neue Eintraege und Fotos bekommen weiter eine Nummer, die es noch nie gab',
      later > between && laterPhoto > shot && ![lamp, other, between].includes(later), `${between} ${later}`);

    await A.as('owner', 'DELETE', `/api/items/${back.content?.itemId}`);
    A.inDb(d => {
      const z = d.prepare("SELECT id, content FROM trash WHERE title = 'Stirnlampe'").get();
      const c = JSON.parse(z.content);
      const it = c.items[0];
      delete it.id;
      for (const x of [...it.photos, ...it.attachments, ...it.folders, ...it.comments]) delete x.id;
      d.prepare('UPDATE trash SET content = ? WHERE id = ?').run(JSON.stringify(c), z.id);
    });
    const old = await A.restore('Stirnlampe');
    const oldNow = await A.detail(old.content?.itemId);
    check('Eine Zeile aus einer frueheren Version ohne Nummern kommt mit neuen Nummern zurueck, vollstaendig',
      old.status === 200 && old.content.itemId > later && oldNow.photos.length === 1 &&
      oldNow.attachments[0]?.folder === oldNow.folders[0]?.id && oldNow.comments.length === 1,
      `${old.status} ${JSON.stringify(old.content)}`);

    const taken = await A.item('Belegt');
    const takenShot = await A.photo(taken);
    await A.as('owner', 'DELETE', `/api/items/${taken}`);
    A.inDb(d => {
      d.prepare("INSERT INTO items (id, title) VALUES (?, 'Fremd')").run(taken);
      d.prepare("INSERT INTO photos (id, item_id, mime_type, data) VALUES (?, ?, 'image/png', ?)").run(takenShot, taken, PNG);
    });
    const moved = await A.restore('Belegt');
    const movedNow = await A.detail(moved.content?.itemId);
    check('Ist eine Nummer belegt, gilt eine neue; der fremde Eintrag bleibt unberuehrt',
      moved.status === 200 && moved.content.itemId > taken && movedNow.photos.length === 1 &&
      movedNow.photos[0].id > takenShot && (await A.detail(taken)).title === 'Fremd', JSON.stringify(moved.content));
  }

  group('Papierkorb: eine einzeln geloeschte Datei behaelt ihre Nummer');
  {
    const home = await A.item('Ablage');
    const box = await A.folder(home, 'Mappe');
    const doc = await A.file(home, 'plan.txt', box);
    A.inDb(d => d.prepare('INSERT INTO attachment_editing (attachment_id, edit_all, revision, saves) VALUES (?, 1, 2, 3)').run(doc));
    await A.as('owner', 'DELETE', `/api/attachments/${doc}`);
    await A.as('owner', 'DELETE', `/api/folders/${box}`);
    await A.file(home, 'neu.txt');
    const back = await A.restore('plan.txt');
    const now = await A.detail(home);
    check('Datei und ihr geloeschter Ordner tragen die alten Nummern',
      back.status === 200 && (now.attachments || []).some(a => a.id === doc && a.filename === 'plan.txt' && a.folder === box) &&
      equal(ids(now.folders), [box]), `${doc} ${box} ${JSON.stringify(now.attachments.map(a => [a.id, a.folder]))}`);
    const counted = A.inDb(d => d.prepare('SELECT edit_all, revision, saves FROM attachment_editing WHERE attachment_id = ?').get(doc));
    check('Die Zaehler fuer den Document Server laufen weiter, damit kein alter Schluessel wieder gilt',
      counted?.edit_all === 1 && counted.saves === 3 && counted.revision > 2, JSON.stringify(counted));
  }

  group('Papierkorb: die Dateien eines Eintrags behalten ihre Angaben');
  {
    const home = await A.item('Werkstatt');
    const doc = await A.file(home, 'vertrag.docx');
    const mara = A.inDb(d => d.prepare("SELECT id FROM users WHERE username = 'mara'").get().id);
    A.inDb(d => {
      d.prepare("UPDATE attachments SET created_at = '2026-11-02 08:00:00' WHERE id = ?").run(doc);
      d.prepare('INSERT INTO attachment_editing (attachment_id, edit_all, revision, saves) VALUES (?, 0, 2, 3)').run(doc);
      d.prepare(`INSERT OR REPLACE INTO attachment_changes (attachment_id, file_modified, saved_at, saved_by)
        VALUES (?, '2026-10-30 17:45:00', '2026-11-05 09:15:00', ?)`).run(doc, mara);
    });
    const facts = async () => (await A.as('mara', 'GET', `/api/attachments/${doc}/info`)).content?.kriterion;
    const before = await facts();
    const exported = await A.download('photos=0&files=1');
    await A.as('owner', 'DELETE', `/api/items/${home}`);
    const back = await A.restore('Werkstatt');
    const after = await facts();
    check('Hochgeladen am, Aenderungsdatum, letzte Speicherung und wer gespeichert hat stehen wieder da',
      back.status === 200 && before?.savedBy?.name === 'mara' && before.saves === 3 && equal(after, before),
      `${back.status} ${JSON.stringify(before)} ${JSON.stringify(after)}`);
    const counted = A.inDb(d => d.prepare('SELECT edit_all, revision, saves FROM attachment_editing WHERE attachment_id = ?').get(doc));
    check('Die Zaehler fuer den Document Server laufen weiter wie bei einer einzeln geloeschten Datei',
      counted?.edit_all === 0 && counted.saves === 3 && counted.revision > 2, JSON.stringify(counted));

    const out = exported.items.find(i => i.title === 'Werkstatt').attachments[0];
    check('Der Export nennt diese Angaben nicht', out.filename === 'vertrag.docx' && !!out.data_base64 &&
      !['created_at', 'saves', 'changes'].some(k => k in out), Object.keys(out).join(' '));
    Object.assign(out, { created_at: '2001-01-01 00:00:00', saves: 9,
      changes: { fileModified: '2001-01-01 00:00:00', savedAt: '2001-01-01 00:00:00', savedBy: { id: mara, name: 'mara' } } });
    exported.items = exported.items.filter(i => i.title === 'Werkstatt');
    exported.items[0].title = 'Werkstatt aus der Datei';
    const taken = await A.upload(exported);
    const row = A.inDb(d => d.prepare(`SELECT a.created_at, c.saved_at, e.saves FROM attachments a JOIN items i ON i.id = a.item_id
      LEFT JOIN attachment_changes c ON c.attachment_id = a.id LEFT JOIN attachment_editing e ON e.attachment_id = a.id
      WHERE i.title = 'Werkstatt aus der Datei'`).get());
    check('Ein Import nimmt sie aus einer Datei nicht an',
      taken.status === 200 && row && !row.created_at.startsWith('2001') && row.saved_at === null && row.saves === null,
      `${taken.status} ${JSON.stringify(row)}`);
  }

  group('Verweise: beim Speichern faellt die eigene Adresse weg');
  {
    const host = A.S.base;
    const goal = await A.item('Ziel');
    const long = `[eins](${host}/#/item/${goal}) und ${host}/#/item/${goal}?c=4, [zwei](https://kriterion.beispiel.de/#/item/${goal}/photo/9)\n` +
      `siehe(http://kriterion.beispiel.de/#/item/${goal}/file/7/edit). ${host}/#/item/${goal}/folder/3`;
    const short = `[eins](#/item/${goal}) und #/item/${goal}?c=4, [zwei](#/item/${goal}/photo/9)\n` +
      `siehe(#/item/${goal}/file/7/edit). #/item/${goal}/folder/3`;
    const kept = `\`${host}/#/item/${goal}\` [fremd](https://anders.beispiel.de/#/item/${goal}) ${host}/#/open ${host}/#/item/${goal}x wort${host}/#/item/${goal}`;
    const id = await A.item('Quelle', long);
    const made = (await A.detail(id)).description;
    const put = (await A.as('owner', 'PUT', `/api/items/${id}`, { description: `${kept} ${host}/#/item/${goal}` })).content.description;
    const cid = await A.comment(id, long);
    // FormData macht aus dem Zeilenende CR LF.
    const said = (await A.detail(id)).comments.find(c => c.id === cid).text.replace(/\r\n/g, '\n');
    const changed = (await A.as('owner', 'PUT', `/api/comments/${cid}`, { text: `neu ${host}/#/item/${goal}` })).content.comments
      .find(c => c.id === cid).text;
    check('Beschreibung und Kommentar tragen die Kurzform, unter dem Host der Anfrage und unter PUBLIC_ADDRESS',
      made === short && said === short && changed === `neu #/item/${goal}`, JSON.stringify([made, said, changed]));
    check('Code-Abschnitte, fremde Adressen, andere Ansichten und ungueltige Nummern bleiben wie geschrieben',
      put === `${kept} #/item/${goal}`, put);
  }

  group('Import: Verweise zeigen auf die neuen Nummern');
  /* Bestand mit Luecken: jede zweite Nummer ist geloescht. */
  const stock = {};
  {
    const Q = await instance('quelle', { PUBLIC_ADDRESS: 'https://kriterion.beispiel.de' });
    const gap = async () => Q.as('owner', 'DELETE', `/api/items/${await Q.item('weg')}`);
    await gap(); await gap();
    const lamp = await Q.item('Stirnlampe');
    await gap();
    const plate = await Q.item('Kochplatte');
    const shot = await Q.photo(plate);
    const box = await Q.folder(plate, 'Belege');
    const bill = await Q.file(plate, 'rechnung.txt', box);
    const remark = await Q.comment(plate, 'wird leise');
    // Im Ziel traegt einer davon die alte Nummer von `remark`.
    for (const said of ['hell', 'leicht']) await Q.comment(lamp, said);
    const late = await Q.item('Multimeter');
    const at = 'https://kriterion.beispiel.de';
    const text = [`[Platte](#/item/${plate})`, `${Q.S.base}/#/item/${plate}/photo/${shot}`, `[Beleg](${at}/#/item/${plate}/file/${bill})`,
      `${at}/#/item/${plate}/folder/${box}`, `[Satz](#/item/${plate}?c=${remark})`, `#/item/${late}?q=volt.`,
      `\`#/item/${plate}\``, `[fremd](https://anders.beispiel.de/#/item/${plate}) https://anders.beispiel.de/?a=#/item/${plate}`, `[weg](#/item/1)`].join('\n');
    // Unmittelbar in die Datenbank: Texte aus der Zeit vor der Kurzform tragen die volle Adresse.
    Q.inDb(d => d.prepare('UPDATE items SET description = ? WHERE id = ?').run(text, lamp));
    await Q.comment(late, `Besser als [die Lampe](#/item/${lamp})`);
    await Q.as('owner', 'POST', `/api/items/${late}/links`, { url: `${at}/#/item/${lamp}` });
    await Q.as('owner', 'POST', `/api/items/${late}/links`, { url: `${at}/#/item/1` });
    const all = await Q.download('photos=1&files=1');
    const parts = [await Q.download(`photos=1&files=1&from=1&to=${lamp}&part=1&parts=2`),
      await Q.download(`photos=1&files=1&from=${lamp + 1}&to=9999&part=2&parts=2`)];
    Object.assign(stock, { all, parts, text, lamp, plate, late, at, source: all.source });

    const again = await Q.upload(parts[0]);
    const copy = (await Q.as('owner', 'GET', '/api/items')).content.find(i => i.title === 'Stirnlampe' && i.id !== lamp);
    const own = (await Q.detail(copy?.id))?.description || '';
    check('In dieselbe Installation gespielt: Verweise auf Eintraege, die nicht in der Datei stehen, treffen weiter die vorhandenen',
      again.status === 200 && own.startsWith(`[Platte](#/item/${plate})\n#/item/${plate}/photo/${shot}\n`) &&
      own.includes('[weg](#/item/0?was='), own);
    await Q.S.stop();
  }
  const landed = async (I) => {
    // Der juengste zuerst: gleichnamige aus einer frueheren Gruppe zaehlen nicht.
    const list = (await I.as('owner', 'GET', '/api/items')).content.sort((a, b) => b.id - a.id);
    const of = async (title) => I.detail(list.find(i => i.title === title)?.id);
    return { lamp: await of('Stirnlampe'), plate: await of('Kochplatte'), late: await of('Multimeter') };
  };
  const wanted = ({ lamp, plate, late }, query = '?q=volt') => ({
    text: [`[Platte](#/item/${plate.id})`, `#/item/${plate.id}/photo/${plate.photos[0].id}`,
      `[Beleg](#/item/${plate.id}/file/${plate.attachments[0].id})`, `#/item/${plate.id}/folder/${plate.folders[0].id}`,
      `[Satz](#/item/${plate.id}?c=${plate.comments[0].id})`, `#/item/${late.id}${query}.`, `\`#/item/${stock.plate}\``,
      `[fremd](https://anders.beispiel.de/#/item/${stock.plate}) https://anders.beispiel.de/?a=#/item/${stock.plate}`, `[weg](#/item/0?was=${stock.source}.i1)`].join('\n'),
    remark: `Besser als [die Lampe](#/item/${lamp.id})`,
    links: [`${stock.at}/#/item/${lamp.id}`, `${stock.at}/#/item/0?was=${stock.source}.i1`] });
  const seen = ({ lamp, late }) => ({ text: lamp.description, remark: late.comments[0].text, links: late.links.map(l => l.url) });
  {
    check('Die Exportdatei nennt ihre Herkunft: Kennung, Adressen und die Nummern der Eintraege',
      stock.all.version === 24 && /^[0-9a-f]{12}$/.test(stock.source) && stock.all.addresses?.includes('kriterion.beispiel.de') &&
      stock.all.addresses.length === 2 && equal(stock.all.items.map(i => i.id), [stock.lamp, stock.plate, stock.late]),
      JSON.stringify({ ...stock.all, items: undefined }));
    // Eine andere Installation: anderer Schluessel, dieselbe Adresse, eigene Eintraege unter niedrigen Nummern.
    const Z = await instance('ziel', { PUBLIC_ADDRESS: 'https://kriterion.beispiel.de', ENCRYPTION_KEY: 'ab'.repeat(32) });
    for (const t2 of ['Eigen 1', 'Eigen 2', 'Eigen 3', 'Eigen 4', 'Eigen 5', 'Eigen 6', 'Eigen 7', 'Eigen 8']) await Z.item(t2);
    const own = await Z.item('Eigen 9', 'Siehe #/item/1');
    const r = await Z.upload(stock.all);
    const now = await landed(Z);
    check('Verweise auf Eintrag, Foto, Datei, Ordner und Kommentar treffen die neuen Nummern; Geloeschtes zeigt auf nichts',
      r.status === 200 && equal(seen(now), wanted(now)), JSON.stringify([seen(now), wanted(now)], null, 1));
    check('Vorhandene Texte im Ziel bleiben unberuehrt', (await Z.detail(own)).description === 'Siehe #/item/1');
    const far = 'https://woanders.beispiel.de/#/item/5';
    await Z.upload({ ...stock.all, addresses: ['woanders.beispiel.de'], items: [{ ...stock.all.items[0], id: 5, title: 'Fern', description: far, links: [far] }] });
    const farId = (await Z.as('owner', 'GET', '/api/items')).content.find(i => i.title === 'Fern')?.id;
    const farNow = await Z.detail(farId);
    check('Fuehrt die Adresse der Herkunft nicht hierher, bleibt sie im Block „Links“ mit ihrer Nummer stehen',
      farNow?.links?.[0]?.url === far && farNow.description === `#/item/${farId}`, `${farNow?.links?.[0]?.url} ${farNow?.description}`);
    await Z.S.stop();
  }

  group('Import: Verweise zwischen den Teilen eines Exports');
  for (const [name, order] of [['der Reihe nach', [0, 1]], ['in umgekehrter Reihenfolge', [1, 0]]]) {
    const Z = await instance(`teile-${order.join('')}`, { PUBLIC_ADDRESS: 'https://kriterion.beispiel.de', ENCRYPTION_KEY: 'ab'.repeat(32) });
    for (let i = 0; i < 9; i++) await Z.item(`Eigen ${i}`);
    const first = await Z.upload(stock.parts[order[0]]);
    const half = (await Z.as('owner', 'GET', '/api/items')).content.filter(i => !/^Eigen/.test(i.title));
    const between = [];
    for (const i of half) { const d = await Z.detail(i.id); between.push(d.description, ...d.comments.map(c => c.text)); }
    const second = await Z.upload(stock.parts[order[1]]);
    const now = await landed(Z);
    check(`Nach dem ersten Teil zeigt kein Verweis auf einen falschen Eintrag, ${name}`,
      first.status === 200 && between.join('\n').replace(/`[^`]*`|https:\/\/anders\S*/g, '').match(/#\/item\/(?!0\?was=)\d+/g) === null,
      between.join('\n'));
    // Ein Suchwort hinter der Adresse ueberlebt das Warten auf den zweiten Teil nicht.
    const goal = wanted(now, order[0] ? undefined : '');
    check(`Nach dem zweiten Teil treffen alle, ${name}`, second.status === 200 && equal(seen(now), goal),
      JSON.stringify([seen(now), goal], null, 1));
    await Z.S.stop();
  }

  group('Import: Umzug mit demselben Schluessel in eine leere Installation');
  for (const [name, order] of [['der Reihe nach', [0, 1]], ['in umgekehrter Reihenfolge', [1, 0]]]) {
    const Z = await instance(`umzug-${order.join('')}`, { PUBLIC_ADDRESS: 'https://kriterion.beispiel.de' });
    for (const i of order) await Z.upload(stock.parts[i]);
    const now = await landed(Z);
    const goal = wanted(now, order[0] ? undefined : '');
    check(`Kein Verweis trifft einen fremden Eintrag oder Kommentar unter der alten Nummer, zwei Teile ${name}`,
      equal(seen(now), goal), JSON.stringify([seen(now), goal], null, 1));
    if (!order[0]) {
      const { source } = await Z.download('photos=0');
      await Z.S.stop();
      const again = await instance(`umzug-${order.join('')}`);
      const later = (await again.download('photos=0')).source;
      check('Jede Installation hat eine eigene Kennung, auch mit demselben Schluessel; sie bleibt nach einem Neustart',
        /^[0-9a-f]{12}$/.test(source) && source !== stock.source && later === source, `${stock.source} ${source} ${later}`);
      await again.S.stop();
    } else await Z.S.stop();
  }

  group('Import: ein Export von nach dem Backup, das zurueckgespielt wurde');
  {
    let R = await instance('stand');
    for (const title of ['Alt 1', 'Alt 2', 'Alt 3']) await R.item(title);
    await R.S.stop();
    // Das Backup nimmt die Kennung mit; im alten Stand sind die Nummern der spaeteren Eintraege wieder frei.
    for (const copy of ['zurueck', 'weiter']) fs.cpSync(path.join(root, 'stand'), path.join(root, copy), { recursive: true });
    R = await instance('stand');
    const [near, far, gone] = [await R.item('Neu 4'), await R.item('Neu 5'), await R.item('weg')];
    await R.as('owner', 'PUT', '/api/items/2', { description: `#/item/${near} #/item/${far} #/item/${gone} #/item/1` });
    await R.as('owner', 'DELETE', `/api/items/${gone}`);
    const parts = [await R.download(`photos=0&from=2&to=${near}&part=1&parts=2`), await R.download(`photos=0&from=${far}&to=99&part=2&parts=2`)];
    await R.S.stop();
    R = await instance('zurueck');
    for (const part of parts) await R.upload(part);
    const list = (await R.as('owner', 'GET', '/api/items')).content;
    const at = (title) => Math.max(...list.filter(i => i.title === title).map(i => i.id));
    const text = (await R.detail(at('Alt 2'))).description;
    check('Verweise treffen die neuen Nummern oder den vorhandenen Eintrag, nie einen anderen unter der alten Nummer',
      text === `#/item/${at('Neu 4')} #/item/${at('Neu 5')} #/item/0?was=${parts[0].source}.i${gone} #/item/1`,
      `${text} · ${list.map(i => `${i.id}=${i.title}`).join(' ')}`);
    await R.S.stop();

    // Erst weitergearbeitet, dann eingespielt: die freien Nummern gehoeren jetzt neuen Eintraegen.
    R = await instance('weiter');
    await new Promise(done => setTimeout(done, 1100));   // created_at zaehlt in Sekunden
    for (const title of ['Danach 4', 'Danach 5', 'Danach 6']) await R.item(title);
    for (const part of parts) await R.upload(part);
    const after = (await R.as('owner', 'GET', '/api/items')).content;
    const there = (title) => Math.max(...after.filter(i => i.title === title).map(i => i.id));
    const late = (await R.detail(there('Alt 2'))).description;
    check('Auch neue Eintraege unter den alten Nummern trifft kein Verweis',
      late === `#/item/${there('Neu 4')} #/item/${there('Neu 5')} #/item/0?was=${parts[0].source}.i${gone} #/item/1`,
      `${late} · ${after.map(i => `${i.id}=${i.title}`).join(' ')}`);

    const lamp = await R.item('Lampe');
    const shot = await R.photo(lamp);
    const letter = await R.item('Notiz', `#/item/${lamp}/photo/${shot}`);
    const own = await R.download(`photos=0&from=${letter}&to=${letter}&part=1&parts=1`);
    await R.as('owner', 'DELETE', `/api/items/${lamp}`);
    await new Promise(done => setTimeout(done, 1100));
    await R.restore('Lampe');
    await R.upload(own);
    const again = (await R.as('owner', 'GET', '/api/items')).content.filter(i => i.title === 'Notiz').map(i => i.id);
    const kept = (await R.detail(Math.max(...again))).description;
    check('Ein Foto, das inzwischen aus dem Papierkorb zurueck ist, bleibt das Ziel',
      again.length === 2 && kept === `#/item/${lamp}/photo/${shot}`, `${kept} ${again}`);
    await R.S.stop();
  }

  group('Import: die eigene Datei nach einem frueheren Import');
  {
    const tick = () => new Promise(done => setTimeout(done, 1100));   // die Zeiten zaehlen in Sekunden
    const newest = (list, title) => Math.max(...list.filter(i => i.title === title).map(i => i.id));
    let R = await instance('eigen');
    const items = async () => (await R.as('owner', 'GET', '/api/items')).content;
    for (const title of ['Alt 1', 'Alt 2', 'Alt 3']) await R.item(title);
    await R.upload(await R.download('photos=0'), 'replace');
    const target = newest(await items(), 'Alt 1');
    await tick();
    const letter = await R.item('Notiz', `siehe #/item/${target}`);
    await R.upload(await R.download(`photos=0&from=${letter}&to=${letter}&part=1&parts=1`));
    const copy = (await R.detail(newest(await items(), 'Notiz'))).description;
    check('Eine Nummer, die ein Import vor der Datei vergeben hat, bleibt das Ziel', target > 3 && copy === `siehe #/item/${target}`, `${target} ${copy}`);
    await R.S.stop();

    R = await instance('teil');
    for (const title of ['Alt 1', 'Alt 2', 'Alt 3']) await R.item(title);
    await R.S.stop();
    fs.cpSync(path.join(root, 'teil'), path.join(root, 'teil2'), { recursive: true });
    R = await instance('teil');
    const shot = await R.photo(3), bill = await R.file(3, 'neu.txt');
    const far = await R.item('Neu 4');
    await R.as('owner', 'PUT', '/api/items/1', { description: `#/item/3/photo/${shot} #/item/3/file/${bill} #/item/${far}` });
    const parts = [await R.download('photos=1&from=1&to=2&part=1&parts=2'), await R.download('photos=1&files=1&from=3&to=99&part=2&parts=2')];
    await R.S.stop();
    // Das Backup ist zurueck; Foto, Datei und Eintrag unter den alten Nummern gehoeren jetzt zu anderem.
    R = await instance('teil2');
    const [foreign, other] = [await R.photo(2), await R.file(2, 'anders.txt')];
    await tick();
    await R.upload({ ...stock.all, items: [{ ...stock.all.items[1], title: 'Fremd' }] });
    const taken = newest(await items(), 'Fremd');
    await R.upload(parts[0]);
    const half = (await R.detail(newest(await items(), 'Alt 1'))).description;
    await R.upload(parts[1]);
    const list = await items(), third = await R.detail(newest(list, 'Alt 3'));
    const whole = (await R.detail(newest(list, 'Alt 1'))).description;
    const was = `#/item/0?was=${parts[0].source}.`;
    check('Nach einem Teil warten Verweise, deren alte Nummer inzwischen etwas anderes traegt',
      foreign === shot && other === bill && taken === far && half === `${was}p${shot} ${was}f${bill} ${was}i${far}`, `${foreign} ${shot} ${other} ${bill} ${taken} ${far} ${half}`);
    check('Nach dem zweiten Teil treffen sie Foto, Datei und Eintrag, die er mitbringt',
      whole === `#/item/${third.id}/photo/${third.photos[0]?.id} #/item/${third.id}/file/${third.attachments[0]?.id} #/item/${newest(list, 'Neu 4')}`, whole);
    await R.S.stop();
  }

  group('Import: Exportdateien frueherer Versionen');
  {
    const plain = JSON.parse(JSON.stringify(stock.all));
    Object.assign(plain, { version: 23 });
    delete plain.source; delete plain.addresses;
    for (const i of plain.items) for (const x of [i, ...i.photos, ...i.attachments, ...i.folders, ...i.comments]) delete x.id;
    const r = await A.upload(plain);
    const now = await landed(A);
    check('Ohne Nummern in der Datei bleiben die Texte, wie sie sind; alles andere kommt an',
      r.status === 200 && r.content.items === 3 && now.lamp.description === stock.text && now.plate.photos.length === 1,
      `${r.status} ${JSON.stringify(r.content)} ${now.lamp?.description}`);
  }

  group('Import: der Beitrag eines bekannten Verfassers gewinnt gegen einen unbekannten');
  {
    const criteria = (await A.as('owner', 'GET', '/api/criteria')).content.map(c => c.name).slice(0, 3);
    const rate = (name, value, author) => ({ name, value, author });
    const day = (rating, author, tags = []) => ({ day: '2026-03-01', rating, author, tags });
    const doc = (order) => ({ version: 24, criteria, items: [{ title: `Streit ${order}`,
      ratings: order === 'vorn' ? [rate(criteria[0], 5, 'owner'), rate(criteria[0], 1, 'tom'), rate(criteria[1], 2, 'tom'), rate(criteria[1], 3, 'uwe'), rate(criteria[2], 4, 'mara')]
        : [rate(criteria[1], 2, 'tom'), rate(criteria[1], 3, 'uwe'), rate(criteria[0], 1, 'tom'), rate(criteria[0], 5, 'owner'), rate(criteria[2], 4, 'mara')],
      testDays: order === 'vorn' ? [day(4, 'owner', ['draussen']), day(1, 'deleted-77', ['drinnen']), day(3, 'mara')]
        : [day(1, 'deleted-77', ['drinnen']), day(3, 'mara'), day(4, 'owner', ['draussen'])],
      folders: [{ name: 'Belege', author: 'deleted-77', testDay: order === 'vorn' ? 1 : 0 }] }] });
    for (const order of ['vorn', 'hinten']) {
      const r = await A.upload(doc(order));
      const id = (await A.as('owner', 'GET', '/api/items')).content.find(i => i.title === `Streit ${order}`)?.id;
      const got = A.inDb(d => ({
        ratings: d.prepare(`SELECT c.name, r.value, u.username AS who FROM ratings r JOIN rating_criteria c ON c.id = r.criterion_id
          JOIN users u ON u.id = r.user_id WHERE r.item_id = ? ORDER BY c.sort_order, r.value`).all(id).map(z => `${criteria.indexOf(z.name)}:${z.value}:${z.who}`),
        days: d.prepare(`SELECT t.id, t.rating, u.username AS who FROM test_days t JOIN users u ON u.id = t.user_id WHERE t.item_id = ? ORDER BY t.rating`)
          .all(id).map(z => `${z.rating}:${z.who}:${d.prepare('SELECT g.name FROM test_day_tags x JOIN tags g ON g.id = x.tag_id WHERE x.test_day_id = ?')
            .all(z.id).map(g => g.name).join()}`) }));
      check(`Eigene Bewertung und eigener Testtag samt Tag bleiben; Unbekannte bekommen nur freie Plaetze, eigene Zeile ${order}`,
        equal(got.ratings, ['0:5:owner', '1:2:owner', '2:4:mara']) && equal(got.days, ['3:mara:', '4:owner:draussen']), JSON.stringify(got));
      check(`Die Antwort zaehlt Weggelassenes und nennt die unbekannten Namen, eigene Zeile ${order}`,
        r.content?.testDays === 2 && equal(r.content?.authorSkipped, { ratings: 2, testDays: 1 }) &&
        equal(r.content?.authorUnknown, ['deleted-77', 'tom', 'uwe']) && r.content?.foldersWithoutDay === 1, JSON.stringify(r.content));
    }
  }

  group('Import und Papierkorb: eine zurueckgenommene Bewertung belegt keinen Platz');
  {
    const criteria = (await A.as('owner', 'GET', '/api/criteria')).content;
    const [c1, c2, c3] = criteria.map(c => c.name);
    const stars = (id) => A.inDb(d => d.prepare(`SELECT c.name, r.value, u.username AS who FROM ratings r JOIN rating_criteria c ON c.id = r.criterion_id
      JOIN users u ON u.id = r.user_id WHERE r.item_id = ? ORDER BY c.sort_order, r.id`).all(id).map(z => `${[c1, c2, c3].indexOf(z.name)}:${z.value}:${z.who}`));
    const rate = (name, value, author) => ({ name, value, author });
    const doc = { version: 24, criteria: [c1, c2, c3], items: [{ title: 'Nullen', ratings: [rate(c1, 0, 'owner'), rate(c1, 5, 'tom'),
      rate(c2, 0, 'tom'), rate(c2, 5, 'uwe'), rate(c3, 4, 'tom'), rate(c3, 0, 'owner')] }] };
    const r = await A.upload(doc);
    const id = (await A.as('owner', 'GET', '/api/items')).content.find(i => i.title === 'Nullen')?.id;
    check('Import: der Wert eines unbekannten Verfassers bleibt, gleich wo die 0 in der Datei steht; nichts gilt als weggelassen',
      equal(stars(id), ['0:5:owner', '1:5:owner', '2:4:owner']) && equal(r.content?.authorSkipped, { ratings: 0, testDays: 0 }),
      `${stars(id).join(' ')} ${JSON.stringify(r.content?.authorSkipped)}`);

    const lamp = await A.item('Zurueckgenommen');
    await A.as('owner', 'PUT', `/api/items/${lamp}`, { tested: true });
    const crit = criteria.find(c => c.name === c1).id;
    await A.as('mara', 'PUT', `/api/items/${lamp}/ratings`, { criterionId: crit, value: 5 });
    for (const value of [3, 0]) await A.as('owner', 'PUT', `/api/items/${lamp}/ratings`, { criterionId: crit, value });
    const row = (await A.download('photos=0')).items.find(i => i.title === 'Zurueckgenommen').ratings;
    await A.as('owner', 'DELETE', `/api/items/${lamp}`);
    A.inDb(d => d.prepare("UPDATE users SET username = 'maria' WHERE username = 'mara'").run());
    const back = await A.restore('Zurueckgenommen');
    A.inDb(d => d.prepare("UPDATE users SET username = 'mara' WHERE username = 'maria'").run());
    check('Papierkorb: die 0 steht in der Datei, verdraengt aber die Bewertung eines umbenannten Accounts nicht',
      row.length === 2 && equal(stars(lamp), ['0:5:owner']) && back.content?.authorSkipped?.ratings === 0,
      `${row.map(z => z.value).join()} ${stars(lamp).join(' ')} ${JSON.stringify(back.content)}`);
  }

  group('Import „Ersetzen“: Kriterien, die nicht in der Datei stehen');
  {
    const names = async () => (await A.as('owner', 'GET', '/api/criteria')).content.map(c => c.name);
    const before = await names();
    const none = await A.upload({ version: 24, items: [{ title: 'Ohne Kriterien' }] }, 'replace');
    const kept = await names();
    const empty = await A.upload({ version: 24, criteria: ['  '], items: [] }, 'replace');
    const keptToo = await names();
    check('Nennt die Datei keine, bleiben die vorhandenen', none.status === 200 && empty.status === 200 && before.length > 1 &&
      equal(kept, before) && equal(keptToo, before), JSON.stringify([before, kept, keptToo]));
    const merged = await A.upload({ version: 24, criteria: ['Lautstaerke'], items: [] }, 'merge');
    check('„Zusammenfuehren“ laesst sie stehen', merged.status === 200 && equal(await names(), [...before, 'Lautstaerke']), JSON.stringify(await names()));
    const swapped = await A.upload({ version: 24, criteria: ['Griffigkeit', before[1].toUpperCase()],
      items: [{ title: 'Mit Kriterien', ratings: [{ name: 'Griffigkeit', value: 4, author: 'owner' }] }] }, 'replace');
    const now = A.inDb(d => d.prepare('SELECT name, sort_order FROM rating_criteria ORDER BY sort_order').all());
    check('Nennt sie welche, bleiben nur diese; ein vorhandenes behaelt seine Zeile, die Reihenfolge ist lueckenlos',
      swapped.status === 200 && equal(now.map(z => z.name), [before[1], 'Griffigkeit']) && equal(now.map(z => z.sort_order), [0, 1]), JSON.stringify(now));
  }

  group('Import: ein zweiter waehrend eines laufenden');
  {
    // Viele Fotos halten den ersten auf; der zweite kommt, sobald der erste angenommen ist.
    const big = { version: 24, items: Array.from({ length: 60 }, (x, i) => ({ title: `Serie ${i}`,
      photos: Array.from({ length: 4 }, () => ({ mime_type: 'image/png', data_base64: PNG.toString('base64') })) })) };
    await A.as('owner', 'POST', '/api/confirm', { password: pw('owner'), purpose: 'import', target: null });
    const form = () => { const fd = new FormData(); fd.append('file', new Blob([JSON.stringify(big)]), 'export.json'); fd.append('mode', 'merge'); return fd; };
    let done = false;
    const first = A.as('owner', 'POST', '/api/import', form()).finally(() => { done = true; });
    let second = null, tries = 0;
    for (; !done && second?.status !== 409 && tries < 200; tries++) second = await A.as('owner', 'POST', '/api/import', form());
    const a = await first;
    const count = (await A.as('owner', 'GET', '/api/items')).content.filter(i => /^Serie/.test(i.title)).length;
    check('409 mit Text, ohne die Datei zu lesen; der erste laeuft durch, kein Eintrag doppelt',
      a.status === 200 && second?.status === 409 && second.content?.error === DE['server.importRunning'] && count === 60,
      `${a.status} ${second?.status} ${JSON.stringify(second?.content)} ${count} Versuche ${tries}`);
    const after = await A.upload({ version: 24, items: [{ title: 'Danach' }] });
    const broken = await A.upload({ version: 2, items: [] });
    const last = await A.upload({ version: 24, items: [{ title: 'Danach 2' }] });
    check('Danach geht der naechste, auch nach einem abgewiesenen', after.status === 200 && broken.status === 400 && last.status === 200,
      `${after.status} ${broken.status} ${last.status}`);
    check('Nichts bleibt unter data/import/ liegen', fs.readdirSync(path.join(root, 'a', 'import')).length === 0);
  }

  await A.S.stop();

  group('Server: Zeitlimit einer Anfrage');
  {
    const probe = path.join(root, 'limits.js');
    fs.writeFileSync(probe, `const http = require('http');
      const listen = http.Server.prototype.listen;
      http.Server.prototype.listen = function (...a) {
        this.once('listening', () => setImmediate(() => console.log('GRENZEN ' + this.requestTimeout + ' ' + this.headersTimeout)));
        return listen.apply(this, a);
      };`);
    const L = await instance('grenzen', { NODE_OPTIONS: `--require ${probe}` });
    await H.logUntil(L.S.log, /GRENZEN/);
    const [, request, headers] = /GRENZEN (\d+) (\d+)/.exec(L.S.log()) || [];
    check('Zwei Stunden fuer die ganze Anfrage, die Kopfzeilen weiter 60 s', request === '7200000' && headers === '60000', `${request} ${headers}`);
    await L.S.stop();
  }

  fs.rmSync(root, { recursive: true, force: true });

  /* ---- Oberflaeche ---- */
  let JSDOM = null;
  try { ({ JSDOM } = require('jsdom')); } catch { return; }
  const click = (w, el) => el?.dispatchEvent(new w.MouseEvent('click', { bubbles: true, cancelable: true }));
  const text = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();
  const say = (key, values = {}) => String(DE[key] ?? `[${key}]`).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? `{${k}}`);

  group('Verweise anzeigen: Kurzform und beide Adressen');
  {
    const { w } = buildDom(JSDOM, { settings: { filters: null, language: 'de', publicAddress: 'https://kriterion.example/nas' } });
    await until(w, (x) => !!x.document.getElementById('count') && openRequests(x) === 0, 3000, 'die Uebersicht');
    const here = w.location.origin + w.location.pathname, outside = 'https://kriterion.example/nas/';
    w.eval(`COMMENT_REFS.set('i1', { key: 'i1', id: 1, itemId: 1, itemTitle: 'Der Eintrag', number: null });
            COMMENT_REFS.set('c2', { key: 'c2', id: 2, itemId: 1, itemTitle: 'Der Eintrag', number: 7 });
            COMMENT_REFS.set('i0', { key: 'i0', gone: true });`);
    const box = (raw) => { const b = w.document.createElement('div'); b.appendChild(w.markupNodes(raw, '', [])); return b; };
    const marks = (raw) => [...box(raw).querySelectorAll('.markup-ref')].map(text).join('|');
    const keys = (...list) => list.map(x => w.markupRefOf(x)).join(' ');
    check('Der Schluessel ist derselbe: Kurzform, eigene Adresse, PUBLIC_ADDRESS, mit http wie mit https',
      keys('#/item/1', `${here}#/item/1`, `${outside}#/item/1`, `${outside.replace('https:', 'http:')}#/item/1?c=2`,
        '#/item/1?c=2', '#/item/1/file/4/edit', '#/item/1/photo/5', '#/item/1/folder/6') === 'i1 i1 i1 c2 c2 f4 p5 o6',
      keys('#/item/1', `${here}#/item/1`, `${outside}#/item/1`, `${outside.replace('https:', 'http:')}#/item/1?c=2`));
    check('Fremde Adressen, andere Pfade und andere Seiten geben keinen',
      keys('https://fremde.example/#/item/1', 'https://kriterion.example/#/item/1', 'ftp://kriterion.example/nas/#/item/1',
        '#/system/users', '/nas/#/item/1').trim() === '', keys('https://kriterion.example/#/item/1', '#/system/users'));
    check('Die Kurzform wird eine Marke: roh, mit Name, in Klammern und am Satzende',
      marks('Siehe #/item/1?c=2, dann [dort](#/item/1) und (#/item/1).') === 'Der Eintrag#7|dort|Der Eintrag',
      box('Siehe #/item/1?c=2, dann [dort](#/item/1) und (#/item/1).').innerHTML);
    check('Eine volle Adresse unter PUBLIC_ADDRESS ebenso', marks(`${outside}#/item/1 und [Name](${outside}#/item/1)`) === 'Der Eintrag|Name',
      box(`${outside}#/item/1`).innerHTML);
    check('Eintrag 0 steht als geloescht da', box('[alt](#/item/0?was=abc.i5)').querySelector('.markup-ref.gone') !== null,
      box('[alt](#/item/0?was=abc.i5)').innerHTML);
    const open = box('[Name](#/item/77) und #/item/78');
    const links = [...open.querySelectorAll('a')];
    check('Ohne Auskunft bleibt ein Link in derselben Seite, ohne neues Fenster',
      links.map(a => a.getAttribute('href')).join(' ') === '#/item/77 #/item/78' &&
      links.every(a => !a.target) && !open.querySelector('.markup-out'), open.innerHTML);
    const foreign = ['[x](javascript:alert(1))', '[x](#/system/users)', '[x](#/item/1/photo/5/edit)', '[x](#/item/1/../2)', '[x](#/item/1"onclick=1)',
      '[x](//fremde.example/#/item/1)', 'nas/#/item/1', 'wort#/item/1', '#/item/x', '#/item/1/unfug/2', '#/item/'];
    const wrong = foreign.filter(raw => box(raw).querySelector('a'));
    check('Nur Verweise auf Eintraege, Kommentare, Fotos, Dateien und Ordner werden ein Link', wrong.length === 0,
      wrong.map(raw => box(raw).innerHTML).join(' | '));
    w.close();
  }

  group('Nach dem Zurueckholen gilt ein Verweis nicht mehr als geloescht');
  {
    const d = buildDom(JSDOM, { settings: { filters: null, language: 'de', isAdmin: true, isOwner: true } });
    const { w } = d;
    await until(w, (x) => !!x.document.getElementById('count') && openRequests(x) === 0, 3000, 'die Uebersicht');
    await sysSection(w, 'inventory');
    w.eval("COMMENT_REFS.set('i9', { key: 'i9', gone: true });");
    click(w, w.document.querySelector('.trash-back'));
    await until(w, (x) => d.sent.some(s => /^\/api\/trash\/\d+\/restore$/.test(s.url)) && openRequests(x) === 0, 3000, 'das Zurueckholen').catch(() => {});
    check('Aus dem Papierkorb: die gemerkte Auskunft faellt weg', d.sent.some(s => /restore$/.test(s.url)) && w.eval("COMMENT_REFS.has('i9')") === false,
      String(w.eval("COMMENT_REFS.has('i9')")));
    w.close();

    const e = buildDom(JSDOM, { hash: '#/item/1', settings: { filters: null, language: 'de', isAdmin: true, isOwner: true } });
    const x = e.w, inner = x.fetch;
    e.example.description = 'Plan #/item/1/file/99';
    let back = false;
    const give = (data) => Promise.resolve({ ok: true, status: 200, json: async () => data });
    x.fetch = (url, opt = {}) => {
      if (url.startsWith('/api/comment-refs')) return give(back ? [{ key: 'f99', id: 99, itemId: 1, itemTitle: 'Der Eintrag', filename: 'plan.pdf' }] : []);
      if (!url.endsWith('/deleted-files')) return inner(url, opt);
      if (opt.method !== 'POST') return give({ trash: [{ id: 7, filename: 'plan.pdf', size: 5, deletedAt: '2026-01-01 10:00:00' }], backups: [] });
      back = true;
      return give({ ...e.example, fetched: 1, refused: [] });
    };
    const mark = () => x.document.querySelector('#descview .markup-ref');
    await until(x, () => mark()?.classList.contains('gone') && openRequests(x) === 0, 3000, 'die Marke').catch(() => {});
    const before = !!mark()?.classList.contains('gone');
    click(x, x.document.getElementById('adeleted'));
    await until(x, () => x.document.querySelector('.adeleted-pick'), 3000, 'die geloeschten Dateien').catch(() => {});
    const pick = x.document.querySelector('.adeleted-pick');
    if (pick) { pick.checked = true; pick.dispatchEvent(new x.Event('change', { bubbles: true })); }
    click(x, x.document.querySelector('.adeleted [data-yes]'));
    await until(x, () => mark() && !mark().classList.contains('gone'), 3000, 'die neue Marke').catch(() => {});
    check('Im Eintrag: der Verweis in der Beschreibung zeigt die geholte Datei gleich wieder', before && back && !!mark() && !mark().classList.contains('gone'),
      `${before} ${back} ${x.document.getElementById('descview')?.innerHTML}`);
    x.close();
  }

  /* Oeffnet den Dialog zu einer Datei; `answer` ersetzt die Antwort von POST /api/import. */
  async function dialog(doc, answer = null) {
    const d = buildDom(JSDOM, { settings: { filters: null, language: 'de', isAdmin: true, isOwner: true },
      statsExport: { envelope: 4096, photos: 0, videos: 0, warnFrom: 1e9, oldest: 14 } });
    const { w } = d;
    const ready = (fn, what) => until(w, fn, 3000, what).catch(() => null);
    await ready((x) => !!x.document.getElementById('count') && openRequests(x) === 0, 'die Uebersicht');
    await sysSection(w, 'backup');
    const inner = w.fetch, posts = [];
    w.fetch = (url, opt) => {
      if (url !== '/api/import') return inner(url, opt);
      posts.push(url);
      return Promise.resolve({ ok: answer.status === 200, status: answer.status,
        json: async () => { if (!answer.json) throw new SyntaxError('kein JSON'); return answer.json; } });
    };
    w.document.getElementById('imp').onchange({ target: { files: [new w.File([JSON.stringify(doc)], 'export.json')], value: '' } });
    const top = () => [...w.document.querySelectorAll('.backdrop')].pop();
    await ready(() => !!top(), 'der Dialog');
    const first = top(), title = text(first?.querySelector('h2')), body = text(first);
    if (answer && first?.querySelector('[data-merge]')) {
      click(w, first.querySelector('[data-merge]'));
      await ready((x) => [...x.document.querySelectorAll('.backdrop h2')].some(h => text(h) === DE['card.importRunTitle']), 'der Hinweis');
      click(w, top().querySelector('[data-yes]'));
      await ready((x) => x.document.getElementById('confirm-pass'), 'das Passwort');
      await confirmImDom(d);
      await ready((x) => posts.length && openRequests(x) === 0 && (x.document.querySelector('.toast') ||
        [DE['card.importDone'], DE['card.importNoAnswer']].includes(text(top()?.querySelector('h2')))), 'die Antwort');
    }
    const result = { title, body, first, last: text(top()), toast: text(w.document.querySelector('.toast')), posts: posts.length, sent: d.sent };
    w.close();
    return result;
  }
  const item = (more = {}) => ({ title: 'X', ...more });

  group('Papierkorb: die Meldung nennt, was beim Zurueckholen wegfiel');
  {
    const said = [];
    for (const authorSkipped of [{ ratings: 2, testDays: 1 }, { ratings: 0, testDays: 0 }]) {
      const { w } = buildDom(JSDOM, { settings: { filters: null, language: 'de', isAdmin: true, isOwner: true } });
      await until(w, (x) => !!x.document.getElementById('count') && openRequests(x) === 0, 3000, 'die Uebersicht');
      await sysSection(w, 'inventory');
      const inner = w.fetch;
      w.fetch = (url, opt) => (!/^\/api\/trash\/\d+\/restore$/.test(url) ? inner(url, opt)
        : Promise.resolve({ ok: true, status: 200, json: async () => ({ ok: true, itemId: 77, title: 'X', authorUnknown: ['ben'], authorSkipped }) }));
      click(w, w.document.querySelector('.trash-back'));
      await until(w, (x) => x.document.querySelector('.toast'), 3000, 'die Meldung').catch(() => {});
      said.push(text(w.document.querySelector('.toast')));
      w.close();
    }
    const left = say('card.importSkipped', { counts: `2 ${DE['vocabulary.ratingMany']} und 1 ${DE['vocabulary.dayOne']}` });
    check('Weggelassene Bewertungen und Testtage stehen mit Zahl da, neben den unbekannten Verfassern',
      said[0].endsWith(`${say('card.postsAssignedHint', { names: 'ben' })} ${left}`), said[0]);
    check('Fiel nichts weg, steht der Satz nicht da', said[1].endsWith(say('card.postsAssignedHint', { names: 'ben' })), said[1]);
  }

  group('Dialog beim Import: Ablehnung vor dem Passwort');
  {
    const noItems = await dialog({ version: 24, exported_at: '2026-01-01T00:00:00Z' });
    const noVersion = await dialog({ items: [item()] });
    const old = await dialog({ version: 13, items: [item()] });
    const empty = await dialog({ version: 24, items: [] });
    const refused = (r, sentence) => r.title === DE['card.importNotPossible'] && r.body.includes(sentence) && !r.first?.querySelector('[data-merge]');
    check('Ohne `items` sagt der Dialog es gleich', refused(noItems, DE['server.exportEmpty']), noItems.body);
    check('Ein zu altes oder fehlendes Format ebenso, mit beiden Nummern',
      refused(old, say('server.exportTooOld', { format: 13, oldest: 14 })) && refused(noVersion, say('server.exportTooOld', { format: '?', oldest: 14 })),
      `${old.body} | ${noVersion.body}`);
    check('Eine leere Liste bleibt erlaubt', !!empty.first?.querySelector('[data-merge]'), empty.body);
  }

  group('Dialog beim Import: unbekannte Verfasser vor dem Start');
  {
    const r = await dialog({ version: 24, items: [item({ author: 'CHEFIN', comments: [{ text: 'a', author: 'anna' }],
      ratings: [{ name: 'k', value: 3, author: 'bernd' }], testDays: [{ day: '2026-01-01', rating: 3, author: 'deleted-3' }] })] });
    const names = `anna, bernd und ${say('list.deletedUser', { id: 3 })}`;
    check('Der Dialog nennt sie, gelöschte Benutzer in Worten, und raet zum Anlegen',
      r.body.includes(say('card.importUnknownHint', { names })) && r.body.includes(DE['card.importCreateHint'].trim()) && !r.body.includes('deleted-3'), r.body);
    const gone = await dialog({ version: 24, items: [item({ comments: [{ text: 'a', author: 'deleted-3' }] })] });
    check('Sind es nur geloeschte, faellt der Rat weg',
      gone.body.includes(say('list.deletedUser', { id: 3 })) && !gone.body.includes(DE['card.importCreateHint'].trim()), gone.body);
    const known = await dialog({ version: 24, items: [item({ author: 'Chefin', comments: [{ text: 'a', author: 'bert' }] })] });
    check('Kennt die Instanz alle, steht nichts davon da', !!known.first && !known.first.querySelector('.import-unknown'), known.body);
  }

  group('Dialog beim Import: Antwort und Ergebnis');
  {
    const file = { version: 24, items: [item()] };
    const json = { ok: true, items: 1, photos: 0, videos: 0, attachments: 0, authorUnknown: ['anna', 'deleted-3'], authorSkipped: { ratings: 2, testDays: 1 } };
    const good = await dialog(file, { status: 200, json });
    check('Das Ergebnis nennt Weggelassenes mit Zahl und geloeschte Benutzer in Worten',
      good.last.includes(say('card.importSkipped', { counts: `2 ${DE['vocabulary.ratingMany']} und 1 ${DE['vocabulary.dayOne']}` })) &&
      good.last.includes(`anna, ${say('list.deletedUser', { id: 3 })}`), good.last);
    const none = await dialog(file, { status: 200, json: { ...json, authorSkipped: { ratings: 0, testDays: 0 } } });
    check('Ohne Weggelassenes steht der Satz nicht da', none.posts === 1 && none.last.includes(DE['card.importDone']) &&
      !none.last.includes(DE['card.importSkipped'].split('{')[0].trim()), none.last);
    const lost = [];
    for (const status of [502, 504, 524]) lost.push(await dialog(file, { status }));
    check('502, 504 und 524 ohne JSON: der Import kann noch laufen, erst in die Uebersicht schauen',
      lost.every((r, i) => r.last.includes(DE['card.importNoAnswer']) &&
        r.last.includes(say('card.importStillRunning', { status: [502, 504, 524][i], entryMany: DE['vocabulary.entryMany'] })) && !r.toast),
      lost.map(r => `${r.last} ${r.toast}`).join(' | '));
    const big = await dialog(file, { status: 413 });
    check('413 ohne JSON nennt den Reverse Proxy', big.toast === DE['card.importTooLarge'], big.toast);
    const busy = await dialog(file, { status: 409, json: { error: DE['server.importRunning'] } });
    check('409 zeigt den Text des Servers', busy.toast === DE['server.importRunning'], busy.toast);
  }
}

module.exports = run;
if (require.main === module) H.standalone(run, __filename);
