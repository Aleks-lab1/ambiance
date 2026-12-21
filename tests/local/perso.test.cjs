// Personnage des joueurs (js/perso.js, écran « Ton personnage » js/perso-ecran.js) : bouton de l'accueil avec sa tête,
// prénom, couleur et pièces (yeux, tête, barbe, bouche, oreilles, cou, habits ; plusieurs à la fois, couleur de chaque
// pièce qui se colore) gardés dans le téléphone, saut quand on le touche, regard qui suit le doigt, valeurs abîmées,
// écran étroit, animations réduites.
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
    if (tous === 'sansContour' && Math.max(d[i], d[i + 1], d[i + 2]) < 40) continue; // le contour noir du dessin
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
  check(await page.locator('.pe-coul').count() === 25 && await page.locator('.pe-coul[aria-pressed="true"]').getAttribute('aria-label') === 'Rouge', '25 couleurs (noir, brun… compris), la rouge choisie');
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
  check(onglets.join(',') === 'Couleur,Cheveux,Yeux,Tête,Barbe,Bouche,Oreilles,Cou,Habits,Effets' && await page.locator('.pe-onglet[aria-selected="true"]').innerText() === 'Couleur', '10 onglets (dont « Effets »), « Couleur » ouvert', onglets);
  const coupes = await page.locator('.pe-onglet').evaluateAll((l) => l.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
  check(!coupes.length, 'aucun nom d\'onglet coupé (la barre défile de côté s\'il le faut)', coupes);
  await page.locator('.pe-onglet[data-onglet="tete"]').click(); await W(300);
  check(await page.locator('.pe-piece').count() === 17 && await page.locator('.pe-piece[aria-pressed="true"]').getAttribute('aria-label') === 'Rien', 'onglet Tête : « Rien » + 16 pièces, « Rien » choisi');
  check(await page.locator('.pe-piece[data-piece="casquette"] [data-piece="tete:casquette"]').count() === 1, 'chaque petite tête porte sa pièce');
  const porte = (sel, piece) => page.locator(`${sel} .perso [data-piece="${piece}"]`).count();
  const presses = () => page.locator('.pe-piece[aria-pressed="true"]').evaluateAll((l) => l.map((b) => b.dataset.piece).join());
  const nb = (o) => page.locator(`.pe-onglet[data-onglet="${o}"] .pe-nb`).evaluate((e) => (e.hidden ? '' : e.textContent));
  await page.locator('.pe-piece[data-piece="casquette"]').click(); await W(300);
  check(await porte('.pe-perso', 'tete:casquette') === 1 && await presses() === 'casquette', 'la casquette touchée : il la porte');
  check(await nb('tete') === '1' && await nb('yeux') === '', 'onglet Tête : « 1 » pièce portée (rien sur les autres)');
  const casq = await dominante(page, '.pe-perso [data-piece="tete:casquette"]');
  check(proche(casq, CIEL), 'la casquette rouge prend la couleur du joueur', casq);
  // « Couleur » : sous la grille ; la casquette change de couleur, pas le corps ; sa vignette aussi.
  const teintesVues = () => page.locator('.pe-teintes:not([hidden]) .pe-teinte:not([hidden])').count();
  const teinteChoisie = () => page.locator('.pe-teintes:not([hidden]) .pe-teinte[aria-pressed="true"]').getAttribute('aria-label');
  const pour = () => page.locator('.pe-teintes:not([hidden]) .pe-pour').evaluateAll((l) => l.map((b) => b.textContent + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join());
  check(await page.locator('.pe-teintes').isVisible() && await teintesVues() === 25 && await teinteChoisie() === 'Bleu ciel' && await pour() === 'Casquette*',
    '« Couleur » de la casquette (25 couleurs) sous la grille, celle du corps choisie');
  const tb = await page.locator('.pe-teintes').boundingBox(), cb = await page.locator('.pe-contenu').boundingBox();
  check(tb && cb && tb.y + tb.height <= cb.y + cb.height + 1 && tb.y > cb.y, '« Couleur » visible dans la feuille sans défiler (collé en bas)', { tb, cb });
  await page.locator('.pe-teinte[aria-label="Bleu"]').click(); await W(300);
  const casqBleue = await dominante(page, '.pe-perso [data-piece="tete:casquette"]');
  check(proche(casqBleue, BLEU) && await fill('.pe-perso') === CIEL, 'casquette en bleu, le corps reste bleu ciel', casqBleue);
  check(proche(await dominante(page, '.pe-piece[data-piece="casquette"] [data-piece="tete:casquette"]'), BLEU) &&
    proche(await dominante(page, '.pe-piece[data-piece="bonnet"] [data-piece="tete:bonnet"]'), CIEL), 'sa vignette aussi (le bonnet, lui, garde la couleur du corps)');
  check(await page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:perso')).teintes.casquette) === 'bleu', 'couleur de la pièce gardée (teintes)');
  // Plusieurs pièces à la fois : la couronne en plus de la casquette ; la toucher encore l'enlève.
  await page.locator('.pe-piece[data-piece="couronne"]').click(); await W(300);
  check(await porte('.pe-perso', 'tete:couronne') === 1 && await porte('.pe-perso', 'tete:casquette') === 1 && await presses() === 'casquette,couronne' && await nb('tete') === '2',
    'plusieurs pièces : couronne ET casquette portées, les deux cochées, « 2 » sur l\'onglet');
  check(await pour() === 'Casquette*', 'la couronne n\'a pas de couleur à choisir : « Couleur » reste celle de la casquette');
  await page.locator('.pe-piece[data-piece="couronne"]').click(); await W(300);
  check(!(await porte('.pe-perso', 'tete:couronne')) && await porte('.pe-perso', 'tete:casquette') === 1 && await presses() === 'casquette', 'la couronne touchée encore : enlevée, la casquette reste');
  // Deux pièces qui se colorent : on choisit laquelle.
  await page.locator('.pe-piece[data-piece="bonnet"]').click(); await W(300);
  check(await pour() === 'Casquette,Bonnet*' && await teinteChoisie() === 'Bleu ciel', 'casquette et bonnet : « Couleur » du bonnet (le dernier touché), celle du corps');
  await page.locator('.pe-teinte[aria-label="Brun"]').click(); await W(300);
  const bonnetBrun = await dominante(page, '.pe-perso [data-piece="tete:bonnet"]', true);
  check(proche(bonnetBrun, '#8a5a33') && proche(await dominante(page, '.pe-perso [data-piece="tete:casquette"]'), BLEU), 'bonnet brun, la casquette reste bleue', bonnetBrun);
  await page.locator('.pe-pour', { hasText: 'Casquette' }).click(); await W(200);
  check(await pour() === 'Casquette*,Bonnet' && await teinteChoisie() === 'Bleu', 'on touche « Casquette » : sa couleur à elle (bleu)');
  await page.locator('.pe-piece[data-piece="bonnet"]').click(); await W(300);
  check(!(await porte('.pe-perso', 'tete:bonnet')) && await pour() === 'Casquette*', 'bonnet enlevé');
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
  check(await presses() === 'aucune,pirate', 'cache-œil avec les yeux normaux : « Normaux » reste coché');
  await page.locator('.pe-piece[aria-label="Heureux"]').click(); await W(300);
  const yeuxVus = await page.evaluate(() => {
    const s = document.querySelector('.pe-perso .perso');
    return { piece: !!s.querySelector('[data-piece="yeux:heureux"]') && s.querySelector('[data-piece="yeux:heureux"]').parentNode.getAttribute('visibility') !== 'hidden', normaux: getComputedStyle(s.querySelector('.perso-oeil path')).visibility };
  });
  check(yeuxVus.piece && yeuxVus.normaux === 'hidden' && await porte('.pe-perso', 'yeux:pirate') === 1, 'les yeux choisis remplacent les yeux du dessin, le cache-œil reste', yeuxVus);
  await page.locator('.pe-piece[aria-label="Fatigué"]').click(); await W(300);
  check(await presses() === 'fatigue,pirate' && !(await porte('.pe-perso', 'yeux:heureux')), 'une seule paire d\'yeux : « Fatigué » remplace « Heureux »');
  await page.locator('.pe-piece[aria-label="Heureux"]').click(); await W(200);
  await page.locator('.pe-piece[aria-label="Cache-œil"]').click(); await W(300);
  check(await presses() === 'heureux' && !(await porte('.pe-perso', 'yeux:pirate')), 'cache-œil touché encore : enlevé');
  // Cou et habits : portés sur le corps, sous les yeux ; ils se tassent avec lui quand il saute. Plusieurs à la fois.
  await page.locator('.pe-onglet[data-onglet="cou"]').click(); await W(300);
  check(await page.locator('.pe-piece').count() === 4 && await page.locator('.pe-piece[data-piece="chaine"] [data-piece="cou:chaine"]').count() === 1, 'onglet Cou : « Rien » + 3 colliers');
  await page.locator('.pe-piece[data-piece="chaine"]').click(); await W(200);
  await page.locator('.pe-piece[data-piece="pendentif"]').click(); await W(200);
  check(await porte('.pe-perso', 'cou:chaine') === 1 && await porte('.pe-perso', 'cou:pendentif') === 1, 'deux colliers à la fois');
  await page.locator('.pe-onglet[data-onglet="habits"]').click(); await W(300);
  check(await page.locator('.pe-piece').count() === 24 && await page.locator('.pe-piece[data-piece="gilet"] [data-piece="habits:gilet"]').count() === 1, 'onglet Habits : « Rien » + 23 habits');
  check(!(await page.locator('.pe-teintes').isVisible()), 'rien porté : pas de « Couleur »');
  await page.locator('.pe-piece[data-piece="tshirt"]').click(); await W(300);
  check(await page.locator('.pe-teintes').isVisible() && await teinteChoisie() === 'Bleu ciel' && await pour() === 'T-shirt*', 't-shirt : « Couleur », celle du corps (pas celle de la casquette)');
  // Veste en jean : elle garde son bleu tant qu'on n'a pas choisi (« D'origine ») ; par-dessus le t-shirt.
  await page.locator('.pe-piece[data-piece="jean"]').click(); await W(300);
  check(await pour() === 'T-shirt,Veste en jean*' && await teinteChoisie() === 'D\'origine' && await teintesVues() === 26, 'veste en jean : « D\'origine » en plus, choisi');
  const jean0 = await dominante(page, '.pe-perso [data-piece="habits:jean"]', 'sansContour');
  await page.locator('.pe-teinte[aria-label="Noir"]').click(); await W(300);
  const jeanNoir = await dominante(page, '.pe-perso [data-piece="habits:jean"]', 'sansContour');
  const rvb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  check(!!jean0 && rvb(jean0)[2] > rvb(jean0)[0] + 20 && !!jeanNoir && Math.max(...[1, 3, 5].map((i) => parseInt(jeanNoir.slice(i, i + 2), 16))) < 110, 'veste en jean bleue, puis noire', [jean0, jeanNoir]);
  await page.locator('.pe-teinte[aria-label="D\'origine"]').click(); await W(300);
  check(await dominante(page, '.pe-perso [data-piece="habits:jean"]', 'sansContour') === jean0 && !(await page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:perso')).teintes.jean)), '« D\'origine » : son bleu revient');
  await shot(page, 'perso-teintes');
  const cadreHabits = (await page.locator('.pe-piece[data-piece="calecon"] .perso').getAttribute('viewBox')).split(' ').map(Number);
  const [hx, hy, hw, hh] = cadreHabits;
  check(hx <= -33 && hy <= -55 && hx + hw >= 37 && hy + hh >= -10 && hh < 140, 'vignette du caleçon : cadrée sur le caleçon (et le ventre)', cadreHabits);
  await page.locator('.pe-piece[data-piece="calecon"]').click(); await W(300);
  check(await porte('.pe-perso', 'habits:calecon') === 1 && await porte('.pe-perso', 'cou:chaine') === 1, 'chaîne et caleçon portés');
  // Ordre des couches : le caleçon (choisi en dernier) sous le t-shirt, le t-shirt sous la veste.
  const couches = await page.evaluate(() => [...document.querySelectorAll('.pe-perso .perso [data-piece^="habits:"]')].map((g) => g.dataset.piece.slice(7)).join());
  check(couches === 'calecon,tshirt,jean', 'habits superposés : caleçon, t-shirt, veste', couches);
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
  check(await nb('habits') === '' && await presses() === 'aucune', '« Rien » enlève tous les habits');
  await page.locator('.pe-onglet[data-onglet="cou"]').click(); await W(200);
  await page.locator('.pe-piece[data-piece="aucune"]').click(); await W(200);
  check(!(await porte('.pe-perso', 'habits:calecon')) && !(await porte('.pe-perso', 'habits:jean')) && !(await porte('.pe-perso', 'cou:chaine')) && !(await porte('.pe-perso', 'cou:pendentif')), '« Rien » les retire');
  // Cheveux : une seule coiffure à la fois, sa couleur dessinée (« D'origine ») puis une autre couleur.
  await page.locator('.pe-onglet[data-onglet="cheveux"]').click(); await W(300);
  check(await page.locator('.pe-piece').count() === 39 && await page.locator('.pe-piece[data-piece="long"] [data-piece="cheveux:long"]').count() === 1, 'onglet Cheveux : « Rien » + 38 coiffures (deux planches), chacune sur sa vignette');
  await page.locator('.pe-piece[data-piece="long"]').click(); await W(300);
  await page.locator('.pe-piece[data-piece="afro"]').click(); await W(300);
  check(await porte('.pe-perso', 'cheveux:afro') === 1 && !(await porte('.pe-perso', 'cheveux:long')) && await presses() === 'afro', 'une coiffure remplace l\'autre');
  check(await teinteChoisie() === 'D\'origine', 'cheveux : « D\'origine » choisi (couleur du dessin)');
  const afro0 = await dominante(page, '.pe-perso [data-piece="cheveux:afro"]', 'sansContour');
  await page.locator('.pe-teintes:not([hidden]) .pe-teinte[data-couleur="orange"]').click(); await W(400);
  const afroOrange = await dominante(page, '.pe-perso [data-piece="cheveux:afro"]', 'sansContour');
  check(!!afroOrange && afroOrange !== afro0 && rvb(afroOrange)[0] > rvb(afroOrange)[2] + 80, 'cheveux orange', [afro0, afroOrange]);
  check(await page.evaluate(() => { const p = JSON.parse(localStorage.getItem('ambiance:perso')); return p.cheveux.join() === 'afro' && p.teintes.afro === 'orange'; }), 'coiffure et sa couleur gardées');
  await page.locator('.pe-piece[data-piece="aucune"]').click(); await W(200);
  check(!(await porte('.pe-perso', 'cheveux:afro')), '« Rien » enlève la coiffure');
  await page.locator('.pe-onglet[data-onglet="barbe"]').click(); await W(300);
  await page.locator('.pe-piece[data-piece="moustache"]').click(); await W(200);
  // Bouche : la cigarette, avec la moustache.
  await page.locator('.pe-onglet[data-onglet="bouche"]').click(); await W(300);
  check(await page.locator('.pe-piece').count() === 18, 'onglet Bouche : « Rien » + 17 objets (cigarette, cigare, sucette…)');
  await page.locator('.pe-piece[data-piece="cigarette"]').click(); await W(200);
  check(await porte('.pe-perso', 'bouche:cigarette') === 1 && await porte('.pe-perso', 'barbe:moustache') === 1, 'cigarette et moustache portées');
  await page.locator('.pe-piece[data-piece="cigarette"]').click(); await W(200);
  // Cheveux de la 2e planche (mode « coiffure ») : leur couleur se choisit (« D'origine » = le brun du dessin) ; avec un
  // chapeau par-dessus.
  await page.locator('.pe-onglet[data-onglet="cheveux"]').click(); await W(300);
  await page.locator('.pe-piece[data-piece="grandafro"]').click(); await W(300);
  check(await porte('.pe-perso', 'cheveux:grandafro') === 1 && await pour() === 'Grand afro*' && await teinteChoisie() === 'D\'origine', 'grand afro porté, sa couleur se choisit (« D\'origine » choisi)');
  const gafro0 = await dominante(page, '.pe-perso [data-piece="cheveux:grandafro"]', 'sansContour');
  await page.locator('.pe-teintes .pe-teinte[aria-label="Jaune"]').click(); await W(400);
  const afroJaune = await dominante(page, '.pe-perso [data-piece="cheveux:grandafro"]', 'sansContour');
  const clair = (c) => !!c && [1, 3, 5].reduce((n, i) => n + parseInt(c.slice(i, i + 2), 16), 0) / 3;
  check(clair(gafro0) < 80 && clair(afroJaune) > 140 && await page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:perso')).teintes.grandafro) === 'jaune', 'cheveux bruns, puis blonds (gardé)', [gafro0, afroJaune]);
  const ordreCh = await page.evaluate(() => [...document.querySelectorAll('.pe-perso .perso [data-piece]')].map((g) => g.dataset.piece).filter((x) => /^(cheveux|tete):/.test(x)).join());
  await page.locator('.pe-onglet[data-onglet="tete"]').click(); await W(300);
  await page.locator('.pe-piece[data-piece="bonnet"]').click(); await W(300);
  const ordreCh2 = await page.evaluate(() => [...document.querySelectorAll('.pe-perso .perso [data-piece]')].map((g) => g.dataset.piece).filter((x) => /^(cheveux|tete):/.test(x)));
  check(ordreCh.startsWith('cheveux:grandafro') && ordreCh2.indexOf('cheveux:grandafro') >= 0 && ordreCh2.indexOf('cheveux:grandafro') < ordreCh2.indexOf('tete:bonnet'), 'le bonnet passe par-dessus les cheveux', ordreCh2);
  await page.locator('.pe-piece[data-piece="bonnet"]').click(); await W(200);
  await page.locator('.pe-onglet[data-onglet="cheveux"]').click(); await W(300);
  await page.locator('.pe-piece[data-piece="aucune"]').click(); await W(200);
  check(!(await porte('.pe-perso', 'cheveux:grandafro')), '« Rien » enlève les cheveux');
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
  await page.locator('.pe-piece[data-piece="aucune"]').click(); await W(300);
  check(!(await porte('.pe-perso', 'tete:casquette')) && !(await porte('.pe-perso', 'tete:cornes')) && await porte('.pe-perso', 'barbe:moustache') === 1, '« Rien » retire la casquette et les cornes, la moustache reste');
  await page.locator('.pe-piece[data-piece="chapeau"]').click(); await W(300);
  const garde = await page.evaluate(() => localStorage.getItem('ambiance:perso'));
  check(garde === '{"couleur":"ciel","yeux":["heureux"],"tete":["chapeau"],"barbe":["moustache"],"teintes":{"afro":"orange","grandafro":"jaune","casquette":"bleu","bonnet":"brun"}}', 'pièces gardées (clé « perso » ; la couleur des cheveux reste gardée)', garde);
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

  // Effets (lot 3.5) : verrouillés tant que le record n'est pas là (condition et avancée), débloqués avec les statistiques gardées
  // dans le téléphone, choix gardé dans le personnage, « Au hasard » n'y touche pas, déblocage gardé même si on efface les stats.
  const STAT = (o) => JSON.stringify({ parties: 4, victoires: 0, morts: 4, vieTotale: 200, vieMax: 0, mesureTotale: 900, mesureMax: 0, causes: {}, modes: {}, ...o });
  const perso = () => page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:perso') || 'null'));
  const carte = (jeu, id) => page.locator(`.pe-effet[data-jeu="${jeu}"][data-effet="${id}"]`);
  await page.evaluate(() => {
    for (const k of ['stats:slither', 'stats:conquete', 'effets:debloques']) localStorage.removeItem('ambiance:' + k);
    localStorage.setItem('ambiance:perso', '{"couleur":"ciel"}');
  });
  await page.goto('http://app.test/#/perso'); await page.waitForSelector('.pe-ecran .perso'); await W(300);
  await page.locator('.pe-onglet[data-onglet="effets"]').click(); await W(400);
  check(await page.locator('.pe-effet').count() === 8 && await page.locator('.pe-effet[data-etat="verrou"]').count() === 6 && await page.locator('.pe-cadenas').count() === 6,
    'Effets : 2 blocs (Slither.io, Paper.io), « Aucun » + 3 effets chacun, les 6 effets verrouillés ont un cadenas');
  check(await page.locator('.pe-effet[aria-pressed="true"]').count() === 2 && await carte('slither', 'aucun').getAttribute('aria-pressed') === 'true' && await carte('conquete', 'aucun').getAttribute('aria-pressed') === 'true',
    'Effets : « Aucun » choisi dans chaque jeu');
  const cond = await carte('slither', 'or').innerText();
  check(/Atteins 3 m de long/.test(cond) && /0 \/ 300 cm/.test(cond) && /Contour doré/.test(cond), 'effet verrouillé : sa condition et son avancée (« 0 / 300 cm »)', cond);
  check(/10 %/.test(await carte('conquete', 'pois').innerText()) && /0 \/ 1 victoire/.test(await carte('conquete', 'aura').innerText()), 'Paper.io : « 0 / 10 % » et « 0 / 1 victoire »');
  check(await carte('slither', 'or').getAttribute('aria-disabled') === 'true' && /verrouillé/.test(await carte('slither', 'or').getAttribute('aria-label')), 'effet verrouillé : aria-disabled et « verrouillé » pour les lecteurs d\'écran');
  await carte('slither', 'or').click({ force: true }); await W(250); // aria-disabled : Playwright le croit inactif, un doigt le touche
  check(await carte('slither', 'or').getAttribute('aria-pressed') === 'false' && !(await perso()).effets && /3 m de long/.test(await page.locator('#toasts .toast').last().innerText()), 'toucher un effet verrouillé : rien n\'est choisi, un message rappelle la condition');
  check(await page.locator('.pe-effet-neuf').count() === 0, 'rien de « Nouveau » sans record');

  // Records posés : « Contour doré » et « Traînée d'étoiles » (Slither.io) et « Aura brillante » (1 victoire) se débloquent.
  await page.evaluate((st) => {
    localStorage.setItem('ambiance:stats:slither', st.sl); localStorage.setItem('ambiance:stats:conquete', st.cq);
  }, { sl: STAT({ vieMax: 82, mesureMax: 360 }), cq: STAT({ victoires: 1, mesureMax: 6 }) });
  await page.goto('http://app.test/#/perso'); await page.waitForSelector('.pe-ecran .perso'); await W(300);
  await page.locator('.pe-onglet[data-onglet="effets"]').click(); await W(400);
  const etats = await page.locator('.pe-effet').evaluateAll((l) => l.map((e) => e.dataset.jeu + ':' + e.dataset.effet + '=' + e.dataset.etat));
  check(etats.join() === 'slither:aucun=libre,slither:or=libre,slither:etoiles=libre,slither:arc=verrou,conquete:aucun=libre,conquete:pois=verrou,conquete:etoile=verrou,conquete:aura=libre',
    'avec les records : or, étoiles et aura débloqués, arc-en-ciel / pois / étoilé encore verrouillés', etats);
  check(/360 \/ 600 cm/.test(await carte('slither', 'arc').innerText()) && /6 \/ 10 %/.test(await carte('conquete', 'pois').innerText()), 'avancée vers le suivant : « 360 / 600 cm », « 6 / 10 % »');
  check(await page.locator('.pe-effet-neuf').count() === 3, 'les 3 effets tout juste gagnés ont leur pastille « Nouveau »');
  const gardes = await page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:effets:debloques')));
  check(JSON.stringify(gardes) === '{"slither":["or","etoiles"],"conquete":["aura"]}', 'déblocages gardés dans le téléphone', gardes);
  const svgOr = await carte('slither', 'or').locator('.pe-zone').innerHTML();
  check(svgOr.includes('#45b8ff') && svgOr.includes('#ffd24a'), 'aperçu à la couleur du personnage (ciel) avec le liseré doré');
  await carte('slither', 'or').click(); await W(250);
  check(await carte('slither', 'or').getAttribute('aria-pressed') === 'true' && await carte('slither', 'aucun').getAttribute('aria-pressed') === 'false' && JSON.stringify((await perso()).effets) === '{"slither":"or"}',
    'Contour doré choisi : coche, « Aucun » décoché, gardé dans le personnage');
  check(await page.locator('.pe-effets .pe-eclat, .pe-scene .pe-eclat').count() > 0, 'des étoiles jaillissent du grand personnage');
  await carte('conquete', 'aura').click(); await W(250);
  const nbEffets = () => page.locator('.pe-onglet[data-onglet="effets"] .pe-nb').evaluate((e) => (e.hidden ? '' : e.textContent));
  check(JSON.stringify((await perso()).effets) === '{"slither":"or","conquete":"aura"}' && await nbEffets() === '2', 'un effet par jeu : les deux gardés, « 2 » sur l\'onglet');
  await carte('slither', 'etoiles').click(); await W(250);
  check(JSON.stringify((await perso()).effets) === '{"slither":"etoiles","conquete":"aura"}' && await carte('slither', 'or').getAttribute('aria-pressed') === 'false', 'un seul effet par jeu : « Traînée d\'étoiles » remplace le contour doré');
  await carte('slither', 'etoiles').click(); await W(250);
  check(JSON.stringify((await perso()).effets) === '{"conquete":"aura"}' && await nbEffets() === '1' && await carte('slither', 'aucun').getAttribute('aria-pressed') === 'true', 'toucher l\'effet choisi le retire (« Aucun » revient, « 1 » sur l\'onglet)');
  await page.locator('.pe-coul, .pe-onglet[data-onglet="couleur"]').first().click(); await W(200);
  await page.locator('.pe-coul[aria-label="Vert"]').click(); await W(200);
  await page.locator('.pe-onglet[data-onglet="effets"]').click(); await W(300);
  check((await carte('slither', 'or').locator('.pe-zone').innerHTML()).includes('#5fce4b'), 'changer la couleur du personnage change la couleur des aperçus');
  await page.locator('.pe-hasard').click(); await W(300);
  const apresHasard = await perso();
  check(apresHasard.effets && apresHasard.effets.conquete === 'aura', '« Au hasard » ne touche pas aux effets', apresHasard);
  await shot(page, 'perso-effets');

  // Les déblocages restent gardés même si les statistiques sont effacées ; un effet qu'on n'a pas gagné n'est pas proposé.
  await page.evaluate(() => { localStorage.removeItem('ambiance:stats:slither'); localStorage.removeItem('ambiance:stats:conquete'); });
  await page.goto('http://app.test/#/perso'); await page.waitForSelector('.pe-ecran .perso'); await W(300);
  await page.locator('.pe-onglet[data-onglet="effets"]').click(); await W(400);
  check(await carte('slither', 'or').getAttribute('data-etat') === 'libre' && await carte('conquete', 'aura').getAttribute('data-etat') === 'libre' && await carte('slither', 'arc').getAttribute('data-etat') === 'verrou',
    'statistiques effacées : les effets déjà gagnés restent débloqués, les autres restent verrouillés');
  // Réglages d'effets abîmés ou inconnus : retirés, sans erreur.
  await page.evaluate(() => localStorage.setItem('ambiance:perso', '{"couleur":"ciel","effets":{"slither":"inconnu","conquete":5,"autre":"or","__proto__":{"x":1}}}'));
  await page.goto('http://app.test/#/perso'); await page.waitForSelector('.pe-ecran .perso'); await W(300);
  await page.locator('.pe-onglet[data-onglet="effets"]').click(); await W(300);
  check(await page.locator('.pe-effet[aria-pressed="true"]').count() === 2 && await carte('slither', 'aucun').getAttribute('aria-pressed') === 'true', 'effets inconnus ou abîmés : « Aucun » partout');
  await page.evaluate(() => { localStorage.removeItem('ambiance:effets:debloques'); localStorage.setItem('ambiance:perso', '{"couleur":"rouge"}'); });

  // Valeurs abîmées ou inconnues : le personnage par défaut, sans erreur.
  for (const v of ['{"couleur":"fluo"}', '"rouge"', 'pas du json', 'null', '[1,2]']) {
    await page.evaluate((x) => localStorage.setItem('ambiance:perso', x), v);
    await page.goto('http://app.test/#/perso'); await page.waitForSelector('.pe-ecran .perso');
    check(await fill('.pe-perso') === ROUGE && await page.locator('.pe-coul[aria-pressed="true"]').getAttribute('aria-label') === 'Rouge', 'valeur inconnue → personnage par défaut : ' + v);
  }
  // Pièces inconnues ou abîmées : retirées, les bonnes gardées.
  await page.evaluate(() => localStorage.setItem('ambiance:perso', '{"couleur":"ciel","tete":["sombrero","bonnet"],"yeux":42,"barbe":"moustache","habits":{},"nez":"clown"}'));
  await page.goto('http://app.test/#/perso'); await page.waitForSelector('.pe-ecran .perso'); await W(300);
  const pieces = await page.locator('.pe-perso .perso [data-piece]').evaluateAll((l) => l.map((g) => g.dataset.piece).filter((x) => x !== 'triste'));
  check(await fill('.pe-perso') === CIEL && pieces.join() === 'barbe:moustache,tete:bonnet', 'pièces inconnues retirées ; couleur, bonnet et moustache (ancien réglage en texte) gardés', pieces);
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
  await n.page.locator('.pe-onglet[data-onglet="effets"]').click(); await W(500);
  const vis = await n.page.evaluate(() => {
    const b = document.querySelector('.pe-onglet[data-onglet="effets"]').getBoundingClientRect(), l = document.querySelector('.pe-onglets').getBoundingClientRect();
    const cartes = [...document.querySelectorAll('.pe-effet')].map((e) => e.getBoundingClientRect()), c = document.querySelector('.pe-contenu').getBoundingClientRect();
    return { dansBarre: b.left >= l.left - 1 && b.right <= l.right + 1, cartesDansEcran: cartes.every((r) => r.left >= c.left - 1 && r.right <= c.right + 1), large: document.documentElement.scrollWidth };
  });
  check(vis.dansBarre && vis.cartesDansEcran && vis.large <= 320, '320 px, onglet Effets : onglet visible dans la barre, cartes dans l\'écran, rien ne dépasse', vis);
  await shot(n.page, 'perso-320');
  check(!n.errors.length, 'aucune erreur (320 px)', n.errors);
  await n.browser.close();
});
