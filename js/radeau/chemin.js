// Jeu du radeau : le CHEMIN du parcours, c'est-à-dire la ligne qui suit le milieu du chenal (PARCOURS.md, partie 6).
// Il est fait de morceaux mis bout à bout : des lignes droites et des virages (arcs de cercle), avec la largeur du chenal
// (d'une berge à l'autre) à la fin de chaque morceau ; la largeur change en douceur d'un morceau à l'autre.
// Tout le reste s'appuie dessus : berges (physique et dessin), eau, obstacles, points de passage, barre de progression,
// caméra qui suit le chenal. Aucun Three.js ici : des nombres seulement (testable partout).
//
// Repère : x = gauche quand on regarde vers +z (caméra derrière le radeau au départ), y = haut, z = devant au départ.
// cap = direction de la course (radians) : 0 = vers +z, il AUGMENTE dans un virage à GAUCHE (vers +x).
// d = décalage sur le côté (m), + = à gauche du milieu du chenal, - = à droite.

/**
 * morceaux = [{ droit: longueur, largeur }, { virage: angle en degrés (+ = à gauche), rayon, largeur }, …] ;
 * largeur facultative (sinon celle d'avant). debut = { x, z, cap, largeur } ; pas = un point tous les `pas` mètres.
 */
export function creerChemin(morceaux, { x = 0, z = 0, cap = 0, largeur = 8, pas = 0.5 } = {}) {
  const pts = [{ x, z, cap, s: 0, largeur }];
  let px = x, pz = z, pc = cap, ps = 0, pl = largeur;
  for (const m of morceaux) {
    const l1 = m.largeur ?? pl;
    if (m.droit != null) {
      const n = Math.max(1, Math.ceil(m.droit / pas));
      for (let k = 1; k <= n; k++) {
        const f = k / n, d = m.droit * f;
        pts.push({ x: px + Math.sin(pc) * d, z: pz + Math.cos(pc) * d, cap: pc, s: ps + d, largeur: pl + (l1 - pl) * f });
      }
      px += Math.sin(pc) * m.droit; pz += Math.cos(pc) * m.droit; ps += m.droit;
    } else if (m.virage != null) {
      const a = (m.virage * Math.PI) / 180, R = m.rayon, sens = Math.sign(a) || 1;
      // Centre du virage : à gauche (virage à gauche) ou à droite, à R du point de départ.
      const cx = px + Math.cos(pc) * R * sens, cz = pz - Math.sin(pc) * R * sens;
      const long = Math.abs(a) * R, n = Math.max(2, Math.ceil(long / pas));
      for (let k = 1; k <= n; k++) {
        const f = k / n, c = pc + a * f;
        pts.push({ x: cx - Math.cos(c) * R * sens, z: cz + Math.sin(c) * R * sens, cap: c, s: ps + long * f, largeur: pl + (l1 - pl) * f });
      }
      pc += a; ps += long;
      const fin = pts[pts.length - 1]; px = fin.x; pz = fin.z;
    }
    pl = l1;
  }
  const longueur = ps;

  /** Point du chemin à la distance s (m), décalé de d (m, + = à gauche) → { x, z, cap, largeur, s, nx, nz, tx, tz, i }. */
  function a(s, d = 0) {
    s = Math.max(0, Math.min(longueur, s));
    let lo = 0, hi = pts.length - 1;
    while (hi - lo > 1) { const mi = (lo + hi) >> 1; if (pts[mi].s <= s) lo = mi; else hi = mi; }
    const p = pts[lo], q = pts[hi], f = q.s > p.s ? (s - p.s) / (q.s - p.s) : 0;
    const cp = p.cap + (q.cap - p.cap) * f, tx = Math.sin(cp), tz = Math.cos(cp), nx = Math.cos(cp), nz = -Math.sin(cp);
    return { x: p.x + (q.x - p.x) * f + nx * d, z: p.z + (q.z - p.z) * f + nz * d, cap: cp, largeur: p.largeur + (q.largeur - p.largeur) * f, s, nx, nz, tx, tz, i: lo };
  }

  /** Projection d'un point (x, z) sur un segment du chemin → { s, d, dist, f }. */
  function surSegment(i, x, z) {
    const p = pts[i], q = pts[i + 1], ex = q.x - p.x, ez = q.z - p.z, l2 = ex * ex + ez * ez || 1e-9;
    const f = Math.max(0, Math.min(1, ((x - p.x) * ex + (z - p.z) * ez) / l2));
    const cx = p.x + ex * f, cz = p.z + ez * f, dx = x - cx, dz = z - cz;
    const cp = p.cap + (q.cap - p.cap) * f;
    return { s: p.s + (q.s - p.s) * f, d: dx * Math.cos(cp) - dz * Math.sin(cp), dist: Math.hypot(dx, dz), f, largeur: p.largeur + (q.largeur - p.largeur) * f, cap: cp };
  }

  /**
   * Où est (x, z) le long du chemin ? On cherche autour de `indice` (le dernier point connu, ±`fenetre` mètres) : le radeau
   * ne saute pas d'un bout du chenal à l'autre, même là où deux parties du chenal se touchent presque (virage en épingle).
   * → { indice, s, d, cap, largeur }.
   */
  function localiser(x, z, indice = 0, fenetre = 12) {
    const n = Math.ceil(fenetre / pas), i0 = Math.max(0, indice - n), i1 = Math.min(pts.length - 2, indice + n);
    let best = null, bi = indice;
    for (let i = i0; i <= i1; i++) { const r = surSegment(i, x, z); if (!best || r.dist < best.dist) { best = r; bi = i; } }
    return { indice: bi, s: best.s, d: best.d, cap: best.cap, largeur: best.largeur };
  }

  /** Distance (m) de (x, z) au bord de l'eau la plus proche, sur tout le chenal : négative dans l'eau. */
  function distanceEau(x, z) {
    let m = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
      const p = pts[i];
      if (Math.abs(x - p.x) > m + 30 || Math.abs(z - p.z) > m + 30) continue; // trop loin : inutile de calculer
      const r = surSegment(i, x, z);
      m = Math.min(m, r.dist - r.largeur / 2);
    }
    return m;
  }

  /**
   * Une berge (+1 = gauche, -1 = droite) en points espacés d'environ `ecart` m, entre s0 et s1, décalée de `retrait` m
   * vers l'eau (> 0) ou vers la terre (< 0) → [{ x, z, s, cap, nx, nz }] (n = vers l'extérieur du chenal, côté terre).
   */
  function berge(cote, { s0 = 0, s1 = longueur, retrait = 0, ecart = 1 } = {}) {
    const n = Math.max(1, Math.ceil((s1 - s0) / ecart)), out = [];
    for (let k = 0; k <= n; k++) {
      const s = s0 + ((s1 - s0) * k) / n, p = a(s), d = cote * (p.largeur / 2 - retrait);
      out.push({ x: p.x + p.nx * d, z: p.z + p.nz * d, s, cap: p.cap, nx: p.nx * cote, nz: p.nz * cote, largeur: p.largeur });
    }
    return out;
  }

  return { points: pts, longueur, pas, a, localiser, distanceEau, berge };
}
