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
  await page.locator('.icon-btn[aria-label="Réglages"]').click(); await W(300);
  await page.locator('.toggle-row', { hasText: 'Mode sans parler' }).click(); await W(100);
  await page.locator('.modal .btn', { hasText: 'Fermer' }).click(); await W(500);
  check(await localCount() === all - 15, 'accueil : la case Local annonce 15 jeux de moins', await localCount());
  check(/47 jeux/.test(await page.locator('.silent-bar').innerText()), 'accueil : bandeau « Mode sans parler » (47 jeux en tout)');
  check(JSON.parse(await page.evaluate(() => localStorage.getItem('ambiance:settings'))).silent === true, 'le réglage est mémorisé');
  await shot(page, 'silent-home');
  // Écran Local (même page, sans rechargement : le test remet les réglages à chaque chargement).
  await page.goto('http://app.test/#/local'); await W(600);
  const tiles = () => page.locator('.grid .tile').count();
  const n = await tiles();
  check(n === all - 15, 'Local : 15 jeux cachés', n);
  const names = await page.locator('.grid .tile .name').allInnerTexts();
  check(!names.includes('Sur le front') && !names.includes('Fredonne !') && !names.includes('Le Roi') && names.includes('L\'Imposteur') && names.includes('Loup-garou'), 'les bons jeux sont cachés', names.length);
  check((await page.locator('.topbar .pill').innerText()).includes(`${n} jeux`), 'Local : le nombre de jeux en haut tient compte du mode');
  check(await page.locator('.silent-bar').count() === 1, 'Local : bandeau « Mode sans parler »');
  await page.locator('.search-box input').fill('front'); await W(300);
  check(!(await tiles()), 'la recherche ne retrouve pas un jeu caché');
  await page.locator('.search-box input').fill(''); await W(300);
  await shot(page, 'silent-local');
  // Écran d'un jeu adapté : le bouton en ligne parle du mode sans parler.
  await page.goto('http://app.test/#/imposteur'); await W(600);
  check(/sans parler/i.test(await page.locator('.screen').innerText()), 'L\'Imposteur : le bouton en ligne indique la version écrite');
  await page.goBack(); await W(600);
  await page.locator('.silent-bar .chip', { hasText: 'Désactiver' }).click(); await W(400);
  check(await tiles() === all && !(await page.locator('.silent-bar').count()), '« Désactiver » : tous les jeux reviennent dans Local');
  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();
});
