// La conquête (TV Mode et Online, js/online/conquete.js + js/conquete-core.js + js/conquete-art.js) :
// 1. sur l'écran télé simulé (tests/lib/tv-sim.cjs, la télé fait tourner la partie) : compte à rebours, toute la carte,
//    classement (joueurs et robots), joystick d'un joueur, message plus ancien ignoré, chrono, victoire à 40 %, podium,
//    points du salon ;
// 2. sur les téléphones en ligne, sans télé (tests/lib/mp.cjs, A = l'hôte) : manette plein écran sans bouton (joystick
//    sur tout l'écran, en 2D, debout ou couché), la carte derrière (l'hôte lit sa partie, les autres la reçoivent : flux des
//    positions, cases changées), copie exacte de la carte, carte redemandée après un trou, traînée coupée (messages,
//    personnage qui fait la tête), retour, clavier, fin et podium.
// Avec SHOTS=1 : captures dans tests/out/.
const path = require('path');
const fs = require('fs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { mp } = require('../lib/mp.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));
// Une grosse prise de terrain vue par l'hôte (événement « prise » du moteur) : la vue, avec les parts de chacun, est renvoyée.
const prise = (k) => {
  const w = (window.__tv || window.__h).s.world;
  w.ev.push({ n: ++w.evn, k: 'prise', e: k, gain: 30 });
};
// Donne `part` de la carte au personnage k (cases libres prises directement dans le monde de l'hôte).
const donner = ([k, part]) => {
  const w = (window.__tv || window.__h).s.world;
  let besoin = Math.ceil(w.W * w.H * part) - w.e[k].cnt;
  for (let i = 0; i < w.own.length && besoin > 0; i++) if (!w.own[i] && !w.tr[i]) { w.own[i] = k + 1; w.e[k].cnt++; besoin--; }
};

run(async () => {
  // ---------- 1. Télé (TV Mode) ----------
  const t = await tvSim();
  await t.load('/js/online/conquete.js', 'conqueteOnline', { bots: 2 }, 3);
  await W(400);
  const txt0 = await t.txt();
  check(/Le premier à 40 % de la carte gagne/.test(txt0) && await t.page.locator('.cq-tv-liste li').count() === 5 && /Bip/.test(txt0) && /Zorg/.test(txt0),
    'télé : le but, le classement des 3 joueurs et des 2 robots', txt0);
  check((await t.get(() => window.__tv.s.phase)) === 'ready', 'télé : compte à rebours avant de partir');
  const niv0 = await t.get(() => ({ monde: window.__tv.s.world.niveau, robots: window.__tv.s.world.e.filter((e) => e.bot).map((e) => e.ia.niv) }));
  check(niv0.monde === 'difficile' && niv0.robots.length === 2 && niv0.robots.every((n) => n === 'difficile'), 'télé : les robots sont « difficile » par défaut', niv0);
  for (let k = 0; k < 30 && (await t.get(() => window.__tv.s.phase)) !== 'jeu'; k++) await W(200);
  check((await t.get(() => window.__tv.s.phase)) === 'jeu', '« Partez ! » : la partie commence');
  const avant = await t.get(() => window.__tv.s.world.e[1].x);
  await t.act('B', { type: 'c', x: 1, y: 0, q: 10 });
  await W(500);
  const bouge = await t.get(() => window.__tv.s.world.e[1].x);
  await t.act('B', { type: 'c', x: -1, y: 0, q: 5 });
  check(Math.abs(bouge - avant) > 1.5 && (await t.get(() => window.__tv.s.input.B.x)) === 1, 'joystick de Bob : son personnage avance ; un message plus ancien (désordre) est ignoré', [avant, bouge]);
  await t.act('B', { type: 'c', x: 0, y: 0, q: 11 });
  const carteTv = await t.get(() => document.querySelector('.cq-tv-carte').__conquete());
  check(carteTv.carte.images > 10 && carteTv.carte.cache && carteTv.carte.persos === 5 && carteTv.carte.suit === -1, 'télé : toute la carte dessinée à chaque image, avec les 5 personnages', carteTv.carte);
  check(/0:0\d/.test(await t.page.locator('.cq-tv-chrono').innerText()), 'télé : le chrono tourne');
  check(await t.fits(), 'télé : tout tient dans l\'écran');
  await t.shot('conquete-jeu');
  // Lueur sur le leader (lot 2.2) : personne au départ ; Bob prend une grande avance → lui seul ; Alice le dépasse → elle seule.
  const lueurTv = () => t.get(() => [...document.querySelectorAll('.cq-p.chef .cq-nom')].map((n) => n.textContent.trim()));
  check((await lueurTv()).length === 0 && await t.page.locator('.cq-p').count() === 5, 'télé : au départ, personne n\'a la lueur', await lueurTv());
  await t.get(donner, [1, 0.2]); await t.get(prise, 1); await W(500);
  const l1 = await lueurTv();
  check(l1.length === 1 && /Bob/.test(l1[0]) && /^(?!.*🤖)/.test(l1[0]), 'télé : Bob a 20 % de la carte, il est le seul à avoir la lueur', l1);
  await t.shot('conquete-lueur');
  await t.get(donner, [0, 0.3]); await t.get(prise, 0); await W(500);
  const l2 = await lueurTv();
  check(l2.length === 1 && /Alice/.test(l2[0]), 'télé : Alice passe devant (30 % contre 20 %), la lueur passe à Alice', l2);
  await t.get(donner, [1, 0.28]); await t.get(prise, 1); await W(500);
  check((await lueurTv()).length === 0, 'télé : Bob revient à 28 % contre 30 % (course serrée), plus de lueur du tout', await lueurTv());
  // Effets cosmétiques (lot 3.5) : l'effet choisi dans « Ton personnage » est vu à la télé (jamais chez les robots, ni un effet d'un autre jeu).
  await t.get(() => {
    const p = window.__tv.room.players;
    p[0].perso = { couleur: 'ciel', effets: { conquete: 'pois' } };
    p[1].perso = { couleur: 'vert', effets: { conquete: 'aura' } };
    p[2].perso = { couleur: 'rose', effets: { conquete: 'etoile', slither: 'or', hack: 'x' } };
    window.__tv.push();
  });
  await W(600);
  const efTv = await t.get(() => document.querySelector('.cq-tv-carte').__conquete().carte);
  check(JSON.stringify(efTv.effets) === '["pois","aura","etoile","",""]' && efTv.auras === 1, 'télé : effets d\'Alice (pois), Bob (aura) et Chloé (étoilé) ; aucun pour les 2 robots', efTv);
  check(await t.page.locator('.cq-p[data-effet="aura"]').count() === 1 && /Bob/.test(await t.page.locator('.cq-p[data-effet="aura"] .cq-nom').innerText()), 'télé : l\'aura brillante est autour du personnage de Bob seulement');
  const animAura = () => t.get(() => getComputedStyle(document.querySelector('.cq-p[data-effet="aura"] .cq-corps'), '::after').animationName);
  check(await animAura() === 'cq-aura', 'télé : l\'aura pulse');
  await t.get(() => document.documentElement.classList.add('lite')); await W(300);
  check(await animAura() === 'none' && (await t.get(() => document.querySelector('.cq-tv-carte').__conquete().carte)).auras === 1, 'mode allégé : l\'aura ne pulse plus (elle reste, fixe)');
  await t.get(() => document.documentElement.classList.remove('lite')); await W(300);
  await t.get(() => { const p = window.__tv.room.players; p[1].perso = { couleur: 'vert', effets: { conquete: 'inconnu' } }; window.__tv.push(); });
  await W(400);
  check((await t.get(() => document.querySelector('.cq-tv-carte').__conquete().carte)).auras === 0 && await t.page.locator('.cq-p[data-effet]').count() === 0, 'télé : effet inconnu = rien, l\'aura disparaît quand Bob en change');
  await t.get(() => { const p = window.__tv.room.players; p[0].perso = { couleur: 'rouge' }; p[1].perso = { couleur: 'vert' }; p[2].perso = { couleur: 'rose' }; window.__tv.push(); });
  // Nappe de saison et de nuit (lot 3.6) : la carte change de couleurs avec la variante (porte d'essai), cache refait, puis retour à la classique.
  const hashTv = () => t.get(() => { const cv = document.querySelector('.cq-tv-carte canvas:not(.cq-mini)'); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return h; });
  const videTv = () => t.get(() => document.querySelector('.cq-tv-carte').__conquete().carte.carte);
  const hC0 = await hashTv(), vC0 = await videTv();
  await t.get(() => { window.__nappeEssai = 'nuit'; }); await W(1500);
  const hNuit = await hashTv(), vNuit = await videTv();
  await t.get(() => { window.__nappeEssai = 'noel'; }); await W(1500);
  const vNoel = await videTv();
  await t.get(() => { window.__nappeEssai = null; }); await W(1500);
  check(vC0 === '#f4f1fa' || /^#/.test(vC0), 'nappe : la carte classique a sa couleur de case vide', vC0);
  check(vNuit === '#161e42' && vNoel === '#fff9f7' && await videTv() === vC0, 'nappe : nuit (cases bleu nuit), Noël (cases crème), puis retour à la classique', [vC0, vNuit, vNoel]);
  check(hNuit !== hC0, 'nappe : la carte est repeinte avec les couleurs de la nuit (le cache est refait)', [hC0, hNuit]);
  // Chiffres de la partie pour les titres de fin (lot 2.4) : Alice la plus grosse boucle, Bob le plus sournois, Chloé la plus longue traînée.
  await t.get(() => { const w = window.__tv.s.world; w.e[0].gainMax = Math.round(w.W * w.H * 0.06); w.e[1].coupes = 3; w.e[2].trailMax = Math.ceil(w.W * 0.8); });
  await t.get(donner, [0, 0.4]);
  await W(400);
  check((await t.get(() => window.__tv.s.phase)) === 'fin' && /Alice conquiert 40 % de la carte/.test(await t.txt()), 'Alice atteint 40 % : elle gagne', await t.txt());
  for (let k = 0; k < 20 && (await t.get(() => window.__tv.s.phase)) !== 'end'; k++) await W(200);
  await W(300);
  const fin = await t.get(() => ({ phase: window.__tv.s.phase, res: window.__tv.s.results, scores: window.__tv.room.players.map((p) => p.score) }));
  check(fin.phase === 'end' && fin.res[0].k === 0 && fin.res[0].pct >= 40 && fin.scores[0] === 3 && /Fin de la conquête/.test(await t.txt()),
    'fin : podium à la télé, 3 points pour Alice', fin);
  {
    const cartes = await t.page.locator('.titre-carte').allInnerTexts();
    const res = await t.page.evaluate(() => ({ viewport: [innerWidth, innerHeight], rects: [...document.querySelectorAll('.titre-carte')].map((c) => { const r = c.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }), podium: !!document.querySelector('.tv-end-corps .tv-podium') }));
    check(cartes.length === 3 && /Roi de la boucle\s+Alice\s+6 % de la carte d'un coup/.test(cartes[0]) && /Le plus sournois\s+Bob\s+3 traînées coupées/.test(cartes[1]) && /Le casse-cou\s+Chloé\s+Une traînée de \d+ cases/.test(cartes[2]),
      'fin à la télé : trois cartes de titres (roi de la boucle, sournois, casse-cou) avec le joueur et le chiffre', cartes);
    check(res.podium && res.rects.every(([l, tp, r, b]) => l >= 0 && tp >= 0 && r <= res.viewport[0] && b <= res.viewport[1]), 'fin à la télé : podium gardé, cartes entièrement dans l\'écran', res);
    await t.get(() => { document.querySelector('.titre-carte').__marque = 1; });
    await t.get(() => window.__tv.push());
    check(await t.get(() => document.querySelector('.titre-carte').__marque === 1), 'fin à la télé : cartes pas refaites par une mise à jour de plus');
    check(await t.get(() => { const r = document.querySelector('.tv-end-corps').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; }), 'fin à la télé : podium et titres tiennent dans l\'écran (la mise en page, pas le podium qui monte)');
  }
  check(!(await t.state()).log.length && !t.errors.length, 'télé : aucune erreur', [(await t.state()).log, t.errors]);
  await t.shot('conquete-fin');
  await t.browser.close();

  // ---------- 2. Téléphones en ligne (sans télé) ----------
  const m = await mp('/js/online/conquete.js', 'conqueteOnline', { niveau: 'expert' }, 3);
  const M = (fn, arg) => m.page.evaluate(fn, arg);
  check((await M(() => window.__h.s.world.niveau)) === 'expert', 'en ligne : le niveau choisi par le chef (expert) arrive dans la partie');
  // Chaque joueur a sa colonne : `contain: layout` y garde la manette (position: fixed), comme un vrai téléphone.
  await m.page.addStyleTag({ content: '#app > div { min-height: 100dvh; box-sizing: border-box; } .screen.game-screen { contain: layout; }' });
  await m.page.setViewportSize({ width: 1500, height: 700 });
  await W(300);
  check((await m.state()).phase === 'ready' && /Sors de ta zone/.test(await m.txt('B')), 'téléphone : avant le départ, ce qu\'il faut faire', await m.txt('B'));
  const couvre = await m.at('B').evaluate((col) => {
    const mt = col.querySelector('.mt'), a = col.getBoundingClientRect(), b = mt.getBoundingClientRect();
    return !mt.classList.contains('hidden') && Math.abs(a.width - b.width) < 3 && Math.abs(a.height - b.height) < 3 && mt.classList.contains('sans-bouton');
  });
  check(couvre && !(await m.at('B').locator('.mt-bouton').isVisible()) && !(await m.at('B').locator('.mt-base').isVisible()), 'manette : sur PC, aucun joystick ni bouton tactile affiché sur la carte');
  for (let k = 0; k < 30 && (await m.state()).phase !== 'jeu'; k++) await W(200);
  await W(500);
  check(await m.at('B').locator('.aide-debut .aide-ligne').count() === 4 && /Comment jouer/.test(await m.at('B').locator('.aide-debut').innerText()) && /Échap menu · F plein écran · M son/.test(await m.at('B').locator('.aide-debut').innerText()),
    'aide du premier lancement : 4 lignes sur la manette dès « Partez ! » (dont les raccourcis du clavier)', [await m.at('B').locator('.aide-debut .aide-ligne').count(), await m.at('B').locator('.aide-debut').innerText()]);
  check(/\d+(,\d)? % · \d(er|e)/.test(await m.at('B').locator('.mt-chip').innerText()) && /But : 40 %/.test(await m.at('B').locator('.mt-chip').innerText()), 'pastille : sa part de la carte, son rang, le but', await m.at('B').locator('.mt-chip').innerText());
  check(await m.at('B').locator('.cq-top li').count() === 3 && await m.at('B').locator('.cq-top li.moi').count() === 1, 'classement en haut à droite (sa ligne en couleur)');
  const vA = await M(() => document.querySelector('#v-A .cq-vue').__conquete()), vB = await M(() => document.querySelector('#v-B .cq-vue').__conquete());
  check(vA.local && vA.carte.images > 10 && vA.carte.suit === 0 && vA.carte.cache, 'l\'hôte (Alice) dessine sa partie lui-même (carte dans un cache hors écran, comme sur la télé), la caméra suit son personnage', vA);
  check(!vB.local && vB.distante.plein >= 1 && vB.distante.snaps > 3 && vB.carte.suit === 1 && vB.carte.images > 10, 'Bob reçoit la carte et les positions, sa caméra suit son personnage', vB);
  const flux = await M(() => window.__h.flux);
  check(!flux.A && flux.B > 8 && flux.C > 8, 'positions : 20 fois par seconde aux autres téléphones, rien à l\'hôte', flux);
  // Joystick à la souris sur la colonne de Bob : en 2D (haut à droite), puis lâché.
  const zone = await m.at('B').locator('.mt-gauche').boundingBox();
  const px = zone.x + zone.width * 0.5, py = zone.y + zone.height * 0.5;
  const xB0 = await M(() => window.__h.s.world.e[1].x);
  await m.page.mouse.move(px, py); await m.page.mouse.down(); await W(80);
  await m.page.mouse.move(px + 60, py - 60, { steps: 4 }); await W(600);
  const inB = await M(() => window.__h.s.input.B);
  await m.page.mouse.up(); await W(250);
  const inB2 = await M(() => window.__h.s.input.B);
  const xB1 = await M(() => window.__h.s.world.e[1].x);
  check(inB.x > 0.5 && inB.y < -0.5 && inB2.x === 0 && inB2.y === 0 && xB1 - xB0 > 1, 'joystick : en diagonale (haut à droite), le personnage avance ; lâché, il s\'arrête', [inB, inB2, xB1 - xB0]);
  // ---- Prédiction du joueur : mon personnage est dessiné là où mes commandes l'ont déjà mené, pas en retard sur le flux ----
  {
    const lire = () => M(() => {
      const c = document.querySelector('#v-B .cq-vue').__conquete(), e = window.__h.s.world.e[1];
      return { moi: c.moi, hote: { x: e.x, y: e.y }, p: c.prediction, accuse: window.__h.fluxDernier.B && window.__h.fluxDernier.B.a, accuseC: window.__h.fluxDernier.C && window.__h.fluxDernier.C.a };
    });
    await m.page.mouse.move(px, py); await m.page.mouse.down(); await W(80);
    await m.page.mouse.move(px + 60, py - 60, { steps: 4 }); await W(900);
    let guide = 0, proche = 0, n = 0, dernier = null;
    for (let k = 0; k < 12; k++) {   // en mouvement : où est-il dessiné, où est-il vraiment chez l'hôte, où le flux lissé le mettait-il ?
      const r = await lire(); dernier = r; await W(60);
      if (!r.moi) continue;
      n++;
      guide += Math.hypot(r.moi.ref.x - r.hote.x, r.moi.ref.y - r.hote.y) - Math.hypot(r.moi.x - r.hote.x, r.moi.y - r.hote.y);
      if (Math.hypot(r.moi.x - r.hote.x, r.moi.y - r.hote.y) < 1.2) proche++;
    }
    check(n >= 8 && dernier.p.actif && dernier.p.utile && dernier.p.recalages > 5 && dernier.p.sauts === 0, 'prédiction : en marche chez Bob (réponses de l\'hôte rejouées, aucun saut)', dernier.p);
    check(n >= 8 && guide / n > 0.25 && proche >= n - 1, `prédiction : le personnage de Bob est dessiné plus près de sa vraie place chez l'hôte que le flux lissé (gain moyen ${(guide / Math.max(1, n)).toFixed(2)} unité)`, { n, guide, proche });
    check(dernier.accuse && Number.isFinite(dernier.accuse.q) && dernier.accuse.d >= 0 && dernier.accuse.d < 1 && !dernier.accuseC, 'l\'hôte accuse réception de la dernière commande de Bob (numéro et âge) ; rien pour Chloé qui n\'a rien envoyé', [dernier.accuse, dernier.accuseC]);
    const vAh = await M(() => document.querySelector('#v-A .cq-vue').__conquete());
    check(vAh.prediction.recus === 0 && !vAh.moi, 'l\'hôte (Alice) ne prédit rien : il lit sa partie directement', vAh.prediction);
    await m.page.mouse.up(); await W(900);
    const repos = await lire();
    check(repos.moi && Math.hypot(repos.moi.x - repos.hote.x, repos.moi.y - repos.hote.y) < 0.2, 'pouce levé : le personnage de Bob est exactement où l\'hôte l\'a arrêté', repos);
    // Interrupteur de secours : sans prédiction, le téléphone dessine le flux lissé comme avant.
    await M(() => { window.__prediction = false; });
    await m.page.mouse.move(px, py); await m.page.mouse.down(); await W(80);
    await m.page.mouse.move(px + 60, py - 60, { steps: 4 }); await W(500);
    const coupe = await lire();
    check(coupe.moi === null, 'interrupteur « __prediction = false » : plus de prédiction, le téléphone dessine ce que dit l\'hôte', coupe.moi);
    await m.page.mouse.up(); await M(() => { delete window.__prediction; }); await W(400);
    check((await lire()).moi !== null, 'et elle revient quand on le remet');
  }
  await W(2600); await m.page.mouse.move(px + 20, py); await W(500);   // 2,5 s de lecture, puis le premier geste ferme l'aide
  check(await m.at('B').locator('.aide-debut:not(.part)').count() === 0 && (await M(() => Object.keys(localStorage).some((k) => k.endsWith('aide:conquete')))), 'aide : disparue au premier geste, et retenue (plus montrée ensuite)');
  // Debout : pas de « Tourne ton téléphone », la manette reste.
  await m.page.setViewportSize({ width: 900, height: 1100 }); await W(300);
  check(!(await m.at('B').locator('.mt-tourne').isVisible()) && !(await m.at('B').locator('.mt').evaluate((e) => e.classList.contains('hidden'))), 'téléphone debout : on joue aussi (pas de « Tourne ton téléphone »)');
  await m.page.setViewportSize({ width: 1500, height: 700 }); await W(300);
  // Clavier : flèche du haut (2D).
  await m.page.keyboard.down('ArrowUp'); await W(200);
  const kA = await M(() => window.__h.s.input.A);
  await m.page.keyboard.up('ArrowUp'); await W(200);
  check(kA && kA.y === -1 && kA.x === 0 && (await M(() => window.__h.s.input.A.y)) === 0, 'clavier : flèche du haut tenue puis lâchée', kA);
  // Copie de la carte chez Bob : exactement celle de l'hôte (personne ne bouge).
  await W(500);
  const copie = await M(() => {
    const w = window.__h.s.world;
    return { hote: w.own.join('') + '|' + w.tr.join(''), bob: document.querySelector('#v-B .cq-vue').__conquete().copie };
  });
  check(copie.bob === copie.hote, 'la carte de Bob est exactement celle de l\'hôte');
  // Un trou dans les cases changées : Bob redemande toute la carte.
  const plein0 = (await M(() => document.querySelector('#v-B .cq-vue').__conquete())).distante.plein;
  await M(() => window.__h.views.B.onMessage({ t: 'cq-g', gid: window.__h.s.gid, a: -5, b: 3, d: '' }));
  await W(400);
  const plein1 = (await M(() => document.querySelector('#v-B .cq-vue').__conquete())).distante.plein;
  check(plein1 === plein0 + 1, 'cases changées qui manquent : Bob redemande la carte et la reçoit en entier', [plein0, plein1]);

  // Traînée coupée : Alice sort de sa zone, Bob est posé sur sa traînée.
  const sens = await M(() => { const w = window.__h.s.world, e = w.e[0]; return e.x < w.W * 0.87 ? 1 : -1; });
  await M((s) => window.__h.G.action(window.__h.room, window.__h.s, 'A', { type: 'c', x: s, y: 0, q: Date.now() + 1e5 }), sens);
  for (let k = 0; k < 20 && (await M(() => window.__h.s.world.e[0].trail.length)) < 3; k++) await W(100);
  await M(() => window.__h.G.action(window.__h.room, window.__h.s, 'A', { type: 'c', x: 0, y: 0, q: Date.now() + 2e5 }));
  // Alerte de danger : Bob tout près de la traînée d'Alice (rouge chez elle), puis loin (plus rien).
  await M(async () => {
    const K = await import('/js/conquete-core.js');
    const w = window.__h.s.world, i = w.e[0].trail[w.e[0].trail.length - 1], r = (i / w.W) | 0;
    w.e[1].x = K.centreX(i - r * w.W, r); w.e[1].y = K.centreY(r) + (r < w.H - 5 ? 3 : -3);   // à côté de la traînée, pas dessus
  });
  await W(700);
  check(await m.at('A').locator('.al-bord.n2').count() === 1, 'alerte de danger : le bord d\'Alice rougit quand Bob est près de sa traînée');
  await M(async () => { const w = window.__h.s.world; w.e[1].x = 5; w.e[1].y = 5; });
  await W(1300);
  check(await m.at('A').locator('.al-bord.n1, .al-bord.n2').count() === 0, 'alerte de danger : Bob loin, le bord redevient normal');
  await M(async () => {
    const K = await import('/js/conquete-core.js');
    const w = window.__h.s.world, i = w.e[0].trail[0], r = (i / w.W) | 0;
    w.e[1].x = K.centreX(i - r * w.W, r); w.e[1].y = K.centreY(r);
  });
  await W(400);
  const coupe = await M(() => ({ vivant: window.__h.s.world.e[0].vivant, oups: window.__h.room.players[0].oups || 0 }));
  const msgA = await m.at('A').locator('.mt-msg').innerText(), msgB = await m.at('B').locator('.mt-msg').innerText();
  check(!coupe.vivant && coupe.oups === 1 && /Tu as coupé Alice/.test(msgB),
    'Bob marche sur la traînée d\'Alice : elle perd (son personnage fait la tête), Bob a son message (Alice a la carte de mort)', { coupe, msgA, msgB });
  const carteA = m.at('A').locator('.mort-carte:not(.hidden)');
  check(await carteA.count() === 1 && /Bob a coupé ta traînée/.test(await carteA.innerText()) && await carteA.locator('.mort-stat').count() === 3
    && /Rejouer tout de suite/.test(await carteA.locator('.mort-rejouer').innerText()) && await m.at('B').locator('.mort-carte:not(.hidden)').count() === 0,
  'écran de mort : le tueur, la cause, 3 chiffres et « Rejouer tout de suite » chez Alice seulement', await carteA.innerText().catch(() => ''));
  await W(500);
  await carteA.locator('.mort-rejouer').click();
  await W(500);
  check(await M(() => window.__h.s.world.e[0].vivant) && await m.at('A').locator('.mort-carte:not(.hidden)').count() === 0, '« Rejouer tout de suite » : Alice revient avant les 3 s, la carte disparaît');
  await W(2900);
  check(await M(() => window.__h.s.world.e[0].vivant && window.__h.s.world.e[0].cnt > 10), 'Alice revient sur une petite zone neuve');
  if (process.env.SHOTS) {
    const dir = path.join(__dirname, '..', 'out'); fs.mkdirSync(dir, { recursive: true });
    await m.page.screenshot({ path: path.join(dir, 'conquete-telephones.png') });
  }
  check(!/\p{Extended_Pictographic}/u.test(await m.txt('A') + await m.txt('B')), 'aucun emoji affiché (icônes)', await m.txt('B'));

  // Lueur sur le leader (lot 2.2) : personne au départ ; Alice (30 %, loin devant) l'a chez tous, avec la mini-carte dorée (voir plus bas).
  const lueurs = (col) => m.at(col).evaluate((c) => [...c.querySelectorAll('.cq-p.chef .cq-nom')].map((n) => n.textContent.trim()));
  const or = (col) => m.at(col).evaluate((c) => {
    const cv = c.querySelector('.cq-mini'); if (!cv) return -1;
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] === 255 && d[i + 1] === 201 && d[i + 2] === 40 && d[i + 3] === 255) n++;
    return n;
  });
  check((await lueurs('B')).length === 0 && (await lueurs('A')).length === 0, 'téléphones : au départ, personne n\'a la lueur');
  // Champ de vision : plus sa zone est grande, plus le téléphone voit loin (en douceur).
  const vue0 = await M(() => [document.querySelector('#v-A .cq-vue').__conquete(), document.querySelector('#v-B .cq-vue').__conquete()]);
  await M(donner, [0, 0.3]);
  await W(500);
  const vueMi = await M(() => document.querySelector('#v-A .cq-vue').__conquete());
  await W(3000);
  const vue1 = await M(() => [document.querySelector('#v-A .cq-vue').__conquete(), document.querySelector('#v-B .cq-vue').__conquete()]);
  check(vue0[0].vue < 18 && vue1[0].vueBut > 26 && vue1[0].vue > vue0[0].vue + 8 && vue1[0].carte.sc < vue0[0].carte.sc * 0.7
    && vueMi.vue > vue0[0].vue && vueMi.vue < vue1[0].vue && Math.abs(vue1[1].vue - vue0[1].vue) < 1,
  'zone agrandie : le champ de vision d\'Alice s\'élargit en douceur, celui de Bob ne change pas',
  { avant: vue0.map((v) => v.vue), milieu: vueMi.vue, apres: vue1.map((v) => v.vue), sc: [vue0[0].carte.sc, vue1[0].carte.sc] });

  // Effets cosmétiques (lot 3.5) : le motif de territoire d'Alice (pois) est vu par Alice ET par Bob ; la carte est refaite à ce moment-là.
  const hashCarte = (col) => m.at(col).evaluate((c) => { const cv = c.querySelector('.cq-vue canvas:not(.cq-mini)'); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return h; });
  const hA0 = await hashCarte('A');
  await M(() => { window.__h.room.players[0].perso = { couleur: 'ciel', effets: { conquete: 'pois' } }; window.__h.push && window.__h.push(); });
  await W(800);
  const efA = await M(() => [document.querySelector('#v-A .cq-vue').__conquete().carte.effets, document.querySelector('#v-B .cq-vue').__conquete().carte.effets]);
  check(efA[0][0] === 'pois' && efA[1][0] === 'pois' && efA[0].slice(1).every((x) => x === ''), 'téléphones : l\'effet d\'Alice (pois) est connu d\'Alice et de Bob, personne d\'autre n\'en a', efA);
  const hA1 = await hashCarte('A');
  check(hA1 !== hA0, 'téléphone d\'Alice : la carte est refaite avec les pois sur son territoire');
  await M(() => { window.__h.room.players[0].perso = { couleur: 'ciel' }; window.__h.push && window.__h.push(); });
  await W(800);
  check((await M(() => document.querySelector('#v-B .cq-vue').__conquete().carte.effets))[0] === '', 'téléphones : sans effet, les pois disparaissent');

  await M(prise, 0); await W(900);   // Alice a déjà 30 % (champ de vision ci-dessus)
  const lA = await lueurs('A'), lB = await lueurs('B'), lC = await lueurs('C');
  check(lA.length === 1 && /Alice/.test(lA[0]) && lB.length === 1 && /Alice/.test(lB[0]) && lC.length === 1 && /Alice/.test(lC[0]) && await m.at('A').locator('.cq-p.chef.moi').count() === 1 && await m.at('B').locator('.cq-p.chef.moi').count() === 0,
    'téléphones : Alice (30 %) est le seul leader chez tous, avec la lueur ; « toi » reste sur son propre personnage', [lA, lB, lC]);
  check((await or('B')) >= 8 && (await or('A')) >= 8, 'mini-carte : le point du leader est entouré d\'or', [await or('A'), await or('B')]);
  await m.at('B').locator('.cq-p.chef .cq-corps').evaluate((e) => getComputedStyle(e, '::before').opacity).then((o) => check(+o > 0.9, 'la lueur est bien visible (dorée, derrière le personnage)', o));
  if (process.env.SHOTS) await m.page.screenshot({ path: path.join(__dirname, '..', 'out', 'conquete-telephones-lueur.png') });
  // Animations réduites : la lueur reste, sans battement.
  await m.page.emulateMedia({ reducedMotion: 'reduce' }); await W(200);
  const sansAnim = await m.at('B').locator('.cq-p.chef .cq-corps').evaluate((e) => getComputedStyle(e, '::before').animationName);
  await m.page.emulateMedia({ reducedMotion: 'no-preference' });
  check(sansAnim === 'none', 'animations réduites : la lueur ne bat pas', sansAnim);

  // Fin : Bob atteint 40 %. Titres : Alice la plus sournoise, Bob la plus grosse boucle, Chloé la plus longue traînée.
  await M(() => { const w = window.__h.s.world; w.e[0].coupes = 4; w.e[1].gainMax = Math.round(w.W * w.H * 0.06); w.e[2].trailMax = Math.ceil(w.W * 0.9); });
  await M(donner, [1, 0.4]);
  for (let k = 0; k < 30 && (await m.state()).phase !== 'end'; k++) await W(200);
  await W(400);
  const scores = await M(() => window.__h.room.players.map((p) => p.score));
  check((await m.state()).phase === 'end' && /Fin de la conquête/.test(await m.txt('A')) && /Fin de la conquête/.test(await m.txt('C')) && scores[1] === 3,
    'fin : podium sur tous les téléphones, 3 points pour Bob', scores);
  check(await m.page.locator('.mt:not(.hidden)').count() === 0 && !(await M(() => document.documentElement.classList.contains('manette-on'))), 'fin : la manette disparaît');
  {
    const carte = (v, id) => m.at(v).locator(`.titre-carte[data-titre="${id}"]`).innerText().catch(() => '');
    const [sA, sB, rA, rB, cA] = [await carte('A', 'sournois'), await carte('B', 'sournois'), await carte('A', 'boucle'), await carte('B', 'boucle'), await carte('A', 'cassecou')];
    check(/Le plus sournois\s+Toi\s+4 traînées coupées/.test(sA) && /Le plus sournois\s+Alice/.test(sB), 'fin : « Le plus sournois » est « Toi » chez Alice et Alice chez Bob', [sA, sB]);
    check(/Roi de la boucle\s+Bob/.test(rA) && /Roi de la boucle\s+Toi\s+6 %/.test(rB) && /Le casse-cou\s+Chloé/.test(cA), 'fin : Bob est le roi de la boucle, Chloé le casse-cou', [rA, rB, cA]);
    check(await m.at('A').locator('.titre-carte').count() === 3 && await m.at('A').locator('.titres').count() === 1, 'fin : trois cartes posées avec le podium');
  }
  check(!(await m.state()).log.length && !m.errors.length, 'téléphones : aucune erreur', [(await m.state()).log, m.errors]);
  await m.browser.close();
});
