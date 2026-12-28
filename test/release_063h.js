/* Kriterion — Pruefstand: Image, Release, Werkzeuge. */
const H = require('./frame.js');

async function run() {
  const { fs, os, path, __dirname, group, check, spawnSync } = H;
  await H.mainServerReady();
  const read = (name) => fs.readFileSync(path.join(__dirname, ...name.split('/')), 'utf8');
  const there = (name) => fs.existsSync(path.join(__dirname, ...name.split('/')));
  const version = JSON.parse(read('package.json')).version;
  const DE = JSON.parse(read('public/languages/de.json'));
  const EN = JSON.parse(read('public/languages/en.json'));
  const docker = read('Dockerfile');
  const stages = docker.split(/^(?=FROM )/m).slice(1);
  const [builder, ffbuild, runtime] = stages;
  const compose = read('docker-compose.example.yml');

  group('Image: nur was der Betrieb braucht');
  {
    const rules = read('.dockerignore');
    const inside = ['server.js', 'keytool.js', 'usertool.js', 'package.json', 'package-lock.json', 'public/app.js',
      'public/languages/tr.json', 'keytool.sh', 'backuptool.sh', 'LICENSE', 'THIRD-PARTY.md'];
    const outside = ['.env', '.env.before-key-change-2026', '.git/config', '.github/workflows/release.yml', 'data/katalog.sqlite',
      'kriterion-backup/katalog.sqlite', 'node_modules/sharp/package.json', 'README.md', 'manual-de.md', 'DOCKERHUB.md',
      'CHANGELOG.md', 'CLAUDE.md', 'Doku/Stand.md', 'docs/screenshots/overview.webp', 'Dockerfile', 'docker-compose.yml',
      'test/frame.js', 'tools/comments.js', 'testbench.js', 'counterproof.js', 'server.log', 'public/.DS_Store'];
    const missing = inside.filter(f => H.dockerIgnored(rules, f)), extra = outside.filter(f => !H.dockerIgnored(rules, f));
    check('Ins Image kommen Module, public/, die beiden Skripte und die Lizenzen, sonst nichts',
      missing.length === 0 && extra.length === 0, `fehlt: ${missing.join(' ')} · zu viel: ${extra.join(' ')}`);
    const code = fs.readdirSync(__dirname).filter(f => f.endsWith('.js') && !/^(testbench|counterproof)\.js$/.test(f));
    check('Kein Modul liest eine Datei, die im Image fehlt',
      code.length > 15 && !code.some(f => /(README|manual|CHANGELOG|DOCKERHUB)[\w-]*\.md/.test(read(f).replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, ''))) &&
      !/(README|manual)[\w-]*\.md/.test(read('public/app.js') + read('public/index.html')), code.join(' '));
    check('Die Baustufe entfernt die Fassungen fuer musl und wasm und den Quelltext von SQLite; der Uebersetzer bleibt',
      /npm ci --omit=dev/.test(builder) && /@img\/\*linuxmusl\*/.test(builder) && /@img\/sharp-wasm32/.test(builder) &&
      /better-sqlite3-multiple-ciphers\/deps/.test(builder) && builder.indexOf('rm -rf node_modules') > builder.indexOf('npm ci') &&
      /install -y --no-install-recommends python3 make g\+\+/.test(builder) && !/^COPY \. /m.test(builder), builder);
    check('Pakete und Quelltext liegen in getrennten Schichten, npm und yarn fehlen in der Laufzeit',
      runtime.indexOf('COPY --from=builder /app/node_modules ./node_modules') > 0 &&
      runtime.indexOf('COPY . .') > runtime.indexOf('COPY --from=builder') &&
      /rm -rf [^&]*\/usr\/local\/lib\/node_modules[^&]*\/opt\/yarn-\*/.test(runtime), runtime.slice(0, 900));
  }

  group('Fremde Programme im Image: Lizenzen, Quellen, Labels');
  {
    const ffmpeg = (docker.match(/^ARG FFMPEG=(\S+)$/m) || [])[1];
    const third = there('THIRD-PARTY.md') ? read('THIRD-PARTY.md') : '';
    check('THIRD-PARTY.md nennt die Version von ffmpeg aus dem Dockerfile samt Adresse des Quelltexts',
      !!ffmpeg && third.includes(`ffmpeg ${ffmpeg}`) && third.includes(`https://ffmpeg.org/releases/ffmpeg-${ffmpeg}.tar.xz`) &&
      (third.match(/\d+\.\d+\.\d+/g) || []).every(v => v === ffmpeg), third.slice(0, 200));
    check('Und libx264, libvips und die Debian-Pakete mit Lizenz und Quelle',
      /libx264[^\n]*GPL-2\.0/.test(third) && /libvips[^\n]*LGPL-3\.0/.test(third) &&
      third.includes('https://github.com/lovell/sharp-libvips') && third.includes('https://sources.debian.org') &&
      third.includes('/usr/share/doc/ffmpeg'), third.slice(0, 400));
    check('Die Lizenztexte von ffmpeg kommen aus dem Archiv ins Image',
      /cp COPYING\.GPLv2 COPYING\.GPLv3 LICENSE\.md \/opt\/ff\/doc\//.test(ffbuild) &&
      runtime.includes('COPY --from=ffbuild /opt/ff/doc /usr/share/doc/ffmpeg'), 'COPYING fehlt');
    check('Das Image traegt Labels fuer Quelle und Lizenzen',
      /org\.opencontainers\.image\.source="?https:\/\/github\.com\/fardem\/kriterion"?/.test(runtime) &&
      /org\.opencontainers\.image\.licenses="MIT AND GPL-2\.0-or-later AND LGPL-3\.0-or-later"/.test(runtime), 'LABEL fehlt');
    check('Und die Einstellungen von Fontconfig samt beschreibbarem Cache, sonst stehen bei Vorschaubildern Fehler im Protokoll',
      /fonts-dejavu-core fontconfig-config /.test(runtime) && /^ENV .*\bXDG_CACHE_HOME=\/tmp$/m.test(runtime), 'fontconfig-config oder XDG_CACHE_HOME fehlt');
  }

  group('Beispieldateien: Image, Haertung, Englisch');
  {
    const image = (compose.match(/^ {4}image: (\S+)$/m) || [])[1];
    check('Die Compose-Datei nennt das Image mit der Version aus package.json und baut nichts',
      image === `fardem/kriterion:${version}` && !/^\s*build:/m.test(compose), `${image} gegen ${version}`);
    const active = compose.split('\n').filter(z => z.trim() && !/^\s*#/.test(z)).map(z => z.trim());
    check('Der Container laeuft schreibgeschuetzt, ohne neue Rechte und mit den sechs Rechten fuer ffmpeg',
      ['read_only: true', 'security_opt:', '- no-new-privileges:true', 'cap_drop: [ALL]',
        'cap_add: [CHOWN, DAC_OVERRIDE, FOWNER, KILL, SETGID, SETUID]'].every(z => active.includes(z)), active.join(' | '));
    const comments = ['.env.example', 'docker-compose.example.yml']
      .flatMap(f => read(f).split('\n').filter(z => /^\s*#/.test(z)).map(z => `${f}: ${z.trim()}`));
    const german = comments.filter(z => /[äöüßÄÖÜ]|\b(der|die|das|und|wie|ohne|leer|nicht|wenn|fuer|ist|Karte|Schluessel)\b/i.test(z));
    check('Die Kommentare der beiden Beispieldateien sind englisch',
      comments.length > 30 && german.length === 0, german.slice(0, 4).join(' · ') || `${comments.length} Zeilen`);
    const cards = comments.flatMap(z => [...z.matchAll(/"([^"]+)" card/g)].map(m => m[1]));
    const names = Object.values(EN);
    check('Sie nennen die Karten so, wie sie auf Englisch heissen',
      cards.length === 3 && cards.every(c => names.includes(c)), cards.join(' · '));
    const section = (compose.match(/README, "([^"]+)"/) || [])[1];
    check('Und einen Abschnitt, den es in der README gibt',
      !!section && new RegExp(`^#+ ${section}$`, 'm').test(read('README.md')), section);
  }

  group('Release: Tag, Pruefstand, zwei Architekturen, Docker Hub');
  {
    const flow = there('.github/workflows/release.yml') ? read('.github/workflows/release.yml') : '';
    const rows = flow.split('\n').filter(z => !/^\s*#/.test(z)).join('\n');
    const job = (name) => (new RegExp(`^ {2}${name}:\\n((?: {4}.*\\n|\\n)*)`, 'm').exec(rows + '\n') || [])[1] || '';
    const order = [...rows.slice(rows.indexOf('\njobs:')).matchAll(/^ {2}(\w+):$/gm)].map(m => m[1]);
    check('Der Lauf haengt an einem Tag der Form x.y.z und am Knopf, nicht an main',
      /^ {2}push:\n {4}tags: \['\[0-9\]\+\.\[0-9\]\+\.\[0-9\]\+'\]$/m.test(rows) && /^ {2}workflow_dispatch:$/m.test(rows) &&
      !/branches:/.test(rows), (rows.match(/^on:[\s\S]*?\n\n/m) || ['(keins)'])[0]);
    check('Er laeuft nur in fardem/kriterion, liest das Repository nur und fasst das Release nicht an',
      /^ {4}if: github\.repository == 'fardem\/kriterion'$/m.test(job('check')) && /^permissions:\n {2}contents: read$/m.test(rows) &&
      !/contents: write|gh release/.test(rows), job('check').slice(0, 200));
    check('Zuerst Tag gegen package.json und das Secret, dann der Pruefstand, dann der Bau, zuletzt die Tags',
      H.equal(order, ['check', 'test', 'build', 'publish']) &&
      /^ {4}needs: check\n {4}uses: \.\/\.github\/workflows\/pruefstand\.yml$/m.test(job('test')) &&
      /^ {4}needs: test$/m.test(job('build')) && /^ {4}needs: build$/m.test(job('publish')) &&
      /^ {2}workflow_call:$/m.test(read('.github/workflows/pruefstand.yml')), order.join(' '));
    // Der Schritt selbst, in einer Kopie mit gestelltem package.json.
    const script = ((job('check').match(/run: \|\n((?: {10}.*\n?)+)/) || [])[1] || 'exit 9').replace(/^ {10}/gm, '');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kriterion-release-'));
    fs.writeFileSync(path.join(dir, 'package.json'), '{ "version": "1.2.3" }');
    const step = (env) => {
      const r = spawnSync('bash', ['-e', '-c', script], { cwd: dir, encoding: 'utf8',
        env: { PATH: process.env.PATH, GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: '1.2.3', TOKEN: 'x', ...env } });
      return { status: r.status, text: r.stdout + r.stderr };
    };
    const good = step({}), wrong = step({ GITHUB_REF_NAME: '1.2.4' }), branch = step({ GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'main' }),
      bare = step({ TOKEN: '' });
    check('Falscher Tag, ein Zweig statt eines Tags und ein fehlendes Secret enden mit einem Satz',
      good.status === 0 && wrong.status === 1 && /::error::.*1\.2\.4.*1\.2\.3/.test(wrong.text) &&
      branch.status === 1 && /::error::.*main/.test(branch.text) && bare.status === 1 && /::error::.*DOCKERHUB_TOKEN/.test(bare.text),
      [good, wrong, branch, bare].map(r => `${r.status} ${r.text.trim()}`).join(' · '));
    fs.rmSync(dir, { recursive: true, force: true });
    const build = job('build'), publish = job('publish');
    check('Je Architektur ein eigener Runner, Push nur per Digest, danach Start im Container und ffmpeg',
      /arch: amd64, runner: ubuntu-24\.04 \}/.test(build) && /arch: arm64, runner: ubuntu-24\.04-arm \}/.test(build) &&
      !/qemu/.test(rows) && /push-by-digest=true/.test(build) && !/^\s+tags:/m.test(build) &&
      build.indexOf('/api/config') > build.indexOf('push-by-digest') && build.indexOf('ffmpeg -hide_banner -version') > build.indexOf('/api/config'),
      build.slice(0, 300));
    check('Dann die Tags x.y.z, x.y und latest ueber beide Digests und die Beschreibung aus DOCKERHUB.md',
      /imagetools create -t "\$IMAGE:\$VERSION" -t "\$IMAGE:\$\{VERSION%\.\*\}" -t "\$IMAGE:latest"/.test(publish) &&
      /"\$IMAGE@\$AMD64" "\$IMAGE@\$ARM64"/.test(publish) &&
      publish.indexOf('peter-evans/dockerhub-description') > publish.indexOf('imagetools create') &&
      /readme-filepath: \.\/DOCKERHUB\.md/.test(publish) && there('DOCKERHUB.md') && read('DOCKERHUB.md').length < 25000 &&
      ((publish.match(/short-description: (.+)/) || [])[1] || 'x'.repeat(101)).length <= 100, publish.slice(-500));
    const guide = read('Doku/Entwicklung.md').split(/^## /m).find(x => x.startsWith('Veröffentlichen')) || '';
    check('Doku/Entwicklung.md nennt den Tag ohne „v“, den Lauf und das Secret',
      !/\bv<Version>|\bv0\.\d|v…/.test(guide) && /DOCKERHUB_TOKEN/.test(guide) && /release\.yml/.test(guide),
      guide.slice(0, 300) || 'Abschnitt fehlt');
  }

  group('Werkzeuge: Rueckfrage vor change und owner, ja, yes und evet');
  {
    // Ein gestelltes docker schreibt seine Aufrufe mit und liest wie das echte die Eingabe; so laufen die Skripte ohne Container.
    const top = fs.mkdtempSync(path.join(os.tmpdir(), 'kriterion-wirt-'));
    const bin = path.join(top, 'bin'), calls = path.join(top, 'calls');
    fs.mkdirSync(bin);
    fs.writeFileSync(path.join(bin, 'docker'), '#!/bin/sh\necho "$@" >> "$DOCKER_CALLS"\n[ "$2" != run ] || cat > /dev/null\n', { mode: 0o755 });
    let n = 0;
    const host = (script, args, input) => {
      const dir = path.join(top, `p${++n}`, 'kriterion');
      fs.mkdirSync(path.join(dir, 'data'), { recursive: true });
      fs.copyFileSync(path.join(__dirname, script), path.join(dir, script));
      fs.writeFileSync(path.join(dir, 'docker-compose.yml'), 'services: {}\n');
      fs.writeFileSync(path.join(dir, '.env'), `ENCRYPTION_KEY=${'a'.repeat(64)}\n`);
      fs.rmSync(calls, { force: true });
      const r = spawnSync('bash', [script, ...args], { cwd: dir, encoding: 'utf8', input,
        env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, DOCKER_CALLS: calls } });
      return { status: r.status, text: r.stdout + r.stderr, calls: fs.existsSync(calls) ? fs.readFileSync(calls, 'utf8') : '',
        files: fs.readdirSync(dir), beside: fs.readdirSync(path.dirname(dir)) };
    };
    const no = ['nein\n', '', 'j\n', 'y\n'].map(a => host('keytool.sh', ['change'], a));
    check('keytool.sh change ohne Zustimmung: nichts angehalten, kein Backup, nichts geaendert',
      no.every(r => r.status === 0 && r.calls === '' && /Abgebrochen, nichts geaendert\./.test(r.text) &&
        /alten Schluessel/.test(r.text) && !r.files.some(f => /before-key-change/.test(f)) && r.beside.length === 1),
      no.map(r => `${r.status} ${r.calls.trim()} ${r.files.join(',')}`).join(' · '));
    const yes = ['ja\n', 'Yes\n', 'EVET\n'].map(a => host('keytool.sh', ['change'], a));
    check('keytool.sh change mit ja, Yes oder EVET haelt an und wechselt',
      yes.every(r => r.status === 0 && /^compose stop$/m.test(r.calls) && /keytool\.js change --env \/app\/wirt\/\.env .*--yes/.test(r.calls) &&
        r.calls.indexOf('compose stop') < r.calls.indexOf('keytool.js change')),
      yes.map(r => `${r.status} ${r.calls.trim()}`).join(' · '));
    const back = ['Ja\n', 'yes\n', 'Evet\n', 'j\n'].map(a => host('backuptool.sh', ['restore', '1'], a));
    check('backuptool.sh restore nimmt Ja, yes und Evet, nicht j',
      back.slice(0, 3).every(r => r.status === 0 && /backuptool\.js restore 1 --yes/.test(r.calls)) &&
      !/restore/.test(back[3].calls) && /Abgebrochen/.test(back[3].text), back.map(r => r.calls.trim().split('\n').pop()).join(' · '));

    const dir = path.join(top, 'data');
    const key = 'cd'.repeat(32);
    const tool = (file, args, input = '', more = {}) => {
      const r = spawnSync(process.execPath, [file, ...args], { cwd: __dirname, encoding: 'utf8', input,
        env: { ...process.env, DATA_DIR: dir, ENCRYPTION_KEY: key, ...more } });
      return { status: r.status, text: r.stdout + r.stderr };
    };
    const db = (code) => tool('-e', [`const { db } = require('./db'); const r = (() => { ${code} })(); console.log('ERGEBNIS ' + JSON.stringify(r ?? null));`]);
    const got = (r) => JSON.parse((r.text.match(/^ERGEBNIS (.*)$/m) || [null, 'null'])[1]);
    db(`for (const [n, r] of [['anna', 'owner'], ['bert', 'user'], ['cem', 'user'], ['dora', 'user']])
      db.prepare("INSERT INTO users (username, password_hash, role, status) VALUES (?, 'x', ?, 'active')").run(n, r);`);
    const roles = () => got(db("return db.prepare('SELECT username, role FROM users ORDER BY id').all().map(u => u.username + ':' + u.role)"));
    const asked = tool('usertool.js', ['owner', 'bert'], 'nein\n');
    const kept = roles();
    const agreed = tool('usertool.js', ['owner', 'bert'], 'Yes\n');
    check('usertool.js owner fragt nach, nennt die Folge und aendert ohne Zustimmung nichts',
      asked.status === 0 && /Eigentümer/.test(asked.text) && /Schlüssel/.test(asked.text) && /behalten/.test(asked.text) &&
      /Abgebrochen, nichts geändert\./.test(asked.text) && kept?.includes('bert:user') &&
      agreed.status === 0 && roles()?.includes('bert:owner'), `${JSON.stringify(kept)} ${asked.text.slice(0, 300)}`);
    const removed = ['cem', 'dora'].map((u, i) => tool('usertool.js', ['remove', u], ['EVET\n', 'yes\n'][i]));
    check('usertool.js remove nimmt EVET und yes', removed.every(r => /ist entfernt/.test(r.text)), removed.map(r => r.text.slice(-120)).join(' · '));
    db("db.prepare(\"INSERT INTO two_factor (user_id, secret, confirmed_at) SELECT id, 'X', datetime('now') FROM users WHERE username = 'bert'\").run()");
    const factor = tool('usertool.js', ['twofactor', 'bert'], 'nein\n');
    check('usertool.js twofactor nennt die Karte, die es gibt',
      factor.text.includes(`in der Karte „${DE['card.myAccount']}“`), factor.text.slice(-300));

    db("db.prepare(\"UPDATE users SET role = 'user' WHERE username = 'bert'\").run()");
    const refusals = [[['remove', 'anna'], 'ja\n', 'login.lastOwner'], [['password', 'anna'], 'kurz\nkurz\n', 'login.passwordTooShort'],
      [['owner', 'deleted-3'], 'ja\n', 'server.userDeleted'], [['remove', 'deleted-3'], 'ja\n', 'login.userDeleted']]
      .map(([args, input, name]) => ({ ...tool('usertool.js', args, input), args, name, said: DE[name].replace('{min}', '10') }));
    check('usertool.js nennt den Grund einer Absage als Satz, nicht als Schluessel der Sprachdatei',
      refusals.every(r => r.status === 1 && r.text.includes(r.said) && !r.text.includes(r.name)),
      refusals.map(r => `${r.args.join(' ')}: ${r.status} ${r.text.trim().split('\n').pop()}`).join(' · '));

    // Ohne ENCRYPTION_KEY liegt der Schluessel als Datei daneben.
    const keyDir = path.join(top, 'keydata');
    const own = { DATA_DIR: keyDir, ENCRYPTION_KEY: '' };
    tool('-e', ["require('./db')"], '', own);
    const keyFile = path.join(keyDir, 'encryption.key');
    const before = fs.readFileSync(keyFile, 'utf8');
    const refused = tool('keytool.js', ['change'], 'y\n', own), stays = fs.readFileSync(keyFile, 'utf8') === before;
    const changed = tool('keytool.js', ['change'], 'Yes\n', own);
    check('keytool.js change nimmt Yes, nicht y',
      refused.status === 0 && stays && /Abgebrochen/.test(refused.text) && changed.status === 0 && fs.readFileSync(keyFile, 'utf8') !== before,
      changed.text.slice(-200));
    const yesIn = (f) => (read(f).match(/if \(!\/\^\(ja\|yes\|evet\)\$\/i\.test\(answer\)\)/g) || []).length;
    check('Jede Rueckfrage der drei Module nimmt dieselben drei Woerter',
      yesIn('usertool.js') === 3 && yesIn('keytool.js') === 1 && yesIn('backuptool.js') === 1 &&
      !['usertool.js', 'keytool.js', 'backuptool.js'].some(f => /answer !== 'ja'/.test(read(f))),
      ['usertool.js', 'keytool.js', 'backuptool.js'].map(f => `${f} ${yesIn(f)}`).join(' · '));

    group('Schluesselwechsel: die neue .env behaelt Besitzer und Rechte');
    {
      const { writeEnvLine } = require(path.join(__dirname, 'keys.js'));
      const env = path.join(top, '.env');
      const { chownSync, renameSync } = fs;
      // Einen fremden Besitzer kann nur root setzen.
      const [uid, gid] = process.getuid?.() === 0 ? [1234, 1235] : [process.getuid?.(), process.getgid?.()];
      const change = (refuse) => {
        fs.writeFileSync(env, `PORT=3100\nENCRYPTION_KEY=${key}\n`);
        chownSync(env, uid, gid);
        fs.chmodSync(env, 0o640);
        let atRename = '';
        const rights = (file) => { const z = fs.statSync(file); return `${z.uid}:${z.gid} ${(z.mode & 0o777).toString(8)}`; };
        fs.renameSync = (from, to) => { atRename = rights(from); return renameSync(from, to); };
        if (refuse) fs.chownSync = () => { throw Object.assign(new Error('EPERM: operation not permitted, chown'), { code: 'EPERM' }); };
        try { writeEnvLine(env, key, 'ef'.repeat(32), 'test', '2026-01-01 10:00:00'); }
        catch (e) { atRename = e.message; }
        finally { Object.assign(fs, { chownSync, renameSync }); }
        return { atRename, rights: rights(env), written: fs.readFileSync(env, 'utf8').includes(`\nENCRYPTION_KEY=${'ef'.repeat(32)}\n`) };
      };
      const as = `${uid}:${gid} 640`, good = change(false), refused = change(true);
      check('Sie gehoert schon vor dem Umbenennen dem bisherigen Besitzer, mit den bisherigen Rechten',
        good.written && good.atRename === as && good.rights === as, JSON.stringify([as, good]));
      check('Laesst das Dateisystem den Besitzer nicht zu, steht der neue Schluessel trotzdem in der .env, lesbar nur fuer ihren Besitzer',
        refused.written && / 600$/.test(refused.rights), JSON.stringify(refused));
    }

    group('Start: eine aeltere Version auf einem neueren Bestand');
    const stamp = (v) => db(`db.prepare("UPDATE settings SET value = ? WHERE key = 'versionLastOpened'").run(${JSON.stringify(JSON.stringify(v))})`);
    const stored = () => got(db("return JSON.parse(db.prepare(\"SELECT value FROM settings WHERE key = 'versionLastOpened'\").get().value)"));
    stamp('99.0.0');
    const starts = [1, 2].map(() => tool('-e', ["require('./db')"]));
    check('Jeder Start warnt mit beiden Versionen und nennt das Backup; der Stempel bleibt',
      starts.every(r => r.status === 0 && /WARNING/.test(r.text) && r.text.includes('99.0.0') && r.text.includes(version) &&
        /backup/.test(r.text)) && stored() === '99.0.0', starts.map(r => r.text.slice(0, 400)).join(' · '));
    stamp('0.9.0');
    const up = tool('-e', ["require('./db')"]);
    check('Nach einem Update keine Warnung, die Zeile mit beiden Versionen und der neue Stempel',
      !/WARNING/.test(up.text) && /last ran under 0\.9\.0/.test(up.text) && stored() === version, up.text.slice(0, 300));
    fs.rmSync(top, { recursive: true, force: true });
  }

  {
    group('Regeln: Versionen und ausgelieferte Dateien');
    const rules = read('CLAUDE.md').replace(/\s+/g, ' ');
    check('CLAUDE.md verlangt den Start eines Bestands ab 0.41.1 und nennt die beiden neuen Dateien',
      /Jede Version startet einen Bestand ab 0\.41\.1, der ersten öffentlichen/.test(rules) && !/Kriterion ist nicht veröffentlicht/.test(rules) &&
      /`DOCKERHUB\.md`/.test(rules) && /`THIRD-PARTY\.md`/.test(rules), 'Regel fehlt');
  }
}

module.exports = run;
if (require.main === module) H.standalone(run, __filename);
