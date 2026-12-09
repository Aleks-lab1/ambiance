// Page d'essais #/essais (js/essais.js) : maquettes à tester de la nouvelle présentation des jeux.
// Rangées par envie, fiche du jeu (ouverture, retour), « Choisis pour nous », salon simulé (QR qui se replie, votes).
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

run(async () => {
  const { browser, page, errors } = await open('#/essais');
  await W(900);
  check(await page.locator('.ess-choice').count() === 2, 'menu des essais : 2 maquettes');

  // Chaque jeu local est dans au moins une rangée et a une durée.
  const manque = await page.evaluate(async () => {
    const E = await import('/js/essais.js');
    const { LOCAL_GAMES } = await import('/js/games/index.js');
    return LOCAL_GAMES.filter((g) => !E.RANGEES.some((r) => (r.auto ? r.auto(g) : r.jeux.includes(g.id))) || !(g.id in E.DUREE)).map((g) => g.id);
  });
  check(!manque.length, 'chaque jeu local est rangé et a une durée', manque);

  // Écran Local à l'essai.
  await page.locator('.ess-choice').first().click(); await W(900);
  check(await page.locator('.ess-bar').count() === 1 && await page.locator('.ess-rangee').count() >= 8, 'rangées par envie + barre du haut');
  await shot(page, 'essais-local');
  // La barre reste en haut en descendant.
  await page.evaluate(() => window.scrollTo(0, 1200)); await W(400);
  const bar = await page.locator('.ess-bar').boundingBox();
  check(bar && bar.y < 2, 'la barre reste collée en haut', bar);
  await page.evaluate(() => window.scrollTo(0, 0)); await W(300);

  // Fiche : ouverture, contenu, fermeture.
  const tuile = page.locator('.ess-row .ess-t').nth(1);
  const nom = await tuile.getAttribute('data-id');
  await tuile.click(); await W(900);
  check(await page.locator('.ess-fiche').count() === 1 && await page.locator('.ess-fiche .ess-play').isVisible(), 'la case s\'ouvre en fiche avec « Jouer »', nom);
  check(await page.locator('.ess-fiche details').count() === 1, 'règles repliées dans la fiche');
  await shot(page, 'essais-fiche');
  await page.locator('.ess-fiche-top .icon-btn').first().click(); await W(900);
  check(await page.locator('.ess-fiche').count() === 0, 'la fiche se referme');

  // Nombre de joueurs.
  await page.locator('.ess-count').click(); await W(500);
  check(await page.locator('.ess-sheet').count() === 1, 'le bouton 👥 ouvre le choix du nombre');
  await page.locator('.ess-sheet .chip-n', { hasText: /^2$/ }).first().click(); await W(700);
  check((await page.locator('.ess-count').innerText()).includes('2'), 'nombre choisi affiché dans la barre');
  check(await page.locator('.ess-rangee', { hasText: 'À deux' }).count() === 1, 'à 2 : la rangée « À deux » est là');

  // « Choisis pour nous » : nombre, envie, 3 idées.
  await page.locator('.ess-dice').click(); await W(600);
  check(await page.locator('.ess-envie').count() >= 6, 'nombre déjà connu : on passe directement aux envies');
  await page.locator('.ess-sheet button', { hasText: '2 joueurs' }).click(); await W(400);
  await page.locator('.ess-n .chip-n', { hasText: /^4$/ }).first().click(); await W(500);
  check(await page.locator('.ess-envie').count() >= 6, 'étape 2 : les envies');
  await page.locator('.ess-envie').first().click(); await W(700);
  const props = await page.locator('.ess-prop').count();
  check(props === 3, 'étape 3 : 3 idées de jeux', props);
  await page.locator('.ess-prop .ess-t').first().click(); await W(900);
  check(await page.locator('.ess-fiche').count() === 1, 'une idée ouvre sa fiche');

  // Jouer, puis Retour : on retrouve la fiche ; 2e Retour : la fiche se ferme, on reste sur la page.
  await page.locator('.ess-play').click(); await W(1200);
  const hashJeu = await page.evaluate(() => location.hash);
  check(hashJeu !== '#/essais' && hashJeu.startsWith('#/'), '« Jouer » ouvre l\'écran du jeu', hashJeu);
  await page.goBack(); await W(1200);
  check(await page.evaluate(() => location.hash) === '#/essais' && await page.locator('.ess-fiche').count() === 1, 'Retour : la fiche est encore ouverte');
  await page.goBack(); await W(900);
  check(await page.locator('.ess-fiche').count() === 0 && await page.evaluate(() => location.hash) === '#/essais', '2e Retour : la fiche se ferme, on reste sur l\'écran');

  // Salon simulé.
  await page.goto('http://app.test/#/essais'); await W(800);
  await page.locator('.ess-choice').nth(1).click(); await W(800);
  check(await page.locator('.qr.ess-qr svg').count() >= 1, 'salon : grand QR code au début');
  await W(7000);
  check(await page.locator('.ess-code-band').count() === 1, 'salon : le QR se replie quand les joueurs sont là');
  check(await page.locator('.ess-player').count() >= 2, 'salon : les joueurs arrivent');
  check(await page.locator('.ess-votes .ess-av').count() >= 1, 'salon : les votes s\'affichent avec les initiales');
  await page.locator('.ess-row .ess-t', { hasText: 'Le Quiz' }).first().click(); await W(500);
  check(await page.locator('.ess-t.on').count() >= 1 && await page.locator('.lobby-bar').isVisible(), 'salon : toucher un jeu le choisit (barre « Lancer »)');
  await shot(page, 'essais-salon');

  // Réglages → Essais.
  await page.goto('http://app.test/'); await W(700);
  await page.locator('.icon-btn[aria-label="Réglages"]').click(); await W(400);
  await page.locator('.modal button', { hasText: 'Essais' }).first().click(); await W(800);
  check(await page.evaluate(() => location.hash) === '#/essais', 'Réglages → « Essais » ouvre la page');

  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();
});
