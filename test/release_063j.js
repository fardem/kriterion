/* Kriterion — Pruefstand: README, Anleitung, Bilder. */
const H = require('./frame.js');

async function run() {
  const { fs, path, __dirname, group, check, equal } = H;
  await H.mainServerReady();
  const read = (name) => fs.readFileSync(path.join(__dirname, ...name.split('/')), 'utf8');
  const there = (name) => fs.existsSync(path.join(__dirname, ...name.split('/')));
  const LOCALES = ['en', 'de', 'tr'];
  const NAMES = ['README.md', 'README-de.md', 'README-tr.md'];
  const readmes = NAMES.map(read);
  const hub = read('DOCKERHUB.md');
  const version = JSON.parse(read('package.json')).version;

  // Sprungmarke wie bei GitHub; dieselbe Regel wie anchorOf() in selfcheck.js.
  const anchorOf = (text) => text.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/ /g, '-');
  const parse = (text) => {
    const blocks = [], sections = [{ level: 0, name: '', body: '' }];
    const plain = text.replace(/^```[^\n]*\n[\s\S]*?^```$/gm, (b) => `\u0001${blocks.push(b) - 1}`);
    for (const z of plain.split('\n')) {
      const head = /^(#+) (.+)$/.exec(z);
      if (head) sections.push({ level: head[1].length, name: head[2], body: '' });
      else sections[sections.length - 1].body += z + '\n';
    }
    const heads = sections.map(s => anchorOf(s.name));
    const base = (u) => (u.startsWith('#') ? `#${heads.indexOf(u.slice(1))}` : u.replace(/^(README|manual)(-de|-tr)?\.md$/, '$1'));
    return { blocks, heads, sections: sections.map(({ level, name, body }) => ({ level, name, body,
      shape: { level, blocks: (body.match(/\u0001\d+/g) || []).map(b => blocks[Number(b.slice(1))]),
        points: (body.match(/^(- |\d+\. )/gm) || []).length, rows: (body.match(/^\|/gm) || []).length,
        links: [...body.matchAll(/\]\(([^)\s]+)\)|<img src="([^"]+)"/g)].map(m => base(m[1] || m[2]))
          .filter(u => !/img\.shields\.io/.test(u)).sort() } })) };
  };
  const parsed = readmes.map(parse);

  group('README: derselbe Aufbau in drei Sprachen');
  {
    const [en, de, tr] = parsed;
    const apart = en.sections.map((s, i) => (equal(s.shape, de.sections[i]?.shape) && equal(s.shape, tr.sections[i]?.shape) ? null
      : `${s.name || 'Kopf'}: ${[en, de, tr].map(p => JSON.stringify(p.sections[i]?.shape)).join(' ≠ ').slice(0, 400)}`)).filter(Boolean);
    check('Je Abschnitt gleiche Ebene, Punkte, Tabellenzeilen, Codebloecke und Links',
      en.sections.length > 15 && de.sections.length === en.sections.length && tr.sections.length === en.sections.length && !apart.length,
      apart.slice(0, 2).join(' · ') || `${en.sections.length} / ${de.sections.length} / ${tr.sections.length} Abschnitte`);
    const gaps = parsed.flatMap((p, i) => {
      const toc = [...p.sections[1].body.matchAll(/^- \[([^\]]+)\]\(#([^)]+)\)$/gm)].map(m => [m[1], m[2]]);
      const tops = p.sections.filter(s => s.level === 2).map(s => [s.name, anchorOf(s.name)]);
      return equal(toc, tops) ? [] : [`${NAMES[i]}: ${tops.filter(t => !toc.some(x => x[1] === t[1])).map(t => t[0]).join(', ') || 'andere Folge'}`];
    });
    check('Das Inhaltsverzeichnis nennt jeden Abschnitt, in derselben Folge', gaps.length === 0, gaps.join(' · '));
    const dead = readmes.flatMap((t, i) => [...t.matchAll(/\]\(#([^)]+)\)/g)].filter(m => !parsed[i].heads.includes(m[1])).map(m => `${NAMES[i]}: #${m[1]}`));
    check('Jede Sprungmarke trifft eine Ueberschrift', dead.length === 0, dead.join(' · '));
    const german = [...NAMES, '.env.example', 'DOCKERHUB.md'].flatMap(f => (read(f).match(/<(?:Wert|zeitpunkt|derselbe[^>]*|Name)>|JJJJ|TT\.MM|beispiel\.de|Ein Eintrag/g) || [])
      .map(z => `${f}: ${z}`));
    check('Platzhalter und Beispieladressen haengen an keiner Sprache', german.length === 0, german.slice(0, 5).join(' · '));
  }

  group('README und Docker Hub: Dateien, Version, Namen');
  {
    const REPO = /https:\/\/(?:raw\.githubusercontent\.com\/fardem\/kriterion\/main|github\.com\/fardem\/kriterion\/blob\/main)\/([\w./-]+)/g;
    const named = (text) => [...new Set([...[...text.matchAll(/\]\((?!https?:|#)([^)#\s]+)\)|<img src="(?!https?:)([^"]+)"/g)].map(m => m[1] || m[2]),
      ...[...text.matchAll(REPO)].map(m => m[1]), ...[...text.matchAll(/ cat ([\w.]+) > /g)].map(m => m[1])])];
    const files = [...NAMES, 'DOCKERHUB.md'].flatMap(f => named(read(f)).map(n => [f, n]));
    const missing = files.filter(([, n]) => !there(n)).map(z => z.join(': '));
    check('Jede genannte Datei gibt es', files.length > 40 && missing.length === 0, [...new Set(missing)].join(' · ') || `${files.length} Dateien`);
    const pictures = ['overview', 'entry', 'compare', 'files', 'phone'].map(n => `docs/screenshots/${n}.webp`);
    check('Die README zeigt die fuenf Bilder, eines davon oben im Kopf',
      parsed.every((p, i) => pictures.every(b => readmes[i].split(b).length === 2) && p.sections[1].body.includes(pictures[0])), 'Bilder');
    check('DOCKERHUB.md verweist nur mit vollen Adressen und nennt Bild, Schritte, Tags und Lizenzen',
      !/\]\((?!https:)/.test(hub) && hub.includes(`/main/${pictures[0]})`) && /^docker compose pull && docker compose up -d$/m.test(hub) &&
      ['`x.y.z`', '`x.y`', '`latest`', '`libx264`', '`libvips`', 'THIRD-PARTY.md'].every(z => hub.includes(z)), 'Docker Hub');
    const single = (hub.match(/^docker run -d [\s\S]*?\n```/m) || [''])[0], compose = read('docker-compose.example.yml');
    const mounts = [...compose.matchAll(/^ {6}- \.\S*:(\/app\/\w+)$/gm)].map(m => m[1]);
    check('Der Start mit docker run nennt Port, Volumes, BACKUP_DIR und /tmp wie die Compose-Datei',
      mounts.length === 2 && mounts.every(m => single.includes(`:${m}"`)) && single.includes('-p 3100:3000') && compose.includes('"3100:3000"') &&
      single.includes('BACKUP_DIR=/app/backup') && compose.includes('BACKUP_DIR=/app/backup') &&
      single.includes('/tmp:size=2g') && compose.includes('/tmp:size=2g'), `${mounts.join(' ')} · ${single}`);
    const tags = [...readmes, hub].map(t => [...t.matchAll(/fardem\/kriterion:(\d[\d.]*)/g)].map(m => m[1]));
    check('Das Image traegt in jeder README die Version aus package.json',
      tags.slice(0, 3).every(z => z.length > 0) && tags.flat().every(z => z === version), `${JSON.stringify(tags)} gegen ${version}`);
    const settings = [...read('.env.example').matchAll(/^#? ?([A-Z_]+)=/gm)].map(m => m[1]);
    const examples = [...read('.env.example').matchAll(/https?:\/\/[\w.:-]+/g)].map(m => m[0]);
    const unnamed = readmes.flatMap((t, i) => [...settings, ...examples].filter(z => !t.includes(z)).map(z => `${NAMES[i]}: ${z}`));
    check('Die README nennt jede Einstellung der .env.example, mit denselben Beispieladressen',
      settings.length === 7 && examples.length === 4 && unnamed.length === 0, unnamed.join(' · '));
    const texts = LOCALES.map(l => Object.values(JSON.parse(read(`public/languages/${l}.json`))).flatMap(v => (typeof v === 'string' ? [v] : Object.values(v))));
    // „Custom Locations“ und „Disable …“ sind Namen aus NPMplus.
    const foreign = readmes.flatMap((t, i) => [...t.replace(/\s+/g, ' ').matchAll(/[“„]([^“”„]+)[”“]/g)].map(m => m[1])
      .filter(z => !/^(Custom Locations|Disable )/.test(z) && !texts[i].some(v => v === z || (/ /.test(z) ? v.includes(z) : new RegExp(`[“„]${z}[”“]`).test(v)))).map(z => `${NAMES[i]}: ${z}`));
    check('Namen in Anfuehrungszeichen stehen so in der Oberflaeche', foreign.length === 0, foreign.join(' · '));
  }

  group('README: Befehle und der Block fuer nginx');
  {
    const known = { 'usertool.js': read('usertool.js'), 'keytool.sh': read('keytool.sh'), 'backuptool.sh': read('backuptool.sh') };
    const used = [...readmes[0].matchAll(/(?:kriterion node |\.\/)(usertool\.js|keytool\.sh|backuptool\.sh) ([a-z]+)/g)].map(m => [m[1], m[2]]);
    const listed = [...readmes[0].matchAll(/^\| `(?:docker compose exec kriterion node |\.\/)(\S+) ([^|]*)\|/gm)]
      .flatMap(m => [m[2].match(/[a-z]+/)[0], ...[...m[2].matchAll(/`([a-z]+)`/g)].map(x => x[1])].map(c => [m[1], c]));
    const offered = (tool, c) => (tool === 'usertool.js' ? new RegExp(`node usertool\\.js ${c}\\b`) : new RegExp(`^  \\./${tool} ${c}\\b`, 'm')).test(known[tool]);
    const unknown = [...used, ...listed].filter(([tool, c]) => !offered(tool, c)).map(z => z.join(' '));
    check('Jeden genannten Befehl gibt es', listed.length === 11 && unknown.length === 0, `${listed.length} · ${unknown.join(' · ')}`);
    const say = [/German[\s\S]{0,40}`yes`,\s`ja`\sand\s`evet`/, /deutsch[\s\S]{0,40}`ja`,\s`yes`\sund\s`evet`/, /Almanca[\s\S]{0,40}`evet`,\s`ja`\sve\s`yes`/];
    check('Die README sagt, dass die Werkzeuge Deutsch sprechen und ja, yes und evet nehmen',
      readmes.every((t, i) => say[i].test(t)), 'Satz fehlt');
    check('Und dass Mail nur mit SSL/TLS oder STARTTLS hinausgeht',
      readmes.every(t => /SSL\/TLS(?:\s+\S+){1,2}\s+STARTTLS/.test(t)) && /requireTLS/.test(read('mail.js')), 'STARTTLS');
    const block = parsed[0].blocks.find(b => b.startsWith('```nginx')) || '';
    const headers = [...read('auth.js').matchAll(/headers\['(x-forwarded-[a-z]+)'\]/g)].map(m => m[1]);
    check('Der Block setzt jeden Header, den auth.js liest',
      headers.length === 2 && headers.every(h => new RegExp(`proxy_set_header ${h} \\$`, 'i').test(block)), headers.join(' '));
    const gigabytes = Number((read('server.js').match(/^const IMPORT_MAX = (\d+) \* 1024 \* 1024 \* 1024;$/m) || [])[1]);
    check('Er laesst den groessten Import durch, wartet eine Stunde und legt nichts in Zwischendateien ab',
      block.includes(`client_max_body_size ${gigabytes}g;`) && /proxy_read_timeout 1h;/.test(block) &&
      /proxy_request_buffering off;/.test(block) && /proxy_buffering off;/.test(block), block);
  }
}

module.exports = run;
if (require.main === module) H.standalone(run, __filename);
