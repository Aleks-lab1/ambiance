// Jeu du radeau : les joueurs (règles validées : SPEC.md §15).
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
  return Array.from({ length: k }, (_, i) => ({ id: i, angle: Math.PI + (i * TOUR) / k, rouge: 0, bloque: false, pete: false, attend: false, poids: null }));
}

/**
 * Où se tient un personnage (repère du radeau) : sur le boudin, à l'angle donné.
 * → { x, y, z } (ses pieds, c'est aussi là que s'applique la poussée) et { dx, dz } (vers l'extérieur : sens du nuage).
 */
export function placeSurBord(angle, cfg) {
  const r = cfg.radeau.rayon - cfg.radeau.rayonBoudin * 0.55, dx = Math.sin(angle), dz = Math.cos(angle);
  return { x: dx * r, y: cfg.radeau.rayonBoudin, z: dz * r, dx, dz };
}

/**
 * Un pas de temps pour un joueur. commande = { x (joystick gauche/droite, -1…1), pete (bouton maintenu) }.
 * Joystick à droite = il glisse vers SA droite le long du bord (il regarde le centre du radeau) ; il peut s'arrêter à
 * n'importe quel angle. Ses fesses rougissent s'il pète, récupèrent sinon. → true s'il pète vraiment.
 */
export function majJoueur(j, dt, cfg, commande) {
  const r = cfg.radeau.rayon - cfg.radeau.rayonBoudin * 0.55, x = Math.max(-1, Math.min(1, commande.x || 0));
  if (Math.abs(x) > cfg.joueurs.zoneMorte) j.angle = ecart(j.angle + ((cfg.joueurs.vitesseGlisse * x) / r) * dt);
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
 * Poids du joueur (config.joueurs.masse, PROVISOIRE, 0 = rien) : sa masse s'ajoute à celle du radeau, à sa place sur le bord
 * (le centre de gravité se décale vers lui, le radeau penche un peu de son côté). Pas une force qui appuierait sur le bord :
 * en chute libre, le joueur et le radeau tombent ensemble (une force ferait chavirer le radeau en l'air).
 * À rappeler quand le joueur a glissé (mise à jour seulement s'il a bougé) ; `j.poids` retient l'angle déjà posé.
 */
export function peser(corps, cfg, j) {
  const m = cfg.joueurs.masse;
  if (!m || (j.poids != null && Math.abs(ecart(j.angle - j.poids)) < 0.01)) return;
  const p = placeSurBord(j.angle, cfg);
  corps.setAdditionalMassProperties(m, { x: p.x, y: p.y, z: p.z }, { x: 0.01, y: 0.01, z: 0.01 }, { x: 0, y: 0, z: 0, w: 1 }, true);
  j.poids = j.angle;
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
 * Personnage PROVISOIRE (un hippo « dans le même style » que les références, en attendant les vrais personnages) :
 * repère du personnage : pieds en (0, 0, 0), regard vers +z. Ses fesses ont leur propre matière (elles rougissent).
 * → { groupe, fesses (Point du nuage, repère du personnage), rougir(0…1), liberer() }
 */
export function creerPersonnage(THREE, cfg, couleur = '#86b030') {
  const g = new THREE.Group(), mats = [], geos = [];
  const mat = (c) => { const m = new THREE.MeshLambertMaterial({ color: c }); mats.push(m); return m; };
  const peau = mat(couleur), fonce = mat(new THREE.Color(couleur).multiplyScalar(0.72)), blanc = mat('#ffffff'), noir = mat('#2a2230');
  const fessesMat = mat(couleur), ventre = mat('#8c3a35');
  const boule = (r, m, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) => {
    const geo = new THREE.SphereGeometry(r, seg, Math.max(6, seg - 4)); geos.push(geo);
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); g.add(o); return o;
  };
  boule(0.5, peau, 0, 0.78, 0, 1, 1.15, 0.9, 18);           // corps en poire
  boule(0.33, peau, 0, 1.45, 0.1);                            // tête
  boule(0.3, peau, 0, 1.36, 0.4, 1.2, 0.8, 0.95);             // gros museau
  for (const s of [-1, 1]) {
    boule(0.035, noir, s * 0.1, 1.48, 0.66, 1, 1, 0.6, 8);    // narines
    boule(0.08, blanc, s * 0.13, 1.66, 0.24);                  // yeux sur le haut de la tête
    boule(0.04, noir, s * 0.13, 1.67, 0.31, 1, 1, 0.6, 8);
    boule(0.065, fonce, s * 0.22, 1.73, 0.02, 1, 1.2, 0.7, 8); // oreilles
    boule(0.1, peau, s * 0.5, 0.98, 0.12, 0.85, 1.9, 0.85, 10); // bras
    boule(0.14, peau, s * 0.2, 0.16, 0.03, 1, 1.15, 1.1, 10);  // jambes
  }
  for (const s of [-1, 1]) {                                   // deux dents du haut
    const geo = new THREE.BoxGeometry(0.06, 0.08, 0.03); geos.push(geo);
    const d = new THREE.Mesh(geo, blanc); d.position.set(s * 0.045, 1.2, 0.66); g.add(d);
  }
  const trait = new THREE.TorusGeometry(0.2, 0.018, 4, 14, Math.PI * 0.8); geos.push(trait); // trait sur le ventre
  const t = new THREE.Mesh(trait, ventre); t.position.set(0, 0.72, 0.43); t.rotation.set(0.25, 0, Math.PI * 1.1); g.add(t);
  // Les fesses (deux boules à l'arrière, en bas) et une petite queue.
  for (const s of [-1, 1]) boule(0.27, fessesMat, s * 0.17, 0.5, -0.33, 1, 1, 0.9);
  boule(0.05, fonce, 0, 0.66, -0.5, 1, 1, 1.4, 8);
  const normal = new THREE.Color(couleur), rouge = new THREE.Color(cfg.pets.rougeFesses);
  const hslA = normal.getHSL({}), hslB = rouge.getHSL({});
  const dh = ((hslB.h - hslA.h + 1.5) % 1) - 0.5; // chemin le plus court sur la roue des couleurs (vert → orange → rouge)
  return {
    groupe: g,
    fesses: new THREE.Vector3(0, 0.5, -0.5),
    /** 0 = couleur normale, 1 = entièrement rouges. */
    rougir(k) {
      const t = Math.max(0, Math.min(1, k));
      fessesMat.color.setHSL((hslA.h + dh * t + 1) % 1, hslA.s + (hslB.s - hslA.s) * t, hslA.l + (hslB.l - hslA.l) * t);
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
