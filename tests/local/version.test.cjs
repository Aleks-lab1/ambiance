// Tous les téléphones d'un salon avec la même version de l'appli. Vrai serveur web sur localhost (service worker) et faux relais.
//  1. Un téléphone qui a gardé une ancienne version ouvre un lien : il se met à jour AVANT de démarrer (avant le 1er janvier 2027, il jouait
//     toute la soirée avec l'ancienne : « ils ont une autre map, ils crashent »).
//  2. Une version publiée pendant la soirée : l'hôte se recharge, l'invité le suit tout seul et retrouve sa place.
//  3. La course des radeaux sur un parcours que le téléphone n'a pas : rien d'un autre parcours à la place, aucune erreur, mise à jour demandée.
// AVANT=<dossier> : essaie le point 1 avec une vraie ancienne version (git archive <commit> | tar -x -C <dossier>).
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');
const { check, wait: W, run } = require('../lib/check.cjs');
const { ROOT, SETTINGS } = require('../lib/pw-helper.cjs');
const { makeBroker, BROKER_RE } = require('../lib/mock-relay.cjs');

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const VRAIE = fs.readFileSync(path.join(ROOT, 'js/version.js'), 'utf8').match(/'([0-9a-f]+)'/)[1];
const AUTRE = { avant: 'aaaaaaaaaa', apres: 'bbbbbbbbbb' };

run(async () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8'), page0 = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  check(sw.includes(`const VERSION = '${VRAIE}'`) && page0.includes(`name="ambiance-version" content="${VRAIE}"`), 'même version dans sw.js, index.html et js/version.js (sinon : node scripts/gen-sw.mjs)');

  // Le site : la vraie version, ou la même sous un autre numéro (« avant », « apres »). Seul js/version.js change d'empreinte.
  let site = 'avant', coupe = false;
  const server = http.createServer((req, res) => {
    if (coupe) { res.destroy(); return; }
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.endsWith('/')) p += 'index.html';
    const racine = site === 'avant' && process.env.AVANT ? process.env.AVANT : ROOT;
    const f = path.join(racine, p);
    if (!f.startsWith(racine) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
    let body = fs.readFileSync(f);
    const v = AUTRE[site];
    if (v && racine === ROOT && /^\/(sw\.js|index\.html|js\/version\.js)$/.test(p)) {
      body = Buffer.from(body.toString().split(VRAIE).join(v).replace(/("\.\/js\/version\.js": ")[0-9a-f]+"/, `$1${v}000000"`));
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(body);
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://localhost:${server.address().port}/`;
  const browser = await chromium.launch(), broker = makeBroker(), errors = [];
  const phone = async () => {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    await ctx.route(/peerjs\.com/, (r) => r.abort());
    await ctx.routeWebSocket(/peerjs\.com/, (ws) => ws.close());
    await ctx.routeWebSocket(BROKER_RE, (ws) => broker.handle(ws));
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    await p.addInitScript((s) => { window.__turnUrl = ''; window.__sansReleve = true; try { if (!localStorage.getItem('ambiance:settings')) localStorage.setItem('ambiance:settings', JSON.stringify(s)); } catch {} }, SETTINGS);
    return p;
  };
  const until = async (p, fn, arg, ms = 40000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await W(200)) if (await p.evaluate(fn, arg).catch(() => false)) return true; return false; };
  const version = (p) => p.evaluate(async () => (await import('/js/version.js')).VERSION).catch(() => 'ancienne');
  const installee = (p) => until(p, async () => (await caches.keys()).filter((k) => /^ambiance-[0-9a-z]+$/.test(k)).length === 1 && !!navigator.serviceWorker.controller && (await navigator.serviceWorker.getRegistration()).active.state === 'activated');

  // ---- 1. Ancienne version gardée, lien du QR code ----
  const bob = await phone();
  await bob.goto(base);
  check(await installee(bob), 'Bob a installé la version d\'avant');
  await bob.goto('about:blank');
  site = 'vraie';
  const t0 = Date.now();
  await bob.goto(base + '#/join/WXYZ');
  check(await until(bob, () => !!document.querySelector('.modal')), 'Bob ouvre le lien du salon : l\'appli démarre et demande son prénom');
  const ms = Date.now() - t0;
  check(await version(bob) === VRAIE && ms < 15000, `elle s'est mise à jour avant de démarrer (${ms} ms)`, await version(bob));
  check(await bob.evaluate(() => /WXYZ/.test(document.querySelector('.modal').textContent)), 'et le lien du salon n\'est pas perdu');

  // Déjà à jour, puis hors ligne : démarrage direct.
  await bob.goto('about:blank');
  const t1 = Date.now();
  await bob.goto(base); await bob.waitForSelector('.mode-card');
  check(Date.now() - t1 < 6000, `appli à jour : démarrage direct (${Date.now() - t1} ms)`);
  coupe = true;
  await bob.goto('about:blank'); await bob.goto(base);
  check(await until(bob, () => !!document.querySelector('.mode-card'), null, 15000), 'hors ligne : elle démarre');
  coupe = false;

  // La page annonce une version que le site n'a pas encore (publication en cours) : on ne reste pas bloqué.
  await bob.route(base, async (r) => r.fulfill({ contentType: 'text/html', body: page0.split(VRAIE).join('cccccccccc') }));
  await bob.goto('about:blank');
  const t2 = Date.now(); await bob.goto(base);
  check(await until(bob, () => !!document.querySelector('.mode-card'), null, 15000) && Date.now() - t2 < 10000, 'site en cours de publication : elle démarre quand même', Date.now() - t2);
  await bob.unroute(base);

  // ---- 2. Nouvelle version publiée pendant la soirée ----
  const alice = await phone();
  await alice.goto(base);
  check(await installee(alice), 'Alice a la même version que Bob');
  await alice.goto('about:blank'); await alice.goto(base + '#/radeaux');
  await alice.locator('.online-banner .btn', { hasText: 'Créer une partie' }).click();
  await alice.locator('.modal').getByPlaceholder('Ton prénom').fill('Alice');
  await alice.getByRole('button', { name: 'Créer le salon' }).click();
  await alice.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await alice.locator('.room-code').innerText()).trim();
  await bob.goto('about:blank'); await bob.goto(base + '#/join/' + code);
  await bob.locator('.modal').getByPlaceholder('Ton prénom').fill('Bob');
  await bob.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await bob.waitForSelector('.sal-jeux', { timeout: 30000 });
  await W(1500);
  check(!/pas à jour/.test(await bob.locator('body').innerText()), 'même version : Bob entre, rien à lui dire');
  site = 'apres';
  await alice.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  const bouton = alice.locator('.toast button', { hasText: 'Recharger' });
  check(await bouton.waitFor({ timeout: 40000 }).then(() => true, () => false), 'hôte : on lui propose de recharger (pas de rechargement tout seul)');
  check(await version(bob) === VRAIE, 'Bob a encore l\'ancienne');
  await bouton.click();
  await alice.waitForSelector('.room-code', { timeout: 30000 });
  check(await version(alice) === AUTRE.apres && (await alice.locator('.room-code').innerText()).trim() === code, 'Alice a la nouvelle version, son salon a repris');
  check(await until(bob, async (v) => (await import('/js/version.js')).VERSION === v && !!document.querySelector('.sal-jeux'), AUTRE.apres, 60000), 'Bob se met à jour tout seul et revient dans le salon', await version(bob));
  const noms = await alice.locator('.lobby-players').innerText();
  check(/Alice/.test(noms) && /Bob/.test(noms) && !/Bob 2/.test(noms), 'à la même place', noms);

  // ---- 3. Un parcours que ce téléphone n'a pas ----
  const r = await bob.evaluate(async () => {
    const M = (await import('/js/online/radeaux.js')).radeauxOnline, R = await import('/js/radeaux-core.js');
    const attendre = (t) => new Promise((ok) => setTimeout(ok, t)), copie = (x) => JSON.parse(JSON.stringify(x));
    const room = { host: 'A', players: ['A', 'B'].map((pid) => ({ pid, name: pid, on: true, score: 0 })), game: { settings: {} } };
    const s = M.init(room, { parcours: 'ferme' });
    M.action(room, s, 'A', { type: 'go' }, {});
    const box = document.createElement('div'); document.body.append(box);
    let maj = 0;
    const g = { me: 'B', isHost: false, send() {}, vite() {}, now: () => Date.now(), nameOf: (p) => p, menu() {}, pleinEcran: async () => false, rapide: () => true, liaison: () => null, partieLocale: () => null, majAppli: () => { maj++; } };
    const essai = async (change) => {
      maj = 0;
      const c = M.mount(box, g), v = change(copie(M.view(room, s, 'B')));
      c.update(room, v);
      const l = s.world.lanes[1], p = R.course('ferme').chemin.a(600); Object.assign(l, { x: p.x, z: p.z, s: 600, idx: p.i });
      for (let i = 0; i < 12; i++) { s.world.t += 0.05; c.onMessage({ t: 'rdx-w', gid: s.gid, q: i, m: { ...copie(R.paquetMonde(s.world, 1)), p: v.parcours }, a: null }); await attendre(40); }
      const e = { images: box.querySelector('.rdx-vue').__course().vu.images, maj, texte: box.querySelector('.mt-centre').textContent, pastille: box.querySelector('.mt-chip').textContent };
      c.destroy(); box.replaceChildren();
      return e;
    };
    return { pareil: await essai((v) => v), inconnu: await essai((v) => ({ ...v, parcours: 'pas-encore-la', choix: 'pas-encore-la', sig: 'x' })), change: await essai((v) => ({ ...v, sig: 'autre' })), vieilHote: await essai((v) => { delete v.sig; return v; }) };
  });
  check(r.pareil.images > 3 && !r.pareil.maj && r.vieilHote.images > 3 && !r.vieilHote.maj, 'radeaux, même parcours (ou hôte d\'avant) : la course est dessinée', r);
  check(r.inconnu.images === 0 && r.inconnu.maj === 1 && /pas à jour/.test(r.inconnu.texte) && !/canyon/i.test(r.inconnu.pastille), 'parcours inconnu : rien à la place, mise à jour demandée', r.inconnu);
  check(r.change.images === 0 && r.change.maj === 1, 'parcours modifié depuis (même nom, autre tracé) : pareil', r.change);

  check(!errors.length, 'aucune erreur JS', errors.slice(0, 5));
  await browser.close();
  server.close();
});
