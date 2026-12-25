// La Bouteille et La roue des gages au style de l'accueil : morceaux partagés par les téléphones et la télé (js/online/hasard.js)
// et par les versions sur un seul téléphone (js/games/bouteille.js, js/games/roue.js).
import { h, setText } from './ui.js';
import { icon } from './icons.js';
import { spinTicks } from './common.js';
import { sip } from './store.js';
import { figures, remplir } from './partie.js';

const SVG = 'http://www.w3.org/2000/svg';
const s = (nom, attrs, ...enfants) => { const e = document.createElementNS(SVG, nom); for (const k in attrs) e.setAttribute(k, attrs[k]); e.append(...enfants); return e; };
const insecable = (t) => t.replace(/ ([?!:»])/g, '\u00a0$1');

/** Toucher l'objet ou le lancer d'un geste du doigt : les deux le font tourner. */
function geste(el, faire) {
  if (!faire) return;
  let x = 0, y = 0;
  el.addEventListener('pointerdown', (e) => { x = e.clientX; y = e.clientY; });
  el.addEventListener('pointerup', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 24) faire(); });
  el.addEventListener('click', () => faire());
}

/**
 * L'écran : l'objet qui tourne (gardé), ce qui se passe, la carte du résultat, les boutons. Téléphone debout : l'un sous l'autre
 * (l'objet laisse sa place à la carte) ; écran couché et télé : l'objet à gauche. maj({ phase, titre, sous, cle, carte, boutons, cleB })
 */
export function cadreTourne(objet) {
  const titre = h('h2'), sous = h('p'), slot = h('div', { class: 'tn-slot' }), dock = h('div', { class: 'host-dock' });
  const el = h('div', { class: 'tn' }, h('div', { class: 'tn-dit', 'aria-live': 'polite' }, titre, sous), h('div', { class: 'tn-objet' }, objet.el), slot, dock);
  const dire = (e, t) => { if (e.dataset.t !== t) { e.dataset.t = t; setText(e, insecable(t)); } };
  return {
    el,
    maj({ phase, titre: t, sous: u = '', cle, carte = null, boutons = () => [], cleB = cle }) {
      el.dataset.phase = phase;
      dire(titre, t); dire(sous, u);
      remplir(slot, cle, () => carte);
      remplir(dock, cleB, boutons);
      dock.hidden = !dock.childElementCount;
    },
  };
}

/** La carte du résultat. `textes` : un ou deux (double gage) ; `couleur` : celle de l'étiquette. */
export const carteTourne = ({ tag, couleur = '#26114f', textes, pied = '' }) => h('div', { class: 'qcard anim tn-carte' + (textes.length > 1 ? ' deux' : '') },
  h('span', { class: 'jn-theme', style: { background: couleur, color: couleur === '#26114f' ? '#fff' : '#26114f' } }, tag),
  textes.map((t) => h('div', { class: 'big', style: { '--l': textes.join('').length } }, insecable(t))),
  pied ? h('span', { class: 'tn-refus' }, insecable(pied)) : null);

// =====================================================================
// LA BOUTEILLE
// =====================================================================
const BOUTEILLE = `<svg viewBox="0 0 44 130" width="100%" height="100%" aria-hidden="true">
  <g stroke="#26114f" stroke-width="3.4" stroke-linejoin="round">
    <path d="M16 15v22c0 9-12 12-12 27v52c0 6 4 11 10 11h16c6 0 10-5 10-11V64c0-15-12-18-12-27V15z" fill="#22b573"/>
    <path d="M14 2.5h16v14H14z" fill="#ffc933"/><path d="M4 72h36v32H4z" fill="#fff"/></g>
  <path d="M22 97c-7-5-10-8-10-12 0-6 7-7 10-2 3-5 10-4 10 2 0 4-3 7-10 12z" fill="#ff5a5f"/>
  <path d="M11 66c0-8 6-11 9-17" fill="none" stroke="#a8f0c6" stroke-width="3.6" stroke-linecap="round"/></svg>`;

/**
 * Les joueurs assis autour du tapis, la bouteille au milieu. maj({ gens: [joueur], angle, cur, hit, duo }) : cur = qui fait tourner,
 * hit = la personne désignée, duo = qui a fait tourner. Têtes et bouteille gardées : un nouveau venu se glisse dans le cercle.
 */
export function rondeBouteille(surTour = null) {
  const figs = figures({ tete: true });
  const bouteille = h('div', { class: 'bt-bottle', html: BOUTEILLE });
  const el = h('div', { class: 'tn-rond bt-ring' }, h('div', { class: 'bt-tapis' }), bouteille);
  const noms = new Map();
  let ordre = [], arret = () => {}, vu = null;
  geste(el, surTour);
  return {
    el,
    perso: figs.perso,
    maj({ gens, angle, cur, hit = null, duo = null }) {
      ordre = gens.map((p) => p.pid);
      const n = gens.length;
      el.dataset.n = n <= 6 ? 'peu' : n <= 10 ? 'moyen' : 'plein';
      el.style.setProperty('--w', (2 * Math.PI * 7.5 / Math.max(3, n)).toFixed(2));
      for (const [pid, e] of noms) if (!ordre.includes(pid)) { e.el.remove(); noms.delete(pid); }
      gens.forEach((p, i) => {
        let e = noms.get(p.pid);
        const tete = figs.fig(p);
        if (!e) { e = { nom: h('b') }; e.el = h('div', { class: 'bt-name', 'data-pid': p.pid }, tete, e.nom); noms.set(p.pid, e); el.append(e.el); }
        const a = (i / n) * 2 * Math.PI;
        e.el.style.left = `${50 + 37.5 * Math.sin(a)}%`; e.el.style.top = `${50 - 37.5 * Math.cos(a)}%`;
        if (e.nom.textContent !== p.name) e.nom.textContent = p.name;
        e.el.classList.toggle('cur', p.pid === cur && !hit); e.el.classList.toggle('hit', p.pid === hit); e.el.classList.toggle('duo', p.pid === duo && !!hit);
        e.el.classList.toggle('off', p.on === false);
      });
      if (vu === null) { bouteille.style.transition = 'none'; bouteille.style.transform = `rotate(${angle}deg)`; void bouteille.offsetWidth; bouteille.style.transition = ''; }
      else if (vu !== angle) bouteille.style.transform = `rotate(${angle}deg)`;
      vu = angle;
    },
    /** Un tic chaque fois que le goulot passe devant quelqu'un, qui sursaute. */
    tourne(ms) {
      arret();
      arret = spinTicks(bouteille, ordre.length, { ms, onTick: (k) => { const e = noms.get(ordre[k]); if (e) { e.el.classList.remove('pass'); void e.el.offsetWidth; e.el.classList.add('pass'); } } });
    },
    arrete() { arret(); },
    destroy() { arret(); figs.destroy(); },
  };
}

/** Le défi à deux. a, b : prénoms (ou « Toi »). */
export const carteBouteille = (a, b, defi) => carteTourne({ tag: `${a} et ${b === 'Toi' ? 'toi' : b}`, textes: [defi.replace(/\{sip2\}/g, sip(2)).replace(/\{sip\}/g, sip(1))], pied: `Refuser = ${sip(2)}` });

// =====================================================================
// LA ROUE DES GAGES
// =====================================================================
export const SEGMENTS = [
  { label: 'Gage', ic: 'target', color: '#ffb09f', kind: 'gage' },
  { label: 'Joker', ic: 'clover', color: '#6fe0b4', kind: 'joker' },
  { label: 'Gage', ic: 'target', color: '#d3bdff', kind: 'gage' },
  { label: 'Double', ic: 'fire', color: '#ff9a3d', kind: 'double' },
  { label: 'Gage', ic: 'target', color: '#a3d8ff', kind: 'gage' },
  { label: 'Tous !', ic: 'confetti', color: '#ffd23f', kind: 'tous' },
  { label: 'Gage', ic: 'target', color: '#ffb8dc', kind: 'gage' },
  { label: 'Tu choisis', ic: 'hand-pointing', color: '#7fdce6', kind: 'choisis' },
  { label: 'Gage', ic: 'target', color: '#d3bdff', kind: 'gage' },
  { label: 'Pénalité', ic: 'martini', color: '#ff8585', kind: 'sip' },
];

function disque() {
  const n = SEGMENTS.length, a = Math.PI / n, R = 49;
  const x = (R * Math.sin(a)).toFixed(2), y = (-R * Math.cos(a)).toFixed(2);
  return s('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true' }, ...SEGMENTS.map((c, i) => {
    const ic = icon(c.ic);
    for (const [k, v] of [['x', -5], ['y', -36.5], ['width', 10], ['height', 10]]) ic.setAttribute(k, v);
    const t = s('text', { y: -40, 'text-anchor': 'middle' }); t.textContent = c.label;
    return s('g', { transform: `rotate(${(i * 360) / n})` }, s('path', { d: `M0 0L-${x} ${y}A${R} ${R} 0 0 1 ${x} ${y}Z`, fill: c.color, stroke: '#26114f', 'stroke-width': 1 }), t, ic);
  }));
}
/** Les ampoules autour de la roue : elles courent pendant qu'elle tourne. */
const ampoules = () => s('svg', { viewBox: '-50 -50 100 100', 'aria-hidden': 'true', class: 'ro-ampoules' }, ...Array.from({ length: 20 }, (_, i) => {
  const a = (i / 20 + 0.025) * 2 * Math.PI;
  return s('circle', { cx: (47.4 * Math.sin(a)).toFixed(2), cy: (-47.4 * Math.cos(a)).toFixed(2), r: 1.35, class: i % 2 ? 'b' : 'a' });
}));

/**
 * La roue de fête foraine : ampoules, languette qui bat, et au milieu la tête de celui dont c'est le tour.
 * maj({ p, angle }) ; p = joueur ou null (« ? »). La tête au milieu ne tourne pas.
 */
export function roueGages(surTour = null) {
  const figs = figures({ tete: true });
  const roue = h('div', { class: 'ro-disque' }, disque()), languette = h('div', { class: 'wheel-pointer' }), moyeu = h('div', { class: 'ro-moyeu' }, h('b', null, '?'));
  const el = h('div', { class: 'tn-rond wheel-wrap' }, ampoules(), h('div', { class: 'ro-cache' }, roue), moyeu, languette);
  let arret = () => {}, vu = null, qui = null;
  geste(el, surTour);
  /** Toutes les têtes restent dans la page (retirée, une tête ne bougerait plus) : une seule est montrée. */
  function montre(p) {
    if (p) { const f = figs.fig(p); if (f.parentNode !== moyeu) moyeu.append(f); }
    const cle = p ? p.pid : '';
    if (cle === qui) return;
    qui = cle;
    for (const e of moyeu.children) e.hidden = true;
    (p ? figs.fig(p) : moyeu.firstChild).hidden = false;
    moyeu.classList.remove('hop'); void moyeu.offsetWidth; moyeu.classList.add('hop');
  }
  return {
    el, montre,
    perso: figs.perso,
    maj({ p, angle }) {
      montre(p);
      if (vu === null) { roue.style.transition = 'none'; roue.style.transform = `rotate(${angle}deg)`; void roue.offsetWidth; roue.style.transition = ''; }
      else if (vu !== angle) roue.style.transform = `rotate(${angle}deg)`;
      vu = angle;
    },
    tourne(ms, onTick = null) { arret(); arret = spinTicks(roue, SEGMENTS.length, { pointer: languette, ms, onTick }); },
    arrete() { arret(); },
    destroy() { arret(); figs.destroy(); },
  };
}

/** Le résultat : { titre, carte }. N = prénom de la personne tombée dessus ('' : personne), moi = c'est elle qui regarde. */
export function resultatRoue(idx, res, N, moi = false) {
  const c = SEGMENTS[idx], pour = moi ? ' pour toi' : N ? ` pour ${N}` : '';
  const carte = (tag, textes) => ({ tag, couleur: c.color, textes });
  const [titre, x] = {
    gage: () => [`Un gage${pour} !`, carte('🎯 Gage', [res.g1])],
    double: () => [`Double gage${pour} !`, carte('🔥 Double gage', [res.g1, res.g2])],
    tous: () => ['Tout le monde s\'y met !', carte('🎉 Pour tous', [res.g1])],
    choisis: () => [moi || !N ? 'Choisis ta victime !' : `${N} choisit sa victime !`, carte('👉 Pour la personne choisie', [res.g1])],
    joker: () => ['Joker !', carte('🍀 Joker', [moi ? 'Tu échappes au gage, cette fois.' : N ? `${N} échappe au gage, cette fois.` : 'Pas de gage, cette fois.'])],
    sip: () => [`Pénalité${pour} !`, carte('🍹 Pénalité', [moi || !N ? `Tu prends ${sip(2)}.` : `${N} prend ${sip(2)}.`])],
  }[res.kind]();
  return { titre, carte: () => carteTourne(x) };
}
/** La tête du milieu réagit : elle saute (joker, tout le monde, à elle de choisir) ou fait la tête. */
export const reagir = (perso, kind) => { if (perso) (['joker', 'tous', 'choisis'].includes(kind) ? perso.sauter() : perso.triste()); };
