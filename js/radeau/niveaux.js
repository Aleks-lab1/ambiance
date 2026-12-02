// Jeu du radeau : les niveaux (décor dessiné + murs et sol pour la physique + hauteur de l'eau).
// Pour l'instant un seul niveau d'essai : un bassin droit (chenal) pour vérifier que le radeau tombe et flotte.
// Couleurs : config.couleurs.eau et config.couleurs.decor (un seul endroit, SPEC.md §23).

export const NIVEAUX = {
  essai: {
    nom: 'Niveau 1 : canyon rouge (début du jeu)',
    eau: 0,              // hauteur de l'eau (m)
    longueur: 80,        // longueur du chenal (m), le long de l'axe z
    largeur: 12,         // largeur d'eau entre les murs (m)
    profondeur: 3,       // profondeur de l'eau (m) : sol du chenal à -3 m
    murHaut: 1.2,        // hauteur des murs au-dessus de l'eau (m)
  },
};

/**
 * Construit le niveau `id` : collisions dans le monde Rapier (murs, sol) et décor dans la scène Three.js.
 * → { eau(x, z) : hauteur de l'eau, maj(dt) : animation du décor (eau qui coule), liberer() }
 */
export function construireNiveau(id, { THREE, R, monde, scene, cfg }) {
  const N = NIVEAUX[id], C = cfg.couleurs.decor, E = cfg.couleurs.eau;
  const L = N.longueur, l = N.largeur, P = N.profondeur, H = N.murHaut, ep = 1; // ep : épaisseur des murs
  // ---------- Physique : sol et murs (boîtes fixes) — inchangés (SPEC.md §23 : le décor ne touche pas aux collisions) ----------
  const fixe = monde.createRigidBody(R.RigidBodyDesc.fixed());
  const boite = (cx, cy, cz, hx, hy, hz) => monde.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz).setFriction(0.5), fixe);
  boite(0, -P - 0.5, 0, l / 2 + ep, 0.5, L / 2);                // sol
  for (const s of [-1, 1]) boite(s * (l / 2 + ep / 2), (H - P) / 2, 0, ep / 2, (H + P) / 2, L / 2); // murs gauche et droit
  for (const s of [-1, 1]) boite(0, (H - P) / 2, s * (L / 2 + ep / 2), l / 2 + ep, (H + P) / 2, ep / 2); // bouts

  // ---------- Décor du niveau 1 : le canyon rouge du début du jeu (vidéo 0 à 18 s) ----------
  const objets = [], mats = new Map();
  // lumineux : la roche garde sa couleur claire même à l'ombre (falaises rose saumon claires sur la vidéo).
  const mat = (couleur, plat = false, lumineux = 0) => {
    const k = couleur + plat + lumineux;
    if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: couleur, flatShading: plat, emissive: new THREE.Color(couleur).multiplyScalar(lumineux) }));
    return mats.get(k);
  };
  const ajoute = (geo, materiau, x, y, z) => { const o = new THREE.Mesh(geo, materiau); o.position.set(x, y, z); scene.add(o); objets.push(o); return o; };
  // Les nombreux petits morceaux du décor (couches de roche, brins d'herbe, arbres, rochers) sont regroupés : un seul dessin
  // par forme et par couleur (InstancedMesh), pour les vieilles télés.
  const lots = new Map(), eu = new THREE.Euler(), qq = new THREE.Quaternion(), mm = new THREE.Matrix4();
  const pose = (forme, geo, materiau, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    const k = forme + '|' + materiau.uuid;
    if (!lots.has(k)) lots.set(k, { geo, materiau, liste: [] });
    lots.get(k).liste.push(mm.clone().compose(new THREE.Vector3(x, y, z), qq.setFromEuler(eu.set(rx, ry, rz)).clone(), new THREE.Vector3(sx, sy, sz)));
  };
  const cube = new THREE.BoxGeometry(1, 1, 1), brinGeo = new THREE.ConeGeometry(0.08, 0.9, 4), troncGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 7);
  const feuilleGeo = new THREE.IcosahedronGeometry(1.7, 0), rocGeo = new THREE.DodecahedronGeometry(1, 0);
  let graine = 7; const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;

  // L'eau : bleue et unie, un peu plus claire près des bords (au début du jeu, le blanc ne vient que de l'écume).
  const eauGeo = new THREE.PlaneGeometry(l, L, 24, 1), pos = eauGeo.attributes.position, cols = new Float32Array(pos.count * 3);
  const cEau = new THREE.Color(E.eau), cBord = new THREE.Color(E.bord), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const k = Math.max(0, (Math.abs(pos.getX(i)) / (l / 2) - 0.6) / 0.4); // 0 au milieu, 1 contre le mur
    c.copy(cEau).lerp(cBord, k * k); cols[i * 3] = c.r; cols[i * 3 + 1] = c.g; cols[i * 3 + 2] = c.b;
  }
  eauGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  mats.set('eau', new THREE.MeshLambertMaterial({ vertexColors: true }));
  const eauMesh = ajoute(eauGeo, mats.get('eau'), 0, N.eau, 0);
  eauMesh.rotation.x = -Math.PI / 2;

  const G = 6;          // largeur du sol orange entre le chenal et les falaises (m)
  const hBord = 0.55;   // haut du bord orange du chenal, dessiné (m) ; le mur de la physique, lui, monte à murHaut (inchangé)
  for (const s of [-1, 1]) {
    const xMur = s * (l / 2 + ep / 2);
    // Bord du chenal : une bande orange courte, le gros tube de bambou vert posé dessus (nœuds tous les 3 m), puis le sol
    // orange, plat, au même niveau (vidéo 0 à 18 s).
    ajoute(new THREE.BoxGeometry(ep, hBord + 0.4, L), mat(C.sol), xMur, (hBord - 0.4) / 2, 0);
    const ramb = ajoute(new THREE.CylinderGeometry(0.42, 0.42, L, 14), mat(C.bambou), xMur, hBord + 0.3, 0);
    ramb.rotation.x = Math.PI / 2;
    const noeuds = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 14), mat(C.bambouNoeud), Math.floor(L / 3));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), un = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < noeuds.count; i++) { m.compose(new THREE.Vector3(xMur, hBord + 0.3, -L / 2 + 1.5 + i * 3), q, un); noeuds.setMatrixAt(i, m); }
    scene.add(noeuds); objets.push(noeuds);
    ajoute(new THREE.BoxGeometry(G + 30, 1, L + 60), mat(C.sol), s * (l / 2 + ep + (G + 30) / 2), hBord - 0.5, 0);

    // Plateaux de roche rouge saumon, en couches horizontales (chaque couche un peu en retrait de celle du dessous, d'une
    // autre teinte : les bandes se voient), dessus plat plus clair. Hauteurs et retraits variés, des trouées entre eux.
    let z = -L / 2 - 24;
    while (z < L / 2 + 24) {
      const long = 10 + hasard() * 12, x0 = l / 2 + ep + G + hasard() * 5, couches = 2 + Math.floor(hasard() * 3);
      let y = hBord, retrait = 0;
      for (let k = 0; k < couches; k++) {
        const haut = 1.1 + hasard() * 0.9, larg = 14 - retrait;
        const coul = C.falaises[(k + Math.floor(hasard() * 2)) % C.falaises.length];
        pose('cube', cube, mat(coul, true, 0.28), s * (x0 + retrait + larg / 2), y + haut / 2, z + long / 2, larg, haut, long - retrait * 1.4);
        y += haut; retrait += 0.25 + hasard() * 0.6;
      }
      const lDessus = 14 - retrait, longDessus = long - retrait * 1.4;
      pose('cube', cube, mat(C.falaiseDessus, true, 0.25), s * (x0 + retrait + lDessus / 2), y + 0.06, z + long / 2, lDessus, 0.12, longDessus);
      // Sur le dessus : touffes d'herbe, parfois un arbre ou un rocher gris anguleux (vus à 7-8 s de la vidéo).
      const dessus = y + 0.12;
      for (let k = 0; k < 3; k++) {
        const tx = s * (x0 + retrait + 1 + hasard() * 6), tz = z + 1.5 + hasard() * Math.max(1, longDessus - 3);
        for (let f = 0; f < 4; f++) {
          pose('brin', brinGeo, mat(C.herbe, true), tx + (hasard() - 0.5) * 0.4, dessus + 0.4, tz + (hasard() - 0.5) * 0.4, 1, 1, 1, (hasard() - 0.5) * 0.9, 0, (hasard() - 0.5) * 0.9);
        }
      }
      const r = hasard();
      if (r < 0.45) {
        const tx = s * (x0 + retrait + 3 + hasard() * 6), tz = z + long / 2;
        pose('tronc', troncGeo, mat(C.tronc, true), tx, dessus + 1.6, tz);
        pose('feuille', feuilleGeo, mat(C.feuillage[Math.floor(hasard() * 2)], true), tx, dessus + 3.9, tz);
      } else if (r < 0.75) {
        const t = 1.2 + hasard() * 0.8;
        pose('roc', rocGeo, mat(C.rocher, true), s * (x0 + retrait + 2.5 + hasard() * 5), dessus + 0.7, z + long / 2, t, t * 1.3, t * 0.9, 0, hasard() * 3, 0);
      }
      z += long + (hasard() < 0.35 ? 3 + hasard() * 5 : 0); // parfois une trouée : on voit le sol orange au-delà
    }
  }

  for (const { geo, materiau, liste } of lots.values()) {
    const inst = new THREE.InstancedMesh(geo, materiau, liste.length);
    liste.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.computeBoundingSphere();
    scene.add(inst); objets.push(inst);
  }

  // ---------- Parcours PROVISOIRE (SPEC.md §27) : départ, 7 points de passage, arrivée. Dessin seulement. ----------
  const parcours = construireParcours(THREE, scene, cfg, { l, ep, hBord, objets, mats });

  return {
    nom: N.nom,
    eau: () => N.eau, // eau plate pour ce niveau (les vagues et les pentes viendront avec les vrais niveaux)
    /** { depart, arrivee, points } : positions le long du chenal (z, m) ; points = les 7 points de passage. */
    parcours,
    maj() {},
    liberer() {
      for (const o of objets) { scene.remove(o); o.geometry.dispose(); if (o.dispose) o.dispose(); }
      mats.forEach((x) => { if (x.map) x.map.dispose(); x.dispose(); });
    },
  };
}

/**
 * Panneau en planches (texture dessinée) : planches rouge-brun, fond bleu ciel, lettres jaune pâle (portique « START » de
 * la vidéo, 57,5 s), en police Fredoka. damier = une bande à damier en bas (arrivée). Redessiné quand la police est chargée.
 */
function texPanneau(THREE, texte, K, largeur, hauteur, { damier = false } = {}) {
  const cv = document.createElement('canvas'), W = 512, H = Math.round((W * hauteur) / largeur);
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  function dessin() {
    c.clearRect(0, 0, W, H);
    // Planches : 3 bandes horizontales un peu décalées, traits plus sombres entre elles.
    c.fillStyle = K.cadre; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(0, 0, 0, .18)';
    for (let k = 1; k < 3; k++) c.fillRect(0, (H * k) / 3 - 2, W, 4);
    c.fillStyle = 'rgba(255, 255, 255, .08)';
    for (let k = 0; k < 3; k++) c.fillRect(0, (H * k) / 3 + 3, W, 5);
    // Fond bleu ciel aux coins arrondis.
    const m = Math.round(H * 0.13), bas = damier ? Math.round(H * 0.2) : 0, r = H * 0.1;
    c.fillStyle = K.fond;
    c.beginPath();
    if (c.roundRect) c.roundRect(m * 1.2, m, W - m * 2.4, H - m * 2 - bas, r); else c.rect(m * 1.2, m, W - m * 2.4, H - m * 2 - bas); // vieux navigateurs
    c.fill();
    if (damier) {
      const n = 16, cw = (W - m * 2.4) / n, y = H - m - bas + 4, ch = (bas - 8) / 2;
      for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { c.fillStyle = K.damier[(i + j) % 2]; c.fillRect(m * 1.2 + i * cw, y + j * ch, cw + 0.5, ch + 0.5); }
    }
    // Lettres : jaune pâle, contour plus foncé, aussi grandes que le panneau le permet.
    let taille = Math.round((H - m * 2 - bas) * 0.78);
    c.font = `700 ${taille}px Fredoka, sans-serif`;
    while (c.measureText(texte).width > W - m * 4 && taille > 10) { taille -= 2; c.font = `700 ${taille}px Fredoka, sans-serif`; }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const y = m + (H - m * 2 - bas) / 2 + taille * 0.04;
    c.lineWidth = Math.max(4, taille * 0.12); c.strokeStyle = K.contourLettres; c.strokeText(texte, W / 2, y);
    c.fillStyle = K.lettres; c.fillText(texte, W / 2, y);
    tex.needsUpdate = true;
  }
  dessin();
  if (document.fonts && document.fonts.load) document.fonts.load('700 64px Fredoka').then(dessin, () => {});
  return tex;
}

/**
 * Départ, points de passage et arrivée (PROVISOIRES, config.parcours) dans le bassin d'essai : rien de tout cela ne touche à
 * la physique. Portiques comme celui de la vidéo (deux poteaux et deux barres en bambou jaune, liens orange en X, panneau
 * suspendu par deux sangles) ; un petit panneau sur la rive gauche pour chaque point de passage (« CHECK POINT » sur la vidéo).
 */
function construireParcours(THREE, scene, cfg, { l, ep, hBord, objets, mats }) {
  const C = cfg.couleurs.parcours, P = cfg.parcours, G = P.portique;
  const depart = cfg.radeau.depart.z, arrivee = P.arrivee;
  const points = P.points.map((f) => depart + f * (arrivee - depart));
  const mat = (cle, opts) => { if (!mats.has(cle)) mats.set(cle, new THREE.MeshLambertMaterial(opts)); return mats.get(cle); };
  const bambou = mat('p-bambou', { color: C.bambou }), liens = mat('p-liens', { color: C.liens }), sangle = mat('p-sangle', { color: C.sangle });
  const cadre = mat('p-cadre', { color: C.cadre });
  const ajoute = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => {
    const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); scene.add(o); objets.push(o); return o;
  };
  // Un lien en X (deux bandes croisées) devant et derrière un bambou.
  const lienX = (x, y, z, r) => {
    for (const s of [-1, 1]) for (const a of [Math.PI / 4, -Math.PI / 4]) ajoute(new THREE.BoxGeometry(r * 3.4, r * 0.7, 0.05), liens, x, y, z + s * (r + 0.02), 0, 0, a);
  };
  // Panneau : une boîte en planches, la texture sur la face tournée vers `sens` (+1 = vers +z, -1 = vers -z). Une seule
  // texture par texte (les 7 panneaux des points de passage la partagent).
  const panneau = (texte, x, y, z, w, hh, sens, opts) => {
    const cle = 'p-tex-' + texte;
    if (!mats.has(cle)) mats.set(cle, new THREE.MeshLambertMaterial({ map: texPanneau(THREE, texte, C, w, hh, opts) }));
    const face = mats.get(cle);
    const m = [cadre, cadre, cadre, cadre, sens > 0 ? face : cadre, sens > 0 ? cadre : face];
    return ajoute(new THREE.BoxGeometry(w, hh, 0.14), m, x, y, z);
  };
  // Portique : poteaux sur les deux rives (sur la rambarde en bambou), deux barres coupées au milieu, panneau suspendu.
  const portique = (z, texte, sens, opts) => {
    const xp = l / 2 + ep / 2, r = G.rayon, H = G.hauteur, [w, hh] = G.panneau;
    for (const s of [-1, 1]) {
      ajoute(new THREE.CylinderGeometry(r, r * 1.1, H, 10), bambou, s * xp, H / 2, z);
      lienX(s * xp, H - 0.75, z, r); lienX(s * xp, H * 0.45, z, r);
    }
    const yb = H - 0.75, yh = H - 0.2;
    for (const [a, b, y] of [[-xp - 0.4, -0.08, yb], [0.08, xp + 0.4, yb], [-xp - 0.2, -xp * 0.35, yh], [xp * 0.4, xp + 0.2, yh]]) {
      ajoute(new THREE.CylinderGeometry(r * 0.85, r * 0.85, b - a, 10), bambou, (a + b) / 2, y, z, 0, 0, Math.PI / 2);
    }
    lienX(-xp * 0.62, yh - 0.25, z, r * 0.85); lienX(xp * 0.7, yh - 0.25, z, r * 0.85);
    const bas = G.bas, haut = bas + hh;
    for (const s of [-1, 1]) ajoute(new THREE.BoxGeometry(0.12, yb - haut, 0.04), sangle, s * w * 0.3, (yb + haut) / 2, z);
    panneau(texte, 0, bas + hh / 2, z, w, hh, sens, opts);
  };
  portique(P.portiqueDepart, 'DÉPART', 1);
  portique(arrivee, 'ARRIVÉE', -1, { damier: true });
  // Points de passage : un petit panneau sur deux poteaux, sur la rive à gauche quand on avance (x > 0), tourné vers le
  // radeau qui arrive.
  const xr = l / 2 + ep + 1.6;
  points.forEach((z) => {
    for (const s of [-1, 1]) ajoute(new THREE.CylinderGeometry(0.1, 0.11, 2.6, 8), bambou, xr + s * 1.3, hBord + 1.3, z);
    panneau('POINT DE PASSAGE', xr, hBord + 2.25, z - 0.12, 3.2, 0.7, -1);
  });
  return { depart, arrivee, points };
}
