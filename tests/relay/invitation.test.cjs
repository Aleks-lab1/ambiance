// Entrer dans un salon sans l'ancienne page « Créer / Rejoindre le salon » : l'invité (lien #/join/CODE) sans prénom ne
// voit qu'une fenêtre « Comment tu t'appelles ? » ; un salon fini ramène à l'accueil ou au jeu d'où l'on venait.
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run, wait } = require('../lib/check.cjs');

const URL = 'https://app.test/';
const mode = (p) => p.evaluate(() => document.querySelector('.nv')?.__nav().mode);
const quitter = async (p) => { await p.getByRole('button', { name: 'Retour' }).first().click(); await p.locator('.modal').getByRole('button', { name: 'Quitter' }).click(); await wait(800); };

run(async () => {
  const { browser, phone, errors } = await relayWorld();
  const chef = await phone(), bob = await phone(), dan = await phone();
  await chef.addInitScript(() => { window.__sansReleve = true; }); // ici le salon se ferme quand le chef quitte (sinon : relay/releve-quitter)
  await chef.goto(URL + '#/online');
  await chef.getByPlaceholder('Ton prénom').fill('Alice');
  await chef.getByRole('button', { name: 'Créer le salon' }).click();
  await chef.waitForSelector('.room-code', { timeout: 30000 });
  const code = (await chef.locator('.room-code').innerText()).trim();

  // ---- L'invité : lien, prénom vide, annuler, puis lien rouvert ----
  await bob.goto(URL + '#/join/' + code);
  const fen = bob.locator('.modal');
  await fen.waitFor({ timeout: 10000 });
  check(new RegExp('invité dans le salon ' + code).test(await fen.innerText()) && await bob.locator('.mode-card').count() === 3 && !(await bob.locator('.game-screen').count()), 'lien reçu, sans prénom : une seule question par-dessus l\'accueil');
  await fen.getByRole('button', { name: 'Rejoindre le salon' }).click(); await wait(300);
  check(await fen.count() === 1, 'prénom vide : la question reste');
  await fen.getByRole('button', { name: 'Annuler' }).click(); await wait(300);
  check(!(await fen.count()) && bob.url() === URL, 'Annuler : l\'accueil', bob.url());
  await bob.goto(URL + '#/join/' + code); // l'appli tourne déjà : simple changement d'ancre
  await fen.getByPlaceholder('Ton prénom').fill('Bob');
  await fen.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await bob.waitForSelector('.lobby-players', { timeout: 20000 });
  check(bob.url().endsWith('#/join/' + code), 'lien rouvert, prénom donné : Bob est dans le salon', bob.url());

  // ---- Le chef ferme : chacun retrouve l'accueil ----
  await quitter(chef);
  check(await mode(chef) === 'online', 'le chef quitte : la feuille Online d\'où il venait', chef.url());
  await bob.getByText('Partie terminée').waitFor({ timeout: 60000 }); await wait(600);
  await bob.getByRole('button', { name: 'OK' }).click();
  check(await mode(bob) === 'online' && /#\/online$/.test(bob.url()), 'Bob est prévenu, derrière la fenêtre : la feuille Online', bob.url());
  await bob.goBack(); await wait(700);
  check(await mode(bob) === null, 'Retour : l\'accueil, en une seule fois');

  // ---- « Créer une partie » depuis un jeu, sans prénom ----
  await dan.goto(URL + '#/quiz');
  await dan.getByRole('button', { name: 'Créer une partie' }).click(); await wait(300);
  check(/#\/quiz$/.test(dan.url()), 'depuis un jeu : le prénom est demandé sur place', dan.url());
  await dan.locator('.modal').getByPlaceholder('Ton prénom').fill('Dan');
  await dan.getByRole('button', { name: 'Créer le salon' }).click();
  await dan.waitForSelector('.room-code', { timeout: 30000 });
  await quitter(dan);
  check(/#\/quiz$/.test(dan.url()) && await dan.getByRole('button', { name: 'Créer une partie' }).isVisible(), 'salon quitté : retour au jeu', dan.url());

  const real = errors.filter((e) => !/PeerJS|ERR_FAILED|peer/.test(e));
  check(!real.length, 'aucune erreur JS', real.slice(0, 3));
  await browser.close();
});
