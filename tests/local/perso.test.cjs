// Personnage des joueurs (js/perso.js, écran « Ton personnage » js/perso-ecran.js) : bouton de l'accueil avec sa tête,
// prénom et couleur gardés dans le téléphone, saut quand on le touche, regard qui suit le doigt, valeurs abîmées,
// écran étroit, animations réduites.
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const ROUGE = '#ef4647', CIEL = '#45b8ff';

run(async () => {
  const { browser, page, errors } = await open('');
  await page.waitForSelector('.home-head .perso-btn .perso');
  const btn = page.locator('.home-head .perso-btn');
  const fill = (sel) => page.locator(sel + ' .perso-couleur').first().getAttribute('fill');
  check(await btn.getAttribute('aria-label') === 'Ton personnage', 'accueil : bouton « Ton personnage »');
  check(await fill('.perso-btn') === ROUGE, 'sa tête est rouge (le dessin) tant que rien n\'est choisi', await fill('.perso-btn'));
  const b = await btn.boundingBox(), s = await page.locator('.home-head .silent-btn').boundingBox();
  check(b && s && Math.abs(b.y - s.y) < 4 && b.x < s.x, 'il est à gauche du bouton « Sans parler »', { b, s });

  await btn.click();
  await page.waitForSelector('.pe-ecran .pe-perso .perso');
  await W(400);
  check(await page.evaluate(() => location.hash) === '#/perso', 'l\'écran s\'ouvre (#/perso)');
  check(await page.locator('.pe-nom').innerText() === '???' && await page.locator('.pe-nom.vide').count() === 1, 'sans prénom, son étiquette dit « ??? »');
  check(await page.locator('.pe-coul').count() === 10 && await page.locator('.pe-coul[aria-pressed="true"]').getAttribute('aria-label') === 'Rouge', '10 couleurs, la rouge choisie');
  const ok = await page.locator('.pe-ok').boundingBox();
  check(ok && ok.y + ok.height <= 664, 'tout tient dans l\'écran d\'un iPhone (« C\'est moi ! » visible sans défiler)', ok);
  await shot(page, 'perso-ecran');

  // Il saute quand on le touche : le corps monte puis retombe.
  const hauteur = () => page.evaluate(() => document.querySelector('.pe-perso .perso > g:nth-of-type(3)').getBoundingClientRect().top);
  const avant = await hauteur();
  await page.locator('.pe-perso .perso').click({ position: { x: 60, y: 160 } });
  let haut = avant;
  for (let i = 0; i < 12; i++) { await W(40); haut = Math.min(haut, await hauteur()); }
  await W(1400);
  const apres = await hauteur();
  check(haut < avant - 20 && Math.abs(apres - avant) < 6, /* il respire : quelques pixels près */ 'touché, il saute et retombe à sa place', { avant, haut, apres });

  // Les yeux suivent le doigt (pupille vers le bas à gauche).
  const pupille = () => page.evaluate(() => {
    const p = document.querySelectorAll('.pe-perso .perso > g:last-of-type path')[2];
    return p.getAttribute('transform');
  });
  await page.mouse.move(10, 640); await W(500);
  const tr = await pupille();
  const [px, py] = (/translate\(([-\d.e]+) ([-\d.e]+)\)/.exec(tr) || []).slice(1).map(Number);
  check(px < -2 && py > 2, 'ses yeux suivent le doigt', tr);

  // Prénom et couleur : gardés tout de suite dans le téléphone (même prénom que le jeu en ligne).
  await page.fill('.pe-champ', '  Léa   <b>  ');
  check(await page.locator('.pe-nom').innerText() === 'Léa b' && !(await page.locator('.pe-nom.vide').count()), 'le prénom s\'affiche sur son étiquette (nettoyé comme en ligne)', await page.locator('.pe-nom').innerText());
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:name'))) === 'Léa b', 'prénom gardé (clé « name », celle du jeu en ligne)');
  await page.fill('.pe-champ', 'Léa');
  await page.locator('.pe-coul[aria-label="Bleu ciel"]').click(); await W(200);
  check(await fill('.pe-perso') === CIEL && await page.locator('.pe-coul[aria-pressed="true"]').getAttribute('aria-label') === 'Bleu ciel', 'une couleur touchée habille le personnage');
  check(await page.evaluate(() => localStorage.getItem('ambiance:perso')) === '{"couleur":"ciel"}', 'couleur gardée (clé « perso »)');
  await page.locator('.pe-ok').click();
  await page.waitForSelector('.home-head .perso-btn .perso'); await W(200);
  check(await page.evaluate(() => location.hash) === '' && await fill('.perso-btn') === CIEL, '« C\'est moi ! » ramène à l\'accueil, sa tête a la nouvelle couleur');

  // Retour du téléphone : on revient aussi à l'accueil ; le choix est retrouvé en revenant.
  await btn.click(); await page.waitForSelector('.pe-ecran .perso'); await W(200);
  check(await page.inputValue('.pe-champ') === 'Léa' && await fill('.pe-perso') === CIEL, 'en revenant, prénom et couleur sont retrouvés');
  await page.goBack(); await page.waitForSelector('.home-head .perso-btn .perso');
  check(!(await page.locator('.pe-ecran').count()), 'Retour ramène à l\'accueil');

  // Valeurs abîmées ou inconnues : le personnage par défaut, sans erreur.
  for (const v of ['{"couleur":"noir"}', '"rouge"', 'pas du json', 'null', '[1,2]']) {
    await page.evaluate((x) => localStorage.setItem('ambiance:perso', x), v);
    await page.goto('http://app.test/#/perso'); await page.waitForSelector('.pe-ecran .perso');
    check(await fill('.pe-perso') === ROUGE && await page.locator('.pe-coul[aria-pressed="true"]').getAttribute('aria-label') === 'Rouge', 'valeur inconnue → personnage par défaut : ' + v);
  }
  check(!errors.length, 'aucune erreur', errors);
  await browser.close();

  // Écran étroit (320 px) et animations réduites : rien ne dépasse, le personnage est immobile.
  const n = await open('#/perso', { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });
  await n.page.waitForSelector('.pe-ecran .perso'); await W(300);
  const larg = await n.page.evaluate(() => document.documentElement.scrollWidth);
  check(larg <= 320, '320 px : rien ne dépasse sur le côté', larg);
  const t1 = await n.page.evaluate(() => document.querySelector('.pe-perso .perso > g:nth-of-type(3)').getAttribute('transform'));
  await W(500);
  const t2 = await n.page.evaluate(() => document.querySelector('.pe-perso .perso > g:nth-of-type(3)').getAttribute('transform'));
  check(t1 === t2, 'animations réduites : il ne bouge pas tout seul');
  await n.page.locator('.pe-coul[aria-label="Vert"]').click();
  check(await n.page.locator('.pe-perso .perso-couleur').getAttribute('fill') === '#5fce4b', 'la couleur change quand même');
  await shot(n.page, 'perso-320');
  check(!n.errors.length, 'aucune erreur (320 px)', n.errors);
  await n.browser.close();
});
