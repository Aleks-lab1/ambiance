// Mode « Sans parler » : réglage, jeux cachés dans Local, bandeau pour le désactiver (accueil et écran Local).
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

run(async () => {
  const { browser, page, errors } = await open('');
  await page.evaluate(() => localStorage.setItem('ambiance:installDismissed', 'true')); await page.reload(); await W(900);
  const localCount = () => page.evaluate(async () => (await import('/js/games/index.js')).LOCAL_GAMES.length);
  const all = await localCount();
  check(!(await page.locator('.silent-bar').count()), 'pas de bandeau quand le mode est désactivé');
  // Petit bouton rond à côté de la roue des réglages : visible même quand le mode est éteint.
  const btn = page.locator('.home-head .silent-btn');
  check(await btn.isVisible() && await btn.getAttribute('aria-pressed') === 'false', 'accueil : bouton « Mode sans parler » à côté de ⚙️');
  const box = await btn.boundingBox(), gear = await page.locator('.home-head .gear-btn').boundingBox();
  check(box && gear && Math.abs(box.y - gear.y) < 4 && box.x < gear.x, 'le bouton est juste à gauche de la roue', { box, gear });
  await btn.click(); await W(500);
  check(await page.locator('.home-head .silent-btn.on').count() === 1 && await page.locator('.silent-bar').count() === 1, 'le bouton active le mode d\'un geste, le bandeau apparaît');
  check(/49 jeux/.test(await page.locator('.silent-bar').innerText()), 'accueil : bandeau « Mode sans parler » (49 jeux en tout)');
  await shot(page, 'silent-btn-on');
  await page.locator('.home-head .silent-btn').click(); await W(500);
  check(!(await page.locator('.silent-bar').count()) && await page.locator('.home-head .silent-btn').getAttribute('aria-pressed') === 'false', 'un 2e appui coupe le mode');
  await page.locator('.icon-btn[aria-label="Réglages"]').click(); await W(300);
  await page.locator('.toggle-row', { hasText: 'Mode sans parler' }).click(); await W(100);
  await page.locator('.modal .btn', { hasText: 'Fermer' }).click(); await W(500);
  check(await page.locator('.silent-bar').count() === 1, 'activé dans les réglages : le bandeau apparaît');
  check(JSON.parse(await page.evaluate(() => localStorage.getItem('ambiance:settings'))).silent === true, 'le réglage est mémorisé');
  // Local (même page, sans rechargement : le test remet les réglages à chaque chargement).
  await page.goto('http://app.test/#/local'); await W(900);
  const F = page.locator('.nv-feuille[data-m=local]');
  await F.locator('.nv-grille').click(); await W(500);
  const tiles = () => F.locator('.nv-tuile').count();
  check(await tiles() === all - 12, 'Local : 12 jeux cachés', await tiles());
  const names = await F.locator('.nv-tuile b').allInnerTexts();
  check(!names.includes('Heads Up!') && !names.includes('Le Roi') && names.includes('Undercover') && names.includes('Loup-garou'), 'les bons jeux sont cachés', names.length);
  await F.locator('.nv-cherche input').fill('heads'); await W(300);
  check(!(await tiles()) && /Aucun jeu/.test(await F.locator('.nv-vide').innerText()), 'la recherche ne retrouve pas un jeu caché');
  await F.locator('.nv-cherche input').fill(''); await W(300);
  await shot(page, 'silent-local');
  // Écran d'un jeu adapté : le bouton en ligne parle du mode sans parler.
  await page.goto('http://app.test/#/imposteur'); await W(600);
  check(/sans parler/i.test(await page.locator('.screen').innerText()), 'Undercover : le bouton en ligne indique la version écrite');
  await page.goBack(); await W(900);
  await F.locator('.nv-muet').click(); await W(500);
  check(await tiles() === all && !(await F.locator('.nv-muet').count()), 'Local : « Sans parler ✕ » fait revenir tous les jeux');
  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();
});
