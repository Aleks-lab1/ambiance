// Modifier son prénom et son personnage depuis le salon (js/online/profil.js, action `lobby:profil` de room.js), par le faux relais.
// Alice (chef), Bob, une télé (salon Online affiché) :
//  - le bouton « Mon personnage et mon prénom » ouvre l'écran « Ton personnage » PAR-DESSUS le salon (on ne le quitte pas) ;
//  - Bob change de prénom, de couleur et met une casquette : chez Alice, chez lui et à la télé, à la fermeture ;
//  - un prénom déjà pris devient « Robert 2 » ; un prénom effacé = on garde celui du salon ; Échap / ← ferment sans rien casser ;
//  - la partie commence pendant que l'écran est ouvert : il se ferme, le personnage suit, le prénom ne change pas.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const salon = require('../lib/salon.cjs');

const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
const PL = '.lobby-players';
const VOILE = '.pe-voile .pe-ecran';

run(async () => {
  const { browser, phone, errors } = await relayWorld();
  const host = await phone(), bob = await phone();
  const tv = await phone({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  await host.goto(URL); await W(host, 400);
  await host.locator('.mode-card', { hasText: 'Online' }).click(); await W(host, 400);
  await host.getByPlaceholder('Ton prénom').fill('Alice');
  await host.getByRole('button', { name: 'Créer le salon' }).click();
  await host.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await host.locator('.room-code').innerText()).trim();
  await bob.goto(URL + '#/join/' + code);
  await bob.locator('.modal').getByPlaceholder('Ton prénom').fill('Bob');
  await bob.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await tv.goto(URL + '#/tv/' + code);
  await tv.waitForFunction(() => /Bob/.test(document.querySelector('.tv-bubbles')?.innerText || ''), null, { timeout: 45000 });
  for (const p of [host, bob]) await p.waitForFunction((sel) => document.querySelectorAll(sel + ' .pl-j').length === 2, PL, { timeout: 30000 });
  await W(host, 1500);

  // Prénoms et couleurs, comme les voit chaque écran.
  const vus = (p, sel) => p.evaluate((sel) => Object.fromEntries([...document.querySelectorAll(sel + ' .pl-j')].map((e) => [
    e.innerText.replace(/\s+/g, ' ').replace(/ ?toi$/i, '').trim().replace(/^\S\s/, '').replace(/^👑 /, ''),
    { couleur: e.querySelector('.perso-couleur')?.getAttribute('fill'), casquette: !!e.querySelector('[data-piece="tete:casquette"]') }])), sel);
  const nomsDe = async (p, sel = PL) => Object.keys(await vus(p, sel)).sort();

  // ---- Le bouton, et l'écran par-dessus le salon ----
  check(await host.getByRole('button', { name: 'Mon personnage et mon prénom' }).count() === 1 && await bob.getByRole('button', { name: 'Mon personnage et mon prénom' }).count() === 1,
    'le salon a un bouton « Mon personnage et mon prénom » (chef et joueur)');
  check(await tv.getByRole('button', { name: /Mon personnage/ }).count() === 0, 'pas de bouton à la télé');
  await bob.getByRole('button', { name: 'Mon personnage et mon prénom' }).click();
  await bob.waitForSelector(VOILE, { timeout: 15000 });
  await W(bob, 500);
  check(await bob.locator(`${VOILE} .pe-champ`).inputValue() === 'Bob', 'l\'écran s\'ouvre avec mon prénom du salon');
  check(await bob.evaluate(() => /#\/join\//.test(location.hash)) && await bob.locator('.room-code, .lobby-players').count() > 0, 'on n\'a pas quitté le salon (même adresse, salon toujours là derrière)');
  const boite = await bob.locator('.pe-voile').boundingBox();
  const vp = bob.viewportSize();
  check(boite && Math.abs(boite.width - vp.width) < 2 && Math.abs(boite.height - vp.height) < 2, 'la couche couvre tout l\'écran', boite);
  check(await bob.evaluate(() => { const e = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !!(e && e.closest('.pe-voile')); }), 'le salon n\'est plus touchable derrière l\'écran');
  check(await bob.evaluate(() => { const s = document.querySelector('.pe-voile .pe-ecran'); return s.scrollHeight <= s.clientHeight + 2; }), 'l\'écran du personnage tient dans la hauteur du téléphone');
  await bob.screenshot({ path: __dirname + '/../out/profil-ouvert.png' }).catch(() => {});

  // ---- Bob change de prénom, de couleur, et met une casquette ----
  await bob.locator(`${VOILE} .pe-champ`).fill('Robert');
  await bob.locator(`${VOILE} .pe-coul[data-couleur="rose"]`).click(); await W(bob, 200);
  await bob.locator(`${VOILE} .pe-onglet[data-onglet="tete"]`).click(); await W(bob, 400);
  await bob.locator(`${VOILE} .pe-piece[data-piece="casquette"]`).click(); await W(bob, 300);
  check(await bob.evaluate(() => JSON.parse(localStorage.getItem('ambiance:perso') || '{}').couleur) === 'rose', 'le choix est gardé dans le téléphone (comme sur l\'accueil)');
  await bob.getByRole('button', { name: 'C\'est moi !' }).click();
  await bob.waitForFunction(() => !document.querySelector('.pe-voile'), null, { timeout: 5000 });
  check(await bob.evaluate(() => !document.documentElement.classList.contains('pe-lock')), 'écran refermé : le salon redéfile');
  await host.waitForFunction(() => /Bob s'appelle maintenant Robert/.test(document.getElementById('toasts')?.innerText || ''), null, { timeout: 8000 })
    .then(() => check(true, 'Alice est prévenue : « Bob s\'appelle maintenant Robert »'), () => check(false, 'Alice est prévenue : « Bob s\'appelle maintenant Robert »'));
  await W(bob, 1500);
  const attendu = ['Alice', 'Robert'];
  for (const [nom, p, sel] of [['Alice', host, PL], ['Bob', bob, PL], ['télé', tv, '.tv-bubbles']]) {
    const n = await nomsDe(p, sel);
    check(JSON.stringify(n) === JSON.stringify(attendu), `${nom} voit « Robert » à la place de « Bob »`, n);
  }
  for (const [nom, p, sel] of [['Alice', host, PL], ['Bob', bob, PL], ['télé', tv, '.tv-bubbles']]) {
    const v = (await vus(p, sel)).Robert || {};
    check(v.couleur === '#ff70b6' && v.casquette, `${nom} voit le personnage de Robert rose avec sa casquette`, v);
  }
  const alice = (await vus(tv, '.tv-bubbles')).Alice;
  check(alice && alice.couleur !== '#ff70b6' && !alice.casquette, 'le personnage d\'Alice n\'a pas bougé');

  // ---- Un effet cosmétique choisi au salon (lot 3.5, onglet « Effets ») arrive chez le chef, nettoyé ----
  await bob.evaluate(() => localStorage.setItem('ambiance:stats:conquete', JSON.stringify({ parties: 1, victoires: 1, morts: 0, vieTotale: 0, vieMax: 0, mesureTotale: 40, mesureMax: 40, causes: {}, modes: {} })));
  await bob.getByRole('button', { name: 'Mon personnage et mon prénom' }).click();
  await bob.waitForSelector(VOILE, { timeout: 15000 }); await W(bob, 400);
  await bob.locator(`${VOILE} .pe-onglet[data-onglet="effets"]`).click(); await W(bob, 400);
  check(await bob.locator(`${VOILE} .pe-effet[data-jeu="conquete"][data-effet="aura"]`).getAttribute('data-etat') === 'libre'
    && await bob.locator(`${VOILE} .pe-effet[data-jeu="slither"][data-effet="or"]`).getAttribute('data-etat') === 'verrou', 'Effets au salon : l\'aura (1 victoire) est débloquée, le contour doré encore verrouillé');
  await bob.locator(`${VOILE} .pe-effet[data-jeu="conquete"][data-effet="aura"]`).click(); await W(bob, 300);
  await bob.getByRole('button', { name: 'C\'est moi !' }).click();
  await bob.waitForFunction(() => !document.querySelector('.pe-voile'), null, { timeout: 5000 });
  await host.waitForFunction(() => {
    const sv = JSON.parse(localStorage.getItem('ambiance:host-save') || 'null');
    return !!sv && sv.room.players.some((p) => p.name === 'Robert' && p.perso && p.perso.effets && p.perso.effets.conquete === 'aura');
  }, null, { timeout: 12000 }).then(() => check(true, 'l\'effet choisi par Bob au salon arrive chez le chef (dans son personnage)'), () => check(false, 'l\'effet choisi par Bob au salon arrive chez le chef'));
  const persoAlice = await host.evaluate(() => JSON.parse(localStorage.getItem('ambiance:host-save')).room.players.find((p) => p.name === 'Alice').perso);
  check(!persoAlice.effets && (await vus(tv, '.tv-bubbles')).Robert.casquette, 'Alice n\'a pas d\'effet, et la casquette de Robert est toujours là');

  // ---- Prénom déjà pris : « Robert 2 » ; le salon fait foi ----
  await host.getByRole('button', { name: 'Mon personnage et mon prénom' }).click();
  await host.waitForSelector(VOILE, { timeout: 15000 }); await W(host, 400);
  await host.locator(`${VOILE} .pe-champ`).fill('robert');
  await host.getByRole('button', { name: 'C\'est moi !' }).click();
  await W(host, 1500);
  const n2 = await nomsDe(bob);
  check(JSON.stringify(n2) === JSON.stringify(['Robert', 'robert 2']), 'un prénom déjà pris (même avec une autre casse) devient « … 2 »', n2);

  // ---- Prénom effacé : on garde celui du salon ; Échap ferme ----
  await bob.getByRole('button', { name: 'Mon personnage et mon prénom' }).click();
  await bob.waitForSelector(VOILE, { timeout: 15000 }); await W(bob, 400);
  await bob.locator(`${VOILE} .pe-champ`).fill('');
  await bob.keyboard.press('Escape');
  await bob.waitForFunction(() => !document.querySelector('.pe-voile'), null, { timeout: 5000 });
  await W(bob, 1200);
  check(JSON.stringify(await nomsDe(host)) === JSON.stringify(['Robert', 'robert 2']), 'prénom effacé puis Échap : le prénom ne change pas chez les autres');
  check(await bob.evaluate(() => JSON.parse(localStorage.getItem('ambiance:name') || '""')) === 'Robert', 'prénom effacé : celui du téléphone redevient celui du salon (Robert)');
  check(await bob.evaluate(() => /#\/join\//.test(location.hash)) && await bob.locator(PL).count() === 1, 'Échap : on est toujours dans le salon');

  // ---- ← ferme aussi ; la touche Retour du téléphone ferme l'écran sans quitter le salon ----
  await bob.getByRole('button', { name: 'Mon personnage et mon prénom' }).click();
  await bob.waitForSelector(VOILE, { timeout: 15000 }); await W(bob, 400);
  await bob.goBack(); await W(bob, 800);
  check(await bob.locator('.pe-voile').count() === 0 && await bob.locator(PL).count() === 1 && await bob.evaluate(() => /#\/join\//.test(location.hash)), 'touche Retour : l\'écran se ferme, le salon reste');
  await bob.getByRole('button', { name: 'Mon personnage et mon prénom' }).click();
  await bob.waitForSelector(VOILE, { timeout: 15000 }); await W(bob, 400);
  await bob.locator(`${VOILE} .topbar .icon-btn[aria-label="Retour"]`).click();
  await bob.waitForFunction(() => !document.querySelector('.pe-voile'), null, { timeout: 5000 });
  check(await bob.locator(PL).count() === 1, '← de l\'écran : retour au salon');

  // ---- La partie commence pendant que l'écran est ouvert ----
  await bob.getByRole('button', { name: 'Mon personnage et mon prénom' }).click();
  await bob.waitForSelector(VOILE, { timeout: 15000 }); await W(bob, 400);
  await bob.locator(`${VOILE} .pe-champ`).fill('Zoé');
  await bob.locator(`${VOILE} .pe-coul[data-couleur="vert"]`).click(); await W(bob, 200);
  await salon.lancer(host, 'Pendu');
  await bob.waitForFunction(() => !document.querySelector('.pe-voile'), null, { timeout: 15000 });
  await W(bob, 1500);
  check(await bob.locator('.pe-voile').count() === 0 && await bob.evaluate(() => !document.documentElement.classList.contains('pe-lock')), 'la partie commence : l\'écran du personnage se ferme');
  check(!/Zoé/.test(await host.locator('body').innerText()) && !/Zoé/.test(await bob.locator('body').innerText()), 'en cours de partie, le prénom ne change plus (« Zoé » n\'apparaît nulle part)');
  const couleurBob = await bob.evaluate(() => document.querySelector('.moi-tete svg.perso .perso-couleur')?.getAttribute('fill'));
  check(couleurBob === '#5fce4b', 'en cours de partie, le personnage, lui, suit (ma tête dans la barre est verte)', couleurBob);

  const vraies = errors.filter((e) => !/PeerJS|Failed to load resource|ERR_|peerjs/i.test(e));
  check(vraies.length === 0, 'aucune erreur dans les pages', vraies);
  await browser.close();
});
