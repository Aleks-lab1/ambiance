// Le salon en ligne, en vrai : une petite pièce (mur à pois, fenêtre, portrait, horloge à la vraie heure, plante, pile de
// jeux de société, parquet, tapis) où les
// personnages des joueurs (js/perso.js) se promènent. Où est chacun : js/balade.js (calculé à partir de l'heure de
// l'hôte : tous les téléphones et la télé voient la même chose). Toucher le sol = mon personnage y va (onGo, l'hôte
// le dit à tous) ; toucher un personnage = il saute, chez tout le monde (onHop).
// Chaque personnage est gardé d'une mise à jour à l'autre (son animation ne repart pas) ; un nouveau venu tombe du
// ciel et saute, les autres le regardent ; un joueur déconnecté s'endort là où il est. Utilisé par le salon du
// téléphone (room.js) et par la télé (tv.js). Styles « Le salon : la pièce » de css/jeux.css (et tele.css pour la télé).
import { h } from './ui.js';
import { creerPerso, clePerso } from './perso.js';
import { positionBalade, placeFixe, distance } from './balade.js';

const NS = 'http://www.w3.org/2000/svg';
const ENC = '#26114f'; // encre des dessins (celle de l'accueil)
const RATTRAPE = 0.6; // vitesse max quand l'écran rattrape la balade (unités/s) : réveil, ordre arrivé en retard…

// ---------- Le décor (dessins simples : aplats et trait d'encre) ----------
function svg(viewBox, inner, cls, ratio = 'xMidYMax meet') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', viewBox);
  s.setAttribute('preserveAspectRatio', ratio);
  s.setAttribute('class', cls);
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = inner;
  return s;
}
const T = `stroke="${ENC}" stroke-linejoin="round" stroke-linecap="round"`;

// Fenêtre : ciel, nuage, croisillons, rideaux.
const FENETRE = `<rect x="7" y="4" width="46" height="34" rx="3" fill="#bfe9ff" ${T} stroke-width="1.6"/>`
  + '<path d="M17 20c0-3 3-4.6 5.4-3.6C23.6 13 28 12.4 30 15.4c2.6-1 5.2.8 5 3.4 2 .3 2.6 3.2.2 3.2H17.6c-2.4 0-2.8-2-.6-2Z" fill="#fff"/>'
  + `<path d="M30 4v34M7 21h46" ${T} stroke-width="1.6" fill="none"/>`
  + `<path d="M3 2h54" ${T} stroke-width="2.2"/>`
  + `<path d="M4 2c5 0 8 .5 9 1.5-1 9-1 17 1.5 22.5L10 40H3V2Z" fill="#ff8a7a" ${T} stroke-width="1.4"/>`
  + `<path d="M56 2c-5 0-8 .5-9 1.5 1 9 1 17-1.5 22.5L50 40h7V2Z" fill="#ff8a7a" ${T} stroke-width="1.4"/>`
  + `<path d="M5 41h50" ${T} stroke-width="2.4"/>`;

// Plante en pot : grandes feuilles.
const PLANTE = `<path d="M20 52C12 44 5 40 3 30c7 0 13 6 17 22Z" fill="#5fce4b" ${T} stroke-width="1.4"/>`
  + `<path d="M21 52C16 38 9 26 13 14c7 6 10 20 8 38Z" fill="#46b83a" ${T} stroke-width="1.4"/>`
  + `<path d="M22 52c0-16 3-30 11-38 3 12-2 26-11 38Z" fill="#5fce4b" ${T} stroke-width="1.4"/>`
  + `<path d="M23 52c5-9 10-14 18-15-2 9-9 13-18 15Z" fill="#46b83a" ${T} stroke-width="1.4"/>`
  + `<path d="M10 51h24l-3 17H13Z" fill="#ff8b5c" ${T} stroke-width="1.6"/>`
  + `<path d="M8 49h28v5H8Z" fill="#ff7a45" ${T} stroke-width="1.6"/>`;

// Pile de jeux de société dans le coin (aux couleurs des 3 modes de l'accueil), un dé posé dessus.
const JEUX = `<rect x="2" y="29" width="40" height="11" rx="2" fill="#2fd4b6" ${T} stroke-width="1.5"/>`
  + '<path d="M3 33h38" stroke="#139a84" stroke-width="1.6"/>'
  + `<rect x="6" y="19" width="34" height="10" rx="2" fill="#ff6b57" ${T} stroke-width="1.5"/>`
  + '<path d="M7 23h32" stroke="#cc3f2d" stroke-width="1.6"/>'
  + `<rect x="3" y="10" width="31" height="9" rx="2" fill="#ffc83a" ${T} stroke-width="1.5"/>`
  + '<path d="M4 14h29" stroke="#de9300" stroke-width="1.6"/>'
  + `<g transform="rotate(14 27 4.5)"><rect x="22" y="-0.5" width="10" height="10" rx="2.4" fill="#fff" ${T} stroke-width="1.5"/>`
  + `<circle cx="24.8" cy="2.3" r="1" fill="${ENC}"/><circle cx="27" cy="4.5" r="1" fill="${ENC}"/><circle cx="29.2" cy="6.7" r="1" fill="${ENC}"/></g>`;

// Horloge au mur : elle donne la vraie heure (aiguilles mises à jour chaque minute, voir image()).
const HORLOGE = `<circle cx="15" cy="15" r="13" fill="#fff" ${T} stroke-width="1.8"/>`
  + `<path d="M15 4.2v2.2M15 23.6v2.2M4.2 15h2.2M23.6 15h2.2" ${T} stroke-width="1.4"/>`
  + `<path class="pl-h" d="M15 15V9" ${T} stroke-width="2.2"/><path class="pl-m" d="M15 15V6" ${T} stroke-width="1.5"/>`
  + '<circle cx="15" cy="15" r="1.4" fill="#ff6b57"/>';

// Parquet vu en perspective (lames qui se rapprochent vers le fond), étiré sur tout le sol.
function parquet() {
  let d = '';
  for (let i = -60; i <= 160; i += 11) d += `M${(50 + (i - 50) * 0.62).toFixed(1)} 0L${i} 100`;
  return `<path d="${d}" stroke="#d99a4e" stroke-opacity=".55" stroke-width="1" vector-effect="non-scaling-stroke" fill="none"/>`
    + '<path d="M0 34H100M0 71H100" stroke="#d99a4e" stroke-opacity=".3" stroke-width="1" vector-effect="non-scaling-stroke"/>';
}

// Tapis rond (ovale) au milieu du sol.
const TAPIS = '<ellipse cx="50" cy="50" rx="49" ry="48" fill="#ff8fb0"/>'
  + '<ellipse cx="50" cy="50" rx="42" ry="40" fill="none" stroke="#fff" stroke-width="2.2" stroke-dasharray="1 3.2" vector-effect="non-scaling-stroke"/>'
  + '<ellipse cx="50" cy="50" rx="33" ry="31" fill="#ffb7cb"/>'
  + '<ellipse cx="50" cy="50" rx="16" ry="15" fill="#ff8fb0"/>'
  + `<ellipse cx="50" cy="50" rx="49" ry="48" fill="none" stroke="${ENC}" stroke-opacity=".55" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`;

function decor() {
  // Le portrait accroché au mur : la tête du personnage de base (dessin de l'utilisateur), comme un portrait de famille.
  const portrait = h('div', { class: 'pl-portrait' });
  const tete = creerPerso({ tete: true, saut: false, toucher: false, vivant: false });
  portrait.append(tete.el);
  return {
    portrait: tete,
    els: [
      h('div', { class: 'pl-mur' },
        svg('0 0 60 42', FENETRE, 'pl-fenetre'),
        portrait,
        svg('0 0 30 30', HORLOGE, 'pl-horloge')),
      h('div', { class: 'pl-sol' },
        svg('0 0 100 100', parquet(), 'pl-parquet', 'none'),
        svg('0 0 100 100', TAPIS, 'pl-tapis', 'none')),
      svg('0 0 44 70', PLANTE, 'pl-plante'),
      svg('0 0 44 40', JEUX, 'pl-jeux'),
    ],
  };
}

/**
 * Crée la pièce. Options : classe (du conteneur), classeCase (de chaque joueur), now() (heure de l'hôte, ms),
 * reserve() (hauteur à garder libre en bas de la pièce, pour des boutons posés dessus),
 * interactif (ce téléphone est un joueur : toucher le sol / un personnage), onGo(x, y), onHop(pid).
 * Renvoie { el, maj({ joueurs, balade, sauts }), destroy() } ; joueurs = [{ pid, perso, off, moi, cle, libelle, bulle }] :
 * perso = réglages reçus, off = déconnecté, moi = ce téléphone, libelle() = éléments de l'étiquette (refaits seulement
 * quand cle change) ; bulle = { cle, el() } : bulle de pensée au-dessus de sa tête (le jeu qu'il demande), ou null ; balade = { pid: ordre } (dernier « va là » de chaque joueur) ; sauts = { pid: nombre de sauts }.
 */
export function creerPlace({ classe = '', classeCase = '', now = () => Date.now(), interactif = false, onGo = null, onHop = null, reserve = null } = {}) {
  const lite = () => document.documentElement.classList.contains('lite');
  const calme = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = decor();
  const joueurs = h('div', { class: 'pl-joueurs' });
  const el = h('div', { class: ('pl ' + classe).trim() + (interactif ? ' pl-touche' : '') }, ...scene.els, joueurs);
  const cases = new Map(); // pid → case (voir nouvelle())
  let ordres = {};
  let premier = true, fini = false, vu = false, raf = 0, dernier = 0, visible = true, regardT = 0;
  let monOrdre = null; // mon dernier « va là », montré tout de suite (sans attendre l'hôte)
  let heure = -1; // minute affichée par l'horloge
  const attendus = new Map(); // pid → [dates] : sauts déjà joués ici, dont on attend le retour de l'hôte
  const dims = { w: 0, h: 0, x0: 0, x1: 0, y0: 0, y1: 0, t: 0 };

  // Taille de la pièce et zone où marchent les pieds (le mur en haut, la place des étiquettes en bas).
  function mesurer() {
    const w = el.clientWidth, hh = el.clientHeight;
    const sol = el.querySelector('.pl-sol');
    const premierePerso = joueurs.querySelector('.pl-corps');
    const t = premierePerso ? premierePerso.offsetHeight : hh * 0.35;
    const nom = joueurs.querySelector('.pl-nom');
    const bas = (nom ? nom.offsetHeight : 18) + 6 + (reserve ? reserve() : 0);
    dims.w = w; dims.h = hh; dims.t = t;
    dims.x0 = t * 0.24 + 4; dims.x1 = Math.max(dims.x0 + 1, w - t * 0.24 - 4);
    dims.y0 = (sol ? sol.offsetTop : hh * 0.3) + 4; dims.y1 = Math.max(dims.y0 + 1, hh - bas);
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => mesurer()) : null;
  if (ro) ro.observe(el); else addEventListener('resize', mesurer);
  const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver((l) => {
    const v = l.some((x) => x.isIntersecting);
    if (v && !visible) for (const c of cases.values()) c.recale = true; // revenu à l'écran : chacun reprend sa place
    visible = v;
    if (visible) relancer();
  }) : null;
  if (io) io.observe(el);

  function nouvelle(j) {
    const perso = creerPerso({ perso: j.perso, vivant: !lite(), toucher: false, ombre: true });
    const nom = h('div', { class: 'pl-nom' });
    const chute = h('div', { class: 'pl-chute' }, perso.el, h('span', { class: 'pl-z', 'aria-hidden': 'true' }, 'z', h('i', null, 'z')));
    const corps = h('div', { class: 'pl-corps' }, chute);
    const c = {
      pid: j.pid, perso, nom, corps, el: h('div', { class: ('pl-j ' + classeCase).trim(), 'data-pid': j.pid }, corps, nom),
      habit: clePerso(j.perso), cle: null, bulle: null, bulleEl: null, off: false, pos: null, px: 0, py: 0, vx: 0, ecrit: '', z: -1,
      pas: 0, penche: 0, regard: '', regardJusqua: 0, sauts: undefined, recale: true,
    };
    return c;
  }

  function maj({ joueurs: liste = [], balade = {}, sauts = {} } = {}) {
    ordres = balade || {};
    if (monOrdre) { // l'hôte a mon ordre (ou il s'est perdu) : on suit l'hôte
      const o = Object.values(liste).find((j) => j.moi);
      const r = o && ordres[o.pid];
      if ((r && Math.abs(r.x - monOrdre.x) < 1e-3 && Math.abs(r.y - monOrdre.y) < 1e-3) || now() - monOrdre.t > 3000) monOrdre = null;
    }
    const vus = new Set();
    const nouveaux = [];
    let ordre = 0;
    for (const j of liste) {
      vus.add(j.pid);
      let c = cases.get(j.pid);
      if (!c) {
        c = nouvelle(j);
        cases.set(j.pid, c);
        joueurs.append(c.el);
        nouveaux.push(c);
      } else {
        const habit = clePerso(j.perso);
        if (habit !== c.habit) { c.habit = habit; c.perso.habiller(j.perso); }
      }
      if (j.cle !== c.cle) { c.cle = j.cle; c.nom.replaceChildren(...(j.libelle ? j.libelle() : [])); }
      const bk = j.bulle ? j.bulle.cle : null;
      if (bk !== c.bulle) {
        c.bulle = bk;
        if (c.bulleEl) c.bulleEl.remove();
        c.bulleEl = bk === null ? null : h('div', { class: 'pl-bulle' }, j.bulle.el());
        if (c.bulleEl) c.el.append(c.bulleEl);
      }
      if (!!j.off !== c.off) { c.off = !!j.off; c.el.classList.toggle('off', c.off); c.perso.dormir(c.off); }
      c.moi = !!j.moi;
      c.el.classList.toggle('moi', c.moi);
      c.rang = ordre++;
      // Sauts demandés par les joueurs (toucher un personnage) : ceux déjà joués ici ne sont pas rejoués.
      const n = +sauts[j.pid] || 0;
      if (c.sauts !== undefined && n > c.sauts && !c.off) {
        const deja = (attendus.get(j.pid) || []).filter((t) => now() - t < 2500);
        if (deja.length) { deja.shift(); attendus.set(j.pid, deja); } else c.perso.sauter();
      }
      c.sauts = n;
    }
    for (const [pid, c] of cases) if (!vus.has(pid)) { c.perso.destroy(); c.el.remove(); cases.delete(pid); }
    el.dataset.n = String(cases.size);
    mesurer();
    if (!premier && nouveaux.length) arrivee(nouveaux);
    premier = false;
    relancer();
  }

  // Un nouveau venu : il tombe du ciel à sa place et saute ; les autres le regardent un moment.
  function arrivee(nouveaux) {
    if (calme) return;
    for (const c of nouveaux) {
      c.el.classList.add('arrive');
      setTimeout(() => { c.el.classList.remove('arrive'); c.perso.sauter(); }, 420);
    }
    const cible = nouveaux[nouveaux.length - 1];
    for (const c of cases.values()) if (!nouveaux.includes(c)) { c.regarde = cible; c.regardJusqua = performance.now() + 1800; }
  }

  // Où doit être ce personnage maintenant (repère de la place) ?
  function cible(c, t) {
    const o = c.moi && monOrdre ? monOrdre : ordres[c.pid];
    if (calme) return o ? { x: o.x, y: o.y } : placeFixe(c.pid);
    if (c.off && c.pos) return c.pos; // il dort là où il est
    return positionBalade(c.pid, o, t);
  }

  function image(ms) {
    raf = 0;
    if (fini) return;
    if (!el.isConnected) { if (vu) return destroy(); raf = requestAnimationFrame(image); return; }
    vu = true;
    if (!visible) return;
    const leger = lite();
    if (leger && dernier && ms - dernier < 30) { raf = requestAnimationFrame(image); return; } // télé, vieux téléphone : 30 images/s suffisent pour se promener
    const dt = dernier ? Math.min(0.1, (ms - dernier) / 1000) : 1 / 60;
    dernier = ms;
    if (!dims.w) mesurer();
    const t = now() / 1000;
    const minute = Math.floor(Date.now() / 60000);
    if (minute !== heure) { heure = minute; regler(); }
    for (const c of cases.values()) {
      const but = cible(c, t);
      if (!c.pos || c.recale || calme) { c.pos = { x: but.x, y: but.y }; c.recale = false; c.vx = 0; }
      else { // l'écran suit la balade, sans téléporter personne (au plus RATTRAPE unités/s)
        const d = distance(c.pos, but), max = RATTRAPE * dt;
        if (d <= max) { c.pos.x = but.x; c.pos.y = but.y; } else { const k = max / d; c.pos.x += (but.x - c.pos.x) * k; c.pos.y += (but.y - c.pos.y) * k; }
      }
      const px = dims.x0 + c.pos.x * (dims.x1 - dims.x0), py = dims.y0 + c.pos.y * (dims.y1 - dims.y0);
      const vxi = dt > 0 ? (px - c.px) / dt : 0, vyi = dt > 0 ? (py - c.py) / dt : 0;
      c.vx += (vxi - c.vx) * Math.min(1, dt * 10);
      c.vy = (c.vy || 0) + (vyi - (c.vy || 0)) * Math.min(1, dt * 10);
      c.px = px; c.py = py;
      // Marche : cadence des pas selon la vitesse (en tailles de personnage par seconde).
      const v = Math.hypot(c.vx, c.vy * 1.6) / Math.max(20, dims.t);
      const marche = v > 0.06 && !c.off;
      c.marche = marche;
      if (!leger) c.perso.marcher(marche ? Math.min(3.6, 1.5 + v * 2.4) : 0, c.vx);
      c.pas = marche ? c.pas + dt * Math.min(3.6, 1.5 + v * 2.4) * Math.PI : 0;
      c.penche += ((marche ? Math.max(-7, Math.min(7, c.vx / Math.max(20, dims.t) * 9)) : 0) - c.penche) * Math.min(1, dt * 6);
      // Regard : là où il va ; sinon un nouveau venu, ou un voisin tout proche ; sinon il regarde seul.
      let r = null;
      if (marche) r = [Math.sign(c.vx) * 0.85, 0.1];
      else if (c.regarde && ms < c.regardJusqua && cases.has(c.regarde.pid)) r = vers(c, c.regarde);
      else if (!c.off) {
        if (!c.voisinT || ms > c.voisinT) { c.voisin = voisin(c); c.voisinT = ms + 700; }
        if (c.voisin) r = vers(c, c.voisin);
      }
      const rk = c.off ? 'off' : r ? r[0].toFixed(1) + ',' + r[1].toFixed(1) : '';
      if (rk !== c.regard) { c.regard = rk; if (!c.off) c.perso.regarder(r ? r[0] : null, r ? r[1] : 0); }
      // Dessin : place (profondeur = un peu plus petit au fond), rebond (mode allégé) et penché.
      const s = 0.8 + 0.2 * c.pos.y;
      const pos = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0) scale(${s.toFixed(3)})`;
      if (pos !== c.ecrit) { c.ecrit = pos; c.el.style.transform = pos; }
      const bond = leger && marche ? Math.abs(Math.sin(c.pas)) * dims.t * 0.04 : 0;
      const corps = `translate(-50%,${(-bond).toFixed(1)}px) rotate(${c.penche.toFixed(1)}deg)`;
      if (corps !== c.ecritCorps) { c.ecritCorps = corps; c.corps.style.transform = corps; }
    }
    // Qui passe devant qui : écrit seulement quand deux personnages se croisent (pas à chaque pas).
    [...cases.values()].sort((a, b) => (a.pos.y - b.pos.y) || ((a.rang || 0) - (b.rang || 0))).forEach((c, z) => { if (z !== c.z) { c.z = z; c.el.style.zIndex = String(z + 10); } });
    raf = requestAnimationFrame(image);
  }

  // L'horloge du mur donne l'heure du téléphone (ou de la télé).
  function regler() {
    const d = new Date();
    const m = d.getMinutes(), hh = (d.getHours() % 12) + m / 60;
    const a = el.querySelector('.pl-h'), b = el.querySelector('.pl-m');
    if (a) a.setAttribute('transform', `rotate(${(hh * 30).toFixed(1)} 15 15)`);
    if (b) b.setAttribute('transform', `rotate(${m * 6} 15 15)`);
  }

  // Direction (de -1 à 1) de c vers un autre personnage, à l'écran.
  function vers(c, o) {
    const dx = o.px - c.px, dy = (o.py - dims.t * 0.6) - (c.py - dims.t * 0.6);
    const d = Math.hypot(dx, dy) || 1;
    return [dx / d * 0.9, Math.max(-0.5, Math.min(0.6, dy / d * 0.7))];
  }
  // Le personnage le plus proche (s'il est assez près) : quand il s'arrête à côté, ils se regardent.
  function voisin(c) {
    let best = null, bd = 0.22;
    for (const o of cases.values()) {
      if (o === c || o.off || !o.pos) continue;
      const d = distance(c.pos, o.pos);
      if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  function relancer() {
    if (!fini && !raf && visible) { dernier = 0; raf = requestAnimationFrame(image); }
  }

  // ---------- Toucher (téléphone d'un joueur) ----------
  function surClic(e) {
    if (e.target.closest('button')) return; // bulle d'un joueur (le jeu qu'il demande)
    const j = e.target.closest('.pl-j');
    if (j) {
      const c = cases.get(j.dataset.pid);
      if (!c || c.off) return;
      const liste = (attendus.get(c.pid) || []).filter((t) => now() - t < 2500);
      if (liste.length && now() - liste[liste.length - 1] < 300) return; // l'hôte refuse aussi (trop vite)
      liste.push(now()); attendus.set(c.pid, liste);
      c.perso.sauter();
      if (onHop) onHop(c.pid);
      return;
    }
    const moi = [...cases.values()].find((c) => c.moi);
    if (!moi || moi.off || !dims.w) return;
    const r = el.getBoundingClientRect();
    const k = r.width / (el.offsetWidth || r.width); // la page peut être zoomée
    const x = ((e.clientX - r.left) / k - dims.x0) / (dims.x1 - dims.x0);
    const y = ((e.clientY - r.top) / k - dims.y0) / (dims.y1 - dims.y0);
    const bx = Math.min(1, Math.max(0, x)), by = Math.min(1, Math.max(0, y));
    if (monOrdre && now() - monOrdre.t < 250) return; // l'hôte refuse aussi (trop vite)
    monOrdre = { x: bx, y: by, fx: moi.pos ? moi.pos.x : 0.5, fy: moi.pos ? moi.pos.y : 0.5, t: now() };
    // Petit rond là où le doigt a touché.
    const rond = h('span', { class: 'pl-rond', style: { left: (dims.x0 + bx * (dims.x1 - dims.x0)).toFixed(1) + 'px', top: (dims.y0 + by * (dims.y1 - dims.y0)).toFixed(1) + 'px' } });
    el.append(rond);
    setTimeout(() => rond.remove(), 700);
    if (onGo) onGo(bx, by);
  }
  if (interactif) el.addEventListener('click', surClic);
  // Pour les tests : où chacun est affiché (repère de la place) et à quelle heure (heure de l'hôte, ms).
  el.__place = {
    positions: () => ({
      t: now(),
      pos: Object.fromEntries([...cases.values()].map((c) => [c.pid, c.pos ? { x: c.pos.x, y: c.pos.y, marche: !!c.marche, dort: c.off } : null])),
    }),
  };

  function destroy() {
    if (fini) return;
    fini = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    clearTimeout(regardT);
    if (ro) ro.disconnect(); else removeEventListener('resize', mesurer);
    if (io) io.disconnect();
    for (const c of cases.values()) c.perso.destroy();
    cases.clear();
    scene.portrait.destroy();
  }

  return { el, maj, destroy };
}
