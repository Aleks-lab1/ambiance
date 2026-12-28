// Wavelength et Timeline au style de l'accueil : le cadran et la frise, partagés par les téléphones et la télé (js/online/soiree.js) et
// par un seul téléphone (js/games/soiree.js). Tout est gardé d'une mise à jour à l'autre : seul ce qui est nouveau bouge.
import { h, setText } from './ui.js';
import { figures } from './partie.js';
import { sfx } from './sfx.js';

const dire = (e, t) => { if (e.dataset.t !== t) { e.dataset.t = t; setText(e, t); } };

// =====================================================================
// WAVELENGTH
// =====================================================================
/** Points d'une aiguille, d'après son écart avec la cible (les bandes du cadran en viennent aussi). */
export const cursorPoints = (d) => (d <= 4 ? 4 : d <= 10 ? 3 : d <= 18 ? 2 : d <= 28 ? 1 : 0);
/** Durée de l'ouverture du volet, avant que les têtes tombent (ms). */
export const VOLET = 750;
const R = 92; // rayon du cadran, centre en (0, 0)
const VUE = { x: -118, y: -118, w: 236, h: 126 };
const pt = (deg, r) => [r * Math.sin((deg * Math.PI) / 180), -r * Math.cos((deg * Math.PI) / 180)]; // 0° = en haut
const f = (n) => n.toFixed(1);
/** Part de cadran entre deux écarts à la cible (en degrés). */
function part(a, b) { const [x1, y1] = pt(a, R), [x2, y2] = pt(b, R); return `M0 0L${f(x1)} ${f(y1)}A${R} ${R} 0 0 1 ${f(x2)} ${f(y2)}Z`; }
const BANDES = [[28, '#ffe8b0'], [18, '#ffc933'], [10, '#ff9a4d'], [4, '#ff5c4a']];
const chiffre = (n, ecart) => [ecart, -ecart].filter((e, i) => !i || e).map((e) => { const [x, y] = pt(e * 1.8, R - 13); return `<text x="${f(x)}" y="${f(y)}" transform="rotate(${f(e * 1.8)} ${f(x)} ${f(y)})">${n}</text>`; }).join('');
const DEMI = `M${-R} 0A${R} ${R} 0 0 1 ${R} 0Z`;
let n = 0;
function dessin() {
  const id = 'wl' + ++n;
  const traits = Array.from({ length: 21 }, (_, i) => { const d = i * 9 - 90, [a, b] = pt(d, R), [x, y] = pt(d, R - (i % 5 ? 5 : 10)); return `M${f(a)} ${f(b)}L${f(x)} ${f(y)}`; }).join('');
  const signes = [-58, -20, 20, 58].map((d, i) => { const [x, y] = pt(d, i % 3 ? 62 : 58); return `<text x="${f(x)}" y="${f(y)}" transform="rotate(${d} ${f(x)} ${f(y)})">?</text>`; }).join('');
  return `<svg viewBox="${VUE.x} ${VUE.y} ${VUE.w} ${VUE.h}" aria-hidden="true"><defs><clipPath id="${id}"><path d="${DEMI}"/></clipPath></defs>
<path d="M${-R - 5} 0A${R + 5} ${R + 5} 0 0 1 ${R + 5} 0V5H${-R - 5}Z" fill="#26114f"/><path d="${DEMI}" fill="#fff"/>
<g clip-path="url(#${id})"><g class="wl-cible" style="display:none">${BANDES.map(([d, c]) => `<path d="${part(-d * 1.8, d * 1.8)}" fill="${c}"/>`).join('')}${chiffre(4, 0)}${chiffre(3, 7)}${chiffre(2, 14)}${chiffre(1, 23)}</g>
<path d="${traits}" fill="none" stroke="#26114f" stroke-width="1.4" opacity=".45"/>
<g class="wl-volet"><path d="${DEMI}" fill="#8d6ddb"/><path d="M-62 0A62 62 0 0 1 62 0M-34 0A34 34 0 0 1 34 0" fill="none" stroke="#fff" stroke-width="2" opacity=".28"/>${signes}</g></g>
<g class="wl-traits"></g><g class="wl-aiguille"><path d="M-2.6 0L-1.6 -84H1.6L2.6 0Z" fill="#26114f"/><circle cy="-80" r="8.5" fill="#fff" stroke="#26114f" stroke-width="4"/></g>
<circle r="12" fill="#26114f"/><circle r="5" fill="#fff"/></svg>`;
}

/**
 * Le cadran : demi-cercle entre deux contraires. La cible est derrière un volet, l'aiguille se tourne au doigt.
 * maj({ cle, pair, cible, reglable, aiguille, gens: [{ p, nom, v, pts }] | null }) ; `cle` : nouveau tour (volet refermé, aiguille au
 * milieu) ; `cible` : nombre = volet ouvert, null = fermé (la cible n'est alors pas dans la page) ; `gens` : à la révélation, chacun
 * sur sa réponse. surBouge(valeur) quand on tourne l'aiguille.
 */
export function cadran(surBouge = null) {
  const boite = h('div', { class: 'wl-boite' });
  boite.innerHTML = dessin();
  const svg = boite.firstChild, q = (c) => svg.querySelector(c);
  const cible = q('.wl-cible'), volet = q('.wl-volet'), aiguille = q('.wl-aiguille'), traits = q('.wl-traits');
  const tetes = h('div', { class: 'wl-gens' });
  const barre = h('input', { type: 'range', min: '0', max: '100', value: '50', class: 'wl-range', oninput: () => tourner(Number(barre.value)) });
  const gauche = h('b'), droite = h('b');
  boite.prepend(barre); boite.append(tetes);
  const el = h('div', { class: 'wl' }, boite, h('div', { class: 'wl-mots' }, h('span', null, gauche), h('span', null, droite)));
  let cle = null, valeur = 50, cran = 5, reglable = false, figs = null, places = null, tenu = null;

  function montrer(v) { valeur = v; barre.value = String(v); aiguille.style.transform = `rotate(${v * 1.8 - 90}deg)`; }
  function tourner(v) {
    if (!reglable) return;
    montrer(v);
    const k = Math.round(v / 10);
    if (k !== cran) { cran = k; sfx.tick(); }
    if (surBouge) surBouge(v);
  }
  /** Où est le doigt sur le cadran : 0 à gauche, 100 à droite. */
  function viser(e) {
    const r = svg.getBoundingClientRect();
    const x = VUE.x + ((e.clientX - r.left) / r.width) * VUE.w, y = VUE.y + ((e.clientY - r.top) / r.height) * VUE.h;
    if (y >= 0) return x < 0 ? 0 : 100;
    return Math.max(0, Math.min(100, Math.round(((Math.atan2(x, -y) * 180) / Math.PI + 90) / 1.8)));
  }
  boite.addEventListener('pointerdown', (e) => {
    if (!reglable || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault(); tenu = e.pointerId;
    try { boite.setPointerCapture(e.pointerId); } catch (x) { /* */ }
    el.classList.add('tenu'); tourner(viser(e));
  });
  boite.addEventListener('pointermove', (e) => { if (e.pointerId === tenu) { e.preventDefault(); tourner(viser(e)); } });
  const lacher = (e) => { if (e.pointerId === tenu) { tenu = null; el.classList.remove('tenu'); } };
  boite.addEventListener('pointerup', lacher); boite.addEventListener('pointercancel', lacher);

  /** Les têtes sur le bord ; deux réponses proches : l'une rentre vers le milieu. */
  function poser(gens) {
    const k = gens.map((g) => g.p.pid + ':' + g.v).join();
    if (k === places) return;
    places = k;
    if (figs) figs.destroy();
    figs = figures({ tete: true });
    const mis = [], D = gens.length > 8 ? 19 : 25;
    el.dataset.n = gens.length > 8 ? 'plein' : '';
    const lignes = [];
    tetes.replaceChildren(...gens.slice().sort((a, b) => a.v - b.v).map((g, i) => {
      const deg = g.v * 1.8 - 90;
      let mieux = null;
      for (const r of [R + 11, R - 13, R - 37, R - 59]) {
        const [x, y] = pt(deg, r), pres = Math.min(999, ...mis.map((m) => Math.hypot(m[0] - x, m[1] - y)));
        if (!mieux || pres > mieux.pres + 0.5) mieux = { x, y, pres };
        if (pres >= D) break;
      }
      mis.push([mieux.x, mieux.y]);
      const [bx, by] = pt(deg, R);
      lignes.push(`M0 0L${f(bx)} ${f(by)}`);
      return h('span', { class: 'wl-j' + (g.moi ? ' moi' : ''), 'data-pid': g.p.pid, title: g.nom, style: { left: ((mieux.x - VUE.x) / VUE.w) * 100 + '%', top: ((mieux.y - VUE.y) / VUE.h) * 100 + '%', '--k': i } },
        figs.fig(g.p), h('em', { class: g.pts ? 'bon' : '' }, '+' + g.pts));
    }));
    traits.innerHTML = `<path d="${lignes.join('')}" stroke="#26114f" stroke-width="2.2" stroke-linecap="round"/>`;
  }
  return {
    el,
    valeur: () => valeur,
    saute(pid) { const p = figs && figs.perso(pid); if (p) p.sauter(); },
    maj(v) {
      if (v.cle !== cle) { cle = v.cle; cran = 5; places = null; tetes.replaceChildren(); traits.innerHTML = ''; montrer(v.aiguille == null ? 50 : v.aiguille); }
      dire(gauche, v.pair[0]); dire(droite, v.pair[1]);
      reglable = !!v.reglable;
      barre.disabled = !reglable; barre.setAttribute('aria-label', `De ${v.pair[0]} à ${v.pair[1]}`);
      el.classList.toggle('reglable', reglable);
      const ouvert = v.cible != null;
      cible.style.display = ouvert ? '' : 'none';
      if (ouvert) cible.setAttribute('transform', `rotate(${f(v.cible * 1.8 - 90)})`); else cible.removeAttribute('transform');
      el.classList.toggle('ouvert', ouvert);
      aiguille.style.display = v.gens || (!reglable && v.aiguille == null) ? 'none' : '';
      if (v.gens) poser(v.gens);
    },
    destroy() { if (figs) figs.destroy(); },
  };
}

// =====================================================================
// TIMELINE
// =====================================================================
/** Ce qui est écrit aux deux bouts de la frise. */
export const ORDRE_EDGES = { top: '⬆️ Plus ancien', bottom: '⬇️ Plus récent' };

/** La frise de la télé : les événements suspendus à une ligne ; à la révélation ils glissent à leur place et leur date apparaît. */
export function friseTele() {
  const ligne = h('div', { class: 'fr-ligne' }, h('span', null, 'Plus ancien'), h('i'), h('span', null, 'Plus récent'));
  const cartes = h('div', { class: 'fr-cartes' });
  const el = h('div', { class: 'fr-tele' }, ligne, cartes);
  let cle = null, cs = [];
  return {
    el,
    /** maj({ cle, items, ordre: [indices de gauche à droite], dates: [...] | null }) */
    maj(v) {
      if (v.cle !== cle) {
        cle = v.cle;
        cs = v.items.map((t, i) => { const d = h('b', { class: 'fr-date' }, '?'); return { d, el: h('div', { class: 'fr-carte', style: { '--k': i } }, d, h('div', { class: 'fr-papier' }, h('p', { class: t.length > 38 ? 'long' : '' }, t))) }; });
        cartes.replaceChildren(...cs.map((c) => c.el));
      }
      v.ordre.forEach((i, place) => { cs[i].el.style.left = (place * 100) / v.items.length + '%'; });
      el.classList.toggle('fini', !!v.dates);
      cs.forEach((c, i) => { const t = v.dates ? v.dates[i] : '?'; if (c.d.textContent !== t) c.d.textContent = t; });
    },
  };
}
