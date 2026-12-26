// Service worker (mode hors ligne), avec un vrai petit serveur web sur localhost (le service worker exige
// https ou localhost) : tout est mis en cache à l'installation, les images des jeux dans un cache à part qui
// n'est pas retéléchargé lors d'une mise à jour de l'appli, et l'accueil s'affiche avec ses images hors ligne.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { check, wait: W, run } = require('../lib/check.cjs');
const { ROOT, SETTINGS } = require('../lib/pw-helper.cjs');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.wav': 'audio/wav', '.mp4': 'video/mp4', '.webm': 'video/webm' };

run(async () => {
  const hits = [];
  let swPatch = null; // simule une nouvelle version de l'appli (sw.js modifié)
  let online = true;
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!online) { res.destroy(); return; }
    hits.push(p);
    if (p.endsWith('/')) p += 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    let body = fs.readFileSync(f);
    if (p === '/sw.js' && swPatch) body = Buffer.from(swPatch(body.toString()));
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://localhost:${server.address().port}/`;

  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => { if (window.__turnUrl === undefined) window.__turnUrl = ''; try { if (!localStorage.getItem('ambiance:settings')) localStorage.setItem('ambiance:settings', JSON.stringify(s)); } catch {} }, SETTINGS);
  // Attend qu'une condition (évaluée dans la page, éventuellement async) soit vraie.
  const until = async (fn, ms = 60000) => {
    for (const t0 = Date.now(); Date.now() - t0 < ms; await W(200)) if (await page.evaluate(fn).catch(() => false)) return true;
    return false;
  };
  await page.goto(base);
  check(await until(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated'), 'service worker installé et actif');

  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const fs_ui = fs.readFileSync(path.join(ROOT, 'js/ui.js'), 'utf8');
  const IMAGES = JSON.parse(sw.match(/const IMAGES = (\[[\s\S]*?\]);/)[1]);
  const nImages = IMAGES.length;
  const nTiles = IMAGES.filter((u) => u.startsWith('./img/jeux/')).length; // images des cases (+ img/ui/ : main du 4 en ligne…)
  const ASSETS = JSON.parse(sw.match(/const ASSETS = (\{[\s\S]*?\});/)[1]);
  const nAssets = Object.keys(ASSETS).length;
  const caches1 = await page.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async (k) => [k, (await (await caches.open(k)).keys()).length]))));
  const imgCache = Object.keys(caches1).find((k) => k.startsWith('ambiance-img-'));
  const mainCache = Object.keys(caches1).find((k) => k.startsWith('ambiance-') && k !== imgCache);
  check(imgCache && caches1[imgCache] === nImages, `images des jeux en cache (${caches1[imgCache]}/${nImages})`, caches1);
  check(mainCache && caches1[mainCache] >= nAssets, `fichiers de l'appli en cache (${caches1[mainCache]}/${nAssets})`, caches1);

  // Empreintes notées dans le cache : toutes justes (fichiers servis tels quels).
  const notes1 = await page.evaluate(async (k) => (await (await caches.open(k)).match('./__empreintes__.json')).json(), mainCache);
  check(Object.keys(ASSETS).every((u) => notes1[u] === ASSETS[u]), `empreintes des ${nAssets} fichiers notées dans le cache`);

  // Nouvelle version de l'appli : seul js/app.js change (empreinte différente). Les images et les fichiers
  // inchangés ne sont pas retéléchargés, seulement app.js (et sw.js).
  hits.length = 0;
  swPatch = (t) => t.replace(/const VERSION = '([0-9a-f]+)'/, "const VERSION = 'test0update'")
    .replace(/("\.\/js\/app\.js": ")[0-9a-f]+"/, '$1' + '0000000000000000"');
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await until(async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    return (await caches.keys()).includes('ambiance-test0update') && reg && !reg.installing && !reg.waiting && reg.active?.state === 'activated';
  });
  await W(1500); // rechargement automatique de l'accueil après la mise à jour
  await page.waitForSelector('.mode-card');
  const caches2 = await page.evaluate(async () => (await caches.keys()).sort());
  check(caches2.includes('ambiance-test0update') && caches2.includes(imgCache) && !caches2.includes(mainCache), 'mise à jour : nouveau cache, ancien supprimé, cache d\'images gardé', caches2);
  const n2 = await page.evaluate(async () => (await (await caches.open('ambiance-test0update')).keys()).length);
  check(n2 >= nAssets + 1, `mise à jour : tous les fichiers dans le nouveau cache (${n2})`);
  const telecharges = hits.filter((p) => p !== '/sw.js' && !p.startsWith('/img/') && !(p === '/' || p.endsWith('.html')));
  const imgHits = hits.filter((p) => p.startsWith('/img/'));
  check(telecharges.length === 1 && telecharges[0] === '/js/app.js' && imgHits.length === 0, `mise à jour : seul le fichier changé est retéléchargé (${telecharges.join(', ')})`, hits.slice(0, 10));
  // L'empreinte annoncée (fausse) ne correspond pas au fichier reçu : il n'est pas noté, il sera retéléchargé la fois suivante.
  const notes2 = await page.evaluate(async () => (await (await caches.open('ambiance-test0update')).match('./__empreintes__.json')).json());
  check(notes2['./js/app.js'] === null && notes2['./js/ui.js'] === ASSETS['./js/ui.js'], 'mise à jour : fichier qui ne correspond pas à son empreinte non noté', notes2['./js/app.js']);
  const uiJs = await page.evaluate(async () => (await (await caches.open('ambiance-test0update')).match('./js/ui.js')).text());
  check(uiJs === fs_ui, 'mise à jour : fichier inchangé recopié de l\'ancien cache, identique');

  // Réglages : numéro de la version installée, et « Chercher une mise à jour » (ici, déjà la dernière).
  await page.getByRole('button', { name: 'Réglages' }).click();
  const verRow = page.locator('.version-row');
  await verRow.getByRole('button', { name: 'Chercher une mise à jour' }).click();
  await until(() => /dernière version/.test(document.querySelector('.version-row')?.textContent || ''), 10000);
  const verTxt = await verRow.textContent();
  check(/Version test0u/.test(verTxt) && /dernière version/.test(verTxt), 'réglages : version installée affichée, « Chercher une mise à jour » répond', verTxt);
  await page.getByRole('button', { name: 'Fermer' }).click(); await W(300);

  // Vidéo qui garde la télé allumée : lue malgré le service worker, jamais mise en cache.
  const veille = await page.evaluate(async () => {
    const v = document.createElement('video'); v.muted = true; v.src = 'assets/veille/veille.webm';
    const lue = await new Promise((ok) => { v.onplaying = () => ok(true); v.onerror = () => ok(false); v.play().catch(() => ok(false)); });
    v.pause();
    return { lue, cache: !!(await caches.match('assets/veille/veille.webm')) };
  });
  check(veille.lue && !veille.cache && !/assets\/veille\/veille/.test(JSON.stringify(ASSETS)), 'vidéo anti-veille : lue, pas gardée en cache', veille);

  // Hors ligne : l'accueil (3 modes illustrés) puis la liste des jeux « Local » s'affichent avec toutes leurs images.
  online = false;
  await page.reload();
  await page.waitForSelector('.mode-card');
  await W(1500);
  const modes = await page.evaluate(async () => { await document.fonts.ready; return { n: document.querySelectorAll('.mode-card').length, persos: document.querySelectorAll('.nv-pj .perso').length, chapeaux: document.querySelectorAll('.nv-pj [data-piece^="tete:"]').length, font: document.fonts.check('700 40px Fredoka') }; });
  check(modes.n === 3 && modes.persos === 9 && modes.chapeaux >= 6 && modes.font, 'hors ligne : les 3 feuilles de l\'accueil avec leurs personnages (et leurs chapeaux), police Fredoka chargée', modes);
  await page.locator('.mode-card', { hasText: 'Local' }).click(); await W(900);
  const nLocal = await page.evaluate(async () => (await import('/js/games/index.js')).LOCAL_GAMES.length);
  // Tous les jeux d'un coup (leurs images se chargent à mesure qu'on fait défiler).
  await page.locator('.nv-feuille[data-m=local] .nv-grille').click(); await W(500);
  for (let y = 0; y < 6000; y += 300) { await page.locator('.nv-feuille[data-m=local] .nv-mosaique').evaluate((e, v) => { e.scrollTop = v; }, y); await W(30); }
  await W(500);
  const img = await page.evaluate(() => { const l = [...document.querySelectorAll('.nv-feuille[data-m=local] .nv-tuile img')]; return { n: l.length, ok: l.filter((i) => i.complete && i.naturalWidth > 0).length, emo: document.querySelectorAll('.nv-sans-image').length }; });
  check(img.n === nLocal && nTiles >= img.n && img.ok === img.n && !img.emo, `hors ligne : ${img.ok}/${img.n} images des jeux « Local » affichées`, img);
  const hand = await page.evaluate(() => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i.naturalWidth > 0); i.onerror = () => ok(false); i.src = 'img/ui/main.webp'; }));
  check(hand, 'hors ligne : image de la main (4 en ligne) disponible');
  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();
  server.close();
});
