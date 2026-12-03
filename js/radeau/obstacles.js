// Jeu du radeau : les OBSTACLES du parcours (PARCOURS.md, partie 3), physique (Rapier) + dessin (Three.js).
// Retours de l'utilisateur (PROVISOIRES) : toucher des PIQUES fait éclater le radeau (config.obstacles.piques : rouleaux,
// poteaux sombres, bouées, pendule) ; les obstacles sans piques (bambous, rochers, borne) poussent seulement le radeau et
// les hippos ; les bouées et poteaux sont fixes ; les obstacles qui bougent ont un mouvement simple et régulier.
// Section 1 : poteaux de bambou dans l'eau, rouleaux à piques le long des berges, poteaux sombres à piques, rochers gris,
// bouées rouges à piques, borne orange, pendule (rondin à piques en travers du chenal, qui balance d'avant en arrière).
// Tailles et mouvements : config.obstacles ; couleurs : config.couleurs.obstacles ; places : js/radeau/parcours.js.
// Les obstacles fixes sont des formes de collision sur un seul corps fixe ; ceux qui bougent sont des corps cinématiques
// menés exactement sur leur mouvement (leurs piques tuent : ils n'ont pas à pousser le radeau).
import { GROUPES, groupes } from './groupes.js';

const ENTRE = groupes(GROUPES.obstacle, GROUPES.radeau | GROUPES.hippo); // un obstacle touche le radeau et les hippos

export function creerObstacles({ THREE, R, monde, scene, cfg, chemin, liste }) {
  const O = cfg.obstacles, K = cfg.couleurs.obstacles, D = cfg.couleurs.decor;
  const objets = [], geos = [], mats = new Map();
  const mat = (c, plat = false) => { const k = c + plat; if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, flatShading: plat })); return mats.get(k); };
  const geo = (g) => { geos.push(g); return g; };
  const fixe = monde.createRigidBody(R.RigidBodyDesc.fixed());
  // Formes de collision des obstacles à piques (config.obstacles.piques.tuent) : les toucher fait éclater le radeau.
  const tueurs = new Set(), tuent = new Set(O.piques.tuent);
  let typeEnCours = '';
  const coll = (desc, corps = fixe) => {
    const c = monde.createCollider(desc.setCollisionGroups(ENTRE).setFriction(0.4).setRestitution(0.2), corps);
    if (tuent.has(typeEnCours)) tueurs.add(c.handle);
    return c;
  };
  const qY = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), m4 = new THREE.Matrix4(), un = new THREE.Vector3(1, 1, 1), haut = new THREE.Vector3(0, 1, 0);

  // Piques blanches : toutes dans un seul dessin (InstancedMesh), remplies à la fin.
  const piques = [];
  const pique = (x, y, z, dx, dy, dz, longueur, rayon) => {
    q.setFromUnitVectors(haut, v.set(dx, dy, dz).normalize());
    piques.push(m4.clone().compose(new THREE.Vector3(x + dx * longueur / 2, y + dy * longueur / 2, z + dz * longueur / 2), q.clone(), new THREE.Vector3(rayon, longueur, rayon)));
  };
  // Petits morceaux répétés (nœuds de bambou…) : un dessin par forme et par couleur.
  const lots = new Map();
  const pose = (forme, g, materiau, matrice) => { const k = forme + '|' + materiau.uuid; if (!lots.has(k)) lots.set(k, { g, materiau, liste: [] }); lots.get(k).liste.push(matrice); };
  const ajoute = (g, materiau, x, y, z, ry = 0) => { const o = new THREE.Mesh(g, materiau); o.position.set(x, y, z); o.rotation.y = ry; scene.add(o); objets.push(o); return o; };

  /** Position d'un obstacle : d (décalage depuis le milieu) ou cote + bord (distance de son centre à la berge). */
  const ou = (o) => { const p = chemin.a(o.s); const d = o.d ?? (o.cote ? o.cote * (p.largeur / 2 - o.bord) : 0); return chemin.a(o.s, d); };

  const geoCone = geo(new THREE.ConeGeometry(1, 1, 6)); // pique : cône de hauteur 1, rayon 1 (mis à l'échelle)
  const geoCyl = geo(new THREE.CylinderGeometry(1, 1, 1, 12));
  const geoNoeud = geo(new THREE.CylinderGeometry(1.12, 1.12, 0.12, 12));
  const mobiles = []; // obstacles qui bougent : { maj(t) avant un pas de physique, dessin(t) à chaque image, etat() }

  for (const o of liste) {
    typeEnCours = o.type;
    if (o.type === 'bambouEau') {
      // Poteau de bambou planté dans l'eau (vidéo P1 0-2 s) : vert, nœuds plus foncés ; 3 gros à droite, des plus fins à gauche.
      const B = O.bambouEau, p = ou(o), r = o.fin ? B.rayonFin : B.rayon, h = o.fin ? B.hauteurFin : B.hauteur, bas = -1;
      pose('bambou', geoCyl, mat(D.bambou), m4.clone().compose(new THREE.Vector3(p.x, (bas + h) / 2, p.z), new THREE.Quaternion(), new THREE.Vector3(r, h - bas, r)));
      for (let y = 0.5; y < h - 0.2; y += B.noeuds) pose('noeud', geoNoeud, mat(D.bambouNoeud), m4.clone().compose(new THREE.Vector3(p.x, y, p.z), new THREE.Quaternion(), new THREE.Vector3(r, 1, r)));
      coll(R.ColliderDesc.cylinder((h - bas) / 2, r).setTranslation(p.x, (bas + h) / 2, p.z));
    } else if (o.type === 'rouleau') {
      // Rouleau violet à piques blanches, couché au pied de la berge (vidéo P1 3-22 s), bouts verts.
      const Ro = O.rouleau, pts = chemin.berge(o.cote, { s0: o.de, s1: o.a, retrait: Ro.rayon + 0.02, ecart: 0.5 });
      const courbe = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, Ro.hauteur, p.z)));
      const n = Math.max(2, Math.round((o.a - o.de) / 0.5));
      const tube = ajoute(geo(new THREE.TubeGeometry(courbe, n, Ro.rayon, 8, false)), mat(K.rouleau, true), 0, 0, 0);
      tube.userData.obstacle = 'rouleau';
      for (const [i, sens] of [[0, -1], [pts.length - 1, 1]]) { // bouts verts
        const p = pts[i], t = courbe.getTangent(i ? 1 : 0);
        q.setFromUnitVectors(haut, t);
        const bout = new THREE.Mesh(geo(new THREE.CylinderGeometry(Ro.rayon * 0.92, Ro.rayon * 0.92, 0.1, 8)), mat(K.rouleauBout));
        bout.position.set(p.x + t.x * sens * 0.05, Ro.hauteur, p.z + t.z * sens * 0.05); bout.quaternion.copy(q); scene.add(bout); objets.push(bout);
      }
      // Piques : tous les `ecart` m, en 3 rangées (vers l'eau, en biais vers le haut, vers le haut), rangées décalées.
      const L = courbe.getLength(), N = Math.floor(L / Ro.ecart);
      for (let k = 0; k <= N; k++) {
        const u = Math.min(1, (k * Ro.ecart + 0.2) / L), c = courbe.getPointAt(u), t = courbe.getTangentAt(u);
        const ix = -t.z * o.cote, iz = t.x * o.cote; // vers l'intérieur du chenal (perpendiculaire à la berge)
        const angles = k % 2 ? [0.15, 1.25] : [0.7, 1.75];
        for (const a of angles) {
          const dx = ix * Math.cos(a), dz = iz * Math.cos(a), dy = Math.sin(a);
          pique(c.x + dx * Ro.rayon, c.y + dy * Ro.rayon, c.z + dz * Ro.rayon, dx, dy, dz, Ro.piques, Ro.piqueRayon);
        }
      }
      // Collision : des capsules le long du rouleau (un peu plus épaisses que le rouleau : les piques comptent).
      for (let k = 0; k < pts.length - 1; k++) {
        const a = pts[k], b = pts[k + 1], lx = b.x - a.x, lz = b.z - a.z, l = Math.hypot(lx, lz);
        if (l < 1e-3) continue;
        q.setFromUnitVectors(haut, v.set(lx / l, 0, lz / l));
        coll(R.ColliderDesc.capsule(l / 2, Ro.collision).setTranslation((a.x + b.x) / 2, Ro.hauteur, (a.z + b.z) / 2).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
      }
    } else if (o.type === 'poteauPiques') {
      // Poteau sombre hérissé de piques, au pied de la berge (vidéo P1 8 s), chapeau brun-orange.
      const P = O.poteauPiques, p = ou(o), bas = -0.8, h = P.hauteur;
      const g = ajoute(geo(new THREE.BoxGeometry(P.largeur, h - bas, P.epaisseur)), mat(K.poteau), p.x, (h + bas) / 2, p.z, p.cap);
      g.userData.obstacle = 'poteau';
      ajoute(geo(new THREE.BoxGeometry(P.largeur * 1.08, 0.14, P.epaisseur * 1.15)), mat(K.poteauChapeau), p.x, h + 0.07, p.z, p.cap);
      // Piques sur les 4 faces, en quinconce.
      const cx = Math.cos(p.cap), sx = -Math.sin(p.cap), tx = Math.sin(p.cap), tz = Math.cos(p.cap);
      for (let y = 0.25, r = 0; y < h - 0.2; y += 0.42, r++) {
        for (const [ax, az, demi, cote] of [[cx, sx, P.largeur / 2, P.epaisseur], [-cx, -sx, P.largeur / 2, P.epaisseur], [tx, tz, P.epaisseur / 2, P.largeur], [-tx, -tz, P.epaisseur / 2, P.largeur]]) {
          const lat = ax === cx || ax === -cx ? [tx, tz] : [cx, sx];
          for (const f of r % 2 ? [-0.25, 0.25] : [0]) {
            pique(p.x + ax * demi + lat[0] * f * cote, y, p.z + az * demi + lat[1] * f * cote, ax, 0, az, P.piques, P.piqueRayon);
          }
        }
      }
      coll(R.ColliderDesc.cuboid(P.largeur / 2 + P.piques * 0.6, (h - bas) / 2, P.epaisseur / 2 + P.piques * 0.6).setTranslation(p.x, (h + bas) / 2, p.z).setRotation(qY(p.cap)));
    } else if (o.type === 'rocher') {
      // Rocher gris anguleux, posé dans un angle ou au bord (vidéo P1 9-17 s).
      const p = ou(o), t = o.taille, g = geo(new THREE.DodecahedronGeometry(1, 0));
      g.scale(t * 1.25, t * 1.05, t);
      const r = ajoute(g, mat(D.rocher, true), p.x, t * 0.35, p.z, p.cap + 0.6);
      r.userData.obstacle = 'rocher';
      r.updateMatrixWorld();
      const pos = g.attributes.position, pts = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(r.matrixWorld); pts[i * 3] = v.x; pts[i * 3 + 1] = v.y; pts[i * 3 + 2] = v.z; }
      const d = R.ColliderDesc.convexHull(pts);
      if (d) coll(d);
    } else if (o.type === 'bouee') {
      // Bouée rouge à piques blanches, anneau vert à la base et petit bout vert dessus, posée sur l'eau, fixe (réponse 9).
      const B = O.bouee, p = ou(o), r = B[o.taille] || B.moyenne;
      const dome = ajoute(geo(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat(K.bouee), p.x, B.hauteur, p.z);
      dome.scale.y = 0.8; dome.userData.obstacle = 'bouee';
      const anneau = ajoute(geo(new THREE.TorusGeometry(r * 0.98, r * 0.12, 6, 20)), mat(K.boueeVert), p.x, B.hauteur, p.z);
      anneau.rotation.x = Math.PI / 2;
      ajoute(geo(new THREE.SphereGeometry(r * 0.18, 8, 6)), mat(K.boueeVert), p.x, B.hauteur + r * 0.8, p.z);
      for (const [el, n] of [[0.35, 8], [0.95, 5]]) {
        for (let k = 0; k < n; k++) {
          const az = (k / n) * Math.PI * 2 + el, dx = Math.cos(el) * Math.cos(az), dz = Math.cos(el) * Math.sin(az), dy = Math.sin(el);
          pique(p.x + dx * r, B.hauteur + dy * r * 0.8, p.z + dz * r, dx, dy, dz, r * 0.45, r * 0.14);
        }
      }
      coll(R.ColliderDesc.ball(r * 1.05).setTranslation(p.x, B.hauteur - r * 0.25, p.z));
    } else if (o.type === 'borne') {
      // Borne orange dans l'eau près d'une berge (vidéo P1 18-19 s) : cylindre orange, bague jaune, chapeau gris.
      const B = O.borne, p = ou(o), bas = -0.8;
      const c = ajoute(geo(new THREE.CylinderGeometry(B.rayon, B.rayon, B.hauteur - bas, 16)), mat(K.borne), p.x, (B.hauteur + bas) / 2, p.z);
      c.userData.obstacle = 'borne';
      ajoute(geo(new THREE.CylinderGeometry(B.rayon * 1.01, B.rayon * 1.01, 0.22, 16)), mat(K.borneBague), p.x, B.hauteur - 0.11, p.z);
      ajoute(geo(new THREE.CylinderGeometry(B.rayon * 0.62, B.rayon * 0.66, 0.16, 10)), mat(K.borneChapeau), p.x, B.hauteur + 0.08, p.z);
      coll(R.ColliderDesc.cylinder((B.hauteur - bas) / 2, B.rayon).setTranslation(p.x, (B.hauteur + bas) / 2, p.z));
    } else if (o.type === 'pendule') {
      mobiles.push(pendule(o));
    }
  }

  /**
   * Pendule (vidéo P1 10-13 s) : un rondin violet à piques couché EN TRAVERS du chenal (presque d'une berge à l'autre),
   * embouts turquoise au centre orange, tenu à chaque bout par un long bras orange qui pend d'un axe en hauteur, lui aussi
   * en travers du chenal. Il balance d'AVANT en ARRIÈRE (dans le sens du chenal) : au ras de l'eau tout en bas, haut
   * au-dessus du radeau aux deux bouts de sa course (on passe dessous au bon moment). Va-et-vient régulier (sinus),
   * PROVISOIRE (réponse 8). Ses piques tuent : il est mené exactement sur son arc (corps cinématique), sans force.
   */
  function pendule(o) {
    const P = O.pendule, p = chemin.a(o.s), H = P.bras + P.bas; // H : hauteur de l'axe au-dessus de l'eau
    const long = p.largeur - 2 * P.marge;                         // longueur du rondin : la largeur du chenal moins les marges
    const amp = (P.amplitude * Math.PI) / 180, w = (2 * Math.PI) / P.periode, ph = ((o.phase || 0) * Math.PI) / 180;
    const tx = Math.sin(p.cap), tz = Math.cos(p.cap);              // sens du chenal (+ = vers l'avant du parcours)
    const angle = (t) => amp * Math.sin(w * t + ph);               // > 0 : parti vers l'avant
    const centre = (th) => ({ x: p.x + tx * P.bras * Math.sin(th), y: H - P.bras * Math.cos(th), z: p.z + tz * P.bras * Math.sin(th) });
    let thAvant = angle(0), thApres = thAvant;
    const corps = monde.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(centre(thAvant).x, centre(thAvant).y, centre(thAvant).z)
      .setRotation(qY(p.cap)));
    // Forme de collision : un cylindre couché en travers du chenal (axe x du rondin), piques comptées en partie.
    const rCol = P.rayon + P.piques * 0.6, s2 = Math.SQRT1_2;
    coll(R.ColliderDesc.cylinder(long / 2 + 0.15, rCol).setRotation({ x: 0, y: 0, z: s2, w: s2 }), corps);
    // Dessin : un groupe à l'axe (tourné dans le sens du chenal) ; dedans, le balancier qui tourne autour de l'axe (x).
    const gr = new THREE.Group(), balance = new THREE.Group();
    gr.position.set(p.x, H, p.z); gr.rotation.y = p.cap; gr.add(balance); scene.add(gr); objets.push(gr);
    const xb = long / 2 - 0.15; // les bras tiennent le rondin près de ses bouts
    gr.add(new THREE.Mesh(geo(new THREE.BoxGeometry(long + 0.5, 0.5, 0.5)), mat(K.embout, true))); // l'axe, en haut
    for (const sg of [-1, 1]) {
      const bras = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.16, 0.2, P.bras, 8)), mat(K.bras));
      bras.position.set(sg * xb, -P.bras / 2, 0); balance.add(bras);
    }
    // Rondin à 8 pans, couché en travers, embouts turquoise (anneau) avec un centre orange.
    const bout = new THREE.Group();
    bout.position.y = -P.bras; balance.add(bout);
    bout.add(new THREE.Mesh(geo(new THREE.CylinderGeometry(P.rayon, P.rayon, long, 8).rotateZ(Math.PI / 2)), mat(K.rondin, true)));
    for (const sg of [-1, 1]) {
      const e = new THREE.Mesh(geo(new THREE.CylinderGeometry(P.rayon * 1.12, P.rayon * 1.12, 0.3, 8).rotateZ(Math.PI / 2)), mat(K.embout, true));
      e.position.set(sg * (long / 2 + 0.1), 0, 0); bout.add(e);
      const c = new THREE.Mesh(geo(new THREE.CylinderGeometry(P.rayon * 0.55, P.rayon * 0.55, 0.32, 12).rotateZ(Math.PI / 2)), mat(K.emboutCentre));
      c.position.set(sg * (long / 2 + 0.12), 0, 0); bout.add(c);
    }
    // Piques du rondin : rangées tout autour, en quinconce.
    const pr = [], n = Math.floor((long - 0.4) / 0.42);
    for (let k = 0; k <= n; k++) {
      const x = -long / 2 + 0.2 + k * 0.42;
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * Math.PI * 2 + (k % 2 ? Math.PI / 6 : 0), dy = Math.cos(a), dz = Math.sin(a);
        q.setFromUnitVectors(haut, v.set(0, dy, dz));
        pr.push(m4.clone().compose(new THREE.Vector3(x, dy * (P.rayon + P.piques / 2), dz * (P.rayon + P.piques / 2)), q.clone(), new THREE.Vector3(P.piqueRayon, P.piques, P.piqueRayon)));
      }
    }
    const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
    pr.forEach((mm, i) => pp.setMatrixAt(i, mm)); pp.computeBoundingSphere(); bout.add(pp);
    gr.userData.obstacle = 'pendule';
    const dessine = (th) => { balance.rotation.x = -th; }; // rotation autour de x de -th : le rondin part vers +z (l'avant)
    dessine(thAvant);
    return {
      /** Avant un pas (t = temps du monde à la fin du pas) : sa place à la fin de ce pas. */
      maj(t) {
        thAvant = thApres; thApres = angle(t);
        const c = centre(thApres);
        corps.setNextKinematicTranslation(c);
      },
      /** À chaque image : dessiné entre sa place d'avant et d'après le dernier pas (alpha : 0…1). */
      dessin(alpha) { dessine(thAvant + (thApres - thAvant) * alpha); },
      /** Tests : angle (degrés, > 0 = vers l'avant), centre du rondin, son avance le long du chenal (m), sa longueur. */
      etat() {
        const r = corps.translation();
        return { type: 'pendule', s: o.s, angle: (thApres * 180) / Math.PI, x: r.x, y: r.y, z: r.z,
          avance: P.bras * Math.sin(thApres), hauteur: r.y, longueur: long, rayon: rCol, periode: P.periode };
      },
    };
  }

  // Piques et petits morceaux : un dessin chacun.
  if (piques.length) {
    const ip = new THREE.InstancedMesh(geoCone, mat(K.pique), piques.length);
    piques.forEach((m, i) => ip.setMatrixAt(i, m)); ip.computeBoundingSphere(); scene.add(ip); objets.push(ip);
  }
  for (const { g, materiau, liste: l } of lots.values()) {
    const inst = new THREE.InstancedMesh(g, materiau, l.length);
    l.forEach((m, i) => inst.setMatrixAt(i, m)); inst.computeBoundingSphere(); scene.add(inst); objets.push(inst);
  }

  return {
    /** Avant chaque pas de physique : position des obstacles qui bougent à la fin du pas (t = temps du monde, s). */
    maj(t) { for (const o of mobiles) o.maj(t); },
    /** À chaque image : dessin des obstacles qui bougent, entre leur place d'avant et d'après le dernier pas (alpha 0…1). */
    dessin(alpha) { for (const o of mobiles) o.dessin(alpha); },
    /** Tests : état des obstacles qui bougent. */
    etat: (t) => mobiles.map((o) => o.etat(t)),
    /** Vrai si cette forme de collision est un obstacle à piques (le toucher fait éclater le radeau). */
    tue: (c) => tueurs.has(c.handle),
    tueurs: () => tueurs.size,
    nombre: liste.length,
    liberer() {
      for (const o of objets) { scene.remove(o); if (o.dispose) o.dispose(); }
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
