// Jeu du radeau en 3D (js/radeau/, page #/radeau) : base technique (Three.js + Rapier).
// Vérifie : chargement du moteur 3D, chute libre (gravité), « plouf », flottaison stable et droite, redressement
// d'un radeau lâché penché, physique à pas fixe (60 pas/s), image dessinée, sortie propre, lien dans les réglages.
// Captures dans tests/out/ (radeau3d-*.png).
const path = require('path');
const fs = require('fs');
const { open } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const W = (ms) => new Promise((r) => setTimeout(r, ms));

async function attendreJeu(page) {
  for (let k = 0; k < 120; k++) {
    if (await page.evaluate(() => !!window.__radeau)) return true;
    await W(250);
  }
  return false;
}

run(async () => {
  // ---------- Écran de télé / ordinateur (1280 × 720) ----------
  const { browser, page, errors } = await open('?debug=1#/radeau', { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  check(await attendreJeu(page), 'le moteur 3D (Three.js + Rapier) se charge et le jeu démarre');
  const cfg = await page.evaluate(async () => (await import('/js/radeau/config.js')).CONFIG);

  // Chute libre : lâché à 6 m, après 0,5 s il est descendu de ½·g·t² et va à g·t.
  const chute = await page.evaluate(() => { const j = window.__radeau; j.lacher(0); const a = j.etat(); const b = j.simuler(0.5); return { a, b }; });
  const g = cfg.physique.gravite, attenduY = chute.a.y - 0.5 * g * 0.25, attenduV = -g * 0.5;
  check(Math.abs(chute.a.y - cfg.radeau.depart.y) < 0.01 && chute.a.immersion === 0, `départ : le radeau est à ${cfg.radeau.depart.y} m, hors de l'eau`, chute.a);
  check(Math.abs(chute.b.y - attenduY) < 0.05 && Math.abs(chute.b.vy - attenduV) < 0.15, `chute libre : ${chute.b.y.toFixed(2)} m (attendu ${attenduY.toFixed(2)}), ${chute.b.vy.toFixed(2)} m/s (attendu ${attenduV.toFixed(2)})`, chute.b);
  await page.screenshot({ path: path.join(OUT, 'radeau3d-chute.png') });

  // Arrivée dans l'eau, puis flottaison : immobile, à la bonne hauteur (Archimède), bien droit.
  const flotte = await page.evaluate(() => window.__radeau.simuler(10));
  const enfoncement = cfg.radeau.masse / (cfg.eau.densite * Math.PI * cfg.radeau.rayon ** 2); // m d'eau déplacée
  check(flotte.ploufs >= 1, 'le radeau tombe dans l\'eau : « plouf » (son + écume)', flotte);
  check(flotte.immersion > 0 && Math.abs(flotte.vy) < 0.03, `il flotte, immobile (vitesse ${flotte.vy.toFixed(3)} m/s)`, flotte);
  check(Math.abs((flotte.eau - flotte.fond) - enfoncement) < 0.01, `il s'enfonce de ${((flotte.eau - flotte.fond) * 100).toFixed(1)} cm (Archimède : ${(enfoncement * 100).toFixed(1)} cm pour ${cfg.radeau.masse} kg)`, flotte);
  check(flotte.inclinaison < 1, `il reste bien droit (${flotte.inclinaison.toFixed(2)}°)`, flotte);

  // Lâché très penché (35°) : il retombe, se redresse et flotte à plat.
  const penche = await page.evaluate(() => { const j = window.__radeau; j.lacher(35); const a = j.etat(); const b = j.simuler(12); return { a, b }; });
  check(penche.a.inclinaison > 34 && penche.b.inclinaison < 1 && Math.abs(penche.b.vy) < 0.03, `lâché penché à ${penche.a.inclinaison.toFixed(0)}° : il se redresse sur l'eau (${penche.b.inclinaison.toFixed(2)}°)`, penche);

  // La boucle à pas fixe tourne toute seule : 60 pas de physique par seconde (temps réel).
  await page.evaluate(() => window.__radeau.lacher(12));
  const p0 = await page.evaluate(() => ({ pas: window.__radeau.etat().pas, t: performance.now() }));
  await W(3000);
  const p1 = await page.evaluate(() => ({ e: window.__radeau.etat(), t: performance.now() }));
  const parSec = (p1.e.pas - p0.pas) / ((p1.t - p0.t) / 1000);
  check(parSec > 50 && parSec < 66, `physique à pas fixe : ${parSec.toFixed(1)} pas/s (pas = 1/${Math.round(1 / cfg.physique.pasFixe)} s), affichage ${Math.round(p1.e.fps)} images/s`, p1.e);
  check(p1.e.immersion > 0 && p1.e.inclinaison < 3, 'pendant ce temps, le radeau (lâché à 12°) est tombé et flotte', p1.e);

  // L'image : de l'eau, du ciel et le radeau.
  const img = await page.evaluate(() => window.__radeau.echantillon());
  check(img.eau > 0.15 && img.ciel > 0.02 && img.radeau > 0.003, `image dessinée : eau ${(img.eau * 100).toFixed(0)} %, ciel ${(img.ciel * 100).toFixed(0)} %, radeau ${(img.radeau * 100).toFixed(1)} %`, img);
  check(/Radeau/.test(await page.locator('.r3d-panneau').innerText()) && /flotte|dans l'eau/.test(await page.locator('.r3d-panneau').innerText()), 'panneau de mesures affiché', await page.locator('.r3d-panneau').innerText());
  await page.screenshot({ path: path.join(OUT, 'radeau3d-flotte.png') });

  // ---------- Le joueur (règles validées : SPEC.md §15) ----------
  const P = cfg.pets;
  const j0 = await page.evaluate(() => { const j = window.__radeau; j.commande({ x: 0, y: 0, pete: false }); j.lacher(0); j.simuler(8); return j.joueur(); });
  check(Math.abs(Math.abs(j0.angle) - Math.PI) < 0.01 && j0.rouge === 0 && !j0.bloque && Math.abs(Math.hypot(j0.place.x, j0.place.z) - (cfg.radeau.rayon - cfg.radeau.rayonBoudin * 0.55)) < 0.01,
    'le joueur est sur le bord du radeau (à l\'arrière), fesses de couleur normale', j0);
  // Appui court : le radeau avance à peine.
  const petit = await page.evaluate(() => { const j = window.__radeau, a = j.etat(); j.commande({ pete: true }); j.simuler(0.15); j.commande({ pete: false }); const b = j.simuler(5); return { d: Math.hypot(b.x - a.x, b.z - a.z), v: b.vh }; });
  check(petit.d < 0.8 && petit.v < 0.05, `appui court (0,15 s) : le radeau avance à peine (${petit.d.toFixed(2)} m), puis s'arrête`, petit);
  // Pet maintenu : poussée continue, le radeau accélère petit à petit, vers l'avant (à l'opposé du joueur), sans tourner.
  const tenu = await page.evaluate(() => {
    const j = window.__radeau; j.commande({ pete: true });
    const pts = []; for (let k = 0; k < 5; k++) { const e = j.simuler(0.5), p = j.joueur(); pts.push({ vh: e.vh, vx: e.vx, vz: e.vz, wy: e.wy, rouge: p.rouge, bloque: p.bloque }); }
    return pts;
  });
  const vs = tenu.map((p) => p.vh);
  check(vs.every((v, i) => !i || v > vs[i - 1]) && vs[0] < vs[4] * 0.5, `pet maintenu : le radeau accélère petit à petit (${vs.map((v) => v.toFixed(1)).join(' → ')} m/s)`, tenu);
  check(tenu[4].vz > 0 && Math.abs(tenu[4].vx) < 0.02 * tenu[4].vz, 'la poussée part de la place du joueur (à l\'arrière) vers le centre : le radeau va droit devant', tenu[4]);
  check(tenu.every((p) => Math.abs(p.wy) < 0.01), 'poussée dirigée vers le centre : le radeau ne tourne pas', tenu.map((p) => p.wy));
  check(Math.abs(tenu[4].rouge - 2.5 / P.dureeVidange) < 0.02 && !tenu[4].bloque, `les fesses rougissent pendant le pet (${Math.round(tenu[4].rouge * 100)} % après 2,5 s)`, tenu[4]);
  // Fesses entièrement rouges : plus de pet (même bouton maintenu), le radeau ralentit.
  const vide = await page.evaluate(() => { const j = window.__radeau, a = j.simuler(0.6), p = j.joueur(), b = j.simuler(0.5); return { p, va: a.vh, vb: b.vh, p2: j.joueur() }; });
  check(vide.p.bloque && vide.p.rouge > 0.9 && !vide.p2.pete && vide.vb < vide.va, 'fesses entièrement rouges : il ne peut plus péter, le radeau ralentit', vide);
  // Récupération (plus rapide que la vidange) : il ne peut pas péter avant que ses fesses aient retrouvé leur couleur.
  const recup = await page.evaluate((d) => {
    const j = window.__radeau; j.commande({ pete: false }); j.simuler(d + 0.1); // fesses reposées
    const normal = j.joueur().fesses;
    j.commande({ pete: true });
    let n = 0; while (n < 400 && !j.joueur().bloque) { j.simuler(1 / 60); n++; } // on vide jusqu'au blocage
    const rouges = j.joueur(); j.commande({ pete: false }); j.simuler(d * 0.5);
    const mi = j.joueur(); j.commande({ pete: true }); j.simuler(0.05); const essai = j.joueur(); j.commande({ pete: false });
    j.simuler(d * 0.6); return { normal, vidange: n / 60, rouges, mi, essai, fin: j.joueur() };
  }, P.dureeRecuperation);
  const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  check(Math.abs(recup.vidange - P.dureeVidange) < 0.05 && rgb(recup.rouges.fesses)[0] > 190 && rgb(recup.rouges.fesses)[1] < 90,
    `fesses vidées en ${recup.vidange.toFixed(2)} s de pet : elles sont rouges (${recup.rouges.fesses}, normales : ${recup.normal})`, recup);
  check(P.dureeRecuperation < P.dureeVidange, `la récupération (${P.dureeRecuperation} s) est plus rapide que la vidange (${P.dureeVidange} s)`);
  check(recup.mi.bloque && Math.abs(recup.mi.rouge - 0.5) < 0.03 && !recup.essai.pete, 'à mi-récupération, appuyer ne fait pas péter', recup);
  check(!recup.fin.bloque && recup.fin.rouge === 0 && recup.fin.fesses === recup.normal, `fesses revenues à leur couleur (${recup.fin.fesses}) : il peut repéter`, recup.fin);
  // Joystick (règles SPEC.md §16) : gauche / droite = glisser le long du bord, à n'importe quel angle. Le haut/bas ne fait rien.
  const r = cfg.radeau.rayon - cfg.radeau.rayonBoudin * 0.55, quart = ((Math.PI / 2) * r) / cfg.joueurs.vitesseGlisse; // temps d'un quart de tour
  const glisse = await page.evaluate((quart) => {
    const j = window.__radeau; j.commande({ x: 0, pete: false }); j.lacher(0); j.simuler(8); j.placerJoueur(Math.PI);
    j.commande({ x: 0, y: 1 }); j.simuler(0.5); const haut = j.joueur().angle;           // haut : rien
    j.commande({ x: 1 }); j.simuler(quart); const droite = j.joueur().place;               // un quart de tour vers sa droite
    j.commande({ x: 0 }); j.simuler(0.5); const arret = j.joueur().place;                 // lâché : il reste là
    j.commande({ x: -0.6 }); j.simuler(0.4); j.commande({ x: 0 }); const libre = j.joueur(); // n'importe quel angle
    j.commande({ x: 0.1 }); j.simuler(0.5); const zone = j.joueur().angle; j.commande({ x: 0 }); // zone morte
    return { haut, droite, arret, libre, zone };
  }, quart);
  check(Math.abs(glisse.haut - Math.PI) < 1e-6, 'joystick vers le haut : le joueur ne bouge pas (seul gauche/droite compte)', glisse.haut);
  check(Math.abs(glisse.droite.x + r) < 0.05 && Math.abs(glisse.droite.z) < 0.05, 'joystick à droite (joueur à l\'arrière) : il glisse le long du bord vers sa droite, côté droit de l\'écran', glisse.droite);
  check(Math.abs(glisse.arret.x - glisse.droite.x) < 1e-6, 'joystick lâché : il s\'arrête où il est', glisse.arret);
  const k = (glisse.libre.angle % (Math.PI / 4) + Math.PI / 4) % (Math.PI / 4);
  check(k > 0.05 && k < Math.PI / 4 - 0.05 && Math.abs(glisse.zone - glisse.libre.angle) < 1e-6, `il peut s\'arrêter à n\'importe quel angle (${(glisse.libre.angle * 180 / Math.PI).toFixed(0)}°) ; sous la zone morte il ne bouge pas`, glisse);
  // Le pet pousse dans la direction où le joueur regarde (vers le centre : radeau rond), depuis sa place.
  const pet = (angle) => page.evaluate((a) => {
    const j = window.__radeau; j.commande({ x: 0, pete: false }); j.lacher(0); j.simuler(8); j.placerJoueur(a); j.simuler(0.2);
    const e0 = j.etat(), p = j.joueur().place; j.commande({ pete: true }); const e1 = j.simuler(1.5); j.commande({ pete: false });
    return { dx: e1.x - e0.x, dz: e1.z - e0.z, wy: e1.wy, place: p };
  }, angle);
  const dir = (m) => Math.atan2(m.dx, m.dz), versCentre = (m) => Math.atan2(-m.place.x, -m.place.z), ecart = (a, b) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  const deDroite = await pet(-Math.PI / 2), deHaut = await pet(0), deCoin = await pet(Math.PI / 4);
  check(deDroite.dx > 1.5 && Math.abs(deDroite.dz) < 0.1, `pet depuis la droite du radeau : il part à gauche (${deDroite.dx.toFixed(2)} m)`, deDroite);
  check(deHaut.dz < -1.5 && Math.abs(deHaut.dx) < 0.1, `pet depuis le haut (le bout du radeau loin de la caméra) : il descend vers la caméra (${deHaut.dz.toFixed(2)} m)`, deHaut);
  check(ecart(dir(deCoin), versCentre(deCoin)) < 0.05 && Math.hypot(deCoin.dx, deCoin.dz) > 1.5, 'pet depuis un coin : il part en diagonale, à l\'opposé du joueur', deCoin);
  check([deDroite, deHaut, deCoin].every((m) => Math.abs(m.wy) < 0.002), 'poussée vers le centre : le radeau ne tourne pas, d\'où qu\'on pète', [deDroite.wy, deHaut.wy, deCoin.wy]);
  // Réglages PROVISOIRES : poids du joueur (0 par défaut) et pet qui repart tout seul si le bouton reste enfoncé.
  const prov = await page.evaluate(async () => {
    const C = (await import('/js/radeau/config.js')).CONFIG, j = window.__radeau, out = {};
    C.joueurs.masse = 60; j.commande({ x: 0, pete: false }); j.lacher(0); j.placerJoueur(Math.PI); const e = j.simuler(10);
    out.poids = { penche: e.inclinaison, enfonce: e.eau - e.fond };
    C.joueurs.masse = 0;
    C.pets.repartSiMaintenu = false; j.lacher(0); j.simuler(8); j.commande({ pete: true });
    let n = 0; while (n < 600 && !j.joueur().bloque) { j.simuler(1 / 60); n++; }
    j.simuler(C.pets.dureeRecuperation + 0.2); out.tenu = j.joueur();       // fesses revenues, bouton toujours enfoncé
    j.commande({ pete: false }); j.simuler(0.05); j.commande({ pete: true }); j.simuler(0.1); out.reappui = j.joueur();
    j.commande({ pete: false }); C.pets.repartSiMaintenu = true;
    return out;
  });
  check(prov.poids.penche > 0.3 && prov.poids.penche < 5 && prov.poids.enfonce > 0.02, `poids PROVISOIRE (essai à 60 kg) : le radeau penche de ${prov.poids.penche.toFixed(1)}° vers le joueur, sans chavirer`, prov.poids);
  check(!prov.tenu.pete && prov.reappui.pete, 'réglage repartSiMaintenu = false : il faut relâcher puis réappuyer pour repéter', prov);
  // Les commandes à l'écran : joystick (souris, gauche/droite), gros bouton maintenu, clavier (Espace).
  await page.evaluate(() => { const j = window.__radeau; j.lacher(0); j.simuler(8); j.placerJoueur(Math.PI); });
  const stick = await page.locator('.r3d-stick').boundingBox();
  const a0 = await page.evaluate(() => window.__radeau.joueur().angle);
  await page.mouse.move(stick.x + stick.width / 2, stick.y + stick.height / 2); await page.mouse.down();
  await page.mouse.move(stick.x + stick.width / 2 - 45, stick.y + stick.height / 2 - 30, { steps: 4 }); await W(600);
  const a1 = await page.evaluate(() => window.__radeau.joueur());
  await page.mouse.up(); await W(200);
  check(a1.angle < a0 - 0.3 && a1.place.x > 0, 'joystick à l\'écran (glissé à gauche) : le joueur glisse vers sa gauche', [a0, a1]);
  const btn = await page.locator('.r3d-pet').boundingBox();
  await page.mouse.move(btn.x + btn.width / 2, btn.y + btn.height / 2); await page.mouse.down(); await W(700);
  const enPet = await page.evaluate(() => window.__radeau.joueur());
  await page.screenshot({ path: path.join(OUT, 'radeau3d-pet.png') });
  await page.mouse.up(); await W(150);
  const apresPet = await page.evaluate(() => window.__radeau.joueur());
  check(enPet.pete && enPet.rouge > 0.05 && enPet.nuages > 3 && !apresPet.pete, `gros bouton maintenu : il pète (nuage de ${enPet.nuages} boules), lâché : il s'arrête`, [enPet, apresPet]);
  await page.keyboard.down(' '); await W(300);
  const clavier = await page.evaluate(() => window.__radeau.joueur().pete);
  await page.keyboard.up(' ');
  check(clavier, 'clavier : Espace maintenu = péter');

  // « Relâcher le radeau » : le bouton le remet en l'air.
  await page.getByRole('button', { name: 'Relâcher le radeau' }).click();
  const relache = await page.evaluate(() => window.__radeau.etat());
  check(relache.y > cfg.radeau.depart.y - 0.5, 'le bouton « Relâcher le radeau » le remet en l\'air', relache);

  // Quitter la page : tout s'arrête et la mémoire est libérée.
  await page.getByRole('button', { name: 'Retour' }).click();
  await W(500);
  check(await page.evaluate(() => !window.__radeau && !document.querySelector('.r3d-cv')), 'en quittant la page, la 3D s\'arrête (plus de jeu, plus de canvas)');
  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();

  // ---------- Téléphone : la page s'ouvre depuis les réglages ----------
  const t = await open('');
  await t.page.waitForTimeout(800);
  await t.page.getByRole('button', { name: 'Réglages' }).first().click();
  await t.page.getByRole('button', { name: 'Radeau 3D (en construction)' }).click();
  check(await attendreJeu(t.page) && /#\/radeau$/.test(t.page.url()), 'Réglages → « Radeau 3D (en construction) » ouvre la page #/radeau', t.page.url());
  await t.page.evaluate(() => window.__radeau.simuler(6));
  check(!(await t.page.locator('.r3d-panneau').count()) && !(await t.page.getByRole('button', { name: 'Relâcher le radeau' }).count())
    && await t.page.locator('.r3d-stick').count() === 1 && await t.page.locator('.r3d-pet').count() === 1,
    'sans ?debug=1 : outils de réglage cachés, seuls le joystick et le gros bouton sont là');
  await W(400);
  await t.page.screenshot({ path: path.join(OUT, 'radeau3d-telephone.png') });
  check(!t.errors.length, 'aucune erreur JS (téléphone)', t.errors);
  await t.browser.close();
  // Adresse « #/radeau?debug=1 » : les outils de réglage s'affichent (l'adresse garde le ?debug=1).
  const d = await open('#/radeau?debug=1');
  check(await attendreJeu(d.page) && await d.page.locator('.r3d-panneau').count() === 1 && /debug=1/.test(d.page.url()), '#/radeau?debug=1 : outils de réglage affichés', d.page.url());
  await d.browser.close();
});
