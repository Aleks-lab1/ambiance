// Jeu du radeau : le radeau (corps physique, flottaison, dessin).
// Forme (SPEC.md §3) : un boudin gonflable rond, dessus pêche et bande basse turquoise, plancher vert en lattes,
// sangles rouges sur le boudin, attaches en corde orange en X sur le côté.
// Physique : un cylindre (Rapier) de la taille du radeau. La flottaison suit Archimède : en plusieurs points sous le
// radeau, on mesure la profondeur dans l'eau ; chaque point pousse vers le haut (poids de l'eau déplacée) et freine
// les secousses. Comme les points sont répartis sous tout le radeau, un radeau penché se redresse tout seul.


/** Points de flottaison (repère du radeau) : le centre + un anneau sous le boudin, tous au fond du radeau. */
function pointsFlottaison(cfg) {
  const { rayon, rayonBoudin } = cfg.radeau, n = cfg.eau.pointsFlottaison, r = rayon - rayonBoudin;
  const pts = [{ x: 0, y: -rayonBoudin, z: 0 }];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push({ x: Math.cos(a) * r, y: -rayonBoudin, z: Math.sin(a) * r }); }
  return pts;
}

/**
 * Corps physique du radeau, posé à `position`, incliné de `inclinaison` degrés autour de son axe x et tourné de `cap`
 * (radians, autour de la verticale : 0 = l'avant du radeau vers +z ; on le tourne dans le sens du chenal).
 * Deux formes de collision : le cylindre du radeau (il porte toute la masse) et le tube turquoise du bas, plus large
 * (radeau.forme.tube, sans poids) : contre un mur ou un obstacle, c'est lui qui touche, au bord dessiné.
 * → { corps, points (flottaison), formes (les deux colliders) }
 */
export function creerRadeauPhysique(R, monde, cfg, position, inclinaison = cfg.radeau.inclinaisonDepart, cap = 0, filtre = null) {
  const c = cfg.radeau, T = c.forme.tube;
  const a = (inclinaison * Math.PI) / 180, sx = Math.sin(a / 2), cx = Math.cos(a / 2), sy = Math.sin(cap / 2), cy = Math.cos(cap / 2);
  const corps = monde.createRigidBody(R.RigidBodyDesc.dynamic()
    .setTranslation(position.x, position.y, position.z)
    .setRotation({ x: cy * sx, y: sy * cx, z: -sy * sx, w: cy * cx }) // cap (autour de y), puis inclinaison (autour de x)
    .setLinearDamping(c.amortissementAir)
    .setAngularDamping(c.amortissementAirRotation)
    .setCanSleep(false));
  const groupes = (d) => (filtre != null ? d.setCollisionGroups(filtre) : d);
  const formes = [
    monde.createCollider(groupes(R.ColliderDesc.cylinder(c.rayonBoudin, c.rayon)
      .setMass(c.masse).setFriction(c.frottement).setRestitution(c.rebond)), corps),
    monde.createCollider(groupes(R.ColliderDesc.cylinder((T.haut - T.bas) / 2, T.exterieur).setTranslation(0, (T.haut + T.bas) / 2, 0)
      .setDensity(0).setFriction(c.frottement).setRestitution(c.rebond)), corps),
  ];
  return { corps, points: pointsFlottaison(cfg), formes };
}

const ZERO = { x: 0, y: 0, z: 0 };
/** Produit de deux quaternions (a puis b dans le repère de a : a × b), écrit dans `o`. */
function qMul(a, b, o) {
  const x = a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y = a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x;
  const z = a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w = a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z;
  o.x = x; o.y = y; o.z = z; o.w = w;
  return o;
}

/** Point du repère du radeau → monde (rotation par le quaternion q, puis translation t), écrit dans `o` (o peut être p). */
function versMonde(p, q, t, o) {
  const ix = q.w * p.x + q.y * p.z - q.z * p.y, iy = q.w * p.y + q.z * p.x - q.x * p.z;
  const iz = q.w * p.z + q.x * p.y - q.y * p.x, iw = -q.x * p.x - q.y * p.y - q.z * p.z;
  o.x = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y + t.x;
  o.y = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z + t.y;
  o.z = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x + t.z;
  return o;
}

// Objets réutilisés à chaque pas : la boucle de jeu n'alloue rien (SPEC.md §44). Chaque appel à Rapier crée, lui, un petit
// objet (sa bibliothèque JavaScript) : on en fait le moins possible, une seule force et un seul couple par pas.
const PT = { x: 0, y: 0, z: 0 }, FORCE = { x: 0, y: 0, z: 0 }, COUPLE = { x: 0, y: 0, z: 0 }, ROT = { x: 0, y: 0, z: 0 };
const QP = { x: 0, y: 0, z: 0, w: 1 }, QI = { x: 0, y: 0, z: 0, w: 1 }, INFO = { immersion: 0, profondeur: 0 };

/**
 * Flottaison et freinage par l'eau, à appeler à chaque pas de physique AVANT monde.step(). Forces seulement, jamais
 * d'impulsions (voir CLAUDE.md : Rapier répartit les forces dans ses sous-pas). eau(x, z) = hauteur de l'eau qui porte.
 * ici (facultatif) = l'eau sous le radeau ({ courant, pente, entrainement }, jeu.js) : courant et pente des toboggans.
 * Les poussées des points sont additionnées ici (force + couple autour du centre de masse) : c'est exactement ce que
 * font velocityAtPoint et addForceAtPoint de Rapier, sans leurs allocations (SPEC.md §44).
 * → { immersion (0…1), profondeur (m) } : toujours le même objet, à lire tout de suite.
 */
export function flottaison(radeau, cfg, eau, ici = null) {
  const { corps, points } = radeau;
  corps.resetForces(true); corps.resetTorques(true); // les forces du pas précédent ne comptent plus
  const t = corps.translation(), q = corps.rotation(), m = corps.mass(), v = corps.linvel(), w = corps.angvel(), c = corps.worldCom();
  const { rayon, rayonBoudin } = cfg.radeau, e = cfg.eau, g = cfg.physique.gravite;
  const surface = Math.PI * rayon * rayon, part = surface / points.length; // chaque point porte une part égale du fond
  const raideur = e.densite * g * surface;                                  // poussée en plus par mètre enfoncé (N/m)
  const frein = e.amortissement * 2 * Math.sqrt(raideur * m) / points.length; // amortissement (part de l'amortissement « critique »)
  let mouilles = 0, profondeur = 0, fy = 0, cx = 0, cz = 0;
  for (let i = 0; i < points.length; i++) {
    const p = versMonde(points[i], q, t, PT);
    const d = Math.min(eau(p.x, p.z) - p.y, rayonBoudin * 2);
    if (d <= 0) continue;
    mouilles++; profondeur = Math.max(profondeur, d);
    const rx = p.x - c.x, rz = p.z - c.z;
    const vy = v.y + w.z * rx - w.x * rz;           // vitesse verticale du point (linvel + angvel × (p − centre de masse))
    const f = e.densite * g * part * d - frein * vy; // poussée d'Archimède + amortissement
    fy += f; cx -= rz * f; cz += rx * f;             // force (0, f, 0) en p : couple (p − centre) × force
  }
  FORCE.x = 0; FORCE.y = fy; FORCE.z = 0;
  COUPLE.x = cx; COUPLE.y = 0; COUPLE.z = cz;
  const immersion = mouilles / points.length;
  if (immersion > 0) {
    // Freinage par l'eau : le radeau glisse et tourne de moins en moins vite PAR RAPPORT À L'EAU : sur un toboggan, l'eau
    // qui coule l'entraîne vers sa vitesse (courant). La pente le fait glisser vers le bas (poids le long de la pente).
    const kx = ici ? ici.courant.x : 0, kz = ici ? ici.courant.z : 0;
    // Résistance de l'eau (SPEC.md §35) : un seul réglage multiplie le freinage en glisse et en rotation ; l'entraînement
    // par le courant des toboggans n'en dépend pas.
    const r = (e.resistance != null ? e.resistance : 1);
    const k = (e.traineeDeplacement * r + (ici ? ici.entrainement : 0)) * immersion * m, gx = ici ? ici.pente.x * immersion * m : 0, gz = ici ? ici.pente.z * immersion * m : 0;
    FORCE.x = -(v.x - kx) * k + gx; FORCE.z = -(v.z - kz) * k + gz;
    // Freinage de la rotation = -kr × (inertie × vitesse de rotation), calculé dans les AXES PRINCIPAUX du radeau chargé :
    // avec les joueurs, Rapier peut ranger ces axes autrement (à 4 joueurs répartis, l'axe vertical est son « z ») ;
    // prendre I.x, I.y, I.z sur les axes du monde freinait alors la rotation sur l'eau deux fois trop peu (SPEC.md §35).
    const I = corps.principalInertia(), kr = e.traineeRotation * r * immersion;
    qMul(q, corps.principalInertiaLocalFrame(), QP);
    QI.x = -QP.x; QI.y = -QP.y; QI.z = -QP.z; QI.w = QP.w;
    const wl = versMonde(w, QI, ZERO, ROT);                                  // vitesse de rotation dans les axes principaux
    wl.x *= -I.x * kr; wl.y *= -I.y * kr; wl.z *= -I.z * kr;
    const fr = versMonde(wl, QP, ZERO, ROT);
    COUPLE.x += fr.x; COUPLE.y += fr.y; COUPLE.z += fr.z;
  }
  if (mouilles) { corps.addForce(FORCE, true); corps.addTorque(COUPLE, true); }
  INFO.immersion = immersion; INFO.profondeur = profondeur;
  return INFO;
}

// ---------------------------------------------------------------------------------------------------
// Dessin (THREE est passé en paramètre : ce fichier ne charge pas Three.js lui-même).

/** Texture du plancher : planches vertes séparées par de fins traits (dessinée une fois, 128 × 128 ; environ 7 planches). */
function texturePlancher(THREE, K) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = K.plancher; c.fillRect(0, 0, 128, 128);
  c.strokeStyle = K.latte; c.lineWidth = 2;
  for (let y = 18.3; y < 128; y += 18.3) { c.beginPath(); c.moveTo(0, y); c.lineTo(128, y); c.stroke(); }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Le radeau à dessiner (Three.js), centré sur le centre du corps physique (SPEC.md §3 et §23 ; visuel seulement) :
 * - en bas, le tube turquoise, plus large que le boudin : il dépasse tout autour (les hippos y posent les pieds) ;
 * - dessus, le boudin pêche ; le plancher en planches est un peu plus bas que le haut du boudin ;
 * - 4 poignées rouges (gros cylindres couchés sur le boudin), chacune avec sa sangle qui descend jusqu'au tube ;
 * - 8 pinces orange (en X, avec une pièce grise) accrochées au tube turquoise, dont une au bout de chaque sangle.
 */
export function creerRadeauVisuel(THREE, cfg) {
  const F = cfg.radeau.forme, K = cfg.couleurs.radeau;
  const g = new THREE.Group();
  const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
  // Tube turquoise : un anneau au profil de rectangle aux coins arrondis, tourné autour de l'axe vertical.
  const T = F.tube, ar = T.arrondi, prof = [];
  const coin = (cx, cy, a0) => { for (let k = 0; k <= 4; k++) { const a = a0 + (k / 4) * (Math.PI / 2); prof.push(new THREE.Vector2(cx + Math.cos(a) * ar, cy + Math.sin(a) * ar)); } };
  coin(T.exterieur - ar, T.bas + ar, -Math.PI / 2);  // bas extérieur
  coin(T.exterieur - ar, T.haut - ar, 0);            // haut extérieur
  coin(T.interieur + ar, T.haut - ar, Math.PI / 2);  // haut intérieur
  coin(T.interieur + ar, T.bas + ar, Math.PI);       // bas intérieur
  prof.push(prof[0].clone());
  const tube = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), mat(K.tube));
  g.add(tube);
  // Boudin pêche, posé sur le tube.
  const B = F.boudin;
  const boudin = new THREE.Mesh(new THREE.TorusGeometry(B.axe, B.rayon, 12, 48).rotateX(Math.PI / 2), mat(K.boudin));
  boudin.position.y = B.hauteur;
  g.add(boudin);
  // Plancher en planches.
  const P = F.plancher;
  const plancher = new THREE.Mesh(new THREE.CylinderGeometry(P.rayon, P.rayon, 0.1, 40), new THREE.MeshLambertMaterial({ map: texturePlancher(THREE, K) }));
  plancher.position.y = P.haut - 0.05;
  g.add(plancher);
  // Poignées : un gros cylindre rouge couché sur le boudin (dans le sens du boudin) + une sangle qui descend sur le côté
  // extérieur du boudin jusqu'au tube turquoise. Placées entre les places de départ des joueurs (45°, 135°…).
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), un = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), haut = new THREE.Vector3(0, 1, 0);
  const nP = F.poignees, angleP = (k) => Math.PI / 4 + (k * 2 * Math.PI) / nP;
  const poignee = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.13, 0.13, 0.18, 16), mat(K.poignee), nP); // gros disque (capture Steam 4)
  const sangle = new THREE.InstancedMesh(new THREE.TorusGeometry(B.rayon + 0.012, 0.03, 4, 12, Math.PI), mat(K.sangle), nP);
  const bas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 1, 0.024), mat(K.sangle), nP);
  const hBas = Math.max(0.05, B.hauteur - (T.haut - 0.12)); // la sangle continue sur le flanc du tube turquoise
  for (let k = 0; k < nP; k++) {
    const a = angleP(k), dx = Math.sin(a), dz = Math.cos(a);
    // Cylindre couché sur le dessus du boudin : son axe suit le boudin (tangent).
    q.setFromUnitVectors(haut, v.set(dz, 0, -dx));
    m.compose(v.set(dx * (B.axe + 0.04), B.hauteur + B.rayon + 0.1, dz * (B.axe + 0.04)), q, un); poignee.setMatrixAt(k, m);
    // Sangle : un demi-anneau autour du boudin, côté extérieur (du dessus jusqu'en dessous).
    q.setFromEuler(new THREE.Euler(0, a - Math.PI / 2, -Math.PI / 2, 'YXZ'));
    m.compose(v.set(dx * B.axe, B.hauteur, dz * B.axe), q, un); sangle.setMatrixAt(k, m);
    // Puis une bande droite sur le flanc du tube turquoise.
    q.setFromAxisAngle(haut, a);
    m.compose(v.set(dx * (T.exterieur + 0.005), B.hauteur - B.rayon - hBas / 2 + 0.02, dz * (T.exterieur + 0.005)), q, new THREE.Vector3(1, hBas, 1)); bas.setMatrixAt(k, m);
  }
  g.add(poignee, sangle, bas);
  // Pinces orange : un X de deux bâtonnets sur le flanc du tube turquoise, une pièce grise au croisement ; elles
  // dépassent un peu sous le tube.
  const nC = F.pinces, yC = (T.haut + T.bas) / 2 - 0.03;
  const baton = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.036, 0.26, 3, 8), mat(K.pince), nC * 2);
  const piece = new THREE.InstancedMesh(new THREE.TorusGeometry(0.06, 0.022, 6, 14), mat(K.pinceMetal), nC);
  for (let k = 0; k < nC; k++) {
    const a = Math.PI / 4 + (k * 2 * Math.PI) / nC, dx = Math.sin(a), dz = Math.cos(a), r = T.exterieur + 0.02;
    for (const sens of [-1, 1]) {
      q.setFromEuler(new THREE.Euler(0, a, sens * 0.62, 'YXZ'));
      m.compose(v.set(dx * r, yC, dz * r), q, un); baton.setMatrixAt(k * 2 + (sens > 0 ? 1 : 0), m);
    }
    q.setFromEuler(new THREE.Euler(0, a, 0, 'YXZ'));
    m.compose(v.set(dx * (r + 0.02), yC, dz * (r + 0.02)), q, un); piece.setMatrixAt(k, m);
  }
  g.add(baton, piece);
  g.userData = { poignees: poignee.count, pinces: piece.count, tube: T.exterieur, boudin: B.axe + B.rayon };
  return g;
}
