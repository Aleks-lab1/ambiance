// Mode « Sans parler » : réglage, jeux cachés dans Local, bandeau pour le désactiver (accueil et écran Local).
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

run(async () => {
  const { browser, page, errors } = await open('');
  await W(600);
  const localCount = async () => parseInt(await page.locator('.mode-local .mode-more').innerText(), 10);
  const all = await localCount();
  check(all === 54, 'accueil : la case Local annonce tous les jeux à un téléphone', all);
  check(!(await page.locator('.silent-bar').count()), 'pas de bandeau quand le mode est désactivé');
  // Petit bouton rond 🤫 à côté de la roue des réglages : visible même quand le mode est éteint.
  const btn = page.locator('.home-head .silent-btn');
  check(await btn.isVisible() && await btn.getAttribute('aria-pressed') === 'false', 'accueil : bouton « Mode sans parler » à côté de ⚙️');
  const box = await btn.boundingBox(), gear = await page.locator('.home-head .gear-btn').boundingBox();
  check(box && gear && Math.abs(box.y - gear.y) < 4 && box.x < gear.x, 'le bouton est juste à gauche de la roue', { box, gear });
  await shot(page, 'silent-btn-off');
  await btn.click(); await W(500);
  check(await localCount() === all - 15 && await page.locator('.home-head .silent-btn.on').count() === 1, 'le bouton active le mode d\'un geste (case Local : 15 jeux de moins)');
  check(await page.locator('.silent-bar').count() === 1, 'le bandeau apparaît');
  await shot(page, 'silent-btn-on');
  await page.locator('.home-head .silent-btn').click(); await W(500);
  check(await localCount() === all && !(await page.locator('.silent-bar').count()) && await page.locator('.home-head .silent-btn').getAttribute('aria-pressed') === 'false', 'un 2e appui coupe le mode');
  await page.locator('.icon-btn[aria-label="Réglages"]').click(); await W(300);
  await page.locator('.toggle-row', { hasText: 'Mode sans parler' }).click(); await W(100);
  await page.locator('.modal .btn', { hasText: 'Fermer' }).click(); await W(500);
  check(await localCount() === all - 15, 'accueil : la case Local annonce 15 jeux de moins', await localCount());
  check(/49 jeux/.test(await page.locator('.silent-bar').innerText()), 'accueil : bandeau « Mode sans parler » (49 jeux en tout)');
  check(JSON.parse(await page.evaluate(() => localStorage.getItem('ambiance:settings'))).silent === true, 'le réglage est mémorisé');
  await shot(page, 'silent-home');
  // Écran Local (même page, sans rechargement : le test remet les réglages à chaque chargement).
  await page.goto('http://app.test/#/local'); await W(600);
  // Tous les jeux de A à Z (la liste s'ouvre d'un bouton sous les rangées).
  const tiles = async () => {
    if (!(await page.locator('.loc-az .grid').count())) { await page.locator('.loc-az button', { hasText: /de A à Z/ }).click(); await W(300); }
    return page.locator('.loc-az .tile').count();
  };
  const n = await tiles();
  check(n === all - 15, 'Local : 15 jeux cachés', n);
  const names = await page.locator('.loc-az .tile .name').allInnerTexts();
  check(!names.includes('Sur le front') && !names.includes('Fredonne !') && !names.includes('Le Roi') && names.includes('Undercover') && names.includes('Loup-garou'), 'les bons jeux sont cachés', names.length);
  check((await page.locator('.loc-az button').first().innerText()).includes(`${n} jeux`), 'Local : le nombre de jeux tient compte du mode');
  check(await page.locator('.rg-rangee .tile').count() > 20 && !(await page.locator('.rg-rangee .tile', { hasText: /Sur le front|Le Roi|Fredonne/ }).count()), 'Local : les jeux cachés ne sont dans aucune rangée');
  check(await page.locator('.silent-bar').count() === 1, 'Local : bandeau « Mode sans parler »');
  await page.locator('.loc-bar .search-box input').fill('front'); await W(300);
  check(!(await page.locator('.loc-results .tile').count()) && await page.locator('.empty-find').count() === 1, 'la recherche ne retrouve pas un jeu caché');
  await page.locator('.loc-bar .search-box input').fill(''); await W(300);
  await shot(page, 'silent-local');
  // Écran d'un jeu adapté : le bouton en ligne parle du mode sans parler.
  await page.goto('http://app.test/#/imposteur'); await W(600);
  check(/sans parler/i.test(await page.locator('.screen').innerText()), 'Undercover : le bouton en ligne indique la version écrite');
  await page.goBack(); await W(600);
  await page.locator('.silent-bar .chip', { hasText: 'Désactiver' }).click(); await W(400);
  check(await tiles() === all && !(await page.locator('.silent-bar').count()), '« Désactiver » : tous les jeux reviennent dans Local');
  // Le même bouton rond dans la barre du haut de Local.
  await page.locator('.loc-bar .silent-btn').click(); await W(400);
  check(await tiles() === all - 15 && await page.locator('.loc-bar .silent-btn.on').count() === 1, 'Local : le bouton rond cache les 15 jeux');
  await page.locator('.loc-bar .silent-btn').click(); await W(400);
  check(await tiles() === all, 'Local : un 2e appui les fait revenir');
  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();
});
