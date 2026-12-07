// Jeu du radeau : profil télé (?tv=1, SPEC.md §44). Essai court (≈ 1 min) :
// - plein écran, barre de l'appli cachée ; barre de progression, chrono, morts et pseudos dans la zone de sécurité (5 %),
//   textes d'au moins config.tv.texte % de la hauteur ;
// - résolution interne (pixel ratio 1, entre 540 et 1080 lignes), image étirée sur tout l'écran ;
// - télécommande : flèches + OK dans les menus (focus bien visible), touche Retour (touche GoBack, retour du navigateur)
//   qui ferme l'écran ou met en pause, partie à un joueur aux flèches + OK ;
// - régulateur : trop lent → résolution, puis distance d'affichage, puis mode allégé, puis 30 images/s ; une montée de
//   résolution qui fait ramer est annulée ;
// - la physique garde le temps réel même quand l'affichage est lent ; diagnostic en gros avec ?tv=1&debug=1 ;
// - décor découpé en morceaux (SPEC.md §49) : seuls ceux dans le champ sont dessinés, sol simplifié, ≈ 120 appels et
//   120 000 triangles au plus au départ et à l'arrivée ;
// - sans ?tv=1 : rien ne change (barre de l'appli visible, anticrénelage).
const { open } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));
const TELE = { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1.5 };
/** Touche Retour d'une télécommande Android (key « GoBack », code 4). */
const retourTele = (page) => page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'GoBack', keyCode: 4, bubbles: true, cancelable: true })));
const focusTexte = (page) => page.evaluate(() => (document.activeElement ? document.activeElement.textContent.trim() : ''));
const ouvert = (page) => page.evaluate(() => { const e = document.querySelector('.r3d-menu'); return e ? [...e.classList].find((c) => c.startsWith('r3d-ecran-')) : null; });

run(async () => {
  const { browser, page, errors } = await open('?tv=1&debug=1#/radeau', TELE);
  await page.locator('.r3d-ecran-titre').waitFor();
  for (let k = 0; k < 80 && !(await page.evaluate(() => !!window.__radeauMoteur)); k++) await W(250);
  const m = await page.evaluate(() => {
    const r = document.querySelector('.r3d').getBoundingClientRect(), tb = document.querySelector('.topbar');
    const q = window.__radeauMoteur.qualite(), cv = document.querySelector('.r3d-cv');
    return { r: [r.left, r.top, r.width, r.height], topbar: tb ? getComputedStyle(tb).display : 'absent', q, cv: [cv.width, cv.height], diag: document.querySelector('.r3d-diag')?.innerText || '' };
  });
  check(m.r[0] === 0 && m.r[1] === 0 && m.r[2] === 1280 && m.r[3] === 720 && m.topbar === 'none', 'Télé : plein écran, barre de l\'appli cachée', m);
  check(m.q.tv && m.q.tv.hauteur === 720 && m.cv[1] === 720 && m.cv[0] === 1280 && m.q.ratio === 1, 'Télé : résolution interne 720 lignes au départ (pixel ratio 1), étirée sur l\'écran', { q: m.q, cv: m.cv });
  check(/images\/s/.test(m.diag) && /Résolution de rendu : 1280 × 720/.test(m.diag) && /Mode : normal/.test(m.diag) && /Navigateur : \S+ \d+/.test(m.diag) && /WebGL 2 : oui/.test(m.diag), 'Diagnostic : images/s, résolution, mode, navigateur et version, WebGL 2', m.diag);
  const aa = await page.evaluate(() => window.__radeauMoteur && document.querySelector('.r3d-cv').getContext('webgl2').getContextAttributes().antialias);
  check(aa === false, 'Télé : pas d\'anticrénelage');

  // ---------- Télécommande dans les menus ----------
  check(await focusTexte(page) === 'Jouer', 'Titre : le focus est sur « Jouer »');
  await page.keyboard.press('Enter');
  await page.locator('.r3d-ecran-nombre').waitFor();
  check(await focusTexte(page) === '1 joueur', 'Nombre : focus sur « 1 joueur »');
  await page.keyboard.press('ArrowRight');
  check(await focusTexte(page) === '2 joueurs', 'Flèche droite : focus sur « 2 joueurs »');
  await W(400); // fin de la transition
  const ombre = await page.evaluate(() => getComputedStyle(document.activeElement).boxShadow);
  check(/rgb\(255, 255, 255\)/.test(ombre), 'Focus bien visible (contour blanc épais)', ombre);
  await page.keyboard.press('ArrowLeft');
  await retourTele(page);
  check(await ouvert(page) === 'r3d-ecran-titre', 'Retour (télécommande) : nombre → titre');
  await page.keyboard.press('Enter'); await page.locator('.r3d-ecran-nombre').waitFor();
  await page.keyboard.press('Enter'); await page.locator('.r3d-ecran-choix').waitFor();
  const aide = await page.locator('.r3d-aide').innerText();
  check(/OK/.test(aide), 'Choix : l\'aide parle de la touche OK', aide);
  await retourTele(page); await W(450);
  check(await ouvert(page) === 'r3d-ecran-nombre', 'Retour (télécommande) : choix → nombre');
  await page.keyboard.press('Enter'); await page.locator('.r3d-ecran-choix').waitFor(); await W(450);
  await page.keyboard.press('Enter'); // rejoindre (hippo vert)
  await page.keyboard.press('ArrowRight'); // hippo suivant
  const choisi = await page.evaluate(() => [...document.querySelectorAll('.r3d-case')].findIndex((c) => c.classList.contains('prise')));
  check(choisi === 1, 'Choix aux flèches de la télécommande (joueur 1 seul)', choisi);
  await page.keyboard.press('Enter'); // prêt
  for (let k = 0; k < 60 && !(await page.evaluate(() => !!window.__radeau)); k++) await W(200);
  check(await page.evaluate(() => !!window.__radeau && window.__radeau.nbJoueurs === 1), 'Partie à un joueur lancée à la télécommande');

  // ---------- En jeu : zone de sécurité, textes, commandes ----------
  await W(600);
  const z = await page.evaluate(() => {
    const H = innerHeight, Wd = innerWidth, b = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
    const fs = (s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize) / H * 100;
    return { W: Wd, H, barre: b('.r3d-barre'), drapeau: b('.r3d-drapeau'), chrono: b('.r3d-chrono'), morts: b('.r3d-morts'), fChrono: fs('.r3d-chrono'), fNom: fs('.r3d-nom'), fMorts: fs('.r3d-morts') };
  });
  const dedans = (r) => r[0] >= z.W * 0.05 - 0.5 && r[1] >= z.H * 0.05 - 0.5 && r[2] <= z.W * 0.95 + 0.5 && r[3] <= z.H * 0.95 + 0.5;
  check(dedans(z.barre) && dedans(z.drapeau) && dedans(z.chrono) && dedans(z.morts), 'Barre, drapeau, chrono et morts dans la zone de sécurité (5 % des bords)', z);
  check(z.fChrono >= 2.6 && z.fNom >= 2.6 && z.fMorts >= 2.6, 'Textes ≥ 2,6 % de la hauteur (lisibles à 3 m)', z);
  await page.keyboard.down('ArrowLeft'); await page.keyboard.down('Enter'); await W(300);
  const cmd = await page.evaluate(() => window.__radeau.joueur(0));
  await page.keyboard.up('ArrowLeft'); await page.keyboard.up('Enter');
  check(cmd.pete === true, 'OK maintenu = le joueur 1 pète', cmd);
  const a0 = await page.evaluate(() => window.__radeau.joueur(0).angle);
  await page.keyboard.down('ArrowRight'); await W(400); await page.keyboard.up('ArrowRight');
  const a1 = await page.evaluate(() => window.__radeau.joueur(0).angle);
  check(Math.abs(a1 - a0) > 0.05, 'Flèche droite = le joueur 1 glisse', { a0, a1 });

  // Physique en temps réel même si l'affichage est lent (ici ≈ 15-20 images/s, sans carte graphique).
  const t0 = await page.evaluate(() => [window.__radeau.etat().temps, performance.now()]);
  await W(3000);
  const t1 = await page.evaluate(() => [window.__radeau.etat().temps, performance.now(), window.__radeau.qualite().fps]);
  const ratio = (t1[0] - t0[0]) / ((t1[1] - t0[1]) / 1000);
  check(ratio > 0.95 && ratio < 1.05, 'Physique au temps réel avec un affichage lent', { ratio: ratio.toFixed(3), fps: t1[2] });

  // ---------- Décor découpé en morceaux (SPEC.md §49) ----------
  const dec = await page.evaluate(async () => {
    const j = window.__radeau, d0 = j.decor(), q0 = j.qualite();
    j.placerRadeau(850, 0, 0.05);
    await new Promise((r) => setTimeout(r, 1500));
    return { d0, q0: { appels: q0.appels, triangles: q0.triangles }, d1: j.decor(), q1: { appels: j.qualite().appels, triangles: j.qualite().triangles } };
  });
  check(dec.d0.longueurs.length >= 20 && Math.max(...dec.d0.longueurs) <= 40.01 && dec.d0.mobiles > 20, 'Décor : sections coupées en morceaux de 40 m au plus, obstacles qui bougent à part',
    { morceaux: dec.d0.longueurs.length, sections: dec.d0.sections, cases: dec.d0.cases, mobiles: dec.d0.mobiles });
  check(dec.d0.visibles < dec.d0.morceaux && dec.d1.visibles < dec.d1.morceaux && dec.d0.visibles !== dec.d1.visibles, 'Décor : seuls les morceaux dans le champ de la caméra sont dessinés',
    { depart: dec.d0.visibles, arrivee: dec.d1.visibles, total: dec.d0.morceaux });
  check(dec.d0.sol.triangles < dec.d0.sol.avant / 2, 'Sol simplifié (carrés plans en grands triangles)', dec.d0.sol);
  check(dec.q0.appels <= 125 && dec.q0.triangles <= 135000 && dec.q1.appels <= 125 && dec.q1.triangles <= 135000, 'Décor : au plus ≈ 120 appels et 120 000 triangles par image (départ, arrivée)', { depart: dec.q0, arrivee: dec.q1 });

  // ---------- Pause, Retour, historique ----------
  await retourTele(page);
  check(await ouvert(page) === 'r3d-ecran-pause' && await focusTexte(page) === 'Reprendre', 'Retour en jeu → pause, focus sur « Reprendre »');
  await W(450); await retourTele(page);
  check(await ouvert(page) === null && await page.evaluate(() => window.__radeau.mode) === 'jeu', 'Retour en pause → la partie reprend');
  await W(500); await page.goBack(); await W(500);
  check(await ouvert(page) === 'r3d-ecran-pause' && /#\/radeau/.test(page.url()), 'Retour du navigateur en jeu → pause (on reste sur la page)', page.url());
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  check(await focusTexte(page) === 'Quitter', 'Pause : flèches jusqu\'à « Quitter »');
  await page.keyboard.press('Enter');
  check(await ouvert(page) === 'r3d-ecran-titre', 'OK sur « Quitter » → écran titre');

  // ---------- Régulateur ----------
  const lent = Array(130).fill(1 / 30), fluide = Array(700).fill(1 / 60);
  // Images trop lentes (30 par seconde au lieu de 60), par petits paquets : on note chaque nouvel état du régulateur.
  const etapes = await page.evaluate(() => {
    const vus = [];
    for (let k = 0; k < 120; k++) {
      window.__radeauMoteur.essaiTv(Array(15).fill(1 / 30));
      const q = window.__radeauMoteur.qualite(), e = `${q.tv.hauteur}p ${q.tv.distance} ${q.leger ? 'allégé' : 'normal'} ${q.tv.cadence}`;
      if (vus[vus.length - 1] !== e) vus.push(e);
    }
    return vus;
  });
  check(etapes.join(' | ') === '720p 1 normal 60 | 630p 1 normal 60 | 540p 1 normal 60 | 540p 0.75 normal 60 | 540p 0.55 normal 60 | 540p 0.55 allégé 60 | 540p 0.55 allégé 30',
    'Cascade : résolution, puis distance, puis mode allégé, puis 30 images/s (et on y reste)', etapes);
  const apres = await page.evaluate(() => ({ cv: document.querySelector('.r3d-cv').height, far: window.__radeauMoteur.qualite(), lite: document.documentElement.classList.contains('lite') }));
  check(apres.cv === 540 && apres.lite, 'Image calculée en 540 lignes, site en mode allégé', apres);
  await W(700); // le diagnostic est relu deux fois par seconde
  const diag2 = await page.locator('.r3d-diag').innerText();
  check(/Mode : allégé/.test(diag2) && /30 images\/s visées/.test(diag2), 'Diagnostic : mode allégé et 30 images/s', diag2);
  await browser.close();

  // Montée de résolution, puis annulée si elle fait ramer.
  const b = await open('?tv=1#/radeau', TELE);
  for (let k = 0; k < 80 && !(await b.page.evaluate(() => !!window.__radeauMoteur)); k++) await W(250);
  await b.page.evaluate((l) => window.__radeauMoteur.essaiTv(l), fluide);
  const monte = await b.page.evaluate(() => window.__radeauMoteur.qualite());
  await b.page.evaluate((l) => window.__radeauMoteur.essaiTv(l), lent);
  const redescend = await b.page.evaluate(() => window.__radeauMoteur.qualite());
  await b.page.evaluate((l) => window.__radeauMoteur.essaiTv(l), fluide.concat(fluide));
  const reste = await b.page.evaluate(() => window.__radeauMoteur.qualite());
  check(monte.tv.hauteur === 900 && monte.hauteur === 900, 'Tout fluide 8 s → résolution au-dessus (900)', monte);
  check(redescend.tv.hauteur === 720 && reste.tv.hauteur === 720 && reste.tv.plafond === 720, 'Montée qui fait ramer → annulée, plus jamais essayée', { redescend: redescend.tv, reste: reste.tv });
  check(!(await b.page.locator('.r3d-diag').count()), 'Sans debug=1 : pas de diagnostic');
  await b.browser.close();

  // Sans ?tv=1 : rien ne change.
  const c = await open('#/radeau', { ...TELE, deviceScaleFactor: 1 });
  for (let k = 0; k < 80 && !(await c.page.evaluate(() => !!window.__radeauMoteur)); k++) await W(250);
  const n = await c.page.evaluate(() => ({ topbar: getComputedStyle(document.querySelector('.topbar')).display, tv: window.__radeauMoteur.qualite().tv, aa: document.querySelector('.r3d-cv').getContext('webgl2').getContextAttributes().antialias }));
  check(n.topbar !== 'none' && n.tv === null && n.aa === true, 'Sans ?tv=1 : barre de l\'appli, anticrénelage, pas de régulateur télé', n);
  await c.browser.close();
  check(errors.length === 0 && b.errors.length === 0 && c.errors.length === 0, 'Aucune erreur', [...errors, ...b.errors, ...c.errors].slice(0, 4));
});
