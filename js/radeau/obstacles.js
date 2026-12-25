// Jeu du radeau : les OBSTACLES du parcours (PARCOURS.md, partie 3), physique (Rapier) + dessin (Three.js).
// Retours de l'utilisateur (PROVISOIRES) : toucher des PIQUES fait éclater le radeau (config.obstacles.piques : rouleaux,
// poteaux sombres, bouées, pendule) ; les obstacles sans piques (bambous, rochers, borne) poussent seulement le radeau et
// les hippos ; les bouées et poteaux sont fixes ; les obstacles qui bougent ont un mouvement simple et régulier.
// Section 1 : poteaux de bambou dans l'eau, rouleaux à piques le long des berges, poteaux sombres à piques, rochers gris,
// bouées rouges à piques, borne orange, pendule (rondin à piques en travers du chenal, qui balance d'avant en arrière).
// Section 2 : pilon (disque à dents qui descend jusqu'à l'eau et remonte), portes en « Λ » (deux barres à piques qui
// basculent d'un côté puis de l'autre, en travers du chenal).
// Section 3 : croix (4 bras roses à piques au ras de l'eau, qui tournent à plat autour d'un moyeu), rondins roses à piques
// posés sur l'eau (fixes, réponse 9), grandes bouées. Section 4 : îlots de sable, plaques à clous qui pivotent, demi-anneaux
// couchés à plat, piques sur le dessus, qui tournent comme un balai autour d'un axe vertical au milieu du chenal du ciel
// (SPEC.md §37). Chaque obstacle est posé à la hauteur de l'eau de son endroit (le
// chenal descend sur les toboggans).
// Tailles et mouvements : config.obstacles ; couleurs : config.couleurs.obstacles ; places : js/radeau/parcours.js.
// Les obstacles fixes sont des formes de collision sur un seul corps fixe ; ceux qui bougent sont des corps cinématiques
// menés exactement sur leur mouvement (leurs piques tuent : ils n'ont pas à pousser le radeau).
import { GROUPES, groupes } from './groupes.js';
import { simplifierRangees } from './morceaux.js';

const ENTRE = groupes(GROUPES.obstacle, GROUPES.radeau | GROUPES.hippo); // un obstacle touche le radeau et les hippos

export function creerObstacles({ THREE, R, monde, scene, cfg, chemin, liste, berge = { ep: 1, haut: 0.55 } }) {
  const O = cfg.obstacles, K = cfg.couleurs.obstacles, D = cfg.couleurs.decor;
  const objets = [], geos = [], mats = new Map();
  const mat = (c, plat = false) => { const k = c + plat; if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, flatShading: plat })); return mats.get(k); };
  const geo = (g) => { geos.push(g); return g; };
  const fixe = monde.createRigidBody(R.RigidBodyDesc.fixed());
  // Formes de collision des obstacles à piques (config.obstacles.piques.tuent) : les toucher fait éclater le radeau.
  const tueurs = new Map(), tuent = new Set(O.piques.tuent); // forme de collision → type d'obstacle
  let typeEnCours = '';
  const coll = (desc, corps = fixe) => {
    const c = monde.createCollider(desc.setCollisionGroups(ENTRE).setFriction(0.4).setRestitution(0.2), corps);
    if (tuent.has(typeEnCours)) tueurs.set(c.handle, typeEnCours);
    return c;
  };
  // Objets réutilisés à chaque pas (Rapier recopie la valeur tout de suite) : aucune allocation par image (SPEC.md §44).
  const QY = { x: 0, y: 0, z: 0, w: 1 }, PLACE = { x: 0, y: 0, z: 0 };
  const qY = (a) => { QY.y = Math.sin(a / 2); QY.w = Math.cos(a / 2); return QY; };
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

  /** Position d'un obstacle : d (décalage depuis la ligne du chemin) ou cote + bord (distance de son centre à la berge). */
  const ou = (o) => { const p = chemin.a(o.s); const d = (o.d != null ? o.d : (o.cote ? p.dc + o.cote * (p.largeur / 2 - o.bord) : 0)); return chemin.a(o.s, d); };

  const geoCone = geo(new THREE.ConeGeometry(1, 1, 6)); // pique : cône de hauteur 1, rayon 1 (mis à l'échelle)
  const geoCyl = geo(new THREE.CylinderGeometry(1, 1, 1, 12));
  const geoNoeud = geo(new THREE.CylinderGeometry(1.12, 1.12, 0.12, 12));
  const mobiles = []; // obstacles qui bougent : { maj(t) avant un pas de physique, dessin(t) à chaque image, etat() }

  for (const o of liste) {
    typeEnCours = o.type;
    if (o.type === 'bambouEau') {
      // Poteau de bambou planté dans l'eau (vidéo P1 0-2 s) : vert, nœuds plus foncés ; 3 gros à droite, des plus fins à gauche.
      const B = O.bambouEau, p = ou(o), r = o.fin ? B.rayonFin : B.rayon, h = o.fin ? B.hauteurFin : B.hauteur, bas = -1;
      pose('bambou', geoCyl, mat(D.bambou), m4.clone().compose(new THREE.Vector3(p.x, p.y + (bas + h) / 2, p.z), new THREE.Quaternion(), new THREE.Vector3(r, h - bas, r)));
      for (let y = 0.5; y < h - 0.2; y += B.noeuds) pose('noeud', geoNoeud, mat(D.bambouNoeud), m4.clone().compose(new THREE.Vector3(p.x, p.y + y, p.z), new THREE.Quaternion(), new THREE.Vector3(r, 1, r)));
      coll(R.ColliderDesc.cylinder((h - bas) / 2, r).setTranslation(p.x, p.y + (bas + h) / 2, p.z));
    } else if (o.type === 'rouleau') {
      // Rouleau violet à piques blanches, couché au pied de la berge (vidéo P1 3-22 s), bouts verts.
      const Ro = O.rouleau, pts = chemin.berge(o.cote, { s0: o.de, s1: o.a, retrait: Ro.rayon + 0.02, ecart: 0.5 });
      const courbe = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y + Ro.hauteur, p.z)));
      const n = Math.max(2, Math.round((o.a - o.de) / 0.5));
      // Anneaux alignés (lignes droites) retirés : même forme (SPEC.md §49).
      const tube = ajoute(geo(simplifierRangees(THREE, new THREE.TubeGeometry(courbe, n, Ro.rayon, 8, false), 9, cfg.decor)), mat(K.rouleau, true), 0, 0, 0);
      tube.userData.obstacle = 'rouleau';
      for (const [i, sens] of [[0, -1], [pts.length - 1, 1]]) { // bouts verts
        const p = pts[i], t = courbe.getTangent(i ? 1 : 0);
        q.setFromUnitVectors(haut, t);
        const bout = new THREE.Mesh(geo(new THREE.CylinderGeometry(Ro.rayon * 0.92, Ro.rayon * 0.92, 0.1, 8)), mat(K.rouleauBout));
        bout.position.set(p.x + t.x * sens * 0.05, p.y + Ro.hauteur + t.y * sens * 0.05, p.z + t.z * sens * 0.05); bout.quaternion.copy(q); scene.add(bout); objets.push(bout);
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
        const a = pts[k], b = pts[k + 1], lx = b.x - a.x, ly = b.y - a.y, lz = b.z - a.z, l = Math.hypot(lx, ly, lz);
        if (l < 1e-3) continue;
        q.setFromUnitVectors(haut, v.set(lx / l, ly / l, lz / l));
        coll(R.ColliderDesc.capsule(l / 2, Ro.collision).setTranslation((a.x + b.x) / 2, (a.y + b.y) / 2 + Ro.hauteur, (a.z + b.z) / 2).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
      }
    } else if (o.type === 'poteauPiques') {
      // Poteau sombre hérissé de piques, au pied de la berge (vidéo P1 8 s), chapeau brun-orange.
      const P = O.poteauPiques, p = ou(o), bas = -0.8, h = P.hauteur;
      const g = ajoute(geo(new THREE.BoxGeometry(P.largeur, h - bas, P.epaisseur)), mat(K.poteau), p.x, p.y + (h + bas) / 2, p.z, p.cap);
      g.userData.obstacle = 'poteau';
      ajoute(geo(new THREE.BoxGeometry(P.largeur * 1.08, 0.14, P.epaisseur * 1.15)), mat(K.poteauChapeau), p.x, p.y + h + 0.07, p.z, p.cap);
      // Piques sur les 4 faces, en quinconce.
      const cx = Math.cos(p.cap), sx = -Math.sin(p.cap), tx = Math.sin(p.cap), tz = Math.cos(p.cap);
      for (let y = 0.25, r = 0; y < h - 0.2; y += 0.42, r++) {
        for (const [ax, az, demi, cote] of [[cx, sx, P.largeur / 2, P.epaisseur], [-cx, -sx, P.largeur / 2, P.epaisseur], [tx, tz, P.epaisseur / 2, P.largeur], [-tx, -tz, P.epaisseur / 2, P.largeur]]) {
          const lat = ax === cx || ax === -cx ? [tx, tz] : [cx, sx];
          for (const f of r % 2 ? [-0.25, 0.25] : [0]) {
            pique(p.x + ax * demi + lat[0] * f * cote, p.y + y, p.z + az * demi + lat[1] * f * cote, ax, 0, az, P.piques, P.piqueRayon);
          }
        }
      }
      coll(R.ColliderDesc.cuboid(P.largeur / 2 + P.piques * 0.6, (h - bas) / 2, P.epaisseur / 2 + P.piques * 0.6).setTranslation(p.x, p.y + (h + bas) / 2, p.z).setRotation(qY(p.cap)));
    } else if (o.type === 'rocher') {
      // Rocher gris anguleux, posé dans un angle ou au bord (vidéo P1 9-17 s).
      const p = ou(o), t = o.taille, g = geo(new THREE.DodecahedronGeometry(1, 0));
      g.scale(t * 1.25, t * 1.05, t);
      const r = ajoute(g, mat(D.rocher, true), p.x, p.y + t * 0.35, p.z, p.cap + 0.6);
      r.userData.obstacle = 'rocher';
      r.updateMatrixWorld();
      const pos = g.attributes.position, pts = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(r.matrixWorld); pts[i * 3] = v.x; pts[i * 3 + 1] = v.y; pts[i * 3 + 2] = v.z; }
      const d = R.ColliderDesc.convexHull(pts);
      if (d) coll(d);
    } else if (o.type === 'falaise') {
      // Falaise de rochers gris (vidéo P2 43-47 s) : gros blocs gris anguleux empilés au bord de l'eau, du vide jusqu'à
      // plusieurs mètres au-dessus (même gris que les rochers du décor). Elle pousse sans tuer.
      const F = O.falaise, p0 = chemin.a(o.s), cote = o.cote || 1, p = chemin.a(o.s, p0.dc + cote * (p0.largeur / 2));
      const gr = new THREE.Group(); gr.position.set(p.x, p.y, p.z); gr.rotation.y = p.cap; scene.add(gr); objets.push(gr);
      gr.userData.obstacle = 'falaise';
      const g = geo(new THREE.DodecahedronGeometry(1, 0)), pos = g.attributes.position, blocs = [];
      F.blocs.forEach(([le, dehors, bas, haut, long, ep], k) => { // repère du groupe : x = à gauche, z = vers l'avant
        const b = new THREE.Mesh(g, mat(D.rocher, true));
        b.scale.set(ep / 2, (haut - bas) / 2, long / 2); b.position.set(cote * dehors, (haut + bas) / 2, le); b.rotation.y = 0.45 * k + 0.25;
        gr.add(b); blocs.push(b);
      });
      // Collée au bord : le point du bloc le plus avancé vers l'eau est à `recul` m du bord.
      let min = Infinity;
      for (const b of blocs) { b.updateMatrix(); for (let i = 0; i < pos.count; i++) min = Math.min(min, cote * v.fromBufferAttribute(pos, i).applyMatrix4(b.matrix).x); }
      for (const b of blocs) b.position.x += cote * (F.recul - min);
      gr.updateMatrixWorld(true);
      const pts = [];
      for (const b of blocs) for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(b.matrixWorld); pts.push(v.x, v.y, v.z); }
      const d = R.ColliderDesc.convexHull(new Float32Array(pts));
      if (d) coll(d);
    } else if (o.type === 'marteau' && o.modele) {
      marteau8(o);
    } else if (o.type === 'marteau') {
      // Grand marteau (vidéo P2 49-52 s), FIXE (on ne le voit pas bouger) : tête couchée dans le sens du chenal, juste
      // au-delà du bord de l'eau (`cote`), à hauteur des hippos ; face avant gris foncé à croix rouge vers l'amont, corps
      // rouge, face arrière à piques ; manche orange vers le chenal, bout turquoise. La tête tue, le manche pousse.
      const M = O.marteau, cote = o.cote || 1, p0 = chemin.a(o.s), p = chemin.a(o.s, p0.dc + cote * (p0.largeur / 2));
      const [Lt, Rt] = M.tete, [Lm, Rm] = M.manche, xt = cote * (M.ecart + Rt); // repère du groupe : x = à gauche, z = vers l'avant
      const gr = new THREE.Group(); gr.position.set(p.x, p.y + M.hauteur, p.z); gr.rotation.y = p.cap; scene.add(gr); objets.push(gr);
      gr.userData.obstacle = 'marteau';
      const piece = (g, couleur, x, y, z) => { const m = new THREE.Mesh(geo(g), mat(couleur)); m.position.set(x, y, z); gr.add(m); return m; };
      const avant = Lt * 0.38; // épaisseur de la face avant gris foncé
      piece(new THREE.CylinderGeometry(Rt, Rt, Lt - avant, 16).rotateX(Math.PI / 2), K.marteauRouge, xt, 0, avant / 2);
      piece(new THREE.CylinderGeometry(Rt * 1.02, Rt * 1.02, avant, 16).rotateX(Math.PI / 2), K.marteauTete, xt, 0, -(Lt - avant) / 2);
      for (const [w, h] of [[Rt * 1.15, Rt * 0.42], [Rt * 0.42, Rt * 1.15]]) piece(new THREE.BoxGeometry(w, h, 0.06), K.marteauRouge, xt, 0, -Lt / 2 - 0.02);
      const xm = xt - cote * (Rt + Lm / 2); // milieu du manche (il part de la tête vers le chenal)
      piece(new THREE.CylinderGeometry(Rm, Rm, Lm + Rt, 8).rotateZ(Math.PI / 2), K.marteauManche, xm + cote * Rt / 2, 0, 0);
      piece(new THREE.SphereGeometry(M.bout, 12, 8), K.marteauBout, xt - cote * (Rt + Lm), 0, 0).scale.set(1.25, 0.8, 1);
      // Piques de la face arrière (vidéo P2 52,4 s) : une au centre, un anneau autour.
      const pr = [], arr = new THREE.Vector3(0, 0, 1);
      q.setFromUnitVectors(haut, arr);
      for (const [r, n] of [[0, 1], [Rt * 0.6, 7]]) {
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2;
          pr.push(m4.clone().compose(new THREE.Vector3(xt + r * Math.cos(a), r * Math.sin(a), Lt / 2 + M.piques / 2), q.clone(), new THREE.Vector3(M.piqueRayon, M.piques, M.piqueRayon)));
        }
      }
      const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
      pr.forEach((mm, i) => pp.setMatrixAt(i, mm)); pp.computeBoundingSphere(); gr.add(pp);
      // Collisions, dans le repère du monde : la tête (cylindre couché dans le sens du chenal), puis le manche (sans piques).
      gr.updateMatrixWorld(true);
      const e = new THREE.Euler(), cTete = gr.localToWorld(new THREE.Vector3(xt, 0, M.piques * 0.2));
      q.setFromEuler(e.set(Math.PI / 2, p.cap, 0, 'YXZ'));
      coll(R.ColliderDesc.cylinder(Lt / 2 + M.piques * 0.2, Rt).setTranslation(cTete.x, cTete.y, cTete.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
      typeEnCours = '';
      const cManche = gr.localToWorld(new THREE.Vector3(xt - cote * (Rt + Lm / 2), 0, 0));
      q.setFromEuler(e.set(0, p.cap, Math.PI / 2, 'YXZ'));
      coll(R.ColliderDesc.capsule(Lm / 2, Math.max(Rm, M.bout)).setTranslation(cManche.x, cManche.y, cManche.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
    } else if (o.type === 'bouee') {
      // Bouée rouge à piques blanches, anneau vert à la base et petit bout vert dessus, posée sur l'eau, fixe (réponse 9).
      const B = O.bouee, p = ou(o), r = B[o.taille] || B.moyenne, y0 = p.y + B.hauteur;
      const dome = ajoute(geo(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat(K.bouee), p.x, y0, p.z);
      dome.scale.y = 0.8; dome.userData.obstacle = 'bouee';
      const anneau = ajoute(geo(new THREE.TorusGeometry(r * 0.98, r * 0.12, 6, 20)), mat(K.boueeVert), p.x, y0, p.z);
      anneau.rotation.x = Math.PI / 2;
      ajoute(geo(new THREE.SphereGeometry(r * 0.18, 8, 6)), mat(K.boueeVert), p.x, y0 + r * 0.8, p.z);
      for (const [el, n] of [[0.35, 8], [0.95, 5]]) {
        for (let k = 0; k < n; k++) {
          const az = (k / n) * Math.PI * 2 + el, dx = Math.cos(el) * Math.cos(az), dz = Math.cos(el) * Math.sin(az), dy = Math.sin(el);
          pique(p.x + dx * r, y0 + dy * r * 0.8, p.z + dz * r, dx, dy, dz, r * 0.45, r * 0.14);
        }
      }
      coll(R.ColliderDesc.ball(r * 1.05).setTranslation(p.x, y0 - r * 0.25, p.z));
    } else if (o.type === 'borne') {
      // Borne orange dans l'eau près d'une berge (vidéo P1 18-19 s) : cylindre orange, bague jaune, chapeau gris.
      const B = O.borne, p = ou(o), bas = -0.8;
      const c = ajoute(geo(new THREE.CylinderGeometry(B.rayon, B.rayon, B.hauteur - bas, 16)), mat(K.borne), p.x, p.y + (B.hauteur + bas) / 2, p.z);
      c.userData.obstacle = 'borne';
      ajoute(geo(new THREE.CylinderGeometry(B.rayon * 1.01, B.rayon * 1.01, 0.22, 16)), mat(K.borneBague), p.x, p.y + B.hauteur - 0.11, p.z);
      ajoute(geo(new THREE.CylinderGeometry(B.rayon * 0.62, B.rayon * 0.66, 0.16, 10)), mat(K.borneChapeau), p.x, p.y + B.hauteur + 0.08, p.z);
      coll(R.ColliderDesc.cylinder((B.hauteur - bas) / 2, B.rayon).setTranslation(p.x, p.y + (B.hauteur + bas) / 2, p.z));
    } else if (o.type === 'pendule') {
      mobiles.push(pendule(o));
    } else if (o.type === 'pilon') {
      mobiles.push(pilon(o));
    } else if (o.type === 'porte') {
      mobiles.push(porte(o));
    } else if (o.type === 'croix') {
      mobiles.push(croix(o));
    } else if (o.type === 'plaque') {
      mobiles.push(plaque(o));
    } else if (o.type === 'anneau') {
      mobiles.push(anneau(o));
    } else if (o.type === 'barriere') {
      mobiles.push(barriere(o));
    } else if (o.type === 'ilot') {
      // Îlot de sable bordé de turquoise (vidéo P1 56-60 s) : forme ronde un peu irrégulière (la même à chaque partie), dessus
      // plat, bord turquoise jusque sous l'eau. Il pousse le radeau et les hippos (pas de piques).
      const I = O.ilot, p = ou(o), a = p.cap + ((o.angle || 0) * Math.PI) / 180, n = I.cotes, yH = p.y + I.hauteur, yB = p.y - I.dessous;
      let gr = (Math.round(o.s * 97) % 2147483646) + 1; const h = () => (gr = (gr * 16807) % 2147483647) / 2147483647;
      const tour = [];
      for (let k = 0; k < n; k++) {
        const t = (k / n) * Math.PI * 2, f = 1 + (h() - 0.5) * 2 * I.irregulier, lx = (Math.sin(t) * o.large * f) / 2, lz = (Math.cos(t) * o.long * f) / 2;
        tour.push([p.x + lx * Math.cos(a) + lz * Math.sin(a), p.z - lx * Math.sin(a) + lz * Math.cos(a)]);
      }
      // Sens du tour : dessus tourné vers le haut, bord vers l'extérieur (sinon ces faces ne seraient pas dessinées).
      const [ax, az] = tour[0], [bx, bz] = tour[1];
      if ((az - p.z) * (bx - p.x) - (ax - p.x) * (bz - p.z) < 0) tour.reverse();
      const dessus = [], bord = [];
      tour.forEach(([x, z], k) => {
        const [x2, z2] = tour[(k + 1) % n];
        dessus.push(p.x, yH, p.z, x, yH, z, x2, yH, z2);
        bord.push(x, yH, z, x, yB, z, x2, yH, z2, x2, yH, z2, x, yB, z, x2, yB, z2);
      });
      for (const [pos, c] of [[dessus, K.ilotSable], [bord, K.ilotBord]]) {
        const g = geo(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
        const m = ajoute(g, mat(c, true), 0, 0, 0); m.userData.obstacle = 'ilot';
      }
      const pts = new Float32Array(n * 6);
      tour.forEach(([x, z], k) => pts.set([x - p.x, yH - p.y, z - p.z, x - p.x, yB - p.y, z - p.z], k * 6));
      coll(R.ColliderDesc.convexHull(pts).setTranslation(p.x, p.y, p.z));
    } else if (o.type === 'rondin' && o.courbe) {
      rondinCourbe(o);
    } else if (o.type === 'rondin') {
      // Rondin rose à piques posé sur l'eau, fixe (vidéo P1 48-53 s, réponse 9), en biais (`angle`, degrés, par rapport
      // au sens du chenal, + = sa tête part vers la gauche).
      const Rd = O.rondin, p = ou(o), L = o.longueur || Rd.longueur, a = p.cap + ((o.angle || 0) * Math.PI) / 180;
      const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), gr = new THREE.Group();
      gr.position.set(p.x, p.y + Rd.hauteur, p.z); scene.add(gr); objets.push(gr);
      gr.userData.obstacle = 'rondin';
      const pr = brasRose(gr, dir.clone().multiplyScalar(-L / 2), dir, L, true, true);
      const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
      pr.forEach((mm, i) => pp.setMatrixAt(i, mm)); pp.computeBoundingSphere(); gr.add(pp);
      q.setFromUnitVectors(haut, dir);
      const rCol = Rd.rayon + O.croix.piques * 0.6;
      coll(R.ColliderDesc.capsule(Math.max(0.01, L / 2 - rCol), rCol).setTranslation(p.x, p.y + Rd.hauteur, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
    }
  }

  /**
   * Un bras rose à piques (croix qui tournent, rondins posés sur l'eau ; vidéo P2 25 s de près) : un gros cylindre rose
   * de `L` m depuis `debut` (Vector3, dans le groupe `gr`) dans la direction `dir` (horizontale), des cordes orange
   * enroulées au bout (et au début si `deuxBouts`), une pointe blanche au bout (et au début si `deuxBouts`), des piques
   * blanches en rangées le long du dessus et des côtés (tout autour si `autour` : rondin suspendu, vu aussi par en dessous).
   * → matrices des piques (dans le groupe), à dessiner ensemble.
   */
  function brasRose(gr, debut, dir, L, pointe = true, deuxBouts = false, autour = false) {
    const C = O.croix, r = C.rayon, side = new THREE.Vector3(-dir.z, 0, dir.x), centre = debut.clone().addScaledVector(dir, L / 2);
    q.setFromUnitVectors(haut, dir);
    const corpsBras = new THREE.Mesh(geoCyl, mat(K.croixBras));
    corpsBras.position.copy(centre); corpsBras.quaternion.copy(q); corpsBras.scale.set(r, L, r); gr.add(corpsBras);
    const bouts = deuxBouts ? [0, 1] : [1];
    const pr = [];
    for (const b of bouts) {
      const sens = b ? 1 : -1, bout = debut.clone().addScaledVector(dir, b * L);
      for (const k of [0.12, 0.3]) { // deux tours de corde orange près du bout
        const c = new THREE.Mesh(geoCyl, mat(K.croixCorde));
        c.position.copy(bout).addScaledVector(dir, -sens * k); c.quaternion.copy(q); c.scale.set(r * 1.08, 0.09, r * 1.08); gr.add(c);
      }
      if (pointe) { // pointe blanche au bout, vers l'extérieur
        const qq = new THREE.Quaternion().setFromUnitVectors(haut, v.copy(dir).multiplyScalar(sens));
        pr.push(m4.clone().compose(bout.clone().addScaledVector(dir, sens * C.piques * 0.6), qq, new THREE.Vector3(r * 0.45, C.piques * 1.3, r * 0.45)));
      }
    }
    // Piques en rangées (dessus, et en biais des deux côtés), rangées décalées une sur deux.
    const n = Math.max(1, Math.floor((L - 0.5) / C.ecart));
    for (let k = 0; k <= n; k++) {
      const c = debut.clone().addScaledVector(dir, 0.25 + (k * (L - 0.5)) / n);
      const tour = autour ? [0, 1, 2, 3].map((j) => (j * Math.PI) / 2 + (k % 2 ? Math.PI / 4 : 0)) : null;
      for (const ph of tour || (k % 2 ? [Math.PI / 2, 0.15, Math.PI - 0.15] : [Math.PI / 3, (2 * Math.PI) / 3])) {
        const d = side.clone().multiplyScalar(Math.cos(ph)).add(v.set(0, Math.sin(ph), 0)).normalize();
        const qq = new THREE.Quaternion().setFromUnitVectors(haut, d);
        pr.push(m4.clone().compose(c.clone().addScaledVector(d, r + C.piques / 2), qq, new THREE.Vector3(C.piqueRayon, C.piques, C.piqueRayon)));
      }
    }
    return pr;
  }

  /**
   * Rondin rose à piques COURBÉ, posé sur l'eau, fixe (section 8, vidéo P2 71,5-73,5 s : les deux rondins de la porte).
   * Sa corde (droite d'un bout à l'autre, `longueur` m) suit le sens du chenal (ou `angle`, comme un rondin droit), son
   * milieu à `d` ; `courbe` (m) : de combien le milieu de l'arc s'écarte de la corde (+ = vers la gauche). Même dessin que
   * les bras des croix (cordes orange et pointe blanche aux deux bouts, piques en rangées) ; collision : 4 capsules.
   */
  function rondinCourbe(o) {
    const Rd = O.rondin, C = O.croix, p = ou(o), L = o.longueur || Rd.longueur, a = p.cap + ((o.angle || 0) * Math.PI) / 180, f = o.courbe;
    const dir = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), cote = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)); // cote = gauche
    const Ra = (L * L) / 4 / (2 * Math.abs(f)) + Math.abs(f) / 2, y0 = p.y + Rd.hauteur;
    const au = (t) => new THREE.Vector3(p.x, y0, p.z).addScaledVector(dir, t).addScaledVector(cote, Math.sign(f) * (Math.sqrt(Ra * Ra - t * t) - (Ra - Math.abs(f))));
    const tangente = (t) => { const e = 0.01; return au(t + e).sub(au(t - e)).normalize(); };
    const gr = new THREE.Group(); scene.add(gr); objets.push(gr);
    gr.userData.obstacle = 'rondin';
    const n = 12, pts = []; for (let k = 0; k <= n; k++) pts.push(au(-L / 2 + (k * L) / n));
    gr.add(new THREE.Mesh(geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, C.rayon, 10, false)), mat(K.croixBras)));
    const pr = [];
    for (const b of [-1, 1]) {
      const bout = au((b * L) / 2), t = tangente((b * L) / 2), qb = new THREE.Quaternion().setFromUnitVectors(haut, t);
      for (const k of [0.12, 0.3]) { // deux tours de corde orange près de chaque bout
        const c = new THREE.Mesh(geoCyl, mat(K.croixCorde));
        c.position.copy(bout).addScaledVector(t, -b * k); c.quaternion.copy(qb); c.scale.set(C.rayon * 1.08, 0.09, C.rayon * 1.08); gr.add(c);
      }
      const qq = new THREE.Quaternion().setFromUnitVectors(haut, t.clone().multiplyScalar(b)); // pointe blanche vers l'extérieur
      pr.push(m4.clone().compose(bout.clone().addScaledVector(t, b * C.piques * 0.6), qq, new THREE.Vector3(C.rayon * 0.45, C.piques * 1.3, C.rayon * 0.45)));
    }
    const nr = Math.max(1, Math.floor((L - 0.5) / C.ecart));
    for (let k = 0; k <= nr; k++) {
      const tt = -L / 2 + 0.25 + (k * (L - 0.5)) / nr, c = au(tt), t = tangente(tt), side = new THREE.Vector3(-t.z, 0, t.x);
      for (const ph of k % 2 ? [Math.PI / 2, 0.15, Math.PI - 0.15] : [Math.PI / 3, (2 * Math.PI) / 3]) {
        const dd = side.clone().multiplyScalar(Math.cos(ph)).add(v.set(0, Math.sin(ph), 0)).normalize();
        pr.push(m4.clone().compose(c.clone().addScaledVector(dd, C.rayon + C.piques / 2), new THREE.Quaternion().setFromUnitVectors(haut, dd), new THREE.Vector3(C.piqueRayon, C.piques, C.piqueRayon)));
      }
    }
    const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
    pr.forEach((mm, i) => pp.setMatrixAt(i, mm)); pp.computeBoundingSphere(); gr.add(pp);
    const rCol = Rd.rayon + C.piques * 0.6;
    for (let k = 0; k < 4; k++) {
      const a0 = au(-L / 2 + (k * L) / 4), a1 = au(-L / 2 + ((k + 1) * L) / 4), m = a0.clone().add(a1).multiplyScalar(0.5), d = a1.clone().sub(a0);
      q.setFromUnitVectors(haut, d.clone().normalize());
      coll(R.ColliderDesc.capsule(Math.max(0.01, d.length() / 2), rCol).setTranslation(m.x, m.y, m.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
    }
  }

  /**
   * Marteaux de la section 8 (vidéo P2 75,7-77,4 s), FIXES : `modele` 'sombre' ou 'gris' (config.obstacles.marteau).
   * Tête couchée dans le sens du chenal, au-delà du bord de l'eau (`cote`, `ecart`), manche qui monte en biais
   * (`penche` : + vers le milieu du chenal, − vers l'extérieur) jusqu'au bout turquoise. Sombre : piques blanches tout autour, sangles orange en croix, collier rose ;
   * la tête tue, le manche pousse. Gris : tête à pans, sans piques ; tout pousse seulement.
   */
  function marteau8(o) {
    const M0 = O.marteau, M = M0[o.modele], sombre = o.modele === 'sombre', cote = o.cote || 1;
    const p0 = chemin.a(o.s), p = chemin.a(o.s, p0.dc + cote * (p0.largeur / 2));
    const [Lt, Rt] = M.tete, [Lm, Rm] = M.manche, xt = cote * (M.ecart + Rt), pn = (M.penche * Math.PI) / 180;
    const gr = new THREE.Group(); gr.position.set(p.x, p.y + M.hauteur, p.z); gr.rotation.y = p.cap; scene.add(gr); objets.push(gr);
    gr.userData.obstacle = 'marteau';
    const piece = (g, couleur, x, y, z, plat = false) => { const m = new THREE.Mesh(geo(g), mat(couleur, plat)); m.position.set(x, y, z); gr.add(m); return m; };
    // Tête : cylindre couché dans le sens du chenal (axe z du groupe).
    piece(new THREE.CylinderGeometry(Rt, Rt, Lt, sombre ? 18 : M.faces).rotateX(Math.PI / 2), sombre ? K.marteauSombre : K.marteauGris, xt, 0, 0, !sombre);
    // Manche : part du haut de la tête et monte en biais (`penche`) ; bout turquoise.
    const md = new THREE.Vector3(-cote * Math.sin(pn), Math.cos(pn), 0), base = new THREE.Vector3(xt, Rt * 0.8, 0);
    const mm = piece(new THREE.CylinderGeometry(Rm, Rm, Lm, 8), K.marteauManche, 0, 0, 0);
    mm.position.copy(base).addScaledVector(md, Lm / 2); mm.quaternion.setFromUnitVectors(haut, md);
    piece(new THREE.SphereGeometry(M0.bout, 12, 8), K.marteauBout, 0, 0, 0).position.copy(base).addScaledVector(md, Lm);
    if (sombre) {
      const [hc, rc] = M.collier, col = piece(new THREE.CylinderGeometry(rc, rc, hc, 14), K.marteauCollier, 0, 0, 0);
      col.position.copy(base).addScaledVector(md, hc / 2 + Rt * 0.15); col.quaternion.setFromUnitVectors(haut, md);
      // Deux sangles en croix autour de la tête : anneaux penchés de ± inclinaison, étirés pour rester collés au cylindre.
      const inc = (M.inclinaison * Math.PI) / 180;
      for (const sg of [-1, 1]) {
        const g = new THREE.TorusGeometry(Rt + M.sangle * 0.4, M.sangle, 6, 40).scale(1, 1 / Math.cos(inc), 1).rotateX(sg * inc);
        piece(g, K.marteauSangle, xt, 0, 0);
      }
      // Piques blanches tout autour du cylindre (3 rangées en quinconce) et sur les deux faces (une au centre, 5 autour).
      const pr = [], pq = (x, y, z, dx, dy, dz) => {
        const d = v.set(dx, dy, dz).normalize();
        pr.push(m4.clone().compose(new THREE.Vector3(x + d.x * M0.piques / 2, y + d.y * M0.piques / 2, z + d.z * M0.piques / 2), new THREE.Quaternion().setFromUnitVectors(haut, d), new THREE.Vector3(M0.piqueRayon, M0.piques, M0.piqueRayon)));
      };
      for (const [k, z] of [[0, -Lt / 3], [1, 0], [0, Lt / 3]]) {
        for (let j = 0; j < 8; j++) {
          const an = (j / 8) * Math.PI * 2 + (k ? Math.PI / 8 : 0), dx = Math.cos(an), dy = Math.sin(an);
          if (dy > 0.75 && Math.abs(dx) < 0.5) continue; // pas de pique là où entre le manche
          pq(xt + dx * Rt, dy * Rt, z, dx, dy, 0);
        }
      }
      for (const sz of [-1, 1]) {
        pq(xt, 0, sz * Lt / 2, 0, 0, sz);
        for (let j = 0; j < 5; j++) { const an = (j / 5) * Math.PI * 2; pq(xt + Math.cos(an) * Rt * 0.6, Math.sin(an) * Rt * 0.6, sz * Lt / 2, 0, 0, sz); }
      }
      const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
      pr.forEach((m, i) => pp.setMatrixAt(i, m)); pp.computeBoundingSphere(); gr.add(pp);
    }
    // Collisions, dans le repère du monde : la tête (cylindre couché, piques comptées en partie), puis le manche.
    if (!sombre) typeEnCours = '';
    gr.updateMatrixWorld(true);
    const e = new THREE.Euler(), cTete = gr.localToWorld(new THREE.Vector3(xt, 0, 0));
    q.setFromEuler(e.set(Math.PI / 2, p.cap, 0, 'YXZ'));
    const rTete = Rt + (sombre ? M0.piques * 0.5 : 0);
    coll(R.ColliderDesc.cylinder(Lt / 2 + (sombre ? M0.piques * 0.5 : 0), rTete).setTranslation(cTete.x, cTete.y, cTete.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
    typeEnCours = '';
    const cManche = gr.localToWorld(base.clone().addScaledVector(md, Lm / 2)), dMonde = md.clone().applyQuaternion(gr.quaternion);
    q.setFromUnitVectors(haut, dMonde);
    coll(R.ColliderDesc.capsule(Lm / 2, Rm).setTranslation(cManche.x, cManche.y, cManche.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
  }

  /**
   * Plaque à clous (vidéo P1 57-59 s) : planche grise couverte de clous blancs sur ses deux faces, accrochée à un poteau
   * sombre (dessus orange) planté au bord de l'eau (`cote` + `bord` dans parcours.js). Elle pivote autour du poteau comme
   * une porte, de `ferme` (le long de la berge, vers l'aval) à `ouvert` degrés (en travers du chenal) et retour : va-et-vient
   * régulier (réponse 8), `phase` en degrés. Corps cinématique ; ses clous tuent, son poteau pousse seulement.
   */
  function plaque(o) {
    const Pq = O.plaque, p = ou(o), cote = o.cote || 1, w = (2 * Math.PI) / Pq.periode, ph = ((o.phase || 0) * Math.PI) / 180;
    const ouverture = (t) => ((Pq.ferme + (Pq.ouvert - Pq.ferme) * (1 - Math.cos(w * t + ph)) / 2) * Math.PI) / 180; // 0 = le long de la berge
    const lacet = (th) => p.cap - cote * th; // direction de la planche (vers le milieu du chenal quand elle s'ouvre)
    let aAvant = ouverture(0), aApres = aAvant;
    const corps = monde.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y, p.z).setRotation(qY(lacet(aAvant))));
    const zc = Pq.poteau + Pq.longueur / 2, yc = Pq.bas + Pq.hauteur / 2;
    coll(R.ColliderDesc.cuboid(Pq.epaisseur / 2 + Pq.clou * 0.6, Pq.hauteur / 2, Pq.longueur / 2).setTranslation(0, yc, zc), corps);
    const gr = new THREE.Group(), tourne = new THREE.Group();
    tourne.userData.bouge = true; // tourne : ses pièces sont fusionnées entre elles, pas avec le reste (morceaux.js)
    gr.position.set(p.x, p.y, p.z); gr.add(tourne); scene.add(gr); objets.push(gr);
    gr.userData.obstacle = 'plaque';
    const planche = new THREE.Mesh(geo(new THREE.BoxGeometry(Pq.epaisseur, Pq.hauteur, Pq.longueur)), mat(K.plaque, true));
    planche.position.set(0, yc, zc); tourne.add(planche);
    // Clous blancs sur les deux faces, en rangées décalées.
    const pr = [], nC = Math.floor((Pq.longueur - 0.2) / Pq.ecart);
    for (let r = 0; r < Pq.rangs; r++) {
      const y = Pq.bas + (Pq.hauteur * (r + 0.5)) / Pq.rangs;
      for (let k = 0; k < nC; k++) {
        const z = Pq.poteau + 0.2 + (k + (r % 2 ? 0.75 : 0.25)) * ((Pq.longueur - 0.2) / nC);
        for (const sx of [1, -1]) {
          q.setFromUnitVectors(haut, v.set(sx, 0, 0));
          pr.push(m4.clone().compose(new THREE.Vector3(sx * (Pq.epaisseur / 2 + Pq.clou / 2), y, z), q.clone(), new THREE.Vector3(Pq.clouRayon, Pq.clou, Pq.clouRayon)));
        }
      }
    }
    const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
    pr.forEach((mm, i) => pp.setMatrixAt(i, mm)); pp.computeBoundingSphere(); tourne.add(pp);
    // Le poteau (fixe) : sombre, dessus orange ; il pousse sans tuer.
    const poteau = new THREE.Mesh(geoCyl, mat(K.plaquePoteau, true)); poteau.scale.set(Pq.poteau, Pq.poteauHaut + 1, Pq.poteau); poteau.position.y = (Pq.poteauHaut - 1) / 2; gr.add(poteau);
    const chapeau = new THREE.Mesh(geoCyl, mat(K.plaqueHaut, true)); chapeau.scale.set(Pq.poteau * 1.04, 0.22, Pq.poteau * 1.04); chapeau.position.y = Pq.poteauHaut + 0.11; gr.add(chapeau);
    const type = typeEnCours; typeEnCours = '';
    coll(R.ColliderDesc.cylinder((Pq.poteauHaut + 1) / 2, Pq.poteau).setTranslation(p.x, p.y + (Pq.poteauHaut - 1) / 2, p.z));
    typeEnCours = type;
    const dessine = (th) => { tourne.rotation.y = lacet(th); };
    dessine(aAvant);
    return {
      maj(t) { aAvant = aApres; aApres = ouverture(t); corps.setNextKinematicRotation(qY(lacet(aApres))); },
      dessin(alpha) { dessine(aAvant + (aApres - aAvant) * alpha); },
      /** Tests : ouverture (degrés, 0 = le long de la berge, 90 = en travers), bout de la planche (x, z), côté, période. */
      etat() {
        const r = corps.translation(), l = lacet(aApres), L = Pq.poteau + Pq.longueur;
        return { type: 'plaque', s: o.s, x: r.x, y: r.y, z: r.z, cote, angle: (aApres * 180) / Math.PI, bout: { x: r.x + Math.sin(l) * L, z: r.z + Math.cos(l) * L },
          longueur: Pq.longueur, periode: Pq.periode, ferme: Pq.ferme, ouvert: Pq.ouvert };
      },
    };
  }

  /**
   * Barrière (vidéo P2 4-14 s, section 5, SPEC.md §39) : un rondin rose à piques suspendu EN TRAVERS du chenal à hauteur
   * des hippos, qui pivote à plat autour de son bout posé au bord de l'eau (`cote` dans parcours.js : +1 = pivot à gauche).
   * Fermé (0°) = en travers ; ouvert = rabattu le long de son bord vers l'aval (`ouvert` degrés de config). Va-et-vient
   * régulier (cosinus, réponse 8), `phase` en degrés (0 : fermé à t = 0). Corps cinématique ; ses piques tuent.
   */
  function barriere(o) {
    const B = O.barriere, C = O.croix, cote = o.cote || 1, w = (2 * Math.PI) / B.periode, ph = ((o.phase || 0) * Math.PI) / 180;
    const p0 = chemin.a(o.s), p = chemin.a(o.s, p0.dc + cote * (p0.largeur / 2 + B.recul)), y0 = p.y + B.hauteur, L = B.longueur;
    const ouverture = (t) => ((B.ouvert * (1 - Math.cos(w * t + ph))) / 2) * (Math.PI / 180); // 0 = en travers
    const lacet = (th) => p0.cap - cote * (Math.PI / 2 - th); // direction du rondin, du pivot vers son bout
    let aAvant = ouverture(0), aApres = aAvant;
    const corps = monde.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, y0, p.z).setRotation(qY(lacet(aAvant))));
    const rCol = C.rayon + C.piques * 0.6, s45 = Math.SQRT1_2;
    coll(R.ColliderDesc.capsule(Math.max(0.01, L / 2 - rCol), rCol).setTranslation(0, 0, L / 2).setRotation({ x: s45, y: 0, z: 0, w: s45 }), corps);
    const gr = new THREE.Group(), tourne = new THREE.Group();
    tourne.userData.bouge = true; // tourne : ses pièces sont fusionnées entre elles, pas avec le reste (morceaux.js)
    gr.position.set(p.x, y0, p.z); gr.add(tourne); scene.add(gr); objets.push(gr);
    gr.userData.obstacle = 'barriere';
    const pr = brasRose(tourne, new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 1), L, true, true, true);
    const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
    pr.forEach((mm, i) => pp.setMatrixAt(i, mm)); pp.computeBoundingSphere(); tourne.add(pp);
    const dessine = (th) => { tourne.rotation.y = lacet(th); };
    dessine(aAvant);
    return {
      maj(t) { aAvant = aApres; aApres = ouverture(t); corps.setNextKinematicRotation(qY(lacet(aApres))); },
      dessin(alpha) { dessine(aAvant + (aApres - aAvant) * alpha); },
      /** Tests : ouverture (degrés, 0 = en travers, 90 = le long du bord vers l'aval), pivot (x, y, z), bout (x, z), côté. */
      etat() {
        const r = corps.translation(), l = lacet(aApres);
        return { type: 'barriere', s: o.s, x: r.x, y: r.y, z: r.z, cote, angle: (aApres * 180) / Math.PI, bout: { x: r.x + Math.sin(l) * L, z: r.z + Math.cos(l) * L },
          longueur: L, hauteur: B.hauteur, rayon: rCol, periode: B.periode, ouvert: B.ouvert };
      },
    };
  }

  /**
   * Croix qui tourne (vidéo P1 47-52 s, de près P2 25 s) : 4 bras roses à piques couchés au ras de l'eau, tenus par des
   * tiges orange à un moyeu turquoise au dessus orange ; elle tourne à plat, à vitesse constante (`vitesse` degrés/s,
   * `sens` +1 ou -1 dans parcours.js, réponse 8 : mouvement simple et régulier). Corps cinématique ; ses bras tuent
   * (piques), son moyeu pousse seulement.
   */
  function croix(o) {
    const C = O.croix, p = ou(o), y0 = p.y + C.hauteur, vit = (o.vitesse != null ? o.vitesse : C.vitesse), w = ((vit * Math.PI) / 180) * (o.sens || 1), ph = ((o.phase || 0) * Math.PI) / 180;
    const angle = (t) => ph + w * t;
    let aAvant = angle(0), aApres = aAvant;
    const corps = monde.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, y0, p.z).setRotation(qY(aAvant)));
    const rCol = C.rayon + C.piques * 0.6, L = C.bras - C.debut;
    const gr = new THREE.Group(), tourne = new THREE.Group();
    tourne.userData.bouge = true; // tourne : ses pièces sont fusionnées entre elles, pas avec le reste (morceaux.js)
    gr.position.set(p.x, y0, p.z); gr.add(tourne); scene.add(gr); objets.push(gr);
    gr.userData.obstacle = 'croix';
    const pr = [];
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2, dir = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a)); // dans le repère qui tourne
      pr.push(...brasRose(tourne, dir.clone().multiplyScalar(C.debut), dir, L));
      q.setFromUnitVectors(haut, dir);
      const c = dir.clone().multiplyScalar(C.debut + L / 2);
      coll(R.ColliderDesc.capsule(Math.max(0.01, L / 2 - rCol), rCol).setTranslation(c.x, c.y, c.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }), corps);
      // Tige orange du moyeu au bras.
      const tige = new THREE.Mesh(geoCyl, mat(K.croixTige));
      tige.position.copy(dir).multiplyScalar((C.moyeu * 0.8 + C.debut + 0.2) / 2); tige.quaternion.copy(q);
      tige.scale.set(0.09, C.debut + 0.2 - C.moyeu * 0.8, 0.09); tourne.add(tige);
    }
    const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
    pr.forEach((mm, i) => pp.setMatrixAt(i, mm)); pp.computeBoundingSphere(); tourne.add(pp);
    // Moyeu turquoise (à moitié dans l'eau) et son dessus orange : il pousse sans tuer (pas de piques).
    const moyeu = new THREE.Mesh(geoCyl, mat(K.croixMoyeu)); moyeu.scale.set(C.moyeu, 0.5, C.moyeu); moyeu.position.y = -0.05; tourne.add(moyeu);
    const dessus = new THREE.Mesh(geoCyl, mat(K.croixDessus)); dessus.scale.set(C.moyeu * 0.68, 0.2, C.moyeu * 0.68); dessus.position.y = 0.28; tourne.add(dessus);
    const type = typeEnCours; typeEnCours = '';
    coll(R.ColliderDesc.cylinder(0.3, C.moyeu), corps);
    typeEnCours = type;
    const dessine = (a) => { tourne.rotation.y = a; };
    dessine(aAvant);
    return {
      maj(t) { aAvant = aApres; aApres = angle(t); corps.setNextKinematicRotation(qY(aApres)); },
      dessin(alpha) { dessine(aAvant + (aApres - aAvant) * alpha); },
      /** Tests : angle (degrés), vitesse (degrés/s, signe = sens), longueur d'un bras depuis le centre, rayon de collision. */
      etat() {
        const r = corps.translation();
        return { type: 'croix', s: o.s, x: r.x, y: r.y, z: r.z, angle: ((((aApres * 180) / Math.PI) % 360) + 360) % 360, vitesse: vit * (o.sens || 1), bras: C.bras, rayon: rCol };
      },
    };
  }

  /**
   * Demi-anneau (vidéo P1 66-81 s, chenal du ciel ; SPEC.md §37, corrigé d'après les captures de l'utilisateur) : la
   * moitié d'un grand anneau bordeaux COUCHÉ À PLAT un peu au-dessus de l'eau, piques blanches sur le dessus. Il tourne à
   * plat comme un balai autour d'un axe VERTICAL au milieu du chenal (`s` du parcours) ; bien plus large que le chenal,
   * il dépasse au-dessus du vide des deux côtés. Rien n'est vu à l'axe (pas de support) : il n'y a rien au milieu, le
   * radeau peut y attendre pendant que l'anneau tourne autour de lui. Vitesse constante (`vitesse` degrés/s de
   * config.obstacles.anneau, PROVISOIRE), dans le sens des aiguilles d'une montre vu du dessus (`sens` 1 ; -1 = l'autre
   * sens, jamais vu dans la vidéo). Corps cinématique ; tout l'anneau tue (piques).
   * Angle (tests) : où est le MILIEU de l'arc, en degrés dans le sens des aiguilles d'une montre vu du dessus : 0 = devant
   * (vers l'aval), 90 = à droite, 180 = derrière, 270 = à gauche.
   */
  function anneau(o) {
    const A = O.anneau, p = ou(o), y0 = p.y + A.hauteur, vit = (o.vitesse != null ? o.vitesse : A.vitesse), sens = o.sens || 1, ph = o.phase || 0;
    const theta = (t) => ph + vit * sens * t;                          // degrés, sens des aiguilles d'une montre vu du dessus
    const lacet = (th) => p.cap - (th * Math.PI) / 180;              // rotation autour de y (+ = sens inverse vu du dessus)
    let aAvant = theta(0), aApres = aAvant;
    const corps = monde.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, y0, p.z).setRotation(qY(lacet(aAvant))));
    const gr = new THREE.Group(), tourne = new THREE.Group();
    tourne.userData.bouge = true; // tourne : ses pièces sont fusionnées entre elles, pas avec le reste (morceaux.js)
    gr.position.set(p.x, y0, p.z); gr.add(tourne); scene.add(gr); objets.push(gr);
    gr.userData.obstacle = 'anneau';
    // Dans le repère qui tourne : x = gauche, z = devant ; l'arc va de x = +rayon, par z = +rayon (son milieu), à x = -rayon.
    const pt = (f) => new THREE.Vector3(Math.cos(f) * A.rayon, 0, Math.sin(f) * A.rayon);
    const tube = new THREE.Mesh(geo(new THREE.TorusGeometry(A.rayon, A.epaisseur, 10, Math.max(36, Math.round(A.rayon * 10)), Math.PI)), mat(K.anneau));
    tube.rotation.x = Math.PI / 2; tourne.add(tube);                  // couché à plat
    // Collision : une capsule par morceau de l'arc (le tube ; les piques du dessus ne débordent pas sur les côtés).
    const rCol = A.epaisseur + 0.04, n = A.segments;
    for (let k = 0; k < n; k++) {
      const f0 = (k * Math.PI) / n, f1 = ((k + 1) * Math.PI) / n, fm = (f0 + f1) / 2;
      const a0 = pt(f0), a1 = pt(f1), L = a0.distanceTo(a1), c = a0.add(a1).multiplyScalar(0.5);
      q.setFromUnitVectors(haut, new THREE.Vector3(-Math.sin(fm), 0, Math.cos(fm)));
      coll(R.ColliderDesc.capsule(L / 2, rCol).setTranslation(c.x, c.y, c.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }), corps);
    }
    // Piques blanches sur le dessus, en deux rangées décalées (penchées un peu vers l'extérieur, puis vers l'intérieur) ;
    // une pointe à chaque bout, qui continue l'arc.
    const pr = [], rangs = Math.max(2, Math.round((Math.PI * A.rayon) / A.ecart)), penche = 0.45;
    for (let k = 0; k <= rangs; k++) {
      const f = (k * Math.PI) / rangs, dehors = new THREE.Vector3(Math.cos(f), 0, Math.sin(f));
      const d = new THREE.Vector3(0, 1, 0).addScaledVector(dehors, k % 2 ? penche : -penche).normalize();
      pr.push(m4.clone().compose(pt(f).addScaledVector(d, A.epaisseur + A.piques / 2 - 0.04), new THREE.Quaternion().setFromUnitVectors(haut, d), new THREE.Vector3(A.piqueRayon, A.piques, A.piqueRayon)));
    }
    for (const [f, sensBout] of [[0, -1], [Math.PI, 1]]) {
      const d = new THREE.Vector3(-Math.sin(f), 0, Math.cos(f)).multiplyScalar(sensBout);
      pr.push(m4.clone().compose(pt(f).addScaledVector(d, A.piques * 0.5), new THREE.Quaternion().setFromUnitVectors(haut, d), new THREE.Vector3(A.epaisseur * 0.6, A.piques * 1.3, A.epaisseur * 0.6)));
    }
    const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
    pr.forEach((mm, i) => pp.setMatrixAt(i, mm)); pp.computeBoundingSphere(); tourne.add(pp);
    const dessine = (th) => { tourne.rotation.y = lacet(th); };
    dessine(aAvant);
    return {
      maj(t) { aAvant = aApres; aApres = theta(t); corps.setNextKinematicRotation(qY(lacet(aApres))); },
      dessin(alpha) { dessine(aAvant + (aApres - aAvant) * alpha); },
      /** Tests : angle (degrés, 0-360 : où est le milieu de l'arc, voir plus haut), vitesse (degrés/s, + = sens des
       * aiguilles d'une montre vu du dessus), rayon, portée intérieure (m : ce qui reste plus près de l'axe ne touche pas
       * l'anneau), hauteur du tube au-dessus de l'eau (m). */
      etat() {
        const r = corps.translation();
        return { type: 'anneau', s: o.s, x: r.x, y: r.y, z: r.z, angle: ((aApres % 360) + 360) % 360, vitesse: vit * sens, rayon: A.rayon, interieur: A.rayon - rCol, hauteur: A.hauteur };
      },
    };
  }

  /**
   * Pilon (vidéo P1 21-24 s, de près P2 15-18 s) : un gros disque brun (dessus foncé, tour plus clair, dessous bleu clair)
   * bordé de dents blanches, au bout d'un piston gris qui pend d'une poutre orange en travers du chenal ; la poutre est
   * portée par deux poteaux inclinés plantés derrière les berges (pieds et bagues turquoise). Le disque descend jusqu'au
   * ras de l'eau et remonte : va-et-vient régulier (cosinus), PROVISOIRE (réponse 8). Corps cinématique mené exactement
   * sur sa course ; ses dents tuent.
   */
  function pilon(o) {
    const P = O.pilon, p = chemin.a(o.s), ph = ((o.phase || 0) * Math.PI) / 180, w = (2 * Math.PI) / P.periode;
    // Hauteur du DESSOUS du disque : en haut à t = 0 (phase 0), en bas à la demi-période.
    const dessous = (t) => P.bas + (P.haut - P.bas) * (1 + Math.cos(w * t + ph)) / 2;
    const centreY = (yb) => p.y + yb + P.epaisseur / 2; // hauteur du centre du disque (monde)
    let yAvant = dessous(0), yApres = yAvant;
    const corps = monde.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, centreY(yAvant), p.z));
    const rCol = P.rayon + P.dent * 0.6;
    coll(R.ColliderDesc.cylinder(P.epaisseur / 2 + P.dent * 0.3, rCol), corps);
    // Dessin : un groupe posé sur le chemin (x local = gauche, z = sens de la course).
    const gr = new THREE.Group();
    gr.position.set(p.x, p.y, p.z); gr.rotation.y = p.cap; scene.add(gr); objets.push(gr);
    gr.userData.obstacle = 'pilon';
    // Canyon : poteaux plantés derrière les berges. Ciel (pas de berge, SPEC.md §39) : poteaux presque droits, pied
    // turquoise à faces orange en l'air, juste au bord de l'eau (config `pilon.ciel`).
    const Pc = P.ciel, auCiel = p.ciel >= 0.5;
    const xBout = auCiel ? p.largeur / 2 + Pc.bout : p.largeur / 2 + berge.ep + 0.5, xPied = auCiel ? p.largeur / 2 + Pc.pied : xBout + 1.6, rP = 0.3;
    const yPied = auCiel ? Pc.hauteurPied : berge.haut;
    // Poutre en travers, bagues turquoise à ses bouts.
    const poutre = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.32, 0.32, 2 * xBout + 0.8, 12).rotateZ(Math.PI / 2)), mat(K.poutre));
    poutre.position.y = P.poutre; gr.add(poutre);
    for (const k of [-1, 1]) {
      const bague = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.4, 0.4, 0.45, 12).rotateZ(Math.PI / 2)), mat(K.pilonTurquoise));
      bague.position.set(k * xBout, P.poutre, 0); gr.add(bague);
      // Poteau incliné : du pied (derrière la berge) au bout de la poutre.
      const a = new THREE.Vector3(k * xPied, yPied, 0), b = new THREE.Vector3(k * xBout, P.poutre, 0), l = a.distanceTo(b);
      const pot = new THREE.Mesh(geo(new THREE.CylinderGeometry(rP, rP, l, 10)), mat(K.poteauPilon));
      pot.position.copy(a).add(b).multiplyScalar(0.5); pot.quaternion.setFromUnitVectors(haut, v.copy(b).sub(a).normalize()); gr.add(pot);
      if (auCiel) { // pied couché dans le sens du chenal, une face orange à chaque bout (vidéo P2 16-18 s)
        const pied = new THREE.Mesh(geo(new THREE.CylinderGeometry(Pc.rayonPied, Pc.rayonPied, Pc.longueurPied, 14).rotateX(Math.PI / 2)), mat(K.pilonTurquoise));
        pied.position.set(k * xPied, yPied, 0); gr.add(pied);
        for (const f of [-1, 1]) {
          const face = new THREE.Mesh(geo(new THREE.CylinderGeometry(Pc.rayonPied * 0.78, Pc.rayonPied * 0.78, 0.04, 14).rotateX(Math.PI / 2)), mat(K.poutre));
          face.position.set(k * xPied, yPied, f * (Pc.longueurPied / 2 + 0.01)); gr.add(face);
        }
      } else {
        const pied = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.5, 0.55, 0.5, 12)), mat(K.pilonTurquoise));
        pied.position.set(k * xPied, berge.haut + 0.2, 0); gr.add(pied);
      }
    }
    // Le disque et ses dents (un groupe qui monte et descend), le piston (étiré de la poutre au disque).
    const disque = new THREE.Group(); gr.add(disque);
    disque.userData.bouge = true; // monte et descend (morceaux.js)
    const brun = [mat(K.pilonBord), mat(K.pilonDessus), mat(K.pilonDessous)]; // côté, dessus, dessous
    disque.add(new THREE.Mesh(geo(new THREE.CylinderGeometry(P.rayon * 0.97, P.rayon, P.epaisseur, 24)), brun));
    const dessousBleu = new THREE.Mesh(geo(new THREE.CylinderGeometry(P.rayon * 0.92, P.rayon * 0.92, 0.1, 24)), mat(K.pilonDessous));
    dessousBleu.position.y = -P.epaisseur / 2 - 0.04; disque.add(dessousBleu);
    const dents = [];
    for (let k = 0; k < P.dents; k++) {
      const a = (k / P.dents) * Math.PI * 2, cx = Math.cos(a), cz = Math.sin(a);
      // Une dent en biais vers le bas au bord du dessous, un plot blanc sur le tour (en quinconce).
      q.setFromUnitVectors(haut, v.set(cx * 0.55, -0.83, cz * 0.55).normalize());
      dents.push(m4.clone().compose(new THREE.Vector3(cx * (P.rayon - 0.05) + v.x * P.dent / 2, -P.epaisseur / 2 + v.y * P.dent / 2, cz * (P.rayon - 0.05) + v.z * P.dent / 2), q.clone(), new THREE.Vector3(0.13, P.dent, 0.13)));
      const b = a + Math.PI / P.dents;
      q.setFromUnitVectors(haut, v.set(Math.cos(b), 0, Math.sin(b)));
      dents.push(m4.clone().compose(new THREE.Vector3(Math.cos(b) * (P.rayon + 0.08), 0.05, Math.sin(b) * (P.rayon + 0.08)), q.clone(), new THREE.Vector3(0.12, 0.2, 0.12)));
    }
    const id = new THREE.InstancedMesh(geoCone, mat(K.pique), dents.length);
    dents.forEach((mm, i) => id.setMatrixAt(i, mm)); id.computeBoundingSphere(); disque.add(id);
    const piston = new THREE.Mesh(geo(new THREE.BoxGeometry(0.8, 1, 0.8).translate(0, 0.5, 0)), mat(K.piston, true)); gr.add(piston);
    piston.userData.bouge = true; // s'allonge : jamais fusionné (morceaux.js)
    const chapeau = new THREE.Mesh(geo(new THREE.BoxGeometry(0.9, 0.9, 0.9)), mat(K.piston, true)); chapeau.position.y = P.poutre + 0.15; gr.add(chapeau);
    const dessine = (yb) => {
      const yc = centreY(yb) - p.y; disque.position.y = yc; // dans le groupe, posé à la hauteur de l'eau
      piston.position.y = yc + P.epaisseur / 2; piston.scale.y = Math.max(0.05, P.poutre - piston.position.y);
    };
    dessine(yAvant);
    return {
      maj(t) { yAvant = yApres; yApres = dessous(t); PLACE.x = p.x; PLACE.y = centreY(yApres); PLACE.z = p.z; corps.setNextKinematicTranslation(PLACE); },
      dessin(alpha) { dessine(yAvant + (yApres - yAvant) * alpha); },
      /** Tests : hauteur du dessous du disque (m au-dessus de l'eau), rayon de la forme de collision, période. */
      etat() {
        const r = corps.translation();
        return { type: 'pilon', s: o.s, x: r.x, y: r.y, z: r.z, dessous: yApres, rayon: rCol, haut: P.haut, bas: P.bas, periode: P.periode };
      },
    };
  }

  /**
   * Porte en « Λ » (vidéo P1 28-31 s) : deux grosses barres roses à piques blanches qui partent d'un moyeu vert foncé
   * au-dessus du milieu du chenal, écartées de `ouverture` degrés ; tout le « Λ » bascule d'un côté puis de l'autre en
   * travers du chenal (autour d'un axe dans le sens du chenal) : va-et-vient régulier (sinus), PROVISOIRE (réponse 8).
   * On passe sous le moyeu, entre les deux barres, quand le « Λ » est droit. Corps cinématique ; ses piques tuent.
   */
  function porte(o) {
    const P = O.porte, p = chemin.a(o.s), ph = ((o.phase || 0) * Math.PI) / 180, w = (2 * Math.PI) / P.periode;
    const ampDeg = ((v) => (v != null ? v : P.amplitude))((o.modele && P[o.modele] ? P[o.modele].amplitude : null)); // modèle à part (config.js) : sa propre amplitude
    const amp = (ampDeg * Math.PI) / 180, beta = (P.ouverture * Math.PI) / 360; // beta : angle de chaque barre avec la verticale
    const bascule = (t) => amp * Math.sin(w * t + ph); // > 0 : le bas du « Λ » part vers la gauche du chenal
    const eul = new THREE.Euler(0, 0, 0, 'YXZ'), qq = new THREE.Quaternion();
    const rot = (phi) => qq.setFromEuler(eul.set(0, p.cap, phi, 'YXZ')); // un Quaternion de Three (x, y, z, w) : Rapier le lit tel quel
    let fAvant = bascule(0), fApres = fAvant;
    const corps = monde.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(p.x, p.y + P.hauteur, p.z).setRotation(rot(fAvant)));
    const rCol = P.rayon + P.piques * 0.6, L = P.longueur;
    const qZ = (a) => ({ x: 0, y: 0, z: Math.sin(a / 2), w: Math.cos(a / 2) });
    for (const k of [-1, 1]) {
      // Barre k : du moyeu vers le bas, penchée de k·beta (k = +1 : vers la gauche du chenal, x local +).
      coll(R.ColliderDesc.capsule(L / 2, rCol).setTranslation(k * Math.sin(beta) * L / 2, -Math.cos(beta) * L / 2, 0).setRotation(qZ(k * beta)), corps);
    }
    // Dessin : le groupe au moyeu (tourné dans le sens du chenal) ; dedans, le « Λ » qui bascule (rotation autour de z).
    const gr = new THREE.Group(), lambda = new THREE.Group();
    lambda.userData.bouge = true; // bascule (morceaux.js)
    gr.position.set(p.x, p.y + P.hauteur, p.z); gr.rotation.y = p.cap; gr.add(lambda); scene.add(gr); objets.push(gr);
    gr.userData.obstacle = 'porte';
    lambda.add(new THREE.Mesh(geo(new THREE.BoxGeometry(1.15, 1.1, 1.15)), mat(K.moyeu, true)));
    const pr = [], nR = Math.floor((L - 0.9) / 0.75);
    for (const k of [-1, 1]) {
      const barre = new THREE.Group(); barre.rotation.z = k * beta; lambda.add(barre);
      const c = new THREE.Mesh(geo(new THREE.CylinderGeometry(P.rayon, P.rayon, L, 12)), mat(K.porte));
      c.position.y = -L / 2; barre.add(c);
      const bout = new THREE.Mesh(geo(new THREE.SphereGeometry(P.rayon, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)), mat(K.porte));
      bout.position.y = -L; barre.add(bout);
      // Piques : rangées de 4 autour de la barre, en quinconce (vidéo : peu de piques, assez grosses).
      for (let r = 0; r <= nR; r++) {
        const y = -0.9 - r * 0.75;
        for (let j = 0; j < 4; j++) {
          const a = (j / 4) * Math.PI * 2 + (r % 2 ? Math.PI / 4 : 0), dx = Math.cos(a), dz = Math.sin(a);
          q.setFromUnitVectors(haut, v.set(dx, 0, dz));
          const m = m4.clone().compose(new THREE.Vector3(dx * (P.rayon + P.piques / 2), y, dz * (P.rayon + P.piques / 2)), q.clone(), new THREE.Vector3(P.piqueRayon, P.piques, P.piqueRayon));
          pr.push(new THREE.Matrix4().makeRotationZ(k * beta).multiply(m));
        }
      }
    }
    const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
    pr.forEach((mm, i) => pp.setMatrixAt(i, mm)); pp.computeBoundingSphere(); lambda.add(pp);
    const dessine = (f) => { lambda.rotation.z = f; };
    dessine(fAvant);
    return {
      maj(t) { fAvant = fApres; fApres = bascule(t); corps.setNextKinematicRotation(rot(fApres)); },
      dessin(alpha) { dessine(fAvant + (fApres - fAvant) * alpha); },
      /** Tests : bascule (degrés, > 0 = le bas part vers la gauche), hauteur du moyeu, barres (longueur, rayon de collision). */
      etat() {
        const r = corps.translation();
        return { type: 'porte', s: o.s, angle: (fApres * 180) / Math.PI, x: r.x, y: r.y, z: r.z, ouverture: P.ouverture, longueur: L, rayon: rCol, periode: P.periode, amplitude: ampDeg };
      },
    };
  }

  /**
   * Pendule (vidéo P1 10-13 s) : un rondin violet à piques couché EN TRAVERS du chenal (presque d'une berge à l'autre),
   * embouts turquoise au centre orange, tenu à chaque bout par un long bras orange qui pend d'un axe en hauteur, lui aussi
   * en travers du chenal. Il balance d'AVANT en ARRIÈRE (dans le sens du chenal) : au ras de l'eau tout en bas, haut
   * au-dessus du radeau aux deux bouts de sa course (on passe dessous au bon moment). Va-et-vient régulier (sinus),
   * PROVISOIRE (réponse 8). Ses piques tuent : il est mené exactement sur son arc (corps cinématique), sans force.
   */
  function pendule(o) {
    const P = O.pendule, p = chemin.a(o.s), H = p.y + P.bras + P.bas; // H : hauteur de l'axe (au-dessus de l'eau de P.bras + P.bas)
    const long = p.largeur - 2 * P.marge;                         // longueur du rondin : la largeur du chenal moins les marges
    // Balançoires (sections 7 et 8) : le même objet, avec leur propre amplitude (`modele: 'balancoire'`, SPEC.md §43).
    const ampDeg = ((v) => (v != null ? v : P.amplitude))((o.modele && P[o.modele] ? P[o.modele].amplitude : null));
    const amp = (ampDeg * Math.PI) / 180, ph = ((o.phase || 0) * Math.PI) / 180;
    const tx = Math.sin(p.cap), tz = Math.cos(p.cap);              // sens du chenal (+ = vers l'avant du parcours)
    // Phase avancée pas à pas (et non 2π t / période) : la période (config) peut changer en pleine partie (curseur du
    // panneau ?debug=1) sans que le rondin saute d'un coup ; même mouvement qu'avant tant qu'elle ne change pas.
    let phase = null, tPhase = 0;
    const angle = (t) => {                                         // > 0 : parti vers l'avant
      if (phase === null || t < tPhase) phase = ((2 * Math.PI) / P.periode) * t + ph;
      else phase += ((2 * Math.PI) / P.periode) * (t - tPhase);
      tPhase = t;
      return amp * Math.sin(phase);
    };
    const centre = (th, o = {}) => { o.x = p.x + tx * P.bras * Math.sin(th); o.y = H - P.bras * Math.cos(th); o.z = p.z + tz * P.bras * Math.sin(th); return o; };
    let thAvant = angle(0), thApres = thAvant;
    const corps = monde.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(centre(thAvant).x, centre(thAvant).y, centre(thAvant).z)
      .setRotation(qY(p.cap)));
    // Forme de collision : un cylindre couché en travers du chenal (axe x du rondin), piques comptées en partie.
    const rCol = P.rayon + P.piques * 0.6, s2 = Math.SQRT1_2;
    coll(R.ColliderDesc.cylinder(long / 2 + 0.15, rCol).setRotation({ x: 0, y: 0, z: s2, w: s2 }), corps);
    // Dessin : un groupe à l'axe (tourné dans le sens du chenal) ; dedans, le balancier qui tourne autour de l'axe (x).
    const gr = new THREE.Group(), balance = new THREE.Group();
    balance.userData.bouge = true; // balance (morceaux.js)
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
        corps.setNextKinematicTranslation(centre(thApres, PLACE));
      },
      /** À chaque image : dessiné entre sa place d'avant et d'après le dernier pas (alpha : 0…1). */
      dessin(alpha) { dessine(thAvant + (thApres - thAvant) * alpha); },
      /** Tests : angle (degrés, > 0 = vers l'avant), centre du rondin, son avance le long du chenal (m), sa longueur. */
      etat() {
        const r = corps.translation();
        return { type: 'pendule', s: o.s, angle: (thApres * 180) / Math.PI, x: r.x, y: r.y, z: r.z,
          avance: P.bras * Math.sin(thApres), hauteur: r.y, longueur: long, rayon: rCol, periode: P.periode, amplitude: ampDeg };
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
    /** Le type d'obstacle si cette forme de collision a des piques (la toucher fait éclater le radeau), sinon undefined. */
    tue: (c) => tueurs.get(c.handle),
    tueurs: () => tueurs.size,
    nombre: liste.length,
    liberer() {
      for (const o of objets) { scene.remove(o); if (o.dispose) o.dispose(); }
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
