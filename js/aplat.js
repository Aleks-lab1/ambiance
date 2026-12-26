// Personnages et prénoms dessinés DANS la toile d'un jeu, au lieu d'être posés par-dessus : pour l'image que le téléphone envoie à la
// télé (js/online/diffusion.js), une vidéo ne contient que la toile. Le dessin SVG de `creerPerso` devient une image gardée, refaite
// seulement quand il change.
const MARGE = 0.45; // autour du cadre du dessin (chapeaux, cheveux, poncho), en part de sa largeur

/** `svg` : dessin de creerPerso. → { poser(ctx, x, y, w, h) } : (x, y, w, h) = cadre du dessin (son viewBox). */
export function aplatir(svg) {
  let img = null, prete = null, src = '', vu = -1e9;
  const vb = () => svg.getAttribute('viewBox').split(/\s+/).map(Number);
  function rafraichir(t) {
    if (img || t - vu < (prete ? 1500 : 200)) return;
    vu = t;
    const c = svg.cloneNode(true), [x, y, w, h] = vb(), m = w * MARGE;
    c.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    c.setAttribute('viewBox', `${x - m} ${y - m} ${w + 2 * m} ${h + 2 * m}`);
    c.setAttribute('width', String(Math.round((w + 2 * m) * 1.6))); c.setAttribute('height', String(Math.round((h + 2 * m) * 1.6)));
    c.removeAttribute('class');
    const s = new XMLSerializer().serializeToString(c);
    if (s === src) return;
    src = s;
    const i = img = new Image();
    i.onload = () => { prete = i; img = null; };
    i.onerror = () => { img = null; };
    i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
  }
  return {
    poser(ctx, x, y, w, h, t = performance.now()) {
      rafraichir(t);
      if (!prete) return;
      const m = MARGE * w;
      ctx.drawImage(prete, x - m, y - m, w + 2 * m, h + 2 * m);
    },
  };
}

/** Étiquette du prénom (comme `.sl-nom` et `.cq-nom`) : milieu en x, haut en y. `or` : bord doré (le leader). */
export function etiquette(ctx, texte, x, y, taille, fond, or = false) {
  ctx.font = `800 ${taille}px Fredoka, ui-rounded, system-ui, sans-serif`;
  let t = texte;
  while (t.length > 2 && ctx.measureText(t).width > taille * 8) t = t.slice(0, -2) + '…';
  const w = ctx.measureText(t).width + taille * 1.1 + 4, h = taille * 1.41 + 4;
  const cadre = (d) => { const r = h / 2 + d, x0 = x - w / 2 - d, x1 = x + w / 2 + d, y0 = y - d, y1 = y + h + d; ctx.beginPath(); ctx.arc(x0 + r, (y0 + y1) / 2, r, Math.PI / 2, Math.PI * 1.5); ctx.arc(x1 - r, (y0 + y1) / 2, r, -Math.PI / 2, Math.PI / 2); ctx.closePath(); };
  if (or) { cadre(2); ctx.fillStyle = '#ffc928'; ctx.fill(); }
  cadre(0); ctx.fillStyle = '#26114f'; ctx.fill();
  cadre(-2); ctx.fillStyle = fond; ctx.fill();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(38,17,79,.55)'; ctx.fillText(t, x, y + h / 2 + 1.5);
  ctx.fillStyle = '#fff'; ctx.fillText(t, x, y + h / 2 + 0.5);
}
