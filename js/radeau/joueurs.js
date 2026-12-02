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
 * Personnage PROVISOIRE en formes simples (SPEC §17 : pas d'animaux avant l'étape du design) : un corps, une tête, deux
 * yeux qui montrent où il regarde (le pet pousse dans ce sens) et les fesses, qui rougissent. Une couleur par joueur.
 * Repère du personnage : pieds en (0, 0, 0), regard vers +z. Ses fesses ont leur propre matière.
 * → { groupe, fesses (point de départ du nuage, repère du personnage), rougir(0…1), couleurFesses(), liberer() }
 */
export function creerPersonnage(THREE, cfg, couleur = '#86b030') {
  const g = new THREE.Group(), mats = [], geos = [];
  const mat = (c) => { const m = new THREE.MeshLambertMaterial({ color: c }); mats.push(m); return m; };
  const peau = mat(couleur), blanc = mat('#ffffff'), noir = mat('#2a2230'), fessesMat = mat(couleur);
  const boule = (r, m, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) => {
    const geo = new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)); geos.push(geo);
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o;
  };
  boule(0.45, peau, 0, 0.62, 0, 1, 1.2, 0.9, 18);  // corps
  boule(0.3, peau, 0, 1.3, 0.04);                   // tête
  for (const s of [-1, 1]) {                         // yeux : il regarde le centre du radeau
    boule(0.085, blanc, s * 0.12, 1.36, 0.27);
    boule(0.045, noir, s * 0.12, 1.37, 0.34, 1, 1, 0.6, 8);
  }
  for (const s of [-1, 1]) boule(0.25, fessesMat, s * 0.16, 0.42, -0.3, 1, 1, 0.9); // les fesses
  const normal = new THREE.Color(couleur), rouge = new THREE.Color(cfg.pets.rougeFesses);
  const hslA = normal.getHSL({}), hslB = rouge.getHSL({});
  const dh = ((hslB.h - hslA.h + 1.5) % 1) - 0.5; // chemin le plus court sur la roue des couleurs (vert → orange → rouge)
  // Pour une couleur bleue (bleu canard…), ce chemin passerait par le bleu puis le violet : les fesses ne « rougiraient »
  // pas. On mélange alors directement la couleur et le rouge (le rouge monte, le bleu descend).
  const melange = hslA.h > 0.45 && hslA.h < 0.8;
  return {
    groupe: g,
    fesses: new THREE.Vector3(0, 0.42, -0.5),
    /** 0 = couleur normale, 1 = entièrement rouges. */
    rougir(k) {
      const t = Math.max(0, Math.min(1, k));
      if (melange) fessesMat.color.copy(normal).lerp(rouge, t);
      else fessesMat.color.setHSL((hslA.h + dh * t + 1) % 1, hslA.s + (hslB.s - hslA.s) * t, hslA.l + (hslB.l - hslA.l) * t);
    },
    couleurFesses: () => fessesMat.color,
    liberer() { geos.forEach((x) => x.dispose()); mats.forEach((x) => x.dispose()); },
  };
}

/**
 * Le nuage des pets : des boules vert fluo qui partent vers l'extérieur du radeau, ralentissent, se posent sur
 * l'eau et s'effacent (SPEC §4.1). Un seul dessin pour toutes les boules (InstancedMesh) : léger pour les vieilles télés.
 * → { lacher(point, direction, vitesseRadeau, dt), maj(dt, eau), actives(), liberer() }
 */
export function creerNuages(THREE, cfg, scene) {
  const n = cfg.pets.nuage;
  const geo = new THREE.IcosahedronGeometry(1, 1), mat = new THREE.MeshLambertMaterial({ color: '#ffffff' });
  const inst = new THREE.InstancedMesh(geo, mat, n.max);
  inst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  inst.frustumCulled = false;
  const couleurs = n.couleurs.map((c) => new THREE.Color(c));
  const bulles = Array.from({ length: n.max }, () => ({ vie: 1, duree: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), taille: 0.3 })); // vie ≥ durée : éteinte
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < n.max; i++) { inst.setMatrixAt(i, zero); inst.setColorAt(i, couleurs[i % couleurs.length]); }
  scene.add(inst);
  let prochaine = 0, reste = 0;
  return {
    /** Lâche des boules depuis `point` (monde), vers `dir` (monde, horizontale), pendant dt secondes de pet. */
    lacher(point, dir, vRadeau, dt) {
      reste += dt * n.parSeconde;
      while (reste >= 1) {
        reste -= 1;
        const b = bulles[prochaine]; prochaine = (prochaine + 1) % n.max;
        const v = n.vitesse * (0.8 + Math.random() * 0.4), cote = (Math.random() - 0.5) * 1.2;
        // Le nuage naît un peu derrière les fesses (sinon il les cache : c'est là que se voit la jauge).
        b.p.copy(point).addScaledVector(dir, 0.35).add(s.set((Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.15, (Math.random() - 0.5) * 0.15));
        b.v.set(dir.x * v - dir.z * cote + vRadeau.x, 0.25 + Math.random() * 0.3, dir.z * v + dir.x * cote + vRadeau.z);
        b.vie = 0; b.duree = n.duree * (0.8 + Math.random() * 0.4); b.taille = 0.28 + Math.random() * 0.16;
      }
    },
    /** Fait vivre les boules : elles ralentissent, grossissent, se posent sur l'eau, puis rapetissent et disparaissent. */
    maj(dt, eau) {
      const frein = Math.exp(-2.2 * dt);
      for (let i = 0; i < bulles.length; i++) {
        const b = bulles[i];
        if (b.vie >= b.duree) continue;
        b.vie += dt;
        if (b.vie >= b.duree) { inst.setMatrixAt(i, zero); continue; }
        b.v.x *= frein; b.v.z *= frein;
        const sol = eau(b.p.x, b.p.z) + b.taille * 0.5;
        b.v.y += ((sol - b.p.y) * 4 - b.v.y) * Math.min(1, dt * 3);
        b.p.addScaledVector(b.v, dt);
        const k = b.vie / b.duree, gros = Math.min(1, 0.35 + k * 2.2) * (k > 0.75 ? (1 - k) / 0.25 : 1);
        m.compose(b.p, q, s.setScalar(b.taille * 1.6 * gros));
        inst.setMatrixAt(i, m);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
    actives: () => bulles.filter((b) => b.vie < b.duree).length,
    liberer() { scene.remove(inst); geo.dispose(); mat.dispose(); inst.dispose(); },
  };
}
