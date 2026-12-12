// Connexion des téléphones au TV Mode quand la connexion directe (WebRTC) marche : faux serveur PeerJS + faux relais.
// Le téléphone entre tout de suite par le relais (sans attendre le serveur PeerJS), puis passe en direct tout seul,
// et ouvre un canal rapide (non ordonné) pour les commandes de La course des radeaux. Joystick progressif : un petit
// geste fait glisser un peu.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const salon = require('../lib/salon.cjs');

const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
const txt = (p) => p.locator('body').innerText();
async function until(page, fn, ms = 30000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await W(page, 200)) if (await fn()) return true;
  return false;
}

run(async () => {
  const { browser, phone, errors, broker, peerServer } = await relayWorld({ peer: true });
  const tv = await phone({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  const bob = await phone(), chloe = await phone();
  const logs = new Map();
  for (const [p, n] of [[bob, 'Bob'], [chloe, 'Chloé']]) { logs.set(n, []); p.on('console', (m) => logs.get(n).push(m.text())); }
  const vu = (n, re) => logs.get(n).some((t) => re.test(t));

  await tv.goto(URL + '#/tv'); await W(tv, 400);
  await tv.getByRole('button', { name: 'Lancer la télé' }).click();
  await tv.waitForSelector('.tv-bigcode', { timeout: 30000 });
  const code = (await tv.locator('.tv-bigcode').innerText()).trim();
  check(/^[A-Z]{4}$/.test(code) && await until(tv, async () => peerServer.clients.size >= 1, 10000), `télé : salon ${code}, adresse directe ouverte sur le faux serveur PeerJS`);

  const temps = {};
  for (const [p, n] of [[bob, 'Bob'], [chloe, 'Chloé']]) {
    await p.goto(URL + '#/join/' + code + '/tv');
    await p.getByPlaceholder('Ton prénom').fill(n);
    const t0 = Date.now();
    await p.getByRole('button', { name: 'Rejoindre le salon' }).click();
    await p.waitForSelector('.sal-jeux', { timeout: 40000 });
    temps[n] = Date.now() - t0;
  }
  check(temps.Bob < 6000 && temps.Chloé < 6000, 'les téléphones entrent dans le salon en quelques secondes', temps);
  check(await until(bob, async () => vu('Bob', /Connexion directe établie/) && vu('Chloé', /Connexion directe établie/), 20000), 'ils passent en direct tout seuls', [temps, logs.get('Bob').filter((t) => /Connexion|Canal/.test(t))]);
  check(await until(bob, async () => vu('Bob', /Canal rapide ouvert/) && vu('Chloé', /Canal rapide ouvert/), 20000), 'canal rapide ouvert pour les commandes');
  await W(bob, 1500);
  check(/Bob/.test(await tv.locator('.tv-bubbles').innerText()) && /Chloé/.test(await tv.locator('.tv-bubbles').innerText()), 'télé : les 2 joueurs sont là (pas de départ au passage en direct)');
  check(!/déconnecté/.test(await txt(tv)) && !/déconnecté/.test(await txt(bob)), 'personne n\'est compté comme déconnecté');

  // ---- La course des radeaux : commandes par le canal rapide ----
  await salon.lancer(bob, 'La course des radeaux');
  await bob.getByRole('button', { name: "C'est parti !" }).waitFor({ timeout: 15000 });
  await bob.getByRole('button', { name: "C'est parti !" }).click();
  const hostGs = () => tv.evaluate(() => { const s = JSON.parse(localStorage.getItem('ambiance:host-save')); return s.game && s.game.gs; });
  check(await until(tv, async () => { const g = await hostGs(); return g && g.phase === 'course'; }, 20000), 'radeaux : la course part');
  for (const p of [bob, chloe]) { await p.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await p.setViewportSize({ width: 664, height: 390 }); }
  await W(bob, 500);
  const pidBob = await bob.evaluate(() => JSON.parse(localStorage.getItem('ambiance:seat') || 'null')?.pid);
  const pubAvant = broker.stats.published;
  // Petit geste du joystick : la glisse arrive à la télé, petite (pas 0, pas à fond). La télé enregistre son état
  // (lu ici) toutes les 4 à 8 s pendant un jeu : délais de 20 s.
  const g = await bob.locator('.mt-gauche').boundingBox();
  const x0 = g.x + g.width * 0.5, y0 = g.y + g.height * 0.6;
  await bob.mouse.move(x0, y0); await bob.mouse.down();
  await bob.mouse.move(x0 + 14, y0, { steps: 3 });
  let petit = null;
  check(await until(tv, async () => { const s = await hostGs(); petit = s && s.input[pidBob]; return petit && petit.x > 0; }, 20000) && petit.x < 0.4, 'joystick : un petit geste → une petite glisse', petit);
  await bob.mouse.move(x0 + 200, y0, { steps: 4 });
  let fort = null;
  check(await until(tv, async () => { const s = await hostGs(); fort = s && s.input[pidBob]; return fort && fort.x >= 0.99; }, 20000), 'joystick : à fond → glisse à fond', fort);
  check(fort && typeof fort.q === 'number', 'les commandes ont leur numéro d\'envoi (ordre)', fort);
  await bob.mouse.up();
  check(await until(tv, async () => { const s = await hostGs(); return s && s.input[pidBob] && s.input[pidBob].x === 0; }, 20000), 'joystick lâché : plus de glisse');
  check(broker.stats.published - pubAvant < 10, 'en direct, les commandes ne passent plus par le relais', broker.stats.published - pubAvant);
  // Péter : la jauge revient sur le téléphone.
  const d = await bob.locator('.mt-droite').boundingBox();
  await bob.mouse.move(d.x + d.width / 2, d.y + d.height / 2); await bob.mouse.down();
  const jauge = () => bob.locator('.mt-bouton').evaluate((e) => Number(e.style.getPropertyValue('--mt-k')) || 0);
  check(await until(bob, async () => (await jauge()) > 0.2, 15000), 'radeaux : Bob pète, sa jauge revient de la télé', await jauge());
  await bob.mouse.up();

  const real = errors.filter((e) => !/PeerJS|ERR_FAILED|peer|stun|turn/i.test(e));
  check(!real.length, 'aucune erreur JS', real);
  await browser.close();

  // ---- Serveur PeerJS lent (3 s) : le téléphone entre par le relais sans l'attendre, puis passe en direct ----
  const w2 = await relayWorld({ peer: true, peerDelay: 3000 });
  const tv2 = await w2.phone({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  const dan = await w2.phone();
  const l2 = []; dan.on('console', (m) => l2.push(m.text()));
  await tv2.goto(URL + '#/tv'); await W(tv2, 400);
  await tv2.getByRole('button', { name: 'Lancer la télé' }).click();
  await tv2.waitForSelector('.tv-bigcode', { timeout: 30000 });
  const code2 = (await tv2.locator('.tv-bigcode').innerText()).trim();
  await dan.goto(URL + '#/join/' + code2 + '/tv');
  await dan.getByPlaceholder('Ton prénom').fill('Dan');
  const t0 = Date.now();
  await dan.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await dan.waitForSelector('.sal-jeux', { timeout: 40000 });
  const t = Date.now() - t0;
  check(t < 3000 && l2.some((x) => /Connexion par le relais/.test(x)), 'serveur PeerJS lent : le téléphone entre par le relais sans l\'attendre', t);
  check(await until(dan, async () => l2.some((x) => /on quitte le relais/.test(x)), 25000), 'puis il passe en direct tout seul', l2.filter((x) => /Connexion|Canal/.test(x)));
  await W(dan, 2500);
  check(!/déconnecté|perdue/.test(await txt(tv2) + await txt(dan)) && /Dan/.test(await tv2.locator('.tv-bubbles').innerText()), 'passage en direct sans coupure (Dan toujours là)');
  await salon.ouvrirFiche(dan, 'Le Quiz');
  check(await until(tv2, async () => /Le Quiz/.test(await tv2.locator('.tv-next').innerText().catch(() => ''))), 'en direct : le salon répond (jeu choisi par Dan annoncé à la télé)');
  const real2 = w2.errors.filter((e) => !/PeerJS|ERR_FAILED|peer|stun|turn/i.test(e));
  check(!real2.length, 'aucune erreur JS (serveur lent)', real2);
  await w2.browser.close();
});
