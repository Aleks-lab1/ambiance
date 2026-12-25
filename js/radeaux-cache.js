// La course des radeaux et La conquête (`creerTuiles`) : images gardées en mémoire, pour ne pas redessiner trait par trait ce qui ne change pas (vieilles télés).
// `creerTuiles` : le paysage découpé en carreaux, peints une seule fois et partagés par toutes les colonnes.
// `creerLutins` : petits dessins (radeau, hippo, obstacle…), peints une fois puis posés, tournés et déplacés.
// Les deux travaillent en mètres : `u` = pixels de l'image par mètre (la finesse de l'écran) ; quand il change, tout est repeint.

const COTE = 512, BORD = 2; // pixels d'un carreau, et ce qui dépasse sur ses voisins (sinon on verrait la couture en tournant)

/** peindre(g, x0, z0, x1, z1) dessine le monde dans ce rectangle (mètres). `max` : carreaux gardés (1 Mo chacun environ). */
export function creerTuiles(peindre, { max = 40 } = {}) {
  const tuiles = new Map(), libres = [];
  let u = 0, T = 1, tour = 0, peintes = 0;

  /** Tous les carreaux seront repeints (leurs images resservent). */
  function refaire() {
    for (const t of tuiles.values()) libres.push(t.cv);
    tuiles.clear();
  }
  function echelle(v) {
    if (Math.abs(v - u) < 1e-6) return;
    u = v; T = COTE / u;
    refaire();
  }
  /** Un détail a changé dans ce rectangle (mètres) : `dessin(g)` le repeint sur les carreaux déjà faits qui le touchent. */
  function retoucher(x0, z0, x1, z1, dessin) {
    const m = BORD / u;
    for (let ix = Math.floor((x0 - m) / T); ix * T <= x1 + m; ix++) for (let iz = Math.floor((z0 - m) / T); iz * T <= z1 + m; iz++) {
      const t = tuiles.get(ix * 4096 + iz);
      if (t) dessin(t.cv.getContext('2d'));
    }
  }
  function creer(ix, iz, cle) {
    const cv = libres.pop() || document.createElement('canvas');
    if (cv.width !== COTE + BORD * 2) { cv.width = COTE + BORD * 2; cv.height = COTE + BORD * 2; }
    const g = cv.getContext('2d', { alpha: false });
    g.setTransform(u, 0, 0, u, BORD - ix * COTE, BORD - iz * COTE);
    g.globalAlpha = 1;
    const m = BORD / u;
    peindre(g, ix * T - m, iz * T - m, (ix + 1) * T + m, (iz + 1) * T + m);
    const t = { cv, ix, iz, vu: tour };
    tuiles.set(cle, t);
    peintes++;
    return t;
  }
  /** Le carreau touche-t-il le rectangle tourné (centre cx, cz ; axes (ax, az) et (−az, ax) ; demi-tailles hx, hz) ? */
  function touche(ix, iz, cx, cz, ax, az, hx, hz) {
    const dx = (ix + 0.5) * T - cx, dz = (iz + 0.5) * T - cz, r = (T / 2) * (Math.abs(ax) + Math.abs(az));
    return Math.abs(dx * ax + dz * az) <= hx + r && Math.abs(-dx * az + dz * ax) <= hz + r;
  }
  /**
   * Pose sur ctx (déjà dans le repère du monde) les carreaux vus. `avance` : marge (m) où l'on prépare les carreaux d'à côté,
   * un seul par appel, pour ne jamais en peindre plusieurs dans la même image quand on avance.
   */
  function poser(ctx, cx, cz, ax, az, hx, hz, avance = 0) {
    const rx = Math.abs(ax) * (hx + avance) + Math.abs(az) * (hz + avance), rz = Math.abs(az) * (hx + avance) + Math.abs(ax) * (hz + avance);
    const m = BORD / u, L = T + m * 2;
    let prepare = 1;
    for (let ix = Math.floor((cx - rx) / T); ix * T <= cx + rx; ix++) for (let iz = Math.floor((cz - rz) / T); iz * T <= cz + rz; iz++) {
      const vue = touche(ix, iz, cx, cz, ax, az, hx, hz);
      if (!vue && !touche(ix, iz, cx, cz, ax, az, hx + avance, hz + avance)) continue;
      const cle = ix * 4096 + iz;
      let t = tuiles.get(cle);
      if (!t) { if (!vue && prepare-- <= 0) continue; t = creer(ix, iz, cle); }
      t.vu = tour;
      if (vue) ctx.drawImage(t.cv, ix * T - m, iz * T - m, L, L);
    }
  }
  /** Une fois par image, après les colonnes : les carreaux pas vus depuis le plus longtemps sont rendus (leur image resservira). */
  function fin() {
    while (tuiles.size > max) {
      let vieux = null, cle = 0;
      for (const [k, t] of tuiles) if (t.vu < tour && (!vieux || t.vu < vieux.vu)) { vieux = t; cle = k; }
      if (!vieux) break;
      tuiles.delete(cle);
      if (libres.length < 8) libres.push(vieux.cv);
    }
    tour++;
  }
  /** Rend la mémoire (les carreaux seront repeints si on s'en ressert). */
  function vider() { tuiles.clear(); libres.length = 0; }
  return { echelle, refaire, retoucher, poser, fin, vider, limite(n) { max = n; }, etat: () => ({ tuiles: tuiles.size, peintes }) };
}

/** `lutin(cle, x0, y0, x1, y1, peindre)` : l'image du dessin compris dans ce cadre (mètres), à poser avec `poserLutin`. */
export function creerLutins() {
  const lutins = new Map();
  let u = 0;
  return {
    echelle(v) { if (Math.abs(v - u) >= 1e-6) { u = v; lutins.clear(); } },
    lutin(cle, x0, y0, x1, y1, peindre) {
      let l = lutins.get(cle);
      if (l) return l;
      const m = 1.5 / u, cv = document.createElement('canvas'); // un peu de vide autour : bords adoucis en tournant
      x0 -= m; y0 -= m;
      cv.width = Math.max(1, Math.ceil((x1 + m - x0) * u)); cv.height = Math.max(1, Math.ceil((y1 + m - y0) * u));
      const g = cv.getContext('2d');
      g.setTransform(u, 0, 0, u, -x0 * u, -y0 * u);
      peindre(g);
      l = { cv, x: x0, y: y0, w: cv.width / u, h: cv.height / u };
      lutins.set(cle, l);
      return l;
    },
    vider() { lutins.clear(); },
    nombre: () => lutins.size,
  };
}
export const poserLutin = (ctx, l) => ctx.drawImage(l.cv, l.x, l.y, l.w, l.h);
