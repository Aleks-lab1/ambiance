// Diep.io (TV Mode split-screen, Online sans télé + HUD stats auto-repliable/agrandissable, Local solo vrai menu Diep.io)
const { tvSim } = require('../lib/tv-sim.cjs');
const { mp } = require('../lib/mp.cjs');
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));

run(async () => {
  // ---------- 1. TV Mode (3 joueurs -> split-screen 2×2 avec 4e case vue globale) ----------
  const t = await tvSim();
  await t.load('/js/online/diep.js', 'diepOnline', { mode: 'ffa', bots: 6 }, 3);
  await W(500);
  const tvInfo = await t.get(() => ({
    tanks: window.__tv.s.world.tanks.length,
    W: window.__tv.s.world.W,
    ok: document.querySelector('.dp-tv-carte').__diep(),
  }));
  check(tvInfo.tanks === 9 && tvInfo.W >= 10000 && tvInfo.ok.tv && tvInfo.ok.hasWorld, 'TV Mode : grande arène + 3 joueurs + 6 bots en split-screen', tvInfo);
  check(await t.fits(), 'TV Mode : tout tient dans l\'écran télé');
  await t.act('B', { type: 'c', x: 1, y: 0, a: 0.4, f: 1 });
  await W(250);
  await t.shot('diep-tv-jeu');

  // Chiffres forcés (lot 2.4, titres de fin) : un joueur tueur, un joueur fermier, un robot survivant, un robot kamikaze.
  await t.get(() => { const k = window.__tv.s.world.tanks; k[0].kills = 5; k[1].formes = 200; k[3].vieLongue = 600; k[4].morts = 6; });
  await t.act('A', { type: 'stop' });
  await W(350);
  check((await t.get(() => window.__tv.s.phase)) === 'end' && /Fin de FFA/.test(await t.txt()), 'TV Mode : fin de partie -> podium affiché');
  {
    const cartes = await t.page.locator('.titre-carte').allInnerTexts();
    const res = await t.page.evaluate(() => ({ viewport: [innerWidth, innerHeight], podium: !!document.querySelector('.tv-end-corps .tv-podium'),
      rects: [...document.querySelectorAll('.titre-carte')].map((c) => { const r = c.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; }) }));
    check(cartes.length === 4 && /Le sniper\s+.+\s+5 éliminations/.test(cartes[0]) && /Le fermier\s+.+\s+200 formes détruites/.test(cartes[1])
      && /Le survivant\s+.+\s+10 min 00 s sans mourir/.test(cartes[2]) && /Le kamikaze\s+.+\s+6 fois éliminé/.test(cartes[3]),
      'TV Mode : quatre cartes de titres (sniper, fermier, survivant, kamikaze) avec le chiffre', cartes);
    check(await t.page.locator('.titre-carte').nth(2).locator('.titre-qui svg').count() === 1 && await t.page.locator('.titre-carte').nth(0).locator('.titre-qui svg').count() === 0,
      'TV Mode : le robot gagne aussi un titre (icône robot devant son nom), pas le joueur');
    check(await t.page.locator('.titre-tete.pastille').count() === 4 && await t.page.locator('.titre-tete svg').count() === 0, 'TV Mode : pas de personnage dans Diep.io, une pastille avec l\'initiale', await t.page.locator('.titre-tete').count());
    check(res.podium && res.rects.every(([l, tp, r, b]) => l >= 0 && tp >= 0 && r <= res.viewport[0] && b <= res.viewport[1]), 'TV Mode : podium gardé, cartes entièrement dans l\'écran', res);
    await t.get(() => { document.querySelector('.titre-carte').__marque = 1; });
    await t.get(() => window.__tv.push()); await t.get(() => window.__tv.push());
    check(await t.get(() => document.querySelector('.titre-carte').__marque === 1) && await t.page.locator('.titre-carte').count() === 4, 'TV Mode : les cartes ne sont pas refaites par une mise à jour de plus');
    await t.shot('diep-tv-titres');
  }
  check(!(await t.state()).log.length && !t.errors.length, 'TV Mode : aucune erreur JS', [(await t.state()).log, t.errors]);
  await t.browser.close();

  // ---------- 2. Online sans télé : HUD Stats replié en "STATS" à 0 pt, agrandi + "+" quand pts > 0 ----------
  const m = await mp('/js/online/diep.js', 'diepOnline', { mode: 'domination', bots: 4, xp: 2 }, 2);
  const M = (fn, arg) => m.page.evaluate(fn, arg);
  await m.page.addStyleTag({ content: '#app > div { min-height: 100dvh; box-sizing: border-box; } .screen.game-screen { contain: layout; }' });
  await m.page.setViewportSize({ width: 1400, height: 700 });
  await W(600);
  const vA = await M(() => document.querySelector('#v-A .dp-arene').__diep());
  const vB = await M(() => document.querySelector('#v-B .dp-arene').__diep());
  check(vA.local && !vB.local && vB.dist, 'Online : Alice tourne en local, Bob reçoit la carte et le flux');
  check(await m.at('A').locator('.dp-stats-collapsed').isVisible() && !(await m.at('A').locator('.dp-stats').isVisible()),
    'HUD Stats : replié en petit bouton « STATS » quand 0 point disponible');

  // Lot 1.6 : « Visée » et « Stats auto » (coupées au départ sur ordinateur) ; l'hôte suit les boutons
  const optA = m.at('A').locator('.dp-opt-btn');
  check(await optA.count() === 2 && await optA.nth(0).getAttribute('aria-pressed') === 'false' && await optA.nth(1).getAttribute('aria-pressed') === 'false',
    'Réglages Visée et Stats auto présents, coupés par défaut sur ordinateur');
  await optA.nth(0).click(); await optA.nth(1).click();
  await W(1300);
  check(await optA.nth(0).getAttribute('aria-pressed') === 'true' && await M(() => { const a = window.__h.s.world.tanks.find((x) => x.pid === 'A'); return a.assist && a.autoStats; }),
    'l\'hôte connaît les réglages du joueur (visée assistée, stats auto)');
  // Stats auto : les points gagnés sont dépensés tout de suite, le panneau reste replié
  const auto = await M(async () => {
    const C = await import('/js/diep-core.js');
    const w = window.__h.s.world, a = w.tanks.find((x) => x.pid === 'A');
    C.gagnerXp(w, a, 2500);
    return { niv: a.niv, libres: C.pointsLibres(a), depenses: a.stats.reduce((x, y) => x + y, 0) };
  });
  await W(450);
  check(auto.niv >= 15 && auto.libres === 0 && auto.depenses >= 14 && !(await m.at('A').locator('.dp-stats.has-pts').isVisible()),
    'Stats auto : les points du niveau gagné sont répartis, panneau resté replié', auto);
  // On coupe « Stats auto » : les points restent à dépenser à la main
  await optA.nth(1).click();
  await W(1300);
  check(await optA.nth(1).getAttribute('aria-pressed') === 'false' && await M(() => !window.__h.s.world.tanks.find((x) => x.pid === 'A').autoStats),
    'Stats auto coupées : le bouton et l\'hôte suivent');
  await shot(m.page, 'diep-opts');
  // Lot 1.5 : l'écran tremble quand on élimine quelqu'un puis quand on est éliminé
  await M(() => {
    window.__sec = 0;
    const o = Element.prototype.animate;
    Element.prototype.animate = function (...a) { if (this.classList && this.classList.contains('dp-wrap')) window.__sec++; return o.apply(this, a); };
    window.__h.s.world.tanks.find((x) => x.pid === 'A').kills += 1;
  });
  await W(900);
  check(await M(() => window.__sec) >= 1, 'Diep.io : l\'écran tremble quand on élimine quelqu\'un');
  await M(() => { window.__sec = 0; const a = window.__h.s.world.tanks.find((x) => x.pid === 'A'); a.vivant = false; a.respawn = 4; });
  await W(900);
  check(await M(() => window.__sec) >= 1, 'Diep.io : l\'écran tremble quand on est éliminé');
  await M(() => { const a = window.__h.s.world.tanks.find((x) => x.pid === 'A'); a.vivant = true; a.respawn = 0; });
  await W(400);

  // Donner des niveaux à Alice -> le panneau stats s'agrandit, fonce, affiche x17 et les boutons "+" + cartes d'évolution !
  await M(() => {
    const a = window.__h.s.world.tanks.find((x) => x.pid === 'A');
    a.stats = [0, 0, 0, 0, 0, 0, 0, 0];
    a.xp = 4000; a.niv = 18;
  });
  await W(500);
  check(await m.at('A').locator('.dp-stats.has-pts').isVisible()
    && await m.at('A').locator('.dp-stat-plus').first().isVisible()
    && !(await m.at('A').locator('.dp-stats-collapsed').isVisible()),
    'HUD Stats : agrandi + plus foncé + boutons "+" visibles quand des points sont disponibles');
  check(await m.at('A').locator('.dp-evo-card').count() >= 4, 'cartes d\'évolution affichées au niveau 18');
  await m.at('A').locator('.dp-evo-card', { hasText: 'Twin' }).click();
  await W(450);
  check((await M(() => window.__h.s.world.tanks.find((x) => x.pid === 'A').tank)) === 'twin', 'clic sur la carte d\'évolution fait passer en Twin');

  // Noms des stats selon l'arme (21 décembre 2026) : « Vitesse balles » pour un Twin, « Vitesse drones » pour un Overseer, « Vitesse pièges » pour un Trapper.
  {
    const noms = () => m.at('A').locator('.dp-stat-n').evaluateAll((els) => els.map((e) => e.textContent));
    const classe = async (id) => { await M((t) => { window.__h.s.world.tanks.find((x) => x.pid === 'A').tank = t; }, id); await W(500); };
    let n = await noms();
    check(n.length === 8 && n[3] === 'Vitesse balles' && n[4] === 'Pénétration' && n[5] === 'Dégâts balles' && n[0] === 'Régén. vie' && n[7] === 'Vitesse',
      'Stats d\'un Twin : Vitesse balles / Pénétration / Dégâts balles', n);
    await classe('overseer'); n = await noms();
    check(n[3] === 'Vitesse drones' && n[4] === 'Santé drones' && n[5] === 'Dégâts drones' && n[6] === 'Cadence' && n[7] === 'Vitesse',
      'Stats d\'un Overseer : Vitesse drones / Santé drones / Dégâts drones (les autres noms ne changent pas)', n);
    await classe('trapper'); n = await noms();
    check(n[3] === 'Vitesse pièges' && n[4] === 'Santé pièges' && n[5] === 'Dégâts pièges', 'Stats d\'un Trapper : pièges', n);
    await classe('twin'); n = await noms();
    check(n[3] === 'Vitesse balles' && n[4] === 'Pénétration', 'retour à un Twin : les noms des balles reviennent', n);
  }

  // Statistiques locales (lot 2.6) : une vraie élimination d'Alice (bac à sable le temps d'un « suicide »), comptée une seule fois.
  await M(async () => {
    (await import('/js/stats-io.js')).effacerStats('diep');
    const C = await import('/js/diep-core.js'), w = window.__h.s.world;
    const a = w.tanks.find((x) => x.pid === 'A'), mode = w.mode;
    a.invinc = 0; a.vivant = true; w.mode = 'sandbox'; C.actionSandbox(w, a, 'suicide'); w.mode = mode;
  });
  await W(700);
  await M(() => window.__h.push && window.__h.push()); await M(() => window.__h.push && window.__h.push());
  const stDp = await M(() => JSON.parse(localStorage.getItem('ambiance:stats:diep') || 'null'));
  check(stDp && stDp.morts === 1 && stDp.causes.polygone === 1 && stDp.mesureTotale >= 1 && stDp.parties === 0,
    'statistiques locales : l\'élimination d\'Alice (polygone) est comptée une seule fois, même après des mises à jour', stDp);
  await M(() => { const a = window.__h.s.world.tanks.find((x) => x.pid === 'A'); a.vivant = true; a.respawn = 0; a.hp = a.maxHp; });
  await W(300);
  // Chiffres forcés (lot 2.4) : Alice fermière, Bob sniper (pas de titre pour Alice en double), un robot survivant.
  await M(() => { const k = window.__h.s.world.tanks; const a = k.find((x) => x.pid === 'A'), b = k.find((x) => x.pid === 'B'), r = k.find((x) => x.bot); a.formes = 90; b.kills = 7; r.vieLongue = 400; });
  await m.at('A').locator('.dp-fin').click();
  await W(400);
  check((await m.state()).phase === 'end' && /Fin de Domination/.test(await m.txt('A')), 'Online : fin de partie et podium');
  {
    const st = await M(() => JSON.parse(localStorage.getItem('ambiance:stats:diep') || 'null'));
    check(st && st.parties === 1 && st.modes.domination === 1, 'statistiques locales : la partie terminée est comptée une seule fois, avec son mode', st);
  }
  {
    const carte = (v, id) => m.at(v).locator(`.titre-carte[data-titre="${id}"]`);
    const fA = await carte('A', 'fermier').innerText().catch(() => ''), fB = await carte('B', 'fermier').innerText().catch(() => '');
    const sA = await carte('A', 'sniper').innerText().catch(() => ''), sB = await carte('B', 'sniper').innerText().catch(() => '');
    check(/Le fermier\s+Toi\s+90 formes détruites/.test(fA) && /Le fermier\s+Alice\s+90 formes/.test(fB), 'Online : « Le fermier » est « Toi » chez Alice et « Alice » chez Bob', [fA, fB]);
    check(/Le sniper\s+Bob\s+7 éliminations/.test(sA) && /Le sniper\s+Toi\s+7 éliminations/.test(sB), 'Online : « Le sniper » est Bob chez Alice et « Toi » chez Bob', [sA, sB]);
    check(await carte('A', 'fermier').evaluate((e) => e.classList.contains('moi')) && !(await carte('A', 'sniper').evaluate((e) => e.classList.contains('moi'))), 'Online : ma carte est marquée, pas celle des autres');
    check(await m.at('A').locator('.titre-carte[data-titre="survivant"] .titre-qui svg').count() === 1, 'Online : le robot survivant a son titre avec l\'icône robot');
    check(await m.at('A').locator('.titres').count() === 1 && await m.at('A').locator('.card .podium, .card [class*="pod"]').count() > 0, 'Online : les cartes sont dans la carte de fin, avec le podium');
    await m.at('A').locator('.titre-carte').first().evaluate((e) => { e.__marque = 1; });
    await M(() => window.__h.push && window.__h.push());
    check(await m.at('A').locator('.titre-carte').first().evaluate((e) => e.__marque === 1), 'Online : les cartes ne sont pas refaites par une mise à jour de plus');
    check(!(await m.at('A').locator('.titre-nom').first().evaluate((e) => e.scrollWidth > e.clientWidth + 1)), 'Online : le titre tient dans sa pastille');
  }
  await m.browser.close();

  // ---------- 3. Local solo : vrai menu Diep.io + partie mobile paysage ----------
  const { browser, page, errors } = await open('#/diep', { viewport: { width: 844, height: 390 } });
  await W(550);
  check(await page.locator('.dp-menu-logo').isVisible()
    && await page.locator('.dp-mode-btn').count() === 10
    && await page.getByRole('button', { name: /Jouer en ligne/ }).isVisible(),
    'Local solo : vrai menu diep.io avec les 10 boutons de modes et bouton Jouer en ligne');
  await shot(page, 'diep-menu');
  await page.locator('.dp-menu-go').click();
  await W(500);
  // (le char peut toucher un carré dès le départ et gagner un niveau : alors le panneau de stats est déjà ouvert)
  check(await page.locator('.dp-fin').isVisible()
    && (await page.locator('.dp-stats-collapsed').isVisible() || await page.locator('.dp-stats.has-pts').isVisible())
    && await page.locator('.dp-zone-l').isVisible()
    && await page.locator('.dp-zone-r').isVisible(),
    'Local solo mobile : arène lancée avec double-stick et bouton STATS replié');
  const optsTel = page.locator('.dp-opt-btn');
  check(await optsTel.count() === 2 && await optsTel.nth(0).getAttribute('aria-pressed') === 'true' && await optsTel.nth(1).getAttribute('aria-pressed') === 'true',
    'Local solo mobile : Visée et Stats auto activées par défaut sur téléphone');
  await shot(page, 'diep-local');
  await page.locator('.dp-fin').click();
  await W(450);
  check(/Fin de/.test(await page.locator('.screen').innerText()), 'Local solo : fin de partie et podium');
  check(!errors.length, 'Local solo : aucune erreur JS', errors);
  await browser.close();
});
