// Personnage des joueurs (js/perso.js, écran « Ton personnage » js/perso-ecran.js) : bouton de l'accueil avec sa tête,
// prénom, couleur et pièces (yeux, tête, barbe, oreilles, cou, habits) gardés dans le téléphone, saut quand on le
// touche, regard qui suit le doigt, valeurs abîmées, écran étroit, animations réduites.
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const ROUGE = '#ef4647', CIEL = '#45b8ff', BLEU = '#4d6bff';
// Couleur la plus présente parmi les pixels vifs de l'image d'une pièce (pièces à la couleur du joueur : refaite dans le
// téléphone), et « assez proche » d'une couleur attendue.
const dominante = (page, sel, tous = false) => page.evaluate(async ([sel, tous]) => {
  const im = document.querySelector(sel + ' image');
  for (let i = 0; i < 60 && im && (!im.getAttribute('href') || im.getAttribute('visibility') === 'hidden'); i++) await new Promise((r) => setTimeout(r, 50));
  if (!im) return null;
  const img = new Image(); img.src = im.getAttribute('href'); await img.decode();
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height).data, n = new Map();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 250 || (!tous && Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 60)) continue;
    const k = [d[i], d[i + 1], d[i + 2]].map((v) => Math.min(255, Math.round(v / 24) * 24)).join();
    n.set(k, (n.get(k) || 0) + 1);
  }
  const [k] = [...n].sort((a, b) => b[1] - a[1])[0] || [''];
  return k && '#' + k.split(',').map((v) => (+v).toString(16).padStart(2, '0')).join('');
}, [sel, tous]);
const proche = (a, b) => !!a && [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 30);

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
  check(await page.inputValue('.pe-nom .pe-champ') === '' && await page.locator('.pe-champ').getAttribute('placeholder') === 'Ton prénom' && await page.locator('.pe-nom.vide').count() === 1, 'sans prénom, son étiquette invite à l\'écrire (« Ton prénom »)');
  check(await page.locator('.pe-coul').count() === 10 && await page.locator('.pe-coul[aria-pressed="true"]').getAttribute('aria-label') === 'Rouge', '10 couleurs, la rouge choisie');
  const ok = await page.locator('.pe-ok').boundingBox();
  check(ok && ok.y + ok.height <= 664, 'tout tient dans l\'écran d\'un iPhone (« C\'est moi ! » visible sans défiler)', ok);
  await shot(page, 'perso-ecran');

  // Il saute quand on le touche : le corps monte puis retombe.
  const hauteur = () => page.evaluate(() => document.querySelector('.pe-perso .perso > g:nth-of-type(3)').getBoundingClientRect().top);
  const avant = await hauteur();
  const cadre = await page.locator('.pe-perso .perso').boundingBox();
  await page.locator('.pe-perso .perso').click({ position: { x: cadre.width / 2, y: cadre.height * 0.6 } });
  let haut = avant;
  for (let i = 0; i < 12; i++) { await W(40); haut = Math.min(haut, await hauteur()); }
  await W(1400);
  const apres = await hauteur();
  check(haut < avant - 20 && Math.abs(apres - avant) < 6, /* il respire : quelques pixels près */ 'touché, il saute et retombe à sa place', { avant, haut, apres });

  // Les yeux suivent le doigt (pupille vers le bas à gauche).
  const pupille = () => page.evaluate(() => {
    const p = document.querySelectorAll('.pe-perso .perso .perso-oeil')[1].querySelectorAll('path')[2];
    return p.getAttribute('transform');
  });
  await page.mouse.move(10, 640); await W(500);
  const tr = await pupille();
  const [px, py] = (/translate\(([-\d.e]+) ([-\d.e]+)\)/.exec(tr) || []).slice(1).map(Number);
  check(px < -2 && py > 2, 'ses yeux suivent le doigt', tr);

  // Prénom et couleur : gardés tout de suite dans le téléphone (même prénom que le jeu en ligne).
  await page.fill('.pe-champ', '  Léa   <b>  ');
  await page.locator('.pe-champ').blur();
  check(await page.inputValue('.pe-champ') === 'Léa b' && !(await page.locator('.pe-nom.vide').count()), 'le prénom s\'écrit sur son étiquette (nettoyé comme en ligne)', await page.inputValue('.pe-champ'));
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:name'))) === 'Léa b', 'prénom gardé (clé « name », celle du jeu en ligne)');
  await page.fill('.pe-champ', 'Léa');
  await page.locator('.pe-coul[aria-label="Bleu ciel"]').click(); await W(200);
  check(await fill('.pe-perso') === CIEL && await page.locator('.pe-coul[aria-pressed="true"]').getAttribute('aria-label') === 'Bleu ciel', 'une couleur touchée habille le personnage');
  check(await page.evaluate(() => localStorage.getItem('ambiance:perso')) === '{"couleur":"ciel"}', 'couleur gardée (clé « perso »)');

  // Pièces : un onglet par catégorie, une petite tête par pièce ; la pièce touchée est portée et gardée.
  const onglets = await page.locator('.pe-onglet').allInnerTexts();
  check(onglets.join(',') === 'Couleur,Yeux,Tête,Barbe,Oreilles,Cou,Habits' && await page.locator('.pe-onglet[aria-selected="true"]').innerText() === 'Couleur', '7 onglets, « Couleur » ouvert', onglets);
  const coupes = await page.locator('.pe-onglet').evaluateAll((l) => l.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
  check(!coupes.length, 'aucun nom d\'onglet coupé (la barre défile de côté s\'il le faut)', coupes);
  await page.locator('.pe-onglet[data-onglet="tete"]').click(); await W(300);
  check(await page.locator('.pe-piece').count() === 17 && await page.locator('.pe-piece[aria-pressed="true"]').getAttribute('aria-label') === 'Rien', 'onglet Tête : « Rien » + 16 pièces, « Rien » choisi');
  check(await page.locator('.pe-piece[data-piece="casquette"] [data-piece="tete:casquette"]').count() === 1, 'chaque petite tête porte sa pièce');
  const porte = (sel, piece) => page.locator(`${sel} .perso [data-piece="${piece}"]`).count();
  await page.locator('.pe-piece[data-piece="casquette"]').click(); await W(300);
  check(await porte('.pe-perso', 'tete:casquette') === 1 && await page.locator('.pe-piece[aria-pressed="true"]').getAttribute('data-piece') === 'casquette', 'la casquette touchée : il la porte');
  const casq = await dominante(page, '.pe-perso [data-piece="tete:casquette"]');
  check(proche(casq, CIEL), 'la casquette rouge prend la couleur du joueur', casq);
  // « Sa couleur » : sous la grille ; la casquette change de couleur, pas le corps ; la vignette aussi.
  check(await page.locator('.pe-teintes').isVisible() && await page.locator('.pe-teinte').count() === 11 &&
    await page.locator('.pe-teinte[aria-pressed="true"]').getAttribute('aria-label') === 'Bleu ciel', '« Sa couleur » (11 couleurs) sous la grille, celle du corps choisie');
  const tb = await page.locator('.pe-teintes').boundingBox(), cb = await page.locator('.pe-contenu').boundingBox();
  check(tb && cb && tb.y + tb.height <= cb.y + cb.height + 1 && tb.y > cb.y, '« Sa couleur » visible dans la feuille sans défiler (collé en bas)', { tb, cb });
  await page.locator('.pe-teinte[aria-label="Bleu"]').click(); await W(300);
  const casqBleue = await dominante(page, '.pe-perso [data-piece="tete:casquette"]');
  check(proche(casqBleue, BLEU) && await fill('.pe-perso') === CIEL, 'casquette en bleu, le corps reste bleu ciel', casqBleue);
  check(proche(await dominante(page, '.pe-piece[data-piece="casquette"] [data-piece="tete:casquette"]'), BLEU) &&
    proche(await dominante(page, '.pe-piece[data-piece="bonnet"] [data-piece="tete:bonnet"]'), BLEU), 'les vignettes des pièces de la tête aussi (casquette, bonnet)');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:perso')).teintes.tete) === 'bleu', 'couleur de la pièce gardée (teintes)');
  await page.locator('.pe-piece[data-piece="couronne"]').click(); await W(300);
  check(!(await page.locator('.pe-teintes').isVisible()), 'couronne : pas de choix de couleur (elle garde la sienne)');
  await page.locator('.pe-piece[data-piece="casquette"]').click(); await W(300);
  check(await page.locator('.pe-teintes').isVisible() && await page.locator('.pe-teinte[aria-pressed="true"]').getAttribute('aria-label') === 'Bleu', 'retour à la casquette : toujours bleue');
  await page.locator('.pe-onglet[data-onglet="yeux"]').click(); await W(300);
  check(await page.locator('.pe-piece').count() === 20, 'onglet Yeux : « Normaux » + 18 yeux + le cache-œil');
  // Le cache-œil se pose par-dessus les yeux du dessin, qui restent.
  await page.locator('.pe-piece[aria-label="Cache-œil"]').click(); await W(300);
  const pirate = await page.evaluate(() => {
    const s = document.querySelector('.pe-perso .perso'), g = s.querySelector('[data-piece="yeux:pirate"]');
    return { patch: !!g && g.parentNode.getAttribute('visibility') !== 'hidden', normaux: getComputedStyle(s.querySelector('.perso-oeil path')).visibility,
      dessus: !!g && !!(s.querySelectorAll('.perso-oeil')[1].compareDocumentPosition(g) & Node.DOCUMENT_POSITION_FOLLOWING) };
  });
  check(pirate.patch && pirate.normaux === 'visible' && pirate.dessus, 'cache-œil : posé par-dessus, les yeux du dessin restent', pirate);
  await page.locator('.pe-piece[aria-label="Heureux"]').click(); await W(300);
  const yeuxVus = await page.evaluate(() => {
    const s = document.querySelector('.pe-perso .perso');
    return { piece: !!s.querySelector('[data-piece="yeux:heureux"]') && s.querySelector('[data-piece="yeux:heureux"]').parentNode.getAttribute('visibility') !== 'hidden', normaux: getComputedStyle(s.querySelector('.perso-oeil path')).visibility };
  });
  check(yeuxVus.piece && yeuxVus.normaux === 'hidden' && !(await porte('.pe-perso', 'yeux:pirate')), 'les yeux choisis remplacent les yeux du dessin (et le cache-œil)', yeuxVus);
  // Cou et habits : portés sur le corps, sous les yeux ; ils se tassent avec lui quand il saute.
  await page.locator('.pe-onglet[data-onglet="cou"]').click(); await W(300);
  check(await page.locator('.pe-piece').count() === 4 && await page.locator('.pe-piece[data-piece="chaine"] [data-piece="cou:chaine"]').count() === 1, 'onglet Cou : « Rien » + 3 colliers');
  await page.locator('.pe-piece[data-piece="chaine"]').click(); await W(200);
  await page.locator('.pe-onglet[data-onglet="habits"]').click(); await W(300);
  check(await page.locator('.pe-piece').count() === 4 && await page.locator('.pe-piece[data-piece="gilet"] [data-piece="habits:gilet"]').count() === 1, 'onglet Habits : « Rien » + 3 habits');
  check(!(await page.locator('.pe-teintes').isVisible()), 'rien porté : pas de « Sa couleur »');
  await page.locator('.pe-piece[data-piece="gilet"]').click(); await W(300);
  check(await page.locator('.pe-teintes').isVisible() && await page.locator('.pe-teinte[aria-pressed="true"]').getAttribute('aria-label') === 'Bleu ciel', 'gilet : « Sa couleur », celle du corps (pas celle de la casquette)');
  await page.locator('.pe-teinte[aria-label="Noir"]').click(); await W(300);
  const gilet = await dominante(page, '.pe-perso [data-piece="habits:gilet"]', true);
  check(!!gilet && Math.max(...[1, 3, 5].map((i) => parseInt(gilet.slice(i, i + 2), 16))) < 110, 'gilet noir', gilet);
  await shot(page, 'perso-teintes');
  const cadreHabits = (await page.locator('.pe-piece[data-piece="calecon"] .perso').getAttribute('viewBox')).split(' ').map(Number);
  const [hx, hy, hw, hh] = cadreHabits;
  check(hx <= -33 && hy <= -61 && hx + hw >= 37 && hy + hh >= -16 && hh < 130, 'vignette du caleçon : cadrée sur le caleçon (et le ventre)', cadreHabits);
  await page.locator('.pe-piece[data-piece="calecon"]').click(); await W(300);
  check(await porte('.pe-perso', 'habits:calecon') === 1 && await porte('.pe-perso', 'cou:chaine') === 1, 'chaîne et caleçon portés');
  const corpsSuivi = await page.evaluate(async () => {
    const s = document.querySelector('.pe-perso .perso'), corps = s.querySelector('.perso-couleur').parentNode;
    const g = s.querySelector('[data-piece="habits:calecon"]'), yeux = s.querySelector('.perso-oeil');
    const sous = !!(g.compareDocumentPosition(yeux) & Node.DOCUMENT_POSITION_FOLLOWING);
    s.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    const vus = [];
    for (let i = 0; i < 12; i++) { await new Promise((r) => setTimeout(r, 40)); vus.push([g.getAttribute('transform'), corps.getAttribute('transform')]); }
    return { sous, pareils: vus.every(([a, b]) => a === b), bouge: new Set(vus.map(([a]) => a)).size > 2 };
  });
  check(corpsSuivi.sous && corpsSuivi.pareils && corpsSuivi.bouge, 'les habits passent sous les yeux et suivent exactement le corps pendant le saut', corpsSuivi);
  await page.locator('.pe-piece[data-piece="aucune"]').click(); await W(200);
  await page.locator('.pe-onglet[data-onglet="cou"]').click(); await W(200);
  await page.locator('.pe-piece[data-piece="aucune"]').click(); await W(200);
  check(!(await porte('.pe-perso', 'habits:calecon')) && !(await porte('.pe-perso', 'cou:chaine')), '« Rien » les retire');
  await page.locator('.pe-onglet[data-onglet="barbe"]').click(); await W(300);
  await page.locator('.pe-piece[data-piece="moustache"]').click(); await W(200);
  await page.locator('.pe-onglet[data-onglet="tete"]').click(); await W(300);
  check(await page.locator('.pe-piece[data-piece="bonnet"] [data-piece="tete:bonnet"]').count() === 1 && !(await page.locator('.pe-piece [data-piece="barbe:moustache"]').count()), 'chaque vignette ne montre que sa pièce (pas la moustache des autres onglets)');
  const vb = await page.locator('.pe-piece[data-piece="aureole"] .perso').getAttribute('viewBox');
  const [, vy, vw, vh] = vb.split(' ').map(Number);
  check(vw === vh && vw < 85 && vy < -206, 'vignette cadrée sur sa pièce (auréole en entier, de près)', vb);
  const grille = await page.evaluate(() => { const c = document.querySelector('.pe-contenu'); return { h: c.scrollHeight > c.clientHeight, l: c.scrollWidth <= c.clientWidth + 1, colonnes: getComputedStyle(c.querySelector('.pe-pieces, .pe-couleurs')).gridTemplateColumns.split(' ').length }; });
  check(grille.h && grille.l && grille.colonnes >= 4, 'la grille défile vers le bas (pas de côté), au moins 4 colonnes', grille);
  // Une pièce posée : petites étoiles autour du personnage, coche sur la vignette.
  await page.locator('.pe-piece[data-piece="cornes"]').click(); await W(120);
  check(await page.locator('.pe-scene .pe-eclat').count() > 0 && await porte('.pe-perso', 'tete:cornes') === 1, 'pièce posée : des étoiles jaillissent, il porte les cornes');
  await page.locator('.pe-piece[data-piece="bonnet"]').click(); await W(200);
  await page.locator('.pe-piece[data-piece="aucune"]').click(); await W(300);
  check(!(await porte('.pe-perso', 'tete:casquette')) && await porte('.pe-perso', 'barbe:moustache') === 1, '« Rien » retire la casquette, la moustache reste');
  await page.locator('.pe-piece[data-piece="chapeau"]').click(); await W(300);
  const garde = await page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:perso')));
  check(JSON.stringify(garde, Object.keys(garde).sort()) === '{"barbe":"moustache","couleur":"ciel","teintes":{"tete":"bleu"},"tete":"chapeau","yeux":"heureux"}', 'pièces gardées (clé « perso »)', garde);
  const okBas = await page.locator('.pe-ok').boundingBox();
  check(okBas && okBas.y + okBas.height <= 664 && await page.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight + 1), 'onglet des pièces : tout tient encore dans l\'écran', okBas);
  await shot(page, 'perso-pieces');
  await page.locator('.pe-ok').click();
  await page.waitForSelector('.home-head .perso-btn .perso'); await W(400);
  check(await page.evaluate(() => location.hash) === '' && await fill('.perso-btn') === CIEL, '« C\'est moi ! » ramène à l\'accueil, sa tête a la nouvelle couleur');
  check(await porte('.perso-btn', 'tete:chapeau') === 1 && await porte('.perso-btn', 'yeux:heureux') === 1, 'sa tête de l\'accueil porte le chapeau et les yeux choisis');

  // Retour du téléphone : on revient aussi à l'accueil ; le choix est retrouvé en revenant.
  await btn.click(); await page.waitForSelector('.pe-ecran .perso'); await W(200);
  check(await page.inputValue('.pe-champ') === 'Léa' && await fill('.pe-perso') === CIEL && await porte('.pe-perso', 'tete:chapeau') === 1, 'en revenant, prénom, couleur et pièces sont retrouvés');
  await page.goBack(); await page.waitForSelector('.home-head .perso-btn .perso');
  check(!(await page.locator('.pe-ecran').count()), 'Retour ramène à l\'accueil');

  // Valeurs abîmées ou inconnues : le personnage par défaut, sans erreur.
  for (const v of ['{"couleur":"noir"}', '"rouge"', 'pas du json', 'null', '[1,2]']) {
    await page.evaluate((x) => localStorage.setItem('ambiance:perso', x), v);
    await page.goto('http://app.test/#/perso'); await page.waitForSelector('.pe-ecran .perso');
    check(await fill('.pe-perso') === ROUGE && await page.locator('.pe-coul[aria-pressed="true"]').getAttribute('aria-label') === 'Rouge', 'valeur inconnue → personnage par défaut : ' + v);
  }
  // Pièces inconnues ou abîmées : retirées, les bonnes gardées.
  await page.evaluate(() => localStorage.setItem('ambiance:perso', '{"couleur":"ciel","tete":"sombrero","yeux":42,"barbe":"moustache","habits":{},"nez":"clown"}'));
  await page.goto('http://app.test/#/perso'); await page.waitForSelector('.pe-ecran .perso'); await W(300);
  const pieces = await page.locator('.pe-perso .perso [data-piece]').evaluateAll((l) => l.map((g) => g.dataset.piece).filter((x) => x !== 'triste'));
  check(await fill('.pe-perso') === CIEL && pieces.join() === 'barbe:moustache', 'pièces inconnues retirées, couleur et moustache gardées', pieces);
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
  await n.page.locator('.pe-hasard').click(); await W(200);
  const auHasard = await n.page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:perso')));
  check(auHasard.couleur !== 'vert' && await n.page.locator('.pe-perso .perso-couleur').getAttribute('fill') !== '#5fce4b', '« Au hasard » : nouvelle couleur (et pièces tirées au sort), gardée', auHasard);
  check(await n.page.evaluate(() => document.documentElement.scrollWidth) <= 320, '320 px : le bouton « Au hasard » ne fait rien dépasser');
  await shot(n.page, 'perso-320');
  check(!n.errors.length, 'aucune erreur (320 px)', n.errors);
  await n.browser.close();
});
