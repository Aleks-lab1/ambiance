// Jeu du radeau : les joueurs (règles validées : SPEC.md §15 à §17 ; 1 à 4 joueurs sur le même radeau).
// - Chaque personnage est au bord du radeau, tourné vers le centre (SPEC §4.2). Il ne marche pas : il GLISSE le long du
//   bord avec le joystick (gauche / droite), et peut se placer à n'importe quel angle.
// - Un seul gros bouton : péter. Tant qu'il est maintenu, le pet pousse le radeau en continu depuis la place du joueur,
//   dans la direction où il regarde : vers le centre (radeau rond) ; le nuage part vers l'extérieur.
// - Pas de jauge à l'écran : ce sont ses fesses qui rougissent. Entièrement rouges = il ne peut plus péter jusqu'à ce
//   qu'elles aient retrouvé leur couleur normale (récupération plus rapide que la vidange).
// Les chiffres (vitesse de glisse, force, durées) sont dans config.js, marqués PROVISOIRE.

const TOUR = Math.PI * 2;
const ecart = (a) => ((a + Math.PI) % TOUR + TOUR) % TOUR - Math.PI; // angle ramené entre -π et π

/** Joueurs de départ : n personnages répartis autour du bord. Angle 0 = l'avant du radeau, π = l'arrière. */
export function creerJoueurs(n, cfg) {
  const k = Math.max(1, Math.min(cfg.joueurs.max, n));
  return Array.from({ length: k }, (_, i) => ({ id: i, angle: Math.PI + (i * TOUR) / k, rouge: 0, bloque: false, pete: false, attend: false }));
}

/** Distance du centre où se tiennent les joueurs : sur le dessus du boudin (au-dessus de son axe). */
const rayonPlace = (cfg) => cfg.radeau.rayon - cfg.radeau.rayonBoudin;

/**
 * Où se tient un personnage (repère du radeau) : debout sur le dessus du boudin, à l'angle donné.
 * → { x, y, z } (ses pieds, c'est aussi là que s'applique la poussée) et { dx, dz } (vers l'extérieur : sens du nuage).
 */
export function placeSurBord(angle, cfg) {
  const r = rayonPlace(cfg), dx = Math.sin(angle), dz = Math.cos(angle);
  return { x: dx * r, y: cfg.radeau.rayonBoudin, z: dz * r, dx, dz };
}

/**
 * Un pas de temps pour un joueur. commande = { x (joystick gauche/droite, -1…1), pete (bouton maintenu) } ; autres = tous
 * les joueurs (pour config.joueurs.seTraversent = false).
 * Joystick à droite = il glisse vers SA droite le long du bord (il regarde le centre du radeau) ; il peut s'arrêter à
 * n'importe quel angle. Ses fesses rougissent s'il pète, récupèrent sinon. → true s'il pète vraiment.
 */
export function majJoueur(j, dt, cfg, commande, autres = []) {
  const r = rayonPlace(cfg), x = Math.max(-1, Math.min(1, commande.x || 0));
  if (Math.abs(x) > cfg.joueurs.zoneMorte) {
    const nouvel = ecart(j.angle + ((cfg.joueurs.vitesseGlisse * x) / r) * dt);
    // PROVISOIRE (config.joueurs.seTraversent) : par défaut les joueurs se traversent ; sinon un voisin trop près l'arrête.
    const bloque = !cfg.joueurs.seTraversent && autres.some((o) => o !== j && Math.abs(ecart(o.angle - nouvel)) < cfg.joueurs.largeur / r
      && Math.sign(ecart(o.angle - j.angle)) === Math.sign(x));
    if (!bloque) j.angle = nouvel;
  }
  const p = cfg.pets;
  if (!commande.pete) j.attend = false; // bouton relâché : il pourra repéter
  j.pete = !!commande.pete && !j.bloque && !j.attend;
  if (j.pete) {
    j.rouge = Math.min(1, j.rouge + dt / p.dureeVidange);
    if (j.rouge >= 1) { j.bloque = true; j.pete = false; }
  } else {
    j.rouge = Math.max(0, j.rouge - dt / p.dureeRecuperation);
    if (j.rouge <= 0 && j.bloque) { j.bloque = false; if (!p.repartSiMaintenu && commande.pete) j.attend = true; }
  }
  return j.pete;
}

/**
 * Poids des joueurs (config.joueurs.masse, PROVISOIRE) : leur masse s'ajoute à celle du radeau, chacun à sa place sur le bord.
 * Le centre de gravité se décale vers eux et le radeau devient plus dur à faire tourner (inertie). Pas une force qui
 * appuierait sur le bord : en chute libre, joueurs et radeau tombent ensemble (une force ferait chavirer le radeau en l'air).
 * Rapier ne garde qu'UNE masse ajoutée par corps : on calcule celle de tous les joueurs ensemble (centre de gravité commun,
 * inertie autour de lui et ses axes principaux). Recalculé seulement quand un joueur a bougé ou que la masse a changé
 * (réglage depuis la console) ; cache = { m, angles } déjà posés.
 */
export function peserTous(corps, cfg, joueurs, cache) {
  const m = cfg.joueurs.masse || 0;
  if (cache.m === m && cache.angles && cache.angles.length === joueurs.length && joueurs.every((j, i) => Math.abs(ecart(j.angle - cache.angles[i])) < 0.01)) return;
  cache.m = m; cache.angles = joueurs.map((j) => j.angle);
  if (!m || !joueurs.length) { corps.setAdditionalMassProperties(0, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0, w: 1 }, true); return; }
  const pts = joueurs.map((j) => placeSurBord(j.angle, cfg)), M = m * pts.length;
  const c = { x: pts.reduce((a, p) => a + p.x, 0) / pts.length, y: pts[0].y, z: pts.reduce((a, p) => a + p.z, 0) / pts.length };
  // Inertie autour du centre commun (les joueurs sont tous à la même hauteur : seul le produit x·z est non nul).
  let ixx = 0, iyy = 0, izz = 0, ixz = 0;
  for (const p of pts) { const x = p.x - c.x, z = p.z - c.z; ixx += m * z * z; izz += m * x * x; iyy += m * (x * x + z * z); ixz -= m * x * z; }
  // Axes principaux dans le plan x-z : une rotation d'angle a autour de y.
  const moy = (ixx + izz) / 2, rayon = Math.hypot((ixx - izz) / 2, ixz), l1 = moy + rayon, l2 = moy - rayon;
  const ex = Math.abs(ixz) < 1e-9 ? (ixx >= izz ? 1 : 0) : ixz, ez = Math.abs(ixz) < 1e-9 ? (ixx >= izz ? 0 : 1) : l1 - ixx; // vecteur propre de l1 (en x, z)
  const a = Math.atan2(-ez, ex), eps = 0.01;
  corps.setAdditionalMassProperties(M, c, { x: Math.max(eps, l1), y: Math.max(eps, iyy), z: Math.max(eps, l2) },
    { x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) }, true);
}

/**
 * Le pet pousse le radeau : force continue (config.pets.force) appliquée à la place du joueur, dans la direction où il
 * regarde : vers le centre, car le radeau est rond.
 * À appeler à chaque pas de physique, après la flottaison (qui remet les forces à zéro).
 */
export function pousser(corps, cfg, angle) {
  const p = placeSurBord(angle, cfg), q = corps.rotation(), t = corps.translation(), f = cfg.pets.force;
  const tourne = (x, y, z) => { // vecteur du repère du radeau → monde (rotation par le quaternion q)
    const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
    return { x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y, y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z, z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x };
  };
  const pt = tourne(p.x, p.y, p.z), dir = tourne(-p.dx, 0, -p.dz);
  corps.addForceAtPoint({ x: dir.x * f, y: dir.y * f, z: dir.z * f }, { x: t.x + pt.x, y: t.y + pt.y, z: t.z + pt.z }, true);
}

// ---------------------------------------------------------------------------------------------------
// Dessin (THREE passé en paramètre).

/**
 * Où se dessine un hippo (repère du radeau), tourné vers le centre (SPEC.md §19, réponse A) : debout SUR le boudin, les pieds
 * posés dessus, à la place utilisée par la physique (`placeSurBord`, 1,18 m du centre) ; penché vers le centre, son corps
 * dépasse un peu vers l'extérieur, au-dessus de l'eau. Avec config.personnages.surLeBoudin = false : debout sur le plancher,
 * les talons contre le bord intérieur du boudin (§18).
 */
export function placeDessin(angle, cfg) {
  const { rayon, rayonBoudin } = cfg.radeau, rh = rayonBoudin * 0.55; // boudin du dessus (voir creerRadeauVisuel)
  const dx = Math.sin(angle), dz = Math.cos(angle);
  if (cfg.personnages.surLeBoudin) {
    const r = rayon - rayonBoudin, d = r - (rayon - rh); // même distance que la physique ; d = écart à l'axe du boudin
    const y = rayonBoudin - rh + Math.sqrt(Math.max(0, rh * rh - d * d)); // dessus du boudin à cet endroit
    return { x: dx * r, y, z: dz * r, dx, dz };
  }
  const r = rayon - 2 * rh - 0.12 * (cfg.personnages.taille / 1.4);
  return { x: dx * r, y: 0.07, z: dz * r, dx, dz }; // 0,07 m : le dessus du plancher
}

/**
 * Un hippo (SPEC.md §18), en formes simples : corps trapu en poire, tête sans cou avec un gros museau, narines, 2 dents,
 * yeux, oreilles, trait rouge foncé et nombril sur le ventre, bras écartés vers le plancher, jambes courtes et écartées,
 * et les fesses, rondes, qui dépassent vers l'arrière : elles sont la jauge (normales → teinte intermédiaire → rouge).
 * `hippo` = une entrée de config.personnages.hippos. Repère : pieds en (0, 0, 0), regard vers +z, haut du corps penché.
 * → { groupe, rougir(0…1), couleurFesses(), liberer() }
 */
export function creerPersonnage(THREE, cfg, hippo) {
  const P = cfg.personnages, g = new THREE.Group(), haut = new THREE.Group(), tete = new THREE.Group();
  const mats = [], geos = [];
  const mat = (c) => { const m = new THREE.MeshLambertMaterial({ color: c }); mats.push(m); return m; };
  const geo = (x) => { geos.push(x); return x; };
  const corps = new THREE.Color(hippo.corps);
  const peau = mat(corps), fonce = mat(corps.clone().multiplyScalar(0.58)), blanc = mat('#ffffff'), noir = mat('#1c1820');
  const trait = mat(P.traitVentre), fessesMat = mat(corps);
  const sph = geo(new THREE.SphereGeometry(1, 18, 14)), petite = geo(new THREE.SphereGeometry(1, 10, 8));
  const boule = (parent, r, m, x, y, z, sx = 1, sy = 1, sz = 1, g2 = sph) => {
    const o = new THREE.Mesh(g2, m); o.position.set(x, y, z); o.scale.set(r * sx, r * sy, r * sz); parent.add(o); return o;
  };
  const boite = (parent, m, x, y, z, w, h, d, rz = 0) => {
    const o = new THREE.Mesh(geo(new THREE.BoxGeometry(w, h, d)), m); o.position.set(x, y, z); o.rotation.z = rz; parent.add(o); return o;
  };
  /** Membre (bras, jambe) : une capsule d'un point à l'autre. */
  const membre = (parent, r, m, a, b) => {
    const d = new THREE.Vector3().subVectors(b, a), o = new THREE.Mesh(geo(new THREE.CapsuleGeometry(r, Math.max(0.01, d.length()), 4, 10)), m);
    o.position.copy(a).addScaledVector(d, 0.5);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    parent.add(o); return o;
  };
  const L = 0.8 * (hippo.large || 1); // corps environ deux fois plus haut que large (images de partie) ; le gris un peu plus large

  // --- Bas du corps (ne se penche pas) : jambes courtes et écartées, gros pieds, fesses. ---
  for (const s of [-1, 1]) {
    membre(g, 0.12, peau, new THREE.Vector3(s * 0.22 * L, 0.42, -0.02), new THREE.Vector3(s * 0.3 * L, 0.1, 0.03));
    boule(g, 0.15, peau, s * 0.3 * L, 0.06, 0.07, 1.0, 0.48, 1.35);                 // pied
    if (hippo.orteils) for (const k of [-1, 0, 1]) boule(g, 0.042, mat(hippo.orteils), s * 0.3 * L + k * 0.065, 0.05, 0.25, 1, 0.8, 1, petite);
  }
  // Les fesses : deux grosses boules rondes en bas du dos, un peu au-dessus des talons (elles dépassent vers le boudin).
  for (const s of [-1, 1]) boule(g, 0.25, fessesMat, s * 0.18 * L, 0.56, -0.15, 1, 0.95, 0.92);

  // --- Haut du corps (penché en avant, pivot aux hanches) ---
  haut.position.set(0, 0.4, 0);
  haut.rotation.x = (P.penche * Math.PI) / 180;
  g.add(haut);
  const y0 = -0.34; // repère du haut : hanches en 0
  // Le corps : une seule forme lisse en poire (large en bas, épaules rondes), tournée autour de l'axe vertical.
  const profil = [[0, 0.2], [0.3, 0.22], [0.45, 0.34], [0.5, 0.5], [0.49, 0.67], [0.45, 0.85], [0.39, 1.01], [0.31, 1.14], [0.18, 1.24], [0, 1.28]];
  const courbe = new THREE.SplineCurve(profil.map(([r, y]) => new THREE.Vector2(r, y)));
  const tronc = new THREE.Mesh(geo(new THREE.LatheGeometry(courbe.getPoints(24), 28)), peau);
  const prof = 0.86; // le corps est un peu moins épais que large
  tronc.position.y = y0; tronc.scale.set(L, 1, prof); haut.add(tronc);
  const rayonA = (y) => { // rayon du corps à la hauteur y (repère du corps, avant mise à l'échelle)
    for (let k = 1; k < profil.length; k++) if (y <= profil[k][1]) { const [r0, a] = profil[k - 1], [r1, b] = profil[k]; return r0 + ((r1 - r0) * (y - a)) / (b - a); }
    return 0;
  };
  // Trait courbe rouge foncé sous la poitrine (collé au ventre), et le nombril.
  const yt = 0.66, rt = rayonA(yt) + 0.004, pts = [];
  for (let u = -0.62; u <= 0.621; u += 0.124) pts.push(new THREE.Vector3(Math.sin(u) * rt * L, y0 + yt - 0.035 * (u / 0.62) ** 2, Math.cos(u) * rt * prof));
  haut.add(new THREE.Mesh(geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.014, 4)), trait));
  const yn = 0.44; boule(haut, 0.022, trait, 0.05, y0 + yn, (rayonA(yn) + 0.002) * prof, 1, 1, 0.5, petite);
  // Bras : écartés sur les côtés (on les voit de dos), vers le bas et un peu vers l'avant, comme sur les images de partie.
  for (const s of [-1, 1]) {
    const epaule = new THREE.Vector3(s * 0.4 * L, y0 + 1.04, 0.02), main = new THREE.Vector3(s * 0.8 * L, y0 + 0.55, 0.2);
    membre(haut, 0.1, peau, epaule, main);
    boule(haut, 0.11, peau, main.x, main.y - 0.04, main.z + 0.02, 1.0, 0.75, 1.15);
  }

  // --- Tête (sans cou, posée devant le haut du corps) ---
  tete.position.set(0, y0 + 1.34, 0.13);
  haut.add(tete);
  boule(tete, 0.33, peau, 0, 0.06, -0.03, 1.06, 0.92, 1.0); // crâne
  const longMuseau = hippo.museau === 'long';
  if (longMuseau) {
    // Orange : long museau qui finit par un gros bout rose saumon, avec ses 2 narines.
    boule(tete, 0.26, peau, 0, -0.05, 0.36, 0.98, 0.85, 1.35);
    const nez = mat(hippo.nez);
    boule(tete, 0.2, nez, 0, -0.04, 0.66, 1.08, 0.98, 0.45);
    const narine = mat(new THREE.Color(hippo.nez).multiplyScalar(0.62));
    for (const s of [-1, 1]) boule(tete, 0.034, narine, s * 0.08, 0.0, 0.745, 1, 1.2, 0.5, petite);
  } else {
    // Vert et gris : museau carré, plat ; bleu : museau plus rond.
    const carre = hippo.museau === 'carre';
    boule(tete, 0.3, peau, 0, -0.07, 0.27, carre ? 1.18 : 1.1, carre ? 0.82 : 0.86, carre ? 0.92 : 0.86);
    for (const s of [-1, 1]) boule(tete, 0.042, fonce, s * 0.1, 0.13, 0.47, 1, 0.7, 0.9, petite); // narines sur le dessus
  }
  // Bouche et dents : 2 dents du haut, carrées, qui dépassent sous le bord avant du museau (la lèvre du haut).
  const levre = longMuseau ? -0.17 : -0.2, avant = longMuseau ? 0.62 : 0.53;
  const grandes = hippo.dents === 'grandes', ecartDents = hippo.nom === 'bleu' ? 0.1 : grandes ? 0.075 : 0.055;
  const hDent = grandes ? 0.12 : 0.08;
  if (hippo.bouche === 'ouverte') {
    // Gris : bouche ouverte de travers sous le museau, intérieur rouge foncé ; les dents pendent dedans, en haut.
    const o = boule(tete, 0.19, mat('#7b3a43'), 0.02, levre - 0.09, avant - 0.08, 1.25, 0.42, 0.5);
    o.rotation.z = 0.16;
  } else {
    // Les autres : une fine bouche sombre juste sous les dents.
    boite(tete, mat(corps.clone().multiplyScalar(0.45)), 0, levre - hDent + 0.005, avant - 0.06, longMuseau ? 0.26 : 0.34, 0.016, 0.02, longMuseau ? 0.1 : 0);
  }
  for (const s of [-1, 1]) boite(tete, blanc, s * ecartDents, levre - hDent / 2 + 0.02, avant - 0.02, grandes ? 0.1 : 0.07, hDent, 0.035, hippo.bouche === 'ouverte' ? 0.16 : 0);
  // Yeux.
  const oeil = (x, y, z, r, rp) => { boule(tete, r, blanc, x, y, z); boule(tete, rp, noir, x * 1.02, y + r * 0.05, z + r * 0.78, 1, 1, 0.55, petite); };
  if (hippo.yeux === 'enormes') for (const s of [-1, 1]) oeil(s * 0.13, 0.32, 0.1, 0.15, 0.085);  // bleu : gros yeux globuleux sur le dessus
  else if (hippo.yeux === 'cote') for (const s of [-1, 1]) oeil(s * 0.26, 0.16, 0.12, 0.06, 0.035); // gris : petits yeux sur le côté
  else for (const s of [-1, 1]) oeil(s * 0.12, 0.27, 0.16, 0.075, 0.042);                         // vert, orange : petits yeux sur le dessus
  if (hippo.sourcils) for (const s of [-1, 1]) boite(tete, noir, s * 0.13, 0.37, 0.19, 0.13, hippo.nom === 'orange' ? 0.04 : 0.022, 0.03, s * -0.28);
  // Oreilles.
  for (const s of [-1, 1]) {
    if (hippo.oreilles === 'pointues') {
      const c = new THREE.Mesh(geo(new THREE.ConeGeometry(0.06, 0.17, 8)), hippo.nom === 'orange' ? peau : fonce);
      c.position.set(s * 0.18, 0.39, -0.08); c.rotation.z = s * -0.3; tete.add(c);
    } else if (hippo.oreilles === 'rondes') boule(tete, 0.075, fonce, s * 0.2, 0.33, -0.07, 1, 1.15, 0.6);
    else boule(tete, 0.06, fonce, s * 0.27, 0.27, -0.1, 1, 1.1, 0.6);
  }

  // Taille : on ramène la hauteur (oreilles comprises) à config.personnages.taille.
  g.updateMatrixWorld(true);
  const h = new THREE.Box3().setFromObject(g).max.y;
  const echelle = P.taille / h;
  const racine = new THREE.Group(); racine.add(g); g.scale.setScalar(echelle);

  // Jauge : couleur normale → teinte intermédiaire relevée sur la vidéo (fessesMilieu) → rouge (pets.rougeFesses).
  const normal = corps.clone(), milieu = new THREE.Color(hippo.fessesMilieu), rouge = new THREE.Color(cfg.pets.rougeFesses);
  return {
    groupe: racine,
    /** 0 = couleur normale, 1 = entièrement rouges. */
    rougir(k) {
      const t = Math.max(0, Math.min(1, k)), m = P.milieuFesses;
      if (t <= m) fessesMat.color.lerpColors(normal, milieu, t / m);
      else fessesMat.color.lerpColors(milieu, rouge, (t - m) / (1 - m));
    },
    couleurFesses: () => fessesMat.color,
    liberer() { geos.forEach((x) => x.dispose()); mats.forEach((x) => x.dispose()); },
  };
}

/**
 * Le nuage des pets (SPEC.md §4.1 et §18) : de longs jets denses de petites boules vert fluo. Chaque boule part vers
 * l'extérieur du radeau, ralentit le long du jet, se pose sur l'eau, grossit, s'écarte peu à peu sur les côtés (le
 * nuage s'élargit), reste longtemps puis s'efface. Un seul dessin pour toutes les boules (InstancedMesh) : léger pour
 * les vieilles télés (et moins de boules en mode allégé).
 * → { lacher(point, direction, vitesseRadeau, dt), maj(dt, eau), actives(), liberer() }
 */
export function creerNuages(THREE, cfg, scene, { lite = false } = {}) {
  const n = cfg.pets.nuage, max = lite ? n.maxLeger : n.max;
  // Boules à 80 faces (20 en mode allégé). Seules les boules vivantes sont dessinées (inst.count).
  const geo = new THREE.IcosahedronGeometry(1, lite ? 0 : 1), mat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  // Bords comme de la fumée : plus clairs, et un peu transparents (sauf en mode allégé si bord.enLeger = false). Le bord d'une
  // boule est là où sa surface ne fait plus face à la caméra ; les boules se superposent, le cœur du jet reste plein.
  const B = n.bord, transparent = !lite || B.enLeger;
  mat.transparent = transparent; mat.depthWrite = !transparent;
  const uBord = { value: new THREE.Color(B.couleur) };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBord = uBord;
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'uniform vec3 uBord;\nvoid main() {')
      .replace('#include <opaque_fragment>', `float bord = pow(clamp(1.0 - abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), ${B.finesse.toFixed(3)});
outgoingLight = mix(outgoingLight, uBord, bord * ${B.clair.toFixed(3)});
${transparent ? `diffuseColor.a *= 1.0 - bord * ${B.transparence.toFixed(3)};` : ''}
#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'nuage-fumee-' + transparent;
  const inst = new THREE.InstancedMesh(geo, mat, max);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  inst.frustumCulled = false;
  const couleurs = n.couleurs.map((c) => new THREE.Color(c));
  // vie ≥ durée : boule éteinte. va = vitesse le long du jet, vs = vitesse sur le côté, (dx, dz) = sens du jet.
  const bulles = Array.from({ length: max }, (_, i) => ({ vie: 1, duree: 1, p: new THREE.Vector3(), vr: new THREE.Vector3(), va: 0, vs: 0, dx: 0, dz: 1, vy: 0, taille: 0.2, c: i % couleurs.length }));
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  for (let i = 0; i < max; i++) inst.setColorAt(i, couleurs[0]);
  inst.count = 0;
  scene.add(inst);
  let prochaine = 0;
  const restes = new Map(); // fraction de boule à lâcher, par point de départ (un par joueur)
  return {
    /** Lâche des boules depuis `point` (monde), vers `dir` (monde, horizontale), pendant dt secondes de pet. */
    lacher(point, dir, vRadeau, dt, cle = 0) {
      let reste = (restes.get(cle) || 0) + dt * n.parSeconde;
      while (reste >= 1) {
        reste -= 1;
        const b = bulles[prochaine]; prochaine = (prochaine + 1) % max; // la plus vieille boule est réutilisée
        b.p.copy(point).add(s.set((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.12));
        b.dx = dir.x; b.dz = dir.z;
        b.va = n.vitesse * (0.85 + Math.random() * 0.3);
        b.vs = (Math.random() * 2 - 1) * n.etalement;
        b.vr.set(vRadeau.x, 0, vRadeau.z);
        b.vy = 0.2 + Math.random() * 0.25;
        b.vie = 0; b.duree = n.duree * (0.85 + Math.random() * 0.3);
        b.taille = n.taille[0] + Math.random() * (n.taille[1] - n.taille[0]);
      }
      restes.set(cle, reste);
    },
    /** Fait vivre les boules. */
    maj(dt, eau) {
      const fj = Math.exp(-n.freinJet * dt), fc = Math.exp(-n.freinCotes * dt);
      let w = 0; // les boules vivantes sont rangées au début : on ne dessine que celles-là
      for (let i = 0; i < max; i++) {
        const b = bulles[i];
        if (b.vie >= b.duree) continue;
        b.vie += dt;
        if (b.vie >= b.duree) continue;
        b.va *= fj; b.vs *= fc; b.vr.multiplyScalar(fj);
        const k = b.vie / b.duree;
        // Grossit vite au début, puis rapetisse à la fin de sa vie.
        const gros = 1 + (n.grossit - 1) * Math.min(1, k * 3.5), fin = k > 0.85 ? (1 - k) / 0.15 : 1, r = b.taille * gros * fin;
        // Elle se pose sur l'eau : son bas touche la surface.
        const sol = eau(b.p.x, b.p.z) + r * 0.55;
        b.vy += ((sol - b.p.y) * 5 - b.vy) * Math.min(1, dt * 4);
        b.p.x += (b.dx * b.va - b.dz * b.vs + b.vr.x) * dt;
        b.p.z += (b.dz * b.va + b.dx * b.vs + b.vr.z) * dt;
        b.p.y += b.vy * dt;
        m.compose(b.p, q, s.set(r, r * 0.85, r));
        inst.setMatrixAt(w, m); inst.setColorAt(w, couleurs[b.c]); w++;
      }
      inst.count = w;
      inst.instanceMatrix.needsUpdate = true;
      if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    },
    actives: () => inst.count,
    liberer() { scene.remove(inst); geo.dispose(); mat.dispose(); inst.dispose(); },
  };
}
