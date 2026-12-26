// Bataille navale au style de l'accueil : la mer, les bateaux dessinés, les tirs qui tombent, ce qui reste de chaque flotte.
// Partagé par les téléphones et la télé (js/online/plateau.js) et par la partie contre le téléphone (js/games/plateau.js).
import { h } from './ui.js';
import { sfx, buzz } from './sfx.js';
import { BN, SHIPS, SHIP_NAMES, bateauxCoules, deplacerBateau } from './plateau-core.js';

const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Durée de la chute d'un tir, avant la gerbe d'eau ou l'explosion (ms). */
export const CHUTE = 380;
export const caseNom = (i) => `${String.fromCharCode(65 + Math.floor(i / BN))}${(i % BN) + 1}`;

// Bateaux vus de dessus, la proue à droite (une case = 100). La coque prend la couleur du capitaine (`--coque`).
const T = 'stroke="#26114f" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"';
const canon = (x) => `<path d="M${x} 50h46" ${T}/><circle cx="${x}" cy="50" r="15" fill="#fff" ${T}/>`;
const DESSINS = {
  4: `<path class="coque" d="M14 28Q14 16 28 16H300Q352 18 388 50Q352 82 300 84H28Q14 84 14 72Z" ${T}/><rect x="136" y="30" width="92" height="40" rx="10" fill="#fff" ${T}/><circle cx="162" cy="50" r="8" fill="#26114f"/><circle cx="196" cy="50" r="8" fill="#26114f"/>${canon(70)}${canon(272)}`,
  3: `<path class="coque" d="M12 50Q16 20 74 20H222Q280 22 288 50Q280 78 222 80H74Q16 80 12 50Z" ${T}/><path d="M14 30V70" ${T}/><ellipse cx="150" cy="50" rx="42" ry="17" fill="#fff" ${T}/><circle cx="162" cy="50" r="7" fill="#26114f"/><path d="M226 34v32" ${T}/>`,
  2: `<path class="coque" d="M14 32Q14 22 26 22H110Q158 26 186 50Q158 74 110 78H26Q14 78 14 68Z" ${T}/><rect x="34" y="34" width="42" height="32" rx="8" fill="#fff" ${T}/>${canon(104)}`,
};
/** Le dessin d'un bateau de `len` cases, couché ou debout. */
export function dessinBateau(len, debout = false) {
  const e = h('span', { class: 'bn-dessin', 'aria-hidden': 'true' });
  e.innerHTML = debout ? `<svg viewBox="0 0 100 ${len * 100}"><g transform="translate(100 0) rotate(90)">${DESSINS[len]}</g></svg>` : `<svg viewBox="0 0 ${len * 100} 100">${DESSINS[len]}</svg>`;
  return e;
}
const enPlace = (cells) => { const debout = cells.length > 1 && cells[1] - cells[0] === BN; return { r: Math.floor(cells[0] / BN), c: cells[0] % BN, debout }; };
function poser(el, len, { r, c, debout }) {
  const u = 100 / BN;
  Object.assign(el.style, { left: c * u + '%', top: r * u + '%', width: (debout ? 1 : len) * u + '%', height: (debout ? len : 1) * u + '%' });
}

/** Ce qui reste d'une flotte : les cinq bateaux, les coulés barrés. { el, maj(tirs) } */
export function resteFlotte() {
  const bat = SHIPS.map((len) => ({ len, el: h('i', { class: 'bn-reste', style: { '--l': len } }) }));
  const el = h('span', { class: 'bn-flotte', role: 'img' }, bat.map((b) => b.el));
  return {
    el,
    maj(tirs) {
      const c = bateauxCoules(tirs).map((x) => x.length);
      el.setAttribute('aria-label', `${SHIPS.length - c.length} bateaux à flot sur ${SHIPS.length}`);
      for (const b of bat) { const i = c.indexOf(b.len); b.el.classList.toggle('coule', i >= 0); if (i >= 0) c.splice(i, 1); }
    },
  };
}

/**
 * Une mer de 8 × 8, gardée d'une mise à jour à l'autre.
 *   maj({ cle, tirs, bateaux, couleur, vise, surTir }) ; `cle` : une nouvelle bataille ; `bateaux` : flotte visible (sinon seulement
 *   les épaves) ; `surTir(i)` : on peut tirer. Un nouveau tir tombe du ciel. Renvoie vrai si un tir vient de partir.
 *   placer({ cle, bateaux, couleur, surPlace }) : on glisse un bateau, on le touche pour le tourner ; surPlace(k, case, debout).
 */
export function mer({ titre = '' } = {}) {
  let cle = null, vus = {}, tirer = null, reste = null, tard = 0, flotte = '', place = null;
  const cases = Array.from({ length: BN * BN }, (_, i) => h('button', { class: 'bn-cell', disabled: true, 'aria-label': `Case ${caseNom(i)}`, onclick: () => { if (tirer && !vus[i]) tirer(i); } }, h('span')));
  const navires = h('div', { class: 'bn-navires' }), epaves = h('div', { class: 'bn-navires' }), ciel = h('div', { class: 'bn-ciel', 'aria-hidden': 'true' });
  const nom = h('b', { class: 'bn-titre' }, titre);
  const grille = h('div', { class: 'bn-grid' }, navires, epaves, h('div', { class: 'bn-cases' }, cases), ciel);
  const el = h('div', { class: 'bn-mer' }, nom, grille);
  function etat(i, st) {
    const c = cases[i];
    c.className = 'bn-cell' + (st ? ' ' + st : '');
    c.firstChild.replaceChildren(...(st === 'hit' || st === 'sunk' ? [h('i', null, '🔥')] : []));
    c.setAttribute('aria-label', `Case ${caseNom(i)}${st ? { miss: ', à l\'eau', hit: ', touché', sunk: ', coulé' }[st] : ''}`);
  }
  function epave(neuves) {
    epaves.replaceChildren(...(navires.childElementCount ? [] : bateauxCoules(vus).map((cells) => {
      const p = enPlace(cells), b = h('span', { class: 'bn-bateau epave' + (neuves.has(cells[0]) ? ' neuve' : '') }, dessinBateau(cells.length, p.debout));
      poser(b, cells.length, p);
      return b;
    })));
    for (const b of navires.children) b.classList.toggle('epave', JSON.parse(b.dataset.c).every((i) => vus[i] === 'sunk'));
  }
  /** Applique les tirs ; `choc` : la case du dernier tir, animée. */
  function appliquer(tirs, choc = -1) {
    const neuves = new Set();
    for (let i = 0; i < BN * BN; i++) if (vus[i] !== tirs[i]) { if (tirs[i] === 'sunk') neuves.add(i); etat(i, tirs[i]); }
    vus = { ...tirs }; // une copie : l'état de l'hôte change sur place
    epave(choc >= 0 ? neuves : new Set());
    for (const c of cases) c.disabled = !tirer;
    if (choc < 0) return;
    cases[choc].classList.add('fx-' + tirs[choc]);
    for (const i of neuves) cases[i].classList.add('fx-sunk');
    if (tirs[choc] !== 'miss' && !calme()) { grille.classList.remove('secoue'); void grille.offsetWidth; grille.classList.add('secoue'); }
  }
  const finir = () => { if (!reste) return; clearTimeout(tard); const f = reste; reste = null; f(); };
  function dessiner(bateaux) {
    const k = JSON.stringify(bateaux || null);
    if (k === flotte) return;
    flotte = k;
    const avant = [...navires.children], liste = bateaux || [];
    if (avant.length !== liste.length || !place) navires.replaceChildren();
    liste.forEach((s, i) => { // en les plaçant, les bateaux glissent jusqu'à leur nouvelle place
      let b = navires.children[i];
      const p = enPlace(s.cells);
      if (!b) { b = h(place ? 'button' : 'span', { class: 'bn-bateau' }); navires.append(b); if (place) attraper(b, i); }
      if (b.dataset.d !== String(p.debout)) { b.dataset.d = String(p.debout); b.replaceChildren(dessinBateau(s.len, p.debout)); }
      b.dataset.c = JSON.stringify(s.cells);
      if (place) b.setAttribute('aria-label', `${SHIP_NAMES[s.len]}, ${s.len} cases, en ${caseNom(s.cells[0])}. Toucher pour tourner`);
      poser(b, s.len, p);
    });
  }
  const non = (b) => { b.classList.remove('non'); void b.offsetWidth; b.classList.add('non'); sfx.tick(); };
  function attraper(b, k) {
    let d = null, vientDeGlisser = false;
    const fini = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const { dx, dy, u, bouge } = d; d = null;
      b.classList.remove('tenu'); b.style.transform = '';
      if (!bouge || !place) return;
      vientDeGlisser = true; setTimeout(() => { vientDeGlisser = false; }, 50);
      if (e.type === 'pointercancel') return;
      const s = place.bateaux[k], p = enPlace(s.cells), r = Math.round(p.r + dy / u), c = Math.round(p.c + dx / u);
      if (r === p.r && c === p.c) return;
      if (deplacerBateau(place.bateaux, k, r, c, p.debout)) { place.surPlace(k, r, c, p.debout); sfx.clack(0.6); buzz(8); } else non(b);
    };
    b.addEventListener('pointerdown', (e) => { if (!place) return; d = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, u: grille.clientWidth / BN || 30, bouge: false }; if (b.setPointerCapture) b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      d.dx = e.clientX - d.x; d.dy = e.clientY - d.y;
      if (!d.bouge && Math.hypot(d.dx, d.dy) < 7) return;
      d.bouge = true; b.classList.add('tenu');
      b.style.transform = `translate(${d.dx}px, ${d.dy}px) scale(1.06)`;
    });
    b.addEventListener('pointerup', fini); b.addEventListener('pointercancel', fini);
    b.addEventListener('click', () => { // touché sans glisser : il tourne (autour de lui s'il n'a pas la place)
      if (vientDeGlisser || !place) return;
      const s = place.bateaux[k], p = enPlace(s.cells), long = s.len - 1;
      for (let x = 0; x <= long; x++) {
        const r = p.debout ? p.r + x : p.r - x, c = p.debout ? p.c - x : p.c + x;
        if (deplacerBateau(place.bateaux, k, r, c, !p.debout)) { place.surPlace(k, r, c, !p.debout); sfx.clack(0.6); buzz(8); return; }
      }
      non(b);
    });
  }
  const neuve = (k) => { if (k === cle) return false; clearTimeout(tard); reste = null; cle = k; vus = {}; ciel.replaceChildren(); epaves.replaceChildren(); cases.forEach((c, i) => etat(i, null)); return true; };
  return {
    el, grille,
    titre(t) { if (nom.textContent !== t) nom.textContent = t; },
    placer({ cle: k, bateaux, couleur, surPlace }) {
      const avant = !!place;
      neuve(k); place = surPlace ? { bateaux, surPlace } : null;
      if (avant !== !!place) { flotte = ''; navires.replaceChildren(); }
      tirer = null; el.classList.toggle('place', !!place); el.classList.remove('vise');
      grille.style.setProperty('--coque', couleur);
      dessiner(bateaux);
    },
    maj({ cle: k, tirs, bateaux = null, couleur, vise = false, dernier = -1, surTir = null }) {
      const debut = neuve(k);
      finir();
      if (place) { place = null; flotte = ''; el.classList.remove('place'); }
      tirer = surTir;
      el.classList.toggle('vise', vise); el.classList.toggle('tir', !!surTir);
      grille.style.setProperty('--coque', couleur);
      dessiner(bateaux);
      if (debut || dernier < 0 || !tirs[dernier] || vus[dernier]) { appliquer(tirs); return false; }
      if (calme()) { appliquer(tirs, dernier); return false; }
      const u = 100 / BN, o = h('i', { class: 'bn-obus', style: { left: (dernier % BN) * u + '%', top: Math.floor(dernier / BN) * u + '%' } });
      ciel.replaceChildren(o);
      for (const c of cases) c.disabled = !tirer;
      reste = () => { o.remove(); appliquer(tirs, dernier); };
      tard = setTimeout(finir, CHUTE);
      return true;
    },
    destroy() { clearTimeout(tard); },
  };
}

/** Le bruit et la vibration d'un tir. */
export function bruitTir(res, pourMoi = false) {
  if (res === 'miss') { sfx.splash(); return; }
  sfx.boom(); buzz(res === 'sunk' ? [100, 50, 200] : pourMoi ? [80, 40, 80] : 60);
}
