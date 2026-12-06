// Jeu du radeau : l'écume (visuel seulement, SPEC.md §23).
// - Sillage : des boucles blanches à moitié transparentes, de la taille du radeau, laissées derrière lui quand il avance ;
//   elles se chevauchent, grossissent un peu et s'effacent en s'éloignant (vidéo 0,3 s, capture Steam 4).
// - Un fin trait d'écume au ras de l'eau, tout autour du radeau.
// - Une petite éclaboussure autour des pieds de chaque hippo.
// Tout est posé à plat sur l'eau. Les boucles s'effacent en prenant la couleur de l'eau (une seule matière pour toutes,
// couleur par boule) : léger pour les vieilles télés.

/** Texture d'un anneau d'écume au pinceau : trait irrégulier (rayon et épaisseur relatifs à la taille de la texture). */
function texAnneau(THREE, rayon, epaisseur, irregulier, graine) {
  const T = 256, cv = document.createElement('canvas'); cv.width = cv.height = T;
  const c = cv.getContext('2d');
  let g = graine; const hasard = () => (g = (g * 16807) % 2147483647) / 2147483647;
  c.strokeStyle = '#ffffff'; c.lineCap = 'round';
  // Plusieurs passages de pinceau autour du cercle, chacun un peu décalé : bords irréguliers, trous par endroits.
  for (let passe = 0; passe < 5; passe++) {
    const n = 48, ph = hasard() * 6.3, amp = irregulier * (0.5 + hasard());
    c.globalAlpha = 0.35 + hasard() * 0.3;
    c.lineWidth = T * epaisseur * (0.45 + hasard() * 0.5);
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2, r = T * (rayon + amp * Math.sin(a * 3 + ph) + amp * 0.6 * Math.sin(a * 7 - ph));
      const x = T / 2 + Math.cos(a) * r, y = T / 2 + Math.sin(a) * r;
      if (i) c.lineTo(x, y); else c.moveTo(x, y);
    }
    c.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** → { maj(dt, radeau, pieds, eau), boucles(), liberer() } */
export function creerEcume(THREE, cfg, scene, { lite = false } = {}) {
  const E = cfg.ecume, K = cfg.couleurs.eau, S = E.sillage, max = lite ? S.maxLeger : S.max;
  const objets = [], plat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const matiere = (tex, opacite) => new THREE.MeshBasicMaterial({ map: tex, color: K.ecume, transparent: true, opacity: opacite, depthWrite: false, fog: true });

  // --- Sillage : boucles (une seule géométrie, couleur par boucle : blanc → couleur de l'eau en vieillissant) ---
  const texBoucle = texAnneau(THREE, 0.39, 0.11, 0.018, 11);
  const boucles = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), matiere(texBoucle, S.opacite), max);
  boucles.frustumCulled = false; boucles.count = 0; boucles.renderOrder = 1;
  scene.add(boucles); objets.push(boucles);
  const blanc = new THREE.Color(K.ecume), bleu = new THREE.Color(K.eau), tmp = new THREE.Color();
  const liste = []; // { x, z, y, age, rot }
  let parcouru = 0, dernier = null;

  // --- Trait au ras de l'eau (suit le radeau) ---
  const R = E.ras, taille = (R.rayon + R.largeur) * 2 / 0.86;
  const ras = new THREE.Mesh(new THREE.PlaneGeometry(taille, taille), matiere(texAnneau(THREE, (R.rayon / taille), R.largeur / taille, 0.004, 5), R.opacite));
  ras.quaternion.copy(plat); ras.renderOrder = 2; scene.add(ras); objets.push(ras);

  // --- Éclaboussures autour des pieds (une par hippo, jusqu'à 4) ---
  const P = E.pieds;
  const pieds = new THREE.InstancedMesh(new THREE.PlaneGeometry(P.taille, P.taille), matiere(texAnneau(THREE, 0.3, 0.12, 0.03, 23), P.opacite), 4);
  pieds.frustumCulled = false; pieds.count = 0; pieds.renderOrder = 2;
  scene.add(pieds); objets.push(pieds);

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), rq = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), haut = new THREE.Vector3(0, 1, 0);
  let t = 0;
  return {
    /**
     * radeau = position du radeau (monde, Vector3) ; piedsMonde = positions des pieds (monde) et { bouge } (0…1) pour chaque
     * hippo ; eau(x, z) = hauteur de l'eau.
     */
    maj(dt, radeau, piedsMonde, eau) {
      t += dt;
      const y = eau(radeau.x, radeau.z) + 0.015;
      // Sillage : une nouvelle boucle tous les S.tous mètres parcourus (seulement quand le radeau avance assez vite).
      if (dernier) {
        const d = Math.hypot(radeau.x - dernier.x, radeau.z - dernier.z), v = dt > 0 ? d / dt : 0;
        if (v > S.vitesseMin) parcouru += d;
        if (parcouru >= S.tous) {
          parcouru = 0;
          if (liste.length >= max) liste.shift();
          liste.push({ x: radeau.x, z: radeau.z, y, age: 0, rot: Math.random() * Math.PI * 2 });
        }
      }
      if (!dernier) dernier = { x: 0, z: 0 };
      dernier.x = radeau.x; dernier.z = radeau.z; // le même objet à chaque image (SPEC.md §44)
      let w = 0;
      for (let i = 0; i < liste.length; i++) {
        const b = liste[i];
        b.age += dt;
        if (b.age >= S.duree) continue;
        const k = b.age / S.duree, d = S.taille * (1 + (S.grossit - 1) * k);
        rq.setFromAxisAngle(haut, b.rot); q.copy(rq).multiply(plat);
        m.compose(p.set(b.x, b.y + 0.002 * i, b.z), q, s.set(d, d, 1));
        boucles.setMatrixAt(w, m);
        tmp.copy(blanc).lerp(bleu, k * k); boucles.setColorAt(w, tmp); w++;
      }
      for (let i = liste.length - 1; i >= 0; i--) if (liste[i].age >= S.duree) liste.splice(i, 1);
      boucles.count = w;
      boucles.instanceMatrix.needsUpdate = true;
      if (boucles.instanceColor) boucles.instanceColor.needsUpdate = true;
      // Trait au ras de l'eau.
      ras.position.set(radeau.x, y + 0.004, radeau.z);
      // Éclaboussures des pieds : elles battent un peu, plus fort quand le hippo glisse.
      pieds.count = piedsMonde.length;
      piedsMonde.forEach((f, i) => {
        const sc = 0.85 + 0.15 * Math.sin(t * 5 + i * 1.7) + 0.35 * (f.bouge || 0);
        rq.setFromAxisAngle(haut, t * 0.6 + i); q.copy(rq).multiply(plat);
        m.compose(p.set(f.x, eau(f.x, f.z) + 0.02, f.z), q, s.set(sc, sc, 1));
        pieds.setMatrixAt(i, m);
      });
      pieds.instanceMatrix.needsUpdate = true;
    },
    boucles: () => boucles.count,
    /** Nouvelle partie (le radeau revient au départ d'un coup) : plus de sillage, et pas de boucle pour ce saut. */
    vider() { liste.length = 0; dernier = null; parcouru = 0; boucles.count = 0; },
    liberer() {
      for (const o of objets) { scene.remove(o); o.geometry.dispose(); if (o.material.map) o.material.map.dispose(); o.material.dispose(); if (o.dispose) o.dispose(); }
    },
  };
}
