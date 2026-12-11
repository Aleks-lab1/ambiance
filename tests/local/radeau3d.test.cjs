// Jeu du radeau en 3D (js/radeau/, page #/radeau) : base technique (Three.js + Rapier) et règles validées (SPEC.md §15-§27).
// Vérifie : l'interface (§27 : écran titre « Jouer », nombre de joueurs, choix de l'animal au clavier / à la souris / au
// doigt / aux manettes, hippos uniques, barre de progression, chrono qui démarre au premier pet, pseudos, « ESC Quitter »
// ou bouton pause, pause Échap / Start, Recommencer, Quitter, arrivée, meilleur temps, Rejouer), chargement du moteur 3D, chute libre (gravité), « plouf », flottaison (Archimède,
// poids des joueurs compris), redressement d'un radeau lâché penché, physique à pas fixe (60 pas/s), image dessinée ;
// un joueur (glisse, pet maintenu, fesses) ; 1 à 4 joueurs (couleurs, jauges séparées, clavier J1-J4, manettes, joueurs
// qui se traversent, cas a-d : face à face, même côté, côtés voisins, 4 répartis) ; sortie propre, lien dans les réglages ;
// sons (SPEC.md §24, §25) : pets = fichiers de l'utilisateur (assets/sons/, poids, préchargement avant le premier appui),
// démarrage au premier appui, bouton muet, pause quand la page est cachée, pets court / maintenu (boucle) / « pfff »,
// plouf, choc, musique ; hauteur de chaque hippo, boucle sans trou, montée, fondus et absence de saturation (écoutés hors
// ligne, OfflineAudioContext).
// Retours après la section 1 : glisser à gauche ET à droite avec le clavier (AZERTY compris), le joystick à l'écran (souris,
// doigt sur téléphone debout et couché), la manette ; pendule dans le sens du chenal, très haut, franchissable au bon moment
// (un joueur seul) ; piques = le radeau éclate (une mort, retour au dernier point), sans piques = il est seulement poussé.
// Section 2 (§31) : pilon, portes en « Λ », point 2. Section 3 (§32) : l'eau descend sur le toboggan, le radeau y avance
// tout seul puis s'arrête dans le bassin calme ; croix qui tournent, rondin à piques, point 3.
// Captures dans tests/out/ (radeau3d-*.png).
const path = require('path');
const fs = require('fs');
const { open } = require('../lib/pw-helper.cjs');
const { check, run } = require('../lib/check.cjs');

const OUT = path.join(__dirname, '..', 'out');
fs.mkdirSync(OUT, { recursive: true });
const W = (ms) => new Promise((r) => setTimeout(r, ms));
/** 83.5 → « 01:23.50 » (comme le chrono du jeu). */
/** Angle ramené entre -π et π (écart entre deux angles). */
const ecA = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
const fmt = (s) => { const c = Math.floor(s * 100 + 1e-6); return `${String(Math.floor(c / 6000)).padStart(2, '0')}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`; };

/** Touches « péter » (= rejoindre puis valider sur l'écran de choix) des joueurs 1 à 4 au clavier. */
const PETS = [' ', 'Enter', 'g', 'k'];
/**
 * Écran titre → « Jouer » → « n joueur(s) » → choix de l'animal au clavier : chaque joueur appuie sur sa touche
 * « péter » pour rejoindre (il prend le premier hippo libre à partir du sien : J1 vert, J2 bleu, J3 gris, J4 orange),
 * puis encore une fois pour valider.
 */
async function choisir(page, n) {
  await page.getByRole('button', { name: 'Jouer', exact: true }).click();
  await page.getByRole('button', { name: n === 1 ? '1 joueur' : `${n} joueurs` }).click();
  await page.locator('.r3d-ecran-choix').waitFor();
  for (let k = 0; k < n; k++) await page.keyboard.press(PETS[k]);
  for (let k = 0; k < n; k++) await page.keyboard.press(PETS[k]);
}
/** Le même choix avec les manettes (fausses manettes window.__pads) : bouton A de chaque manette, deux fois. */
async function choisirManettes(page, n) {
  await page.getByRole('button', { name: 'Jouer', exact: true }).click();
  await page.getByRole('button', { name: n === 1 ? '1 joueur' : `${n} joueurs` }).click();
  await page.locator('.r3d-ecran-choix').waitFor();
  await W(200);
  for (let fois = 0; fois < 2; fois++) for (let k = 0; k < n; k++) await appuiManette(page, k, 0); // rejoindre, puis valider
}
/**
 * Pilote automatique d'un joueur seul (le même que pour les mesures de SPEC.md §34) : radeau posé à l'arrêt avant
 * l'obstacle ; il part à la phase φ (0…1) du mouvement de l'obstacle, comptée depuis un moment de référence (pilon tout
 * en haut ; porte, pendule : passage au milieu vers + ; plaque fermée ; croix : un bras passe à 0°), suit une ligne (d en
 * fonction de s : quelques mètres devant lui) et pète à fond (croix de la section 1 : il vise 3 m/s, SPEC.md §35 : à ×2,35,
 * à fond, il glissait dans les piques quel que soit le moment). cas : 'croix1' (croix de la section 1, passage à gauche),
 * 'pilon', 'portes', 'plaqueA', 'pendule', 'balancoire' (section 7), 'balancoire8a' et 'balancoire8b' (section 8). → { res : 'passé' | 'éclaté' | 'mort' | 'trop lent' | 'mal posé', cause, t, s }.
 * Après un éclatement, attend la fin de l'éclatement (retour au dernier point) avant de rendre la main.
 */
function piloter(page, cas, phi) {
  return page.evaluate(async ({ cas, phi }) => {
    const { CONFIG } = await import('/js/radeau/config.js');
    const j = window.__radeau, T = 1 / 60, ch = j.chemin, pts = j.course().points, ob = () => j.obstacles();
    const ecart = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const croixS1 = () => ob().filter((o) => o.type === 'croix' && o.s < pts[0]);
    const defs = {
      croix1: () => { const c = croixS1()[0]; return { ref: () => croixS1()[0], kind: 'croix', s0: c.s - 11, sFin: c.s + 4.2, vise: 2.5, vitesse: 3,
        ligne: [[0, 0], [c.s - 8, 0.8], [c.s - 3, 1.25], [c.s + 2.5, 1.25], [c.s + 5, 0.3], [1e4, 0]] }; },
      pilon: () => { const r = () => ob().find((q) => q.type === 'pilon'); return { ref: r, kind: 'pilon', s0: r().s - 6, sFin: r().s + 5, ligne: [[0, 0], [1e4, 0]] }; },
      portes: () => { const l = ob().filter((q) => q.type === 'porte' && q.s < pts[1]); return { ref: () => ob().filter((q) => q.type === 'porte')[0], kind: 'zero', s0: l[0].s - 6, sFin: l[l.length - 1].s + 5, ligne: [[0, 0], [1e4, 0]] }; },
      plaqueA: () => { const r = () => ob().filter((q) => q.type === 'plaque')[0]; return { ref: r, kind: 'plaque', s0: r().s - 6, sFin: r().s + 3, ligne: [[0, 2], [1e4, 2]] }; },
      pendule: () => { const r = () => ob().find((q) => q.type === 'pendule'); return { ref: r, kind: 'zero', s0: r().s - 6.5, sFin: r().s + 7, ligne: [[0, 0], [1e4, 0]] }; },
      // Section 7 (SPEC.md §41) : la balançoire = le même pendule, au bout du toboggan (courant faible devant elle).
      balancoire: () => { const r = () => ob().find((q) => q.type === 'pendule' && q.s > pts[5] && q.s < pts[6]); return { ref: r, kind: 'zero', s0: r().s - 6.5, sFin: r().s + 7, ligne: [[0, 0], [1e4, 0]] }; },
      // Section 8 (SPEC.md §42) : balançoire 1 au goulet (juste avant la chute), balançoire 2 après les marteaux.
      balancoire8a: () => { const r = () => ob().filter((q) => q.type === 'pendule' && q.s > pts[6])[0]; return { ref: r, kind: 'zero', s0: r().s - 6.5, sFin: r().s + 7, ligne: [[0, 0], [1e4, 0]] }; },
      balancoire8b: () => { const r = () => ob().filter((q) => q.type === 'pendule' && q.s > pts[6])[1]; return { ref: r, kind: 'zero', s0: r().s - 6.5, sFin: r().s + 7, ligne: [[0, 0], [1e4, 0]] }; },
    };
    const { ref, kind, s0, sFin, ligne, vise = 4, vitesse = 8 } = defs[cas]();
    const dv = (s) => { for (let i = 1; i < ligne.length; i++) if (s <= ligne[i][0]) { const [a0, b0] = ligne[i - 1], [a1, b1] = ligne[i]; return b0 + ((b1 - b0) * (s - a0)) / (a1 - a0 || 1); } return ligne[ligne.length - 1][1]; };
    const val = (o) => (kind === 'pilon' ? o.dessous : kind === 'croix' ? ((o.angle % 90) + 90) % 90 : o.angle);
    const per = kind === 'croix' ? 90 / Math.abs(ref().vitesse) : ref().periode;
    j.commande({ x: 0, pete: false });
    j.placerRadeau(s0, dv(s0), 0.05); j.simuler(1.5);
    let prev = val(ref()), prevD = 0;
    for (let n = 0; n < (per / T) * 1.3; n++) {
      j.simuler(T); const v = val(ref()), d = v - prev;
      if (kind === 'pilon' ? prevD > 0 && d <= 0 : kind === 'plaque' ? prevD < 0 && d >= 0 : kind === 'croix' ? Math.abs(d) > 45 : prev < 0 && v >= 0) break;
      prev = v; prevD = d;
    }
    // Posé 1,5 s avant de partir (SPEC.md §35) : près d'un toboggan, le radeau ne dérive pas pendant l'attente.
    let attente = phi * per - 1.5; if (attente < 0) attente += per;
    j.simuler(attente); j.placerRadeau(s0, dv(s0), 0.05); j.simuler(1.5);
    const c0 = j.course(), e0 = c0.eclatements, m0 = c0.morts;
    if (Math.abs(c0.s - s0) > 3 || c0.eclate) return { res: 'mal posé', s: c0.s - s0, t: 0 };
    let t = 0, res = 'trop lent', cause = null;
    while (t < 40) {
      const c = j.course();
      if (c.eclate || c.eclatements > e0) { res = 'éclaté'; cause = j.eclatement() && j.eclatement().cause; break; }
      if (c.morts > m0) { res = 'mort'; break; }
      if (c.s > sFin) { res = 'passé'; break; }
      const e = j.etat(), sv = c.s + vise, p = ch.a(sv, dv(sv)), ici = ch.a(c.s, dv(c.s)), dlat = (e.x - ici.x) * ici.nx + (e.z - ici.z) * ici.nz;
      const l = Math.hypot(p.x - e.x, p.z - e.z) || 1;
      const ux = ((p.x - e.x) / l) * vitesse - e.vx - ici.nx * dlat * 1.5, uz = ((p.z - e.z) / l) * vitesse - e.vz - ici.nz * dlat * 1.5;
      const q = j.corps().rotation(), cap = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
      const lx = ux * Math.cos(cap) - uz * Math.sin(cap), lz = ux * Math.sin(cap) + uz * Math.cos(cap);
      const d = ecart(Math.atan2(-lx, -lz) - j.joueur().angle);
      j.commande({ x: Math.max(-1, Math.min(1, d * 3)), pete: Math.hypot(ux, uz) > 0.25 && Math.abs(d) < 0.6 });
      j.simuler(T); t += T;
    }
    j.commande({ x: 0, pete: false });
    const s = j.course().s - s0;
    if (res === 'éclaté') j.simuler(CONFIG.obstacles.explosion.duree + 0.5); // laisser finir l'éclatement
    return { res, cause, t, s };
  }, { cas, phi });
}
/** Appui bref sur le bouton b de la fausse manette k. */
async function appuiManette(page, k, b) {
  await page.evaluate(({ k, b }) => { window.__pads[k].buttons[b] = { pressed: true, value: 1 }; }, { k, b });
  await W(120);
  await page.evaluate(({ k, b }) => { window.__pads[k].buttons[b] = { pressed: false, value: 0 }; }, { k, b });
  await W(120);
}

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
  await choisir(page, 1);
  check(await attendreJeu(page) && await page.evaluate(() => window.__radeau.nbJoueurs) === 1, 'le moteur 3D (Three.js + Rapier) se charge et le jeu démarre (1 joueur)');
  const cfg = await page.evaluate(async () => (await import('/js/radeau/config.js')).CONFIG);
  const rBord = cfg.joueurs.place; // un seul réglage : là où pèsent et poussent les joueurs, et où leur hippo est dessiné

  // Chute libre : lâché à 6 m, après 0,5 s il est descendu de ½·g·t² et va à g·t.
  const chute = await page.evaluate(() => { const j = window.__radeau; j.lacher(0); const a = j.etat(); const b = j.simuler(0.5); return { a, b }; });
  const g = cfg.physique.gravite, attenduY = chute.a.y - 0.5 * g * 0.25, attenduV = -g * 0.5;
  check(Math.abs(chute.a.y - (chute.a.eau + cfg.radeau.hauteurDepart)) < 0.01 && chute.a.immersion === 0, `départ : le radeau est à ${cfg.radeau.hauteurDepart} m au-dessus de l'eau`, chute.a);
  check(Math.abs(chute.b.y - attenduY) < 0.05 && Math.abs(chute.b.vy - attenduV) < 0.15, `chute libre : ${chute.b.y.toFixed(2)} m (attendu ${attenduY.toFixed(2)}), ${chute.b.vy.toFixed(2)} m/s (attendu ${attenduV.toFixed(2)})`, chute.b);
  await page.screenshot({ path: path.join(OUT, 'radeau3d-chute.png') });

  // Arrivée dans l'eau, puis flottaison : immobile, à la bonne hauteur (Archimède, radeau + joueur), presque droit.
  const flotte = await page.evaluate(() => window.__radeau.simuler(10));
  const total = cfg.radeau.masse + cfg.joueurs.masse; // le poids du joueur (PROVISOIRE) s'ajoute à celui du radeau
  const enfoncement = total / (cfg.eau.densite * Math.PI * cfg.radeau.rayon ** 2); // m d'eau déplacée
  check(flotte.ploufs >= 1, 'le radeau tombe dans l\'eau : « plouf » (son + écume)', flotte);
  check(flotte.immersion > 0 && Math.abs(flotte.vy) < 0.03, `il flotte, immobile (vitesse ${flotte.vy.toFixed(3)} m/s)`, flotte);
  check(Math.abs((flotte.eau - flotte.fond) - enfoncement) < 0.01, `il s'enfonce de ${((flotte.eau - flotte.fond) * 100).toFixed(1)} cm (Archimède : ${(enfoncement * 100).toFixed(1)} cm pour ${total} kg, radeau + joueur)`, flotte);
  check(flotte.inclinaison < 2, `il penche à peine vers le joueur (${flotte.inclinaison.toFixed(2)}°)`, flotte);

  // Lâché très penché (35°) : il retombe, se redresse et flotte (presque) à plat.
  const penche = await page.evaluate(() => { const j = window.__radeau; j.lacher(35); const a = j.etat(); const b = j.simuler(12); return { a, b }; });
  check(penche.a.inclinaison > 34 && penche.b.inclinaison < 2 && Math.abs(penche.b.vy) < 0.03, `lâché penché à ${penche.a.inclinaison.toFixed(0)}° : il se redresse sur l'eau (${penche.b.inclinaison.toFixed(2)}°)`, penche);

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
  check(Math.abs(Math.abs(j0.angle) - Math.PI) < 0.01 && j0.rouge === 0 && !j0.bloque && Math.abs(Math.hypot(j0.place.x, j0.place.z) - rBord) < 0.01,
    `le joueur est à sa place sur le rebord (à l'arrière, ${rBord} m du centre), fesses de couleur normale`, j0);
  // Appui court : le radeau avance à peine. Avec les valeurs retenues (×2,35, résistance de l'eau 0,30 : SPEC.md §36), un
  // appui de 0,15 s le fait glisser d'environ 2 m en 10 s (0,46 m au §34 avec ×1,5 ; ≈ 1 m à la résistance 0,65 du §35).
  const petit = await page.evaluate(() => { const j = window.__radeau, a = j.etat(); j.commande({ pete: true }); j.simuler(0.15); j.commande({ pete: false }); const b = j.simuler(10); return { d: Math.hypot(b.x - a.x, b.z - a.z), v: b.vh }; });
  check(petit.d < 2.5 && petit.v < 0.08, `appui court (0,15 s) : le radeau avance à peine (${petit.d.toFixed(2)} m), puis s'arrête`, petit);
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
  check(vide.p.bloque && vide.p.rouge > 0.85 && !vide.p2.pete && vide.vb < vide.va, 'fesses entièrement rouges : il ne peut plus péter, le radeau ralentit', vide);
  // Récupération (plus rapide que la vidange) : il ne peut pas péter avant que ses fesses aient retrouvé leur couleur.
  const recup = await page.evaluate((d) => {
    // En eau libre (grande étendue de la section 4) : à ×2,35 et résistance 0,30, 3 s de pet depuis le départ le
    // menaient sur les rouleaux du 1er virage ; pendant l'éclatement, les fesses ne récupèrent pas.
    const j = window.__radeau; j.commande({ pete: false }); j.placerRadeau(280, 0, 0.05); j.simuler(8); // fesses reposées
    const normal = j.joueur().fesses;
    j.commande({ pete: true });
    let n = 0; while (n < 400 && !j.joueur().bloque) { j.simuler(1 / 60); n++; } // on vide jusqu'au blocage
    const rouges = j.joueur(); j.commande({ pete: false }); j.simuler(d * 0.5);
    const mi = j.joueur(); j.commande({ pete: true }); j.simuler(0.05); const essai = j.joueur(); j.commande({ pete: false });
    j.simuler(d * 0.6); return { normal, vidange: n / 60, rouges, mi, essai, fin: j.joueur() };
  }, P.dureeRecuperation);
  const rgb = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const ecartRgb = (a, b) => Math.max(...rgb(a).map((v, i) => Math.abs(v - rgb(b)[i])));
  check(Math.abs(recup.vidange - P.dureeVidange) < 0.05 && rgb(recup.rouges.fesses)[0] > 190 && rgb(recup.rouges.fesses)[1] < 90,
    `fesses vidées en ${recup.vidange.toFixed(2)} s de pet : elles sont rouges (${recup.rouges.fesses}, normales : ${recup.normal})`, recup);
  check(P.dureeRecuperation < P.dureeVidange, `la récupération (${P.dureeRecuperation} s) est plus rapide que la vidange (${P.dureeVidange} s)`);
  check(recup.mi.bloque && Math.abs(recup.mi.rouge - 0.5) < 0.03 && !recup.essai.pete, 'à mi-récupération, appuyer ne fait pas péter', recup);
  check(!recup.fin.bloque && recup.fin.rouge === 0 && recup.fin.fesses === recup.normal, `fesses revenues à leur couleur (${recup.fin.fesses}) : il peut repéter`, recup.fin);
  // Joystick (règles SPEC.md §16) : gauche / droite = glisser le long du bord, à n'importe quel angle. Le haut/bas ne fait rien.
  const r = rBord, quart = ((Math.PI / 2) * r) / cfg.joueurs.vitesseGlisse; // temps d'un quart de tour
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
  // Le pet pousse dans la direction où le joueur regarde (vers le centre : radeau rond), depuis sa place. Mesuré en eau
  // libre, dans la grande étendue de la section 4 (SPEC.md §35 : à ×2,35, le radeau du bassin de départ touchait le mur de
  // derrière ou un bambou), déplacement dans le repère du radeau (x = sa gauche, z = devant).
  const pet = (angle) => page.evaluate((a) => {
    const j = window.__radeau; j.commande({ x: 0, pete: false }); j.placerRadeau(286, 0, 0.05); j.simuler(8); j.placerJoueur(a); j.simuler(0.2);
    const q = j.corps().rotation(), cap = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    const e0 = j.etat(), p = j.joueur().place; j.commande({ pete: true }); const e1 = j.simuler(1.5); j.commande({ pete: false });
    const dx = e1.x - e0.x, dz = e1.z - e0.z;
    return { dx: dx * Math.cos(cap) - dz * Math.sin(cap), dz: dx * Math.sin(cap) + dz * Math.cos(cap), wy: e1.wy, place: p };
  }, angle);
  const dir = (m) => Math.atan2(m.dx, m.dz), versCentre = (m) => Math.atan2(-m.place.x, -m.place.z), ecart = (a, b) => Math.abs(((a - b + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  const deDroite = await pet(-Math.PI / 2), deHaut = await pet(0), deCoin = await pet(Math.PI / 4);
  check(deDroite.dx > 1 && Math.abs(deDroite.dz) < 0.1, `pet depuis la droite du radeau : il part à gauche (${deDroite.dx.toFixed(2)} m)`, deDroite);
  check(deHaut.dz < -1 && Math.abs(deHaut.dx) < 0.1, `pet depuis le haut (le bout du radeau loin de la caméra) : il descend vers la caméra (${deHaut.dz.toFixed(2)} m)`, deHaut);
  check(ecart(dir(deCoin), versCentre(deCoin)) < 0.05 && Math.hypot(deCoin.dx, deCoin.dz) > 1, 'pet depuis un coin : il part en diagonale, à l\'opposé du joueur', deCoin);
  check([deDroite, deHaut, deCoin].every((m) => Math.abs(m.wy) < 0.002), 'poussée vers le centre : le radeau ne tourne pas, d\'où qu\'on pète', [deDroite.wy, deHaut.wy, deCoin.wy]);
  // Réglages PROVISOIRES : poids du joueur (60 kg) et pet qui repart tout seul si le bouton reste enfoncé.
  const prov = await page.evaluate(async () => {
    const C = (await import('/js/radeau/config.js')).CONFIG, j = window.__radeau, out = {};
    j.commande({ x: 0, pete: false }); j.lacher(0); j.placerJoueur(Math.PI); let e = j.simuler(10);
    out.poids = { masse: C.joueurs.masse, penche: e.inclinaison, enfonce: e.eau - e.fond };
    C.joueurs.masse = 0; e = j.simuler(6); out.sansPoids = { penche: e.inclinaison, enfonce: e.eau - e.fond, total: j.corps().mass() };
    C.joueurs.masse = 60;
    // Seul le bouton compte ici : poussée coupée (à ×2,35, 3 s de pet emmenaient le radeau dans les rouleaux du couloir).
    const puissance = C.pets.puissance; C.pets.puissance = 0;
    C.pets.repartSiMaintenu = false; j.lacher(0); j.simuler(8); j.commande({ pete: true });
    let n = 0; while (n < 600 && !j.joueur().bloque) { j.simuler(1 / 60); n++; }
    j.simuler(C.pets.dureeRecuperation + 0.2); out.tenu = j.joueur();       // fesses revenues, bouton toujours enfoncé
    j.commande({ pete: false }); j.simuler(0.05); j.commande({ pete: true }); j.simuler(0.1); out.reappui = j.joueur();
    j.commande({ pete: false }); C.pets.repartSiMaintenu = true; C.pets.puissance = puissance;
    return out;
  });
  check(prov.poids.masse === 60 && prov.poids.penche > 0.3 && prov.poids.penche < 2, `poids PROVISOIRE (60 kg) : le radeau penche de ${prov.poids.penche.toFixed(1)}° vers le joueur, sans chavirer`, prov.poids);
  check(prov.sansPoids.penche < 0.1 && Math.abs(prov.sansPoids.total - cfg.radeau.masse) < 0.01 && prov.sansPoids.enfonce < prov.poids.enfonce - 0.005,
    `joueurs.masse = 0 (réglé depuis la console) : le joueur ne pèse plus rien, radeau à plat (${prov.sansPoids.penche.toFixed(2)}°)`, prov.sansPoids);
  check(!prov.tenu.pete && prov.reappui.pete, 'réglage repartSiMaintenu = false : il faut relâcher puis réappuyer pour repéter', prov);
  // Puissance des pets (SPEC.md §34) : UN seul réglage multiplie toute la poussée. Même pet de 1 s, puissance ×1 puis
  // ×1,5 : le radeau va 1,5 fois plus vite (la poussée est proportionnelle, le frottement de l'eau aussi à basse vitesse).
  const puiss = await page.evaluate(async () => {
    const C = (await import('/js/radeau/config.js')).CONFIG, j = window.__radeau, garde = C.pets.puissance, out = { reglage: garde };
    for (const p of [1, 1.5]) {
      C.pets.puissance = p; j.commande({ x: 0, pete: false }); j.lacher(0); j.placerJoueur(Math.PI); j.simuler(C.pets.dureeRecuperation + 6);
      const a = j.etat(); j.commande({ pete: true }); const b = j.simuler(1); j.commande({ pete: false });
      out[p] = Math.hypot(b.vx - a.vx, b.vz - a.vz);
    }
    C.pets.puissance = garde; j.simuler(C.pets.dureeRecuperation + 2);
    return out;
  });
  check(puiss.reglage === 2.35 && Math.abs(puiss[1.5] / puiss[1] - 1.5) < 0.1,
    `puissance des pets = un seul multiplicateur (réglé à ×${puiss.reglage}) : après 1 s de pet, ${puiss[1].toFixed(2)} m/s à ×1, ${puiss[1.5].toFixed(2)} m/s à ×1,5 (rapport ${(puiss[1.5] / puiss[1]).toFixed(2)})`, puiss);
  // Curseurs de calibration du panneau ?debug=1 (SPEC.md §34 et §35) : puissance des pets, vitesse du courant, période du
  // pendule, résistance de l'eau, avec leur valeur affichée ; ils changent les réglages EN DIRECT (le pendule ne saute pas
  // quand sa période change). Valeurs retenues par l'utilisateur (§35) : ×2,35, 6,6 m/s, 9 s ; résistance 0,30 (-70 %, §36) ;
  // distance de la caméra (§37) : 9 m.
  const curs = page.locator('.r3d-curseur');
  const curTextes = await curs.allInnerTexts();
  check(curTextes.length === 6 && /Commencer au point/.test(curTextes[5]) && /Puissance des pets\s*× 2\.35/.test(curTextes[0]) && /Vitesse du courant\s*6\.6 m\/s/.test(curTextes[1]) && /Période du pendule\s*9\.0 s/.test(curTextes[2])
    && /Résistance de l'eau\s*× 0\.30 \(−70 %\)/.test(curTextes[3]) && /Distance de la caméra\s*9\.0 m/.test(curTextes[4]),
    `panneau ?debug=1 : 5 curseurs avec leur valeur (${curTextes.map((t) => t.replace(/\s+/g, ' ')).join(' | ')})`, curTextes);
  // Outil de test (?debug=1, SPEC.md §36) : « Commencer au point » pose le radeau au point choisi, sans compter de mort.
  const choixPoint = page.getByRole('combobox', { name: 'Commencer au point' });
  const cp = { options: await choixPoint.locator('option').allInnerTexts() };
  await choixPoint.selectOption('3'); cp.p3 = await page.evaluate(() => window.__radeau.course());
  await choixPoint.selectOption('0'); cp.dep = await page.evaluate(() => window.__radeau.course());
  check(cp.options.join() === 'Départ,Point 1,Point 2,Point 3,Point 4,Point 5,Point 6,Point 7' && cp.p3.passes === 3 && Math.abs(cp.p3.s - cp.p3.points[2]) < 0.5 && cp.p3.morts === 0 && cp.dep.passes === 0,
    `« Commencer au point » (?debug=1) : point 3 → radeau à ${cp.p3.s.toFixed(1)} m, 3 points passés, aucune mort ; retour au départ`, cp);
  const regle = async (nom, v) => { await page.getByRole('slider', { name: nom }).fill(String(v)); return page.evaluate(async () => { const C = (await import('/js/radeau/config.js')).CONFIG; return { puissance: C.pets.puissance, courant: C.eau.courant.vitesse, pendule: C.obstacles.pendule.periode, resistance: C.eau.resistance }; }); };
  const cr = { puissance: await regle('Puissance des pets', 2.25), courant: await regle('Vitesse du courant', 5.2), pendule: await regle('Période du pendule', 5.5), resistance: await regle('Résistance de l\'eau', 0.4) };
  cr.textes = await curs.allInnerTexts();
  // Le pendule suit sa nouvelle période (un aller-retour complet en 5,5 s), et ne saute pas quand elle change (7 s → 5,5 s
  // d'une image à l'autre : il bouge de moins de 2,5°, comme à son allure normale : au plus 110° × 2π / 5,5 s / 60 = 2,1°).
  Object.assign(cr, await page.evaluate(async () => {
    const C = (await import('/js/radeau/config.js')).CONFIG, j = window.__radeau, A = () => j.obstacles().find((o) => o.type === 'pendule').angle, T = 1 / 60;
    let prec = A(), t = 0; const zeros = [];
    while (t < 14 && zeros.length < 3) { j.simuler(T); t += T; const a = A(); if (prec < 0 && a >= 0) zeros.push(t); prec = a; }
    C.obstacles.pendule.periode = 7; j.simuler(2.3); const a0 = A(); C.obstacles.pendule.periode = 5.5; j.simuler(T);
    return { periode: zeros.length >= 2 ? zeros[zeros.length - 1] - zeros[zeros.length - 2] : null, saut: Math.abs(A() - a0) };
  }));
  await regle('Puissance des pets', cfg.pets.puissance); await regle('Vitesse du courant', cfg.eau.courant.vitesse);
  await regle('Résistance de l\'eau', cfg.eau.resistance);
  cr.remis = await regle('Période du pendule', cfg.obstacles.pendule.periode);
  check(cr.puissance.puissance === 2.25 && cr.courant.courant === 5.2 && cr.pendule.pendule === 5.5 && cr.resistance.resistance === 0.4
    && /× 2\.25/.test(cr.textes[0]) && /5\.2 m\/s/.test(cr.textes[1]) && /5\.5 s/.test(cr.textes[2]) && /× 0\.40 \(−60 %\)/.test(cr.textes[3]),
    'les curseurs changent la puissance, le courant, la période du pendule et la résistance de l\'eau en direct, et affichent la nouvelle valeur', cr);
  check(cr.saut < 2.5 && cr.periode && Math.abs(cr.periode - 5.5) < 0.1,
    `période du pendule changée en pleine partie : il ne saute pas (${cr.saut.toFixed(2)}° en une image), puis balance en ${cr.periode && cr.periode.toFixed(2)} s`, cr);
  check(cr.remis.puissance === cfg.pets.puissance && cr.remis.courant === cfg.eau.courant.vitesse && cr.remis.pendule === cfg.obstacles.pendule.periode
    && cr.remis.resistance === cfg.eau.resistance, 'curseurs remis aux valeurs de config.js', cr.remis);
  // Résistance de l'eau (SPEC.md §35) : UN seul réglage multiplie le freinage du radeau, en glisse ET en rotation ; la
  // poussée des pets et le courant n'y sont pour rien. Le radeau, lancé à 3 m/s dans la grande étendue (eau calme), perd sa
  // vitesse en exp(-k t) : avec 0,30 (§36), k est 0,30 fois celui d'avant (il glisse bien plus loin) ; il reste contrôlable :
  // arrêté (< 0,2 m/s) en moins de 20 s, et lancé en toupie à 3 rad/s, il ne tourne plus (< 0,1 rad/s) en moins de 12 s
  // (§35, à 0,65 : moins de 10 s et 5 s ; mesuré au §36 à 0,30 : 13,8 s et 8,9 s).
  const frein = await page.evaluate(async () => {
    const C = (await import('/js/radeau/config.js')).CONFIG, j = window.__radeau, garde = C.eau.resistance, out = { reglage: garde }, T = 1 / 60;
    const poser = () => { j.commande({ x: 0, pete: false }); j.placerRadeau(280, 0, 0.05); j.simuler(3); return j.chemin.a(280, 0); };
    for (const r of [1, garde]) {
      C.eau.resistance = r; const p = poser(), o = { r };
      j.corps().setLinvel({ x: p.tx * 3, y: 0, z: p.tz * 3 }, true);
      let t = 0, v = 3; const x0 = j.etat();
      while (v > 0.2 && t < 20) { j.simuler(T); t += T; const e = j.etat(); v = Math.hypot(e.vx, e.vz); if (Math.abs(t - 1.2) < T / 2) o.v12 = v; }
      const x1 = j.etat(); o.arret = t; o.distance = Math.hypot(x1.x - x0.x, x1.z - x0.z);
      poser(); j.corps().setAngvel({ x: 0, y: 3, z: 0 }, true); t = 0; let w = 3, tours = 0;
      while (w > 0.1 && t < 20) { j.simuler(T); t += T; w = Math.abs(j.corps().angvel().y); tours += (w * T) / (2 * Math.PI); }
      o.toupie = t; o.tours = tours; out[r] = o;
    }
    C.eau.resistance = garde; j.lacher(0); j.simuler(4);
    return out;
  });
  const toupie1 = frein[frein.reglage];
  const kRapport = Math.log(frein[frein.reglage].v12 / 3) / Math.log(frein[1].v12 / 3);
  const fr = frein[frein.reglage];
  check(frein.reglage === 0.3 && Math.abs(kRapport - 0.3) < 0.08 && fr.distance > frein[1].distance * 1.3,
    `résistance de l'eau ×0,30 : le radeau lancé à 3 m/s freine ${kRapport.toFixed(2)} fois moins vite et glisse ${fr.distance.toFixed(1)} m (${frein[1].distance.toFixed(1)} m avec 1)`, frein);
  check(fr.arret < 20 && fr.toupie < 12 && fr.tours < 1.5 && fr.toupie > frein[1].toupie,
    `toujours contrôlable : arrêté en ${fr.arret.toFixed(1)} s (${frein[1].arret.toFixed(1)} s avec 1), lancé en toupie il ne tourne plus au bout de ${fr.toupie.toFixed(1)} s (${fr.tours.toFixed(2)} tour)`, frein);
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
  // Glisser à GAUCHE et à DROITE (retours après la section 1 : « je ne peux glisser que vers la droite ») avec chaque
  // commande : clavier (A / D, réponse de l'utilisateur §31 ; aussi la touche A d'un clavier AZERTY, code KeyQ ; Q ne fait
  // plus rien), joystick à l'écran (souris), manette (joystick et croix directionnelle).
  const angle1 = () => page.evaluate(() => window.__radeau.joueur(0).angle);
  /** Joueur remis à l'arrière ; agir() pendant 0,45 s puis relacher() : de combien il a tourné (< 0 = gauche, > 0 = droite). */
  const sens = async (agir, relacher) => {
    await page.evaluate(() => { const j = window.__radeau; j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI); });
    await W(120); const a = await angle1(); await agir(); await W(450); const b = await angle1(); await relacher(); await W(150);
    return ecA(b - a);
  };
  const toucheAzerty = (type) => page.evaluate((type) => document.dispatchEvent(new KeyboardEvent(type, { key: 'a', code: 'KeyQ', bubbles: true })), type);
  const gl = {
    a: await sens(() => page.keyboard.down('a'), () => page.keyboard.up('a')),
    d: await sens(() => page.keyboard.down('d'), () => page.keyboard.up('d')),
    q: await sens(() => page.keyboard.down('q'), () => page.keyboard.up('q')),
    azerty: await sens(() => toucheAzerty('keydown'), () => toucheAzerty('keyup')),
    // D enfoncée puis relâchée hors de la fenêtre (elle perd le focus) : D n'est plus comptée, A marche.
    coincee: await sens(async () => { await page.keyboard.down('d'); await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await page.keyboard.down('a'); },
      async () => { await page.keyboard.up('a'); await page.keyboard.up('d'); }),
  };
  const souris = (dx) => sens(async () => {
    const s = await page.locator('.r3d-stick').boundingBox();
    await page.mouse.move(s.x + s.width / 2, s.y + s.height / 2); await page.mouse.down();
    await page.mouse.move(s.x + s.width / 2 + dx, s.y + s.height / 2, { steps: 4 });
  }, () => page.mouse.up());
  gl.sourisG = await souris(-45); gl.sourisD = await souris(45);
  // Une manette (fausse, Gamepad API) : joystick à gauche (axe -1), à droite (+1).
  await page.evaluate(() => {
    const pad = (id) => ({ index: 0, id, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) });
    window.__pads = [pad('Manette de test')];
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__pads });
  });
  await W(200);
  const axe = (v) => page.evaluate((v) => { window.__pads[0].axes[0] = v; }, v);
  gl.maG = await sens(() => axe(-1), () => axe(0)); gl.maD = await sens(() => axe(1), () => axe(0));
  // Croix directionnelle (boutons 14 = gauche, 15 = droite de la manette standard) : fait aussi glisser.
  const croix = (n, v) => page.evaluate(([n, v]) => { window.__pads[0].buttons[n] = { pressed: v, value: v ? 1 : 0 }; }, [n, v]);
  gl.croixG = await sens(() => croix(cfg.commandes.manette.croix.gauche, true), () => croix(cfg.commandes.manette.croix.gauche, false));
  gl.croixD = await sens(() => croix(cfg.commandes.manette.croix.droite, true), () => croix(cfg.commandes.manette.croix.droite, false));
  // Un appareil reconnu comme manette dont le joystick reste bloqué d'un côté dès le branchement : il ne pousse pas le joueur
  // tout seul (sinon l'autre sens ne marcherait plus), et A glisse bien à gauche ; sa croix marche quand même.
  await page.evaluate(() => { window.__pads = [{ ...window.__pads[0], id: 'Manette bloquée', axes: [1, 0, 0, 0] }]; });
  gl.bloquee = await sens(async () => {}, async () => {});
  gl.bloqueeA = await sens(() => page.keyboard.down('a'), () => page.keyboard.up('a'));
  gl.bloqueeCroix = await sens(() => croix(cfg.commandes.manette.croix.gauche, true), () => croix(cfg.commandes.manette.croix.gauche, false));
  await page.evaluate(() => { window.__pads = []; });
  check(cfg.commandes.clavier[0].gauche.join() === 'a' && gl.a < -0.3 && gl.d > 0.3 && gl.azerty < -0.3 && Math.abs(gl.q) < 1e-6,
    `clavier : A glisse à gauche (${gl.a.toFixed(2)} rad), D à droite (${gl.d.toFixed(2)} rad), la touche A d'un clavier AZERTY aussi (${gl.azerty.toFixed(2)} rad) ; Q ne fait plus rien`, gl);
  check(gl.coincee < -0.3, `D restée « enfoncée » en quittant la fenêtre : elle est oubliée, A glisse à gauche (${gl.coincee.toFixed(2)} rad)`, gl);
  check(gl.sourisG < -0.3 && gl.sourisD > 0.3, `joystick à l'écran (souris) : à gauche (${gl.sourisG.toFixed(2)} rad) et à droite (${gl.sourisD.toFixed(2)} rad)`, gl);
  check(gl.maG < -0.3 && gl.maD > 0.3, `manette : joystick à gauche (${gl.maG.toFixed(2)} rad) et à droite (${gl.maD.toFixed(2)} rad)`, gl);
  check(gl.croixG < -0.3 && gl.croixD > 0.3, `manette : croix directionnelle à gauche (${gl.croixG.toFixed(2)} rad) et à droite (${gl.croixD.toFixed(2)} rad)`, gl);
  check(Math.abs(gl.bloquee) < 1e-6 && gl.bloqueeA < -0.3 && gl.bloqueeCroix < -0.3, 'manette au joystick bloqué d\'un côté dès le branchement : ignorée, A et la croix glissent quand même à gauche', gl);

  // « Relâcher le radeau » : le bouton le remet en l'air.
  await page.getByRole('button', { name: 'Relâcher le radeau' }).click();
  const relache = await page.evaluate(() => window.__radeau.etat());
  check(relache.y > relache.eau + cfg.radeau.hauteurDepart - 0.5, 'le bouton « Relâcher le radeau » le remet en l\'air', relache);

  // ---------- Le parcours de la démo, section 1 (SPEC.md §29, PROVISOIRE) ----------
  const parc = await page.evaluate(() => ({ n: window.__radeau.niveau(), c: window.__radeau.course() }));
  check(parc.n.murs > 20 && parc.n.obstacles >= 20 && parc.n.longueur > parc.c.ligne && parc.c.points.length === 7 && parc.c.points[1] > parc.c.points[0] + 50 && parc.c.points[2] > parc.c.points[1] + 50,
    `chenal de ${parc.n.longueur.toFixed(0)} m (${parc.n.murs} formes de berge), ${parc.n.obstacles} obstacles, points de passage 1, 2 et 3 à ${parc.c.points.map((s) => s.toFixed(1)).join(', ')} m`, parc);
  // Pendule (retours après la section 1) : rondin à piques EN TRAVERS du chenal, qui balance d'AVANT en ARRIÈRE (dans le
  // sens du chenal) et monte très haut aux deux bouts ; on passe dessous au bon moment, même seul.
  const PE = cfg.obstacles.pendule, Ex = cfg.obstacles.explosion;
  const pend = await page.evaluate(() => {
    const j = window.__radeau, T = 1 / 60, P = () => j.obstacles().find((o) => o.type === 'pendule');
    const o = P(), axe = j.chemin.a(o.s), out = { longueur: o.longueur, largeur: axe.largeur, rayon: o.rayon, eau: axe.y }; // hauteurs : au-dessus de l'eau
    out.a0 = o.angle; out.min = o.angle; out.max = o.angle; // sur 2 s (le sixième d'une période) : même autour d'un bout de sa course, il bouge
    for (let k = 0; k < 120; k++) { j.simuler(T); const a = P().angle; out.min = Math.min(out.min, a); out.max = Math.max(out.max, a); }
    out.a1 = P().angle;
    let lat = 0, avance = 0, haut = 0, bas = 99, amp = 0, sens = true;
    for (let k = 0; k < o.periode / T; k++) {
      j.simuler(T); const e = P(), dx = e.x - axe.x, dz = e.z - axe.z, av = dx * axe.tx + dz * axe.tz;
      lat = Math.max(lat, Math.abs(dx * axe.nx + dz * axe.nz)); avance = Math.max(avance, Math.abs(av));
      if (Math.abs(e.angle) > 5 && Math.sign(av) !== Math.sign(e.angle)) sens = false; // angle > 0 = parti vers l'avant
      haut = Math.max(haut, e.y - axe.y); bas = Math.min(bas, e.y - axe.y); amp = Math.max(amp, Math.abs(e.angle));
    }
    // Hauteur du radeau et des hippos posés sur l'eau (haut de leurs formes de collision ; capsule = hippo).
    j.placerRadeau(20, 0, 0.05); j.simuler(3);
    const c = j.corps(); let corps = 0, hippo = 0;
    for (let i = 0; i < c.numColliders(); i++) {
      const f = c.collider(i), sh = f.shape, capsule = sh.type === 2, y = f.translation().y + sh.halfHeight + (capsule ? sh.radius : 0);
      if (capsule) hippo = Math.max(hippo, y); else corps = Math.max(corps, y);
    }
    return { ...out, lat, avance, haut, bas, amp, sens, corps, hippo };
  });
  check(pend.max - pend.min > 10, `le pendule balance tout seul (${pend.a0.toFixed(0)}° → ${pend.a1.toFixed(0)}° en 2 s, ${(pend.max - pend.min).toFixed(0)}° parcourus)`, pend);
  check(Math.abs(pend.longueur - (pend.largeur - 2 * PE.marge)) < 0.01 && pend.lat < 0.01 && pend.avance > PE.bras * 0.95 && pend.sens,
    `rondin de ${pend.longueur.toFixed(1)} m en travers du chenal, qui balance d'avant en arrière dans le sens du chenal (jusqu'à ${pend.avance.toFixed(1)} m devant et derrière l'axe, ${pend.lat.toFixed(3)} m sur le côté)`, pend);
  check(Math.abs(pend.amp - PE.amplitude) < 1 && pend.haut - pend.rayon > cfg.camera.distance * Math.sin((cfg.camera.angle * Math.PI) / 180) && Math.abs(pend.bas - PE.bas) < 0.01,
    `il monte très haut aux deux bouts (± ${pend.amp.toFixed(0)}° : centre du rondin à ${pend.haut.toFixed(1)} m, plus haut que la caméra) et redescend à ${pend.bas.toFixed(1)} m`, pend);
  check(pend.bas - pend.rayon > pend.corps + 0.2 && pend.bas - pend.rayon < pend.hippo - 0.5,
    `tout en bas, il passe au-dessus du radeau (bas du rondin à ${(pend.bas - pend.rayon).toFixed(2)} m, radeau ${pend.corps.toFixed(2)} m) mais fauche les hippos (${pend.hippo.toFixed(2)} m)`, pend);
  // Un joueur seul attend 6,5 m avant l'axe, puis part à la phase φ du balancement (0 = le rondin passe en bas vers
  // l'avant). Moments choisis au milieu des plages mesurées (SPEC.md §34 : 6 départs sur 20 passent, avec ×1,5 et 9 s).
  const bonMoment = await piloter(page, 'pendule', 0.5), mauvaisMoment = await piloter(page, 'pendule', 0.2);
  check(bonMoment.res === 'passé', `un joueur seul, parti au bon moment, passe sous le pendule (${bonMoment.t.toFixed(1)} s, période ${PE.periode} s)`, bonMoment);
  check(mauvaisMoment.res === 'éclaté' && mauvaisMoment.cause && mauvaisMoment.cause.obstacle === 'pendule', `parti au mauvais moment, le rondin le fauche : le radeau éclate (${mauvaisMoment.s.toFixed(1)} m après le départ)`, mauvaisMoment);
  // Capture : le rondin passe tout en bas, au ras du radeau arrêté 3 m avant l'axe (hippo à l'arrière, hors de sa portée).
  await page.evaluate(() => { const j = window.__radeau; j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI); j.placerRadeau(j.obstacles().find((o) => o.type === 'pendule').s - 3, 0, 0.05); });
  for (let k = 0; k < 140; k++) {
    await W(100);
    const a = await page.evaluate(() => window.__radeau.obstacles().find((o) => o.type === 'pendule').angle);
    if (k > 15 && Math.abs(a) < 12) break;
  }
  await page.screenshot({ path: path.join(OUT, 'radeau3d-pendule.png') });
  check(await page.evaluate(() => !window.__radeau.course().eclate), 'le rondin passe au ras du radeau sans toucher le hippo resté à l\'arrière (capture radeau3d-pendule.png)');

  // Piques (retours après la section 1) : toucher un obstacle à piques fait ÉCLATER le radeau (une mort) ; les obstacles
  // sans piques (bambous, rochers, borne, berges) poussent seulement.
  const boum = await page.evaluate((E) => {
    const j = window.__radeau, T = 1 / 60, out = { piques: j.piques() };
    j.recommencer(); // le test du pendule (section 4) a passé les points 1 à 3 : on repart du départ
    // Couloir à piques (1b) : rouleaux sur les deux berges. Le joueur, à droite du radeau, pète → le radeau part à gauche.
    j.commande({ x: 0, pete: false }); j.placerJoueur(-Math.PI / 2);
    j.placerRadeau(13.5, 0.3, 0.05); j.simuler(0.5);
    out.avant = j.course(); j.commande({ pete: true });
    let n = 0; while (n < 400 && !j.course().eclate) { j.simuler(T); n++; }
    j.commande({ pete: false });
    out.t = n * T; out.debut = j.eclatement(); out.corps = j.corps().isEnabled();
    j.simuler(1.2); out.chute = j.eclatement();
    j.simuler(E.duree); out.apres = j.course(); out.fin = j.eclatement(); out.corps2 = j.corps().isEnabled();
    return out;
  }, Ex);
  check(boum.piques > 50, `obstacles à piques : ${boum.piques} formes de collision (${cfg.obstacles.piques.tuent.join(', ')})`, boum.piques);
  check(boum.debut && boum.t < 3 && !boum.debut.radeauVisible && !boum.corps && boum.debut.morceaux >= 20 && boum.debut.hippos.every((h) => !h.surLeRadeau),
    `le radeau touche un rouleau à piques (${boum.t.toFixed(2)} s) : il éclate en ${boum.debut && boum.debut.morceaux} morceaux, le hippo est projeté`, boum.debut);
  check(boum.chute && boum.chute.morceauxDansLEau > 0 && boum.chute.hippos.every((h) => h.dans && h.y < h.eau + 0.2 && h.y > h.eau - Ex.flotte - 0.3),
    'les morceaux et le hippo retombent dans l\'eau', boum.chute);
  check(!boum.fin && boum.corps2 && boum.apres.morts === boum.avant.morts + 1 && boum.apres.eclatements === boum.avant.eclatements + 1 && !boum.apres.eclate
    && Math.abs(boum.apres.s - boum.apres.depart) < 0.5,
    `au bout de ${Ex.duree} s : retour au dernier point de passage (ici le départ), une mort de plus (${boum.apres.morts})`, boum.apres);
  // Sans piques : un poteau de bambou du bassin de départ (parcours.js : s = 5,6 m, 1,4 m de la berge droite) pousse seulement.
  const bambou = await page.evaluate(() => {
    const j = window.__radeau, T = 1 / 60, poteau = j.chemin.a(5.6, -(6 - 1.4));
    j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI / 2); // à gauche : son pet pousse le radeau à droite, vers le bambou
    j.placerRadeau(5.6, -1.2, 0.05); j.simuler(0.5);
    const avant = j.course(); j.commande({ pete: true });
    let dmin = 99; for (let k = 0; k < 240; k++) { const e = j.simuler(T); dmin = Math.min(dmin, Math.hypot(e.x - poteau.x, e.z - poteau.z)); }
    j.commande({ pete: false });
    return { avant, apres: j.course(), dmin };
  });
  check(bambou.apres.eclatements === bambou.avant.eclatements && bambou.apres.morts === bambou.avant.morts && bambou.dmin > 1.75 && bambou.dmin < 2.3,
    `sans piques, un poteau de bambou arrête le radeau (centre à ${bambou.dmin.toFixed(2)} m du poteau) sans le faire éclater`, bambou);

  // ---------- Section 2 (SPEC.md §31, PROVISOIRE) : pilon, virages serrés, portes en « Λ », bassin, point 2 ----------
  const PIL = cfg.obstacles.pilon, PO = cfg.obstacles.porte;
  const mob = await page.evaluate(() => {
    const j = window.__radeau, T = 1 / 60, P2 = j.course().points[1], liste = (t) => j.obstacles().filter((o) => o.type === t && o.s < P2); // section 2 (la section 5 a aussi une porte et des pilons)
    const pil = liste('pilon')[0], axe = j.chemin.a(pil.s), out = { pilon: { ...pil, largeur: axe.largeur }, portes: liste('porte').map((o) => ({ ...o })) };
    let haut = 0, bas = 99, lat = 0, amp = 0, bouge = 0, signes = new Set();
    for (let k = 0; k < Math.max(pil.periode, out.portes[0].periode) / T; k++) {
      j.simuler(T); const p = liste('pilon')[0], g = liste('porte');
      haut = Math.max(haut, p.dessous); bas = Math.min(bas, p.dessous); lat = Math.max(lat, Math.hypot(p.x - axe.x, p.z - axe.z));
      amp = Math.max(amp, ...g.map((o) => Math.abs(o.angle))); g.forEach((o) => signes.add(Math.sign(Math.round(o.angle))));
      bouge = Math.max(bouge, ...g.map((o, i) => Math.hypot(o.x - out.portes[i].x, o.y - out.portes[i].y, o.z - out.portes[i].z)));
    }
    return { ...out, haut, bas, lat, amp, bouge, signes: [...signes], points: j.course().points };
  });
  check(mob.pilon.s > mob.points[0] && mob.pilon.s < mob.points[0] + 15 && mob.lat < 0.01 && Math.abs(mob.haut - PIL.haut) < 0.05 && mob.bas < PIL.bas + 0.05 && mob.pilon.periode === PIL.periode,
    `pilon ${(mob.pilon.s - mob.points[0]).toFixed(1)} m après le point 1, au milieu du chenal : il descend jusqu'à l'eau (dessous à ${mob.bas.toFixed(2)} m) et remonte à ${mob.haut.toFixed(1)} m, en ${PIL.periode} s`, mob);
  check(mob.bas < pend.corps && mob.haut > pend.hippo + 1,
    `en bas il écrase le radeau (${pend.corps.toFixed(2)} m), en haut il passe bien au-dessus des hippos (${pend.hippo.toFixed(2)} m)`, mob);
  check(mob.portes.length === 2 && mob.portes.every((o) => o.s > mob.pilon.s && o.s < mob.points[1]) && mob.portes[1].s - mob.portes[0].s > 5
    && Math.abs(mob.amp - PO.amplitude) < 0.5 && mob.signes.includes(1) && mob.signes.includes(-1) && mob.bouge < 0.01,
    `deux portes en « Λ » (${(mob.portes[1].s - mob.portes[0].s).toFixed(1)} m l'une de l'autre) qui basculent d'un côté puis de l'autre du chenal (± ${mob.amp.toFixed(0)}°), moyeu fixe`, mob);
  const attendre = () => page.evaluate((d) => window.__radeau.simuler(d + 0.5), Ex.duree);
  // Franchir le pilon ou les deux portes (pilote automatique, départ à la phase φ ; SPEC.md §34 : avec ×1,5, un joueur
  // seul passe le pilon 6 fois sur 20 et les portes 7 fois sur 20 en partant au hasard) : moments au milieu des plages.
  const pilBon = await piloter(page, 'pilon', 0.8);
  const pilMal = await piloter(page, 'pilon', 0.15);
  check(pilBon.res === 'passé', `un joueur seul, parti quand le pilon est en bas (il remonte pendant qu'il arrive), passe dessous (${pilBon.t.toFixed(1)} s)`, pilBon);
  check(pilMal.res === 'éclaté' && pilMal.cause && pilMal.cause.obstacle === 'pilon',
    `parti au mauvais moment, le pilon redescend sur lui : éclaté (${pilMal.cause && pilMal.cause.par} touché, ${pilMal.s.toFixed(1)} m après le départ)`, pilMal);
  const porBon = await piloter(page, 'portes', 0.325);
  const porMal = await piloter(page, 'portes', 0.6);
  check(porBon.res === 'passé', `parti au bon moment, il passe les deux portes (${porBon.t.toFixed(1)} s, période ${cfg.obstacles.porte.periode} s)`, porBon);
  check(porMal.res === 'éclaté' && porMal.cause && porMal.cause.obstacle === 'porte',
    `parti au mauvais moment, une barre à piques le touche : éclaté (${porMal.s.toFixed(1)} m après le départ)`, porMal);
  // Point 2 : la barre monte à son trait, le retour y ramène.
  const p2 = await page.evaluate(() => {
    const j = window.__radeau, P2 = j.course().points[1];
    j.commande({ x: 0, pete: false }); j.placerRadeau(P2 + 2, 0, 0.2); j.simuler(0.5);
    const avant = j.course(); j.placerRadeau(P2 + 6, 0, 0.2); j.simuler(0.3); j.retour(); j.simuler(2);
    return { avant, apres: j.course() };
  });
  check(p2.avant.passes === 2 && p2.avant.progression >= cfg.parcours.barre[1] && p2.avant.progression < cfg.parcours.barre[2]
    && Math.abs(p2.apres.s - p2.avant.points[1]) < 0.5 && p2.apres.morts === p2.avant.morts + 1,
    `point 2 passé (barre à ${(p2.avant.progression * 100).toFixed(1)} %, son trait à ${(cfg.parcours.barre[1] * 100).toFixed(1)} %) : le retour ramène au point 2`, p2);
  // Captures : le pilon en bas, puis les portes, depuis la caméra du jeu.
  await page.evaluate(() => { const j = window.__radeau; j.placerRadeau(j.obstacles().find((o) => o.type === 'pilon').s - 7, 0, 0.05); });
  for (let k = 0; k < 160; k++) { await W(100); if (k > 15 && await page.evaluate(() => window.__radeau.obstacles().find((o) => o.type === 'pilon').dessous < 1.2)) break; }
  await page.screenshot({ path: path.join(OUT, 'radeau3d-pilon.png') });
  await page.evaluate(() => { const j = window.__radeau; j.placerRadeau(j.obstacles().find((o) => o.type === 'porte').s - 4, 0, 0.05); });
  await W(1500);
  await page.screenshot({ path: path.join(OUT, 'radeau3d-portes.png') });

  // ---------- Section 3 (SPEC.md §32, PROVISOIRE) : toboggan (pente + courant), grand bassin calme, croix, point 3 ----------
  // Règle de l'utilisateur : sur les toboggans, la pente et le courant font avancer le radeau tout seul ; dans les
  // parties calmes, aucun courant.
  const CR = cfg.obstacles.croix, CO = cfg.eau.courant;
  const s3 = await page.evaluate(async () => {
    const C = (await import('/js/radeau/config.js')).CONFIG, j = window.__radeau, ch = j.chemin, [, P2, P3] = j.course().points, out = { P2, P3 };
    const prof = []; for (let s = P2; s <= P3; s += 0.5) { const p = ch.a(s); prof.push({ s, y: p.y, pente: p.pente, k: p.courant }); }
    const tob = prof.filter((p) => p.k > 0.99), calme = prof.filter((p) => p.k === 0);
    out.haut = tob[0].s; out.bas = tob[tob.length - 1].s; out.yP2 = ch.a(P2).y; out.yP3 = ch.a(P3).y;
    out.descend = prof.every((p, i) => i === 0 || p.y <= prof[i - 1].y + 1e-9);
    out.penteTob = Math.max(...tob.map((p) => p.pente)); out.calmes = calme.length; out.penteCalme = Math.max(...calme.map((p) => Math.abs(p.pente)));
    // Le radeau posé en haut du toboggan, personne ne pète : il descend tout seul. Rien ne le tue sur le toboggan ; avec le
    // courant retenu (6,6 m/s, SPEC.md §35), il arrive en bas si vite qu'il glisse dans le bassin jusqu'à la première croix
    // (il faut piloter) : on note seulement où.
    j.commande({ x: 0, pete: false }); j.placerRadeau(out.haut, 0, 0.05); j.simuler(0.5);
    const e0 = j.course().eclatements, c0 = j.course();
    j.simuler(3); const c3 = j.course(), e3 = j.etat();
    out.avance3 = c3.s - c0.s; out.vitesse3 = e3.vh; out.surLEau = e3.y - e3.eau; out.eauSous = e3.eau - ch.a(c3.s).y;
    let n = 0; while (j.course().s < out.bas && j.course().eclatements === e0 && n < 1200) { j.simuler(1 / 60); n++; }
    out.basAtteint = j.course().s; out.vBas = j.etat().vh; out.eclTob = j.course().eclatements - e0;
    n = 0; while (j.course().eclatements === e0 && n < 1500) { j.simuler(1 / 60); n++; }
    out.apres = j.course().eclatements > e0 ? { s: j.course().s, cause: j.eclatement() && j.eclatement().cause } : null;
    j.simuler(C.obstacles.explosion.duree + 0.5);
    // Même descente avec les réglages du §32 (courant 3,5 m/s, freinage d'avant) : il s'arrête dans le bassin calme, sans
    // toucher de piques (l'eau calme n'a pas de courant). Avec 3,5 m/s et la résistance 0,65, il glisse jusqu'à la croix.
    const courant = C.eau.courant.vitesse, resistance = C.eau.resistance; C.eau.courant.vitesse = 3.5; C.eau.resistance = 1;
    j.placerRadeau(out.haut, 0, 0.05); j.simuler(0.5); const e1 = j.course().eclatements, m1 = j.course().morts;
    j.simuler(20); const c20 = j.course(), e20 = j.etat(); out.fin = c20.s; out.vFin = e20.vh; out.kFin = ch.a(c20.s).courant;
    j.simuler(5); out.bouge = j.course().s - c20.s; out.morts = j.course().morts - m1; out.eclatements = j.course().eclatements - e1;
    C.eau.courant.vitesse = courant; C.eau.resistance = resistance;
    // Croix qui tournent : vitesse et sens de chacune.
    const liste = () => j.obstacles().filter((o) => o.type === 'croix' && o.s > P2 && o.s < P3), a0 = liste().map((o) => o.angle); // celles du bassin
    j.simuler(1); out.croix = liste().map((o, i) => { const p = ch.a(o.s); return { s: o.s, d: (o.x - p.x) * p.nx + (o.z - p.z) * p.nz, y: o.y, eau: p.y, vitesse: o.vitesse, tour: ((o.angle - a0[i] + 540) % 360) - 180 }; });
    return out;
  });
  check(s3.descend && s3.yP3 < s3.yP2 - 4 && s3.penteTob < -0.03 && s3.calmes > 40 && s3.penteCalme < 1e-3,
    `l'eau descend de ${(s3.yP2 - s3.yP3).toFixed(1)} m du point 2 au point 3, seulement sur le toboggan (${s3.haut.toFixed(0)} → ${s3.bas.toFixed(0)} m) ; ailleurs elle est plate et sans courant`, s3);
  check(s3.avance3 > 7 && s3.vitesse3 > CO.vitesse - 0.5 && Math.abs(s3.surLEau) < 0.6 && Math.abs(s3.eauSous) < 0.05,
    `personne ne pète : sur le toboggan le radeau avance tout seul (${s3.avance3.toFixed(1)} m en 3 s, ${s3.vitesse3.toFixed(1)} m/s ; courant ${CO.vitesse} m/s), posé sur l'eau qui descend`, s3);
  check(s3.basAtteint >= s3.bas && s3.eclTob === 0 && s3.vBas > CO.vitesse - 1 && (!s3.apres || s3.apres.s > s3.bas),
    `rien ne le tue sur le toboggan : il arrive en bas à ${s3.vBas.toFixed(1)} m/s, puis glisse dans le bassin calme${s3.apres ? ` jusqu'à ${s3.apres.cause ? `un obstacle (${s3.apres.cause.obstacle})` : 'un obstacle'}, ${(s3.apres.s - s3.bas).toFixed(1)} m après le bas` : ''}`, s3);
  check(s3.fin > s3.bas && s3.kFin === 0 && s3.vFin < 0.1 && Math.abs(s3.bouge) < 0.05 && s3.morts === 0 && s3.eclatements === 0,
    `avec les réglages du §32 (courant 3,5 m/s, résistance de l'eau 1), il arrive dans le grand bassin (eau calme) et s'y arrête : immobile ensuite (${s3.bouge.toFixed(3)} m en 5 s), sans toucher de piques`, s3);
  check(s3.croix.length === 3 && s3.croix.every((o) => o.s > s3.bas && o.s < s3.P3 && Math.abs(Math.abs(o.tour) - CR.vitesse) < 0.5 && Math.sign(o.tour) === Math.sign(o.vitesse)
    && Math.abs(o.y - o.eau - CR.hauteur) < 0.01) && s3.croix.some((o) => o.vitesse > 0) && s3.croix.some((o) => o.vitesse < 0)
    && s3.croix.every((o, i) => i === 0 || Math.sign(o.d) !== Math.sign(s3.croix[i - 1].d)),
    `3 croix dans le bassin, une fois à gauche, une fois à droite (${s3.croix.map((o) => o.d.toFixed(1)).join(', ')} m), qui tournent à ${CR.vitesse}°/s dans un sens ou dans l'autre`, s3.croix);
  // Une croix ou un rondin à piques fait éclater le radeau.
  const toucher3 = (type) => page.evaluate(async ([type, Bc]) => {
    const j = window.__radeau, ch = j.chemin, T = 1 / 60, P2 = j.course().points[1];
    let s, d;
    if (type === 'croix') { const o = j.obstacles().find((q) => q.type === 'croix'), p = ch.a(o.s); s = o.s; const dc = (o.x - p.x) * p.nx + (o.z - p.z) * p.nz; d = dc - Math.sign(dc) * (Bc - 0.8); }
    else {
      // Le 2e rondin du bassin : le 1er est à portée des bras de la 2e croix (selon le moment, la croix l'éclatait avant).
      const { PARCOURS } = await import('/js/radeau/parcours.js'), o = PARCOURS.obstacles.filter((q) => q.type === 'rondin' && q.s > P2)[1];
      s = o.s; d = o.cote * (ch.a(o.s).largeur / 2 - o.bord - 2);
    }
    j.commande({ x: 0, pete: false }); j.placerRadeau(s, d, 0.05);
    const e0 = j.course().eclatements; let t = 0;
    while (t < 20 && j.course().eclatements === e0) { j.simuler(T); t += T; }
    return { t, s, d, cause: j.eclatement() && j.eclatement().cause };
  }, [type, CR.bras]);
  const croixTue = await toucher3('croix'); await attendre();
  const rondinTue = await toucher3('rondin'); await attendre();
  check(croixTue.cause && croixTue.cause.obstacle === 'croix', `radeau posé à portée des bras d'une croix : un bras à piques arrive et le fait éclater (${croixTue.t.toFixed(1)} s)`, croixTue);
  check(rondinTue.cause && rondinTue.cause.obstacle === 'rondin', 'radeau posé contre un rondin à piques du bassin : éclaté', rondinTue);
  // Point 3 : la barre monte à son trait, le retour y ramène (et le radeau y retombe sur l'eau du bassin, plus bas).
  const p3 = await page.evaluate(() => {
    const j = window.__radeau, P3 = j.course().points[2];
    j.commande({ x: 0, pete: false }); j.placerRadeau(P3 + 2, 0, 0.2); j.simuler(0.5);
    const avant = j.course(); j.placerRadeau(P3 + 6, 0, 0.2); j.simuler(0.3); j.retour(); j.simuler(2);
    const e = j.etat(); return { avant, apres: j.course(), y: e.y, eau: e.eau };
  });
  check(p3.avant.passes === 3 && p3.avant.progression >= cfg.parcours.barre[2] && p3.avant.progression < cfg.parcours.barre[3]
    && Math.abs(p3.apres.s - p3.avant.points[2]) < 0.5 && p3.apres.morts === p3.avant.morts + 1 && Math.abs(p3.y - p3.eau) < 0.6 && p3.eau < -4,
    `point 3 passé (barre à ${(p3.avant.progression * 100).toFixed(1)} %, son trait à ${(cfg.parcours.barre[2] * 100).toFixed(1)} %) : le retour ramène au point 3, sur l'eau du bassin (${p3.eau.toFixed(1)} m)`, p3);
  // Captures : le toboggan, puis les croix du bassin, depuis la caméra du jeu.
  await page.evaluate((s) => window.__radeau.placerRadeau(s + 6, 0, 0.05), s3.haut);
  await W(1500);
  await page.screenshot({ path: path.join(OUT, 'radeau3d-toboggan.png') });
  await page.evaluate((s) => window.__radeau.placerRadeau(s - 6, 0, 0.05), s3.croix[0].s);
  await W(1500);
  await page.screenshot({ path: path.join(OUT, 'radeau3d-croix.png') });

  // ---------- Ordre demandé (SPEC.md §33, difficulté progressive) et section 4, partie 1 ----------
  // Le pendule n'est plus en section 1 : une croix dans une baie à sa place ; lui est après le point 3, avant le ciel.
  const PQ = cfg.obstacles.plaque;
  const sec4 = await page.evaluate(() => {
    const j = window.__radeau, ch = j.chemin, c = j.course(), ob = j.obstacles(), P = c.points;
    let ciel = null; for (let s = P[2]; s < c.ligne; s += 0.25) if (ch.a(s).ciel) { ciel = s; break; }
    const pend = ob.filter((o) => o.type === 'pendule' && o.s < P[5]), croix1 = ob.filter((o) => o.type === 'croix' && o.s < P[0]);
    const plaques = ob.filter((o) => o.type === 'plaque').map((o) => ({ s: o.s, cote: o.cote, poteau: ch.localiser(o.x, o.z, 0, 1e4).d }));
    return { P, ligne: c.ligne, ciel, pend: pend.map((o) => o.s), croix1: croix1.map((o) => { const l = ch.localiser(o.x, o.z, 0, 1e4); return { s: o.s, d: l.d, dc: l.dc, largeur: l.largeur, bras: o.bras }; }), plaques };
  });
  check(sec4.croix1.length === 1 && sec4.pend.length === 1 && sec4.pend[0] > sec4.P[2] && sec4.ciel && sec4.pend[0] < sec4.ciel,
    `ordre demandé : une croix dans la ligne droite de la section 1 (${sec4.croix1.map((o) => o.s.toFixed(0)).join()} m), le pendule après le point 3 (${sec4.pend.map((s) => s.toFixed(0)).join()} m), avant le décor du ciel (${sec4.ciel && sec4.ciel.toFixed(0)} m)`, sec4);
  // La croix de la section 1 est AU MILIEU de l'eau de la baie (retour de l'utilisateur, SPEC.md §34) : on passe d'un
  // côté ou de l'autre en évitant ses bras. À gauche, un joueur seul passe au bon moment et éclate au mauvais (au pilote
  // automatique, 11 départs au hasard sur 20 passent).
  const cx1 = sec4.croix1[0];
  const croixBon = await piloter(page, 'croix1', 0.5), croixMal = await piloter(page, 'croix1', 0.1);
  check(Math.abs(cx1.d - cx1.dc) < 0.05 && cx1.largeur / 2 - cfg.obstacles.croix.bras > cfg.radeau.forme.tube.exterieur * 1.6,
    `section 1 : la croix tourne au milieu de l'eau de la baie (moyeu à ${cx1.d.toFixed(2)} m, milieu de l'eau ${cx1.dc.toFixed(2)} m), il reste ${(cx1.largeur / 2 - cfg.obstacles.croix.bras).toFixed(1)} m de chaque côté de ses bras`, cx1);
  check(croixBon.res === 'passé' && croixMal.res === 'éclaté' && croixMal.cause && croixMal.cause.obstacle === 'croix',
    `un joueur seul qui passe à gauche, entre ses bras et les rouleaux : passe au bon moment (${croixBon.t.toFixed(1)} s), éclate sur un bras au mauvais`, { croixBon, croixMal });
  // Plaques à clous de la lagune : elles pivotent sur leur poteau, de « fermée » (le long de la berge) à « ouverte » (en travers).
  const plq = await page.evaluate(() => {
    const j = window.__radeau, T = 1 / 60, ch = j.chemin, pl = () => j.obstacles().filter((o) => o.type === 'plaque'), out = pl().map(() => ({ min: 999, max: -999, boutMin: 99 }));
    for (let k = 0; k < pl()[0].periode / T; k++) {
      j.simuler(T);
      pl().forEach((o, i) => { const b = ch.localiser(o.bout.x, o.bout.z, 0, 1e4), r = out[i]; r.min = Math.min(r.min, o.angle); r.max = Math.max(r.max, o.angle); r.boutMin = Math.min(r.boutMin, Math.abs(b.d)); });
    }
    return out;
  });
  check(sec4.plaques.length === 2 && sec4.plaques.every((o) => o.s > sec4.P[2] && o.s < sec4.pend[0] && Math.abs(Math.abs(o.poteau) - 5.5) < 0.2) && sec4.plaques[0].cote !== sec4.plaques[1].cote
    && plq.every((r) => Math.abs(r.min - PQ.ferme) < 1 && Math.abs(r.max - PQ.ouvert) < 1 && r.boutMin < 2.6),
    `lagune : 2 plaques à clous au bord, une de chaque côté, qui pivotent de ${PQ.ferme}° à ${PQ.ouvert}° en ${PQ.periode} s (ouvertes, leur bout arrive à ${plq.map((r) => r.boutMin.toFixed(1)).join(' et ')} m du milieu)`, { sec4, plq });
  // Plaque A seule (pilote automatique : 7 départs au hasard sur 20 passent avec ×1,5, SPEC.md §34).
  const plA = sec4.plaques[0], plaqueBon = await piloter(page, 'plaqueA', 0.7), plaqueMal = await piloter(page, 'plaqueA', 0.2);
  check(plaqueBon.res === 'passé', `un joueur seul, parti quand la plaque se referme, passe à côté de l'îlot (${plaqueBon.t.toFixed(1)} s)`, plaqueBon);
  check(plaqueMal.res === 'éclaté' && plaqueMal.cause && plaqueMal.cause.obstacle === 'plaque', 'parti quand elle s\'ouvre, ses clous le touchent : éclaté', plaqueMal);
  // Îlots : ils poussent sans tuer (radeau poussé contre le premier îlot pendant 3 s).
  const ilot = await page.evaluate(async () => {
    const j = window.__radeau, T = 1 / 60, { PARCOURS } = await import('/js/radeau/parcours.js'), P3 = j.course().points[2];
    const o = PARCOURS.obstacles.find((q) => q.type === 'ilot' && q.s > P3), bord = o.d + Math.sign(-o.d) * o.large / 2;
    j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI / 2 * Math.sign(-o.d)); j.placerRadeau(o.s, bord - Math.sign(o.d) * 2.2, 0.05); j.simuler(1);
    const e0 = j.course().eclatements; let dMin = 99;
    for (let t = 0; t < 3; t += T) { j.commande({ x: 0, pete: true }); j.simuler(T); dMin = Math.min(dMin, Math.abs(j.course().d - o.d)); }
    j.commande({ x: 0, pete: false });
    return { o, bord, dMin, eclatements: j.course().eclatements - e0 };
  });
  check(ilot.eclatements === 0 && ilot.dMin > ilot.o.large / 2 + 0.8, `îlot de sable : le radeau poussé contre lui s'arrête à son bord (${(ilot.dMin - ilot.o.large / 2).toFixed(1)} m du bord), sans éclater`, ilot);
  // Décor du ciel (SPEC.md §37) : chenal PLAT, AUCUN mur (liseré plat), un peu de courant ; l'eau n'est que dans le
  // chenal : poussé sur le côté, le radeau tombe dans le vide = une mort (retour au point 3) ; posé à côté, pareil.
  const ciel = await page.evaluate((sCiel) => {
    const j = window.__radeau, T = 1 / 60, ch = j.chemin, out = {};
    let sE = sCiel; while (ch.a(sE).largeur > 5) sE += 0.5; // début du chenal étroit
    j.commande({ x: 0, pete: false }); j.placerRadeau(sE + 1, 0, 0.05); j.simuler(1);
    out.largeur = ch.a(sE + 1).largeur; out.flotte = j.etat().immersion > 0; out.v = j.eauIci().courant; out.pente = j.eauIci().pente;
    const P6 = j.course().points[5]; // ciel plat jusqu'au point 6 (toboggan de la section 7 et chute de la section 8 ensuite)
    const ys = []; for (let s = sCiel; s < P6; s += 2) ys.push(ch.a(s).y);
    out.ecartY = Math.max(...ys) - Math.min(...ys);
    const A = j.obstacles().find((o) => o.type === 'anneau'); // 12 m avant le 1er demi-anneau (il dépasse du chenal)
    j.placerRadeau(A.s - 12, 0, 0.05); j.placerJoueur(Math.PI / 2); j.simuler(0.3); // à gauche : il pousse vers la droite
    const m0 = j.course().morts, e0 = j.course().eclatements; let t = 0;
    for (; t < 8 && j.course().morts === m0; t += T) { j.commande({ x: 0, pete: true }); j.simuler(T); }
    j.commande({ x: 0, pete: false });
    out.cote = { t, morts: j.course().morts - m0, eclatements: j.course().eclatements - e0, s: j.course().s, P3: j.course().points[2] };
    j.recommencer();
    const m1 = j.course().morts; j.placerRadeau(sCiel + 6, ch.a(sCiel + 6).largeur / 2 + 4, 0.05); t = 0;
    while (t < 5 && j.course().morts === m1) { j.simuler(T); t += T; }
    j.simuler(1.5);
    out.chute = { t, morts: j.course().morts - m1, s: j.course().s, P3: j.course().points[2] };
    return out;
  }, sec4.ciel);
  check(ciel.flotte && ciel.largeur < 5 && ciel.v > 1 && ciel.v < 3 && ciel.ecartY < 0.01 && Math.abs(ciel.pente) < 0.1,
    `chenal du ciel (${ciel.largeur.toFixed(1)} m) : à plat (${ciel.ecartY.toFixed(3)} m d'écart de hauteur), courant ${ciel.v.toFixed(2)} m/s`, ciel);
  check(ciel.cote.morts === 1 && ciel.cote.eclatements === 0 && ciel.cote.t < 6 && Math.abs(ciel.cote.s - ciel.cote.P3) < 1,
    `sans mur : poussé sur le côté, le radeau tombe dans le vide (${ciel.cote.t.toFixed(1)} s) : une mort, retour au point 3`, ciel.cote);
  check(ciel.chute.morts === 1 && ciel.chute.t < 3 && Math.abs(ciel.chute.s - ciel.chute.P3) < 1,
    `posé à côté du chenal du ciel, il tombe dans le vide (${ciel.chute.t.toFixed(1)} s) : une mort, retour au point 3`, ciel.chute);
  // Demi-anneaux (SPEC.md §37, §38) : 4, couchés à plat, axe au milieu du chenal, ≈ 2,7 fois plus larges que le chenal
  // (captures de l'utilisateur), qui tournent à +30°/s (sens des aiguilles d'une montre vu du dessus). Sans pet, lâché
  // 3 m avant le 1er : selon le moment, il éclate contre l'anneau ou passe. Un joueur seul à l'avant (pilote automatique) :
  // il attend hors de l'anneau, entre quand l'arc est devant, attend au milieu qu'il passe derrière, puis sort (mesuré au
  // §38 : 7 réglages sur 9 passent).
  const anneaux = await page.evaluate(() => {
    const j = window.__radeau, an = () => j.obstacles().filter((o) => o.type === 'anneau'), ch = j.chemin, out = {};
    j.recommencer(); const a0 = an(); j.simuler(1); const a1 = an(), A = a0[0], p = ch.a(A.s), R = A.rayon;
    out.liste = a0.map((o, k) => ({ s: o.s, tourne: (((a1[k].angle - o.angle + 540) % 360) - 180), rayon: o.rayon, hauteur: o.hauteur, largeur: ch.a(o.s).largeur }));
    const lon = () => { const e = j.etat(); return (e.x - p.x) * p.tx + (e.z - p.z) * p.tz; };
    const ecart = (a, b) => ((a - b) % 360 + 540) % 360 - 180;
    const attendre = (phi) => { for (let k = 0; k < 400; k++) { if (Math.abs(ecart(an()[0].angle, phi)) < 2) break; j.simuler(0.05); } };
    const passage = (phi) => {
      j.recommencer(); j.commande({ x: 0, pete: false }); j.placerRadeau(284, 0, 0.05); j.placerJoueur(Math.PI); j.simuler(0.2);
      attendre(phi); j.placerRadeau(A.s - R - 3, 0, 0.05); let res = 'passé';
      for (let t = 0; t < 20; t += 0.05) { j.simuler(0.05); const e = j.eclatement(); if (e) { res = e.cause && e.cause.obstacle; break; } if (lon() > R + 2.5) break; }
      if (j.eclatement()) j.simuler(3.5);
      return res;
    };
    out.passages = []; for (let c = 0; c < 360; c += 30) out.passages.push(passage(c));
    const pilote = (r1, r2) => {
      j.recommencer(); j.commande({ x: 0, pete: false }); j.placerRadeau(284, 0, 0.05); j.placerJoueur(0); j.simuler(0.2);
      attendre(0); j.placerRadeau(A.s - R - 3, 0, 0.05); let etape = 'attente';
      for (let t = 0; t < 40; t += 1 / 60) {
        const a = an()[0].angle, l = lon();
        if (etape === 'attente' && Math.abs(ecart(a, r1)) < 4) etape = 'entre';
        if (etape === 'entre' && l > -1.7) etape = 'milieu';
        if (etape === 'milieu' && Math.abs(ecart(a, r2)) < 4) etape = 'sort';
        const cible = etape === 'attente' ? -(R + 3) : etape === 'milieu' ? -0.5 : 99;
        j.commande({ x: 0, pete: l > cible }); j.simuler(1 / 60);
        const e = j.eclatement(); if (e) { j.commande({ pete: false }); j.simuler(3.5); return 'éclaté (' + etape + ')'; }
        if (l > R + 3) { j.commande({ pete: false }); return 'passé'; }
      }
      j.commande({ pete: false });
      return 'bloqué';
    };
    out.pilote = [pilote(260, 90), pilote(300, 30)];
    // Après le dernier anneau, sans pilote : le courant le mène au point 4 (barre 50,3 %).
    j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI); j.placerRadeau(a0[3].s + R + 2.5, 0, 0.05);
    for (let t = 0; t < 10 && !out.point4; t += 0.1) { j.simuler(0.1); const c = j.course(); if (c.passes >= 4) out.point4 = { t, barre: c.progression }; }
    j.recommencer();
    return out;
  });
  check(anneaux.liste.length === 4 && anneaux.liste.every((o) => Math.abs(o.tourne - cfg.obstacles.anneau.vitesse) < 0.5 && 2 * o.rayon > 2.4 * o.largeur && o.hauteur < 1),
    `4 demi-anneaux couchés à plat, ≈ 2,7 fois plus larges que le chenal, qui tournent comme un balai (${anneaux.liste.map((o) => o.tourne.toFixed(0) + '°/s').join(', ')})`, anneaux.liste);
  check(anneaux.passages.includes('passé') && anneaux.passages.includes('anneau'),
    `sans pet, lâché juste avant le 1er anneau : il éclate contre lui ou passe selon le moment (${anneaux.passages.join(', ')})`, anneaux.passages);
  check(anneaux.pilote.includes('passé'), `un joueur seul qui attend au milieu de l'anneau passe (${anneaux.pilote.join(', ')})`, anneaux.pilote);
  check(anneaux.point4 && Math.abs(anneaux.point4.barre - cfg.parcours.barre[3]) < 0.01,
    `après le dernier anneau, le courant mène au point 4 (barre ${anneaux.point4 && (anneaux.point4.barre * 100).toFixed(1)} %)`, anneaux.point4);
  // Section 5 (SPEC.md §39) : porte en « Λ », 3 barrières qui pivotent, 2 pilons, point 5 (flèches, pas de portique).
  const sec5 = await page.evaluate(() => {
    const j = window.__radeau, pts = j.course().points, out = {};
    const ob = () => j.obstacles().filter((o) => o.s > pts[3] && o.s < pts[4]);
    const B = () => ob().filter((o) => o.type === 'barriere');
    out.types = ob().map((o) => o.type).join(',');
    j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI);
    // Barrière 1 : attendre qu'elle soit fermée (minimum de l'angle), mesurer son ouverture une demi-période plus tard.
    let prev = B()[0].angle, prevD = 0;
    for (let n = 0; n < 1200; n++) { j.simuler(1 / 60); const a = B()[0].angle, d = a - prev; if (prevD < 0 && d >= 0) break; prev = a; prevD = d; }
    const b0 = B()[0]; out.ferme = b0.angle; out.hauteur = b0.y - j.chemin.a(b0.s).y;
    j.simuler(b0.periode / 2); out.ouvert = B()[0].angle;
    j.simuler(b0.periode / 2);   // de nouveau fermée
    // Le radeau fonce dessus pendant qu'elle est fermée : un hippo touche les piques, le radeau éclate.
    j.placerRadeau(b0.s - 3.2, 0, 0.05); const e0 = j.course().eclatements;
    for (let t = 0; t < 3 && !out.eclate; t += 1 / 60) { j.commande({ x: 0, pete: true }); j.simuler(1 / 60); if (j.course().eclatements > e0) out.eclate = j.eclatement() && j.eclatement().cause; }
    j.commande({ pete: false }); j.simuler(4);
    // Point 5 : barre, puis retour au point 5.
    j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI); j.placerRadeau(pts[4] - 3, 0, 0.05);
    for (let t = 0; t < 6 && !out.p5; t += 1 / 60) { j.commande({ x: 0, pete: true }); j.simuler(1 / 60); const c = j.course(); if (c.passes >= 5) out.p5 = { barre: c.progression }; }
    j.commande({ pete: false }); j.retour(); j.simuler(2); out.retour = j.course().s - pts[4];
    // Posé à côté du chenal du zigzag : il tombe dans le vide = une mort, retour au point 4.
    j.recommencer(); const m0 = j.course().morts; j.placerRadeau(pts[3] + 80, 5, 0.3);
    for (let t = 0; t < 8 && !out.chute; t += 0.1) { j.simuler(0.1); if (j.course().morts > m0) out.chute = { s: j.course().s - pts[3] }; }
    j.recommencer();
    return out;
  });
  check(sec5.types === 'porte,barriere,barriere,barriere,pilon,pilon', `section 5 : porte en « Λ », 3 barrières, 2 pilons (${sec5.types})`, sec5.types);
  check(Math.abs(sec5.ferme) < 3 && Math.abs(sec5.ouvert - cfg.obstacles.barriere.ouvert) < 6 && Math.abs(sec5.hauteur - cfg.obstacles.barriere.hauteur) < 0.05,
    `barrière : en travers (${sec5.ferme.toFixed(0)}°) puis rabattue (${sec5.ouvert.toFixed(0)}°), à ${sec5.hauteur.toFixed(2)} m au-dessus de l'eau`, sec5);
  check(sec5.eclate && sec5.eclate.obstacle === 'barriere' && sec5.eclate.par === 'hippo', 'barrière fermée : un hippo touche ses piques, le radeau éclate', sec5.eclate);
  check(sec5.p5 && Math.abs(sec5.p5.barre - cfg.parcours.barre[4]) < 0.01 && Math.abs(sec5.retour) < 1,
    `point 5 : barre ${sec5.p5 && (sec5.p5.barre * 100).toFixed(1)} %, retour au point 5`, sec5);
  check(sec5.chute && Math.abs(sec5.chute.s) < 1, 'à côté du chenal du zigzag : il tombe (une mort), retour au point 4', sec5.chute);
  // Section 6 (SPEC.md §40) : 2 bassins ronds avec une croix qui tourne dans le sens des aiguilles d'une montre vu du dessus,
  // falaises grises, point 6. Un joueur seul qui attend à l'entrée puis se glisse entre deux bras et tourne avec eux passe ;
  // celui qui fonce tout droit éclate.
  const sec6 = await page.evaluate(() => {
    const j = window.__radeau, pts = j.course().points, out = {}, T = 1 / 60, ch = j.chemin;
    const ecart = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const croix = () => j.obstacles().filter((o) => o.s > pts[4] && o.s < pts[5]);
    out.types = croix().map((o) => o.type + o.vitesse).join(',');
    const c0 = croix()[0], H = { x: c0.x, z: c0.z }, w = (c0.vitesse * Math.PI) / 180, pc = ch.a(c0.s);
    out.bassin = { largeur: pc.largeur, croix: Math.hypot(H.x - pc.x, H.z - pc.z) };
    const vers = (vx, vz) => { // vitesse voulue (monde) → glisse et pet du joueur 1
      const e = j.etat(), ux = vx - e.vx, uz = vz - e.vz, q = j.corps().rotation();
      const cap = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
      const d = ecart(Math.atan2(-(ux * Math.cos(cap) - uz * Math.sin(cap)), -(ux * Math.sin(cap) + uz * Math.cos(cap))) - j.joueur().angle);
      j.commande({ x: Math.max(-1, Math.min(1, d * 3)), pete: Math.hypot(ux, uz) > 0.2 && Math.abs(d) < 0.6 }); j.simuler(T);
    };
    const pol = (x, z) => Math.atan2(-(z - H.z), x - H.x), R = out.bassin.largeur / 2;
    const essai = (habile) => {
      j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI);
      const E = ch.a(c0.s - R - 1.2, 0), X = ch.a(c0.s + R, 0), phiE = pol(E.x, E.z), phiX = pol(X.x, X.z);
      j.placerRadeau(c0.s - R - 1.2, 0, 0.05); j.simuler(0.5);
      const e0 = j.course().eclatements; let mode = habile ? 'attente' : 'fonce', phiB = 0;
      for (let t = 0; t < 30; t += T) {
        const e = j.etat(), A = (croix()[0].angle * Math.PI) / 180;
        if (mode === 'attente') { // sur place ; part quand le milieu d'un creux entre deux bras est à 0,8 rad de l'entrée
          vers((E.x - e.x) * 1.5, (E.z - e.z) * 1.5);
          for (let b = 0; b < 4; b++) { const pb = A + Math.PI / 4 + (b * Math.PI) / 2; if (Math.abs(ecart(pb - phiE) - 0.8) < 0.03) { mode = 'creux'; phiB = pb; } }
        } else if (mode === 'creux') { // dans le creux, à 4 m du moyeu, un peu en avance sur son milieu : il tourne avec la croix
          phiB += w * T; const a = phiB + Math.sign(w) * 0.15, tx = H.x + 4 * Math.cos(a), tz = H.z - 4 * Math.sin(a);
          let cx = tx - e.x, cz = tz - e.z; const cl = Math.hypot(cx, cz); if (cl > 1.5) { cx *= 1.5 / cl; cz *= 1.5 / cl; }
          vers(-4 * Math.sin(a) * w + cx, -4 * Math.cos(a) * w + cz);
          const reste = ((((phiB - phiX) * -Math.sign(w)) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
          if (reste < 0.15 || reste > 6) mode = 'fonce';
        } else { const c = j.course(), p = ch.a(c.s + 3, 0); const l = Math.hypot(p.x - e.x, p.z - e.z) || 1; vers(((p.x - e.x) / l) * 2.5, ((p.z - e.z) / l) * 2.5); }
        const c = j.course();
        if (c.eclatements > e0) { j.commande({ x: 0, pete: false }); return 'éclaté'; }
        if (c.morts) return 'tombé';
        if (c.s > c0.s + R + 2) { j.commande({ x: 0, pete: false }); return 'passé'; }
      }
      return 'bloqué';
    };
    out.habile = essai(true); out.fonce = essai(false);
    // Point 6 : barre, puis retour au point 6.
    j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI); j.placerRadeau(pts[5] - 3, 0, 0.05);
    for (let t = 0; t < 6 && !out.p6; t += T) { j.commande({ x: 0, pete: true }); j.simuler(T); const c = j.course(); if (c.passes >= 6) out.p6 = { barre: c.progression }; }
    j.commande({ pete: false }); j.retour(); j.simuler(2); out.retour = j.course().s - pts[5];
    // Falaise : poussé de côté contre elle, il s'arrête (ni éclatement, ni chute).
    j.recommencer(); j.commande({ x: 0, pete: false }); j.placerRadeau(pts[5] - 0.5, 0, 0.05); j.simuler(0.5); j.placerJoueur(-Math.PI / 2);
    const e1 = j.course().eclatements, m1 = j.course().morts; let dmax = -9;
    for (let t = 0; t < 4; t += T) { j.commande({ x: 0, pete: true }); j.simuler(T); dmax = Math.max(dmax, j.course().d); }
    j.commande({ pete: false }); j.simuler(1);
    out.falaise = { dmax, largeur: ch.a(pts[5]).largeur, eclatements: j.course().eclatements - e1, morts: j.course().morts - m1 };
    // Posé à côté du bassin 1 : il tombe dans le vide = une mort, retour au point 5.
    j.recommencer(); const m0 = j.course().morts; j.placerRadeau(c0.s, 9, 0.3);
    for (let t = 0; t < 8 && !out.chute; t += 0.1) { j.simuler(0.1); if (j.course().morts > m0) out.chute = { s: j.course().s - pts[4] }; }
    j.recommencer();
    return out;
  });
  check(sec6.types === 'croix-20,croix-20', `section 6 : 2 croix qui tournent dans le sens des aiguilles d'une montre vu du dessus (${sec6.types})`, sec6.types);
  check(sec6.bassin.largeur > 11 && sec6.bassin.largeur < 12.5 && sec6.bassin.croix > 1.5 && sec6.bassin.croix < 2.5,
    `bassin rond de ${sec6.bassin.largeur.toFixed(1)} m, croix à ${sec6.bassin.croix.toFixed(1)} m de la ligne du chenal`, sec6.bassin);
  check(sec6.habile === 'passé' && sec6.fonce === 'éclaté', `bassin 1 : entre deux bras, il passe (${sec6.habile}) ; tout droit, il éclate (${sec6.fonce})`, sec6);
  check(sec6.p6 && Math.abs(sec6.p6.barre - cfg.parcours.barre[5]) < 0.01 && Math.abs(sec6.retour) < 1,
    `point 6 : barre ${sec6.p6 && (sec6.p6.barre * 100).toFixed(1)} %, retour au point 6`, sec6);
  check(sec6.falaise.eclatements === 0 && sec6.falaise.morts === 0 && sec6.falaise.dmax < sec6.falaise.largeur / 2 - 1,
    `falaise grise : le radeau poussé contre elle s'arrête (d ≤ ${sec6.falaise.dmax.toFixed(2)} m), sans éclater ni tomber`, sec6.falaise);
  check(sec6.chute && Math.abs(sec6.chute.s) < 1, 'à côté du bassin 1 : il tombe (une mort), retour au point 5', sec6.chute);
  // Section 7 (SPEC.md §41) : toboggan du ciel en descente au courant fort, rondins et marteau fixes au bord, grosses
  // bouées en slalom, balançoire (le pendule) au courant faible, point 7 entre deux rochers.
  const sec7 = await page.evaluate(async () => {
    const { PARCOURS } = await import('/js/radeau/parcours.js');
    const j = window.__radeau, pts = j.course().points, out = {}, T = 1 / 60, ch = j.chemin, p6 = pts[5], p7 = pts[6];
    const ecart = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    out.mobiles = j.obstacles().filter((o) => o.s > p6 && o.s < p7).map((o) => o.type).join(',');
    const bal = j.obstacles().filter((o) => o.type === 'pendule' && o.s > p6 && o.s < p7)[0];
    out.eau = { haut: ch.a(p6).y, bas: ch.a(bal.s).y, courant: ch.a(p6 + 40).courant, courantBal: ch.a(bal.s).courant, largeur: ch.a(p6 + 40).largeur };
    // Pilote : suit une ligne décalée de off(s) m (+ = à gauche) à la vitesse v ; s'arrête 8 m avant la balançoire.
    const bs = PARCOURS.obstacles.filter((o) => o.type === 'bouee' && o.s > p6).map((o) => { const a = ch.a(o.s); return { s: o.s, d: a.dc + o.cote * (a.largeur / 2 - o.bord) }; });
    const toboggan = (amp, v) => {
      const off = (s) => bs.reduce((acc, b) => { const u = (s - b.s) / 9; return acc + (Math.abs(u) < 1 ? -Math.sign(b.d) * amp * Math.cos(u * Math.PI / 2) ** 2 : 0); }, 0);
      j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI); j.placerRadeau(p6 + 1, 0, 0.05); j.simuler(0.5);
      let vmax = 0; const e0 = j.course().eclatements, m0 = j.course().morts;
      for (let t = 0; t < 40; t += T) {
        const c = j.course(), e = j.etat(), sv = c.s + 5, p = ch.a(sv, off(sv)), ici = ch.a(c.s, off(c.s)), dlat = (e.x - ici.x) * ici.nx + (e.z - ici.z) * ici.nz;
        const l = Math.hypot(p.x - e.x, p.z - e.z) || 1, ux = ((p.x - e.x) / l) * v - e.vx - ici.nx * dlat * 1.5, uz = ((p.z - e.z) / l) * v - e.vz - ici.nz * dlat * 1.5;
        const q = j.corps().rotation(), cap = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
        const d = ecart(Math.atan2(-(ux * Math.cos(cap) - uz * Math.sin(cap)), -(ux * Math.sin(cap) + uz * Math.cos(cap))) - j.joueur().angle);
        j.commande({ x: Math.max(-1, Math.min(1, d * 3)), pete: Math.hypot(ux, uz) > 0.25 && Math.abs(d) < 0.6 }); j.simuler(T);
        vmax = Math.max(vmax, Math.hypot(e.vx, e.vz));
        const c2 = j.course();
        if (c2.eclatements > e0) { j.commande({ x: 0, pete: false }); return { res: 'éclaté', cause: j.eclatement().cause.obstacle, vmax }; }
        if (c2.morts > m0) return { res: 'tombé', vmax };
        if (c2.s > bal.s - 8) { j.commande({ x: 0, pete: false }); return { res: 'arrivé', t, vmax }; }
      }
      return { res: 'trop lent', vmax };
    };
    // Ce pilote est grossier (écarts en cosinus autour des bouées) : il passe de justesse, selon l'ampleur et la vitesse (§42 :
    // 3 réglages sur 18, et le moindre changement de la grille d'eau change lesquels) ; on garde le premier qui arrive.
    out.slalom = { res: 'aucun' };
    for (const [amp, v] of [[1.2, 6], [1, 6], [1.7, 6], [1.3, 6]]) { const r = toboggan(amp, v); if (r.res === 'arrivé') { out.slalom = { ...r, amp, v }; break; } }
    out.toutDroit = toboggan(0, 6);
    // Marteau (fixe, à gauche) et rondins : lâché sans pet, le courant l'emporte.
    const lache = (nom, ds, d) => {
      const o = PARCOURS.obstacles.find((q) => q.type === nom && q.s > p6);
      j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(-Math.PI / 2); j.placerRadeau(o.s + ds, d, 0.05);
      const e0 = j.course().eclatements, m0 = j.course().morts;
      for (let t = 0; t < 4; t += 1 / 30) { j.simuler(1 / 30); const c = j.course(); if (c.eclatements > e0) return j.eclatement().cause.obstacle; if (c.morts > m0) return 'tombé'; }
      return 'rien';
    };
    out.marteau = { bord: lache('marteau', -8, 3), milieu: lache('marteau', -8, 1.5) };
    out.rondin = { bord: lache('rondin', -6, 1.2), milieu: lache('rondin', -6, 0) };
    // Sortie du toboggan : lancé à 6,7 m/s au début de la ligne droite, le joueur de l'avant freine et s'arrête avant la balançoire.
    const S0 = ch.a(bal.s - 13);
    j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(0); j.placerRadeau(bal.s - 13.5, 0, 0.05); j.simuler(0.3);
    j.corps().setLinvel({ x: S0.tx * 6.7, y: 0, z: S0.tz * 6.7 }, true);
    for (let t = 0; t < 4 && out.arret == null; t += T) { j.commande({ x: 0, pete: true }); j.simuler(T); const e = j.etat(); if (Math.hypot(e.vx, e.vz) < 0.8) out.arret = j.course().s - bal.s; }
    j.commande({ x: 0, pete: false });
    // Point 7 : barre, puis retour au point 7.
    j.recommencer(); j.placerJoueur(Math.PI); j.placerRadeau(p7 - 3, 0, 0.05);
    for (let t = 0; t < 6 && !out.p7; t += T) { j.commande({ x: 0, pete: true }); j.simuler(T); const c = j.course(); if (c.passes >= 7) out.p7 = { barre: c.progression }; }
    j.commande({ pete: false }); j.retour(); j.simuler(0.5); out.retour = j.course().s - p7;
    // Posé à côté du toboggan : il tombe dans le vide = une mort, retour au point 6.
    j.recommencer(); const m0 = j.course().morts; j.placerRadeau(p6 + 40, 9, 0.3);
    for (let t = 0; t < 8 && !out.chute; t += 0.1) { j.simuler(0.1); if (j.course().morts > m0) out.chute = { s: j.course().s - p6 }; }
    j.recommencer();
    return out;
  });
  check(sec7.mobiles === 'pendule' && sec7.eau.haut - sec7.eau.bas > 5 && sec7.eau.courant === 1 && sec7.eau.courantBal === 0.25 && sec7.eau.largeur === 9,
    `section 7 : toboggan de ${sec7.eau.largeur} m qui descend de ${(sec7.eau.haut - sec7.eau.bas).toFixed(1)} m au courant fort, balançoire au courant faible, seul obstacle qui bouge : ${sec7.mobiles}`, sec7.eau);
  check(sec7.slalom.res === 'arrivé' && sec7.slalom.vmax > 5.5 && sec7.toutDroit.res === 'éclaté' && sec7.toutDroit.cause === 'bouee',
    `toboggan à ${sec7.slalom.vmax.toFixed(1)} m/s : en slalom entre les bouées, il arrive devant la balançoire (${sec7.slalom.t && sec7.slalom.t.toFixed(1)} s) ; tout droit, il éclate sur une bouée`, sec7);
  check(sec7.marteau.bord === 'marteau' && sec7.marteau.milieu === 'rien' && sec7.rondin.bord === 'rondin' && sec7.rondin.milieu === 'rien',
    'marteau fixe à gauche et rondins au bord : on éclate en les frôlant, pas au milieu', sec7);
  check(sec7.arret != null && sec7.arret < -3, `sortie du toboggan : le joueur de l'avant freine, arrêté ${sec7.arret != null && (-sec7.arret).toFixed(1)} m avant la balançoire`, sec7.arret);
  const balBon = await piloter(page, 'balancoire', 0.5), balMauvais = await piloter(page, 'balancoire', 0.25);
  check(balBon.res === 'passé' && balMauvais.res === 'éclaté' && balMauvais.cause && balMauvais.cause.obstacle === 'pendule',
    `balançoire : un joueur seul passe au bon moment (${balBon.res}), éclate au mauvais (${balMauvais.res})`, { balBon, balMauvais });
  check(sec7.p7 && Math.abs(sec7.p7.barre - cfg.parcours.barre[6]) < 0.01 && Math.abs(sec7.retour) < 1.5,
    `point 7 : barre ${sec7.p7 && (sec7.p7.barre * 100).toFixed(1)} %, retour au point 7`, sec7);
  check(sec7.chute && Math.abs(sec7.chute.s) < 1, 'à côté du toboggan : il tombe (une mort), retour au point 6', sec7.chute);
  // Section 8 (SPEC.md §42) : 2 croix, porte de rondins courbés, balançoire 1 au goulet, chute, marteaux fixes au-delà de
  // la berge, balançoire 2, ligne d'arrivée sous le portique.
  const sec8 = await page.evaluate(async () => {
    const { PARCOURS } = await import('/js/radeau/parcours.js');
    const j = window.__radeau, out = {}, T = 1 / 60, ch = j.chemin, c0 = j.course(), p7 = c0.points[6], L = c0.ligne;
    const ecart = (a) => ((a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
    const ob = j.obstacles().filter((o) => o.s > p7), cr = ob.filter((o) => o.type === 'croix'), bal = ob.filter((o) => o.type === 'pendule');
    out.mobiles = ob.map((o) => o.type + (o.vitesse ? o.vitesse : '')).join(',');
    out.points = c0.points.length; out.apresP7 = L - p7;
    const sd = bal[0].s + 3, sf = bal[1].s - 8; // haut et bas de la chute
    out.eau = { chute: ch.a(sd).y - ch.a(sf).y, courant: ch.a(sd + 4.5).courant, calme: [cr[0].s, cr[1].s, bal[1].s, L].map((q) => ch.a(q).courant) };
    // Pilote : un joueur seul, à 3 m/s, à droite de la croix A, à gauche de la croix B, au milieu de la porte.
    const pl = [[p7, 0], [cr[0].s - 7, -4.4], [cr[0].s + 4, -4.4], [cr[1].s - 5, 3.2], [cr[1].s + 1, 3.2], [cr[1].s + 6, 0], [1e4, 0]];
    let ligne = pl;
    const off = (q) => { for (let i = 1; i < ligne.length; i++) if (q <= ligne[i][0]) { const [a0, b0] = ligne[i - 1], [a1, b1] = ligne[i]; return b0 + ((b1 - b0) * (q - a0)) / (a1 - a0 || 1); } return 0; };
    const slalom = (attente) => {
      j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI); j.simuler(attente); j.placerRadeau(p7 + 1, 0, 0.05); j.simuler(0.5);
      const e0 = j.course().eclatements;
      for (let t = 0; t < 40; t += T) {
        const c = j.course(), e = j.etat(), sv = c.s + 4, p = ch.a(sv, off(sv)), ici = ch.a(c.s, off(c.s)), dlat = (e.x - ici.x) * ici.nx + (e.z - ici.z) * ici.nz;
        const l = Math.hypot(p.x - e.x, p.z - e.z) || 1, ux = ((p.x - e.x) / l) * 3 - e.vx - ici.nx * dlat * 1.5, uz = ((p.z - e.z) / l) * 3 - e.vz - ici.nz * dlat * 1.5;
        const q = j.corps().rotation(), cap = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
        const d = ecart(Math.atan2(-(ux * Math.cos(cap) - uz * Math.sin(cap)), -(ux * Math.sin(cap) + uz * Math.cos(cap))) - j.joueur().angle);
        j.commande({ x: Math.max(-1, Math.min(1, d * 3)), pete: Math.hypot(ux, uz) > 0.25 && Math.abs(d) < 0.6 }); j.simuler(T);
        const c2 = j.course();
        if (c2.eclatements > e0) { j.commande({ x: 0, pete: false }); const r = { res: 'éclaté', cause: j.eclatement().cause.obstacle }; j.simuler(5); return r; }
        if (c2.s > bal[0].s - 9) { j.commande({ x: 0, pete: false }); return { res: 'arrivé', t }; }
      }
      return { res: 'trop lent' };
    };
    out.slalom = [0, 1.5, 3].map(slalom);
    ligne = [[0, 0], [1e4, 0]]; out.toutDroit = [0, 1.5, 3].map(slalom); // tout droit au milieu : la croix A le fauche
    // Porte : lancé à 2,5 m/s 4 m avant ses bouts, au milieu il passe, à 0,8 m du milieu il éclate.
    const porte = PARCOURS.obstacles.find((o) => o.type === 'rondin' && o.courbe && o.s > p7);
    const lance = (s0, d, v, joueur, duree, fin) => {
      j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(joueur); j.placerRadeau(s0, d, 0.05); j.simuler(0.1);
      const a = ch.a(s0); j.corps().setLinvel({ x: a.tx * v.s + a.nx * v.d, y: 0, z: a.tz * v.s + a.nz * v.d }, true);
      const e0 = j.course().eclatements;
      for (let t = 0; t < duree; t += 1 / 30) { j.simuler(1 / 30); if (j.course().eclatements > e0) { const r = j.eclatement().cause.obstacle; j.simuler(5); return r; } if (fin && fin()) break; }
      return 'rien';
    };
    out.porte = { milieu: lance(porte.s - 4, 0, { s: 2.5, d: 0 }, Math.PI, 5, () => j.course().s > porte.s + 4), cote: lance(porte.s - 4, 0.8, { s: 2.5, d: 0 }, Math.PI, 5, () => j.course().s > porte.s + 4) };
    // Marteaux : au-delà de la berge, hors d'atteinte (le radeau poussé contre la berge, hippo de leur côté).
    const ma = PARCOURS.obstacles.filter((o) => o.type === 'marteau' && o.modele);
    out.marteaux = ma.map((o) => lance(o.s, o.cote * 0.5, { s: 0, d: o.cote * 2.5 }, -o.cote * Math.PI / 2, 4));
    // Après la chute, sans pet : il sort vite et file jusqu'à la balançoire 2 ; le joueur de l'avant freine avant elle.
    j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(Math.PI); j.placerRadeau(sd + 0.5, 0, 0.05); j.simuler(0.1);
    out.sortie = 0; for (let t = 0; t < 4; t += 1 / 30) { j.simuler(1 / 30); const e = j.etat(); out.sortie = Math.max(out.sortie, Math.hypot(e.vx, e.vz)); }
    j.recommencer(); j.commande({ x: 0, pete: false }); j.placerJoueur(0); j.placerRadeau(sf - 6, 0, 0.05); j.simuler(0.1);
    const a = ch.a(sf - 6); j.corps().setLinvel({ x: a.tx * out.sortie, y: 0, z: a.tz * out.sortie }, true);
    for (let t = 0; t < 5 && out.arret == null; t += T) { j.commande({ x: 0, pete: true }); j.simuler(T); const e = j.etat(); if (Math.hypot(e.vx, e.vz) < 0.8) out.arret = j.course().s - bal[1].s; }
    j.commande({ x: 0, pete: false });
    // Ligne d'arrivée : sous le portique « ARRIVÉE », 10 m de chenal après.
    out.ligne = { s: L, fin: ch.longueur - L };
    j.recommencer();
    return out;
  });
  check(sec8.mobiles === 'croix-20,croix-20,pendule,pendule' && sec8.points === 7 && sec8.apresP7 > 80,
    `section 8 : ${sec8.mobiles} (pas de nouveau point de passage : 7), ${sec8.apresP7.toFixed(1)} m du point 7 à la ligne`, sec8);
  check(sec8.eau.chute > 2 && sec8.eau.courant === 1 && sec8.eau.calme.every((c) => c === 0),
    `chute : l'eau descend de ${sec8.eau.chute.toFixed(1)} m au courant fort ; aucun courant ailleurs`, sec8.eau);
  check(sec8.slalom.every((r) => r.res === 'arrivé') && sec8.toutDroit.every((r) => r.res === 'éclaté' && r.cause === 'croix'),
    `un joueur seul à 3 m/s, à droite de la croix A, à gauche de la croix B, au milieu de la porte : arrive devant la balançoire 1 (${sec8.slalom.map((r) => r.res).join(', ')}) ; tout droit au milieu, la croix A le fait éclater`, sec8);
  check(sec8.porte.milieu === 'rien' && sec8.porte.cote === 'rondin', `porte de rondins courbés : au milieu il passe, à 0,8 m du milieu il éclate (${sec8.porte.cote})`, sec8.porte);
  check(sec8.marteaux.every((r) => r === 'rien'), 'marteaux fixes au-delà de la berge : hors d\'atteinte', sec8.marteaux);
  check(sec8.sortie > 5 && sec8.arret != null && sec8.arret < -3,
    `sortie de la chute à ${sec8.sortie.toFixed(1)} m/s ; le joueur de l'avant freine, arrêté ${sec8.arret != null && (-sec8.arret).toFixed(1)} m avant la balançoire 2`, sec8);
  const b8 = { a: await piloter(page, 'balancoire8a', 0.5), aMauvais: await piloter(page, 'balancoire8a', 0.25), b: await piloter(page, 'balancoire8b', 0.5), bMauvais: await piloter(page, 'balancoire8b', 0.25) };
  check(b8.a.res === 'passé' && b8.b.res === 'passé' && b8.aMauvais.res === 'éclaté' && b8.bMauvais.res === 'éclaté' && b8.aMauvais.cause.obstacle === 'pendule',
    'balançoires 1 et 2 : un joueur seul passe au bon moment, éclate au mauvais', b8);
  // Captures : la lagune (plaques), puis l'entonnoir du ciel.
  await page.evaluate((s) => window.__radeau.placerRadeau(s - 7, 1.5, 0.05), plA.s);
  await W(1500);
  await page.screenshot({ path: path.join(OUT, 'radeau3d-lagune.png') });
  await page.evaluate((s) => window.__radeau.placerRadeau(s + 1, 0, 0.05), sec4.ciel);
  await W(1200);
  await page.screenshot({ path: path.join(OUT, 'radeau3d-ciel.png') });

  // Quitter la page : tout s'arrête et la mémoire est libérée.
  await page.getByRole('button', { name: 'Retour' }).click();
  await W(500);
  check(await page.evaluate(() => !window.__radeau && !document.querySelector('.r3d-cv')), 'en quittant la page, la 3D s\'arrête (plus de jeu, plus de canvas)');
  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();

  // ---------- Interface (SPEC.md §27) : titre, nombre de joueurs, choix de l'animal, affichage, pause, arrivée ----------
  const ui = await open('#/radeau', { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 });
  const pu = ui.page, moteur = (f) => pu.evaluate(f);
  await pu.locator('.r3d-ecran-titre').waitFor();
  for (let k = 0; k < 80 && !(await moteur(() => !!window.__radeauMoteur)); k++) await W(250);
  await W(800);
  const titre = {
    nom: await pu.locator('.r3d-titre').innerText(), boutons: await pu.locator('.r3d-menu button').allInnerTexts(),
    mode: await moteur(() => window.__radeauMoteur.mode), hippos: await moteur(() => window.__radeauMoteur.nbJoueurs),
    pas0: await moteur(() => window.__radeauMoteur.etat().pas), hud: await pu.locator('.r3d-hud, .r3d-stick, .r3d-pet').count(),
  };
  await W(600);
  titre.pas1 = await moteur(() => window.__radeauMoteur.etat().pas);
  check(titre.nom.replace(/\s/g, '') === cfg.interface.nom.toUpperCase() && titre.boutons.join('|') === 'Jouer',
    `écran titre : « ${cfg.interface.nom} » en grand, un seul bouton « Jouer »`, titre);
  check(titre.mode === 'titre' && titre.hippos === 4 && titre.pas0 === titre.pas1 && titre.hud === 0,
    'écran titre : la scène 3D en fond (les 4 hippos sur le radeau, décor figé), pas d\'affichage de partie ni de commandes', titre);
  await pu.screenshot({ path: path.join(OUT, 'radeau3d-titre.png') });
  // Nombre de joueurs : 1 à 4 ; « Retour » et Échap reviennent au titre ; les chiffres 1 à 4 choisissent.
  await pu.getByRole('button', { name: 'Jouer', exact: true }).click();
  const nombre = { titre: await pu.locator('.r3d-bandeau').innerText(), boutons: await pu.locator('.r3d-menu button').allInnerTexts() };
  await pu.locator('.r3d-retour').click();
  nombre.retour = await pu.locator('.r3d-ecran-titre').count();
  await pu.getByRole('button', { name: 'Jouer', exact: true }).click();
  await pu.keyboard.press('Escape');
  nombre.echap = await pu.locator('.r3d-ecran-titre').count();
  check(/combien de joueurs/i.test(nombre.titre) && nombre.boutons.join('|') === '1 joueur|2 joueurs|3 joueurs|4 joueurs|Retour' && nombre.retour === 1 && nombre.echap === 1,
    '« Jouer » → « Combien de joueurs ? » (1 à 4) ; « Retour » et Échap reviennent au titre', nombre);
  await pu.getByRole('button', { name: 'Jouer', exact: true }).click();
  await pu.keyboard.press('2');
  await pu.locator('.r3d-ecran-choix').waitFor();
  // Choix de l'animal (2 joueurs) : les 4 hippos côte à côte, chacun dans sa case (portrait dessiné par le moteur 3D).
  for (let k = 0; k < 40 && await pu.locator('.r3d-portrait img').count() < 4; k++) await W(150);
  const etatChoix = () => pu.evaluate(() => [...document.querySelectorAll('.r3d-case')].map((b) => (b.classList.contains('pret') ? '✓' : '') + (b.querySelector('.r3d-etiquette').textContent || '-')).join(','));
  const choixUi = {
    cases: await pu.locator('.r3d-case').evaluateAll((l) => l.map((b) => b.getAttribute('aria-label'))),
    images: await pu.locator('.r3d-portrait img').evaluateAll((l) => l.map((i) => i.naturalWidth)), aide: await pu.locator('.r3d-aide-ligne').count(), vide: await etatChoix(),
  };
  check(choixUi.cases.join() === 'Hippo vert,Hippo bleu,Hippo gris,Hippo orange' && choixUi.images.length === 4 && choixUi.images.every((w) => w > 50) && choixUi.aide === 2 && choixUi.vide === '-,-,-,-',
    'choix de l\'animal : les 4 hippos côte à côte avec leur portrait, une ligne d\'aide par joueur, personne n\'a encore rejoint', choixUi);
  await pu.screenshot({ path: path.join(OUT, 'radeau3d-choix-vide.png') });
  const etapes = {};
  await pu.keyboard.press(' '); etapes.j1 = await etatChoix();           // J1 rejoint (Espace) : premier hippo libre à partir du sien
  await pu.keyboard.press('Enter'); etapes.j2 = await etatChoix();       // J2 rejoint (Entrée)
  await pu.keyboard.press('ArrowLeft'); etapes.j2g = await etatChoix();  // J2 ← : le vert est pris, il passe à l'orange
  await pu.keyboard.press('d'); etapes.j1d = await etatChoix();          // J1 → (D) : le bleu est libre
  await pu.locator('.r3d-case').nth(3).click(); etapes.pris = await etatChoix(); // le doigt / la souris = joueur 1 : l'orange est pris
  etapes.secoue = await pu.locator('.r3d-case').nth(3).evaluate((b) => b.classList.contains('non'));
  await pu.locator('.r3d-case').nth(2).click(); etapes.gris = await etatChoix();
  await pu.locator('.r3d-case').nth(2).click(); etapes.pret1 = await etatChoix();
  etapes.aide = await pu.locator('.r3d-aide').innerText();
  await W(700);
  etapes.encore = await pu.locator('.r3d-ecran-choix').count(); // J2 n'a pas validé : on attend
  check(etapes.j1 === 'Joueur 1,-,-,-' && etapes.j2 === 'Joueur 1,Joueur 2,-,-' && etapes.j2g === 'Joueur 1,-,-,Joueur 2' && etapes.j1d === '-,Joueur 1,-,Joueur 2',
    'chaque joueur rejoint avec son bouton (Espace, Entrée) et choisit avec SES touches ; un hippo pris est sauté', etapes);
  check(etapes.pris === '-,Joueur 1,-,Joueur 2' && etapes.secoue && etapes.gris === '-,-,Joueur 1,Joueur 2' && etapes.pret1 === '-,-,✓Joueur 1,Joueur 2',
    'deux joueurs ne peuvent pas prendre le même hippo (la case prise se secoue) ; à la souris : toucher = prendre, encore = prêt', etapes);
  check(etapes.encore === 1 && /Joueur 1 : prêt/.test(etapes.aide) && /Joueur 2 : ← \/ → pour choisir, Entrée pour valider/.test(etapes.aide),
    'tant que tout le monde n\'est pas prêt, on reste sur le choix (aide de chaque joueur avec ses touches)', etapes.aide);
  await pu.screenshot({ path: path.join(OUT, 'radeau3d-choix.png') });
  await pu.keyboard.press('Enter'); // J2 valide → la partie démarre
  check(await attendreJeu(pu), 'tout le monde prêt : la partie démarre');
  const lesDeux = await moteur(() => window.__radeau.joueurs());
  check(lesDeux.map((p) => p.hippo).join() === '2,3' && ecartRgb(lesDeux[0].fesses, cfg.personnages.hippos[2].corps) <= 2 && ecartRgb(lesDeux[1].fesses, cfg.personnages.hippos[3].corps) <= 2,
    'chacun joue le hippo choisi (J1 gris, J2 orange)', lesDeux.map((p) => [p.hippo, p.fesses]));
  // Affichage de la partie : barre en 8 parties (7 points de passage), chrono, pseudos au-dessus de tous les hippos, « ESC Quitter ».
  await W(600);
  const hud = {
    coches: await pu.locator('.r3d-barre .r3d-coche').count(), drapeau: await pu.locator('.r3d-barre .r3d-drapeau svg').count(),
    chrono: await pu.locator('.r3d-chrono b').innerText(), noms: await pu.locator('.r3d-nom').allInnerTexts(),
    echap: await pu.locator('.r3d-echap').first().innerText().catch(() => ''), pause: await pu.locator('.r3d-pause').count(),
    retourPc: await pu.locator('.r3d-retour-pc').innerText().catch(() => ''), retourBouton: await pu.locator('.r3d-retour-tactile').count(),
    morts: await pu.locator('.r3d-morts').innerText().catch(() => ''), mortsIcone: await pu.locator('.r3d-morts .ic').count(),
    boites: await pu.locator('.r3d-nom').evaluateAll((l) => l.map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), e.style.visibility]; })),
    zone: await pu.locator('.r3d').evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom]; }),
    course: await moteur(() => window.__radeau.course()),
  };
  check(hud.coches === 7 && hud.drapeau === 1 && hud.course.barre.length === 7 && hud.course.points.length === 7
    && hud.course.points[0] > hud.course.depart && hud.course.points.every((s, i) => i === 0 || s > hud.course.points[i - 1]) && hud.course.points[6] < hud.course.ligne,
    `barre de progression en 8 parties (7 traits, drapeau à damier au bout) ; points de passage 1 à 7 à ${hud.course.points.map((s) => s.toFixed(1)).join(', ')} m du départ du chenal, ligne d'arrivée à ${hud.course.ligne.toFixed(1)} m`, hud.course);
  check(hud.chrono === '00:00.00' && !hud.course.parti, 'chrono à 00:00.00 tant que personne n\'a pété', hud);
  check(hud.noms.join() === 'Joueur 1,Joueur 2' && hud.boites.every(([x, y, v]) => v !== 'hidden' && x > hud.zone[0] && x < hud.zone[2] && y > hud.zone[1] && y < hud.zone[3]),
    'pseudos « Joueur 1 », « Joueur 2 » au-dessus des hippos (dans l\'image)', hud.boites);
  check(/ESC/.test(hud.echap) && /Quitter/.test(hud.echap) && hud.pause === 0, 'ordinateur : « ESC Quitter » en bas à gauche, pas de bouton pause à l\'écran', hud.echap);
  check(/R/.test(hud.retourPc) && /Retour au dernier point/.test(hud.retourPc) && hud.retourBouton === 0 && hud.morts.trim() === '0' && hud.mortsIcone === 1,
    'ordinateur : « R Retour au dernier point » à côté, compteur de morts (icône flèches en cercle) à 0 en haut à droite', hud);
  // Le chrono démarre au premier pet de N'IMPORTE QUEL joueur (ici le joueur 2).
  const chronoPet = await moteur(() => {
    const j = window.__radeau; const a = j.simuler(1) && j.course(); j.commande({ pete: true }, 1); j.simuler(1); j.commande({ pete: false }, 1);
    const b = { ...j.course(), vz: j.etat().vz }; j.commande({ pete: true }, 0); j.simuler(1.5); j.commande({ pete: false }, 0);
    return { a, b, c: { ...j.course(), vz: j.etat().vz } };
  });
  check(chronoPet.a.chrono === 0 && chronoPet.b.parti && Math.abs(chronoPet.b.chrono - 1) < 0.05,
    `le chrono démarre au premier pet de n'importe quel joueur (ici le joueur 2) : ${chronoPet.b.chrono.toFixed(2)} s après 1 s de pet`, chronoPet);
  // (le joueur 2 est à l'avant : son pet a fait reculer le radeau ; le joueur 1, à l'arrière, le fait avancer)
  check(chronoPet.b.vz < -0.1 && chronoPet.c.vz > chronoPet.b.vz + 0.3,
    `le joueur 2 (à l'avant) a fait reculer le radeau (${chronoPet.b.vz.toFixed(2)} m/s), le joueur 1 (à l'arrière) le fait avancer (${chronoPet.c.vz.toFixed(2)} m/s)`, chronoPet);
  await W(400);
  const chronoAffiche = await pu.locator('.r3d-chrono b').innerText();
  check(chronoAffiche !== '00:00.00' && /^\d\d:\d\d\.\d\d$/.test(chronoAffiche), `le chrono tourne à l'écran (${chronoAffiche})`, chronoAffiche);
  await pu.screenshot({ path: path.join(OUT, 'radeau3d-partie.png') });
  // Pause (Échap) : tout est figé, chrono compris ; Échap encore = reprendre.
  await pu.keyboard.press('Escape'); await W(150);
  const pz = { mode: await moteur(() => window.__radeau.mode), boutons: await pu.locator('.r3d-ecran-pause .r3d-bouton').allInnerTexts(),
    a: await moteur(() => ({ pas: window.__radeau.etat().pas, chrono: window.__radeau.course().chrono })), affiche: await pu.locator('.r3d-chrono b').innerText() };
  await W(700);
  pz.b = await moteur(() => { const j = window.__radeau; j.simuler(1); return { pas: j.etat().pas, chrono: j.course().chrono }; });
  pz.affiche2 = await pu.locator('.r3d-chrono b').innerText();
  await pu.screenshot({ path: path.join(OUT, 'radeau3d-pause.png') });
  check(pz.mode === 'pause' && pz.boutons.join('|') === 'Reprendre|Recommencer|Quitter', 'Échap : la pause s\'ouvre (Reprendre, Recommencer, Quitter)', pz);
  check(pz.a.pas === pz.b.pas && pz.a.chrono === pz.b.chrono && pz.affiche === pz.affiche2, 'pendant la pause, tout est figé : physique et chrono', pz);
  await pu.keyboard.press('Escape'); await W(300);
  const reprise = await moteur(() => ({ mode: window.__radeau.mode, pas: window.__radeau.etat().pas }));
  check(reprise.mode === 'jeu' && reprise.pas > pz.b.pas && await pu.locator('.r3d-menu').count() === 0, 'Échap encore : on reprend, le jeu repart', reprise);
  // Retour au dernier point (touche R) et compteur de morts ; chute = mort (réponses 3 et 4, PROVISOIRE).
  const rt = { avant: await moteur(() => window.__radeau.course()) };
  await moteur(() => window.__radeau.placerRadeau(window.__radeau.course().depart + 6, 0, 0.2));
  await pu.keyboard.press('r'); await W(150);
  rt.a = await moteur(() => ({ ...window.__radeau.course(), y: window.__radeau.etat().y, eau: window.__radeau.etat().eau }));
  rt.b = await moteur(() => {
    const j = window.__radeau, p1 = j.course().points[0]; j.placerRadeau(p1 + 4, 0, 0.2); j.simuler(0.5);
    const avant = j.course(); j.retour(); j.simuler(0.05); return { avant, apres: j.course() };
  });
  rt.c = await moteur(() => {
    const j = window.__radeau, c = j.corps(), t = c.translation();
    c.setTranslation({ x: t.x, y: -20, z: t.z }, true); c.setLinvel({ x: 0, y: 0, z: 0 }, true); j.simuler(0.05); return j.course();
  });
  await W(300);
  rt.texte = await pu.locator('.r3d-morts').innerText();
  check(rt.a.morts === rt.avant.morts + 1 && Math.abs(rt.a.s - rt.a.depart) < 0.5 && rt.a.y > rt.a.eau + 0.5,
    'touche R « Retour au dernier point » : aucun point passé → au départ, lâché d\'un peu haut, une mort de plus', rt.a);
  check(rt.b.avant.passes === 1 && rt.b.avant.progression > cfg.parcours.barre[0] && Math.abs(rt.b.apres.s - rt.b.avant.points[0]) < 0.5 && rt.b.apres.morts === rt.a.morts + 1,
    `point 1 passé (barre à ${Math.round(rt.b.avant.progression * 100)} %, son trait à ${Math.round(cfg.parcours.barre[0] * 100)} %) : le retour ramène au point 1`, rt.b);
  check(rt.c.morts === rt.b.apres.morts + 1 && Math.abs(rt.c.s - rt.c.points[0]) < 0.5 && rt.texte.trim() === String(rt.c.morts),
    `tombé hors du chenal : une mort, retour au point 1, compteur affiché ${rt.texte.trim()}`, rt);
  // Arrivée : le radeau passe la ligne → le chrono s'arrête, barre pleine, écran d'arrivée (temps, morts, meilleur temps gardé
  // dans l'appareil), fête.
  const arrive = (pg) => pg.evaluate(() => {
    const j = window.__radeau, L = j.course().ligne, p = j.chemin.a(L - 0.6);
    j.placerRadeau(L - 0.6, 0, 0.05); j.corps().setLinvel({ x: p.tx * 2, y: 0, z: p.tz * 2 }, true);
    const a = j.course(); j.simuler(1); return { a, b: j.course(), mode: j.mode };
  });
  const fin1 = await arrive(pu);
  await pu.locator('.r3d-ecran-victoire').waitFor();
  const cleRec = `ambiance:${cfg.interface.record}:${cfg.parcours.niveau}`; // parcours complet (§43 ; « demo-1 » avant)
  const arr1 = { ...fin1, texte: await pu.locator('.r3d-ecran-victoire').innerText(), record: await pu.evaluate((k) => JSON.parse(localStorage.getItem(k)), cleRec),
    confettis: await pu.locator('canvas.confetti').count(), apres: await moteur(() => { const j = window.__radeau; j.commande({ pete: true }, 0); j.simuler(0.5); const r = { pete: j.joueur(0).pete, chrono: j.course().chrono }; j.commande({ pete: false }, 0); return r; }) };
  check(arr1.b.arrivee && arr1.mode === 'arrivee' && arr1.b.passes === arr1.b.points.length && arr1.b.chrono < arr1.a.chrono + 0.5 && arr1.apres.chrono === arr1.b.chrono && !arr1.apres.pete,
    `arrivée : ligne passée (les ${arr1.b.points.length} points comptés), chrono arrêté à ${arr1.b.chrono.toFixed(2)} s, commandes coupées`, arr1);
  check(/Arrivée/i.test(arr1.texte) && arr1.texte.includes(`Temps\n${fmt(arr1.b.chrono)}`) && arr1.b.morts > 0 && arr1.texte.includes(`Morts\n${arr1.b.morts}`) && arr1.b.progression === 1
    && /Nouveau record/.test(arr1.texte) && Math.abs(arr1.record - arr1.b.chrono) < 1e-9 && arr1.confettis >= 1,
    `écran d'arrivée : temps ${fmt(arr1.b.chrono)}, ${arr1.b.morts} morts, barre pleine, « Nouveau record ! » (gardé dans l'appareil), confettis`, { texte: arr1.texte, record: arr1.record, confettis: arr1.confettis });
  await W(1200);
  await pu.screenshot({ path: path.join(OUT, 'radeau3d-arrivee.png') });
  // Rejouer : même partie depuis le départ ; plus lente → pas de nouveau record, le meilleur temps reste.
  await pu.getByRole('button', { name: 'Rejouer' }).click(); await W(300);
  const rejoue = await moteur(() => ({ mode: window.__radeau.mode, course: window.__radeau.course(), hippos: window.__radeau.joueurs().map((p) => p.hippo) }));
  check(rejoue.mode === 'jeu' && rejoue.course.chrono === 0 && !rejoue.course.parti && !rejoue.course.arrivee && rejoue.course.progression < 0.02 && rejoue.hippos.join() === '2,3'
    && await pu.locator('.r3d-menu').count() === 0, '« Rejouer » : même partie (mêmes hippos), depuis le départ, chrono à zéro', rejoue);
  await pu.evaluate((lent) => { const j = window.__radeau; j.commande({ pete: true }, 0); j.simuler(0.2); j.commande({ pete: false }, 0); j.simuler(lent); }, arr1.b.chrono + 2);
  const fin2 = await arrive(pu);
  await pu.locator('.r3d-ecran-victoire').waitFor();
  const arr2 = { temps: fin2.b.chrono, texte: await pu.locator('.r3d-ecran-victoire').innerText(), record: await pu.evaluate((k) => JSON.parse(localStorage.getItem(k)), cleRec) };
  check(arr2.temps > arr1.b.chrono && !/Nouveau record/.test(arr2.texte) && arr2.texte.includes(`Meilleur temps\n${fmt(arr1.b.chrono)}`) && arr2.record === arr1.record,
    `plus lent (${fmt(arr2.temps)}) : pas de nouveau record, le meilleur temps reste ${fmt(arr1.b.chrono)}`, arr2);
  // Quitter : retour à l'écran titre (le moteur 3D reste chargé).
  await pu.getByRole('button', { name: 'Quitter' }).click(); await W(300);
  check(await moteur(() => !window.__radeau && window.__radeauMoteur.mode === 'titre') && await pu.locator('.r3d-ecran-titre').count() === 1 && await pu.locator('.r3d-hud').count() === 0,
    '« Quitter » : retour à l\'écran titre, sans recharger la 3D');
  // Pause → Recommencer, puis pause → Quitter.
  await choisir(pu, 1); await attendreJeu(pu);
  await moteur(() => { const j = window.__radeau; j.commande({ pete: true }, 0); j.simuler(1.5); j.commande({ pete: false }, 0); });
  await pu.keyboard.press('Escape'); await pu.getByRole('button', { name: 'Recommencer' }).click(); await W(200);
  const recom = await moteur(() => ({ mode: window.__radeau.mode, course: window.__radeau.course(), n: window.__radeau.nbJoueurs }));
  check(recom.mode === 'jeu' && recom.course.chrono === 0 && !recom.course.parti && recom.course.progression < 0.02 && recom.n === 1, 'pause → « Recommencer » : la partie repart du départ, chrono à zéro', recom);
  await pu.keyboard.press('Escape'); await pu.getByRole('button', { name: 'Quitter' }).click(); await W(200);
  check(await moteur(() => !window.__radeau && window.__radeauMoteur.mode === 'titre') && await pu.locator('.r3d-ecran-titre').count() === 1, 'pause → « Quitter » : retour à l\'écran titre');
  check(!ui.errors.length, 'aucune erreur JS (interface)', ui.errors);
  await ui.browser.close();

  // ---------- Téléphone : la page s'ouvre depuis les réglages ----------
  const t = await open('');
  await t.page.waitForTimeout(800);
  await t.page.getByRole('button', { name: 'Réglages' }).first().click();
  await t.page.getByRole('button', { name: 'Radeau 3D (en construction)' }).click();
  // Au doigt : « Jouer », « 1 joueur », toucher un hippo (il est pris), le toucher encore (prêt) → la partie démarre.
  await t.page.getByRole('button', { name: 'Jouer', exact: true }).tap();
  await t.page.getByRole('button', { name: '1 joueur' }).tap();
  const casesT = t.page.locator('.r3d-case');
  await casesT.nth(3).tap();
  const prisT = await t.page.evaluate(() => [...document.querySelectorAll('.r3d-case')].map((b) => b.classList.contains('prise')));
  const aideT = await t.page.locator('.r3d-aide').innerText();
  await casesT.nth(3).tap();
  check(await attendreJeu(t.page) && /#\/radeau$/.test(t.page.url()), 'Réglages → « Radeau 3D (en construction) » ouvre la page #/radeau', t.page.url());
  check(prisT.join() === 'false,false,false,true' && /touche encore ton hippo/.test(aideT) && await t.page.evaluate(() => window.__radeau.joueur(0).hippo) === 3,
    'téléphone : on touche un hippo pour le prendre, encore une fois pour valider (joueur 1 = hippo orange)', { prisT, aideT });
  check(await t.page.locator('.r3d-pause').count() === 1 && await t.page.locator('.r3d-echap').count() === 0,
    'téléphone : petit bouton pause en haut à droite, pas de « ESC Quitter »');
  await t.page.locator('.r3d-pause').tap(); await W(200);
  const pauseT = { mode: await t.page.evaluate(() => window.__radeau.mode), boutons: await t.page.locator('.r3d-ecran-pause .r3d-bouton').allInnerTexts() };
  await t.page.getByRole('button', { name: 'Reprendre' }).tap(); await W(200);
  check(pauseT.mode === 'pause' && pauseT.boutons.join('|') === 'Reprendre|Recommencer|Quitter' && await t.page.evaluate(() => window.__radeau.mode) === 'jeu',
    'téléphone : le bouton pause ouvre la pause (Reprendre, Recommencer, Quitter), « Reprendre » relance la partie', pauseT);
  const mortsT = await t.page.evaluate(() => window.__radeau.course().morts);
  await t.page.getByRole('button', { name: 'Retour au dernier point' }).tap(); await W(200);
  check(await t.page.evaluate(() => window.__radeau.course().morts) === mortsT + 1 && await t.page.locator('.r3d-retour-pc').count() === 0
    && /0|1/.test(await t.page.locator('.r3d-morts').innerText()),
    'téléphone : bouton « Retour au dernier point » à l\'écran (une mort de plus au compteur), pas de touche R affichée');
  // Joystick à l'écran au DOIGT (vrai toucher) : à gauche ET à droite, téléphone debout puis couché. Cause du bug « je ne
  // peux glisser que vers la droite » : le bouton « Retour au dernier point » avait la même classe que le « Retour » des
  // menus et s'étirait par-dessus la moitié gauche du joystick (le doigt touchait le bouton, pas le joystick).
  const cdp = await t.page.context().newCDPSession(t.page);
  const doigt = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  const auDoigt = async () => {
    const s = await t.page.locator('.r3d-stick').boundingBox(), r = await t.page.locator('.r3d-retour-tactile').boundingBox();
    const sous = await t.page.evaluate((s) => [0.08, 0.3, 0.5, 0.7, 0.92].map((f) => {
      const e = document.elementFromPoint(s.x + s.width * f, s.y + s.height / 2); return !!(e && e.closest('.r3d-stick'));
    }), s);
    const chevauche = !!r && !(r.x + r.width <= s.x || s.x + s.width <= r.x || r.y + r.height <= s.y || s.y + s.height <= r.y);
    const glisse = async (dx) => {
      await t.page.evaluate(() => { const j = window.__radeau; j.commande({ x: 0 }); j.placerJoueur(Math.PI); }); await W(120);
      const a = await t.page.evaluate(() => window.__radeau.joueur(0).angle), cx = s.x + s.width / 2, cy = s.y + s.height / 2;
      await doigt('touchStart', cx, cy);
      for (let k = 1; k <= 5; k++) { await doigt('touchMove', cx + (dx * k) / 5, cy); await W(20); }
      await W(450); const b = await t.page.evaluate(() => window.__radeau.joueur(0).angle);
      await doigt('touchEnd'); await W(150);
      return ecA(b - a);
    };
    return { sous, chevauche, gauche: await glisse(-45), droite: await glisse(45) };
  };
  const debout = await auDoigt(), tailleT = t.page.viewportSize();
  await t.page.setViewportSize({ width: tailleT.height, height: tailleT.width }); await W(600);
  const couche = await auDoigt();
  await t.page.setViewportSize(tailleT); await W(400);
  for (const [nom, m] of [['debout', debout], ['couché', couche]]) {
    check(m.sous.every(Boolean) && !m.chevauche && m.gauche < -0.3 && m.droite > 0.3,
      `téléphone ${nom} : rien ne couvre le joystick (le bouton « Retour au dernier point » est à côté) ; au doigt, il glisse à gauche (${m.gauche.toFixed(2)} rad) et à droite (${m.droite.toFixed(2)} rad)`, m);
  }
  await t.page.evaluate(() => window.__radeau.simuler(6));
  check(!(await t.page.locator('.r3d-panneau').count()) && !(await t.page.getByRole('button', { name: 'Relâcher le radeau' }).count()) && !(await t.page.locator('.r3d-curseur').count())
    && await t.page.locator('.r3d-stick').count() === 1 && await t.page.locator('.r3d-pet').count() === 1,
    'sans ?debug=1 : outils de réglage cachés, seuls le joystick et le gros bouton sont là');
  await W(400);
  await t.page.screenshot({ path: path.join(OUT, 'radeau3d-telephone.png') });
  check(!t.errors.length, 'aucune erreur JS (téléphone)', t.errors);
  await t.browser.close();
  // Adresse « #/radeau?debug=1 » : les outils de réglage s'affichent (l'adresse garde le ?debug=1).
  const d = await open('#/radeau?debug=1');
  await choisir(d.page, 1);
  check(await attendreJeu(d.page) && await d.page.locator('.r3d-panneau').count() === 1 && /debug=1/.test(d.page.url()), '#/radeau?debug=1 : outils de réglage affichés', d.page.url());
  // Compteur d'images par seconde (outils de réglage) et mode allégé automatique sous 30 images/s (SPEC.md §21).
  await W(3600); // la première mesure arrive après 3 s (2 s de chargement + 1 s de mesure)
  const cpt = await d.page.locator('.r3d-fps').innerText();
  check(/^\d+\s*images\/s/m.test(cpt) && /mode normal/.test(cpt), `compteur d'images par seconde affiché (${cpt.replace(/\s+/g, ' ')})`, cpt);
  const auto = await d.page.evaluate((seuil) => {
    const j = window.__radeau, out = {};
    j.mesureImages(seuil - 5); j.mesureImages(seuil + 10); j.mesureImages(seuil - 5); out.unSeul = j.leger();     // pas deux de suite
    j.mesureImages(seuil - 3); out.deux = j.leger(); out.classe = document.documentElement.classList.contains('lite');
    return out;
  }, cfg.rendu.legerSous);
  check(!auto.unSeul.leger && cfg.rendu.legerSous === 30, `une seule mesure sous ${cfg.rendu.legerSous} images/s : le mode reste normal`, auto);
  check(auto.deux.leger && auto.deux.auto && auto.classe, `${cfg.rendu.legerApres} mesures de suite sous ${cfg.rendu.legerSous} images/s : passage tout seul en mode allégé (tout le site aussi)`, auto);
  await d.page.evaluate(() => window.__radeau.commande({ pete: true })); await W(1000);
  const apres = await d.page.evaluate(() => ({ nuages: window.__radeau.joueur().nuages, q: window.__radeau.etat() }));
  await d.page.evaluate(() => window.__radeau.commande({ pete: false })); await W(400);
  const cpt2 = await d.page.locator('.r3d-fps').innerText();
  check(apres.nuages > 20 && /mode allégé/.test(cpt2) && !d.errors.length, `en mode allégé, le jeu continue : nuage de ${apres.nuages} boules, le compteur l'indique`, { apres, cpt2, err: d.errors });
  await d.browser.close();

  // ---------- 1 à 4 joueurs sur le même radeau (SPEC.md §17) ----------
  const TOUR = Math.PI * 2, ec = (a) => ((a + Math.PI) % TOUR + TOUR) % TOUR - Math.PI; // angle ramené entre -π et π
  const tele = { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false, deviceScaleFactor: 1 };
  /** Un cas : le radeau tombe (joueurs répartis), on place les joueurs, puis ceux de `petent` pètent 2 s. */
  const jouerCas = (pg, angles, petent) => pg.evaluate(({ angles, petent }) => {
    const j = window.__radeau; for (let i = 0; i < j.nbJoueurs; i++) j.commande({ x: 0, pete: false }, i);
    for (let i = 0; i < j.nbJoueurs; i++) j.placerJoueur(Math.PI + (i * 2 * Math.PI) / j.nbJoueurs, i); // répartis pendant la chute
    // En eau libre, dans la grande étendue de la section 4 (SPEC.md §35 : à ×2,35, le radeau du bassin de départ touchait
    // les bambous) ; déplacement dans le repère du radeau (x = sa gauche, z = devant).
    j.placerRadeau(284, 0, 0.05); j.simuler(8); angles.forEach((a, i) => j.placerJoueur(a, i)); const e0 = j.simuler(6);
    const cap = () => { const q = j.corps().rotation(); return Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)); };
    const c0 = cap(); petent.forEach((i) => j.commande({ pete: true }, i));
    let wmax = 0, e1; for (let k = 0; k < 8; k++) { e1 = j.simuler(0.25); wmax = Math.max(wmax, Math.abs(e1.wy)); }
    petent.forEach((i) => j.commande({ pete: false }, i));
    const dx = e1.x - e0.x, dz = e1.z - e0.z;
    return { dx: dx * Math.cos(c0) - dz * Math.sin(c0), dz: dx * Math.sin(c0) + dz * Math.cos(c0), wmax, tourne: ((cap() - c0) * 180) / Math.PI, penche: e0.inclinaison };
  }, { angles, petent });
  /** Capture du cas en temps réel, pendant que ça pète. */
  const photoCas = async (pg, angles, petent, nom) => {
    await pg.evaluate(({ angles }) => { const j = window.__radeau; for (let i = 0; i < j.nbJoueurs; i++) j.placerJoueur(Math.PI + (i * 2 * Math.PI) / j.nbJoueurs, i);
      j.placerRadeau(284, 0, 0.05); j.simuler(8); angles.forEach((a, i) => j.placerJoueur(a, i)); j.simuler(6); }, { angles });
    await W(800);
    await pg.evaluate((petent) => petent.forEach((i) => window.__radeau.commande({ pete: true }, i)), petent);
    await W(1600);
    await pg.screenshot({ path: path.join(OUT, `radeau3d-multi-${nom}.png`) });
    await pg.evaluate((petent) => petent.forEach((i) => window.__radeau.commande({ pete: false }, i)), petent);
  };
  const immobile = (m) => Math.hypot(m.dx, m.dz) < 0.02, sansRotation = (m) => m.wmax < 0.002;
  const PI = Math.PI;

  const q = await open('?debug=1#/radeau', tele);
  // Fausses manettes (Gamepad API) : le test les manipule dans window.__pads.
  await q.page.evaluate(() => {
    const pad = (i) => ({ index: i, connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) });
    window.__pads = [pad(0), pad(1), pad(2), pad(3)];
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => window.__pads });
  });
  await choisirManettes(q.page, 4);
  check(await attendreJeu(q.page) && await q.page.evaluate(() => window.__radeau.nbJoueurs) === 4,
    '« 4 joueurs » : chacun rejoint et valide avec le bouton A de SA manette, le jeu démarre avec 4 joueurs sur le même radeau');
  // Bouton Start d'une manette : pause ; encore Start : on reprend (SPEC.md §27).
  await appuiManette(q.page, 2, cfg.commandes.manette.boutonPause);
  const startPause = await q.page.evaluate(() => window.__radeau.mode);
  await appuiManette(q.page, 2, cfg.commandes.manette.boutonPause);
  check(startPause === 'pause' && await q.page.evaluate(() => window.__radeau.mode) === 'jeu', 'bouton Start d\'une manette : pause, puis Start encore : on reprend', startPause);
  const depart = await q.page.evaluate(() => { const j = window.__radeau; j.lacher(0); j.simuler(8); return j.joueurs(); });
  const tries = depart.map((p) => ((p.angle % TOUR) + TOUR) % TOUR).sort((a, b) => a - b);
  check(tries.every((a, i) => !i || Math.abs(a - tries[i - 1] - PI / 2) < 1e-6) && depart.every((p) => Math.abs(Math.hypot(p.place.x, p.place.z) - rBord) < 0.01),
    'au départ, les 4 joueurs sont répartis autour du radeau (un quart de tour entre deux), sur le rebord', tries);
  const H = cfg.personnages.hippos;
  check(H.map((x) => x.nom).join(',') === 'vert,bleu,gris,orange' && depart.every((p, i) => ecartRgb(p.fesses, H[i].corps) <= 2) && new Set(depart.map((p) => p.fesses)).size === 4,
    `un hippo par joueur, dans l'ordre J1 vert, J2 bleu, J3 gris, J4 orange (${depart.map((p) => p.fesses).join(', ')})`, depart.map((p) => p.fesses));
  // Les hippos : poids et poussée à joueurs.place ; pieds posés sur le bord extérieur du tube turquoise (SPEC.md §23).
  const T = cfg.radeau.forme.tube, pieces = await q.page.evaluate(() => window.__radeau.piecesRadeau());
  check(depart.every((p) => Math.abs(Math.hypot(p.place.x, p.place.z) - cfg.joueurs.place) < 1e-6
    && Math.abs(Math.hypot(p.dessin.x, p.dessin.z) - (T.exterieur - cfg.personnages.piedsBord)) < 1e-6 && Math.abs(p.dessin.y - T.haut) < 1e-6),
    `hippos sur le rebord : poids et poussée à ${cfg.joueurs.place} m, pieds sur le bord du tube turquoise (${(T.exterieur - cfg.personnages.piedsBord).toFixed(2)} m)`, depart.map((p) => [p.place, p.dessin]));
  // Le radeau dessiné : le tube turquoise dépasse du boudin, 4 poignées, 8 pinces (PROVISOIRE).
  check(pieces.tube > pieces.boudin && pieces.poignees === 4 && pieces.pinces === 8,
    `radeau : tube turquoise jusqu'à ${pieces.tube} m (boudin : ${pieces.boudin.toFixed(2)} m), ${pieces.poignees} poignées, ${pieces.pinces} pinces`, pieces);
  // Les fesses de chaque hippo : couleur normale → teinte intermédiaire relevée sur la vidéo → rouge.
  const teintes = await q.page.evaluate((m) => {
    const j = window.__radeau, lire = (k) => { for (let i = 0; i < 4; i++) j.jauge(k, i); return j.joueurs().map((p) => p.fesses); };
    const out = { quart: lire(m / 2), milieu: lire(m), trois: lire((1 + m) / 2), rouge: lire(1) }; lire(0); return out;
  }, cfg.personnages.milieuFesses);
  const entre = (x, a, b) => rgb(x).every((v, k) => v >= Math.min(rgb(a)[k], rgb(b)[k]) - 2 && v <= Math.max(rgb(a)[k], rgb(b)[k]) + 2);
  H.forEach((h, i) => {
    check(ecartRgb(teintes.milieu[i], h.fessesMilieu) <= 2 && entre(teintes.quart[i], h.corps, h.fessesMilieu) && entre(teintes.trois[i], h.fessesMilieu, cfg.pets.rougeFesses)
      && ecartRgb(teintes.rouge[i], cfg.pets.rougeFesses) <= 2,
      `hippo ${h.nom} : fesses ${h.corps} → ${teintes.quart[i]} → ${teintes.milieu[i]} (teinte relevée ${h.fessesMilieu}) → ${teintes.trois[i]} → ${teintes.rouge[i]}`, teintes);
  });
  // Chaque joueur a sa propre jauge : seul celui qui pète rougit.
  const jauges = await q.page.evaluate(() => { const j = window.__radeau; j.commande({ pete: true }, 1); j.simuler(1); j.commande({ pete: false }, 1); return j.joueurs().map((p) => p.rouge); });
  check(Math.abs(jauges[1] - 1 / cfg.pets.dureeVidange) < 0.02 && [0, 2, 3].every((i) => jauges[i] === 0), `chacun sa jauge : le joueur 2 a pété 1 s, ses fesses seules rougissent (${jauges.map((x) => Math.round(x * 100) + ' %').join(', ')})`, jauges);
  await q.page.evaluate(() => window.__radeau.simuler(3));
  // Clavier de secours : J1 A/D + Espace, J2 flèches + Entrée, J3 F/H + G, J4 J/L + K (config.commandes.clavier).
  const angles4 = () => q.page.evaluate(() => window.__radeau.joueurs().map((p) => p.angle));
  for (let i = 0; i < 4; i++) {
    const t = cfg.commandes.clavier[i], nomTouche = (k) => (k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k);
    const a0 = await angles4();
    await q.page.keyboard.down(nomTouche(t.droite[0])); await W(400); await q.page.keyboard.up(nomTouche(t.droite[0])); await W(100);
    const a1 = await angles4(), bouge = a1.map((a, k) => ec(a - a0[k]));
    await q.page.keyboard.down(nomTouche(t.pet[0])); await W(300);
    const petent = await q.page.evaluate(() => window.__radeau.joueurs().map((p) => p.pete));
    await q.page.keyboard.up(nomTouche(t.pet[0])); await W(100);
    check(bouge[i] > 0.3 && bouge.every((b, k) => k === i || Math.abs(b) < 1e-9) && petent.every((p, k) => p === (k === i)),
      `clavier joueur ${i + 1} (${t.gauche[0]} / ${t.droite[0]} + ${t.pet[0] === ' ' ? 'Espace' : t.pet[0]}) : seul le joueur ${i + 1} glisse et pète`, { bouge, petent });
  }
  // Une manette par joueur (Gamepad API, dans l'ordre où elles sont branchées) : joystick gauche/droite et bouton.
  await q.page.evaluate(() => window.__radeau.simuler(3));
  let b0 = await angles4();
  await q.page.evaluate(() => { window.__pads[2].axes[0] = 1; }); await W(400); await q.page.evaluate(() => { window.__pads[2].axes[0] = 0; }); await W(100);
  let b1 = await angles4(); const parManette = b1.map((a, k) => ec(a - b0[k]));
  await q.page.evaluate(() => { window.__pads[3].buttons[0] = { pressed: true, value: 1 }; }); await W(300);
  const petManette = await q.page.evaluate(() => window.__radeau.joueurs().map((p) => p.pete));
  await q.page.evaluate(() => { window.__pads[3].buttons[0] = { pressed: false, value: 0 }; }); await W(100);
  check(parManette[2] > 0.3 && parManette.every((b, k) => k === 2 || Math.abs(b) < 1e-9), 'manette 3, joystick à droite : seul le joueur 3 glisse (vers sa droite)', parManette);
  b0 = await angles4();
  await q.page.evaluate(() => { window.__pads[2].axes[0] = -1; }); await W(400); await q.page.evaluate(() => { window.__pads[2].axes[0] = 0; }); await W(100);
  b1 = await angles4(); const aGauche = b1.map((a, k) => ec(a - b0[k]));
  check(aGauche[2] < -0.3 && aGauche.every((b, k) => k === 2 || Math.abs(b) < 1e-9), 'manette 3, joystick à gauche : seul le joueur 3 glisse (vers sa gauche)', aGauche);
  check(petManette.every((p, k) => p === (k === 3)), 'manette 4, bouton : seul le joueur 4 pète', petManette);
  b0 = await angles4();
  await q.page.evaluate(() => { window.__pads[1].axes[0] = 0.1; }); await W(300); await q.page.evaluate(() => { window.__pads[1].axes[0] = 0; });
  b1 = await angles4();
  check(b1.every((a, k) => Math.abs(ec(a - b0[k])) < 1e-9), 'manette : un joystick à peine poussé (zone morte) ne fait rien', b1);
  // Le joystick et le bouton à l'écran pilotent le joueur 1.
  const btn4 = await q.page.locator('.r3d-pet').boundingBox();
  await q.page.mouse.move(btn4.x + btn4.width / 2, btn4.y + btn4.height / 2); await q.page.mouse.down(); await W(300);
  const petEcran = await q.page.evaluate(() => window.__radeau.joueurs().map((p) => p.pete));
  await q.page.mouse.up(); await W(100);
  check(petEcran.every((p, k) => p === (k === 0)), 'le gros bouton à l\'écran fait péter le joueur 1', petEcran);
  // Le nuage : un jet dense de petites boules, qui restent longtemps sur l'eau avant de disparaître.
  let n0 = 1; for (let k = 0; k < 40 && n0 > 0; k++) { await W(200); n0 = await q.page.evaluate(() => window.__radeau.joueur(0).nuages); } // eau dégagée
  await q.page.evaluate(() => window.__radeau.commande({ pete: true }, 0)); await W(1000);
  const nPet = await q.page.evaluate(() => window.__radeau.joueur(0).nuages);
  await q.page.evaluate(() => window.__radeau.commande({ pete: false }, 0)); await W(2500);
  const nApres = await q.page.evaluate(() => window.__radeau.joueur(0).nuages);
  await W(cfg.pets.nuage.duree * 1150 - 2500 + 400);
  const nFin = await q.page.evaluate(() => window.__radeau.joueur(0).nuages);
  check(nPet - n0 > cfg.pets.nuage.parSeconde * 0.6 && nApres > nPet * 0.6 && nFin === 0,
    `nuage : ${nPet - n0} boules en 1 s de pet, encore ${nApres} sur l'eau 2,5 s après, puis plus rien (durée ${cfg.pets.nuage.duree} s)`, { n0, nPet, nApres, nFin });
  // L'écume : des boucles de sillage derrière le radeau quand il avance, plus rien à l'arrêt (elles s'effacent). En eau
  // libre (grande étendue de la section 4) et pet court : à ×2,35, 4 joueurs qui pètent 3 s depuis le bassin de départ
  // envoyaient le radeau dans les rouleaux du couloir (SPEC.md §35).
  await q.page.evaluate(() => { const j = window.__radeau, P = Math.PI; for (let i = 0; i < 4; i++) j.commande({ pete: false }, i);
    j.placerRadeau(280, 0, 0.05); j.simuler(6); [P - 0.6, P - 0.2, P + 0.2, P + 0.6].forEach((a, i) => j.placerJoueur(a, i)); j.simuler(1); });
  await W(1000);
  await q.page.evaluate(() => { for (let i = 0; i < 4; i++) window.__radeau.commande({ pete: true }, i); });
  await W(700);
  await q.page.evaluate(() => { for (let i = 0; i < 4; i++) window.__radeau.commande({ pete: false }, i); });
  await W(800);
  const ec1 = await q.page.evaluate(() => ({ ...window.__radeau.ecume(), v: window.__radeau.etat().vh }));
  for (let k = 0; k < 60 && await q.page.evaluate((S) => window.__radeau.etat().vh > S.vitesseMin, cfg.ecume.sillage); k++) await W(250);
  await W(cfg.ecume.sillage.duree * 1000 + 1000);
  const ec2 = await q.page.evaluate(() => ({ ...window.__radeau.ecume(), v: window.__radeau.etat().vh, eclatements: window.__radeau.course().eclatements }));
  check(ec1.boucles >= 1 && ec2.boucles === 0, `écume : ${ec1.boucles} boucle(s) de sillage pendant que le radeau avance, ${ec2.boucles} quand il s'est arrêté et qu'elles se sont effacées`, { ec1, ec2 });
  // Couleurs : toutes dans config.js (un seul endroit), les captures Steam comme référence (SPEC.md §23).
  const K = cfg.couleurs;
  check(K && K.radeau.plancher === '#95b85a' && K.eau.eau === '#35a7e6' && cfg.pets.rougeFesses === K.fessesRouges && cfg.personnages.hippos[0].corps === K.hippos.vert.corps,
    'couleurs regroupées dans config.js (plancher #95b85a et eau #35a7e6 des captures Steam)', { plancher: K.radeau.plancher, eau: K.eau.eau });
  // En glissant, le hippo reste TOUJOURS tourné vers le centre (SPEC.md §22) et avance de côté à petits pas chassés.
  await q.page.evaluate(() => window.__radeau.commande({ x: 1 }, 0)); await W(500);
  const g1 = await q.page.evaluate(() => window.__radeau.joueurs());
  // Les jambes bougent : plusieurs mesures sur 0,7 s (deux seulement peuvent tomber au même moment du pas si l'image ralentit).
  const vus = [g1[0]];
  for (let k = 0; k < 7; k++) { await W(100); vus.push(await q.page.evaluate(() => window.__radeau.joueur(0))); }
  await q.page.evaluate(() => window.__radeau.commande({ x: 0 }, 0)); await W(900);
  const arret = await q.page.evaluate(() => window.__radeau.joueur(0));
  const bougeJambes = g1[0].jambesAngles.some((_, k) => Math.max(...vus.map((p) => p.jambesAngles[k])) - Math.min(...vus.map((p) => p.jambesAngles[k])) > 0.03);
  check([...g1, ...vus, arret].every((p) => Math.abs(p.orientation) < 1e-6) && g1[0].jambes > 0.8 && bougeJambes && g1.slice(1).every((p) => p.jambes < 0.01),
    'en glissant, le hippo reste tourné vers le centre et avance de côté à petits pas chassés (les autres ne bougent pas les jambes)', { g1: g1.map((p) => [p.orientation, p.jambes, p.jambesAngles]), vus: vus.map((p) => p.jambesAngles) });
  check(arret.jambes < 0.05 && arret.jambesAngles.every((x) => Math.abs(x) < 0.02), 'arrêté : ses jambes reviennent en place', arret);
  // PROVISOIRE (joueurs.seTraversent) : les joueurs se traversent en glissant ; réglé sur false, le voisin arrête.
  const traverse = await q.page.evaluate(async (pi) => {
    const C = (await import('/js/radeau/config.js')).CONFIG, j = window.__radeau, out = {};
    const essai = () => { j.placerJoueur(pi, 0); j.placerJoueur(pi - 1.2, 1); j.commande({ x: 1 }, 1); j.simuler(1); j.commande({ x: 0 }, 1); return j.joueur(1).angle; };
    out.oui = essai(); C.joueurs.seTraversent = false; out.non = essai(); C.joueurs.seTraversent = true;
    return out;
  }, PI);
  check(cfg.joueurs.seTraversent === true && ec(traverse.oui - PI) > 0.3, 'les joueurs se traversent (PROVISOIRE) : le joueur 2 passe à travers le joueur 1', traverse);
  check(ec(traverse.non - PI) < -cfg.joueurs.largeur / rBord + 0.1, 'réglage seTraversent = false : le joueur 2 s\'arrête contre le joueur 1', traverse);
  // Poids : les 4 joueurs glissent jusqu'au même endroit (comme en jeu), le radeau penche sans se retourner ; même en
  // pétant tous ensemble jusqu'à taper le mur du chenal.
  const serres = await q.page.evaluate((pi) => {
    const j = window.__radeau, ec = (a) => ((a + pi) % (2 * pi) + 2 * pi) % (2 * pi) - pi, out = {};
    j.lacher(0); [pi, -pi / 2, 0, pi / 2].forEach((a, i) => j.placerJoueur(a, i)); j.simuler(8);
    const suivre = (s) => { let max = 0, e; for (let k = 0; k < s * 4; k++) { e = j.simuler(0.25); max = Math.max(max, e.inclinaison); } return { max, fin: e.inclinaison }; };
    const glisserVers = (cible) => {
      for (let n = 0; n < 900; n++) {
        let fini = true;
        for (let i = 0; i < 4; i++) { const d = ec(cible - j.joueur(i).angle); if (Math.abs(d) > 0.03) { fini = false; j.commande({ x: Math.sign(d) }, i); } else j.commande({ x: 0 }, i); }
        j.simuler(1 / 60); if (fini) break;
      }
      for (let i = 0; i < 4; i++) j.commande({ x: 0 }, i);
    };
    glisserVers(-pi / 2); out.serres = suivre(8); out.total = j.corps().mass();
    const x0 = j.etat().x; for (let i = 0; i < 4; i++) j.commande({ pete: true }, i); out.mur = suivre(3); for (let i = 0; i < 4; i++) j.commande({ pete: false }, i);
    out.mur.dx = j.etat().x - x0; out.mur = { ...out.mur, ...suivre(5) };
    return out;
  }, PI);
  check(Math.abs(serres.total - (cfg.radeau.masse + 4 * cfg.joueurs.masse)) < 0.01 && serres.serres.max < 12 && serres.serres.fin > 2,
    `les 4 joueurs (${4 * cfg.joueurs.masse} kg) glissent au même endroit : le radeau penche de ${serres.serres.fin.toFixed(1)}° (au plus ${serres.serres.max.toFixed(1)}°), sans chavirer`, serres);
  // ×2,35 et résistance 0,30 : ils tapent le mur plus vite qu'avant (≈ 15° au plus) ; ce qu'on vérifie : il ne chavire pas.
  check(serres.mur.dx > 4 && serres.mur.max < 30 && serres.mur.fin < 12, `serrés, ils pètent tous et tapent le mur du chenal : il penche au plus de ${serres.mur.max.toFixed(1)}°, sans chavirer`, serres.mur);
  // Cas d) 4 joueurs répartis qui pètent ensemble : les poussées s'annulent.
  const casD = await jouerCas(q.page, [PI, -PI / 2, 0, PI / 2], [0, 1, 2, 3]);
  check(immobile(casD) && sansRotation(casD), 'd) 4 joueurs répartis qui pètent ensemble : les poussées s\'annulent, le radeau ne bouge pas et ne tourne pas', casD);
  const casD1 = await jouerCas(q.page, [PI, -PI / 2, 0, PI / 2], [0]);
  check(casD1.dz > 0.8 && Math.abs(casD1.dx) < 0.02 && sansRotation(casD1), '4 répartis, un seul pète : le radeau avance sans tourner (les poids sont équilibrés)', casD1);
  // Toupie avec 4 joueurs répartis (SPEC.md §35) : le freinage de la rotation se calcule dans les axes principaux du radeau
  // chargé (avant, avec 4 joueurs, il prenait le mauvais axe : 2 fois moins de freinage, le radeau tournait presque un tour).
  // Il s'arrête de tourner aussi vite qu'avec un seul joueur.
  const toupie4 = await q.page.evaluate(() => {
    const j = window.__radeau, T = 1 / 60; for (let i = 0; i < 4; i++) j.commande({ x: 0, pete: false }, i);
    j.placerRadeau(280, 0, 0.05); j.simuler(3); j.corps().setAngvel({ x: 0, y: 3, z: 0 }, true);
    let t = 0, w = 3, tours = 0;
    while (w > 0.1 && t < 20) { j.simuler(T); t += T; w = Math.abs(j.corps().angvel().y); tours += (w * T) / (2 * Math.PI); }
    return { toupie: t, tours };
  });
  check(Math.abs(toupie4.toupie / toupie1.toupie - 1) < 0.15 && toupie4.tours < 1.5,
    `4 joueurs répartis, radeau lancé en toupie : il ne tourne plus au bout de ${toupie4.toupie.toFixed(1)} s (${toupie4.tours.toFixed(2)} tour ; seul : ${toupie1.toupie.toFixed(1)} s)`, { toupie4, toupie1 });
  await photoCas(q.page, [PI, -PI / 2, 0, PI / 2], [0, 1, 2, 3], 'd');
  check(!q.errors.length, 'aucune erreur JS (4 joueurs)', q.errors);
  await q.browser.close();

  // Deux joueurs : cas a), b), c).
  const deux = await open('?debug=1#/radeau', tele);
  await choisir(deux.page, 2);
  check(await attendreJeu(deux.page) && await deux.page.evaluate(() => window.__radeau.nbJoueurs) === 2, '« 2 joueurs » : le jeu démarre avec 2 joueurs');
  const casA = await jouerCas(deux.page, [PI, 0], [0, 1]);
  check(immobile(casA) && sansRotation(casA), 'a) 2 joueurs face à face qui pètent ensemble : les poussées s\'annulent, le radeau ne bouge pas et ne tourne pas', casA);
  const casB = await jouerCas(deux.page, [PI - 0.35, PI + 0.35], [0, 1]);
  check(casB.dz > 2.5 && Math.abs(casB.dx) < 0.05 && sansRotation(casB), `b) 2 joueurs du même côté qui pètent ensemble : le radeau file droit devant (${casB.dz.toFixed(2)} m en 2 s), sans tourner`, casB);
  const casC = await jouerCas(deux.page, [PI, -PI / 2], [0, 1]);
  check(casC.dx > 1 && Math.abs(casC.dx - casC.dz) < 0.05 && sansRotation(casC), 'c) 2 joueurs sur des côtés voisins qui pètent ensemble : le radeau part en diagonale, sans tourner', casC);
  const casC1 = await jouerCas(deux.page, [PI, -PI / 2], [0]);
  check(casC1.wmax > 0.05 && Math.abs(casC1.tourne) > 5,
    `c) même place, un seul pète : le poids de l'autre décale le centre de gravité, le radeau tourne (${casC1.tourne.toFixed(0)}° en 2 s)`, casC1);
  await photoCas(deux.page, [PI, 0], [0, 1], 'a');
  await photoCas(deux.page, [PI - 0.35, PI + 0.35], [0, 1], 'b');
  await photoCas(deux.page, [PI, -PI / 2], [0, 1], 'c');
  check(!deux.errors.length, 'aucune erreur JS (2 joueurs)', deux.errors);
  await deux.browser.close();

  // ---------- Les sons (SPEC.md §24, §25) : pets = fichiers de l'utilisateur (assets/sons/) ; plouf, choc, musique en WebAudio ----------
  const dossierSons = path.join(__dirname, '..', '..', 'assets', 'sons');
  const SP = cfg.sons.pets, nomsFichiers = [...SP.court.fichiers, SP.maintenu.fichier, SP.bloque.fichier];
  const poids = nomsFichiers.map((f) => fs.statSync(path.join(dossierSons, f)).size), poidsTotal = poids.reduce((x, y) => x + y, 0);
  check(poids.every((o) => o < 1e6) && poidsTotal < 1.5e6,
    `fichiers des pets assez légers pour un téléphone ou une télé : ${nomsFichiers.map((f, i) => `${f} ${Math.round(poids[i] / 1024)} Ko`).join(', ')} (poidsTotal ${Math.round(poidsTotal / 1024)} Ko)`);
  const credits = fs.readFileSync(path.join(dossierSons, 'CREDITS.md'), 'utf8');
  check(nomsFichiers.every((f) => credits.includes(`\`${f}\``)), 'assets/sons/CREDITS.md : une ligne par fichier audio (nom, source, licence)');
  const swTexte = fs.readFileSync(path.join(__dirname, '..', '..', 'sw.js'), 'utf8');
  check(!/['"]\.\/assets\/sons\//.test(swTexte.split('const ASSETS')[1].split('};')[0]) && swTexte.includes("'/assets/sons/'"),
    'service worker : les pets ne sont pas téléchargés par tous les visiteurs, mais gardés (cache du moteur 3D) dès qu\'on ouvre le radeau');
  // Son activé (les autres tests l'ont coupé), et on note chaque création de contexte audio : pendant un appui ou non.
  const avecSon = async (n, choix = choisir, sonEclatement = '') => {
    const o = await open('#/radeau', tele);
    // Son d'éclatement : config.js servie avec un fichier (en attendant celui de l'utilisateur, un des pets sert d'essai).
    if (sonEclatement) {
      const texte = fs.readFileSync(path.join(__dirname, '..', '..', 'js', 'radeau', 'config.js'), 'utf8');
      await o.page.route(/\/js\/radeau\/config\.js$/, (r) => r.fulfill({ contentType: 'text/javascript',
        body: texte.replace("eclatement: { fichier: ''", `eclatement: { fichier: '${sonEclatement}'`) }));
    }
    await o.page.addInitScript(() => {
      const s = JSON.parse(localStorage.getItem('ambiance:settings') || '{}'); s.sound = true; localStorage.setItem('ambiance:settings', JSON.stringify(s));
      const C = window.AudioContext; window.__ac = [];
      window.AudioContext = class extends C { constructor(x) { super(x); window.__ac.push(navigator.userActivation ? navigator.userActivation.isActive : true); } };
    });
    await o.page.reload();
    await o.page.getByRole('button', { name: 'Jouer', exact: true }).waitFor();
    // Les fichiers se chargent dès l'ouverture de la page (avant tout appui).
    let fichiers = null;
    for (let k = 0; k < 40 && !(fichiers && fichiers.pret); k++) { await W(100); fichiers = await o.page.evaluate(async () => (await import('/js/radeau/audio.js')).sonsCharges()); }
    const avant = await o.page.evaluate(() => window.__ac.length);
    await choix(o.page, n);
    await attendreJeu(o.page);
    return { ...o, avant, fichiers };
  };
  const so = await avecSon(1);
  const son = () => so.page.evaluate(() => window.__radeau.son());
  check(so.avant === 0, 'avant le premier appui : aucun son, pas même de contexte audio (règle des navigateurs mobiles)', so.avant);
  check(so.fichiers.pret && !so.fichiers.erreur && so.fichiers.octets === poidsTotal && so.fichiers.courts.length === 3 && so.fichiers.maintenu && so.fichiers.bloque,
    `les 5 fichiers des pets sont chargés et prêts dès l'ouverture de la page, avant le premier appui (${so.fichiers.ms} ms) : aucun pet en retard`, so.fichiers);
  check(so.fichiers.maintenu.boucle[1] === so.fichiers.maintenu.duree && so.fichiers.maintenu.boucle[0] > 0.3,
    `pet long préparé pour tourner en boucle : démarrage, puis boucle de ${so.fichiers.maintenu.boucle[0]} à ${so.fichiers.maintenu.boucle[1]} s`, so.fichiers.maintenu);
  await W(2500);
  let e = await son();
  check(await so.page.evaluate(() => window.__ac.length > 0 && window.__ac.every(Boolean)) && e.contexte === 'running' && e.pret,
    'le son démarre au premier appui (« Jouer ») : contexte audio créé pendant l\'appui, en marche', { ac: await so.page.evaluate(() => window.__ac), e });
  const muet = so.page.getByRole('button', { name: 'Couper le son' });
  check(await muet.isVisible() && await so.page.locator('.topbar .r3d-son .ic').count() === 1, 'bouton muet visible dans la barre du haut (icône, pas d\'emoji)');
  check(e.compte.plouf >= 1, `le radeau tombe dans l'eau au départ : « plouf » (${e.compte.plouf})`, e.compte);
  const notes0 = e.compte.notes; await W(2000); e = await son();
  check(e.compte.notes > notes0 + 3, `musique d'ambiance : ${e.compte.notes - notes0} notes en 2 s`, e.compte);
  // Pause : la musique s'arrête, et reprend avec la partie.
  await so.page.keyboard.press('Escape'); await W(300);
  const mp = { a: await son() }; await W(1500); mp.b = await son();
  await so.page.keyboard.press('Escape'); await W(1500); mp.c = await son();
  check(!mp.a.musique && mp.b.compte.notes === mp.a.compte.notes && mp.c.musique && mp.c.compte.notes > mp.b.compte.notes,
    `pause : la musique s'arrête (aucune note en 1,5 s), et reprend avec la partie (${mp.c.compte.notes - mp.b.compte.notes} notes)`, mp);
  e = await son();
  // Pet court : un appui bref = un pet court seul (le pet long ne démarre pas).
  const c0 = e.compte;
  e = await so.page.evaluate(() => { const j = window.__radeau; j.commande({ pete: true }); j.simuler(0.1); j.commande({ pete: false }); j.simuler(0.1); return j.son(); });
  check(e.compte.pouf === c0.pouf + 1 && e.compte.maintenu === c0.maintenu && e.voix === 0, 'appui court : un pet court, puis plus rien', e);
  // Pet maintenu : continue tant qu'on tient, de plus en plus aigu (vitesse de lecture), puis s'arrête au lâcher.
  await so.page.evaluate(() => { window.__radeau.jauge(0); window.__radeau.commande({ pete: true }); }); await W(400);
  const tenu1 = await son(); await W(1200);
  const tenu2 = await son();
  await so.page.evaluate(() => window.__radeau.commande({ pete: false })); await W(300);
  e = await son();
  const v1 = tenu1.vitesses[0], v2 = tenu2.vitesses[0];
  check(tenu2.voix === 1 && tenu2.compte.maintenu === c0.maintenu + 1 && v2 > v1 * 1.2 && v2 > 1.2 && v2 < 1.75 && e.voix === 0,
    `pet maintenu : le pet long continue tant que le bouton est tenu, de plus en plus aigu (vitesse de lecture ×${v1} puis ×${v2}), puis s'arrête au lâcher`, [tenu1, tenu2, e]);
  // Fesses entièrement rouges : le pet s'arrête et le « pfff » sonne une fois (ni en boucle, ni à chaque nouvel appui).
  const b = await so.page.evaluate(() => {
    // En eau libre (grande étendue de la section 4) : à ×2,35, 3,3 s de pet depuis le départ envoyaient le radeau dans les
    // rouleaux du couloir (éclaté : commandes coupées, SPEC.md §35).
    const j = window.__radeau, o = {}; j.commande({ pete: false }); j.placerRadeau(280, 0, 0.05); j.placerJoueur(Math.PI); j.simuler(3);
    j.jauge(0); j.commande({ pete: true }); j.simuler(3.3); o.bloque = j.joueur().bloque; o.a = j.son();
    j.simuler(0.3); o.tenu = j.son(); j.commande({ pete: false }); j.simuler(0.05); j.commande({ pete: true }); j.simuler(0.05); o.b = j.son(); o.encore = j.joueur().bloque;
    j.commande({ pete: false }); j.jauge(0); return o;
  });
  check(b.bloque && b.a.compte.pfff === e.compte.pfff + 1 && b.a.voix === 0, 'fesses entièrement rouges : le pet s\'arrête et le « pfff » sonne', b);
  check(b.encore && b.tenu.compte.pfff === b.a.compte.pfff && b.b.compte.pfff === b.a.compte.pfff, '« pfff » joué une seule fois par blocage (bouton tenu ou nouvel appui : rien de plus)', b);
  // Choc léger contre un mur : une seule fois, même si le radeau reste collé au mur.
  const mur = await so.page.evaluate(() => {
    const j = window.__radeau; j.lacher(0); j.simuler(4); const c0 = j.son().chocs; j.placerJoueur(-Math.PI / 2); j.commande({ pete: true });
    const out = []; for (let k = 0; k < 12; k++) { const e = j.simuler(0.5); out.push({ x: e.x, chocs: j.son().chocs - c0 }); if (j.joueur().bloque) j.jauge(0); }
    j.commande({ pete: false }); return { out, son: j.son() };
  });
  const premier = mur.out.findIndex((p) => p.chocs > 0);
  check(premier > 0 && mur.out[premier].x > 4.3 && mur.out[mur.out.length - 1].chocs === 1 && mur.son.compte.choc >= 1,
    `le radeau cogne le mur (x = ${premier > 0 ? mur.out[premier].x.toFixed(2) : '?'} m) : un choc léger, pas répété tant qu'il reste collé`, mur.out);
  // Plus de mur invisible : collé à la berge du bassin (à 6 m du milieu), le bord du tube turquoise la touche.
  const colle = mur.out[mur.out.length - 1].x, attenduColle = 6 - cfg.radeau.forme.tube.exterieur;
  check(Math.abs(colle - attenduColle) < 0.1, `collé à la berge : centre à ${colle.toFixed(2)} m, tube turquoise contre la berge visible (attendu ${attenduColle.toFixed(2)} m)`, mur.out);
  // Page cachée (autre appli, écran éteint) : le son se met en pause, et reprend au retour.
  const cache = await so.page.evaluate(async () => {
    const dort = (ms) => new Promise((r) => setTimeout(r, ms));
    const vrai = Object.getOwnPropertyDescriptor(Document.prototype, 'hidden');
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange')); await dort(300);
    const cachee = window.__radeau.son().contexte;
    delete document.hidden; if (!vrai) Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange')); await dort(300);
    return { cachee, revenue: window.__radeau.son().contexte };
  });
  check(cache.cachee === 'suspended' && cache.revenue === 'running', 'page cachée : le son se met en pause, et reprend au retour', cache);
  // Bouton muet : coupe tout (gardé dans les réglages de l'appli), et le remet.
  await muet.click();
  const coupe = await so.page.evaluate(() => { const j = window.__radeau, a = j.son(); j.commande({ pete: true }); j.simuler(0.2); j.commande({ pete: false }); j.simuler(0.2);
    return { a, b: j.son(), reglage: JSON.parse(localStorage.getItem('ambiance:settings')).sound }; });
  const n1 = coupe.b.compte.notes; await W(1500); const n2 = (await son()).compte.notes;
  check(coupe.b.coupe && coupe.reglage === false && coupe.b.compte.pouf === coupe.a.compte.pouf && n2 === n1 && await so.page.getByRole('button', { name: 'Remettre le son' }).isVisible(),
    'bouton muet : plus aucun son (ni pet ni musique), réglage « Sons » de l\'appli coupé', { coupe, n1, n2 });
  await so.page.getByRole('button', { name: 'Remettre le son' }).click(); await W(1500);
  e = await son();
  check(!e.coupe && e.compte.notes > n2 && await so.page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:settings')).sound), 'bouton muet touché à nouveau : le son revient (musique comprise)', e);
  // Éclatement sur des piques (réponse 3, SPEC.md §31) : le son sera un fichier de l'utilisateur. Pas encore fourni → aucun
  // son (rien n'est fabriqué par code).
  const eclaterIci = (pg) => pg.evaluate(() => {
    const j = window.__radeau, T = 1 / 60;
    j.commande({ x: 0, pete: false }); j.placerJoueur(-Math.PI / 2); j.placerRadeau(13.5, 0.3, 0.05); j.simuler(0.5);
    const avant = j.son().compte.eclatement;
    j.commande({ pete: true }); let n = 0; while (n < 400 && !j.course().eclate) { j.simuler(T); n++; }
    j.commande({ pete: false });
    const o = { eclate: j.course().eclate, avant, apres: j.son().compte.eclatement, fichier: j.son().fichiers.eclatement };
    j.simuler(2.5); return o;
  });
  const sansFichier = await eclaterIci(so.page);
  check(cfg.sons.eclatement.fichier === '' && sansFichier.eclate && sansFichier.apres === sansFichier.avant && !sansFichier.fichier,
    'éclatement : pas encore de fichier de l\'utilisateur dans config.js → aucun son (aucun son fabriqué)', sansFichier);
  // « Écoute » hors ligne (OfflineAudioContext, le même moteur) : hauteur de chaque hippo, boucle sans trou, montée, fondus, saturation.
  const ecoute = await so.page.evaluate(async () => {
    const A = await import('/js/radeau/audio.js'), { CONFIG } = await import('/js/radeau/config.js'), sr = 44100;
    const stats = (x, a = 0, b = x.length / sr) => { let pic = 0, s = 0; const i0 = Math.floor(a * sr), i1 = Math.min(x.length, Math.floor(b * sr)); for (let i = i0; i < i1; i++) { const v = Math.abs(x[i]); if (v > pic) pic = v; s += v * v; } return { pic, rms: Math.sqrt(s / Math.max(1, i1 - i0)) }; };
    const fin = (x, seuil = 0.003) => { for (let i = x.length - 1; i > 0; i--) if (Math.abs(x[i]) > seuil) return i / sr; return 0; };
    const env = (x, a, b, w = 0.01) => { const o = []; for (let t = a; t + w <= b + 1e-9; t += w) o.push(stats(x, t, t + w).rms); return o; };
    // Période d'une suite qui se répète (autocorrélation de l'enveloppe), entre pmin et pmax secondes.
    const periode = (e, w, pmin, pmax) => { const m = e.reduce((s, v) => s + v, 0) / e.length, d = e.map((v) => v - m); let best = -2, lag = 0;
      for (let L = Math.round(pmin / w); L <= Math.round(pmax / w); L++) { let s = 0, e1 = 0, e2 = 0; for (let i = 0; i + L < d.length; i++) { s += d[i] * d[i + L]; e1 += d[i] ** 2; e2 += d[i + L] ** 2; } const c = s / Math.sqrt(e1 * e2 + 1e-12); if (c > best) { best = c; lag = L; } }
      return { p: lag * w, c: best }; };
    const net = JSON.parse(JSON.stringify(CONFIG)); for (const k of ['court', 'maintenu', 'bloque']) net.sons.pets[k].variation = 0;
    const plat = JSON.parse(JSON.stringify(net)); plat.sons.pets.maintenu.monte = 0;
    const H = CONFIG.personnages.hippos.map((h) => h.nom), o = { courts: [], tenus: [] };
    // Pets courts : chaque fichier, chaque hippo. Lu plus vite = plus aigu et plus court : la durée donne la hauteur.
    for (let f = 0; f < 3; f++) for (let i = 0; i < 4; i++) {
      const x = await A.ecouterHorsLigne(net, (m) => { m.debutPet(i, 0.05, f); m.finPet(i, 0.07); }, { duree: 0.8 });
      o.courts.push({ f, nom: H[i], duree: fin(x) - 0.05, debut: stats(x, 0.05, 0.065).pic, apres: stats(x, 0.5).pic });
    }
    // Très légère variation : le même pet court, 6 fois, avec les réglages du jeu.
    o.variation = [];
    for (let k = 0; k < 6; k++) { const x = await A.ecouterHorsLigne(CONFIG, (m) => { m.debutPet(0, 0.05, 0); m.finPet(0, 0.07); }, { duree: 0.6 }); o.variation.push(fin(x) - 0.05); }
    // Pet long tenu 4 s (sans la montée) : la boucle se répète sans trou, à la vitesse du hippo (période = boucle ÷ vitesse).
    for (let i = 0; i < 4; i++) {
      const x = await A.ecouterHorsLigne(plat, (m) => { m.debutPet(i, 0.05, 0); m.finPet(i, 4.05); }, { duree: 4.5 });
      const e = env(x, 0.6, 4, 0.02), tri = [...e].sort((p, q) => p - q);
      o.tenus.push({ nom: H[i], ...periode(env(x, 1.2, 4.0), 0.01, 0.3, 1.1), min: tri[0], med: tri[e.length >> 1], apres: stats(x, 4.25).pic,
        relache: stats(x, 4.05, 4.1).rms, avant: stats(x, 3.95, 4.05).rms });
    }
    // Avec la montée : après `duree` s, la vitesse a atteint ×(1 + monte) (la boucle se répète d'autant plus vite).
    const xm = await A.ecouterHorsLigne(net, (m) => { m.debutPet(0, 0.05, 0); m.finPet(0, 6.05); }, { duree: 6.3 });
    o.monte = periode(env(xm, 3.3, 6.0), 0.01, 0.2, 0.6);
    // Pfff : une fois, il s'éteint.
    const p = await A.ecouterHorsLigne(net, (m) => m.pfff(0, 0.05), { duree: 0.9 });
    o.pfff = { son: stats(p, 0.05, 0.2).rms, fin: fin(p) - 0.05 };
    o.plouf = stats(await A.ecouterHorsLigne(CONFIG, (m) => m.plouf(1, 0.05), { duree: 1 })).rms;
    o.choc = stats(await A.ecouterHorsLigne(CONFIG, (m) => m.choc(1, 0.05), { duree: 0.5 })).rms;
    const un = await A.ecouterHorsLigne(CONFIG, (m) => { m.debutPet(0, 0.2); m.finPet(0, 3); }, { duree: 3.2 });
    o.un = stats(un, 0.5, 2.9);
    // Le pire : 4 pets tenus ensemble + plouf + 2 chocs + 2 « pfff » + musique.
    const t = await A.ecouterHorsLigne(CONFIG, (m) => { m.musique.demarrer(0); m.musique.planifier(5); for (let i = 0; i < 4; i++) { m.debutPet(i, 0.5 + i * 0.01); m.finPet(i, 3.4); }
      m.plouf(1, 0.55); m.choc(1, 1); m.choc(1, 1.02); m.pfff(1, 3.45); m.pfff(2, 3.46); }, { duree: 4.5 });
    o.tous = stats(t, 0.8, 3.3); o.tousPic = stats(t).pic;
    const mu = await A.ecouterHorsLigne(CONFIG, (m) => { m.musique.demarrer(0); m.musique.planifier(10); }, { duree: 10 });
    o.musique = stats(mu, 3, 10);
    return o;
  });
  const arrondi2 = (x) => x.toFixed(2);
  // Hauteur des pets courts : durée du vert ÷ durée du hippo = sa vitesse de lecture (config pets.hippos).
  const ecartsCourts = ecoute.courts.map((c) => { const vert = ecoute.courts.find((d) => d.f === c.f && d.nom === 'vert'); return Math.abs(vert.duree / c.duree / SP.hippos[c.nom] - 1); });
  const ordreCourts = [0, 1, 2].map((f) => ecoute.courts.filter((c) => c.f === f).sort((x, y) => y.duree - x.duree).map((c) => c.nom).join(' < '));
  check(ordreCourts.every((x) => x === 'gris < vert < orange < bleu') && Math.max(...ecartsCourts) < 0.04,
    `pets courts : un son par hippo, par la hauteur de lecture (gris le plus grave, puis vert, orange, bleu ; ${ordreCourts[0]}), sur les 3 fichiers`, ecoute.courts);
  check(ecoute.courts.every((c) => c.debut > 0.02 && c.apres < 0.001),
    'pet court : le son part tout de suite (silence du début coupé), et le pet long ne démarre pas après un appui bref', ecoute.courts);
  const durees = ecoute.variation, dureeMoy = durees.reduce((x, y) => x + y, 0) / durees.length;
  check(new Set(durees.map((d) => d.toFixed(3))).size > 1 && durees.every((d) => Math.abs(d / dureeMoy - 1) < 0.05),
    `très légère variation de hauteur d'un pet à l'autre (durées ${durees.map((d) => Math.round(d * 1000)).join(', ')} ms)`, durees);
  const dureeBoucle = so.fichiers.maintenu.boucle[1] - so.fichiers.maintenu.boucle[0];
  check(ecoute.tenus.every((t) => Math.abs(t.p * SP.hippos[t.nom] / dureeBoucle - 1) < 0.06 && t.c > 0.35), // c : la période n'est pas un multiple de 10 ms (gris : 0,45)
    `pet maintenu : la boucle se répète à la vitesse du hippo (${ecoute.tenus.map((t) => `${t.nom} toutes les ${arrondi2(t.p)} s`).join(', ')})`, ecoute.tenus);
  check(ecoute.tenus.every((t) => t.min > t.med * 0.35 && t.med > 0.05),
    `pet maintenu tenu 4 s : sans coupure entre les répétitions (volume jamais sous ${Math.round(Math.min(...ecoute.tenus.map((t) => t.min / t.med)) * 100)} % du volume moyen, par 20 ms)`, ecoute.tenus);
  check(ecoute.tenus.every((t) => t.relache > t.avant * 0.3 && t.apres < 0.001),
    `lâché : le pet long s'arrête en fondu (${SP.maintenu.fin} s), pas d'un coup`, ecoute.tenus);
  check(Math.abs(ecoute.monte.p * (1 + SP.maintenu.monte) / dureeBoucle - 1) < 0.06,
    `pet maintenu : monte en hauteur comme avant (×${1 + SP.maintenu.monte} après ${SP.maintenu.duree} s : boucle toutes les ${arrondi2(ecoute.monte.p)} s au lieu de ${arrondi2(dureeBoucle)})`, ecoute.monte);
  check(ecoute.pfff.son > 0.03 && ecoute.pfff.fin < 0.5, `« pfff » : joué une fois, ${Math.round(ecoute.pfff.fin * 1000)} ms`, ecoute.pfff);
  check(ecoute.plouf > 0.03 && ecoute.choc > 0.03, `plouf et choc (fabriqués par le jeu) s'entendent (${ecoute.plouf.toFixed(3)}, ${ecoute.choc.toFixed(3)})`, ecoute);
  check(ecoute.musique.rms > 0.01 && ecoute.musique.rms < ecoute.un.rms * 0.5, `musique d'ambiance douce, sous les pets (${ecoute.musique.rms.toFixed(3)} contre ${ecoute.un.rms.toFixed(3)})`, ecoute.musique);
  check(ecoute.tousPic < 0.99 && ecoute.tous.rms < ecoute.un.rms * 1.6,
    `4 pets en même temps (+ plouf, chocs, musique) : pas de saturation (pic ${ecoute.tousPic.toFixed(2)} < 1, volume ×${(ecoute.tous.rms / ecoute.un.rms).toFixed(2)} d'un seul pet)`, ecoute);
  check(!so.errors.length, 'aucune erreur JS (sons)', so.errors);
  await so.page.getByRole('button', { name: 'Retour' }).click(); await W(600);
  check(!so.errors.length, 'en quittant la page, les sons s\'arrêtent sans erreur', so.errors);
  await so.browser.close();
  // Le jour où le fichier est là (ici un pet sert d'essai) : chargé dès l'ouverture, joué une fois à l'éclatement.
  const se = await avecSon(1, choisir, 'pffffart.wav');
  const avecFichier = await eclaterIci(se.page);
  check(se.fichiers.eclatement > 0.1 && avecFichier.eclate && avecFichier.apres === avecFichier.avant + 1,
    `éclatement avec un fichier dans config.js (essai) : chargé à l'ouverture (${se.fichiers.eclatement} s) et joué une fois`, { fichiers: se.fichiers, avecFichier });
  check(!se.errors.length, 'aucune erreur JS (son d\'éclatement)', se.errors);
  await se.browser.close();
  // 4 joueurs qui pètent en même temps, en direct.
  // 4 joueurs, et des hippos qui ne sont pas dans l'ordre : J1 prend le bleu avant que les autres rejoignent (J2 → gris,
  // J3 → orange, J4 → vert). Chaque pet a la hauteur du hippo CHOISI (SPEC.md §25, §27).
  const s4 = await avecSon(4, async (pg) => {
    await pg.getByRole('button', { name: 'Jouer', exact: true }).click();
    await pg.getByRole('button', { name: '4 joueurs' }).click();
    await pg.locator('.r3d-ecran-choix').waitFor();
    await pg.keyboard.press(' '); await pg.keyboard.press('d');
    for (const k of PETS.slice(1)) await pg.keyboard.press(k);
    for (const k of PETS) await pg.keyboard.press(k);
  });
  const h4 = await s4.page.evaluate(() => ({ hippos: window.__radeau.joueurs().map((p) => p.hippo), hauteurs: window.__radeau.son().hauteurs }));
  const attendues = [1, 2, 3, 0].map((c) => cfg.sons.pets.hippos[cfg.personnages.hippos[c].nom]);
  check(h4.hippos.join() === '1,2,3,0' && h4.hauteurs.join() === attendues.join(),
    `hippos choisis J1 bleu, J2 gris, J3 orange, J4 vert : chaque pet a la hauteur de son hippo (${h4.hauteurs.join(', ')})`, h4);
  await W(1500);
  const q4 = await s4.page.evaluate(async () => {
    const j = window.__radeau, a = j.son(); for (let i = 0; i < 4; i++) j.commande({ pete: true }, i);
    await new Promise((r) => setTimeout(r, 800)); const b = j.son(); for (let i = 0; i < 4; i++) j.commande({ pete: false }, i);
    await new Promise((r) => setTimeout(r, 400)); return { a, b, c: j.son() };
  });
  check(q4.b.voix === 4 && q4.b.compte.pouf === q4.a.compte.pouf + 4 && q4.c.voix === 0 && !s4.errors.length, '4 joueurs pètent en même temps : 4 pets à la fois, sans erreur', q4);
  await s4.browser.close();
});
