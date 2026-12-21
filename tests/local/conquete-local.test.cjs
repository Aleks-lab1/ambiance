// Paper.io (La conquête) en Local : seul sur le téléphone, contre des robots (js/games/conquete.js).
//  - le jeu est dans la feuille Local de l'accueil, sa fiche propose « Jouer » et les autres façons de jouer (en ligne, TV Mode) ;
//  - écran de réglages : prénom, 4 robots « Difficile » par défaut, bandeau « Créer une partie », règles repliées ;
//  - la partie tourne sans réseau : compte à rebours, manette plein écran, carte, mon personnage répond aux flèches,
//    les robots bougent ; le menu ⋯ demande confirmation ; fin : podium, statistiques comptées, « Rejouer » ;
//  - « Aucun » robot : on est seul sur la carte.
const { open } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

run(async () => {
  const { browser, page, errors } = await open('');
  await page.evaluate(() => localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob'])));
  await page.evaluate(() => localStorage.setItem('ambiance:installDismissed', 'true')); await page.reload(); await W(900);
  const partie = () => page.evaluate(() => {
    const m = document.querySelector('.cq-manette');
    const p = m && m.parentElement.__partie ? m.parentElement.__partie() : null;
    if (!p) return null;
    const w = p.s.world;
    return { phase: p.s.phase, gid: p.s.gid, t: w.t, n: w.e.length, bots: w.e.filter((e) => e.bot).length, but: w.but, niveau: w.niveau,
      e: w.e.map((e) => ({ pid: e.pid, nom: e.nom, bot: !!e.bot, x: e.x, y: e.y, vivant: e.vivant })), nom: p.room.players[0].name };
  });
  const attendre = async (cond, ms = 20000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { const p = await partie(); if (p && cond(p)) return p; await W(150); }
    return partie();
  };

  // ---- L'accueil, feuille Local : Paper.io y est, avec sa fiche ----
  await page.goto('http://app.test/#/local'); await W(1500);
  const F = page.locator('.nv-feuille[data-m=local]');
  await F.locator('.nv-grille').click(); await W(700);
  check(await F.locator('.nv-tuile[data-id="conquete"]').count() === 1, 'Local : la tuile Paper.io est dans la feuille Local');
  await F.locator('.nv-tuile[data-id="conquete"]').scrollIntoViewIfNeeded();
  await F.locator('.nv-tuile[data-id="conquete"]').click(); await W(1200);
  check(await page.locator('.nv-fiche .loc-play').count() === 1 && /Paper\.io/.test(await page.locator('.nv-fiche').innerText()), 'Local : sa fiche propose « Jouer »');
  check((await page.locator('.nv-autres button').allInnerTexts()).join() === 'Chacun son téléphone,Sur la télé', 'Local : et les autres façons de jouer (en ligne, TV Mode)');
  await page.locator('.nv-fiche .loc-play').click(); await W(1500);
  check(/#\/conquete$/.test(page.url()), 'Jouer : l\'écran du jeu #/conquete', page.url());

  // ---- Réglages ----
  const ecran = async () => (await page.locator('.screen').innerText()).replace(/\n+/g, ' | ');
  check(await page.getByRole('button', { name: /Créer une partie/ }).count() === 1 && await page.getByRole('button', { name: /Jouer$/ }).count() === 1, 'réglages : « Créer une partie » (en ligne) et « Jouer »');
  const info = await page.evaluate(() => {
    const vis = (el) => el.getClientRects().length > 0;
    return { btn: [...document.querySelectorAll('.rules-info-btn')].filter(vis).length, open: [...document.querySelectorAll('.panel.rules')].filter(vis).length };
  });
  check(info.btn === 1 && !info.open, 'réglages : un seul bouton « Info », règles cachées', info);
  const surLeBouton = (txt) => page.locator('.field', { hasText: txt }).locator('.seg .on, button.on, [aria-pressed="true"]').first().innerText();
  check(/4/.test(await surLeBouton('Bots')), 'réglages : 4 robots au départ', await surLeBouton('Bots'));
  check(/Difficile/.test(await surLeBouton('Niveau')), 'réglages : niveau « Difficile » au départ', await surLeBouton('Niveau'));
  const nom = page.getByPlaceholder('Ton prénom');
  await nom.fill('Zoé');
  await page.getByRole('button', { name: /Jouer$/ }).click(); await W(600);

  // ---- La partie, sans réseau ----
  check(await page.locator('.cq-manette').count() === 1 && await page.locator('.cq-vue canvas').count() >= 1, 'partie : manette plein écran et carte dessinée derrière');
  let p = await partie();
  check(p && p.phase === 'ready' && p.n === 5 && p.bots === 4 && p.nom === 'Zoé' && p.niveau === 'difficile', 'partie : compte à rebours, moi (Zoé) + 4 robots « difficile »', p && { phase: p.phase, n: p.n, bots: p.bots, nom: p.nom, niveau: p.niveau });
  p = await attendre((q) => q.phase === 'jeu');
  check(p && p.phase === 'jeu', 'partie : « Partez ! » après le compte à rebours', p && p.phase);
  const loc = await page.evaluate(() => document.querySelector('.cq-vue').__conquete());
  check(loc.local === true && loc.carte && loc.carte.cache, 'carte : je lis ma partie directement (aucun réseau)', loc.local);
  const avant = await partie();
  await page.keyboard.down('ArrowRight'); await W(1600); await page.keyboard.up('ArrowRight');
  const apres = await partie();
  const moi0 = avant.e.find((e) => e.pid === 'p0'), moi1 = apres.e.find((e) => e.pid === 'p0');
  check(Math.hypot(moi1.x - moi0.x, moi1.y - moi0.y) > 2 && moi1.x > moi0.x, 'les flèches font avancer mon personnage', { de: [moi0.x, moi0.y], a: [moi1.x, moi1.y] });
  const bot0 = avant.e.filter((e) => e.bot), bot1 = apres.e.filter((e) => e.bot);
  check(bot0.some((b, i) => Math.hypot(b.x - bot1[i].x, b.y - bot1[i].y) > 1), 'les robots bougent');
  check(await page.locator('.cq-top li').count() >= 3 && /%/.test(await page.locator('.mt-chip').innerText()), 'classement en haut et pastille avec ma part de la carte');

  // ---- Le menu ⋯ de la manette demande confirmation ----
  await page.locator('.mt-menu').click(); await W(300);
  check(await page.getByText('Quitter la partie en cours ?').count() >= 1, 'menu ⋯ pendant la partie : « Quitter la partie en cours ? »');
  await page.getByRole('button', { name: 'Annuler' }).click(); await W(300);
  check((await partie()).phase === 'jeu', 'Annuler : la partie continue');

  // ---- Fin : on abaisse le but, le premier à 0,5 % gagne ----
  const gid0 = (await partie()).gid;
  await page.evaluate(() => { document.querySelector('.cq-manette').parentElement.__partie().s.world.but = 0.5; });
  p = await attendre((q) => q.phase === 'end', 15000);
  check(p && p.phase === 'end', 'fin : un joueur atteint le but, la partie se termine', p && p.phase);
  await page.waitForSelector('.pod, .podium', { timeout: 8000 }).catch(() => {});
  check(/Fin de la conquête/.test(await ecran()) && await page.locator('.podium, .pod').count() >= 1, 'fin : « Fin de la conquête ! » et le podium');
  const stats = await page.evaluate(() => { try { return JSON.parse(localStorage.getItem('ambiance:stats:conquete')); } catch { return null; } });
  check(stats && stats.parties === 1, 'statistiques : la partie est comptée (une fois, gardée dans le téléphone)', stats && stats.parties);
  check(await page.getByRole('button', { name: /Rejouer/ }).count() === 1 && await page.getByRole('button', { name: /Réglages/ }).count() === 1, 'fin : « Rejouer » et « Réglages »');
  await page.getByRole('button', { name: /Rejouer/ }).click(); await W(700);
  p = await partie();
  check(p && p.gid !== gid0 && p.phase === 'ready' && p.n === 5, 'Rejouer : une nouvelle partie, même réglage', p && { gid: p.gid, phase: p.phase, n: p.n });

  // ---- Quitter pour de bon ----
  await page.locator('.mt-menu').click(); await W(300);
  await page.getByRole('button', { name: 'Quitter', exact: true }).click(); await W(500);
  check(await page.getByRole('button', { name: /Jouer$/ }).count() === 1 && !(await partie()), 'Quitter : retour aux réglages, plus de partie qui tourne');

  // ---- Sans robot : seul sur la carte ----
  await page.locator('.field', { hasText: 'personnages de l\'ordinateur' }).locator('button', { hasText: /^Aucun$/ }).click(); await W(200);
  const sauve = await page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:conquete') || 'null'));
  check(sauve && sauve.bots === 0, 'réglage « Aucun » robot gardé dans le téléphone', sauve);
  await page.getByRole('button', { name: /Jouer$/ }).click(); await W(600);
  p = await partie();
  check(p && p.n === 1 && p.bots === 0, 'sans robot : un seul personnage sur la carte', p && { n: p.n, bots: p.bots });
  p = await attendre((q) => q.phase === 'jeu');
  check(p && p.phase === 'jeu', 'sans robot : la partie démarre aussi');

  check(!errors.filter((e) => !/PeerJS|turn|Failed to load resource/i.test(e)).length, 'aucune erreur JS', errors.slice(0, 4));
  await browser.close();
});
