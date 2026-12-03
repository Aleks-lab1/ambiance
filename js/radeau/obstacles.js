// Jeu du radeau : les OBSTACLES du parcours (PARCOURS.md, partie 3), physique (Rapier) + dessin (Three.js).
// Réponses de l'utilisateur (PROVISOIRES) : toucher un obstacle ou des piques = une collision qui pousse le radeau et les
// hippos, sans mort ; les bouées et poteaux sont fixes ; les obstacles qui bougent ont un mouvement simple et régulier.
// Section 1 : poteaux de bambou dans l'eau, rouleaux à piques le long des berges, poteaux sombres à piques, rochers gris,
// bouées rouges à piques, borne orange, pendule (rondin à piques au bout de deux longs bras, qui balance d'un bord à l'autre).
// Tailles et mouvements : config.obstacles ; couleurs : config.couleurs.obstacles ; places : js/radeau/parcours.js.
// Les obstacles fixes sont des formes de collision sur un seul corps fixe ; ceux qui bougent sont de vrais corps pesants,
// menés sur leur mouvement régulier par une force limitée (ils poussent ce qu'ils touchent et en sont un peu freinés).
import { GROUPES, groupes } from './groupes.js';

const ENTRE = groupes(GROUPES.obstacle, GROUPES.radeau | GROUPES.hippo); // un obstacle touche le radeau et les hippos

export function creerObstacles({ THREE, R, monde, scene, cfg, chemin, liste }) {
  const O = cfg.obstacles, K = cfg.couleurs.obstacles, D = cfg.couleurs.decor;
  const objets = [], geos = [], mats = new Map();
  const mat = (c, plat = false) => { const k = c + plat; if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: c, flatShading: plat })); return mats.get(k); };
  const geo = (g) => { geos.push(g); return g; };
  const fixe = monde.createRigidBody(R.RigidBodyDesc.fixed());
  const coll = (desc, corps = fixe) => monde.createCollider(desc.setCollisionGroups(ENTRE).setFriction(0.4).setRestitution(0.2), corps);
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
   * Pendule (vidéo P1 10-12 s) : un rondin violet à piques, couché dans le sens du chenal, embouts turquoise au centre
   * orange, tenu à chaque bout par un long bras orange qui descend d'un axe en hauteur (au-dessus du milieu du chenal).
   * Il balance d'un bord à l'autre, au ras de l'eau : va-et-vient régulier (sinus), PROVISOIRE (réponse 8).
   * Physique : un vrai rondin pesant (config.obstacles.pendule.masse), sans rotation, mené sur l'arc du balancier par des
   * forces LIMITÉES : sur le côté, `force` fois ce qu'il faut sans obstacle (il pousse le radeau et les hippos par son élan,
   * et en est freiné) ; vers le haut, seulement `porte` fois ce qu'il faut (il ne peut pas soulever le radeau).
   * Essais : rondin déplacé de force ou sur une charnière → il soulevait le bord du radeau en remontant et le retournait.
   */
  function pendule(o) {
    const P = O.pendule, p = chemin.a(o.s), H = P.bras + P.bas; // H : hauteur de l'axe au-dessus de l'eau
    const amp = (P.amplitude * Math.PI) / 180, w = (2 * Math.PI) / P.periode, ph = ((o.phase || 0) * Math.PI) / 180;
    const nx = Math.cos(p.cap), nz = -Math.sin(p.cap), tx = Math.sin(p.cap), tz = Math.cos(p.cap); // côté (+ = gauche), sens du chenal
    // Où doit être le rondin au temps t : décalage sur le côté (l) et hauteur (y), vitesses et accélérations.
    const voulu = (t) => {
      const th = amp * Math.sin(w * t + ph), om = amp * w * Math.cos(w * t + ph), al = -amp * w * w * Math.sin(w * t + ph);
      const sn = Math.sin(th), cs = Math.cos(th);
      return { th, l: P.bras * sn, y: H - P.bras * cs, vl: P.bras * cs * om, vy: P.bras * sn * om,
        al: P.bras * (cs * al - sn * om * om), ay: P.bras * (sn * al + cs * om * om) };
    };
    const v0 = voulu(0), m = P.masse;
    const corps = monde.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x + nx * v0.l, v0.y, p.z + nz * v0.l).setRotation(qY(p.cap))
      .lockRotations().setGravityScale(0).setCanSleep(false).setLinearDamping(0).setLinvel(nx * v0.vl, v0.vy, nz * v0.vl));
    // Forme de collision : une boîte aux flancs droits, de la largeur du rondin (piques comptées en partie), qui descend
    // `dessous` m sous le rondin (partie cachée sous l'eau) : le rondin touche le flanc du radeau à plat et le pousse sur le
    // côté, sans passer sous son bord pour le soulever (essai avec un cylindre : le radeau se retournait).
    const rCol = P.rayon + P.piques * 0.6;
    coll(R.ColliderDesc.cuboid(rCol, rCol + P.dessous / 2, P.longueur / 2).setTranslation(0, -P.dessous / 2, 0).setMass(m), corps)
      .setFriction(P.frottement);
    // Forces sur le côté : celle d'un balancier régulier À L'ENDROIT OÙ EST le rondin (angle'' = -w² × angle : sans
    // obstacle, il suit exactement le va-et-vient voulu), plus un rappel vers le mouvement voulu (ressort amorti de
    // pulsation `raideur`) limité à `appui` fois le plus grand besoin : bloqué par le radeau, il appuie peu au lieu de
    // l'écraser, puis se recale en quelques allers-retours. Vers le haut : il reste sur son arc (cercle autour de l'axe).
    const kp = m * P.raideur * P.raideur, kd = 2 * m * P.raideur;
    const besoinCote = m * P.bras * amp * w * w, besoinHaut = m * P.bras * amp * amp * w * w;
    const fCote = P.force * besoinCote, fHaut = P.porte * besoinHaut, fSens = 20 * besoinCote;
    const rCote = P.appui * besoinCote;
    const borne = (x, b) => Math.max(-b, Math.min(b, x));
    const ici = () => { const r = corps.translation(); const dx = r.x - p.x, dz = r.z - p.z; return { l: dx * nx + dz * nz, y: r.y, t: dx * tx + dz * tz }; };
    let avant = ici(), apres = avant, ecartMax = 0;
    // Dessin : un groupe à l'axe (tourné dans le sens du chenal) ; dedans, le balancier (tourné vers le rondin), ses bras
    // (étirés jusqu'au rondin) et le rondin lui-même (à sa vraie distance de l'axe).
    const gr = new THREE.Group(), balance = new THREE.Group(), lesBras = new THREE.Group(), bout = new THREE.Group();
    gr.position.set(p.x, H, p.z); gr.rotation.y = p.cap; gr.add(balance); balance.add(lesBras, bout); scene.add(gr); objets.push(gr);
    const zb = P.longueur / 2 - 0.15; // les bras tiennent le rondin près de ses bouts
    balance.add(new THREE.Mesh(geo(new THREE.BoxGeometry(0.5, 0.5, P.longueur + 0.5)), mat(K.embout, true))); // l'axe, en haut
    for (const sg of [-1, 1]) {
      const bras = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.16, 0.2, P.bras, 8)), mat(K.bras));
      bras.position.set(0, -P.bras / 2, sg * zb); lesBras.add(bras);
    }
    // Rondin à 8 pans, couché dans le sens du chenal, embouts turquoise (anneau) avec un centre orange.
    bout.add(new THREE.Mesh(geo(new THREE.CylinderGeometry(P.rayon, P.rayon, P.longueur, 8).rotateX(Math.PI / 2)), mat(K.rondin, true)));
    for (const sg of [-1, 1]) {
      const e = new THREE.Mesh(geo(new THREE.CylinderGeometry(P.rayon * 1.12, P.rayon * 1.12, 0.3, 8).rotateX(Math.PI / 2)), mat(K.embout, true));
      e.position.set(0, 0, sg * (P.longueur / 2 + 0.1)); bout.add(e);
      const c = new THREE.Mesh(geo(new THREE.CylinderGeometry(P.rayon * 0.55, P.rayon * 0.55, 0.32, 12).rotateX(Math.PI / 2)), mat(K.emboutCentre));
      c.position.set(0, 0, sg * (P.longueur / 2 + 0.12)); bout.add(c);
    }
    // Piques du rondin : rangées tout autour, en quinconce.
    const pr = [], n = Math.floor((P.longueur - 0.4) / 0.42);
    for (let k = 0; k <= n; k++) {
      const z = -P.longueur / 2 + 0.2 + k * 0.42;
      for (let j = 0; j < 6; j++) {
        const a = (j / 6) * Math.PI * 2 + (k % 2 ? Math.PI / 6 : 0), dx = Math.cos(a), dy = Math.sin(a);
        q.setFromUnitVectors(haut, v.set(dx, dy, 0));
        pr.push(m4.clone().compose(new THREE.Vector3(dx * (P.rayon + P.piques / 2), dy * (P.rayon + P.piques / 2), z), q.clone(), new THREE.Vector3(P.piqueRayon, P.piques, P.piqueRayon)));
      }
    }
    const pp = new THREE.InstancedMesh(geoCone, mat(K.pique), pr.length);
    pr.forEach((mm, i) => pp.setMatrixAt(i, mm)); pp.computeBoundingSphere(); bout.add(pp);
    gr.userData.obstacle = 'pendule';
    const angleDe = (e) => Math.atan2(e.l, H - e.y);
    return {
      /** Avant un pas (t = temps du monde à la fin du pas) : les forces qui le mènent pendant ce pas. */
      maj(t) {
        avant = apres = ici();
        const c = voulu(t), vv = corps.linvel(), vl = vv.x * nx + vv.z * nz, vt = vv.x * tx + vv.z * tz;
        ecartMax = Math.max(ecartMax, Math.abs(angleDe(avant) - voulu(t - 1 / 60).th));
        const th = Math.asin(borne(avant.l / P.bras, 0.99)), cs = Math.cos(th), om = vl / (P.bras * cs);
        const al = P.bras * (-w * w * th * cs - Math.sin(th) * om * om);              // balancier régulier, là où il est
        const yArc = H - P.bras * cs, vyArc = P.bras * Math.sin(th) * om, ay = P.bras * om * om * cs;
        const fl = borne(m * al + borne(kp * (c.l - avant.l) + kd * (c.vl - vl), rCote), fCote);
        const fy = borne(m * ay + kp * (yArc - avant.y) + kd * (vyArc - vv.y), fHaut);
        const ft = borne(-kp * avant.t - kd * vt, fSens);
        corps.resetForces(true);
        corps.addForce({ x: nx * fl + tx * ft, y: fy, z: nz * fl + tz * ft }, true);
      },
      /** À chaque image : dessiné entre sa place d'avant et d'après le dernier pas (alpha : 0…1). */
      dessin(alpha) {
        apres = ici();
        const l = avant.l + (apres.l - avant.l) * alpha, y = avant.y + (apres.y - avant.y) * alpha, dist = Math.hypot(l, H - y);
        balance.rotation.z = Math.atan2(l, H - y); lesBras.scale.y = dist / P.bras; bout.position.y = -dist;
      },
      /** Centre du rondin dans le monde (angle > 0 : il est parti vers la gauche du chenal) et décalage sur le côté (d). */
      etat(t) {
        const e = ici(), r = corps.translation();
        return { type: 'pendule', s: o.s, angle: (angleDe(e) * 180) / Math.PI, cible: (voulu(t).th * 180) / Math.PI,
          ecartMax: (ecartMax * 180) / Math.PI, d: e.l, x: r.x, y: r.y, z: r.z, sens: e.t };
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
    nombre: liste.length,
    liberer() {
      for (const o of objets) { scene.remove(o); if (o.dispose) o.dispose(); }
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
