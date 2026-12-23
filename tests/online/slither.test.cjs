// Slither.io (TV Mode, Online sans télé et Local solo, js/online/slither.js + js/slither-core.js + js/slither-art.js) :
// 1. Écran télé simulé (tv-sim.cjs) : 15 bots + mode sans limite par défaut, toute l'énorme nappe affichée,
//    joystick + boost, désordre ignoré, tout tient dans l'écran, fin par le chef (bouton stop) puis podium ;
//    et victoire par objectif (150 cm).
// 2. Téléphones en ligne sans télé (mp.cjs) : manette plein écran en paysage (joystick 360° + Boost), « Tourne ton
//    téléphone » en portrait, flux + deltas nourriture, souris + clavier, bouton Terminer du chef, aucun emoji affiché.
// 3. Local solo (#/slither) : menu (titre en ketchup, bots en fond, Options), partie solo contre les bots, bouton Terminer, record gardé.
// Avec SHOTS=1 : captures dans tests/out/.
const path = require('path');
const fs = require('fs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { mp } = require('../lib/mp.cjs');
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));

run(async () => {
  // ---------- 1. Télé (TV Mode) : 15 bots & mode sans limite par défaut ----------
  const t = await tvSim();
  await t.load('/js/online/slither.js', 'slitherOnline', {}, 3);
  await W(400);
  const txt0 = await t.txt();
  const nbEnt = await t.get(() => window.__tv.s.world.e.length);
  const niv0 = await t.get(() => ({ monde: window.__tv.s.world.niveau, bots: window.__tv.s.world.e.filter((e) => e.bot).every((e) => e.ia.niv === 'difficile') }));
  check(niv0.monde === 'difficile' && niv0.bots, 'télé : les bots sont « difficile » par défaut', niv0);
  check(/Mode sans limite/.test(txt0) && nbEnt === 18 && await t.page.locator('.cq-tv-liste li').count() <= 11,
    'télé : mode sans limite + 15 bots par défaut (18 saucisses), classement compact', { nbEnt, txt0 });
  check((await t.get(() => window.__tv.s.phase)) === 'ready', 'télé : compte à rebours avant de partir');
  for (let k = 0; k < 30 && (await t.get(() => window.__tv.s.phase)) !== 'jeu'; k++) await W(200);
  check((await t.get(() => window.__tv.s.phase)) === 'jeu', '« Partez ! » : la partie commence');

  // Joystick + Boost de Bob ; un message plus ancien (q inférieur) est ignoré.
  await t.get(() => { window.__tv.s.world.e[1].taille = 80; });
  await t.act('B', { type: 'c', x: 1, y: 0, b: 1, q: 10 });
  await W(350);
  await t.act('B', { type: 'c', x: -1, y: 0, b: 0, q: 5 });
  const inB = await t.get(() => ({ inp: window.__tv.s.input.B, boost: window.__tv.s.world.e[1].boost }));
  check(inB.inp.x === 1 && inB.inp.boost === true && inB.boost === true, 'joystick + Boost de Bob pris en compte, message plus ancien ignoré', inB);
  const vueTv = await t.get(() => document.querySelector('.sl-tv-carte').__slither());
  check(vueTv.arene.images > 8 && vueTv.arene.tetes === 18 && vueTv.arene.suit === -1, 'télé : toute la nappe dessinée avec les 18 têtes perso', vueTv.arene);
  // Effets cosmétiques (lot 3.5) : vus à la télé sur les saucisses des joueurs seulement (jamais les robots, ni l'effet d'un autre jeu).
  await t.get(() => {
    const p = window.__tv.room.players;
    p[0].perso = { couleur: 'ciel', effets: { slither: 'or' } };
    p[1].perso = { couleur: 'rose', effets: { slither: 'arc' } };
    p[2].perso = { couleur: 'vert', effets: { slither: 'etoiles', conquete: 'aura' } };
    for (let k = 0; k < 3; k++) { const e = window.__tv.s.world.e[k]; e.vivant = true; e.taille = Math.max(e.taille, 150); }
    window.__tv.push();
  });
  await W(700);
  const attendu = { 0: 'or', 1: 'arc', 2: 'etoiles' };
  const efS = await t.get(() => document.querySelector('.sl-tv-carte').__slither().arene.effets);
  check(efS.length >= 1 && efS.every((x) => attendu[x.k] === x.effet && x.anime), 'télé : le contour doré, l\'onde et les étoiles sont dessinés sur les saucisses des joueurs, pas sur celles des robots', efS);
  await t.get(() => document.documentElement.classList.add('lite')); await W(500);
  const efL = await t.get(() => document.querySelector('.sl-tv-carte').__slither().arene.effets);
  check(efL.length >= 1 && efL.every((x) => (x.effet === 'or') === x.anime), 'mode allégé : le contour doré reste, l\'onde et les étoiles (animés) ne sont plus dessinés', efL);
  await t.get(() => document.documentElement.classList.remove('lite')); await W(300);
  // Nappe de saison (lot 3.6) : la variante force le contour de la saucisse (test avec la porte d'essai) puis reprend la classique.
  const contourNappe = () => t.get(() => document.querySelector('.sl-tv-carte').__slither().arene.nappe);
  const c0 = await contourNappe();
  await t.get(() => { window.__nappeEssai = 'nuit'; }); await W(1400);
  const cNuit = await contourNappe();
  await t.get(() => { window.__nappeEssai = 'noel'; }); await W(1400);
  const cNoel = await contourNappe();
  await t.get(() => { window.__nappeEssai = null; }); await W(1400);
  check(c0 === '#0e0c14' && cNuit === '#eef2ff' && cNoel === '#0e0c14' && await contourNappe() === '#0e0c14', 'nappe : classique par défaut (tests), nuit = contour clair, Noël = contour sombre, retour à la classique', [c0, cNuit, cNoel]);
  await t.get(() => { window.__nappeEssai = 'halloween'; }); await W(1400);
  await t.shot('slither-tv-halloween');
  await t.get(() => { window.__nappeEssai = null; }); await W(1300);
  await t.get(() => { const p = window.__tv.room.players; for (const q of p) q.perso = { couleur: q.perso && q.perso.couleur || 'rouge' }; window.__tv.push(); });
  check(await t.fits(), 'télé : tout tient dans l\'écran même avec 15 bots');
  await t.shot('slither-tv-jeu');

  // Le chef termine la partie sans limite -> annonce + podium (et, lot 2.4, les titres de la partie : chiffres forcés ici).
  await t.get(() => { const e = window.__tv.s.world.e; e[0].kills = 5; e[1].mange = 1200; e[2].tBoost = 60; e[3].vieLongue = 600; }); // e[3] = un robot
  await t.act('A', { type: 'stop' });
  await W(300);
  check((await t.get(() => window.__tv.s.phase)) === 'fin' && /Partie terminée/.test(await t.txt()), 'chef : « Terminer » clôt la partie sans limite', await t.txt());
  for (let k = 0; k < 25 && (await t.get(() => window.__tv.s.phase)) !== 'end'; k++) await W(200);
  await W(300);
  check((await t.get(() => window.__tv.s.phase)) === 'end' && /Fin du festin/.test(await t.txt()), 'télé : podium affiché à la fin');
  {
    const cartes = await t.page.locator('.titre-carte').allInnerTexts();
    const res = await t.page.evaluate(() => ({ viewport: [innerWidth, innerHeight], rects: [...document.querySelectorAll('.titre-carte')].map((c) => { const r = c.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; }),
      podium: !!document.querySelector('.tv-end-corps .tv-podium'), tetes: document.querySelectorAll('.titre-tete .perso, .titre-tete svg').length }));
    check(cartes.length === 4 && /Le chasseur\s+Alice\s+5 éliminations/.test(cartes[0]) && /Le plus gourmand\s+Bob\s+12 m/.test(cartes[1]) && /Le fonceur\s+Chloé\s+1 min 00 s à booster/.test(cartes[2]) && /Le survivant\s+.+\s+10 min 00 s/.test(cartes[3]),
      'télé : quatre cartes de titres (chasseur, gourmand, fonceur, survivant) avec le joueur et le chiffre', cartes);
    check(await t.page.locator('.titre-carte').nth(3).locator('.titre-qui svg').count() === 1 && await t.page.locator('.titre-carte').nth(0).locator('.titre-qui svg').count() === 0, 'télé : le robot gagne aussi un titre (icône robot devant son prénom), pas les joueurs');
    check(res.podium && res.rects.every(([l, tp, r, b]) => l >= 0 && tp >= 0 && r <= res.viewport[0] && b <= res.viewport[1]), 'télé : le podium est gardé, les cartes tiennent entièrement dans l\'écran', res);
    await W(600);
    check(await t.page.locator('.titre-tete svg').count() >= 4, 'télé : la tête du personnage sur chaque carte', await t.page.locator('.titre-tete').count());
    await t.get(() => { document.querySelector('.titre-carte').__marque = 1; });
    await t.get(() => window.__tv.push()); await t.get(() => window.__tv.push());
    check(await t.get(() => document.querySelector('.titre-carte').__marque === 1) && await t.page.locator('.titre-carte').count() === 4, 'télé : les cartes ne sont pas refaites par une mise à jour de plus');
    check(await t.get(() => { const r = document.querySelector('.tv-end-corps').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }), 'télé : podium et titres tiennent dans l\'écran (la mise en page, pas le podium qui monte)');
    await t.shot('slither-tv-titres');
  }
  check(!(await t.state()).log.length && !t.errors.length, 'télé : aucune erreur', [(await t.state()).log, t.errors]);
  await t.shot('slither-tv-fin');
  await t.browser.close();

  // ---------- 2. Téléphones en ligne (sans télé) ----------
  const m = await mp('/js/online/slither.js', 'slitherOnline', { but: 150, bots: 5 }, 2);
  const M = (fn, arg) => m.page.evaluate(fn, arg);
  await m.page.addStyleTag({ content: '#app > div { min-height: 100dvh; box-sizing: border-box; } .screen.game-screen { contain: layout; }' });
  await m.page.setViewportSize({ width: 1500, height: 700 });
  await W(300);
  check((await m.state()).phase === 'ready' && /Mange tout sur la nappe/.test(await m.txt('B')), 'téléphone : consigne avant le départ');
  check(!(await m.at('B').locator('.mt-base').isVisible()) && !(await m.at('B').locator('.mt-bouton').isVisible()) && !(await m.at('B').locator('.mt-touches').first().isVisible()),
    'sur PC : aucun bouton ni joystick tactile affiché sur l\'écran');
  for (let k = 0; k < 30 && (await m.state()).phase !== 'jeu'; k++) await W(200);
  await W(500);
  check(/But : 1,5 m/.test(await m.at('B').locator('.mt-chip').innerText()), 'pastille : taille, rang et objectif', await m.at('B').locator('.mt-chip').innerText());
  check(await m.at('A').locator('.sl-fin').isVisible() && !(await m.at('B').locator('.sl-fin').isVisible()), 'bouton Terminer visible uniquement chez le chef');
  const vA = await M(() => document.querySelector('#v-A .sl-vue').__slither()), vB = await M(() => document.querySelector('#v-B .sl-vue').__slither());
  const nbProiesA = await M(() => (window.__h.s.world.proies || []).length);
  const nbProiesB = await M(() => { const w = document.querySelector('#v-B .sl-vue').__slither(); return w.distante ? w.distante.snaps : 0; });
  check(vA.local && vA.arene.images > 8 && vA.arene.suit === 0 && nbProiesA > 0, 'l\'hôte (Alice) dessine sa partie en direct avec des gourmandises fuyardes', { vA, nbProiesA });
  check(!vB.local && vB.distante.plein >= 1 && nbProiesB > 3 && vB.arene.suit === 1 && vB.arene.images > 8, 'Bob reçoit le flux et la nourriture, caméra sur sa saucisse', vB);
  const flux = await M(() => window.__h.flux);
  check(!flux.A && flux.B > 5, 'positions envoyées par le flux à Bob, rien à l\'hôte', flux);

  // Effets cosmétiques (lot 3.5) : l'effet d'Alice (arc-en-ciel) est connu et dessiné sur le téléphone de Bob aussi (flux), pas celui d'un robot.
  await M(() => { window.__h.room.players[0].perso = { couleur: 'ciel', effets: { slither: 'or' } }; window.__h.push(); });
  await W(900);
  const efT = await M(() => [document.querySelector('#v-A .sl-vue').__slither(), document.querySelector('#v-B .sl-vue').__slither()]);
  check(efT[0].arene.effets.length === 1 && efT[0].arene.effets[0].k === 0 && efT[0].arene.effets[0].effet === 'or', 'téléphone d\'Alice : son contour doré est dessiné', efT[0].arene.effets);
  check(efT.every((v) => v.effets[0] && v.effets[0].slither === 'or') && efT[1].effets.slice(1).every((x) => !x), 'téléphone de Bob : il sait qu\'Alice porte le contour doré (envoyé avec les personnages), personne d\'autre', efT[1].effets);
  await M(() => { window.__h.room.players[0].perso = { couleur: 'ciel' }; window.__h.push(); });
  await W(600);
  check(!(await M(() => document.querySelector('#v-B .sl-vue').__slither().effets[0])) && (await M(() => document.querySelector('#v-A .sl-vue').__slither().arene.effets)).length === 0, 'téléphones : sans effet choisi, plus de contour doré');

  // Portrait : « Tourne ton téléphone » couvre la manette.
  await m.page.setViewportSize({ width: 500, height: 900 }); await W(300);
  check(await m.at('B').locator('.mt-tourne').isVisible(), 'téléphone debout : « Tourne ton téléphone » (paysage uniquement)');
  await m.page.setViewportSize({ width: 1500, height: 700 }); await W(300);

  // Souris sur PC : bouger dirige + clic gauche booste (sans bouton tactile à l'écran).
  const boxA = await m.at('A').locator('.mt').boundingBox();
  await m.page.mouse.move(boxA.x + boxA.width * 0.8, boxA.y + boxA.height * 0.5);
  await m.page.mouse.down(); await W(180);
  const mA = await M(() => window.__h.s.input.A);
  await m.page.mouse.up(); await W(150);
  check(mA && mA.x > 0.9 && mA.boost === true && (await M(() => window.__h.s.input.A.boost)) === false, 'PC souris : direction + clic Boost', mA);

  // Clavier : flèche + Espace (Boost).
  await m.page.keyboard.down('ArrowRight'); await m.page.keyboard.down('Space'); await W(200);
  const kA = await M(() => window.__h.s.input.A);
  await m.page.keyboard.up('Space'); await m.page.keyboard.up('ArrowRight'); await W(200);
  check(kA && kA.x === 1 && kA.boost === true && (await M(() => window.__h.s.input.A.boost)) === false, 'clavier : flèche droite + Espace (Boost)', kA);

  if (process.env.SHOTS) {
    const dir = path.join(__dirname, '..', 'out'); fs.mkdirSync(dir, { recursive: true });
    await m.page.screenshot({ path: path.join(dir, 'slither-telephones.png') });
  }
  check(!/\p{Extended_Pictographic}/u.test(await m.txt('A') + await m.txt('B')), 'aucun emoji affiché (icônes)', await m.txt('B'));

  // Alerte de danger : une grosse saucisse de Bob fonce sur Alice (rouge chez Alice, pas chez Bob).
  await M(async () => {
    const S = await import('/js/slither-core.js');
    const w = window.__h.s.world, a = w.e[0], b = w.e[1]; a.inv = 0; b.inv = 0; b.taille = 120; b.ang = Math.PI; b.cibleAng = Math.PI;
    window.__bots = w.e.filter((e) => e.bot && e.vivant); for (const e of window.__bots) { e.vivant = false; e.absent = true; }   // les robots (au hasard) pourraient eux aussi menacer Alice : mis de côté le temps de ce test
    window.__h.s.input.B = { x: -1, y: 0, boost: false, at: w.t + 1e6, q: null };   // le joystick de Bob le garde vers la gauche (sinon il se détournait et la menace disparaissait)
    const [hx, hy] = a.pts[0]; const bx = hx + 15, by = S.wrapY(hy + 6, w.H);   // il passera à côté d'elle : la menace est là, pas de collision
    const n = Math.max(4, Math.round(S.longueurDe(120) / S.REGLAGES.pasSeg) + 1);
    b.pts = Array.from({ length: n }, (_, i) => [S.wrapX(bx + i * S.REGLAGES.pasSeg, w.W), by]);
  });
  await W(450);
  check(await m.at('A').locator('.al-bord.n1, .al-bord.n2').count() === 1, 'alerte de danger : le bord d\'Alice rougit quand une grosse saucisse fonce sur elle', await M(async () => { const S = await import('/js/slither-core.js'); const w = window.__h.s.world; return [document.querySelector('#v-A .al-bord').className, JSON.stringify(S.menace(w, 0)), w.e[0].vivant, w.e[1].vivant, w.e[0].pts[0], w.e[1].pts[0]]; }));
  await M(async () => {   // Bob redevient petit et part loin (il ne gêne plus la suite)
    const S = await import('/js/slither-core.js');
    const w = window.__h.s.world, a = w.e[0], b = w.e[1]; b.taille = 30; b.ang = 0; b.cibleAng = 0;
    delete window.__h.s.input.B;
    const bx = a.pts[0][0] + 90, by = S.wrapY(a.pts[0][1] + 40, w.H);
    const n = Math.max(4, Math.round(S.longueurDe(30) / S.REGLAGES.pasSeg) + 1);
    b.pts = Array.from({ length: n }, (_, i) => [S.wrapX(bx - i * S.REGLAGES.pasSeg, w.W), by]);
  });
  await W(1400);
  check(await m.at('A').locator('.al-bord.n1, .al-bord.n2').count() === 0, 'alerte de danger : plus de menace, le bord redevient normal', await M(async () => { const S = await import('/js/slither-core.js'); const w = window.__h.s.world; return [JSON.stringify(S.menace(w, 0)), w.e.map((e) => [e.k, e.bot ? 'bot' : 'j', Math.round(e.taille), e.vivant, e.pts && e.pts[0].map(Math.round)])]; }));

  await M(() => { for (const e of window.__bots || []) { e.vivant = true; e.absent = false; } window.__bots = null; });   // les robots reviennent
  // Écran de mort : Bob fonce dans le corps d'un robot (Alice ne bouge pas : pas de double mort).
  await M(async () => { (await import('/js/stats-io.js')).effacerStats('slither'); }); // statistiques locales (lot 2.6) : on repart de zéro
  await M(async () => {
    const S = await import('/js/slither-core.js');
    const w = window.__h.s.world, bot = w.e[2], b = w.e[1]; bot.inv = 0; b.inv = 0; w.e[0].inv = 3;
    const p = bot.pts[Math.floor(bot.pts.length / 2)];
    const n = Math.max(4, Math.round(S.longueurDe(b.taille) / S.REGLAGES.pasSeg) + 1);
    b.pts = Array.from({ length: n }, (_, i) => [S.wrapX(p[0] - i * S.REGLAGES.pasSeg, w.W), p[1]]);
  });
  for (let k = 0; k < 20 && await M(() => window.__h.s.world.e[1].vivant); k++) await W(50);
  await W(300);
  const carteB = m.at('B').locator('.mort-carte:not(.hidden)');
  const botNom = await M(() => window.__h.s.world.e[2].nom);
  check(!(await M(() => window.__h.s.world.e[1].vivant)) && await carteB.count() === 1 && (await carteB.innerText()).includes('Tu as foncé dans ' + botNom) && await carteB.locator('.mort-stat').count() === 3
    && await m.at('A').locator('.mort-carte:not(.hidden)').count() === 0,
  'écran de mort : Bob voit qui l\'a éliminé, 3 chiffres et « Rejouer tout de suite » ; pas chez Alice', await carteB.innerText().catch(() => 'aucune carte'));
  await M(() => window.__h.push && window.__h.push()); await M(() => window.__h.push && window.__h.push());
  const stSl = await M(() => JSON.parse(localStorage.getItem('ambiance:stats:slither') || 'null'));
  check(stSl && stSl.morts === 1 && stSl.causes.corps === 1 && stSl.vieTotale > 0 && stSl.mesureTotale > 0 && stSl.parties === 0,
    'statistiques locales : la mort de Bob est comptée une seule fois (cause, durée de vie, taille), même après des mises à jour', stSl);
  await W(500);
  await carteB.locator('.mort-rejouer').click();
  await W(500);
  check(await M(() => window.__h.s.world.e[1].vivant) && await m.at('B').locator('.mort-carte:not(.hidden)').count() === 0, '« Rejouer tout de suite » : Bob revient avant les 3 s, la carte disparaît');

  // Victoire par objectif (Alice atteint 150 cm).
  await M(() => { const e = window.__h.s.world.e; e[0].taille = 155; e[0].record = 155; e[0].kills = 3; e[1].mange = 900; });
  await W(400);
  check((await m.state()).phase === 'fin', 'objectif 1,5 m atteint : victoire déclenchée');
  for (let k = 0; k < 25 && (await m.state()).phase !== 'end'; k++) await W(200);
  await W(250);
  check((await m.state()).phase === 'end' && /Fin du festin/.test(await m.txt('A')), 'podium affiché sur les téléphones');
  {
    const st = await M(() => JSON.parse(localStorage.getItem('ambiance:stats:slither') || 'null'));
    check(st && st.parties === 1 && st.victoires <= 1 && st.mesureMax > 0, 'statistiques locales : la partie terminée est comptée une seule fois', st);
  }
  {
    const carte = (v, id) => m.at(v).locator(`.titre-carte[data-titre="${id}"]`);
    const cA = await carte('A', 'chasseur').innerText().catch(() => ''), cB = await carte('B', 'chasseur').innerText().catch(() => '');
    const gA = await carte('A', 'gourmand').innerText().catch(() => ''), gB = await carte('B', 'gourmand').innerText().catch(() => '');
    check(/Le chasseur\s+Toi\s+3 éliminations/.test(cA) && /Le chasseur\s+Alice\s+3 éliminations/.test(cB), 'téléphones : « Le chasseur » est « Toi » chez Alice et « Alice » chez Bob', [cA, cB]);
    check(/Le plus gourmand\s+Bob/.test(gA) && /Le plus gourmand\s+Toi\s+9(,\d+)? m/.test(gB), 'téléphones : « Le plus gourmand » est Bob chez Alice et « Toi » chez Bob', [gA, gB]);
    check(await carte('A', 'chasseur').evaluate((e) => e.classList.contains('moi')) && !(await carte('B', 'chasseur').evaluate((e) => e.classList.contains('moi'))), 'téléphones : ma carte est marquée (fond doré), pas celle des autres');
    const n = await m.at('A').locator('.titre-carte').count();
    check(n >= 2 && n <= 4 && await m.at('A').locator('.titres').count() === 1, 'téléphones : les cartes sont posées avec le podium (2 à 4 titres)', n);
    await m.at('A').locator('.titre-carte').first().evaluate((e) => { e.__marque = 1; });
    await M(() => window.__h.push && window.__h.push());
    check(await m.at('A').locator('.titre-carte').first().evaluate((e) => e.__marque === 1), 'téléphones : les cartes ne sont pas refaites par une mise à jour de plus');
    check(!(await m.at('A').locator('.titre-nom').first().evaluate((e) => e.scrollWidth > e.clientWidth + 1)), 'téléphones : le titre tient dans sa pastille');
  }
  await m.browser.close();

  // ---------- 3. Local solo mobile (#/slither sur iPhone paysage) ----------
  const { browser, page, errors } = await open('#/slither', { viewport: { width: 844, height: 390 } });
  await page.waitForSelector('.sl-menu');
  await W(600);
  const menu = await page.evaluate(() => ({
    titre: document.querySelector('.slk')?.getAttribute('aria-label'),
    gouttes: document.querySelectorAll('.slk-goutte').length,
    fond: document.querySelectorAll('.sl-menu-bg .sl-h').length,
    perso: !!document.querySelector('.sl-menu-heros svg.perso'),
    phrase: document.querySelector('.sl-menu-phrase')?.innerText || '',
    dehors: [...document.querySelectorAll('.sl-menu-centre *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.bottom > innerHeight + 1 || r.top < -1); }).length,
  }));
  check(menu.titre === 'Slither.io' && menu.gouttes === 5 && menu.fond >= 9 && menu.perso && menu.phrase && !menu.dehors,
    'Local solo : menu Slither.io (titre en ketchup qui coule, partie de bots en fond, sa saucisse sur l\'assiette, tout dans l\'écran)', menu);
  check(await page.getByRole('button', { name: /Jouer en ligne/ }).isVisible() && await page.getByRole('button', { name: 'Info' }).count() === 1,
    'Local solo : boutons « Jouer en ligne » et « Info »');
  await page.getByRole('button', { name: 'Options' }).click();
  await W(300);
  const opt = await page.locator('.modal').innerText();
  check(/Sans limite/.test(opt) && /15/.test(opt), 'Local solo : Options (Sans limite + 15 bots)', opt);
  await page.locator('.modal').getByRole('button', { name: 'Fermer' }).click();
  await W(300);
  await shot(page, 'slither-menu');
  await page.locator('.sl-menu-nom').fill('Zoé');
  await page.locator('.sl-menu-go').click();
  await W(400);
  for (let k = 0; k < 30 && !(await page.locator('.sl-fin').isVisible()); k++) await W(200);
  check(await page.locator('.sl-fin').isVisible() && await page.locator('.mt-base').isVisible() && await page.locator('.mt-bouton').isVisible(),
    'Local solo mobile : partie lancée en paysage avec joystick tactile, Boost et bouton Terminer');
  await shot(page, 'slither-local');
  await page.locator('.sl-fin').click();
  for (let k = 0; k < 25 && !(/Fin du festin/.test(await page.locator('.screen').innerText())); k++) await W(200);
  check(/Fin du festin/.test(await page.locator('.screen').innerText()), 'Local solo : fin de partie et podium');
  check(/Zoé/.test(await page.locator('.screen').innerText()) && await page.evaluate(() => localStorage.getItem('ambiance:name')) === '"Zoé"',
    'Local solo : le prénom tapé dans le menu sert pendant la partie et reste gardé', await page.evaluate(() => localStorage.getItem('ambiance:name')));
  await page.getByRole('button', { name: 'Menu' }).click();
  await page.waitForSelector('.sl-menu');
  check(await page.locator('.sl-menu-nom').inputValue() === 'Zoé', 'Local solo : « Menu » ramène au menu, prénom rempli');
  await page.locator('.sl-menu-back').click();
  await W(500);
  check(!(await page.locator('.sl-menu').count()), 'Local solo : ← quitte le menu');
  check(!errors.length, 'Local solo : aucune erreur JS', errors);
  await browser.close();
});
