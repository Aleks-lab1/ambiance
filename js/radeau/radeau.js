// Jeu du radeau : le radeau (corps physique, flottaison, dessin).
// Forme (SPEC.md §3) : un boudin gonflable rond, dessus pêche et bande basse turquoise, plancher vert en lattes,
// sangles rouges sur le boudin, attaches en corde orange en X sur le côté.
// Physique : un cylindre (Rapier) de la taille du radeau. La flottaison suit Archimède : en plusieurs points sous le
// radeau, on mesure la profondeur dans l'eau ; chaque point pousse vers le haut (poids de l'eau déplacée) et freine
// les secousses. Comme les points sont répartis sous tout le radeau, un radeau penché se redresse tout seul.

const COULEURS = { boudin: '#fac89a', bande: '#83d9cd', plancher: '#96bb5b', latte: '#7d9f48', sangle: '#bd3a32', corde: '#f0a040' };

/** Points de flottaison (repère du radeau) : le centre + un anneau sous le boudin, tous au fond du radeau. */
function pointsFlottaison(cfg) {
  const { rayon, rayonBoudin } = cfg.radeau, n = cfg.eau.pointsFlottaison, r = rayon - rayonBoudin;
  const pts = [{ x: 0, y: -rayonBoudin, z: 0 }];
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push({ x: Math.cos(a) * r, y: -rayonBoudin, z: Math.sin(a) * r }); }
  return pts;
}

/** Corps physique du radeau, posé à `position` (et incliné de `inclinaison` degrés autour de l'axe x). */
export function creerRadeauPhysique(R, monde, cfg, position = cfg.radeau.depart, inclinaison = cfg.radeau.inclinaisonDepart) {
  const c = cfg.radeau;
  const a = (inclinaison * Math.PI) / 180;
  const corps = monde.createRigidBody(R.RigidBodyDesc.dynamic()
    .setTranslation(position.x, position.y, position.z)
    .setRotation({ x: Math.sin(a / 2), y: 0, z: 0, w: Math.cos(a / 2) })
    .setLinearDamping(c.amortissementAir)
    .setAngularDamping(c.amortissementAirRotation)
    .setCanSleep(false));
  monde.createCollider(R.ColliderDesc.cylinder(c.rayonBoudin, c.rayon)
    .setMass(c.masse).setFriction(c.frottement).setRestitution(c.rebond), corps);
  return { corps, points: pointsFlottaison(cfg) };
}

/** Point du repère du radeau → monde (rotation par le quaternion q, puis translation t). */
function versMonde(p, q, t) {
  const ix = q.w * p.x + q.y * p.z - q.z * p.y, iy = q.w * p.y + q.z * p.x - q.x * p.z;
  const iz = q.w * p.z + q.x * p.y - q.y * p.x, iw = -q.x * p.x - q.y * p.y - q.z * p.z;
  return {
    x: ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y + t.x,
    y: iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z + t.y,
    z: iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x + t.z,
  };
}

/**
 * Flottaison et freinage dans l'eau, à appeler avant chaque monde.step(). Ce sont des FORCES (pas des à-coups) :
 * Rapier découpe chaque pas en sous-pas et les y applique en même temps que la gravité, comme dans la réalité.
 * eau(x, z) → hauteur de la surface. Renvoie { immersion (0…1 : part des points sous l'eau), profondeur (m) }.
 */
export function flottaison(radeau, cfg, eau) {
  const { corps, points } = radeau;
  corps.resetForces(true); corps.resetTorques(true); // les forces du pas précédent ne comptent plus
  const t = corps.translation(), q = corps.rotation(), m = corps.mass();
  const { rayon, rayonBoudin } = cfg.radeau, e = cfg.eau, g = cfg.physique.gravite;
  const surface = Math.PI * rayon * rayon, part = surface / points.length; // chaque point porte une part égale du fond
  const raideur = e.densite * g * surface;                                  // poussée en plus par mètre enfoncé (N/m)
  const frein = e.amortissement * 2 * Math.sqrt(raideur * m) / points.length; // amortissement (part de l'amortissement « critique »)
  let mouilles = 0, profondeur = 0;
  for (const p of points) {
    const w = versMonde(p, q, t);
    const d = Math.min(eau(w.x, w.z) - w.y, rayonBoudin * 2);
    if (d <= 0) continue;
    mouilles++; profondeur = Math.max(profondeur, d);
    const v = corps.velocityAtPoint(w);
    const fy = e.densite * g * part * d - frein * v.y;
    corps.addForceAtPoint({ x: 0, y: fy, z: 0 }, w, true);
  }
  const immersion = mouilles / points.length;
  if (immersion > 0) {
    // Freinage par l'eau : le radeau glisse et tourne de moins en moins vite (par rapport au courant).
    const v = corps.linvel(), w = corps.angvel(), cx = e.courant.x, cz = e.courant.z;
    const k = e.traineeDeplacement * immersion * m;
    corps.addForce({ x: -(v.x - cx) * k, y: 0, z: -(v.z - cz) * k }, true);
    const I = corps.principalInertia(), kr = e.traineeRotation * immersion;
    corps.addTorque({ x: -w.x * I.x * kr, y: -w.y * I.y * kr, z: -w.z * I.z * kr }, true);
  }
  return { immersion, profondeur };
}

// ---------------------------------------------------------------------------------------------------
// Dessin (THREE est passé en paramètre : ce fichier ne charge pas Three.js lui-même).

/** Texture du plancher : lattes vertes (dessinée une fois, 128 × 128). */
function texturePlancher(THREE) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const c = cv.getContext('2d');
  c.fillStyle = COULEURS.plancher; c.fillRect(0, 0, 128, 128);
  c.strokeStyle = COULEURS.latte; c.lineWidth = 3;
  for (let y = 0; y <= 128; y += 21.3) { c.beginPath(); c.moveTo(0, y); c.lineTo(128, y); c.stroke(); }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Le radeau à dessiner (Three.js) : un groupe centré sur le centre du corps physique. */
export function creerRadeauVisuel(THREE, cfg) {
  const { rayon, rayonBoudin: rb } = cfg.radeau;
  const g = new THREE.Group();
  // Deux étages, comme sur les images de référence : un boudin pêche dessus, une bande turquoise un peu plus large
  // dessous (elle dépasse sur le côté). Les deux tiennent dans le cylindre de la physique (rayon × 2 × rayonBoudin).
  const rh = rb * 0.55, rbas = rb * 0.48;
  const dessus = new THREE.Mesh(new THREE.TorusGeometry(rayon - rh, rh, 10, 40).rotateX(Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: COULEURS.boudin }));
  dessus.position.y = rb - rh;
  const dessous = new THREE.Mesh(new THREE.TorusGeometry(rayon - rbas, rbas, 8, 40).rotateX(Math.PI / 2),
    new THREE.MeshLambertMaterial({ color: COULEURS.bande }));
  dessous.position.y = -rb + rbas;
  g.add(dessus, dessous);
  // Plancher en lattes, un peu sous le haut du boudin.
  const rp = rayon - rh * 1.4;
  const plancher = new THREE.Mesh(new THREE.CylinderGeometry(rp, rp, 0.1, 32),
    new THREE.MeshLambertMaterial({ map: texturePlancher(THREE) }));
  plancher.position.y = 0.02;
  g.add(plancher);
  // Sangles rouges : des anneaux qui entourent le boudin (4, tout autour).
  const sangle = new THREE.InstancedMesh(new THREE.TorusGeometry(rh * 1.06, 0.045, 6, 14),
    new THREE.MeshLambertMaterial({ color: COULEURS.sangle }), 4);
  const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    qq.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -a);
    m.compose(new THREE.Vector3(Math.cos(a) * (rayon - rh), rb - rh, Math.sin(a) * (rayon - rh)), qq, s1);
    sangle.setMatrixAt(i, m);
  }
  g.add(sangle);
  // Attaches en corde orange en X, sur le côté du boudin (entre les sangles).
  const corde = new THREE.InstancedMesh(new THREE.BoxGeometry(0.05, rbas * 2.1, 0.05),
    new THREE.MeshLambertMaterial({ color: COULEURS.corde }), 8);
  let k = 0;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2, x = Math.cos(a) * (rayon + 0.01), z = Math.sin(a) * (rayon + 0.01);
    for (const sens of [-1, 1]) {
      qq.setFromEuler(new THREE.Euler(0, -a + Math.PI / 2, sens * 0.7, 'YXZ'));
      m.compose(new THREE.Vector3(x, -rb + rbas, z), qq, s1);
      corde.setMatrixAt(k++, m);
    }
  }
  g.add(corde);
  return g;
}
