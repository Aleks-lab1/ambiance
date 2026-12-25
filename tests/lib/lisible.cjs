// À passer à page.evaluate : ce qui se lit mal ou dépasse dans un élément (sélecteur, ou [sélecteur, couleur du fond]).
/** Textes peu lisibles (contraste sous 4,5) et éléments qui dépassent, dans l'élément `sel`. */
function defauts(arg) {
  const [sel, base] = Array.isArray(arg) ? arg : [arg, [255, 255, 255]]; // base : couleur sous l'élément

  const racine = document.querySelector(sel);
  if (!racine) return ['absent : ' + sel];
  const lire = (c) => { const m = c.match(/[\d.]+/g) || [0, 0, 0, 0]; return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]]; };
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const poser = (d, f) => [0, 1, 2].map((i) => d[i] * d[3] + f[i] * (1 - d[3]));
  const res = [];
  for (const e of racine.querySelectorAll('*')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !e.checkVisibility() || e.closest('.nv-vit, .theme-sw, .sw-mini, svg, .die, .podium-show, .bm-boom, .ro-disque')) continue;
    if (r.right > innerWidth + 1 || r.left < -1) res.push('dépasse : ' + (e.className || e.tagName));
    const txt = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ');
    if (!txt) continue;
    const pile = [];
    let image = false;
    for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.backgroundImage !== 'none' && !p.matches('.ap-pied, .modal-actions, .ap, .host-dock, .sus-j')) image = true; pile.push(lire(s.backgroundColor)); if (p === racine) break; }
    if (image) continue;
    const fond = pile.reverse().reduce((f, c) => poser(c, f), base);
    const enc = poser(lire(getComputedStyle(e).color), fond);
    const [a, b] = [lum(fond), lum(enc)].sort((x, y) => y - x);
    const c = (a + 0.05) / (b + 0.05);
    if (c < 4.5) res.push(`peu lisible (${c.toFixed(1)}) : ${txt.slice(0, 40)}`);
  }
  return [...new Set(res)];
}

module.exports = { defauts };
