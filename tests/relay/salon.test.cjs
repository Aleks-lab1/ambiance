// Le salon en ligne : la pièce où se promènent les personnages (js/perso-place.js, js/balade.js), par le faux relais.
// 3 téléphones (Alice l'hôte, Bob, Chloé), un 4e en animations réduites (David) et une télé (salon Online affiché) :
//  - chacun voit les personnages aux mêmes endroits au même moment (téléphones et télé) ; ils se promènent seuls ;
//  - Bob touche le sol : son personnage y va, chez tout le monde, et y reste ;
//  - Chloé touche le personnage d'Alice : il saute une fois chez tout le monde (et une seule fois chez Chloé) ;
//  - animations réduites : personne ne bouge ; décor (horloge à la vraie heure) ; la pièce tient dans l'écran ;
//  - le chef retire un joueur par le menu ⋯ (plus de ✕ sur les étiquettes).
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');

const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
const PL = '.lobby-players';

run(async () => {
  const { browser, phone, errors } = await relayWorld();
  const host = await phone(), bob = await phone(), chloe = await phone();
  const david = await phone({ reducedMotion: 'reduce' });
  const tv = await phone({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  await host.goto(URL); await W(host, 400);
  await host.evaluate(() => localStorage.setItem('ambiance:perso', '{"couleur":"ciel"}'));
  await host.locator('.mode-card', { hasText: 'Online' }).click(); await W(host, 400);
  await host.getByPlaceholder('Ton prénom').fill('Alice');
  await host.getByRole('button', { name: 'Créer le salon' }).click();
  await host.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await host.locator('.room-code').innerText()).trim();
  for (const [p, n] of [[bob, 'Bob'], [chloe, 'Chloé'], [david, 'David']]) {
    await p.goto(URL + '#/join/' + code);
    await p.locator('.modal').getByPlaceholder('Ton prénom').fill(n);
    await p.getByRole('button', { name: 'Rejoindre le salon' }).click();
  }
  await tv.goto(URL + '#/tv/' + code);
  await tv.waitForFunction(() => /David/.test(document.querySelector('.tv-bubbles')?.innerText || ''), null, { timeout: 45000 });
  for (const p of [host, bob, chloe, david]) await p.waitForFunction((sel) => document.querySelectorAll(sel + ' .pl-j').length === 4, PL, { timeout: 30000 });
  await W(host, 2500); // les nouveaux venus sont tombés, chacun a rejoint sa balade

  // ---- Décor et étiquettes ----
  check(await host.locator(`${PL}.pl .pl-mur .pl-fenetre`).count() === 1 && await host.locator(`${PL} .pl-portrait svg.perso`).count() === 1
    && await host.locator(`${PL} .pl-plante`).count() === 1 && await host.locator(`${PL} .pl-jeux`).count() === 1 && await host.locator(`${PL} .pl-tapis`).count() === 1,
  'décor : mur avec fenêtre et portrait, plante, pile de jeux, tapis');
  const aiguilles = await host.evaluate(() => {
    const d = new Date(), m = d.getMinutes();
    const r = (sel) => +(document.querySelector(sel)?.getAttribute('transform') || '').replace(/rotate\(([-\d.]+).*/, '$1');
    return { m: r('.lobby-players .pl-m'), voulu: m * 6 };
  });
  check(Math.abs(aiguilles.m - aiguilles.voulu) <= 6, 'décor : l\'horloge donne la vraie heure', aiguilles);
  check(await host.locator(`${PL} .pl-j`).count() === 4 && await tv.locator('.tv-bubbles .pl-j').count() === 4, 'les 4 joueurs sont dans la pièce, sur le téléphone et à la télé');
  check(await host.locator(`${PL} .kick`).count() === 0, 'plus de ✕ sur les étiquettes (le chef retire un joueur par le menu)');
  check(/Alice/.test(await host.locator(`${PL} .pl-j.moi`).innerText()) && /Bob/.test(await bob.locator(`${PL} .pl-j.moi`).innerText()) && await bob.locator(`${PL} .pl-j.moi .pb-toi`).count() === 1,
    'mon personnage : étiquette en couleur (et « toi » pour les lecteurs d\'écran)');
  check(await host.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'la pièce tient dans la largeur de l\'iPhone');
  check(await host.locator(`${PL}.pl-touche`).count() === 1 && await tv.locator('.tv-bubbles.pl-touche').count() === 0, 'téléphone : on peut toucher la pièce ; télé : on regarde seulement');

  // ---- Mêmes endroits partout ----
  const positions = (p, sel = PL) => p.evaluate((sel) => document.querySelector(sel).__place.positions(), sel);
  const noms = await host.evaluate(() => Object.fromEntries([...document.querySelectorAll('.lobby-players .pl-j')].map((e) => [e.innerText.replace(/\s+/g, ' ').replace(/ ?toi$/i, '').trim().replace(/^\S+ /, ''), e.dataset.pid])));
  const compare = async () => {
    const vus = [await positions(host), await positions(bob), await positions(chloe), await positions(tv, '.tv-bubbles')];
    let pire = 0;
    for (const pid of Object.values(noms)) {
      for (const v of vus.slice(1)) {
        const a = vus[0].pos[pid], b = v.pos[pid];
        if (!a || !b) return Infinity;
        const dt = Math.abs(v.t - vus[0].t) / 1000;
        pire = Math.max(pire, Math.hypot(a.x - b.x, (a.y - b.y) * 0.45) - 0.4 * dt);
      }
    }
    return pire;
  };
  const ecart = await compare();
  check(ecart < 0.04, 'chacun est au même endroit sur tous les téléphones et à la télé', ecart.toFixed(3));
  // Ils se promènent tout seuls.
  // Une étape sur trois environ, un personnage reste sur place (jamais deux de suite) : si trop peu ont bougé en 7 s,
  // on regarde encore pendant une étape (sinon le test échouait de temps en temps, par hasard).
  const avant = await positions(host);
  let bouges = [];
  for (let essai = 0; essai < 2 && bouges.length < 2; essai++) {
    await W(host, 7000);
    const apres = await positions(host);
    bouges = Object.keys(avant.pos).filter((pid) => Math.hypot(avant.pos[pid].x - apres.pos[pid].x, avant.pos[pid].y - apres.pos[pid].y) > 0.02);
  }
  check(bouges.length >= 2, 'les personnages se promènent tout seuls', bouges.length);
  // Animations réduites (David) : personne ne bouge.
  const d1 = await positions(david); await W(david, 2500); const d2 = await positions(david);
  check(Object.keys(d1.pos).every((pid) => d1.pos[pid].x === d2.pos[pid].x && d1.pos[pid].y === d2.pos[pid].y), 'animations réduites : les personnages restent à leur place');

  // ---- Bob touche le sol : il y va, chez tout le monde ----
  const box = await bob.locator(PL).boundingBox();
  await bob.locator(PL).click({ position: { x: box.width * 0.92, y: box.height * 0.86 } });
  check(await bob.locator(`${PL} .pl-rond`).count() === 1, 'Bob touche le sol : un petit rond là où il a touché');
  await W(bob, 300);
  check((await positions(bob)).pos[noms.Bob].marche, 'Bob : son personnage se met en marche tout de suite');
  await W(bob, 5500);
  const ici = [await positions(host), await positions(bob), await positions(tv, '.tv-bubbles')].map((v) => v.pos[noms.Bob]);
  check(ici.every((q) => q.x > 0.8 && q.y > 0.75), 'Bob est arrivé en bas à droite, sur tous les écrans', ici);
  check(Math.max(...ici.map((q) => Math.abs(q.x - ici[0].x) + Math.abs(q.y - ici[0].y))) < 0.01, 'Bob est exactement au même endroit partout');
  await W(bob, 3000);
  const encore = (await positions(host)).pos[noms.Bob];
  check(Math.abs(encore.x - ici[0].x) < 1e-6 && Math.abs(encore.y - ici[0].y) < 1e-6, 'Bob reste là où il est allé');
  // David (animations réduites) le voit aussi à cet endroit.
  const chezDavid = (await positions(david)).pos[noms.Bob];
  check(Math.abs(chezDavid.x - ici[0].x) < 0.01 && Math.abs(chezDavid.y - ici[0].y) < 0.01, 'animations réduites : Bob apparaît là où il est allé');

  // ---- Chloé touche le personnage d'Alice : il saute, une fois, partout ----
  const joies = (p, sel = PL) => p.evaluate(({ sel, pid }) => +(document.querySelector(`${sel} .pl-j[data-pid="${pid}"] svg.perso`).dataset.joie || 0), { sel, pid: noms.Alice });
  const j0 = [await joies(host), await joies(bob), await joies(chloe), await joies(tv, '.tv-bubbles')];
  const alice = chloe.locator(`${PL} .pl-j[data-pid="${noms.Alice}"] .pl-nom`);
  await alice.click();
  await W(chloe, 1500);
  const j1 = [await joies(host), await joies(bob), await joies(chloe), await joies(tv, '.tv-bubbles')];
  check(j1.every((n, i) => n === j0[i] + 1), 'Chloé touche Alice : Alice saute une fois chez tout le monde (et une seule fois chez Chloé)', { j0, j1 });

  // ---- Le chef retire Chloé par le menu ⋯ ----
  await host.locator('.icon-btn[aria-label="Menu de la partie"]').click(); await W(host, 300);
  if (process.env.SHOTS) await host.screenshot({ path: 'out/menu-retirer.png' });
  check(await host.locator('.modal .btn-retirer').count() === 3, 'menu du chef : « Retirer » à côté de chaque autre joueur');
  await host.getByRole('button', { name: 'Retirer Chloé' }).click(); await W(host, 300);
  await host.locator('.modal .btn', { hasText: 'Retirer' }).click();
  await W(host, 1500);
  check(await host.locator(`${PL} .pl-j`).count() === 3 && !/Chloé/.test(await tv.locator('.tv-bubbles').innerText()), 'le chef retire Chloé par le menu : elle quitte la pièce (téléphones et télé)');
  check(/retiré/.test(await chloe.locator('body').innerText()), 'Chloé : « L\'hôte t\'a retiré de la partie »');
  await bob.locator('.icon-btn[aria-label="Menu de la partie"]').click(); await W(bob, 300);
  check(await bob.locator('.modal .btn-retirer').count() === 0, 'les autres joueurs n\'ont pas « Retirer »');
  await bob.locator('.modal .btn', { hasText: 'Fermer' }).click();

  const vraies = errors.filter((e) => !/PeerJS|Failed to load resource|ERR_|peerjs/i.test(e));
  check(vraies.length === 0, 'aucune erreur dans les pages', vraies);
  await browser.close();
});
