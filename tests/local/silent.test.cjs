// Mode « Sans parler » sur l'accueil : réglage, jeux cachés, bandeau pour le désactiver.
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

run(async () => {
  const { browser, page, errors } = await open('');
  await W(600);
  const tiles = () => page.locator('.grid .tile').count();
  const all = await tiles();
  check(all === 61, 'accueil : tous les jeux', all);
  check(!(await page.locator('.silent-bar').count()), 'pas de bandeau quand le mode est désactivé');
  await page.locator('.icon-btn[aria-label="Réglages"]').click(); await W(300);
  await page.locator('.toggle-row', { hasText: 'Mode sans parler' }).click(); await W(100);
  await page.locator('.modal .btn', { hasText: 'Fermer' }).click(); await W(500);
  const n = await tiles();
  check(n === all - 15, 'sans parler : 15 jeux cachés', n);
  const names = await page.locator('.grid .tile .name').allInnerTexts();
  check(!names.includes('Sur le front') && !names.includes('Fredonne !') && !names.includes('Le Roi') && names.includes('L\'Imposteur') && names.includes('Loup-garou'), 'les bons jeux sont cachés', names.length);
  check((await page.locator('.silent-bar').innerText()).includes(`${n} jeux`), 'bandeau « Mode sans parler » avec le nombre de jeux');
  check(JSON.parse(await page.evaluate(() => localStorage.getItem('ambiance:settings'))).silent === true, 'le réglage est mémorisé');
  await shot(page, 'silent-home');
  // Écran d'un jeu adapté : le bouton en ligne parle du mode sans parler.
  await page.goto('http://app.test/#/imposteur'); await W(600);
  check(/sans parler/i.test(await page.locator('.screen').innerText()), 'L\'Imposteur : le bouton en ligne indique la version écrite');
  await page.goBack(); await W(600); // (pas de rechargement : le test remet les réglages à chaque chargement)
  await page.locator('.silent-bar .chip', { hasText: 'Désactiver' }).click(); await W(400);
  check(await tiles() === all && !(await page.locator('.silent-bar').count()), '« Désactiver » : tous les jeux reviennent');
  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();
});
