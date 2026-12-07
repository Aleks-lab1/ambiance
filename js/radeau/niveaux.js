// Jeu du radeau : le niveau (décor dessiné + berges et sol pour la physique + hauteur de l'eau), construit le long du
// CHEMIN du parcours (js/radeau/chemin.js) décrit dans js/radeau/parcours.js (PARCOURS.md : la démo, section par section).
// Couleurs : config.couleurs (eau, decor, parcours, obstacles) ; tailles des obstacles : config.obstacles.
//
// Berges (défaut « mur invisible » de SPEC.md §24 corrigé) : la collision suit EXACTEMENT la berge dessinée : une bande
// orange qui monte de l'eau jusqu'à `hBord`, le gros bambou posé dessus (même forme pour la physique : une capsule), puis le
// sol orange, au même niveau. Au-delà du sol de la physique, le vide : un radeau qui y tomberait « meurt » et revient
// au dernier point de passage (jeu.js).
// Pentes (SPEC.md §32) : la hauteur de l'eau suit le chemin (chemin.js : `descente` des morceaux) ; berges, fond, sol
// orange, falaises, portiques et obstacles sont posés à la hauteur de l'eau de leur endroit. Le sol est un relief qui
// prend la hauteur du morceau de chenal le plus proche ; sur les toboggans, des traînées blanches montrent le courant.
import { creerChemin } from './chemin.js';
import { PARCOURS } from './parcours.js';
import { creerObstacles } from './obstacles.js';
import { GROUPES, groupes } from './groupes.js';
import { decouperDecor, simplifierColonnes, simplifierRangees, simplifierSol } from './morceaux.js';

export const NIVEAUX = {
  demo: {
    nom: 'Démo : le canyon',
    parcours: PARCOURS,
    eau: 0,              // hauteur de l'eau au départ (m) ; elle descend ensuite avec les pentes du parcours (parcours.js)
    profondeur: 3,       // profondeur de l'eau (m)
    hBord: 0.55,         // haut de la bande orange de la berge (m) ; le bambou est posé dessus
    ep: 1,               // épaisseur de la bande orange (m) : le bambou est au milieu
    bambou: 0.42,        // rayon du gros bambou de la berge (m)
    sol: 8,              // largeur du sol derrière la berge pour la physique (m) ; moins là où une autre partie du chenal est proche
    falaises: 5,         // les plateaux de roche restent à au moins 5 m de l'eau (m)
    // Décor du ciel (morceaux `ciel` du parcours, section 4 ; SPEC.md §33 et §37, tout PROVISOIRE) : un liseré turquoise
    // très mince et plat au bord de l'eau (`haut` m au-dessus de l'eau, `ep` m de large ; dessin seulement, AUCUN mur :
    // §37), l'eau ne porte que jusqu'à `mouille` m au-delà du bord, l'auge turquoise sous l'eau (`dessous` m), le vide
    // (le sol tombe à `vide` m sous l'eau, brume à `brume` m sous l'eau) et des piliers de roche autour (un tous les `ecart`
    // m environ, un sur `trous` manquant, rayon `rayon`, dessus entre `dessus` m sous / au-dessus de l'eau, jamais à moins
    // de `loin` m de l'eau : on doit voir le vide entre eux, vidéo P1 64-70 s).
    ciel: { haut: 0.04, mouille: 0.3, ep: 0.16, dessous: 1.6, vide: 60, brume: 28, ecart: 15, rayon: [2, 4.5], dessus: [-14, 5], loin: 7, trous: 0.45 },
  },
};

const DECOR = groupes(GROUPES.decor, GROUPES.radeau | GROUPES.hippo); // berges et sol : touchent le radeau et les hippos

/**
 * Construit le niveau `id` : collisions dans le monde Rapier et décor dans la scène Three.js.
 * → { eau(x, z), chemin, parcours : { depart, titre, points, arrivee, longueur }, obstacles, maj(t), dessin(t), liberer() }
 */
export function construireNiveau(id, { THREE, R, monde, scene, cfg }) {
  const N = NIVEAUX[id], PA = N.parcours, C = cfg.couleurs.decor, E = cfg.couleurs.eau;
  const debutScene = scene.children.length; // tout ce qui est ajouté ensuite est le niveau (découpé en morceaux à la fin)
  // Rangées de sommets alignées retirées (eau, berges, bambou : SPEC.md §49, aucune différence visible).
  const simple = (g, parRangee) => simplifierRangees(THREE, g, parRangee, cfg.decor);
  const chemin = creerChemin(PA.chenal, { largeur: PA.largeurDepart, y: N.eau });
  const eau = chemin.grilleEau(); // hauteur de l'eau partout (m) : celle du morceau de chenal le plus proche
  const grilleCiel = chemin.grilleCiel(), auCiel = (x, z) => grilleCiel(x, z) > 0.5; // décor du ciel autour de (x, z) ?
  const CI = N.ciel;
  const L = chemin.longueur, P = N.profondeur, hB = N.hBord, ep = N.ep, rB = N.bambou, yB = hB + 0.3;
  const objets = [], mats = new Map();
  // lumineux : la roche garde sa couleur claire même à l'ombre (falaises rose saumon claires sur la vidéo).
  const mat = (couleur, plat = false, lumineux = 0) => {
    const k = couleur + plat + lumineux;
    if (!mats.has(k)) mats.set(k, new THREE.MeshLambertMaterial({ color: couleur, flatShading: plat, emissive: new THREE.Color(couleur).multiplyScalar(lumineux) }));
    return mats.get(k);
  };
  const ajoute = (geo, materiau, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, materiau); o.position.set(x, y, z); scene.add(o); objets.push(o); return o; };
  const haut = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), q = new THREE.Quaternion();
  const bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), mb = new THREE.Matrix4();
  /** Rotation d'une boîte dont l'axe z suit (ux, uy, uz) (en pente) et l'axe x reste à l'horizontale. */
  const qPente = (ux, uy, uz) => {
    bz.set(ux, uy, uz).normalize(); bx.crossVectors(haut, bz).normalize(); by.crossVectors(bz, bx);
    q.setFromRotationMatrix(mb.makeBasis(bx, by, bz));
    return { x: q.x, y: q.y, z: q.z, w: q.w };
  };

  // ---------- Physique : berges, sol derrière, fond, bouts du chenal ----------
  const fixe = monde.createRigidBody(R.RigidBodyDesc.fixed());
  const coll = (desc) => monde.createCollider(desc.setFriction(0.5).setCollisionGroups(DECOR), fixe);
  const qY = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
  const boite = (cx, cy, cz, hx, hy, hz, rot) => coll(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz).setRotation(typeof rot === 'number' ? qY(rot) : rot));
  // Bambou de la berge : une capsule le long de (ux, uy, uz), à yB au-dessus de la ligne de la berge (perpendiculairement
  // à la pente : by, l'axe « haut » de la dernière boîte penchée, ou la verticale).
  const capsule = (cx, cy, cz, ux, uy, uz, demi, h = haut) => {
    q.setFromUnitVectors(haut, v.set(ux, uy, uz).normalize());
    coll(R.ColliderDesc.capsule(demi, rB).setTranslation(cx + h.x * yB, cy + h.y * yB, cz + h.z * yB).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
  };
  /** Largeur de terre derrière un point de berge (vers n) avant une autre partie du chenal (virage en épingle…). */
  const terre = (p) => { let w = ep; for (let t = ep + 0.5; t <= N.sol; t += 0.5) { if (chemin.distanceEau(p.x + p.nx * t, p.z + p.nz * t) < 0.9) break; w = t; } return w; };
  const bas = -P - 0.5;
  let murs = 0;
  /**
   * Parcourt une suite de points (x, y, z, largeur) en regroupant ceux qui sont alignés (même direction, même largeur,
   * même pente) : faire(a, b, ux, uy, uz, l, i, j) pour chaque groupe (u = direction en 3D, l = longueur, i…j = ses
   * points). → nombre de groupes.
   */
  function alignes(pts, faire) {
    const dir = (a, b) => Math.atan2(pts[b].x - pts[a].x, pts[b].z - pts[a].z);
    const pente = (a, b) => (pts[b].y - pts[a].y) / Math.max(1e-6, Math.hypot(pts[b].x - pts[a].x, pts[b].z - pts[a].z));
    let i = 0, n = 0;
    while (i < pts.length - 1) {
      let j = i + 1;
      while (j < pts.length - 1 && Math.abs(dir(i, j + 1) - dir(i, j)) < 0.005 && Math.abs(pts[j + 1].largeur - pts[i].largeur) < 0.01
        && Math.abs((pts[j + 1].dc || 0) - (pts[i].dc || 0)) < 0.01 && pts[j + 1].ciel === pts[i].ciel
        && Math.abs(pente(i, j + 1) - pente(i, j)) < 0.004) j++;
      const a = pts[i], b = pts[j], lx = b.x - a.x, ly = b.y - a.y, lz = b.z - a.z, l = Math.hypot(lx, ly, lz);
      if (Math.hypot(lx, lz) > 1e-3) { faire(a, b, lx / l, ly / l, lz / l, l, i, j); n++; }
      i = j;
    }
    return n;
  }
  for (const cote of [1, -1]) {
    const pts = chemin.berge(cote, { ecart: 1 });
    // On regroupe les morceaux alignés (une ligne droite de même largeur et de même pente = une seule boîte).
    murs += alignes(pts, (a, b, ux, uy, uz, l, i, j) => {
      const nx = (a.nx + b.nx) / 2, nz = (a.nz + b.nz) / 2, nl = Math.hypot(nx, nz) || 1; // vers la terre
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, mz = (a.z + b.z) / 2, n = { nx: nx / nl, nz: nz / nl };
      // Décor du ciel (SPEC.md §37) : AUCUN mur, seulement un liseré turquoise plat (dessin) ; au-delà, le vide : le radeau
      // qui sort de l'eau tombe (une mort).
      if (a.ciel) return;
      let W = N.sol;
      for (let k = i; k <= j; k++) W = Math.min(W, terre(pts[k]));
      W = Math.min(W, terre({ x: mx, z: mz, ...n }));
      // Bande orange + sol derrière : une boîte du fond jusqu'au haut de la berge, de la face côté eau jusqu'à W (penchée
      // comme le chenal là où il descend : son « haut » est by, perpendiculaire à la pente).
      const rot = qPente(ux, uy, uz), hc = (hB + bas) / 2;
      boite(mx + n.nx * W / 2 + by.x * hc, my + by.y * hc, mz + n.nz * W / 2 + by.z * hc, W / 2, (hB - bas) / 2, l / 2 + 0.02, rot);
      // Le gros bambou posé sur la bande : une capsule (même forme que le dessin).
      capsule(mx + n.nx * ep / 2, my, mz + n.nz * ep / 2, ux, uy, uz, l / 2, by);
    });
  }
  // Bouts du chenal (derrière le départ, après la ligne d'arrivée) : une berge en travers, avec son bambou (au ciel : le
  // rebord turquoise en travers).
  for (const [s, sens] of [[0, -1], [L, 1]]) {
    const p = chemin.a(s, chemin.a(s).dc), W = p.largeur + 2 * ep + 2;
    if (p.ciel) { boite(p.x + p.tx * sens * CI.ep / 2, p.y + (CI.haut + bas) / 2, p.z + p.tz * sens * CI.ep / 2, p.largeur / 2 + CI.ep, (CI.haut - bas) / 2, CI.ep / 2, p.cap); continue; }
    boite(p.x + p.tx * sens * (ep / 2 + 4), p.y + (hB + bas) / 2, p.z + p.tz * sens * (ep / 2 + 4), W / 2, (hB - bas) / 2, ep / 2 + 4, p.cap);
    capsule(p.x + p.tx * sens * ep / 2, p.y, p.z + p.tz * sens * ep / 2, p.nx, 0, p.nz, p.largeur / 2 + ep / 2);
  }
  // Fond du chenal : des boîtes sous le milieu du chenal, à `profondeur` m sous l'eau de leur endroit.
  // Au ciel, il ne dépasse pas de l'eau (sinon le radeau tombé à côté atterrirait dessus au lieu de tomber dans le vide).
  alignes(chemin.berge(0, { ecart: 2 }), (a, b, ux, uy, uz, l) => {
    const rot = qPente(ux, uy, uz), demi = Math.max(a.largeur, b.largeur) / 2 + (a.ciel ? 0 : ep + 1);
    boite((a.x + b.x) / 2 + by.x * bas, (a.y + b.y) / 2 + by.y * bas, (a.z + b.z) / 2 + by.z * bas, demi, 0.5, l / 2 + 0.3, rot);
  });
  const xs = chemin.points.map((p) => p.x), zs = chemin.points.map((p) => p.z);
  const bx0 = Math.min(...xs) - 20, bx1 = Math.max(...xs) + 20, bz0 = Math.min(...zs) - 20, bz1 = Math.max(...zs) + 20;

  // ---------- Décor : l'eau, le sol percé par le chenal, les berges (bande orange + bambou) ----------
  // Un ruban qui suit le chemin d'une berge à l'autre (demi-largeur + marge ; au ciel, `margeCiel`), `colonnes` bandes en
  // travers, `y` m au-dessus de l'eau.
  const ruban = (y, marge, colonnes, couleur, margeCiel = marge) => {
    const pts = chemin.points, n = pts.length, k1 = colonnes + 1, pos = new Float32Array(n * k1 * 3), cols = couleur ? new Float32Array(n * k1 * 3) : null, idx = [];
    const c = new THREE.Color();
    pts.forEach((p, i) => {
      const nx = Math.cos(p.cap), nz = -Math.sin(p.cap), hw = p.largeur / 2 + (p.ci ? margeCiel : marge);
      for (let k = 0; k <= colonnes; k++) {
        const f = 1 - (2 * k) / colonnes, o = (i * k1 + k) * 3, d = p.dc + hw * f;
        pos[o] = p.x + nx * d; pos[o + 1] = p.y + y; pos[o + 2] = p.z + nz * d;
        if (cols) { couleur(c, (Math.abs(f) * hw) / (p.largeur / 2)); cols[o] = c.r; cols[o + 1] = c.g; cols[o + 2] = c.b; }
      }
      if (i) for (let k = 0; k < colonnes; k++) { const a = (i - 1) * k1 + k, b = a + k1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    if (cols) g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  // L'eau : bleue et unie, un peu plus claire près des berges (au début du jeu, le blanc ne vient que de l'écume).
  const cEau = new THREE.Color(E.eau), cBord = new THREE.Color(E.bord);
  mats.set('eau', new THREE.MeshLambertMaterial({ vertexColors: true }));
  // Colonnes du milieu uni puis rangées alignées retirées : même eau (SPEC.md §49).
  const eauGeo = simplifierColonnes(THREE, ruban(0, 0.6, 16, (c, k) => { const t = Math.max(0, (Math.min(1, k) - 0.6) / 0.4); c.copy(cEau).lerp(cBord, t * t); }, 0.05), 17, cfg.decor);
  ajoute(simple(eauGeo, eauGeo.attributes.position.count / chemin.points.length), mats.get('eau'));
  // Traînées blanches du courant sur les toboggans (vidéo P1 39-53 s : longs traits blancs fins et ondulés qui filent vers
  // l'aval). Un ruban au ras de l'eau là où il y a du courant, une texture de traits qui défile (anime) ; effacé au début
  // et à la fin du courant (couleurs des sommets, mélange additif : noir = rien).
  const trainees = (() => {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256;
    const c = cv.getContext('2d');
    c.fillStyle = '#000'; c.fillRect(0, 0, 128, 256);
    c.strokeStyle = E.courant; c.lineCap = 'round'; c.lineJoin = 'round';
    let gr = 3; const h = () => (gr = (gr * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 7; k++) { // traits ondulés le long du courant (vers le bas de la texture = vers l'aval)
      const x0 = 8 + h() * 112, y0 = h() * 256, l = 60 + h() * 110;
      c.lineWidth = 1.2 + h() * 1.3; c.globalAlpha = 0.45 + h() * 0.4; // fins, comme dans la vidéo (P1 42)
      const zig = [];
      for (let y = 0, i = 0; y <= l; y += 14 + h() * 10, i++) zig.push([x0 + (i % 2 ? 1 : -1) * (3 + h() * 7), y0 + y]);
      for (const dy of [0, -256]) { // deux fois : le trait qui dépasse en bas revient en haut (texture répétée)
        c.beginPath(); c.moveTo(zig[0][0], zig[0][1] + dy);
        for (let i = 1; i < zig.length - 1; i++) { // ondulé : courbes qui passent par le milieu de chaque segment
          const [x, y] = zig[i], [x2, y2] = zig[i + 1]; c.quadraticCurveTo(x, y + dy, (x + x2) / 2, (y + y2) / 2 + dy);
        }
        const [xf, yf] = zig[zig.length - 1]; c.lineTo(xf, yf + dy); c.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const pts = chemin.points, pos = [], cols = [], uv = [], idx = [];
    let n = 0, avant = false;
    pts.forEach((p) => {
      const k = Math.min(1, Math.sqrt(p.k) * 1.15), dedans = p.k > 0.02; // racine : un courant faible (chenal du ciel) reste visible
      if (dedans) {
        const nx = Math.cos(p.cap), nz = -Math.sin(p.cap), hw = p.largeur / 2 - 0.2;
        for (const f of [1, -1]) {
          pos.push(p.x + nx * (p.dc + hw * f), p.y + 0.03, p.z + nz * (p.dc + hw * f));
          cols.push(k * 0.6, k * 0.6, k * 0.6);
          uv.push(((1 - f) / 2) * (p.largeur / 3.5), -p.s / 6);
        }
        if (avant) idx.push(n - 2, n - 1, n, n - 1, n + 1, n);
        n += 2;
      }
      avant = dedans;
    });
    if (!n) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.MeshBasicMaterial({ map: tex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    mats.set('trainees', m);
    // Gardé d'un seul tenant (pas découpé) : l'ordre de dessin des objets transparents reste le même (SPEC.md §49).
    ajoute(g, m).userData.garder = true;
    return tex;
  })();
  // Le sol orange : un relief au niveau du haut des berges (hauteur de l'eau la plus proche + hBord), percé là où coule le
  // chenal. Le trou est fait au pochoir (stencil) : le ruban du chenal, invisible et dessiné avant, marque les pixels où le
  // sol ne doit pas être dessiné. (Le relief et le ruban sont à la même hauteur au bord de l'eau.)
  const trou = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp });
  mats.set('trou', trou);
  const trouM = ajoute(simple(ruban(hB, 0, 1), 2), trou);
  trouM.renderOrder = -10;
  trouM.userData.garder = true; // d'un seul tenant (peu de triangles, un seul appel de dessin ; SPEC.md §49)
  const solMat = new THREE.MeshLambertMaterial({ color: C.sol, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc });
  mats.set('sol', solMat);
  // Une case tous les 2 m autour du parcours, puis de plus en plus grandes jusqu'à l'horizon (200 m plus loin).
  const lignes = (a0, a1) => { const o = [a0 - 200, a0 - 100, a0 - 50]; for (let x = a0 - 20; x < a1 + 20; x += 2) o.push(x); o.push(a1 + 20, a1 + 50, a1 + 100, a1 + 200); return o; };
  const solGeo = (() => {
    const lx = lignes(bx0, bx1), lz = lignes(bz0, bz1), nx = lx.length, pos = new Float32Array(nx * lz.length * 3), idx = [];
    // Au ciel, le sol tombe dans le vide (la falaise du bout du canyon : vidéo P1 64 s).
    lz.forEach((z, j) => lx.forEach((x, i) => { pos.set([x, eau(x, z) + (auCiel(x, z) ? -CI.vide : hB), z], (j * nx + i) * 3); }));
    for (let j = 0; j < lz.length - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i; idx.push(a, a + nx, a + 1, a + 1, a + nx, a + nx + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    // Les carrés plans (même une pente régulière) deviennent quelques grands triangles (SPEC.md §49 : même forme, même éclairage).
    return simplifierSol(THREE, g, nx, lz.length, cfg.decor.sol);
  })();
  const sol = ajoute(solGeo, solMat);
  sol.renderOrder = -9;
  // Berges : la bande orange (face côté eau, de sous l'eau jusqu'en haut) et le gros bambou (nœuds tous les 3 m).
  const bande = (pts) => {
    const pos = new Float32Array(pts.length * 6), idx = [];
    pts.forEach((p, i) => {
      pos.set([p.x, p.y - 0.6, p.z, p.x, p.y + hB, p.z], i * 6);
      if (i) { const a = (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return simple(g, 2);
  };
  mats.set('bande', new THREE.MeshLambertMaterial({ color: C.sol, side: THREE.DoubleSide }));
  const noeuds = [], un = new THREE.Vector3(1, 1, 1);
  const bambou = (pts) => {
    const courbe = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p.x, p.y + yB, p.z)));
    const longueur = courbe.getLength();
    ajoute(simple(new THREE.TubeGeometry(courbe, Math.max(2, Math.ceil(longueur / 0.5)), rB, 12, false), 13), mat(C.bambou));
    for (let u = 1.5; u < longueur; u += 3) {
      q.setFromUnitVectors(haut, courbe.getTangentAt(u / longueur));
      noeuds.push(new THREE.Matrix4().compose(courbe.getPointAt(u / longueur), q.clone(), un));
    }
  };
  // Une suite de points de berge coupée en tronçons « canyon » et « ciel » (chaque tronçon garde le point qui suit, pour
  // qu'il n'y ait pas de trou entre deux tronçons). → [{ ciel, pts }]
  const troncons = (pts) => {
    const out = [];
    pts.forEach((p, i) => {
      const t = out[out.length - 1];
      if (!t || t.ciel !== !!p.ciel) { if (t) t.pts.push(p); out.push({ ciel: !!p.ciel, pts: [p] }); } else t.pts.push(p);
    });
    return out.filter((t) => t.pts.length > 1);
  };
  for (const cote of [1, -1]) {
    for (const t of troncons(chemin.berge(cote, { ecart: 0.5 }))) if (!t.ciel) ajoute(bande(t.pts), mats.get('bande'));
    for (const t of troncons(chemin.berge(cote, { ecart: 0.5, retrait: -ep / 2 }))) if (!t.ciel) bambou(t.pts);
  }
  for (const [s, sens] of [[0, -1], [L, 1]]) { // berges en travers aux deux bouts
    if (chemin.a(s).ciel) continue; // au ciel : le rebord (plus bas)
    const p = chemin.a(s, chemin.a(s).dc), hw = p.largeur / 2;
    ajoute(bande([-1, 1].map((k) => ({ x: p.x + p.nx * hw * k, y: p.y, z: p.z + p.nz * hw * k }))), mats.get('bande'));
    const off = (k) => ({ x: p.x + p.nx * (hw + ep / 2) * k + p.tx * sens * ep / 2, y: p.y, z: p.z + p.nz * (hw + ep / 2) * k + p.tz * sens * ep / 2 });
    bambou([off(-1), off(0), off(1)]);
  }
  const iNoeuds = new THREE.InstancedMesh(new THREE.CylinderGeometry(rB + 0.04, rB + 0.04, 0.14, 12), mat(C.bambouNoeud), noeuds.length);
  noeuds.forEach((m, i) => iNoeuds.setMatrixAt(i, m)); iNoeuds.computeBoundingSphere(); scene.add(iNoeuds); objets.push(iNoeuds);


  // ---------- Plateaux de roche rouge saumon en couches, herbe, arbres, rochers (vidéo P1 0 à 22 s) ----------
  // Posés sur une grille autour du chenal (un peu au hasard, avec des trouées), jamais à moins de N.falaises m de l'eau.
  const lots = new Map(), eu = new THREE.Euler(), mm = new THREE.Matrix4();
  const pose = (forme, geo, materiau, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => {
    const k = forme + '|' + materiau.uuid;
    if (!lots.has(k)) lots.set(k, { geo, materiau, liste: [] });
    lots.get(k).liste.push(mm.clone().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(eu.set(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
  };
  // Brins d'herbe et troncs sans leurs fonds (openEnded, SPEC.md §49) : le pied d'un brin est sous le dessus du plateau,
  // le bas d'un tronc posé dessus et son haut dans le feuillage : ces faces n'étaient jamais vues.
  const cube = new THREE.BoxGeometry(1, 1, 1), brinGeo = new THREE.ConeGeometry(0.08, 0.9, 4, 1, true), troncGeo = new THREE.CylinderGeometry(0.28, 0.42, 3.2, 7, 1, true);
  const feuilleGeo = new THREE.IcosahedronGeometry(1.7, 0), rocGeo = new THREE.DodecahedronGeometry(1, 0);
  let graine = 7; const hasard = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const coins = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1], [1, 0], [-1, 0]];
  for (let gx = bx0 - 40; gx < bx1 + 40; gx += 15) {
    for (let gz = bz0 - 40; gz < bz1 + 40; gz += 15) {
      const larg = 10 + hasard() * 8, long = 10 + hasard() * 8, ry = (hasard() - 0.5) * 0.5;
      const cx = gx + (hasard() - 0.5) * 6, cz = gz + (hasard() - 0.5) * 6, couches = 2 + Math.floor(hasard() * 3);
      if (hasard() < 0.18) continue; // des trouées : on voit le sol orange au-delà
      const cs = Math.cos(ry), sn = Math.sin(ry), sur = (a, b) => [cx + a * cs + b * sn, cz - a * sn + b * cs];
      if (coins.some(([a, b]) => chemin.distanceEau(...sur((a * larg) / 2, (b * long) / 2)) < N.falaises || auCiel(...sur((a * larg) / 2, (b * long) / 2)))) continue;
      // Posé sur le sol le plus bas sous lui (là où le sol descend avec le chenal, la roche descend jusqu'en bas).
      let y = hB + Math.min(...coins.map(([a, b]) => eau(...sur((a * larg) / 2, (b * long) / 2)))), retrait = 0;
      for (let k = 0; k < couches; k++) {
        const h = 1.1 + hasard() * 0.9, coul = C.falaises[(k + Math.floor(hasard() * 2)) % C.falaises.length];
        pose('cube', cube, mat(coul, true, 0.28), cx, y + h / 2, cz, larg - retrait * 2, h, long - retrait * 2, 0, ry, 0);
        y += h; retrait += 0.25 + hasard() * 0.6;
      }
      pose('cube', cube, mat(C.falaiseDessus, true, 0.25), cx, y + 0.06, cz, larg - retrait * 2, 0.12, long - retrait * 2, 0, ry, 0);
      const dessus = y + 0.12, lu = larg / 2 - retrait - 1, lo = long / 2 - retrait - 1;
      for (let k = 0; k < 3; k++) {
        const [tx, tz] = sur((hasard() * 2 - 1) * lu, (hasard() * 2 - 1) * lo);
        for (let f = 0; f < 4; f++) pose('brin', brinGeo, mat(C.herbe, true), tx + (hasard() - 0.5) * 0.4, dessus + 0.4, tz + (hasard() - 0.5) * 0.4, 1, 1, 1, (hasard() - 0.5) * 0.9, 0, (hasard() - 0.5) * 0.9);
      }
      const r = hasard(), [tx, tz] = sur((hasard() * 2 - 1) * lu * 0.7, (hasard() * 2 - 1) * lo * 0.7);
      if (r < 0.45) {
        pose('tronc', troncGeo, mat(C.tronc, true), tx, dessus + 1.6, tz);
        pose('feuille', feuilleGeo, mat(C.feuillage[Math.floor(hasard() * 2)], true), tx, dessus + 3.9, tz);
      } else if (r < 0.75) {
        const t = 1.2 + hasard() * 0.8;
        pose('roc', rocGeo, mat(C.rocher, true), tx, dessus + 0.7, tz, t, t * 1.3, t * 0.9, 0, hasard() * 3, 0);
      }
    }
  }
  for (const { geo, materiau, liste } of lots.values()) {
    const inst = new THREE.InstancedMesh(geo, materiau, liste.length);
    liste.forEach((m, i) => inst.setMatrixAt(i, m));
    inst.computeBoundingSphere();
    scene.add(inst); objets.push(inst);
  }

  // ---------- Décor du ciel (section 4, vidéo P1 64-70 s) : rebord turquoise, auge sous l'eau, piliers, brume ----------
  const cotes = [];
  // Liseré (SPEC.md §37) : très mince et plat, `haut` m au-dessus de l'eau (dessin seulement, aucune collision) : petite
  // face côté eau, dessus, face côté vide (jusque sous l'auge) ; couleur par face.
  const rebord = (pts) => {
    const pos = [], col = [], idx = [], cH = new THREE.Color(C.rebord), cC = new THREE.Color(C.rebordCote);
    const faces = [[(p) => [0, -0.4], (p) => [0, CI.haut], cC], [(p) => [0, CI.haut], (p) => [CI.ep, CI.haut], cH], [(p) => [CI.ep, CI.haut], (p) => [CI.ep, -CI.dessous], cC]];
    faces.forEach(([f0, f1, c], k) => {
      const base = pos.length / 3;
      pts.forEach((p, i) => {
        for (const f of [f0, f1]) { const [o, y] = f(p); pos.push(p.x + p.nx * o, p.y + y, p.z + p.nz * o); col.push(c.r, c.g, c.b); }
        if (i) { const a = base + (i - 1) * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return simple(g, 2);
  };
  mats.set('rebord', new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  for (const cote of [1, -1]) for (const t of troncons(chemin.berge(cote, { ecart: 0.5 }))) if (t.ciel) { ajoute(rebord(t.pts), mats.get('rebord')); cotes.push(...t.pts); }
  if (cotes.length) {
    // Le bout du chenal (après la ligne d'arrivée) : le rebord en travers.
    const pf = chemin.a(L, chemin.a(L).dc);
    if (pf.ciel) {
      const g = new THREE.BoxGeometry(pf.largeur + 2 * CI.ep, CI.haut + CI.dessous, CI.ep);
      const m = ajoute(g, mat(C.rebordCote), pf.x + pf.tx * CI.ep / 2, pf.y + (CI.haut - CI.dessous) / 2, pf.z + pf.tz * CI.ep / 2); m.rotation.y = pf.cap;
    }
    // Le dessous de l'auge : un ruban sous l'eau, d'un rebord à l'autre.
    const sous = chemin.points.filter((p) => p.ci), pos = new Float32Array(sous.length * 6), idx = [];
    sous.forEach((p, i) => {
      const nx = Math.cos(p.cap), nz = -Math.sin(p.cap), hw = p.largeur / 2 + CI.ep;
      pos.set([p.x + nx * (p.dc + hw), p.y - CI.dessous, p.z + nz * (p.dc + hw), p.x + nx * (p.dc - hw), p.y - CI.dessous, p.z + nz * (p.dc - hw)], i * 6);
      if (i && sous[i].s - sous[i - 1].s < chemin.pas * 1.5) { const a = (i - 1) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    });
    const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g0.setIndex(idx); g0.computeVertexNormals();
    const g = simple(g0, 2);
    mats.set('auge', new THREE.MeshLambertMaterial({ color: C.rebordCote, side: THREE.DoubleSide }));
    ajoute(g, mats.get('auge'));
    // La brume du vide : un grand plan très clair loin sous les chenaux du ciel (le brouillard le fond dans le ciel au loin).
    const yMin = Math.min(...sous.map((p) => p.y)), brume = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshBasicMaterial({ color: C.brume }));
    brume.rotation.x = -Math.PI / 2; brume.position.set((bx0 + bx1) / 2, yMin - CI.brume, (bz0 + bz1) / 2); scene.add(brume); objets.push(brume);
    brume.userData.garder = true; // un seul grand plan : pas découpé
    mats.set('brume', brume.material);
    // Piliers de roche rose saumon qui montent de la brume (vidéo P1 64-70 s), dessus plat clair, parfois un arbre.
    let gr = 11; const h = () => (gr = (gr * 16807) % 2147483647) / 2147483647;
    const xs = sous.map((p) => p.x), zs = sous.map((p) => p.z), m0 = 40;
    const prisme = new THREE.CylinderGeometry(1, 1, 1, 7), dessusGeo = new THREE.CylinderGeometry(1, 1, 1, 7), lp = new Map();
    const poseP = (k, geo, materiau, x, y, z, sx, sy, sz, ry = 0) => { if (!lp.has(k)) lp.set(k, { geo, materiau, liste: [] }); lp.get(k).liste.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz))); };
    for (let x = Math.min(...xs) - m0; x < Math.max(...xs) + m0; x += CI.ecart) {
      for (let z = Math.min(...zs) - m0; z < Math.max(...zs) + m0; z += CI.ecart) {
        const r = CI.rayon[0] + h() * (CI.rayon[1] - CI.rayon[0]), px = x + (h() - 0.5) * CI.ecart * 0.7, pz = z + (h() - 0.5) * CI.ecart * 0.7;
        if (h() < CI.trous || !auCiel(px, pz) || chemin.distanceEau(px, pz) < r + CI.loin) continue;
        const e = eau(px, pz), haut = e + CI.dessus[0] + h() * (CI.dessus[1] - CI.dessus[0]), bas = e - CI.vide, ry = h() * 6;
        poseP('pilier' + (Math.floor(h() * 3) % 3), prisme, mat(C.falaises[Math.floor(h() * 3) % 3], true, 0.28), px, (haut + bas) / 2, pz, r, haut - bas, r, ry);
        poseP('dessus', dessusGeo, mat(C.falaiseDessus, true, 0.25), px, haut + 0.06, pz, r * 0.97, 0.12, r * 0.97, ry);
        if (h() < 0.4) { // un arbre sur le dessus
          poseP('tronc', troncGeo, mat(C.tronc, true), px, haut + 1.6, pz, 1, 1, 1);
          poseP('feuille', feuilleGeo, mat(C.feuillage[Math.floor(h() * 2)], true), px, haut + 3.9, pz, 1, 1, 1);
        }
      }
    }
    for (const { geo, materiau, liste } of lp.values()) {
      const inst = new THREE.InstancedMesh(geo, materiau, liste.length);
      liste.forEach((m, i) => inst.setMatrixAt(i, m)); inst.computeBoundingSphere(); scene.add(inst); objets.push(inst);
    }
    objets.push({ traverse() {}, dispose() { prisme.dispose(); dessusGeo.dispose(); } });
  }

  // ---------- Parcours : départ, flèches, points de passage, arrivée (décor seulement) ----------
  construireParcours(THREE, scene, cfg, { chemin, PA, ep, hB, rB, objets, mats });
  // ---------- Obstacles (physique + dessin) ----------
  const obstacles = creerObstacles({ THREE, R, monde, scene, cfg, chemin, liste: PA.obstacles, berge: { ep, haut: hB } });
  // ---------- Décor découpé en morceaux le long du parcours et fusionné (SPEC.md §49) ----------
  const morceaux = decouperDecor(THREE, { scene, cfg, chemin, bornes: [0, ...PA.points.map((p) => p.s), L], objets: scene.children.slice(debutScene) });

  const place = (s) => { const p = chemin.a(s); return { s, x: p.x, z: p.z, cap: p.cap }; };
  const lu = {}; // réutilisé à chaque appel d'eauPortante (13 fois par pas de physique : aucune allocation, SPEC.md §44)
  return {
    nom: N.nom,
    eau, // hauteur de l'eau en (x, z) : celle du morceau de chenal le plus proche (pentes des toboggans comprises)
    /**
     * Hauteur de l'eau qui PORTE en (x, z), pour la flottaison : dans le décor du ciel, il n'y a de l'eau que dans le
     * chenal (à côté, c'est le vide : -Infinity, rien ne flotte) ; ailleurs comme `eau`. indice = point du chemin proche
     * (celui du radeau) : la recherche reste locale.
     */
    eauPortante(x, z, indice = 0) {
      if (!auCiel(x, z)) return eau(x, z);
      const l = chemin.localiser(x, z, indice, 8, lu);
      return Math.abs(l.d - l.dc) <= l.largeur / 2 + CI.mouille ? eau(x, z) : -Infinity;
    },
    chemin,
    /** Départ, place de l'écran titre, points de passage, ligne d'arrivée : s (m) le long du chemin. */
    parcours: { depart: place(PA.depart), titre: place(PA.titre), points: PA.points.map((p) => ({ ...place(p.s), nom: p.nom })), arrivee: PA.arrivee, longueur: L },
    obstacles,
    murs,
    hBord: hB,
    /** Avant chaque pas de physique (t = temps du monde à la fin du pas). */
    maj(t) { obstacles.maj(t); },
    /** À chaque image : alpha = où en est l'image entre le dernier pas de physique et le suivant (0…1). */
    dessin(alpha) { obstacles.dessin(alpha); },
    /** Avant de dessiner une image : seuls les morceaux du décor dans le champ de la caméra sont montrés (SPEC.md §49). */
    voir(camera) { morceaux.voir(camera); },
    /** Mesures : morceaux du décor (nombre, montrés, objets, sommets, triangles). */
    morceaux: () => ({ ...morceaux.etat(), sol: solGeo.userData.sol }),
    /** À chaque image (dt en s, 0 en pause) : les traînées du courant filent vers l'aval. */
    anime(dt) { if (trainees) trainees.offset.y += (dt * cfg.eau.courant.traineesVitesse) / 6; },
    liberer() {
      for (const o of objets) {
        scene.remove(o);
        o.traverse((x) => { if (x.geometry) x.geometry.dispose(); });
        if (o.dispose) o.dispose();
      }
      [cube, brinGeo, troncGeo, feuilleGeo, rocGeo].forEach((g) => g.dispose());
      morceaux.liberer();
      mats.forEach((x) => { if (x.map) x.map.dispose(); x.dispose(); });
      obstacles.liberer();
    },
  };
}

/**
 * Panneau en planches (texture dessinée) : planches rouge-brun, fond bleu, lettres jaune pâle (portique « START » de la
 * vidéo, 57,5 s), en police Fredoka. damier = une bande à damier en bas (arrivée). Redessiné quand la police est chargée.
 */
function texPanneau(THREE, texte, K, largeur, hauteur, { fond = K.fond, lettres = K.lettres } = {}) {
  const cv = document.createElement('canvas'), W = 512, H = Math.round((W * hauteur) / largeur);
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  function dessin() {
    c.clearRect(0, 0, W, H);
    // Planches : 3 bandes horizontales, traits plus sombres entre elles.
    c.fillStyle = K.cadre; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(0, 0, 0, .18)';
    for (let k = 1; k < 3; k++) c.fillRect(0, (H * k) / 3 - 2, W, 4);
    c.fillStyle = 'rgba(255, 255, 255, .08)';
    for (let k = 0; k < 3; k++) c.fillRect(0, (H * k) / 3 + 3, W, 5);
    // Fond aux coins arrondis.
    const m = Math.round(H * 0.13), r = H * 0.1;
    c.fillStyle = fond;
    c.beginPath();
    if (c.roundRect) c.roundRect(m * 1.2, m, W - m * 2.4, H - m * 2, r); else c.rect(m * 1.2, m, W - m * 2.4, H - m * 2); // vieux navigateurs
    c.fill();
    // Lettres : contour plus foncé, aussi grandes que le panneau le permet.
    let taille = Math.round((H - m * 2) * 0.78);
    c.font = `700 ${taille}px Fredoka, sans-serif`;
    while (c.measureText(texte).width > W - m * 4 && taille > 10) { taille -= 2; c.font = `700 ${taille}px Fredoka, sans-serif`; }
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const y = m + (H - m * 2) / 2 + taille * 0.04;
    c.lineWidth = Math.max(4, taille * 0.12); c.strokeStyle = K.contourLettres; c.strokeText(texte, W / 2, y);
    c.fillStyle = lettres; c.fillText(texte, W / 2, y);
    tex.needsUpdate = true;
  }
  dessin();
  if (document.fonts && document.fonts.load) document.fonts.load('700 64px Fredoka').then(dessin, () => {});
  return tex;
}

/**
 * Départ, flèches, points de passage et arrivée (js/radeau/parcours.js) : du décor, rien ne touche à la physique.
 * - Portique « DÉPART » au bout du bassin de départ, devant le radeau (vidéo : « START ») : deux poteaux et deux barres en
 *   bambou jaune, liens orange en X, panneau suspendu par deux sangles ; écrit des deux côtés (on le voit de face en
 *   partie, de dos sur l'écran titre).
 * - Portique « POINT DE PASSAGE » là où la vidéo en montre un (point 1, P1 21 s : « CHECK POINT ») : deux grands poteaux
 *   ronds jaune orangé posés sur le sol derrière les berges, plantes roses au pied, grand panneau bleu à lettres jaunes
 *   en haut.
 * - Flèches orange sur l'eau (deux chevrons bordés de blanc, pointe vers l'avant) juste après le départ et à chaque point.
 * - Arrivée (vidéo P2 78,5-81 s, « FINISH ») : le même portique en bambou que le départ, panneau bleu « ARRIVÉE » ;
 *   au pied de chaque poteau, des petites pousses de bambou vertes et des feuilles roses (P2 80,65 s). La ligne d'arrivée
 *   est sous le portique (PARCOURS.arrivee) ; le chenal continue un peu après (P2 81 s).
 */
function construireParcours(THREE, scene, cfg, { chemin, PA, ep, hB, rB, objets, mats }) {
  const C = cfg.couleurs.parcours, G = cfg.parcours.portique;
  const mat = (cle, opts) => { if (!mats.has(cle)) mats.set(cle, new THREE.MeshLambertMaterial(opts)); return mats.get(cle); };
  const bambou = mat('p-bambou', { color: C.bambou }), liens = mat('p-liens', { color: C.liens }), sangle = mat('p-sangle', { color: C.sangle });
  const cadre = mat('p-cadre', { color: C.cadre }), poteauPoint = mat('p-poteau', { color: C.poteauPoint });
  const plante = mat('p-plante', { color: C.plante, side: THREE.DoubleSide });
  /** Un groupe posé sur le chemin à s : x local = gauche, z local = sens de la course. */
  const groupe = (s) => { const p = chemin.a(s, chemin.a(s).dc), g = new THREE.Group(); g.position.set(p.x, p.y, p.z); g.rotation.y = p.cap; scene.add(g); objets.push(g); return { g, p }; };
  const ajoute = (g, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); g.add(o); return o; };
  // Un lien en X (deux bandes croisées) devant et derrière un bambou.
  const lienX = (g, x, y, r) => {
    for (const s of [-1, 1]) for (const a of [Math.PI / 4, -Math.PI / 4]) ajoute(g, new THREE.BoxGeometry(r * 3.4, r * 0.7, 0.05), liens, x, y, s * (r + 0.02), 0, 0, a);
  };
  // Panneau : une boîte en planches ; le texte sur la face tournée vers le radeau qui arrive (-z), et aussi sur l'autre
  // face si deuxFaces. Une seule texture par texte.
  const panneau = (g, texte, y, w, hh, { deuxFaces = false, ...opts } = {}) => {
    const cle = 'p-tex-' + texte;
    if (!mats.has(cle)) mats.set(cle, new THREE.MeshLambertMaterial({ map: texPanneau(THREE, texte, C, w, hh, opts) }));
    const face = mats.get(cle);
    return ajoute(g, new THREE.BoxGeometry(w, hh, 0.14), [cadre, cadre, cadre, cadre, deuxFaces ? face : cadre, face], 0, y, 0);
  };
  // Portique en bambou (« DÉPART », « ARRIVÉE ») : poteaux sur les deux berges (sur le gros bambou), deux barres coupées au
  // milieu, panneau suspendu.
  const portique = (s, texte, { plantes = false, ...opts } = {}) => {
    const { g, p } = groupe(s), xp = p.largeur / 2 + ep / 2, r = G.rayon, H = G.hauteur, [w, hh] = G.panneau;
    if (plantes) for (const k of [-1, 1]) piedPlante(g, k * xp);
    for (const k of [-1, 1]) {
      ajoute(g, new THREE.CylinderGeometry(r, r * 1.1, H, 10), bambou, k * xp, H / 2, 0);
      lienX(g, k * xp, H - 0.75, r); lienX(g, k * xp, H * 0.45, r);
    }
    const yb = H - 0.75, yh = H - 0.2;
    for (const [a, b, y] of [[-xp - 0.4, -0.08, yb], [0.08, xp + 0.4, yb], [-xp - 0.2, -xp * 0.35, yh], [xp * 0.4, xp + 0.2, yh]]) {
      ajoute(g, new THREE.CylinderGeometry(r * 0.85, r * 0.85, b - a, 10), bambou, (a + b) / 2, y, 0, 0, 0, Math.PI / 2);
    }
    lienX(g, -xp * 0.62, yh - 0.25, r * 0.85); lienX(g, xp * 0.7, yh - 0.25, r * 0.85);
    const bas = G.bas, top = bas + hh;
    for (const k of [-1, 1]) ajoute(g, new THREE.BoxGeometry(0.12, yb - top, 0.04), sangle, k * w * 0.3, (yb + top) / 2, 0);
    panneau(g, texte, bas + hh / 2, w, hh, opts);
  };
  // Au pied d'un poteau du portique d'arrivée (vidéo P2 80,65 s) : quelques pousses de bambou vertes et des feuilles roses
  // couchées en étoile, sur le gros bambou de la berge (PROVISOIRE : tailles et nombre).
  const pousse = mat('p-pousse', { color: C.pousse });
  const piedPlante = (g, x) => {
    const haut = hB + 0.3 + rB; // haut du gros bambou de la berge
    [[0.32, 0.2, 0.75], [-0.3, 0.25, 0.55], [0.18, -0.34, 0.65], [-0.22, -0.28, 0.45], [0.4, -0.05, 0.5]].forEach(([dx, dz, h]) => {
      ajoute(g, new THREE.CylinderGeometry(0.06, 0.07, h, 6), pousse, x + dx, haut - 0.15 + h / 2, dz);
    });
    for (let f = 0; f < 6; f++) {
      const a = (f / 6) * Math.PI * 2 + 0.5;
      const feuille = ajoute(g, new THREE.PlaneGeometry(0.2, 0.9), plante, x + Math.cos(a) * 0.4, haut - 0.05, Math.sin(a) * 0.4);
      feuille.rotation.set(0, -a + Math.PI / 2, 0); feuille.rotateX(1.2);
    }
  };
  // Portique d'un point de passage (vidéo P1 21 s).
  const portiquePoint = (s) => {
    const Pp = G.point, { g, p } = groupe(s), xp = p.largeur / 2 + ep + Pp.recul, H = Pp.hauteur, [w, hh] = Pp.panneau;
    for (const k of [-1, 1]) {
      ajoute(g, new THREE.CylinderGeometry(Pp.rayon, Pp.rayon * 1.1, H - hB, 12), poteauPoint, k * xp, hB + (H - hB) / 2, 0);
      for (let f = 0; f < 6; f++) { // touffe de longues feuilles roses, couchées en étoile
        const a = (f / 6) * Math.PI * 2 + 0.3;
        const feuille = ajoute(g, new THREE.PlaneGeometry(0.2, 1.1), plante, k * xp + Math.cos(a) * 0.45, hB + 0.22, Math.sin(a) * 0.45);
        feuille.rotation.set(0, -a + Math.PI / 2, 0); feuille.rotateX(1.15);
      }
    }
    ajoute(g, new THREE.BoxGeometry(xp * 2 + 0.4, 0.32, 0.32), poteauPoint, 0, H - 0.16, 0);
    panneau(g, 'POINT DE PASSAGE', H - 0.32 - hh / 2, w, hh, { fond: C.fondPoint, lettres: C.lettresPoint });
  };
  // Flèches orange sur l'eau : deux chevrons à plat, pointe vers l'avant (+z), bordés de blanc (vidéo P1 3 s et 21 s).
  const F = G.fleche;
  const chevron = (k) => {
    const l = F.largeur / 2, e = F.epaisseur, h = F.hauteur, cy = (h + e) / 2, sh = new THREE.Shape();
    // Pointe vers -y dans le plan de la forme : une fois couchée (rotation de -90° autour de x), elle pointe vers +z.
    const pts = [[-l, h], [0, 0], [l, h], [l, h + e], [0, e], [-l, h + e]].map(([x, y]) => [x * k, (y - cy) * k]);
    sh.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach(([x, y]) => sh.lineTo(x, y)); sh.closePath();
    return new THREE.ShapeGeometry(sh);
  };
  const decale = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const orange = mat('p-fleche', { color: C.fleche, ...decale }), blanc = mat('p-flecheBord', { color: C.flecheBord, ...decale });
  const gFond = chevron(1.22), gDessus = chevron(1);
  const fleches = (s) => {
    const { g, p } = groupe(s);
    g.rotation.order = 'YXZ'; g.rotation.x = -Math.atan(p.pente); // à plat sur l'eau, même dans une pente (point 4, au ciel)
    for (const dz of [0, F.ecart]) {
      ajoute(g, gFond, blanc, 0, 0.02, dz, -Math.PI / 2);  // bord blanc (chevron un peu plus grand)
      ajoute(g, gDessus, orange, 0, 0.035, dz, -Math.PI / 2);
    }
  };
  portique(PA.portiqueDepart, 'DÉPART', { deuxFaces: true });
  PA.fleches.forEach(fleches);
  PA.points.forEach((p) => { if (p.portique) portiquePoint(p.s); });
  portique(PA.arrivee, 'ARRIVÉE', { plantes: true });
}
