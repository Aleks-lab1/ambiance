// Petits dessins des effets cosmétiques (onglet « Effets » de « Ton personnage ») : un SVG de 100 × 100 par effet, dans la couleur
// du personnage de celui qui choisit. Texte seulement (aucun DOM) : l'écran le pose avec `html:` ; testé seul.
// Ces dessins ressemblent à ce qu'on voit en partie (anneau doré, étoiles sur la queue, onde de couleurs ; pois, étoiles, halo),
// en plus simple et sans animation.

const ENCRE = '#0e0a18';
const OR = '#ffd24a';
const OR_FONCE = '#a8690f';
const CORPS = 'M18 74 C 34 86, 56 74, 62 54 S 72 34, 80 32';

function etoile(x, y, r, fill, stroke = '') {
  const a = r * 0.28;
  const p = [[x, y - r], [x + a, y - a], [x + r, y], [x + a, y + a], [x, y + r], [x - a, y + a], [x - r, y], [x - a, y - a]];
  const s = stroke ? ` stroke="${stroke}" stroke-width="1.2" stroke-linejoin="round"` : '';
  return `<path d="M${p.map((q) => q.map((v) => +v.toFixed(2)).join(' ')).join(' L')} Z" fill="${fill}"${s}/>`;
}

function saucisse(id, col) {
  const trait = (w, c, extra = '') => `<path d="${CORPS}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"${extra ? ' ' + extra : ''}/>`;
  let s = '';
  if (id === 'or') s += trait(34, OR_FONCE) + trait(31, OR);
  s += trait(26, ENCRE) + trait(20, col);
  if (id === 'arc') {
    [0, 120, 240].forEach((teinte, i) => { s += trait(20, `hsla(${teinte + 20}, 95%, 60%, .8)`, `stroke-dasharray="9 18" stroke-dashoffset="${-i * 9}"`); });
  }
  s += trait(5, 'rgba(255,255,255,.35)', 'transform="translate(-3 -3)"');
  s += `<circle cx="73" cy="29" r="6.5" fill="#fff" stroke="${ENCRE}" stroke-width="2.5"/><circle cx="85" cy="37" r="6.5" fill="#fff" stroke="${ENCRE}" stroke-width="2.5"/>`;
  s += `<circle cx="75" cy="31" r="2.4" fill="${ENCRE}"/><circle cx="87" cy="39" r="2.4" fill="${ENCRE}"/>`;
  if (id === 'etoiles') s += etoile(25, 64, 8, OR, OR_FONCE) + etoile(39, 88, 6.5, '#fff', OR_FONCE) + etoile(52, 72, 5, OR, OR_FONCE) + etoile(12, 82, 4.5, '#fff', OR_FONCE);
  return s;
}

function hexagone(cx, cy, r, fill) {
  const pts = [0, 1, 2, 3, 4, 5].map((k) => {
    const a = ((60 * k - 30) * Math.PI) / 180;
    return `${+(cx + r * Math.cos(a)).toFixed(2)},${+(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
  return `<polygon points="${pts}" fill="${fill}" stroke="rgba(0,0,0,.22)" stroke-width="1.2" stroke-linejoin="round"/>`;
}

function territoire(id, col) {
  const R = 15, D = R * Math.sqrt(3);
  const centres = [[50, 50]];
  for (let k = 0; k < 6; k++) centres.push([50 + D * Math.cos((k * Math.PI) / 3), 50 + D * Math.sin((k * Math.PI) / 3)]);
  let s = '';
  if (id === 'aura') s += `<defs><radialGradient id="eff-aura"><stop offset="0" stop-color="${col}" stop-opacity="0"/><stop offset=".55" stop-color="${col}" stop-opacity=".55"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient></defs>`;
  for (const [x, y] of centres) s += hexagone(x, y, R, col);
  if (id === 'pois') for (const [x, y] of centres) s += `<circle cx="${+x.toFixed(2)}" cy="${+y.toFixed(2)}" r="3.6" fill="rgba(255,255,255,.85)"/>`;
  if (id === 'etoile') for (const [x, y] of centres) s += etoile(x, y, 7, 'rgba(255,255,255,.9)');
  if (id === 'aura') {
    s += '<circle cx="50" cy="50" r="30" fill="url(#eff-aura)"/>';
    s += `<ellipse cx="50" cy="52" rx="8" ry="10" fill="${col}" stroke="${ENCRE}" stroke-width="3"/><circle cx="46.5" cy="48" r="2.6" fill="#fff"/><circle cx="53.5" cy="48" r="2.6" fill="#fff"/>`;
  }
  return s;
}

/** SVG (texte) de l'aperçu d'un effet ; `id` '' = « Aucun » (pastille barrée). `couleur` = #rrggbb du personnage. */
export function apercuEffet(jeu, id, couleur = '#ef4647') {
  const col = /^#[0-9a-f]{6}$/i.test(couleur) ? couleur : '#ef4647';
  let corps;
  if (!id) corps = '<circle cx="50" cy="50" r="22" fill="none" stroke="#b5a8d8" stroke-width="6"/><path d="M34 66 L66 34" stroke="#b5a8d8" stroke-width="6" stroke-linecap="round"/>';
  else if (jeu === 'slither') corps = saucisse(id, col);
  else if (jeu === 'conquete') corps = territoire(id, col);
  else corps = '';
  return `<svg class="pe-apercu" viewBox="0 0 100 100" aria-hidden="true" focusable="false">${corps}</svg>`;
}
