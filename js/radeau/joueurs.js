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

/** Distance du centre où se tiennent les joueurs (config.joueurs.place) : un seul réglage pour la physique et le dessin. */
const rayonPlace = (cfg) => cfg.joueurs.place;

/**
 * Où se tient un personnage (repère du radeau) : debout sur le dessus du boudin, à l'angle donné.
 * → { x, y, z } (ses pieds, c'est aussi là que s'applique la poussée) et { dx, dz } (vers l'extérieur : sens du nuage).
 */
export function placeSurBord(angle, cfg, o = {}) {
  const r = rayonPlace(cfg), dx = Math.sin(angle), dz = Math.cos(angle);
  o.x = dx * r; o.y = cfg.radeau.rayonBoudin; o.z = dz * r; o.dx = dx; o.dz = dz;
  return o;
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
  if (cache.m === m && cache.angles && cache.angles.length === joueurs.length) { // rien n'a bougé : rien à refaire (sans allocation)
    let pareil = true;
    for (let i = 0; i < joueurs.length && pareil; i++) pareil = Math.abs(ecart(joueurs[i].angle - cache.angles[i])) < 0.01;
    if (pareil) return;
  }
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
 * Le pet pousse le radeau : force continue (config.pets.force × config.pets.puissance) appliquée à la place du joueur, dans la direction où il
 * regarde : vers le centre, car le radeau est rond.
 * À appeler à chaque pas de physique, après la flottaison (qui remet les forces à zéro).
 */
const PLACE = {}, POINT = { x: 0, y: 0, z: 0 }, FORCE = { x: 0, y: 0, z: 0 }; // réutilisés (aucune allocation, SPEC.md §44)
/** Vecteur (x, y, z) du repère du radeau → monde (rotation par le quaternion q), écrit dans o. */
function tourne(q, x, y, z, o) {
  const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z;
  o.x = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y; o.y = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z; o.z = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x;
  return o;
}
export function pousser(corps, cfg, angle) {
  const p = placeSurBord(angle, cfg, PLACE), q = corps.rotation(), t = corps.translation(), f = cfg.pets.force * cfg.pets.puissance;
  tourne(q, p.x, p.y, p.z, POINT); POINT.x += t.x; POINT.y += t.y; POINT.z += t.z;
  tourne(q, -p.dx, 0, -p.dz, FORCE); FORCE.x *= f; FORCE.y *= f; FORCE.z *= f;
  corps.addForceAtPoint(FORCE, POINT, true);
}

// ---------------------------------------------------------------------------------------------------
// Dessin (THREE passé en paramètre).

/**
 * Où se dessine un hippo (repère du radeau), tourné vers le centre (SPEC.md §20 et §23) : sur le rebord extérieur, les pieds
 * posés sur le bord extérieur du tube turquoise (`radeau.forme.tube`, `personnages.piedsBord`) ; il se penche vers le centre
 * et pose ses mains sur le boudin. Son poids et sa poussée restent à `joueurs.place` (physique).
 * → { x, y, z } (les pieds) et { dx, dz } (vers l'extérieur).
 */
export function placeDessin(angle, cfg, o = {}) {
  const t = cfg.radeau.forme.tube, r = t.exterieur - cfg.personnages.piedsBord, dx = Math.sin(angle), dz = Math.cos(angle);
  o.x = dx * r; o.y = t.haut; o.z = dz * r; o.dx = dx; o.dz = dz;
  return o;
}

/** Une boule « carrée » (cube aux bords très arrondis) : sphère déformée en superellipsoïde (museaux). */
function geoCarree(THREE, n = 4) {
  const g = new THREE.SphereGeometry(1, 20, 16), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const f = (v) => Math.sign(v) * Math.abs(v) ** (2 / n);
    p.setXYZ(i, f(p.getX(i)), f(p.getY(i)), f(p.getZ(i)));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Un hippo (SPEC.md §18 à §20), en formes simples : corps trapu en poire, tête sans cou, gros museau carré, narines, 2 dents,
 * yeux, oreilles, trait rouge foncé et nombril sur le ventre, jambes courtes, bras longs et fins dont les mains sont posées
 * sur le boudin, et les fesses, rondes, vers l'extérieur : elles sont la jauge (normales → teinte intermédiaire → rouge),
 * plus fort au milieu de chaque fesse et fondu dans la couleur du corps sur les bords (clip, image 3).
 * `hippo` = une entrée de config.personnages.hippos. Repère : pieds en (0, 0, 0), regard vers +z.
 * → { groupe, fesses (point de départ du jet, repère du hippo), rougir(0…1), couleurFesses(), liberer() }
 */
export function creerPersonnage(THREE, cfg, hippo) {
  const P = cfg.personnages, racine = new THREE.Group(), g = new THREE.Group(), corpsG = new THREE.Group();
  const haut = new THREE.Group(), tete = new THREE.Group();
  const mats = [], geos = [];
  const mat = (c) => { const m = new THREE.MeshLambertMaterial({ color: c }); mats.push(m); return m; };
  const geo = (x) => { geos.push(x); return x; };
  const corps = new THREE.Color(hippo.corps);
  const K = cfg.couleurs;
  const peau = mat(corps), fonce = mat(corps.clone().multiplyScalar(0.58)), blanc = mat(K.yeux.blanc), noir = mat(K.yeux.pupille);
  const trait = mat(K.traitVentre);
  const sph = geo(new THREE.SphereGeometry(1, 18, 14)), petite = geo(new THREE.SphereGeometry(1, 10, 8)), carree = geo(geoCarree(THREE));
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
  const L = 1.05 * (hippo.large || 1); // massifs : un hippo fait environ un tiers de la largeur du radeau (clip, image 1) ; le gris un peu plus large
  racine.add(g); g.add(corpsG);
  corpsG.rotation.x = (P.pencheCorps * Math.PI) / 180; // tout le corps penché vers le centre, depuis les pieds

  // --- Jambes courtes et écartées, gros pieds. Chaque jambe tourne autour de sa hanche (pas chassés en glissant). ---
  const jambes = [-1, 1].map((s) => {
    const jg = new THREE.Group(), hx = s * 0.22 * L, hy = 0.42, hz = -0.02; // hanche
    jg.position.set(hx, hy, hz); corpsG.add(jg);
    membre(jg, 0.12, peau, new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.3 * L - hx, 0.1 - hy, 0.03 - hz));
    boule(jg, 0.15, peau, s * 0.3 * L - hx, 0.06 - hy, 0.07 - hz, 1.0, 0.48, 1.35);
    if (hippo.orteils) for (const k of [-1, 0, 1]) boule(jg, 0.042, mat(hippo.orteils), s * 0.3 * L - hx + k * 0.065, 0.05 - hy, 0.25 - hz, 1, 0.8, 1, petite);
    return jg;
  });
  // --- Les fesses : deux grosses boules rondes en bas du dos. Couleur par sommet : la jauge au milieu de chaque fesse,
  // la couleur du corps sur les bords (fondu). ---
  const fessesGeo = geo(new THREE.SphereGeometry(1, 20, 16)), nrm = fessesGeo.attributes.normal;
  const poids = new Float32Array(nrm.count), vers = new THREE.Vector3(0, -0.15, -1).normalize();
  for (let i = 0; i < nrm.count; i++) {
    const d = nrm.getX(i) * vers.x + nrm.getY(i) * vers.y + nrm.getZ(i) * vers.z, t = Math.max(0, Math.min(1, (d + 0.15) / 0.8));
    poids[i] = t * t * (3 - 2 * t);
  }
  fessesGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nrm.count * 3), 3));
  const fessesMat = new THREE.MeshLambertMaterial({ color: '#ffffff', vertexColors: true }); mats.push(fessesMat);
  for (const s of [-1, 1]) boule(corpsG, 0.3 * L, fessesMat, s * 0.2 * L, 0.56, -0.24 * L, 1, 0.95, 0.9, fessesGeo); // 2 gros lobes, qui dépassent

  // --- Haut du corps (pivot aux hanches, se penche encore un peu) ---
  haut.position.set(0, 0.4, 0);
  haut.rotation.x = (P.penche * Math.PI) / 180;
  corpsG.add(haut);
  const y0 = -0.34; // repère du haut : hanches en 0
  const profil = [[0, 0.2], [0.3, 0.22], [0.45, 0.34], [0.5, 0.5], [0.49, 0.67], [0.45, 0.85], [0.39, 1.01], [0.31, 1.14], [0.18, 1.24], [0, 1.28]];
  const courbe = new THREE.SplineCurve(profil.map(([r, y]) => new THREE.Vector2(r, y)));
  const tronc = new THREE.Mesh(geo(new THREE.LatheGeometry(courbe.getPoints(24), 28)), peau);
  const prof = 0.86;
  tronc.position.y = y0; tronc.scale.set(L, 1, prof); haut.add(tronc);
  const rayonA = (y) => {
    for (let k = 1; k < profil.length; k++) if (y <= profil[k][1]) { const [r0, a] = profil[k - 1], [r1, b] = profil[k]; return r0 + ((r1 - r0) * (y - a)) / (b - a); }
    return 0;
  };
  const yt = 0.66, rt = rayonA(yt) + 0.004, pts = [];
  for (let u = -0.62; u <= 0.621; u += 0.124) pts.push(new THREE.Vector3(Math.sin(u) * rt * L, y0 + yt - 0.035 * (u / 0.62) ** 2, Math.cos(u) * rt * prof));
  haut.add(new THREE.Mesh(geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.014, 4)), trait));
  const yn = 0.44; boule(haut, 0.022, trait, 0.05, y0 + yn, (rayonA(yn) + 0.002) * prof, 1, 1, 0.5, petite);
  const epaules = [-1, 1].map((s) => { const e = new THREE.Vector3(s * 0.4 * L, y0 + 1.04, 0.02); boule(haut, 0.1, peau, e.x, e.y, e.z); return e; });

  // --- Tête (sans cou), gros museau carré (écran titre, clip image 3) ---
  tete.position.set(0, y0 + 1.34, 0.13);
  haut.add(tete);
  boule(tete, 0.33, peau, 0, 0.06, -0.03, 1.06, 0.92, 1.0); // crâne
  const longMuseau = hippo.museau === 'long';
  let levre, avant;
  if (longMuseau) {
    // Orange : long museau carré qui finit par un gros bout rose saumon, avec ses 2 narines.
    boule(tete, 0.29, peau, 0, -0.06, 0.38, 1.0, 0.82, 1.3, carree);
    const nez = mat(hippo.nez);
    boule(tete, 0.22, nez, 0, -0.04, 0.72, 1.08, 0.92, 0.42, carree);
    const narine = mat(new THREE.Color(hippo.nez).multiplyScalar(0.62));
    for (const s of [-1, 1]) boule(tete, 0.036, narine, s * 0.09, 0.0, 0.81, 1, 1.2, 0.5, petite);
    levre = -0.06 - 0.29 * 0.82 + 0.02; avant = 0.66; // sous le bout du museau
  } else {
    // Vert, bleu, gris : gros museau carré, plat devant ; 2 narines sur le dessus, vers l'avant.
    const sx = hippo.museau === 'carre' ? 1.3 : 1.2;
    boule(tete, 0.33, peau, 0, -0.08, 0.3, sx, 0.84, 0.95, carree);
    for (const s of [-1, 1]) boule(tete, 0.05, fonce, s * 0.12, 0.17, 0.52, 1, 0.65, 0.9, petite);
    levre = -0.08 - 0.33 * 0.84 + 0.02; avant = 0.55; // sous le bord avant du museau
  }
  const grandes = hippo.dents === 'grandes', ecartDents = hippo.nom === 'bleu' ? 0.11 : grandes ? 0.08 : 0.06;
  const hDent = hippo.nom === 'gris' ? 0.16 : grandes ? 0.12 : 0.085; // gris : longues dents, comme des défenses
  if (hippo.bouche === 'ouverte') {
    const o = boule(tete, 0.2, mat(K.bouche), 0.02, levre - 0.1, avant - 0.1, 1.3, 0.42, 0.5);
    o.rotation.z = 0.16;
  } else {
    boite(tete, mat(corps.clone().multiplyScalar(0.45)), 0, levre - hDent + 0.005, avant - 0.06, longMuseau ? 0.28 : 0.38, 0.016, 0.02, longMuseau ? 0.1 : 0);
  }
  for (const s of [-1, 1]) boite(tete, blanc, s * ecartDents, levre - hDent / 2 + 0.02, avant - 0.03, grandes ? 0.1 : 0.075, hDent, 0.035, hippo.bouche === 'ouverte' ? 0.16 : 0);
  // Yeux.
  const oeil = (x, y, z, r, rp) => { boule(tete, r, blanc, x, y, z); boule(tete, rp, noir, x * 1.02, y + r * 0.05, z + r * 0.78, 1, 1, 0.55, petite); };
  if (hippo.yeux === 'enormes') for (const s of [-1, 1]) oeil(s * 0.13, 0.32, 0.1, 0.15, 0.085);
  else if (hippo.yeux === 'cote') for (const s of [-1, 1]) oeil(s * 0.26, 0.16, 0.12, 0.06, 0.035);
  else for (const s of [-1, 1]) oeil(s * 0.12, 0.27, 0.16, 0.075, 0.042);
  if (hippo.sourcils) for (const s of [-1, 1]) boite(tete, noir, s * 0.13, 0.37, 0.19, 0.13, hippo.nom === 'orange' ? 0.04 : 0.022, 0.03, s * -0.28);
  // Oreilles.
  for (const s of [-1, 1]) {
    if (hippo.oreilles === 'pointues') {
      const c = new THREE.Mesh(geo(new THREE.ConeGeometry(0.06, 0.17, 8)), hippo.nom === 'orange' ? peau : fonce);
      c.position.set(s * 0.18, 0.39, -0.08); c.rotation.z = s * -0.3; tete.add(c);
    } else if (hippo.oreilles === 'rondes') boule(tete, 0.075, fonce, s * 0.2, 0.33, -0.07, 1, 1.15, 0.6);
    else boule(tete, 0.06, fonce, s * 0.27, 0.27, -0.1, 1, 1.1, 0.6);
  }

  // Taille : on ramène la hauteur (oreilles comprises, sans les bras) à config.personnages.taille.
  racine.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g);
  const echelle = P.taille / box.max.y;
  g.scale.setScalar(echelle);
  racine.updateMatrixWorld(true);

  // --- Bras longs et fins, mains posées sur le dessus du boudin (clip : images 1, 2, 3). Construits dans le repère du
  // hippo (en mètres), de l'épaule jusqu'à la main. ---
  const pieds = placeDessin(0, cfg), B = cfg.radeau.forme.boudin; // boudin pêche dessiné (creerRadeauVisuel)
  const d = Math.abs(P.mains.rayon - B.axe);
  const yBoudin = (d < B.rayon ? B.hauteur + Math.sqrt(B.rayon * B.rayon - d * d) : cfg.radeau.forme.plancher.haut) - pieds.y; // surface sous la main
  const devant = Math.hypot(pieds.x, pieds.z) - P.mains.rayon; // de ses pieds jusqu'aux mains, vers le centre
  for (const [k, s] of [[0, -1], [1, 1]]) {
    const epaule = haut.localToWorld(epaules[k].clone()); // repère de la racine (encore sans position ni rotation)
    const main = new THREE.Vector3(s * P.mains.ecart, yBoudin + 0.03, devant);
    const coude = epaule.clone().lerp(main, 0.5).add(new THREE.Vector3(s * 0.09, 0.04, 0)); // coude un peu écarté
    membre(racine, 0.05, peau, epaule, coude);
    membre(racine, 0.045, peau, coude, main);
    boule(racine, 0.075, peau, main.x, main.y, main.z + 0.02, 1.0, 0.55, 1.2); // main à plat sur le boudin
  }
  // Point de départ du jet : juste sous les fesses (repère de la racine).
  const fesses = corpsG.localToWorld(new THREE.Vector3(0, 0.4, -0.52 * L)).clone();

  // Jauge : couleur normale → teinte intermédiaire relevée sur la vidéo (fessesMilieu) → rouge (pets.rougeFesses), au milieu
  // de chaque fesse ; les bords gardent la couleur du corps (fondu).
  const normal = corps.clone(), milieu = new THREE.Color(hippo.fessesMilieu), rouge = new THREE.Color(cfg.pets.rougeFesses);
  const actuelle = new THREE.Color(), tmp = new THREE.Color(), cols = fessesGeo.attributes.color;
  let dernier = -1;
  function rougir(k) {
    const t = Math.max(0, Math.min(1, k)), m = P.milieuFesses;
    if (t === dernier) return;
    dernier = t;
    if (t <= m) actuelle.lerpColors(normal, milieu, t / m); else actuelle.lerpColors(milieu, rouge, (t - m) / (1 - m));
    for (let i = 0; i < poids.length; i++) { tmp.lerpColors(normal, actuelle, poids[i]); cols.setXYZ(i, tmp.r, tmp.g, tmp.b); }
    cols.needsUpdate = true;
  }
  rougir(0);
  return {
    groupe: racine,
    fesses,
    rougir,
    /**
     * Pas chassés (en glissant de côté) : phase du pas (radians), écart des jambes (radians, 0 = immobile), sens du
     * déplacement dans le repère du hippo (+1 vers sa gauche, -1 vers sa droite). La jambe de devant s'écarte, l'autre suit.
     */
    jambes(phase, ecart, sens) {
      const a = Math.max(0, Math.sin(phase)), b = Math.max(0, -Math.sin(phase));
      jambes[sens > 0 ? 1 : 0].rotation.z = sens * ecart * a;        // jambe de devant : s'écarte vers où il va
      jambes[sens > 0 ? 0 : 1].rotation.z = sens * ecart * b * 0.6;  // jambe de derrière : se rapproche
      jambes[sens > 0 ? 1 : 0].rotation.x = -ecart * 0.5 * a;        // en se levant un peu
      jambes[sens > 0 ? 0 : 1].rotation.x = -ecart * 0.5 * b;
    },
    jambesAngles: () => jambes.map((j) => j.rotation.z),
    /** Couleur des fesses au milieu (là où la jauge se voit le mieux). */
    couleurFesses: () => actuelle,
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
outgoingLight = mix(outgoingLight, diffuseColor.rgb, ${n.plat.toFixed(3)});
outgoingLight = mix(outgoingLight, uBord, bord * ${B.clair.toFixed(3)});
${transparent ? `diffuseColor.a *= ${n.coeur.toFixed(3)} * (1.0 - bord * ${B.transparence.toFixed(3)});` : ''}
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
  let prochaine = 0, temps = 0;
  const restes = new Map(); // fraction de boule à lâcher, par point de départ (un par joueur)
  const phases = new Map(); // ondulation de chaque jet (un par joueur)
  return {
    /** Lâche des boules depuis `point` (monde), vers `dir` (monde, horizontale), pendant dt secondes de pet. */
    lacher(point, dir, vRadeau, dt, cle = 0) {
      let reste = (restes.get(cle) || 0) + dt * n.parSeconde;
      if (!phases.has(cle)) phases.set(cle, Math.random() * 7);
      const ond = Math.sin((temps * 2 * Math.PI) / n.ondulePeriode + phases.get(cle)) * n.ondule; // le jet ondule de côté
      while (reste >= 1) {
        reste -= 1;
        const b = bulles[prochaine]; prochaine = (prochaine + 1) % max; // la plus vieille boule est réutilisée
        b.p.copy(point).add(s.set((Math.random() - 0.5) * 0.12, (Math.random() - 0.5) * 0.1, (Math.random() - 0.5) * 0.12));
        b.dx = dir.x; b.dz = dir.z;
        b.va = n.vitesse * (0.85 + Math.random() * 0.3);
        b.vs = (Math.random() * 2 - 1) * n.etalement + ond;
        b.vr.set(vRadeau.x, 0, vRadeau.z);
        b.vy = 0.2 + Math.random() * 0.25;
        b.vie = 0; b.duree = n.duree * (0.85 + Math.random() * 0.3);
        b.taille = n.taille[0] + Math.random() * (n.taille[1] - n.taille[0]);
      }
      restes.set(cle, reste);
    },
    /** Fait vivre les boules. */
    maj(dt, eau) {
      temps += dt;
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
