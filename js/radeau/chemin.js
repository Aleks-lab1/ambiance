// Jeu du radeau : le CHEMIN du parcours, c'est-à-dire la ligne qui suit le milieu du chenal (PARCOURS.md, partie 6).
// Il est fait de morceaux mis bout à bout : des lignes droites et des virages (arcs de cercle), avec la largeur du chenal
// (d'une berge à l'autre) à la fin de chaque morceau ; la largeur change en douceur d'un morceau à l'autre.
// Tout le reste s'appuie dessus : berges (physique et dessin), eau, obstacles, points de passage, barre de progression,
// caméra qui suit le chenal. Aucun Three.js ici : des nombres seulement (testable partout).
// Pentes et courant (SPEC.md §32, règle de l'utilisateur) : un morceau peut DESCENDRE (`descente`, m sur sa longueur) ;
// un morceau `toboggan` a du courant (l'eau y coule dans le sens du chenal) ; ailleurs (parties calmes), aucun courant.
// La hauteur de l'eau (y) et la part de courant (0…1) sont adoucies sur `lissage` m (pas de cassure au haut d'une pente).
// Chenal décalé (`decale`, m, + = à gauche) : le milieu de l'EAU peut s'écarter de la ligne du chemin (une baie d'un seul
// côté : on élargit et on décale d'autant, l'autre berge ne bouge pas). La ligne, les s et les d restent ceux du chemin.
// Décor du ciel (`ciel: true` sur un morceau, SPEC.md §33) : pas de sol ni de berge de canyon, un rebord bas (niveaux.js).
//
// Repère : x = gauche quand on regarde vers +z (caméra derrière le radeau au départ), y = haut, z = devant au départ.
// cap = direction de la course (radians) : 0 = vers +z, il AUGMENTE dans un virage à GAUCHE (vers +x).
// d = décalage sur le côté (m), + = à gauche du milieu du chenal, - = à droite.

/**
 * morceaux = [{ droit: longueur, largeur }, { virage: angle en degrés (+ = à gauche), rayon, largeur }, …] ;
 * largeur facultative (sinon celle d'avant) ; descente (m, l'eau descend d'autant sur le morceau) et toboggan (courant :
 * true = tout le courant, ou un nombre de 0 à 1 = cette part du courant)
 * facultatifs ; decale (m, + = à gauche) : où est le milieu de l'eau par rapport à la ligne, à la fin du morceau (sinon
 * celui d'avant, change en douceur comme la largeur) ; ciel (décor du ciel sur ce morceau). debut = { x, z, cap, largeur, y } ; pas = un point tous les `pas` mètres ; lissage (m) : voir plus haut.
 */
export function creerChemin(morceaux, { x = 0, z = 0, cap = 0, largeur = 8, y = 0, pas = 0.5, lissage = 2 } = {}) {
  const pts = [{ x, z, cap, s: 0, largeur, y, k: 0, dc: 0, ci: morceaux[0] && morceaux[0].ciel ? 1 : 0 }];
  let px = x, pz = z, pc = cap, ps = 0, pl = largeur, py = y, pd = 0;
  for (const m of morceaux) {
    const l1 = (m.largeur != null ? m.largeur : pl), d1 = (m.decale != null ? m.decale : pd), chute = m.descente || 0, k = m.toboggan === true ? 1 : Math.max(0, Math.min(1, +m.toboggan || 0)), ci = m.ciel ? 1 : 0;
    if (m.droit != null) {
      const n = Math.max(1, Math.ceil(m.droit / pas));
      for (let i = 1; i <= n; i++) {
        const f = i / n, d = m.droit * f;
        pts.push({ x: px + Math.sin(pc) * d, z: pz + Math.cos(pc) * d, cap: pc, s: ps + d, largeur: pl + (l1 - pl) * f, y: py - chute * f, k, dc: pd + (d1 - pd) * f, ci });
      }
      px += Math.sin(pc) * m.droit; pz += Math.cos(pc) * m.droit; ps += m.droit;
    } else if (m.virage != null) {
      const a = (m.virage * Math.PI) / 180, R = m.rayon, sens = Math.sign(a) || 1;
      // Centre du virage : à gauche (virage à gauche) ou à droite, à R du point de départ.
      const cx = px + Math.cos(pc) * R * sens, cz = pz - Math.sin(pc) * R * sens;
      const long = Math.abs(a) * R, n = Math.max(2, Math.ceil(long / pas));
      for (let i = 1; i <= n; i++) {
        const f = i / n, c = pc + a * f;
        pts.push({ x: cx - Math.cos(c) * R * sens, z: cz + Math.sin(c) * R * sens, cap: c, s: ps + long * f, largeur: pl + (l1 - pl) * f, y: py - chute * f, k, dc: pd + (d1 - pd) * f, ci });
      }
      pc += a; ps += long;
      const fin = pts[pts.length - 1]; px = fin.x; pz = fin.z;
    }
    pl = l1; pd = d1; py -= chute;
  }
  const longueur = ps;
  // Hauteur de l'eau et part de courant adoucies (moyenne pondérée sur ± lissage m), puis pente (dy/ds, < 0 = descend).
  if (lissage > 0) {
    const ys = pts.map((p) => p.y), ks = pts.map((p) => p.k);
    let lo = 0, hi = 0;
    pts.forEach((p, i) => {
      while (pts[lo].s < p.s - lissage) lo++;
      while (hi < pts.length - 1 && pts[hi + 1].s <= p.s + lissage) hi++;
      let sy = 0, sk = 0, sw = 0;
      for (let j = lo; j <= hi; j++) { const w = 1 - Math.abs(pts[j].s - p.s) / lissage + 1e-6; sy += ys[j] * w; sk += ks[j] * w; sw += w; }
      p.y = sy / sw; p.k = sk / sw;
    });
  }
  pts.forEach((p, i) => {
    const a0 = pts[Math.max(0, i - 1)], a1 = pts[Math.min(pts.length - 1, i + 1)];
    p.pente = a1.s > a0.s ? (a1.y - a0.y) / (a1.s - a0.s) : 0;
  });

  /**
   * Point du chemin à la distance s (m), décalé de d (m, + = à gauche) → { x, z, y (hauteur de l'eau), pente (dy/ds),
   * courant (0…1 : part du courant des toboggans), cap, largeur, dc (décalage du milieu de l'eau, m), ciel (0 ou 1 : décor
   * du ciel), s, nx, nz, tx, tz, i }.
   */
  function a(s, d = 0, o = {}) {
    // `o` : objet à remplir (la boucle de jeu en passe toujours le même : aucune allocation par image, SPEC.md §44).
    s = Math.max(0, Math.min(longueur, s));
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const mi = (lo + hi) >> 1; if (pts[mi].s <= s) lo = mi; else hi = mi; }
    const p = pts[lo], q = pts[hi], f = q.s > p.s ? (s - p.s) / (q.s - p.s) : 0;
    const cp = p.cap + (q.cap - p.cap) * f, tx = Math.sin(cp), tz = Math.cos(cp), nx = Math.cos(cp), nz = -Math.sin(cp);
    o.x = p.x + (q.x - p.x) * f + nx * d; o.z = p.z + (q.z - p.z) * f + nz * d; o.y = p.y + (q.y - p.y) * f; o.pente = p.pente + (q.pente - p.pente) * f;
    o.courant = p.k + (q.k - p.k) * f; o.cap = cp; o.largeur = p.largeur + (q.largeur - p.largeur) * f; o.dc = p.dc + (q.dc - p.dc) * f; o.ciel = (f < 0.5 ? p : q).ci;
    o.s = s; o.nx = nx; o.nz = nz; o.tx = tx; o.tz = tz; o.i = lo;
    return o;
  }

  /** Projection d'un point (x, z) sur un segment du chemin → { s, d, dist, f }. */
  function surSegment(i, x, z) {
    const p = pts[i], q = pts[i + 1], ex = q.x - p.x, ez = q.z - p.z, l2 = ex * ex + ez * ez || 1e-9;
    const f = Math.max(0, Math.min(1, ((x - p.x) * ex + (z - p.z) * ez) / l2));
    const cx = p.x + ex * f, cz = p.z + ez * f, dx = x - cx, dz = z - cz;
    const cp = p.cap + (q.cap - p.cap) * f;
    return { s: p.s + (q.s - p.s) * f, d: dx * Math.cos(cp) - dz * Math.sin(cp), dist: Math.hypot(dx, dz), f, largeur: p.largeur + (q.largeur - p.largeur) * f, dc: p.dc + (q.dc - p.dc) * f, cap: cp };
  }

  /**
   * Où est (x, z) le long du chemin ? On cherche autour de `indice` (le dernier point connu, ±`fenetre` mètres) : le radeau
   * ne saute pas d'un bout du chenal à l'autre, même là où deux parties du chenal se touchent presque (virage en épingle).
   * → { indice, s, d, cap, largeur, dc }.
   */
  function localiser(x, z, indice = 0, fenetre = 12, o = {}) {
    // Même calcul que surSegment sur chaque segment, sans créer d'objet (appelé pour chaque point de flottaison à chaque
    // pas) ; le résultat va dans `o` (SPEC.md §44).
    const n = Math.ceil(fenetre / pas), i0 = Math.max(0, indice - n), i1 = Math.min(pts.length - 2, indice + n);
    let bd = Infinity, bi = indice, bf = 0, bdx = 0, bdz = 0;
    for (let i = i0; i <= i1; i++) {
      const p = pts[i], q = pts[i + 1], ex = q.x - p.x, ez = q.z - p.z, l2 = ex * ex + ez * ez || 1e-9;
      const f = Math.max(0, Math.min(1, ((x - p.x) * ex + (z - p.z) * ez) / l2));
      const dx = x - (p.x + ex * f), dz = z - (p.z + ez * f), dist = Math.hypot(dx, dz);
      if (i === i0 || dist < bd) { bd = dist; bi = i; bf = f; bdx = dx; bdz = dz; }
    }
    const p = pts[bi], q = pts[bi + 1], cp = p.cap + (q.cap - p.cap) * bf;
    o.indice = bi; o.s = p.s + (q.s - p.s) * bf; o.d = bdx * Math.cos(cp) - bdz * Math.sin(cp); o.cap = cp;
    o.largeur = p.largeur + (q.largeur - p.largeur) * bf; o.dc = p.dc + (q.dc - p.dc) * bf;
    return o;
  }

  /** Distance (m) de (x, z) au bord de l'eau la plus proche, sur tout le chenal : négative dans l'eau. */
  function distanceEau(x, z) {
    let m = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      if (Math.abs(x - p.x) > m + 30 || Math.abs(z - p.z) > m + 30) continue; // trop loin : inutile de calculer
      const r = surSegment(i, x, z), le = Math.sqrt(Math.max(0, r.dist * r.dist - r.d * r.d)); // le long / en travers
      m = Math.min(m, Math.hypot(le, r.d - r.dc) - r.largeur / 2);
    }
    return m;
  }

  /**
   * Une berge (+1 = gauche, -1 = droite ; 0 = le milieu de l'eau) en points espacés d'environ `ecart` m, entre s0 et s1, décalée de `retrait` m
   * vers l'eau (> 0) ou vers la terre (< 0) → [{ x, z, s, cap, nx, nz }] (n = vers l'extérieur du chenal, côté terre).
   */
  function berge(cote, { s0 = 0, s1 = longueur, retrait = 0, ecart = 1 } = {}) {
    const n = Math.max(1, Math.ceil((s1 - s0) / ecart)), out = [];
    for (let k = 0; k <= n; k++) {
      const s = s0 + ((s1 - s0) * k) / n, p = a(s), d = p.dc + cote * (p.largeur / 2 - retrait);
      out.push({ x: p.x + p.nx * d, z: p.z + p.nz * d, y: p.y, s, cap: p.cap, nx: p.nx * cote, nz: p.nz * cote, largeur: p.largeur, dc: p.dc, ciel: p.ciel });
    }
    return out;
  }

  /**
   * Hauteur de l'eau partout : une grille (une case tous les `pasGrille` m) où chaque case prend la hauteur du point du
   * chemin le plus proche ; lue en mélangeant les 4 cases voisines (rapide : les boules du nuage la lisent à chaque image).
   * Au-delà de la grille : la case du bord. → fonction (x, z) → hauteur (m).
   */
  function grilleEau(opts) { return grille((p) => p.y, opts); }
  /** Décor du ciel partout (même grille) : 0 = canyon, 1 = ciel (mélangé entre deux cases : comparer à 0,5). */
  function grilleCiel(opts) { return grille((p) => p.ci, opts); }

  /**
   * Abscisse s (m) du point du chemin le plus proche, sans mélange entre deux cases (décor découpé en morceaux, SPEC.md
   * §49 : à quel morceau du parcours appartient un endroit).
   */
  function grilleS(opts) { return grille((p) => p.s, { ...opts, melange: false }); }

  /**
   * Une grille de la valeur `val(point)` du point du chemin le plus proche (voir grilleEau). → fonction (x, z).
   * melange = false : la valeur de la case la plus proche (pas de mélange des 4 voisines).
   */
  function grille(valeur, { pasGrille = 1, marge = 30, melange = true } = {}) {
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of pts) { const r = p.largeur / 2 + Math.abs(p.dc) + marge; x0 = Math.min(x0, p.x - r); x1 = Math.max(x1, p.x + r); z0 = Math.min(z0, p.z - r); z1 = Math.max(z1, p.z + r); }
    const nx = Math.ceil((x1 - x0) / pasGrille) + 1, nz = Math.ceil((z1 - z0) / pasGrille) + 1;
    const loin = new Float32Array(nx * nz).fill(Infinity), val = new Float32Array(nx * nz);
    for (const p of pts) {
      const r = p.largeur / 2 + Math.abs(p.dc) + marge;
      const i0 = Math.max(0, Math.floor((p.x - r - x0) / pasGrille)), i1 = Math.min(nx - 1, Math.ceil((p.x + r - x0) / pasGrille));
      const j0 = Math.max(0, Math.floor((p.z - r - z0) / pasGrille)), j1 = Math.min(nz - 1, Math.ceil((p.z + r - z0) / pasGrille));
      for (let j = j0; j <= j1; j++) {
        const dz = z0 + j * pasGrille - p.z;
        for (let i = i0; i <= i1; i++) {
          const dx = x0 + i * pasGrille - p.x, d2 = dx * dx + dz * dz, c = j * nx + i;
          if (d2 < loin[c]) { loin[c] = d2; val[c] = valeur(p); }
        }
      }
    }
    // Cases loin de tout (plus de `marge` m du chenal, par ex. au milieu d'une boucle) : hauteur du point le plus proche,
    // cherché parmi un point sur 4 (sinon le sol y ferait une marche).
    const quelques = pts.filter((p, i) => i % 4 === 0);
    for (let c = 0; c < val.length; c++) {
      if (loin[c] !== Infinity) continue;
      const cx = x0 + (c % nx) * pasGrille, cz = z0 + Math.floor(c / nx) * pasGrille;
      let best = Infinity;
      for (const p of quelques) { const d2 = (cx - p.x) ** 2 + (cz - p.z) ** 2; if (d2 < best) { best = d2; val[c] = valeur(p); } }
    }
    if (!melange) return (x, z) => val[Math.round(Math.max(0, Math.min(nz - 1, (z - z0) / pasGrille))) * nx + Math.round(Math.max(0, Math.min(nx - 1, (x - x0) / pasGrille)))];
    return (x, z) => {
      const u = Math.max(0, Math.min(nx - 1.001, (x - x0) / pasGrille)), w = Math.max(0, Math.min(nz - 1.001, (z - z0) / pasGrille));
      const i = Math.floor(u), j = Math.floor(w), fu = u - i, fw = w - j, c = j * nx + i;
      return (val[c] * (1 - fu) + val[c + 1] * fu) * (1 - fw) + (val[c + nx] * (1 - fu) + val[c + nx + 1] * fu) * fw;
    };
  }

  return { points: pts, longueur, pas, a, localiser, distanceEau, berge, grilleEau, grilleCiel, grilleS };
}
