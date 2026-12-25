// Jeu du radeau : le décor découpé en morceaux (SPEC.md §49). But : beaucoup moins d'appels de dessin et de triangles par
// image (vieilles télés), SANS changer l'image. Réglages : config.decor.
// - Morceaux : chaque section du parcours (entre deux points de passage) est coupée en morceaux d'au plus `morceau` m.
//   Chaque bout de décor fixe (eau, berges, plateaux, herbe, arbres, rochers, piliers du ciel, obstacles qui ne bougent
//   pas, portiques, flèches…) va dans le morceau du point du parcours le plus proche s'il est à moins de `pres` m du
//   milieu du chenal, sinon dans une case de terrain de `case` m (horizon, sol lointain). Les grands objets (sol, eau,
//   bambou des berges, rouleaux…) sont coupés triangle par triangle. Le sol (matière percée au pochoir) est rangé par
//   section entière (moins d'appels).
// - Fusion : dans un morceau, tout ce qui se dessine de la même façon devient UN seul objet. Les couleurs des matières
//   passent dans les sommets (couleur et lueur, `emissive`), les facettes (flatShading) gardent la normale de leur face,
//   une face visible des deux côtés devient deux faces dos à dos : l'éclairage calculé est le même. Les obstacles qui
//   bougent restent à part, mais les pièces qui bougent ensemble sont fusionnées entre elles (nœuds marqués
//   `userData.bouge` dans obstacles.js).
// - Visibilité : à chaque image, un morceau (et chaque objet dedans) n'est dessiné que s'il touche le champ de la caméra
//   jusqu'au bout du brouillard (au-delà, tout a déjà exactement la couleur du ciel) ; les autres sont masqués.
// - Simplification sans perte visible : `simplifierRangees` retire les rangées de sommets alignées (eau, berges, bambou,
//   rouleaux : une ligne droite n'a besoin que de ses deux bouts), `simplifierColonnes` les colonnes du milieu uni de
//   l'eau, `simplifierSol` remplace les carrés plans du sol (même en pente) par quelques grands triangles.
// Les objets d'origine des obstacles restent dans la scène, cachés : la caméra s'en sert pour savoir s'ils la gênent
// (rayons de jeu.js) ; les autres sont retirés de la scène.

/**
 * Matière partagée du décor fusionné : Lambert, couleur ET lueur (emissive) de chaque sommet (attributs `color` et
 * `lueur`), même face visible et même décalage de profondeur que les matières d'origine.
 */
function matiereDecor(THREE, m, side) {
  const o = { vertexColors: true, side };
  if (m.polygonOffset) Object.assign(o, { polygonOffset: true, polygonOffsetFactor: m.polygonOffsetFactor, polygonOffsetUnits: m.polygonOffsetUnits });
  const mat = new THREE.MeshLambertMaterial(o);
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec3 lueur;\nvarying vec3 vLueur;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvLueur = lueur;');
    sh.fragmentShader = 'varying vec3 vLueur;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance += vLueur;');
  };
  mat.customProgramCacheKey = () => 'radeau-decor-lueur';
  return mat;
}

/**
 * Retire les rangées de sommets inutiles d'une géométrie faite de rangées de `parRangee` sommets reliées deux à deux
 * (ruban de l'eau, berges, rebord du ciel, tube du bambou…) : une rangée part si elle est, à `tolerance` m près (et
 * normales, couleurs, coordonnées de texture aussi), sur la ligne entre la dernière rangée gardée et une rangée plus loin
 * (au plus `portee` rangées). Une ligne droite ne garde que ses deux bouts ; un virage garde ce qu'il faut. Les rangées
 * non reliées (trous du ruban) sont respectées. → une nouvelle géométrie (ou la même si elle n'a pas cette forme).
 */
export function simplifierRangees(THREE, geo, parRangee, { tolerance, portee }) {
  const K = parRangee, P = geo.attributes.position, nR = P.count / K, idx = geo.index && geo.index.array;
  if (!idx || nR !== Math.floor(nR) || nR < 3) return geo;
  // Motif : les triangles qui relient la rangée r à r + 1 (mêmes sommets relatifs pour chaque paire reliée).
  const parPaire = Array.from({ length: nR - 1 }, () => []);
  for (let t = 0; t < idx.length; t += 3) {
    const ra = Math.floor(idx[t] / K), rb = Math.floor(idx[t + 1] / K), rc = Math.floor(idx[t + 2] / K), r0 = Math.min(ra, rb, rc);
    if (Math.max(ra, rb, rc) !== r0 + 1) return geo;
    parPaire[r0].push(idx[t] - r0 * K, idx[t + 1] - r0 * K, idx[t + 2] - r0 * K);
  }
  const motif = parPaire.find((l) => l.length);
  if (!motif) return geo;
  const relie = parPaire.map((l) => l.length > 0);
  for (const l of parPaire) if (l.length && (l.length !== motif.length || l.some((v, i) => v !== motif[i]))) return geo;
  // Attributs comparés, avec leur tolérance.
  const attrs = Object.entries(geo.attributes).map(([nom, a]) => ({ nom, a, tol: nom === 'position' ? tolerance : nom === 'normal' ? 0.01 : nom === 'uv' ? 0.002 : 0.004 }));
  const centre = (r, o) => { o[0] = o[1] = o[2] = 0; for (let k = 0; k < K; k++) { o[0] += P.getX(r * K + k); o[1] += P.getY(r * K + k); o[2] += P.getZ(r * K + k); } o[0] /= K; o[1] /= K; o[2] /= K; return o; };
  const ca = [0, 0, 0], cb = [0, 0, 0], cm = [0, 0, 0];
  /** La rangée m est-elle sur la ligne entre les rangées a et b ? */
  const surLaLigne = (a, b, m) => {
    centre(a, ca); centre(b, cb); centre(m, cm);
    const ux = cb[0] - ca[0], uy = cb[1] - ca[1], uz = cb[2] - ca[2], l2 = ux * ux + uy * uy + uz * uz;
    if (l2 < 1e-12) return false;
    const t = ((cm[0] - ca[0]) * ux + (cm[1] - ca[1]) * uy + (cm[2] - ca[2]) * uz) / l2;
    if (t <= 0 || t >= 1) return false;
    for (const { a: at, tol } of attrs) {
      const s = at.itemSize, arr = at.array;
      for (let k = 0; k < K; k++) {
        const ia = (a * K + k) * s, ib = (b * K + k) * s, im = (m * K + k) * s;
        for (let c = 0; c < s; c++) if (Math.abs(arr[im + c] - (arr[ia + c] + (arr[ib + c] - arr[ia + c]) * t)) > tol) return false;
      }
    }
    return true;
  };
  const garde = new Uint8Array(nR);
  let r = 0;
  while (r < nR) {
    let e = r; // suite de rangées reliées : r … e
    while (e < nR - 1 && relie[e]) e++;
    garde[r] = 1; garde[e] = 1;
    let a = r;
    while (a < e) {
      let b = a + 1;
      while (b < e && b + 1 - a <= portee) {
        let ok = true;
        for (let m = a + 1; m <= b && ok; m++) ok = surLaLigne(a, b + 1, m);
        if (!ok) break;
        b++;
      }
      garde[b] = 1; a = b;
    }
    r = e + 1;
  }
  // Nouvelle géométrie : les rangées gardées, reliées comme avant.
  const nouv = new Int32Array(nR).fill(-1);
  let n = 0;
  for (let i = 0; i < nR; i++) if (garde[i]) nouv[i] = n++;
  if (n === nR) return geo;
  const g = new THREE.BufferGeometry();
  for (const { nom, a: at } of attrs) {
    const s = at.itemSize, out = new Float32Array(n * K * s);
    for (let i = 0; i < nR; i++) if (garde[i]) out.set(at.array.subarray(i * K * s, (i + 1) * K * s), nouv[i] * K * s);
    g.setAttribute(nom, new THREE.BufferAttribute(out, s));
  }
  const index = [];
  let prec = -1;
  for (let i = 0; i < nR; i++) {
    if (!garde[i]) continue;
    if (prec >= 0 && relie[prec]) for (let k = 0; k < motif.length; k++) { const v = motif[k]; index.push(v < K ? nouv[prec] * K + v : nouv[i] * K + v - K); }
    prec = i;
  }
  g.setIndex(index);
  geo.dispose();
  return g;
}

/**
 * Même chose en travers : retire les colonnes de sommets inutiles d'un ruban fait de rangées de `parRangee` sommets
 * reliées par des quadrilatères (a, a+1, b, a+1, b+1, b). Une colonne part si, dans TOUTES les rangées, son sommet est
 * sur la ligne entre la dernière colonne gardée et une colonne plus loin (position, normale, couleur, texture : mêmes
 * tolérances). Le milieu uni de l'eau ne garde que ses bords. → une nouvelle géométrie (ou la même).
 */
export function simplifierColonnes(THREE, geo, parRangee, { tolerance }) {
  const K = parRangee, P = geo.attributes.position, nR = P.count / K, idx = geo.index && geo.index.array;
  if (!idx || nR !== Math.floor(nR) || K < 3) return geo;
  // Chaque paire de rangées reliée doit avoir exactement le motif du ruban.
  const relie = new Uint8Array(nR);
  for (let t = 0; t < idx.length; t += 6) {
    const r = Math.floor(idx[t] / K), a = r * K, b = a + K, k = idx[t] - a;
    if (k < 0 || k > K - 2 || idx[t + 1] !== a + k + 1 || idx[t + 2] !== b + k || idx[t + 3] !== a + k + 1 || idx[t + 4] !== b + k + 1 || idx[t + 5] !== b + k) return geo;
    relie[r] = 1;
  }
  if (idx.length !== relie.reduce((x, y) => x + y, 0) * (K - 1) * 6) return geo;
  const attrs = Object.entries(geo.attributes).map(([nom, a]) => ({ a, tol: nom === 'position' ? tolerance : nom === 'normal' ? 0.01 : nom === 'uv' ? 0.002 : 0.004 }));
  const X = P.array;
  /** Le sommet de la colonne m est-il, dans chaque rangée, sur la ligne entre les colonnes a et b ? */
  const surLaLigne = (a, b, m) => {
    for (let r = 0; r < nR; r++) {
      const ia = r * K + a, ib = r * K + b, im = r * K + m;
      const ux = X[ib * 3] - X[ia * 3], uy = X[ib * 3 + 1] - X[ia * 3 + 1], uz = X[ib * 3 + 2] - X[ia * 3 + 2], l2 = ux * ux + uy * uy + uz * uz;
      if (l2 < 1e-12) return false;
      const t = ((X[im * 3] - X[ia * 3]) * ux + (X[im * 3 + 1] - X[ia * 3 + 1]) * uy + (X[im * 3 + 2] - X[ia * 3 + 2]) * uz) / l2;
      if (t <= 0 || t >= 1) return false;
      for (const { a: at, tol } of attrs) {
        const sz = at.itemSize, arr = at.array;
        for (let c = 0; c < sz; c++) if (Math.abs(arr[im * sz + c] - (arr[ia * sz + c] + (arr[ib * sz + c] - arr[ia * sz + c]) * t)) > tol) return false;
      }
    }
    return true;
  };
  const garde = [0];
  let a = 0;
  while (a < K - 1) {
    let b = a + 1;
    while (b < K - 1) {
      let ok = true;
      for (let m = a + 1; m <= b && ok; m++) ok = surLaLigne(a, b + 1, m);
      if (!ok) break;
      b++;
    }
    garde.push(b); a = b;
  }
  const n = garde.length;
  if (n === K) return geo;
  const g = new THREE.BufferGeometry();
  for (const [nom, at] of Object.entries(geo.attributes)) {
    const sz = at.itemSize, out = new Float32Array(nR * n * sz);
    for (let r = 0; r < nR; r++) for (let j = 0; j < n; j++) for (let c = 0; c < sz; c++) out[(r * n + j) * sz + c] = at.array[(r * K + garde[j]) * sz + c];
    g.setAttribute(nom, new THREE.BufferAttribute(out, sz));
  }
  const index = [];
  for (let r = 0; r < nR - 1; r++) {
    if (!relie[r]) continue;
    const A = r * n, B = A + n;
    for (let k = 0; k < n - 1; k++) index.push(A + k, A + k + 1, B + k, A + k + 1, B + k + 1, B + k);
  }
  g.setIndex(index);
  geo.dispose();
  return g;
}

/**
 * Sol en grille (nx × nz sommets, deux triangles par case, normales déjà calculées), simplifié par carrés : une tuile de
 * `tuile` × `tuile` cases plane (tous ses sommets sur un même plan à `tolerance` m près, toutes ses normales égales à
 * celle du plan à `normale` près : une pente régulière aussi) devient un éventail de quelques triangles autour de son
 * milieu ; sinon elle est coupée en 4 carrés, et ainsi de suite jusqu'à 2 × 2 cases ; une case seule garde ses deux
 * triangles. Le bord de chaque éventail garde tous les sommets utilisés par ses voisins (aucune fente).
 * Même forme et même éclairage, à ces tolérances près.
 */
export function simplifierSol(THREE, geo, nx, nz, { tuile, tolerance, normale }) {
  const P = geo.attributes.position.array, N = geo.attributes.normal.array;
  const ci = nx - 1, cj = nz - 1;
  const v = (i, j, o) => P[(j * nx + i) * 3 + o];
  // Plan d'un carré de cases [i0, i1] × [j0, j1] s'il est plan, sinon null : { x, y, z, d } (normale vers le haut, n·p = d).
  function planDe(i0, i1, j0, j1) {
    const ux = v(i1, j0, 0) - v(i0, j0, 0), uy = v(i1, j0, 1) - v(i0, j0, 1), uz = v(i1, j0, 2) - v(i0, j0, 2);
    const wx = v(i0, j1, 0) - v(i0, j0, 0), wy = v(i0, j1, 1) - v(i0, j0, 1), wz = v(i0, j1, 2) - v(i0, j0, 2);
    let px = wy * uz - wz * uy, py = wz * ux - wx * uz, pz = wx * uy - wy * ux;
    const l = Math.hypot(px, py, pz) * (py < 0 ? -1 : 1);
    px /= l; py /= l; pz /= l;
    if (!(py > 0.5)) return null;
    const d = px * v(i0, j0, 0) + py * v(i0, j0, 1) + pz * v(i0, j0, 2);
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const k = (j * nx + i) * 3;
        if (Math.abs(px * P[k] + py * P[k + 1] + pz * P[k + 2] - d) > tolerance) return null;
        if (Math.abs(N[k] - px) > normale || Math.abs(N[k + 1] - py) > normale || Math.abs(N[k + 2] - pz) > normale) return null;
      }
    }
    return { x: px, y: py, z: pz, d };
  }
  // 1) Les carrés : plans (éventails) ou cases seules.
  const carres = [], utile = new Uint8Array(nx * nz); // utile : sommet utilisé par un voisin (coin d'un carré, case seule)
  const marque = (i, j) => { utile[j * nx + i] = 1; };
  function couper(i0, i1, j0, j1) {
    const plan = i1 - i0 > 1 || j1 - j0 > 1 ? planDe(i0, i1, j0, j1) : null;
    if (plan || (i1 - i0 <= 1 && j1 - j0 <= 1)) {
      carres.push({ i0, i1, j0, j1, plan });
      if (plan) { marque(i0, j0); marque(i1, j0); marque(i0, j1); marque(i1, j1); }
      else for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) marque(i, j);
      return;
    }
    const im = i1 - i0 > 1 ? (i0 + i1) >> 1 : i1, jm = j1 - j0 > 1 ? (j0 + j1) >> 1 : j1;
    for (const [a0, a1] of im < i1 ? [[i0, im], [im, i1]] : [[i0, i1]]) for (const [b0, b1] of jm < j1 ? [[j0, jm], [jm, j1]] : [[j0, j1]]) couper(a0, a1, b0, b1);
  }
  for (let j = 0; j < cj; j += tuile) for (let i = 0; i < ci; i += tuile) couper(i, Math.min(ci, i + tuile), j, Math.min(cj, j + tuile));
  // 2) Les triangles.
  const pos = [], nor = [], index = [], num = new Int32Array(nx * nz).fill(-1);
  const sommet = (i, j) => {
    const k = j * nx + i;
    if (num[k] < 0) { num[k] = pos.length / 3; pos.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); nor.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]); }
    return num[k];
  };
  for (const { i0, i1, j0, j1, plan } of carres) {
    if (!plan) { // cases d'origine (mêmes triangles que la grille)
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const s00 = sommet(i, j), s01 = sommet(i, j + 1), s10 = sommet(i + 1, j), s11 = sommet(i + 1, j + 1);
        index.push(s00, s01, s10, s10, s01, s11);
      }
      continue;
    }
    // Bord du carré dans l'ordre, avec chaque sommet utilisé par un voisin (et les 4 coins).
    const bord = [];
    for (let i = i0; i < i1; i++) if (i === i0 || utile[j0 * nx + i]) bord.push(sommet(i, j0));
    for (let j = j0; j < j1; j++) if (j === j0 || utile[j * nx + i1]) bord.push(sommet(i1, j));
    for (let i = i1; i > i0; i--) if (i === i1 || utile[j1 * nx + i]) bord.push(sommet(i, j1));
    for (let j = j1; j > j0; j--) if (j === j1 || utile[j * nx + i0]) bord.push(sommet(i0, j));
    // Milieu du carré, sur son plan, avec la normale du plan.
    const cx = (v(i0, j0, 0) + v(i1, j0, 0)) / 2, cz = (v(i0, j0, 2) + v(i0, j1, 2)) / 2, c = pos.length / 3;
    pos.push(cx, (plan.d - plan.x * cx - plan.z * cz) / plan.y, cz); nor.push(plan.x, plan.y, plan.z);
    // Éventail tourné vers le haut (même sens que les cases : (c, b[k+1], b[k]) pour ce parcours du bord).
    for (let k = 0; k < bord.length; k++) index.push(c, bord[(k + 1) % bord.length], bord[k]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  g.userData.sol = { plans: carres.filter((c) => c.plan).length, cases: carres.filter((c) => !c.plan).length, triangles: index.length / 3, avant: geo.index.count / 3 };
  geo.dispose();
  return g;
}

/**
 * Découpe et fusionne le décor fixe du niveau (objets de premier niveau de la scène, `objets`) en morceaux le long du
 * parcours ; `bornes` = s (m) des limites des sections (départ, points de passage, fin). → { voir(camera), etat(), liberer() }
 */
export function decouperDecor(THREE, { scene, cfg, chemin, bornes, objets }) {
  const D = cfg.decor;
  // ---------- Morceaux : chaque section coupée en parts égales d'au plus D.morceau m ----------
  const debuts = [], sectionDe = [];
  for (let k = 0; k < bornes.length - 1; k++) {
    const a = bornes[k], b = bornes[k + 1], n = Math.max(1, Math.ceil((b - a) / D.morceau - 1e-9));
    for (let i = 0; i < n; i++) { debuts.push(a + ((b - a) * i) / n); sectionDe.push(k); }
  }
  const sIci = chemin.grilleS({ pasGrille: D.grille }), ici = {};
  // Lieu d'un point : le morceau de l'endroit du parcours le plus proche s'il est à moins de D.pres m du milieu du
  // chenal (nombre), sinon sa case de terrain de D.case m de côté (« i|j » : horizon, sol lointain).
  const lieuDe = (x, z) => {
    const s = sIci(x, z);
    chemin.a(s, 0, ici);
    if (Math.hypot(x - ici.x, z - ici.z) > D.pres) return Math.floor(x / D.case) + '|' + Math.floor(z / D.case);
    let lo = 0, hi = debuts.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (debuts[m] <= s) lo = m; else hi = m - 1; }
    return lo;
  };

  // ---------- Façons de dessiner (« genres ») ----------
  // Une matière Lambert simple (sans texture, opaque, sans pochoir) est convertie : couleur et lueur dans les sommets,
  // une seule matière par face visible et décalage de profondeur. Les autres (sol percé, pochoir, panneaux à texture…)
  // gardent leur matière : on ne fusionne que ce qui a exactement la même.
  const genres = new Map(), nos = [];
  function genre(m) {
    const conv = m.isMeshLambertMaterial && !m.map && !m.alphaMap && !m.emissiveMap && !m.transparent && m.opacity === 1 && m.fog
      && !m.stencilWrite && m.colorWrite && m.depthWrite && m.depthTest && m.blending === THREE.NormalBlending && !m.wireframe;
    // Une face visible des deux côtés devient deux faces dos à dos (même éclairage) : une matière de moins.
    const side = conv && m.side === THREE.DoubleSide ? THREE.FrontSide : m.side;
    const cle = conv ? `decor|${side}|${m.polygonOffset ? m.polygonOffsetFactor + ',' + m.polygonOffsetUnits : ''}` : 'mat|' + m.uuid;
    let g = genres.get(cle);
    if (!g) {
      g = { cle, converti: conv, matiere: conv ? matiereDecor(THREE, m, side) : m };
      if (conv) nos.push(g.matiere);
      genres.set(cle, g);
    }
    return g;
  }

  // ---------- Tas de triangles (un par lieu, genre et ordre de dessin) ----------
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3(), n3 = new THREE.Matrix3(), coul = new THREE.Color();
  const mI = new THREE.Matrix4(), mT = new THREE.Matrix4(), sph = new THREE.Sphere();
  function nouveauxTas() { return new Map(); }
  function tasDe(tous, lieu, g, ordre) {
    // Matière à part (sol percé, panneaux…) : un tas par section entière plutôt que par morceau (moins d'appels).
    if (typeof lieu === 'number' && !g.converti && !tous.mobile) lieu = 'S' + sectionDe[lieu];
    const k = lieu + '|' + g.cle + '|' + ordre;
    let t = tous.get(k);
    if (!t) { t = { lieu, genre: g, ordre, pos: [], nor: [], col: [], lue: [], uv: [], idx: [], n: 0, avecUv: null, avecCouleur: null }; tous.set(k, t); }
    return t;
  }
  /**
   * Ajoute une géométrie transformée par M aux tas. lieu : nombre fixe, ou null = morceau de chaque triangle (milieu).
   */
  function ajouterGeo(tous, geo, M, materiaux, ordre, lieu) {
    const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, U = geo.attributes.uv;
    const idx = geo.index ? geo.index.array : null, total = idx ? idx.length : P.count;
    const miroir = M.determinant() < 0;
    n3.getNormalMatrix(M);
    const tp = new Float32Array(P.count * 3), tn = new Float32Array(P.count * 3);
    for (let i = 0; i < P.count; i++) {
      va.fromBufferAttribute(P, i).applyMatrix4(M); tp[i * 3] = va.x; tp[i * 3 + 1] = va.y; tp[i * 3 + 2] = va.z;
      if (N) { vb.fromBufferAttribute(N, i).applyMatrix3(n3).normalize(); tn[i * 3] = vb.x; tn[i * 3 + 1] = vb.y; tn[i * 3 + 2] = vb.z; } else tn[i * 3 + 1] = 1;
    }
    const groupes = Array.isArray(materiaux) && geo.groups.length ? geo.groups : [{ start: 0, count: total, materialIndex: 0 }];
    const renum = new Map(), renumDos = new Map(); // tas → Int32Array (sommet d'origine → sommet du tas ; faces de dos)
    for (const gr of groupes) {
      const m = Array.isArray(materiaux) ? materiaux[gr.materialIndex] : materiaux;
      if (!m || !m.visible) continue;
      const G = genre(m), plat = G.converti && m.flatShading, sommetsCouleur = G.converti && m.vertexColors && C;
      const deux = G.converti && m.side === THREE.DoubleSide; // aussi la face de dos (sommets à part, normales inversées)
      const lueur = G.converti ? m.emissive : null;
      const fin = Math.min(total, gr.start + gr.count);
      for (let t = gr.start; t + 2 < fin; t += 3) {
        const a = idx ? idx[t] : t, b = idx ? idx[t + (miroir ? 2 : 1)] : t + (miroir ? 2 : 1), c = idx ? idx[t + (miroir ? 1 : 2)] : t + (miroir ? 1 : 2);
        const l = lieu !== null ? lieu : lieuDe((tp[a * 3] + tp[b * 3] + tp[c * 3]) / 3, (tp[a * 3 + 2] + tp[b * 3 + 2] + tp[c * 3 + 2]) / 3);
        const T = tasDe(tous, l, G, ordre);
        if (T.avecUv === null) { T.avecUv = !G.converti && !!U; T.avecCouleur = !G.converti && !!C; }
        const pousse = (i, nx, ny, nz) => {
          T.pos.push(tp[i * 3], tp[i * 3 + 1], tp[i * 3 + 2]);
          T.nor.push(nx, ny, nz);
          if (G.converti) {
            if (sommetsCouleur) coul.setRGB(C.getX(i), C.getY(i), C.getZ(i)).multiply(m.color); else coul.copy(m.color);
            T.col.push(coul.r, coul.g, coul.b); T.lue.push(lueur.r, lueur.g, lueur.b);
          } else {
            if (T.avecCouleur) { if (C) T.col.push(C.getX(i), C.getY(i), C.getZ(i)); else T.col.push(1, 1, 1); }
          }
          if (T.avecUv) { if (U) T.uv.push(U.getX(i), U.getY(i)); else T.uv.push(0, 0); }
          return T.n++;
        };
        if (plat) { // facette : 3 sommets à elle, avec la normale de sa face (ce que calcule flatShading)
          va.set(tp[a * 3], tp[a * 3 + 1], tp[a * 3 + 2]); vb.set(tp[b * 3], tp[b * 3 + 1], tp[b * 3 + 2]); vc.set(tp[c * 3], tp[c * 3 + 1], tp[c * 3 + 2]);
          vc.sub(vb); va.sub(vb); vc.cross(va).normalize();
          T.idx.push(pousse(a, vc.x, vc.y, vc.z), pousse(b, vc.x, vc.y, vc.z), pousse(c, vc.x, vc.y, vc.z));
          if (deux) T.idx.push(pousse(a, -vc.x, -vc.y, -vc.z), pousse(c, -vc.x, -vc.y, -vc.z), pousse(b, -vc.x, -vc.y, -vc.z));
        } else {
          let r = renum.get(T);
          if (!r) { r = new Int32Array(P.count).fill(-1); renum.set(T, r); }
          for (const i of [a, b, c]) { if (r[i] < 0) r[i] = pousse(i, tn[i * 3], tn[i * 3 + 1], tn[i * 3 + 2]); T.idx.push(r[i]); }
          if (deux) {
            let rd = renumDos.get(T);
            if (!rd) { rd = new Int32Array(P.count).fill(-1); renumDos.set(T, rd); }
            for (const i of [a, c, b]) { if (rd[i] < 0) rd[i] = pousse(i, -tn[i * 3], -tn[i * 3 + 1], -tn[i * 3 + 2]); T.idx.push(rd[i]); }
          }
        }
      }
    }
  }
  /** Ajoute un objet (et ses enfants) aux tas, dans le repère `repere` (matrice inverse ; null = le monde). */
  function ajouterObjet(tous, racine, inverse, lieuDe, saute) {
    racine.traverse((m) => {
      if (!m.isMesh || (saute && saute(m))) return;
      for (let p = m; p && p !== racine.parent; p = p.parent) if (!p.visible) return;
      const geo = m.geometry;
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const base = inverse ? mT.multiplyMatrices(inverse, m.matrixWorld) : mT.copy(m.matrixWorld);
      if (m.isInstancedMesh) {
        for (let i = 0; i < m.count; i++) {
          m.getMatrixAt(i, mI);
          const M = mI.premultiply(base);
          sph.copy(geo.boundingSphere).applyMatrix4(M);
          ajouterGeo(tous, geo, M, m.material, m.renderOrder, lieuDe(sph, false));
        }
      } else {
        sph.copy(geo.boundingSphere).applyMatrix4(base);
        ajouterGeo(tous, geo, base, m.material, m.renderOrder, lieuDe(sph, true));
      }
    });
  }
  /** Fabrique l'objet dessiné d'un tas. */
  function construire(T) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(T.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(T.nor, 3));
    if (T.genre.converti) { g.setAttribute('color', new THREE.Float32BufferAttribute(T.col, 3)); g.setAttribute('lueur', new THREE.Float32BufferAttribute(T.lue, 3)); }
    else {
      if (T.avecCouleur) g.setAttribute('color', new THREE.Float32BufferAttribute(T.col, 3));
      if (T.avecUv) g.setAttribute('uv', new THREE.Float32BufferAttribute(T.uv, 2));
    }
    g.setIndex(T.idx);
    g.computeBoundingSphere();
    const o = new THREE.Mesh(g, T.genre.matiere);
    o.renderOrder = T.ordre;
    o.raycast = () => {}; // dessin seulement (la caméra teste les obstacles d'origine)
    geos.push(g);
    return o;
  }

  const geos = [], morceaux = debuts.map((s, i) => ({ debut: s, fin: ((v) => (v != null ? v : chemin.longueur))(debuts[i + 1]), groupe: new THREE.Group(), sphere: new THREE.Sphere() }));
  const tous = nouveauxTas();
  const grand = D.morceau / 4; // un objet plus grand (rayon, m) est coupé triangle par triangle
  const lieuMorceau = (s, entier) => (entier && s.radius > grand ? null : lieuDe(s.center.x, s.center.z));
  const bouge = (o) => { let oui = false; o.traverse((x) => { if (x.userData.bouge) oui = true; }); return oui; };
  let mobiles = 0;
  for (const o of objets) {
    if (o.userData.garder) continue;
    o.updateMatrixWorld(true);
    if (o.userData.obstacle && bouge(o)) { fusionnerMobile(o); mobiles++; continue; }
    ajouterObjet(tous, o, null, lieuMorceau, null);
    if (o.userData.obstacle) o.visible = false; // gardé (caché) pour les rayons de la caméra
    else scene.remove(o);
  }
  /**
   * Obstacle qui bouge : ses pièces fixes l'une par rapport à l'autre (même nœud mobile, ou le groupe lui-même) sont
   * fusionnées dans ce nœud ; les pièces d'origine restent, cachées (rayons de la caméra).
   */
  function fusionnerMobile(gr) {
    const reperes = [gr];
    gr.traverse((x) => { if (x !== gr && x.userData.bouge && !x.isMesh) reperes.push(x); });
    for (const R of reperes) {
      const t = nouveauxTas(), inv = new THREE.Matrix4().copy(R.matrixWorld).invert(), caches = [];
      t.mobile = true; // tout dans le repère de l'obstacle (pas de lieu)
      // Les pièces sous R, sans passer par un autre nœud qui bouge (ni une pièce qui bouge elle-même).
      const sous = (m) => { for (let p = m; p && p !== R; p = p.parent) if (p.userData.bouge) return true; return false; };
      ajouterObjet(t, R, inv, () => 0, (m) => { if (sous(m)) return true; caches.push(m); return false; });
      for (const T of t.values()) R.add(construire(T));
      for (const m of caches) m.visible = false;
    }
  }
  const cases = new Map(); // décor lointain : une case de terrain = un groupe à part
  for (const T of tous.values()) {
    let m = morceaux[T.lieu];
    if (typeof T.lieu === 'string') {
      m = cases.get(T.lieu);
      if (!m) {
        const sec = T.lieu[0] === 'S' ? +T.lieu.slice(1) : -1;
        m = sec >= 0 ? { debut: bornes[sec], fin: bornes[sec + 1], section: sec + 1 } : { debut: null, fin: null, case: T.lieu };
        Object.assign(m, { groupe: new THREE.Group(), sphere: new THREE.Sphere() });
        cases.set(T.lieu, m); morceaux.push(m);
      }
    }
    m.groupe.add(construire(T));
  }
  // Boule qui contient chaque morceau (test de visibilité) ; les morceaux vides ne sont pas gardés.
  const box = new THREE.Box3(), b2 = new THREE.Box3();
  const pleins = morceaux.filter((m) => m.groupe.children.length);
  for (const m of pleins) {
    box.makeEmpty();
    for (const o of m.groupe.children) { o.geometry.computeBoundingBox(); box.union(b2.copy(o.geometry.boundingBox)); }
    box.getBoundingSphere(m.sphere);
    m.groupe.userData.morceau = m.case ? { case: m.case } : m.section ? { section: m.section, debut: m.debut, fin: m.fin } : { debut: m.debut, fin: m.fin };
    scene.add(m.groupe);
  }

  // ---------- Visibilité : à chaque image, d'après la caméra ----------
  const champ = new THREE.Frustum(), pv = new THREE.Matrix4();
  let vus = pleins.length;
  return {
    /**
     * Montre les morceaux (et, dedans, les objets) qui touchent le champ de la caméra jusqu'au bout du brouillard, masque
     * les autres. Au-delà du brouillard (profondeur), tout a déjà exactement la couleur du ciel : rien ne change à l'écran.
     */
    voir(camera) {
      camera.updateMatrixWorld();
      const far = camera.far, loin = scene.fog ? Math.min(far, scene.fog.far) : far;
      if (loin !== far) { camera.far = loin; camera.updateProjectionMatrix(); }
      pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      champ.setFromProjectionMatrix(pv);
      if (loin !== far) { camera.far = far; camera.updateProjectionMatrix(); }
      let n = 0;
      for (let i = 0; i < pleins.length; i++) {
        const m = pleins[i], v = champ.intersectsSphere(m.sphere);
        m.groupe.visible = v;
        if (!v) continue;
        n++;
        const l = m.groupe.children;
        for (let k = 0; k < l.length; k++) l[k].visible = champ.intersectsSphere(l[k].geometry.boundingSphere);
      }
      vus = n;
    },
    /** Tests et mesures : nombre de morceaux, morceaux montrés à la dernière image, objets dessinés, sommets, triangles. */
    etat() {
      let objetsF = 0, sommets = 0, triangles = 0;
      for (const m of pleins) for (const o of m.groupe.children) { objetsF++; sommets += o.geometry.attributes.position.count; triangles += o.geometry.index.count / 3; }
      return { morceaux: pleins.length, visibles: vus, longueurs: pleins.filter((m) => !m.case && !m.section).map((m) => Math.round((m.fin - m.debut) * 10) / 10), sections: pleins.filter((m) => m.section).length, cases: pleins.filter((m) => m.case).length, objets: objetsF, sommets, triangles, mobiles };
    },
    liberer() {
      for (const m of pleins) scene.remove(m.groupe);
      geos.forEach((g) => g.dispose());
      nos.forEach((m) => m.dispose());
    },
  };
}
