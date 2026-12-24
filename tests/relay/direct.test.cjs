// Connexion des téléphones au TV Mode quand la connexion directe (WebRTC) marche : faux serveur PeerJS + faux relais.
// Le téléphone entre tout de suite par le relais (sans attendre le serveur PeerJS), puis passe en direct tout seul,
// et ouvre un canal rapide (non ordonné) pour les commandes de La course des radeaux. Joystick progressif : un petit
// geste fait glisser un peu. Puis La course des radeaux en ligne, sans télé : le téléphone de l'hôte envoie le monde
// (flux) par le canal rapide à un joueur en direct et par le relais (chiffré) à un joueur sans PeerJS. Enfin La conquête
// à 5 téléphones : la carte entière (plus de 16 300 octets) arrive à tous, en direct (coupée en morceaux) comme par le relais.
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
    await p.locator('.modal').getByPlaceholder('Ton prénom').fill(n);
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
  // La télé enregistre la partie dans son téléphone (`host-save`), mais pour un jeu en temps réel elle l'espace : 15 s après
  // un événement, 30 s au plus entre deux enregistrements (lag en ligne). Les lectures ci-dessous attendent donc 45 s.
  const hostGs = () => tv.evaluate(() => { const s = JSON.parse(localStorage.getItem('ambiance:host-save')); return s.game && s.game.gs; });
  const SAUVE = 45000;
  check(await until(tv, async () => { const g = await hostGs(); return g && g.phase === 'course'; }, SAUVE), 'radeaux : la course part');
  for (const p of [bob, chloe]) { await p.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await p.setViewportSize({ width: 664, height: 390 }); }
  await W(bob, 500);
  const pidBob = await bob.evaluate(() => JSON.parse(localStorage.getItem('ambiance:seat') || 'null')?.pid);
  const pubAvant = broker.stats.published;
  // Petit geste du joystick : la glisse arrive à la télé, petite (pas 0, pas à fond). État lu dans l'enregistrement de la télé.
  const g = await bob.locator('.mt-gauche').boundingBox();
  const x0 = g.x + g.width * 0.5, y0 = g.y + g.height * 0.6;
  await bob.mouse.move(x0, y0); await bob.mouse.down();
  await bob.mouse.move(x0 + 14, y0, { steps: 3 });
  let petit = null;
  check(await until(tv, async () => { const s = await hostGs(); petit = s && s.input[pidBob]; return petit && petit.x > 0; }, SAUVE) && petit.x < 0.4, 'joystick : un petit geste → une petite glisse', petit);
  await bob.mouse.move(x0 + 200, y0, { steps: 4 });
  let fort = null;
  check(await until(tv, async () => { const s = await hostGs(); fort = s && s.input[pidBob]; return fort && fort.x >= 0.99; }, SAUVE), 'joystick : à fond → glisse à fond', fort);
  check(fort && typeof fort.q === 'number', 'les commandes ont leur numéro d\'envoi (ordre)', fort);
  await bob.mouse.up();
  check(await until(tv, async () => { const s = await hostGs(); return s && s.input[pidBob] && s.input[pidBob].x === 0; }, SAUVE), 'joystick lâché : plus de glisse');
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
  await dan.locator('.modal').getByPlaceholder('Ton prénom').fill('Dan');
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

  // ---- La course des radeaux en ligne, sans télé : le téléphone d'Alice (l'hôte) fait tourner la course et envoie le
  // monde aux autres ; Bob en direct (canal rapide, 20 fois par seconde), Chloé par le relais seulement (10 fois). ----
  const w3 = await relayWorld({ peer: true });
  const alice = await w3.phone(), bob3 = await w3.phone(), chloe3 = await w3.phone({ sansPeer: true });
  const l3 = []; bob3.on('console', (m) => l3.push(m.text()));
  await alice.goto(URL + '#/radeaux'); await W(alice, 800);
  check(/Ou en TV Mode/.test(await txt(alice)), 'fiche du jeu : en ligne, ou en TV Mode');
  await alice.locator('.online-banner .btn', { hasText: 'Créer une partie' }).click();
  await alice.locator('.modal').getByPlaceholder('Ton prénom').fill('Alice');
  await alice.getByRole('button', { name: 'Créer le salon' }).click();
  await alice.waitForSelector('.room-code', { timeout: 30000 });
  const code3 = (await alice.locator('.room-code').innerText()).trim();
  for (const [p, n] of [[bob3, 'Bob'], [chloe3, 'Chloé']]) {
    await p.goto(URL + '#/join/' + code3);
    await p.locator('.modal').getByPlaceholder('Ton prénom').fill(n);
    await p.getByRole('button', { name: 'Rejoindre le salon' }).click();
    await p.waitForSelector('.sal-jeux', { timeout: 40000 });
  }
  check(await until(bob3, async () => l3.some((x) => /Canal rapide ouvert/.test(x)), 25000), 'en ligne : Bob passe en direct (canal rapide)');
  // Petite mention « direct » / « relais » dans la barre du salon, détail par joueur dans le menu ⋯.
  const modeDe = (p) => p.locator('.mode-co').evaluate((e) => ({ texte: e.textContent, mode: e.dataset.mode, visible: !e.hidden && e.getBoundingClientRect().width > 0, titre: e.title })).catch(() => null);
  check(await until(bob3, async () => { const m = await modeDe(bob3); return m && m.mode === 'direct' && m.visible; }, 15000), 'salon : Bob (en direct) voit « direct »', await modeDe(bob3));
  check(await until(chloe3, async () => { const m = await modeDe(chloe3); return m && m.mode === 'relais' && m.visible; }, 15000), 'salon : Chloé (sans PeerJS) voit « relais »', await modeDe(chloe3));
  check(await until(alice, async () => { const m = await modeDe(alice); return m && m.mode === 'relais' && m.visible && m.texte === 'relais'; }, 15000), 'salon : l\'hôte voit « relais » (Chloé passe par le relais)', await modeDe(alice));
  // Temps de réponse « 45 ms » (lot 3.6) : chez chaque joueur, et chez l'hôte (son joueur le plus lent).
  const pingDe = (p) => p.locator('.topbar .ping-co').evaluate((e) => ({ texte: e.textContent, niveau: e.dataset.niveau, visible: !e.hidden && e.getBoundingClientRect().width > 0, titre: e.title })).catch(() => null);
  const pingOk = (x) => !!x && x.visible && /^\d+ ms$/.test(x.texte) && ['bon', 'moyen', 'lent'].includes(x.niveau)
    && x.niveau === (parseInt(x.texte, 10) < 90 ? 'bon' : parseInt(x.texte, 10) < 200 ? 'moyen' : 'lent');
  check(await until(bob3, async () => pingOk(await pingDe(bob3)), 15000), 'ping : Bob voit « NN ms » avec la couleur qui va avec', await pingDe(bob3));
  check(await until(chloe3, async () => pingOk(await pingDe(chloe3)), 15000), 'ping : Chloé (par le relais) voit aussi « NN ms »', await pingDe(chloe3));
  check(await until(alice, async () => { const x = await pingDe(alice); return pingOk(x) && /plus lent/.test(x.titre); }, 15000), 'ping : l\'hôte voit « NN ms » (son joueur le plus lent)', await pingDe(alice));
  check(await alice.evaluate(() => { const h = document.querySelector('.topbar h1'); return h.scrollWidth <= h.clientWidth + 1; }), 'salon à 390 px : le titre « Salon CODE » n\'est pas rogné par la mention');
  check(await alice.evaluate(() => { const b = document.querySelector('.topbar'); const r = [...b.children].map((e) => e.getBoundingClientRect().right); return b.scrollWidth <= b.clientWidth + 1 && Math.max(...r) <= window.innerWidth + 1 && !!document.querySelector('.sal-enseigne .room-code').offsetWidth; }), 'salon : la mention tient dans la barre (menu et code du salon toujours là)');
  // Même chose sur un très petit téléphone (320 px) : la mention ne pousse ni le code ni le menu hors de la barre.
  await alice.setViewportSize({ width: 320, height: 640 }); await W(alice, 400);
  if (process.env.SHOTS) { await W(alice, 6000); await alice.screenshot({ path: 'out/mode-co-320.png', clip: { x: 0, y: 0, width: 320, height: 160 } }); }
  check(await alice.evaluate(() => { const b = document.querySelector('.topbar'); return [...b.children].every((e) => e.getBoundingClientRect().right <= window.innerWidth + 1) && b.scrollWidth <= b.clientWidth + 1 && document.documentElement.scrollWidth <= window.innerWidth + 1; }), 'salon à 320 px : la barre ne déborde pas (mention comprise)');
  await alice.setViewportSize({ width: 390, height: 844 }); await W(alice, 300);
  const ouvrirMenu = async (p) => { await p.getByRole('button', { name: 'Menu de la partie' }).click(); await p.locator('.co-detail').waitFor({ timeout: 5000 }); const t = await p.locator('.co-detail').innerText(); await p.getByRole('button', { name: 'Fermer' }).click(); return t; };
  await W(alice, 4500); // chaque joueur rapporte sa mesure avec son « ping » suivant (toutes les 4 s)
  const mA = await ouvrirMenu(alice), mB = await ouvrirMenu(bob3), mC = await ouvrirMenu(chloe3);
  check(/Bob : direct/.test(mA) && /Chloé : relais/.test(mA), 'menu de l\'hôte : « Bob : direct · Chloé : relais »', mA);
  check(/Bob : direct · \d+ ms/.test(mA) && /Chloé : relais · \d+ ms/.test(mA), 'menu de l\'hôte : le temps de réponse de chaque joueur', mA);
  check(/directe.* · \d+ ms/.test(mB), 'menu d\'un joueur : son temps de réponse', mB);
  check(/directe/.test(mB) && /par le relais/.test(mC), 'menu des joueurs : « Ta connexion : directe » (Bob), « par le relais » (Chloé)', [mB, mC]);
  await alice.locator('.sal-envies [data-e="enligne"]').click(); await alice.waitForTimeout(400);
  check(await alice.locator('.sal-jeux .sal-carte', { hasText: 'La course des radeaux' }).count() === 1 && !(await alice.locator('.sal-envies [data-e="tele"]').count()), 'salon Online : la course des radeaux dans « Seulement en ligne » (pas « Spécial télé »)');
  await salon.lancer(alice, 'La course des radeaux');
  await alice.getByRole('button', { name: "C'est parti !" }).waitFor({ timeout: 15000 });
  await alice.getByRole('button', { name: "C'est parti !" }).click();
  for (const p of [alice, bob3, chloe3]) { await p.evaluate(() => document.fullscreenElement && document.exitFullscreen()); await p.setViewportSize({ width: 664, height: 390 }); }
  const etat = (p) => p.evaluate(() => { const c = document.querySelector('.rdx-vue'); return c && c.__course ? c.__course() : null; });
  let ea = null, eb = null, ec = null;
  check(await until(bob3, async () => { [ea, eb, ec] = [await etat(alice), await etat(bob3), await etat(chloe3)]; return ea && eb && ec && ea.vu.images > 10 && eb.vu.images > 10 && ec.vu.images > 10 && eb.lecteur.paquets > 2 && ec.lecteur.paquets > 2; }, 20000),
    'en ligne : la course est dessinée sur les 3 téléphones', [ea, eb, ec]);
  check(ea.local && !eb.local && !ec.local && ea.piste.cols.length === 1 && eb.piste.cols.length === 1 && ec.piste.cols.length === 1,
    'Alice (l\'hôte) lit sa course, Bob et Chloé reçoivent le flux ; chacun voit son radeau en grand', [ea.piste.cols, eb.piste.cols, ec.piste.cols]);
  await W(bob3, 2500);
  [eb, ec] = [await etat(bob3), await etat(chloe3)];
  check(eb.lecteur.ecart < 0.07 && ec.lecteur.ecart > 0.08, 'flux : environ 20 paquets par seconde en direct (Bob), 10 par le relais (Chloé)', [eb.lecteur, ec.lecteur]);
  check(!w3.broker.stats.payloads.some((x) => /rdx-w|"l":\[/.test(x)), 'relais : le monde passe chiffré (rien de lisible)');
  // Bob pète : son radeau avance sur son téléphone (après « Partez ! »).
  await until(bob3, async () => /\d:\d\d/.test(await bob3.locator('.mt-chip-t small').innerText().catch(() => '')), 15000);
  const s0 = (await etat(bob3)).vu.s;
  const d3 = await bob3.locator('.mt-droite').boundingBox();
  await bob3.mouse.move(d3.x + d3.width / 2, d3.y + d3.height / 2); await bob3.mouse.down();
  await W(bob3, 2500);
  await bob3.mouse.up();
  await W(bob3, 600);
  const s1 = (await etat(bob3)).vu.s;
  check(s1 - s0 > 1, 'Bob pète : son radeau avance sur son téléphone', [s0, s1]);
  check(/\d:\d\d · Point 0 \/ 3/.test(await chloe3.locator('.mt-chip-t small').innerText()), 'Chloé (relais) : chrono et point de passage', await chloe3.locator('.mt-chip-t small').innerText());
  // Prédiction du joueur : l'accusé de l'hôte (a: { q, d }) traverse la liaison directe (Bob) comme le relais chiffré (Chloé) :
  // leurs deux téléphones dessinent leur radeau prédit, sans saut brusque ; l'hôte, qui lit sa partie, ne prédit rien.
  const d4 = await chloe3.locator('.mt-droite').boundingBox();
  await chloe3.mouse.move(d4.x + d4.width / 2, d4.y + d4.height / 2); await chloe3.mouse.down();
  await W(chloe3, 2500);
  await chloe3.mouse.up(); await W(chloe3, 600);
  [ea, eb, ec] = [await etat(alice), await etat(bob3), await etat(chloe3)];
  check(eb.prediction.utile && eb.prediction.recalages > 10 && eb.prediction.sauts === 0, 'prédiction : Bob (direct) dessine son radeau prédit, sans saut', eb.prediction);
  check(ec.prediction.utile && ec.prediction.recalages > 5 && ec.prediction.sauts === 0, 'prédiction : Chloé (relais chiffré) aussi', ec.prediction);
  check(!ea.prediction.utile && ea.prediction.recus === 0, 'prédiction : l\'hôte (Alice) ne prédit rien', ea.prediction);
  check(!(await chloe3.locator('.mt-touches').first().isVisible()), 'téléphone : pas de touches du clavier écrites sur la manette');
  const real3 = w3.errors.filter((e) => !/PeerJS|ERR_FAILED|peer|stun|turn/i.test(e));
  check(!real3.length, 'aucune erreur JS (course en ligne)', real3);
  await w3.browser.close();

  // ---- La conquête à 5 : la carte entière fait plus de 16 300 octets, la limite d'un message PeerJS en JSON (jeté sans bruit).
  // Avant le correctif, les téléphones en direct n'en recevaient jamais (écran bleu vide) ; seuls ceux du relais la voyaient. ----
  const w4 = await relayWorld({ peer: true });
  const noms4 = ['Alice', 'Bob', 'Chloé', 'David', 'Emma'];
  const P4 = {}, l4 = {};
  for (const n of noms4) { P4[n] = await w4.phone({ sansPeer: n === 'Emma' }); l4[n] = []; P4[n].on('console', (m) => l4[n].push(m.text())); }
  await P4.Alice.goto(URL + '#/conquete'); await W(P4.Alice, 800);
  await P4.Alice.locator('.online-banner .btn', { hasText: 'Créer une partie' }).click();
  await P4.Alice.locator('.modal').getByPlaceholder('Ton prénom').fill('Alice');
  await P4.Alice.getByRole('button', { name: 'Créer le salon' }).click();
  await P4.Alice.waitForSelector('.room-code', { timeout: 30000 });
  const code4 = (await P4.Alice.locator('.room-code').innerText()).trim();
  for (const n of noms4.slice(1)) {
    await P4[n].goto(URL + '#/join/' + code4);
    await P4[n].locator('.modal').getByPlaceholder('Ton prénom').fill(n);
    await P4[n].getByRole('button', { name: 'Rejoindre le salon' }).click();
    await P4[n].waitForSelector('.sal-jeux', { timeout: 40000 });
  }
  check(await until(P4.Alice, async () => ['Bob', 'Chloé', 'David'].every((n) => l4[n].some((x) => /Canal rapide ouvert/.test(x))), 30000), 'conquête à 5 : Bob, Chloé et David passent en direct (Emma reste par le relais)');
  await W(P4.Alice, 1500);
  await salon.lancer(P4.Alice, 'Paper.io');
  for (const n of noms4) await P4[n].waitForSelector('.mt', { timeout: 40000 });
  const carte = (p) => p.evaluate(() => { const b = document.querySelector('.cq-vue'); if (!b || !b.__conquete) return null; const c = b.__conquete(); return { local: c.local, plein: c.distante ? c.distante.plein : 0, version: c.distante ? c.distante.version : -1, copie: c.copie ? c.copie.length : 0 }; });
  const cartes = {};
  check(await until(P4.Alice, async () => { for (const n of noms4.slice(1)) cartes[n] = await carte(P4[n]); return noms4.slice(1).every((n) => cartes[n] && cartes[n].plein >= 1 && cartes[n].copie > 16300); }, 25000),
    'conquête à 5 : tous les téléphones ont la carte entière (plus de 16 300 octets), en direct comme par le relais', cartes);
  check(!noms4.some((n) => l4[n].some((x) => /too big|trop gros/i.test(x))) && !w4.errors.some((e) => /too big/i.test(e)), 'aucun « message trop gros » refusé par PeerJS',
    noms4.map((n) => l4[n].filter((x) => /too big/i.test(x))));
  check((await carte(P4.Alice)).local === true, 'Alice (l\'hôte) lit son monde directement');
  // Point « direct / relais » sur le ⋯ de la manette (la barre du salon, qui le montre, est cachée pendant la partie).
  const point = (p) => p.locator('.mt .mt-co').evaluate((e) => { const r = e.getBoundingClientRect(); const dessus = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { mode: e.dataset.mode, visible: !e.hidden && r.width > 0, dessus: !!dessus && (dessus === e || dessus.contains(e) || e.contains(dessus)) }; }).catch(() => null);
  const points = {};
  check(await until(P4.Alice, async () => { for (const n of noms4) points[n] = await point(P4[n]); return noms4.every((n) => points[n] && points[n].visible); }, 15000), 'manette : un point sur le ⋯ chez chacun', points);
  check(points.Bob.mode === 'direct' && points.Chloé.mode === 'direct' && points.David.mode === 'direct' && points.Emma.mode === 'relais' && points.Alice.mode === 'relais',
    'manette : vert (direct) chez Bob, Chloé et David, orange (relais) chez Emma, et chez l\'hôte qui a un joueur par le relais', points);
  check(Object.values(points).every((x) => x.dessus), 'manette : le point est bien au-dessus de tout (touchable / visible)', points);
  // Temps de réponse à côté du ⋯ de la manette (la barre du salon est cachée) : chez chaque joueur et chez l'hôte.
  const pingManette = (p) => p.locator('.mt .mt-ping').evaluate((e) => ({ texte: e.textContent, niveau: e.dataset.niveau, visible: !e.hidden && e.getBoundingClientRect().width > 0 })).catch(() => null);
  const pings = {};
  check(await until(P4.Alice, async () => { for (const n of noms4) pings[n] = await pingManette(P4[n]); return noms4.every((n) => pings[n] && pings[n].visible && /^\d+ ms$/.test(pings[n].texte) && pings[n].niveau); }, 20000), 'manette : « NN ms » à côté du ⋯ chez chacun (l\'hôte voit son joueur le plus lent)', pings);
  const real4 = w4.errors.filter((e) => !/PeerJS|ERR_FAILED|peer|stun|turn|Failed to load resource/i.test(e));
  check(!real4.length, 'aucune erreur JS (conquête à 5)', real4);
  await w4.browser.close();
});
