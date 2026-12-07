// De bout en bout : 3 téléphones, PeerJS bloqué → connexion par le faux relais MQTT, vrai salon,
// lancement de « Qui a écrit ça ? » puis retour au salon et « Bataille navale » (double appui sur le jeu).
// DOWN=shiftr node relay/lobby-relay.test.cjs : simule la panne du 1er serveur relais.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const { shot } = require('../lib/pw-helper.cjs');

run(async () => {
  const { browser, phone, broker, errors } = await relayWorld({ down: process.env.DOWN });
  const host = await phone(), c1 = await phone(), c2 = await phone();
  await host.goto('http://app.test/#/quiaecrit'); await host.waitForTimeout(800);
  await host.locator('.online-banner .btn', { hasText: 'Créer une partie' }).click();
  await host.getByPlaceholder('Ton prénom').fill('Alice');
  await host.getByRole('button', { name: 'Créer le salon' }).click();
  await host.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await host.locator('.room-code').innerText()).trim();
  check(/^[A-Z0-9]{4,}$/.test(code), 'code de partie affiché', code);
  for (const [p, n] of [[c1, 'Bob'], [c2, 'Chloé']]) {
    await p.goto('http://app.test/#/join/' + code);
    await p.getByPlaceholder('Ton prénom').fill(n);
    await p.getByRole('button', { name: 'Rejoindre le salon' }).click();
  }
  await host.waitForFunction(() => /Bob/.test(document.body.innerText) && /Chloé/.test(document.body.innerText), null, { timeout: 45000 });
  check(true, 'Bob et Chloé ont rejoint par le relais');
  // Les joueurs votent pour le jeu qu'ils veulent ; l'hôte (le chef) voit les votes.
  await c1.waitForSelector('.game-pick', { timeout: 15000 });
  check(/Vote pour ton jeu/i.test(await c1.locator('body').innerText()), 'Bob (joueur) : « Vote pour ton jeu »');
  check(!(await c1.locator('.pick-tile', { hasText: 'Dans la foule' }).count()) && !(await host.locator('.pick-tile', { hasText: 'Dans la foule' }).count()), 'salon Online : pas de « Dans la foule » (jeu réservé au TV Mode)');
  await c1.locator('.pick-tile', { hasText: 'Bataille navale' }).click();
  await host.waitForFunction(() => ([...document.querySelectorAll('.pick-tile')].find((t) => /Bataille navale/.test(t.innerText))?.querySelector('.vote-badge')?.innerText || '').trim() === '1', null, { timeout: 10000 })
    .then(() => check(true, 'l\'hôte voit le vote de Bob (« 🗳️ 1 » sur Bataille navale)'), () => check(false, 'l\'hôte voit le vote de Bob'));
  check(/Bataille navale · 1/.test(await host.locator('.vote-strip').innerText().catch(() => '')), 'hôte : « Demandés : Bataille navale · 1 »');
  const picks = await host.locator('.game-pick button').count();
  console.log('  (jeux proposés dans le salon : ' + picks + ')');
  check(picks >= 40, 'le salon propose les jeux en ligne', picks);
  await host.getByRole('button', { name: /Lancer Qui a écrit/ }).click();
  await c1.waitForSelector('textarea', { timeout: 15000 });
  for (const [p, t] of [[host, 'Un raton'], [c1, 'Une loutre'], [c2, 'Un koala']]) { await p.locator('textarea').fill(t); await p.getByRole('button', { name: 'Envoyer' }).click(); }
  await c1.waitForSelector('.tel-text', { timeout: 10000 });
  check(true, 'Qui a écrit ça : les réponses circulent');
  await host.locator('.icon-btn[aria-label="Menu de la partie"]').click(); await host.waitForTimeout(250);
  await host.locator('.modal .btn', { hasText: /Retour au salon/ }).click(); await host.waitForTimeout(500);
  // Double appui sur un jeu : il se lance sans passer par le bouton « Lancer ».
  await host.locator('.game-pick button', { hasText: 'Bataille navale' }).click(); await host.waitForTimeout(300);
  check(/Touche encore pour lancer/.test(await host.locator('.game-pick button.on').innerText()), '1er appui : le jeu est choisi, « touche encore pour lancer »');
  await host.locator('.game-pick button', { hasText: 'Bataille navale' }).click();
  await c1.waitForSelector('.bn-grid', { timeout: 15000 });
  check(true, '2e appui : Bataille navale lancée chez les joueurs');
  // Mode sans parler : l'hôte l'active dans le salon, les jeux où il faut parler disparaissent, L'Imposteur passe à l'écrit.
  await host.locator('.icon-btn[aria-label="Menu de la partie"]').click(); await host.waitForTimeout(250);
  await host.locator('.modal .btn', { hasText: /Retour au salon/ }).click(); await host.waitForTimeout(500);
  await host.locator('.toggle-row', { hasText: 'Mode sans parler' }).click(); await host.waitForTimeout(600);
  const silentPicks = await host.locator('.game-pick button:not(.hidden)').count();
  check(silentPicks === picks - 15 && !(await host.locator('.game-pick button:not(.hidden)', { hasText: 'Sur le front' }).count()), 'sans parler : 15 jeux cachés dans le salon', [picks, silentPicks]);
  await c1.waitForFunction(() => /Mode sans parler/.test(document.body.innerText), null, { timeout: 10000 });
  check(true, 'les joueurs voient que le mode sans parler est activé');
  await host.evaluate(() => window.scrollTo(0, document.querySelector('.silent-box').getBoundingClientRect().top + window.scrollY - 80));
  await shot(host, 'silent-lobby');
  await host.locator('.game-pick button', { hasText: "L'Imposteur" }).click(); await host.waitForTimeout(300);
  await host.locator('.game-pick button', { hasText: "L'Imposteur" }).click();
  await c1.waitForFunction(() => /Les indices/.test(document.body.innerText), null, { timeout: 15000 });
  const writers = [];
  for (const p of [host, c1, c2]) if (await p.locator('form.chat-form').count()) writers.push(p);
  check(writers.length === 1, 'L\'Imposteur écrit : un seul joueur a le champ pour écrire son indice', writers.length);
  await writers[0].locator('form.chat-form .input').fill('mystère');
  await writers[0].locator('form.chat-form button').click();
  await c2.waitForFunction(() => /mystère/.test(document.body.innerText), null, { timeout: 10000 });
  check(true, 'l\'indice écrit arrive chez tout le monde');
  check(broker.stats.published > 0, 'des messages sont passés par le relais', broker.stats.published);
  const real = errors.filter((e) => !/PeerJS|ERR_FAILED/.test(e)); // PeerJS est bloqué exprès
  check(!real.length, 'aucune erreur JS (hors PeerJS bloqué exprès)', real);
  await browser.close();
});
