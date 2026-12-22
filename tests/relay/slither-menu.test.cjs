// Menu Slither.io dans le salon en ligne (js/slither-menu.js, ouvert par room.js à la place de la fiche du jeu),
// par le faux relais : 2 téléphones.
//  - le chef touche Slither.io : menu plein écran (titre en ketchup, bots en fond, sa saucisse), « Lancer » + Options ;
//  - Bob y vote, le chef voit « Demandé par » ; Bob retire son vote ; ← referme le menu ;
//  - Retour juste après avoir touché la case (menu encore en chargement) : rien ne s'ouvre, on reste au salon ;
//  - le chef lance : le menu disparaît, la partie commence chez les deux.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');

const URL = 'https://app.test/';
const W = (p, ms) => p.waitForTimeout(ms);
const tuile = (p) => p.locator('.sal-jeux .sal-carte', { hasText: 'Slither.io' }).first();

run(async () => {
  const { browser, phone, errors } = await relayWorld();
  const host = await phone(), bob = await phone();
  await host.goto(URL); await W(host, 400);
  await host.locator('.mode-card', { hasText: 'Online' }).click(); await W(host, 300);
  await host.getByPlaceholder('Ton prénom').fill('Alice');
  await host.getByRole('button', { name: 'Créer le salon' }).click();
  await host.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await host.locator('.room-code').innerText()).trim();
  await bob.goto(URL + '#/join/' + code);
  await bob.locator('.modal').getByPlaceholder('Ton prénom').fill('Bob');
  await bob.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await host.waitForFunction(() => /Bob/.test(document.querySelector('.lobby-players')?.innerText || ''), null, { timeout: 30000 });
  await W(host, 1800); // le grand QR se replie

  // ---- Le chef ouvre Slither.io ----
  await tuile(host).click();
  await host.waitForSelector('.sl-menu .slk', { timeout: 10000 });
  await W(host, 600);
  const m = await host.evaluate(() => ({
    gouttes: document.querySelectorAll('.sl-menu .slk-goutte').length,
    fond: document.querySelectorAll('.sl-menu-bg .sl-h').length,
    perso: !!document.querySelector('.sl-menu-heros svg.perso'),
    fiche: !!document.querySelector('.loc-fiche'),
    boutons: [...document.querySelectorAll('.sl-menu button')].map((b) => b.innerText.trim()),
  }));
  check(m.gouttes === 5 && m.fond >= 9 && m.perso && !m.fiche, 'chef : le menu Slither.io remplace la fiche (ketchup, bots en fond, sa saucisse)', m);
  if (process.env.SHOTS) await host.screenshot({ path: require('path').join(__dirname, '..', 'out', 'slither-menu-salon.png') });
  check(m.boutons.includes('Lancer Slither.io') && m.boutons.includes('Options') && m.boutons.includes('Info'), 'chef : « Lancer Slither.io », « Options » et « Info »', m.boutons);
  await host.locator('.sl-menu').getByRole('button', { name: 'Options' }).click();
  await W(host, 300);
  check(/Bots sur la nappe/.test(await host.locator('.modal').innerText()), 'chef : Options = réglages du jeu');
  check(/Niveau des bots/.test(await host.locator('.modal').innerText()) && await host.locator('.modal [role=radio][aria-checked=true]', { hasText: 'Difficile' }).count() === 1,
    'chef : « Niveau des bots » proposé, Difficile coché par défaut');
  await host.locator('.modal').getByRole('radio', { name: 'Expert', exact: true }).click();
  await W(host, 200);
  check(await host.locator('.modal [role=radio][aria-checked=true]', { hasText: 'Expert' }).count() === 1, 'chef : le niveau Expert se coche');
  await host.locator('.modal').getByRole('button', { name: 'Fermer' }).click();
  await W(host, 300);

  // ---- Bob vote depuis le menu ----
  await tuile(bob).click();
  await bob.waitForSelector('.sl-menu .slk', { timeout: 10000 });
  await bob.locator('.sl-menu').getByRole('button', { name: 'Voter pour ce jeu' }).click();
  await bob.waitForFunction(() => /Tu as voté/.test(document.querySelector('.sl-menu')?.innerText || ''), null, { timeout: 10000 });
  await host.waitForFunction(() => /Demandé par/.test(document.querySelector('.sl-menu')?.innerText || ''), null, { timeout: 10000 });
  check(true, 'Bob vote depuis le menu, le chef voit « Demandé par »');
  await bob.locator('.sl-menu').getByRole('button', { name: 'Retirer mon vote' }).click();
  await bob.waitForSelector('.sl-menu >> text=Voter pour ce jeu', { timeout: 10000 });
  await bob.locator('.sl-menu-back').click();
  await W(bob, 300);
  check(!(await bob.locator('.sl-menu').count()), 'Bob : vote retiré, ← referme le menu');

  // ---- Ouvert puis refermé aussitôt (Retour) : rien ne reste ----
  await tuile(bob).click();
  await bob.goBack();
  await W(bob, 900);
  check(!(await bob.locator('.sl-menu').count()) && !(await bob.locator('.modal').count()) && /Bob/.test(await bob.locator('.lobby-players').innerText()),
    'Bob : Retour juste après avoir touché la case = rien ne s\'ouvre, il reste au salon (pas de « Quitter ? »)');

  // ---- Le chef lance ----
  await host.locator('.sl-menu').getByRole('button', { name: 'Lancer Slither.io' }).click();
  await host.waitForSelector('.sl-manette', { timeout: 15000 });
  await bob.waitForSelector('.sl-manette', { timeout: 15000 });
  check(!(await host.locator('.sl-menu').count()) && !(await bob.locator('.sl-menu').count()), 'le chef lance : menu refermé, la partie commence chez les deux');
  const vraies = errors.filter((e) => !/PeerJS|ERR_FAILED|peer/.test(e)); // PeerJS est bloqué exprès
  check(!vraies.length, 'aucune erreur JS', vraies);
  await browser.close();
});
