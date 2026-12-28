/* Testumgebung fuer Screenshots der Oberflaeche von Kriterion.
   startCopy(port) startet einen Server auf einer frischen Kopie von work/seed-data, newPage() oeffnet
   eine angemeldete Seite in einer Geraetegroesse. Alles Erzeugte liegt in work/. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const UX = __dirname;
const WORK = path.join(UX, 'work');
const SEED = path.join(WORK, 'seed-data');
const RUNS = path.join(WORK, 'runs');
const SHOTS = path.join(WORK, 'shots');
const WRAPPER = path.join(UX, 'tmpfs-run.sh');
// Ein Schluessel fuer seed-data und alle Kopien; ein neuer passt nicht zu vorhandenen Beispieldaten.
const KEY = (() => {
  const file = path.join(WORK, 'key.txt');
  if (!fs.existsSync(file)) {
    fs.mkdirSync(WORK, { recursive: true });
    fs.writeFileSync(file, crypto.randomBytes(32).toString('hex') + '\n');
  }
  return fs.readFileSync(file, 'utf8').trim();
})();

/* Zugangsdaten der Beispieldaten; seed.js legt sie an, manifest.json nennt sie. */
const ADMIN = { user: 'admin', password: 'Kriterion-Test-2026' };
const SECOND = { user: 'mara', password: 'Mara-Test-2026!' };

let playwright = null;
function pw() {
  if (playwright) return playwright;
  for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright']) {
    try { playwright = require(p); return playwright; } catch {}
  }
  throw new Error('playwright nicht gefunden');
}

/* ---- Geraete ---- */
const UA_PHONE = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/141.0.0.0 Mobile Safari/537.36';
const UA_TABLET = 'Mozilla/5.0 (Linux; Android 14; Pixel Tablet) AppleWebKit/537.36 (KHTML, like Gecko) ' +
  'Chrome/141.0.0.0 Safari/537.36';
const DEVICES = {
  desktop:      { viewport: { width: 1440, height: 900 },  deviceScaleFactor: 1,     isMobile: false, hasTouch: false },
  tabletHoch:   { viewport: { width: 820,  height: 1180 }, deviceScaleFactor: 2,     isMobile: true,  hasTouch: true, userAgent: UA_TABLET },
  tabletQuer:   { viewport: { width: 1180, height: 820 },  deviceScaleFactor: 2,     isMobile: true,  hasTouch: true, userAgent: UA_TABLET },
  telefon:      { viewport: { width: 411,  height: 891 },  deviceScaleFactor: 2.625, isMobile: true,  hasTouch: true, userAgent: UA_PHONE },
  telefonKlein: { viewport: { width: 360,  height: 780 },  deviceScaleFactor: 3,     isMobile: true,  hasTouch: true, userAgent: UA_PHONE }
};

/* ---- HTTP mit Cookies und CSRF ---- */
class Client {
  constructor(base) { this.base = base; this.cookies = new Map(); }
  cookieLine() { return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '); }
  take(res) {
    for (const one of res.headers.getSetCookie()) {
      const pair = one.split(';')[0];
      const at = pair.indexOf('=');
      const name = pair.slice(0, at).trim(), value = pair.slice(at + 1).trim();
      if (value) this.cookies.set(name, value); else this.cookies.delete(name);
    }
  }
  headers(extra = {}) {
    const h = { ...extra };
    if (this.cookies.size) h.cookie = this.cookieLine();
    // Der Wert des CSRF-Cookies ist der erwartete Header (auth.js csrfToken).
    const token = this.cookies.get('kriterion_csrf');
    if (token) h['x-csrf-token'] = token;
    return h;
  }
  async raw(method, filePath, { body, headers } = {}) {
    const res = await fetch(this.base + filePath, { method, headers: this.headers(headers), body });
    this.take(res);
    return res;
  }
  async call(method, filePath, body) {
    const res = await this.raw(method, filePath, body === undefined ? {}
      : { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) throw new Error(`${method} ${filePath} -> ${res.status}: ${typeof data === 'string' ? data : JSON.stringify(data)}`);
    return data;
  }
  async form(method, filePath, fields) {
    const fd = new FormData();
    for (const [k, v] of fields) {
      if (v && typeof v === 'object' && v.buffer) fd.append(k, new Blob([v.buffer], { type: v.type }), v.name);
      else fd.append(k, String(v));
    }
    const res = await this.raw(method, filePath, { body: fd });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) throw new Error(`${method} ${filePath} -> ${res.status}: ${typeof data === 'string' ? data : JSON.stringify(data)}`);
    return data;
  }
  /* Wie die Oberflaeche und test/frame.js sendFiles(): Beginn, dann Stuecke zu 8 MiB. */
  async upload(itemId, filename, content, folderId = null) {
    const begin = await this.call('POST', `/api/items/${itemId}/uploads`,
      { filename, size: content.length, modified: Date.now(), folderId });
    let at = begin.received, last = null;
    const PIECE = 8 * 1024 * 1024;
    do {
      const piece = content.subarray(at, at + PIECE);
      const res = await this.raw('PUT', `/api/uploads/${begin.id}`, { body: piece,
        headers: { 'content-type': 'application/octet-stream', 'upload-offset': String(at) } });
      const text = await res.text();
      if (!res.ok) throw new Error(`PUT /api/uploads -> ${res.status}: ${text}`);
      last = JSON.parse(text);
      at += piece.length;
    } while (at < content.length);
    return last;
  }
  async login(user, password) {
    return this.call('POST', '/api/login', { user, password });
  }
  playwrightCookies() {
    return [...this.cookies].map(([name, value]) => ({
      name, value, url: this.base, httpOnly: name === 'kriterion_session', sameSite: 'Lax' }));
  }
}

/* ---- Server ---- */
let unshareOk = null;
function canUnshare() {
  if (unshareOk === null)
    unshareOk = spawnSync('unshare', ['-m', 'sh', WRAPPER, WORK, 'true'], { stdio: 'ignore' }).status === 0;
  return unshareOk;
}

/* Wie test/frame.js startFurtherServer(): node server.js im Repository mit PORT, DATA_DIR, ENCRYPTION_KEY.
   Mit unshare liegt /tmp wie im Container auf tmpfs; ohne erzeugt Kriterion keine Proxys. */
function spawnServer(dataDir, port, { tmpfs = true } = {}) {
  const env = { ...process.env, PORT: String(port), DATA_DIR: dataDir, ENCRYPTION_KEY: KEY };
  for (const k of ['KRITERION_TESTBENCH', 'AUTH_RESET', 'BEHIND_PROXY', 'PUBLIC_ADDRESS']) delete env[k];
  const useNs = tmpfs && canUnshare();
  const child = useNs
    ? spawn('unshare', ['-m', 'sh', WRAPPER, WORK, process.execPath, 'server.js'], { cwd: ROOT, env })
    : spawn(process.execPath, ['server.js'], { cwd: ROOT, env });
  let log = '';
  child.stdout.on('data', d => { log += d; });
  child.stderr.on('data', d => { log += d; });
  const base = `http://127.0.0.1:${port}`;
  const exited = new Promise(r => child.on('exit', (code, signal) => r({ code, signal })));
  const ready = (async () => {
    for (let i = 0; i < 300; i++) {
      await new Promise(r => setTimeout(r, 100));
      if (child.exitCode !== null) throw new Error(`Server beendet (Code ${child.exitCode}), Port ${port}\n${log}`);
      try { if ((await fetch(`${base}/api/config`)).ok) return true; } catch {}
    }
    throw new Error(`Server auf Port ${port} nach 30 s nicht erreichbar\n${log}`);
  })();
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode !== null) return exited;
    child.kill('SIGTERM');
    const t = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} }, 15000);
    const r = await exited;
    clearTimeout(t);
    return r;
  };
  return { child, base, port, tmpfs: useNs, ready, stop, log: () => log };
}

let LAST_SESSION = null;

/* Kopiert seed-data nach runs/<port>-<zeit>, startet den Server, meldet admin an.
   `user`: 'admin' (Vorgabe) oder 'mara'. `keep`: Verzeichnis nach stop() behalten. */
async function startCopy(port, { user = 'admin', keep = false, tmpfs = true } = {}) {
  if (!fs.existsSync(path.join(SEED, 'katalog.sqlite')))
    throw new Error('work/seed-data fehlt: erst node tools/ux/seed.js');
  fs.mkdirSync(RUNS, { recursive: true });
  const dir = path.join(RUNS, `${port}-${Date.now()}`);
  fs.cpSync(SEED, dir, { recursive: true });
  const srv = spawnServer(dir, port, { tmpfs });
  try { await srv.ready; }
  catch (e) { await srv.stop(); if (!keep) fs.rmSync(dir, { recursive: true, force: true }); throw e; }
  const who = user === 'mara' ? SECOND : ADMIN;
  const c = new Client(srv.base);
  try { await c.login(who.user, who.password); }
  catch (e) { await srv.stop(); throw new Error(`Login gescheitert: ${e.message}\n${srv.log()}`); }
  const session = {
    base: srv.base, port, dir, user: who.user, tmpfs: srv.tmpfs,
    cookies: c.playwrightCookies(),
    cookieLine: c.cookieLine(),
    client: c,
    log: srv.log,
    stop: async () => {
      const r = await srv.stop();
      if (!keep) fs.rmSync(dir, { recursive: true, force: true });
      return r;
    }
  };
  LAST_SESSION = session;
  return session;
}

/* ---- Browser ---- */
/* Vorgabe: Microsoft Edge (Chromium, /opt/microsoft/msedge), weil es H.264 abspielt; das Chromium von
   Playwright (/opt/pw-browsers/chromium) kann kein H.264 und zeigt im Vollbild dann „nicht abspielbar".
   launch({ engine: 'chromium' }) nimmt das Chromium von Playwright. */
async function launch({ engine = 'msedge', ...options } = {}) {
  const { chromium } = pw();
  if (engine === 'msedge' && fs.existsSync('/opt/microsoft/msedge/msedge')) {
    try { return await chromium.launch({ headless: true, channel: 'msedge', ...options }); } catch {}
  }
  return chromium.launch({ headless: true, ...options });
}

/* Neue Seite in eigenem Kontext mit Geraet, Farbschema und den Cookies der Sitzung.
   Schliessen mit page.context().close(). */
async function newPage(browser, deviceName, { colorScheme = 'dark', session = LAST_SESSION, locale = 'de-DE' } = {}) {
  const d = DEVICES[deviceName];
  if (!d) throw new Error(`Unbekanntes Geraet ${deviceName}; bekannt: ${Object.keys(DEVICES).join(', ')}`);
  if (!session) throw new Error('Keine Sitzung: erst startCopy(port)');
  const ctx = await browser.newContext({ ...d, colorScheme, locale, timezoneId: 'Europe/Berlin' });
  await ctx.addCookies(session.cookies);
  const page = await ctx.newPage();
  page.kriterionBase = session.base;
  return page;
}

/* Oeffnet eine Adresse der Oberflaeche ('#/', '#/item/3', '#/system/personal') und wartet,
   bis keine Anfrage mehr laeuft und die Schriften geladen sind. */
async function open(page, hash = '#/', { settle = 400 } = {}) {
  const url = `${page.kriterionBase}/${hash.startsWith('#') ? hash : '#' + hash}`;
  const current = page.url();
  if (current.startsWith(page.kriterionBase) && current !== 'about:blank') {
    await page.evaluate(h => { location.hash = h; }, hash);
  } else {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
  }
  await settled(page, settle);
}

async function settled(page, extra = 400) {
  try { await page.waitForLoadState('networkidle', { timeout: 15000 }); } catch {}
  try { await page.evaluate(() => document.fonts && document.fonts.ready); } catch {}
  await page.waitForTimeout(extra);
}

/* Speichert nach shots/<bereich>/<name>.png und gibt den Pfad zurueck. */
async function shot(page, area, name, { fullPage = false } = {}) {
  const dir = path.join(SHOTS, area);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, name.endsWith('.png') ? name : name + '.png');
  await page.screenshot({ path: file, fullPage });
  return file;
}

/* Rechtecke aller Treffer eines Selektors, gerundet auf 0,1 px. */
async function measure(page, selector) {
  return page.$$eval(selector, els => els.map(e => {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    const f = (n) => Math.round(n * 10) / 10;
    return { x: f(r.x), y: f(r.y), w: f(r.width), h: f(r.height), fontSize: cs.fontSize,
      color: cs.color, background: cs.backgroundColor, text: (e.innerText || '').trim().slice(0, 60) };
  }));
}

module.exports = { ROOT, UX, WORK, SEED, RUNS, SHOTS, KEY, ADMIN, SECOND, DEVICES, Client, spawnServer,
  startCopy, launch, newPage, open, settled, shot, measure, pw };
