// Jeu du radeau : les niveaux (décor dessiné + murs et sol pour la physique + hauteur de l'eau).
// Pour l'instant un seul niveau d'essai : un bassin droit (chenal) pour vérifier que le radeau tombe et flotte.
// Couleurs mesurées sur les images de référence (SPEC.md §10).
export const PALETTE = {
  eau: '#36a6e5', ecume: '#c9ecfb', ciel: '#c6dcf7', mur: '#f88a3f', rambarde: '#97ce2d', ramb2: '#7fb824',
  falaise1: '#bf5350', falaise2: '#dc6863', falaise3: '#e47a64', rocher: '#686260', herbe: '#97ce2d', tronc: '#62432c',
};

export const NIVEAUX = {
  essai: {
    nom: 'Bassin d\'essai',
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
export function construireNiveau(id, { THREE, R, monde, scene }) {
  const N = NIVEAUX[id];
  const L = N.longueur, l = N.largeur, P = N.profondeur, H = N.murHaut, ep = 1; // ep : épaisseur des murs
  // ---------- Physique : sol et murs (boîtes fixes) ----------
  const fixe = monde.createRigidBody(R.RigidBodyDesc.fixed());
  const boite = (cx, cy, cz, hx, hy, hz) => monde.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz).setFriction(0.5), fixe);
  boite(0, -P - 0.5, 0, l / 2 + ep, 0.5, L / 2);                // sol
  for (const s of [-1, 1]) boite(s * (l / 2 + ep / 2), (H - P) / 2, 0, ep / 2, (H + P) / 2, L / 2); // murs gauche et droit
  for (const s of [-1, 1]) boite(0, (H - P) / 2, s * (L / 2 + ep / 2), l / 2 + ep, (H + P) / 2, ep / 2); // bouts

  // ---------- Décor ----------
  const objets = [], textures = [], mat = (couleur, plat = false) => new THREE.MeshLambertMaterial({ color: couleur, flatShading: plat });
  const ajoute = (geo, materiau, x, y, z) => { const o = new THREE.Mesh(geo, materiau); o.position.set(x, y, z); scene.add(o); objets.push(o); return o; };

  // L'eau : une surface bleue avec des traits d'écume qui défilent dans le sens du courant.
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const c = cv.getContext('2d');
  c.fillStyle = PALETTE.eau; c.fillRect(0, 0, 256, 256);
  c.strokeStyle = PALETTE.ecume; c.lineCap = 'round';
  let graine = 7; const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 26; i++) {
    const x = hasard() * 256, y = hasard() * 256, long = 18 + hasard() * 40;
    c.globalAlpha = 0.35 + hasard() * 0.4; c.lineWidth = 2 + hasard() * 2.5;
    c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + 6, y + long / 3, x - 6, y + (2 * long) / 3, x, y + long); c.stroke();
  }
  const texEau = new THREE.CanvasTexture(cv);
  texEau.colorSpace = THREE.SRGBColorSpace; texEau.wrapS = texEau.wrapT = THREE.RepeatWrapping;
  texEau.repeat.set(l / 8, L / 8);
  textures.push(texEau);
  const eauMesh = ajoute(new THREE.PlaneGeometry(l, L), new THREE.MeshLambertMaterial({ map: texEau }), 0, N.eau, 0);
  eauMesh.rotation.x = -Math.PI / 2;
  // Fond du chenal (vu à travers rien : juste pour les bords), murs orange et rambardes vertes en « bambou ».
  for (const s of [-1, 1]) {
    ajoute(new THREE.BoxGeometry(ep, H + 0.2, L), mat(PALETTE.mur), s * (l / 2 + ep / 2), H / 2 - 0.1, 0);
    const ramb = ajoute(new THREE.CylinderGeometry(0.38, 0.38, L, 10), mat(PALETTE.rambarde), s * (l / 2 + ep / 2), H + 0.3, 0);
    ramb.rotation.x = Math.PI / 2;
    // Nœuds du bambou : des anneaux un peu plus foncés tous les 3 m.
    const noeuds = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 10), mat(PALETTE.ramb2), Math.floor(L / 3));
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2), un = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < noeuds.count; i++) { m.compose(new THREE.Vector3(s * (l / 2 + ep / 2), H + 0.3, -L / 2 + 1.5 + i * 3), q, un); noeuds.setMatrixAt(i, m); }
    scene.add(noeuds); objets.push(noeuds);
    // Falaises rouges en gradins, de chaque côté (formes simples, ombrage à facettes).
    const fal = [[3, 4, PALETTE.falaise1], [5, 8, PALETTE.falaise2], [9, 13, PALETTE.falaise3]];
    fal.forEach(([dx, haut, coul], k) => {
      const largeur = 4 + k * 3;
      ajoute(new THREE.BoxGeometry(largeur, haut, L + 20), mat(coul, true), s * (l / 2 + ep + dx + largeur / 2 - 3), haut / 2 - 0.2, -k * 4);
    });
    // Un peu d'herbe et quelques arbres ronds sur le haut des falaises.
    for (let i = 0; i < 4; i++) {
      const z = -L / 2 + 10 + i * 18 + s * 4, x = s * (l / 2 + ep + 4 + (i % 2)); // sur le gradin du milieu (8 m)
      ajoute(new THREE.CylinderGeometry(0.25, 0.35, 2.2, 6), mat(PALETTE.tronc), x, 8 + 1.1, z);
      ajoute(new THREE.IcosahedronGeometry(1.6, 0), mat(i % 2 ? '#5cb052' : '#6dbf5f', true), x, 8 + 2.9, z);
    }
  }
  // Rochers gris (décor, hors de l'eau du bassin).
  ajoute(new THREE.DodecahedronGeometry(2.2, 0), mat(PALETTE.rocher, true), -l / 2 - 4, 4.5, L / 2 - 12);
  ajoute(new THREE.DodecahedronGeometry(1.6, 0), mat(PALETTE.rocher, true), l / 2 + 5, 4.2, -L / 2 + 20);

  let defile = 0;
  return {
    nom: N.nom,
    eau: () => N.eau, // eau plate pour ce niveau (les vagues et les pentes viendront avec les vrais niveaux)
    maj(dt) { defile = (defile + dt * 0.05) % 1; texEau.offset.y = -defile; },
    liberer() {
      for (const o of objets) { scene.remove(o); o.geometry.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((x) => x.dispose()); }
      textures.forEach((t) => t.dispose());
    },
  };
}
