/* Prueft die Testumgebung: startCopy, Login, Screenshots nach work/shots/aufbau/. Aufruf: node tools/ux/check.js [port] */
const lib = require('./lib');
const m = require('./work/manifest.json');

const PORT = Number(process.argv[2] || 20021);
const out = [];
const note = (k, v) => { out.push([k, v]); console.log(k, JSON.stringify(v)); };

(async () => {
  const s = await lib.startCopy(PORT);
  note('startCopy', { base: s.base, dir: s.dir, tmpfs: s.tmpfs, cookies: s.cookies.map(c => c.name) });
  const browser = await lib.launch();
  note('browser', browser.version());
  try {
    const gimbal = m.eintraege.gimbal.id, proxyFile = m.dateien.proxyVideo.id, drill = m.eintraege.drill.id;
    const photo = m.eintraege.drill.photos[0];

    /* Telefon dunkel */
    let page = await lib.newPage(browser, 'telefon', { colorScheme: 'dark' });
    await lib.open(page, '#/');
    note('telefon dunkel: Theme, Zeiger', await page.evaluate(() => ({
      theme: document.documentElement.dataset.theme, coarse: matchMedia('(pointer: coarse)').matches,
      width: innerWidth, dpr: devicePixelRatio, login: document.body.classList.contains('login') })));
    note('Kacheln Uebersicht', (await lib.measure(page, '.card, .tile, .item-card')).length);
    await lib.shot(page, 'aufbau', 'telefon-dunkel-uebersicht');
    await lib.open(page, `#/item/${gimbal}`);
    await page.evaluate(() => {
      const b = document.querySelector('.block[data-block="dateien"]');
      if (b && b.classList.contains('closed')) b.querySelector('.bhead, .btitle, h3, button')?.click();
      b?.scrollIntoView({ block: 'start' });
    });
    await lib.settled(page, 600);
    note('Dateien-Kacheln', (await lib.measure(page, '.block[data-block="dateien"] li[data-file]')).length);
    await lib.shot(page, 'aufbau', 'telefon-dunkel-eintrag-dateien');
    await lib.shot(page, 'aufbau', 'telefon-dunkel-eintrag-ganz', { fullPage: true });
    await lib.open(page, `#/item/${gimbal}/file/${proxyFile}`, { settle: 1500 });
    note('Vollbild Proxy-Video', await page.evaluate(() => {
      const v = document.querySelector('.lightbox .lb-video');
      return { open: !!document.querySelector('.lightbox'), count: document.querySelector('.lb-count')?.textContent,
        src: v?.getAttribute('src'), poster: !!v?.getAttribute('poster'), unplayable: !document.querySelector('.lb-unplayable')?.hidden,
        original: document.querySelector('.lb-btn.original')?.textContent, readyState: v?.readyState,
        name: document.querySelector('.lb-name')?.textContent };
    }));
    await lib.shot(page, 'aufbau', 'telefon-dunkel-vollbild-proxyvideo');
    note('Groesse Bedienelemente Vollbild', await lib.measure(page, '.lightbox .lb-btn:not([hidden]), .lightbox .lb-nav'));
    await page.context().close();

    /* Telefon hell */
    page = await lib.newPage(browser, 'telefon', { colorScheme: 'light' });
    await lib.open(page, '#/');
    note('telefon hell: Theme', await page.evaluate(() => document.documentElement.dataset.theme));
    await lib.shot(page, 'aufbau', 'telefon-hell-uebersicht');
    await page.context().close();

    /* Desktop dunkel und hell */
    for (const scheme of ['dark', 'light']) {
      page = await lib.newPage(browser, 'desktop', { colorScheme: scheme });
      await lib.open(page, '#/');
      await lib.shot(page, 'aufbau', `desktop-${scheme === 'dark' ? 'dunkel' : 'hell'}-uebersicht`);
      await lib.open(page, `#/item/${drill}/photo/${photo}`, { settle: 1200 });
      note(`desktop ${scheme}: Vollbild Foto`, await page.evaluate(() => {
        const img = document.querySelector('.lightbox .lb-stage img');
        const r = img?.getBoundingClientRect();
        return { theme: document.documentElement.dataset.theme, open: !!document.querySelector('.lightbox'),
          count: document.querySelector('.lb-count')?.textContent, natural: img && [img.naturalWidth, img.naturalHeight],
          shown: r && [Math.round(r.width), Math.round(r.height)], src: img?.getAttribute('src') };
      }));
      await lib.shot(page, 'aufbau', `desktop-${scheme === 'dark' ? 'dunkel' : 'hell'}-vollbild-foto`);
      await page.context().close();
    }
  } finally {
    await browser.close();
    const r = await s.stop();
    note('stop', r);
  }
})().catch(e => { console.error(e); process.exit(1); });
