// Écran Local #/local (js/local.js, js/rangees.js) : jeux rangés par envie, « Tout voir », fiche du jeu,
// nombre de joueurs, « Choisis pour nous », Retour depuis un jeu, favoris, flèches des rangées sur ordinateur.
const { open, shot, serveRepo, collectErrors, SETTINGS } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

run(async () => {
  const { browser, page, errors } = await open('#/');
  await W(700);

  // Chaque jeu local est dans au moins une rangée et a une durée.
  const manque = await page.evaluate(async () => {
    const R = await import('/js/rangees.js');
    const { LOCAL_GAMES } = await import('/js/games/index.js');
    return LOCAL_GAMES.filter((g) => !R.RANGEES.some((r) => (r.auto ? r.auto(g) : r.jeux.includes(g.id))) || !(g.id in R.DUREE)).map((g) => g.id);
  });
  check(!manque.length, 'chaque jeu local est rangé et a une durée', manque);

  // Accueil → case Local.
  await page.locator('.mode-card.mode-local').click(); await W(1200);
  check(await page.evaluate(() => location.hash) === '#/local', 'la case Local ouvre #/local');
  check(await page.locator('.loc-bar').count() === 1 && await page.locator('.rg-rangee').count() >= 8, 'rangées par envie + barre du haut');
  check(await page.locator('.loc-dice').isVisible(), '« Choisis pour nous » est affiché');
  await shot(page, 'local-haut');
  // La barre reste en haut en descendant.
  await page.evaluate(() => window.scrollTo(0, 1200)); await W(400);
  const bar = await page.locator('.loc-bar').boundingBox();
  check(bar && bar.y < 2, 'la barre reste collée en haut', bar);
  await page.evaluate(() => window.scrollTo(0, 0)); await W(300);
  check(await page.locator('.rg-arrow').evaluateAll((l) => l.every((b) => getComputedStyle(b).display === 'none')), 'au doigt : pas de flèches sur les rangées');

  // « Tout voir » : le groupe en grand, puis retour aux rangées (bouton, puis Retour du navigateur).
  const nb = parseInt(await page.locator('.rg-rangee[data-groupe="rire"] .rg-voir-n').innerText(), 10);
  await page.locator('.rg-rangee[data-groupe="rire"] .rg-voir').click(); await W(900);
  check(await page.locator('.rg-grille .rg-t').count() === nb && (await page.locator('.rg-groupe-titre').innerText()).includes('Pour rire'), '« Tout voir » : le groupe en grand', nb);
  check(await page.locator('.rg-rangee').count() === 0 && await page.locator('.loc-dice').isHidden(), 'les autres rangées sont cachées');
  await page.locator('.rg-groupe-retour').click(); await W(900);
  check(await page.locator('.rg-rangee').count() >= 8 && await page.locator('.rg-grille').count() === 0, '« Toutes les envies » : retour aux rangées');
  await page.locator('.rg-rangee[data-groupe="tete"] .rg-voir').click(); await W(900);
  await page.goBack(); await W(900);
  check(await page.evaluate(() => location.hash) === '#/local' && await page.locator('.rg-grille').count() === 0 && await page.locator('.rg-rangee').count() >= 8, 'Retour du navigateur : le groupe se referme, on reste sur l\'écran');
  await page.evaluate(() => window.scrollTo(0, 0)); await W(300);

  // Fiche : ouverture, contenu, fermeture.
  // Un jeu ordinaire (pas ceux de la rangée « Arcade & .io » : Diep.io ouvre directement son propre menu, sans fiche).
  const tuile = page.locator('.rg-rangee[data-groupe="soiree"] .rg-row .rg-t').nth(1);
  const nom = await tuile.getAttribute('data-id');
  await tuile.click(); await W(900);
  check(await page.locator('.loc-fiche').count() === 1 && await page.locator('.loc-fiche .loc-play').isVisible(), 'la case s\'ouvre en fiche avec « Jouer »', nom);
  check(await page.locator('.loc-fiche details').count() === 1 && !(await page.locator('.loc-fiche details').evaluate((d) => d.open)), 'règles repliées dans la fiche');
  await shot(page, 'local-fiche');
  // Étoile : le jeu passe dans les favoris (rangée en haut quand la fiche se ferme).
  await page.locator('.loc-fiche .loc-star').click(); await W(300);
  check(await page.locator('.loc-fiche .loc-star.on').count() === 1, 'l\'étoile de la fiche ajoute le jeu aux favoris');
  await page.locator('.loc-fiche-top .icon-btn').first().click(); await W(900);
  check(await page.locator('.loc-fiche').count() === 0, 'la fiche se referme');
  check(await page.locator(`.rg-rangee[data-groupe="favs"] .rg-t[data-id="${nom}"]`).count() === 1, 'rangée « Mes favoris » avec le jeu', nom);

  // Recherche.
  await page.locator('.loc-bar input').fill('loup'); await W(500);
  check(await page.locator('.loc-results .tile', { hasText: 'Loup' }).count() >= 1 && await page.locator('.rg-rows').isHidden(), 'recherche : « loup » trouve le Loup-garou, les rangées sont cachées');
  await page.locator('.loc-bar .search-clear').click(); await W(400);
  check(await page.locator('.rg-rows').isVisible() && await page.locator('.loc-results .tile').count() === 0, 'recherche effacée : les rangées reviennent');

  // Nombre de joueurs.
  await page.locator('.loc-count').click(); await W(500);
  check(await page.locator('.loc-sheet').count() === 1, 'le bouton 👥 ouvre le choix du nombre');
  await page.locator('.loc-sheet .chip-n', { hasText: /^2$/ }).first().click(); await W(700);
  check((await page.locator('.loc-count').innerText()).includes('2'), 'nombre choisi affiché dans la barre');
  check(await page.locator('.rg-rangee[data-groupe="deux"]').count() === 1, 'à 2 : la rangée « À deux » est là');
  const trop = await page.evaluate(async () => {
    const { gameById } = await import('/js/games/index.js');
    const { fitsCount } = await import('/js/finder.js');
    return [...document.querySelectorAll('.rg-rows .rg-t')].map((t) => t.dataset.id).filter((id) => !fitsCount(gameById(id), 2));
  });
  check(!trop.length, 'à 2 : seulement des jeux pour 2', trop);

  // « Choisis pour nous » : nombre, envie, 3 idées.
  await page.locator('.loc-dice').click(); await W(600);
  check(await page.locator('.loc-envie').count() >= 6, 'nombre déjà connu : on passe directement aux envies');
  await page.locator('.loc-sheet button', { hasText: '2 joueurs' }).click(); await W(400);
  await page.locator('.loc-n .chip-n', { hasText: /^4$/ }).first().click(); await W(500);
  check(await page.locator('.loc-envie').count() >= 6, 'étape 2 : les envies');
  await page.locator('.loc-envie').first().click(); await W(700);
  const props = await page.locator('.loc-prop').count();
  check(props === 3, 'étape 3 : 3 idées de jeux', props);
  await page.locator('.loc-prop .rg-t').first().click(); await W(900);
  check(await page.locator('.loc-fiche').count() === 1 && await page.locator('.loc-sheet').count() === 0, 'une idée ouvre sa fiche');

  // Jouer, puis Retour : on retrouve la fiche ; 2e Retour : la fiche se ferme, on reste sur la page.
  await page.locator('.loc-play').click(); await W(1200);
  const hashJeu = await page.evaluate(() => location.hash);
  check(hashJeu !== '#/local' && hashJeu.startsWith('#/'), '« Jouer » ouvre l\'écran du jeu', hashJeu);
  await page.goBack(); await W(1200);
  check(await page.evaluate(() => location.hash) === '#/local' && await page.locator('.loc-fiche').count() === 1, 'Retour : la fiche est encore ouverte');
  await page.goBack(); await W(900);
  check(await page.locator('.loc-fiche').count() === 0 && await page.evaluate(() => location.hash) === '#/local', '2e Retour : la fiche se ferme, on reste sur l\'écran');
  // Joués récemment : le jeu y est s'il se joue à 2 (le nombre choisi plus haut), sinon il est filtré comme les autres.
  const recent = await page.evaluate(async (hash) => {
    const { gameById } = await import('/js/games/index.js');
    const { fitsCount, getRecent } = await import('/js/finder.js');
    const id = getRecent()[0];
    return { id, ok: hash.includes(id), pour2: fitsCount(gameById(id), 2), affiche: !!document.querySelector(`.rg-rangee[data-groupe="recents"] .rg-t[data-id="${id}"]`) };
  }, hashJeu);
  check(recent.ok && recent.affiche === recent.pour2, 'le jeu joué est dans « Joués récemment » (s\'il se joue à 2)', recent);

  // « Tout voir » gardé au retour d'une partie.
  await page.locator('.rg-rangee[data-groupe="tete"] .rg-voir').click(); await W(900);
  await page.locator('.rg-grille .rg-t').first().click(); await W(900);
  await page.locator('.loc-play').click(); await W(1200);
  await page.goBack(); await W(1200);
  check(await page.locator('.loc-fiche').count() === 1 && await page.locator('.rg-grille').count() === 1, 'retour d\'une partie lancée depuis « Tout voir » : la fiche, puis le groupe');
  await page.goBack(); await W(900);
  check(await page.locator('.loc-fiche').count() === 0 && await page.locator('.rg-grille').count() === 1, 'Retour : la fiche se ferme, le groupe reste en grand');
  await page.goBack(); await W(900);
  check(await page.locator('.rg-grille').count() === 0 && await page.evaluate(() => location.hash) === '#/local', 'Retour : le groupe se referme');
  await page.goBack(); await W(900);
  check(await page.evaluate(() => location.hash) === '#/' || await page.evaluate(() => location.hash) === '', 'Retour : on revient à l\'accueil');

  // Petit écran (320 px) : rien ne dépasse.
  await page.goto('http://app.test/#/local'); await W(300);
  await page.setViewportSize({ width: 320, height: 640 }); await W(700);
  const large = await page.evaluate(() => document.documentElement.scrollWidth);
  check(large <= 320, '320 px : rien ne dépasse sur le côté', large);
  await shot(page, 'local-320');

  // Ordinateur (souris) : flèches transparentes pour faire défiler une rangée.
  const pc = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await serveRepo(pc);
  const pp = await pc.newPage();
  const errPc = collectErrors(pp);
  await pp.addInitScript((s) => { if (window.__turnUrl === undefined) window.__turnUrl = ''; try { localStorage.setItem('ambiance:settings', JSON.stringify(s)); } catch {} }, SETTINGS);
  await pp.goto('http://app.test/#/local'); await W(1200);
  const wrap = pp.locator('.rg-rangee[data-groupe="soiree"] .rg-row-wrap');
  check(await wrap.evaluate((w) => w.classList.contains('can-next') && !w.classList.contains('can-prev')), 'PC : flèche à droite seulement au début');
  check(await wrap.locator('.rg-arrow.next').isVisible(), 'PC : la flèche est affichée');
  await wrap.locator('.rg-arrow.next').click(); await W(900);
  const gauche = await wrap.locator('.rg-row').evaluate((r) => r.scrollLeft);
  check(gauche > 200 && await wrap.evaluate((w) => w.classList.contains('can-prev')), 'PC : la flèche fait défiler la rangée, la flèche de gauche apparaît', gauche);
  await wrap.locator('.rg-arrow.prev').click(); await W(900);
  check(await wrap.locator('.rg-row').evaluate((r) => r.scrollLeft) < 5, 'PC : la flèche de gauche revient au début');
  await wrap.locator('.rg-row').evaluate((r) => { r.scrollLeft = r.scrollWidth; }); await W(400);
  check(await wrap.evaluate((w) => !w.classList.contains('can-next')), 'PC : plus de flèche à droite au bout de la rangée');
  await shot(pp, 'local-pc');
  check(!errPc.length, 'PC : aucune erreur JS', errPc);
  await pc.close();

  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();
});
