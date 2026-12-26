// Wordle et Morpion & Puissance 4 au style de l'accueil : morceaux partagés par les téléphones et la télé (js/online/mots.js) et par un
// seul téléphone (js/games/motmystere.js, js/games/morpion.js). Tout est gardé d'une mise à jour à l'autre : seul ce qui est nouveau bouge.
import { h, setText } from './ui.js';
import { normWord } from './bonmot-core.js';
import { figures, remplir } from './partie.js';
import { X_SVG, O_SVG } from './morpion-vue.js';

const dire = (e, t) => { if (e.dataset.t !== t) { e.dataset.t = t; setText(e, t); } };

// =====================================================================
// WORDLE
// =====================================================================
export const TRIES = 6;
export const PAS = 160; // d'une lettre à l'autre quand la ligne se retourne (ms)
const RANGS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'];
const VALEUR = { absent: 0, near: 1, good: 2 };
export const rang = (n) => (n === 1 ? '1er' : n + 'e');

/** La grille : 6 lignes de cases en papier. ecrire(ligne, lettres) ; montrer(ligne, mot, couleurs, animer) ; secouer(ligne). */
export function grilleMots(n) {
  const minuteurs = [];
  const lignes = Array.from({ length: TRIES }, () => {
    const cases = Array.from({ length: n }, (_, i) => h('div', { class: 'mm-cell', style: { '--k': i } }));
    return { cases, el: h('div', { class: 'mm-row' }, cases) };
  });
  const el = h('div', { class: 'mm-grid', style: { '--n': n } }, lignes.map((l) => l.el));
  return {
    el,
    ecrire(r, mot) {
      const l = lignes[r];
      if (l) l.cases.forEach((c, i) => { const x = (mot[i] || '').toUpperCase(); if (c.textContent !== x) c.textContent = x; c.classList.toggle('filled', !!x); });
    },
    montrer(r, mot, res, anim) {
      const l = lignes[r];
      if (!l) return;
      l.cases.forEach((c, i) => {
        c.textContent = mot[i].toUpperCase();
        c.classList.add('filled');
        if (anim) minuteurs.push(setTimeout(() => c.classList.add('flip', res[i]), i * PAS)); else c.classList.add(res[i]);
      });
      if (anim && res.every((x) => x === 'good')) minuteurs.push(setTimeout(() => l.el.classList.add('gagne'), n * PAS + 220));
    },
    secouer(r) { const l = lignes[r]; if (l) { l.el.classList.remove('shake'); void l.el.offsetWidth; l.el.classList.add('shake'); } },
    destroy() { minuteurs.forEach(clearTimeout); },
  };
}

/** Les touches de papier, qui prennent la couleur trouvée. peindre([{ w, res }]) ; pret(oui) : le mot est complet. stop() : clavier de l'ordinateur. */
export function clavierMots({ lettre, ok, efface }) {
  const t = {};
  const bOk = h('button', { class: 'kb-key wide ok', onclick: ok }, 'OK');
  const el = h('div', { class: 'kb pd-kb mm-kb', role: 'group', 'aria-label': 'Lettres' }, RANGS.map((r, i) => h('div', { class: 'kb-row' },
    i === 2 ? bOk : null, [...r].map((k) => (t[k] = h('button', { class: 'kb-key', onclick: () => lettre(k) }, k))),
    i === 2 ? h('button', { class: 'kb-key wide', 'aria-label': 'Effacer', onclick: efface }, '⌫') : null)));
  const surTouche = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName || '')) return;
    if (e.key === 'Enter') { e.preventDefault(); ok(); } else if (e.key === 'Backspace') efface();
    else { const k = normWord(e.key || '').toUpperCase(); if (k.length === 1 && t[k]) lettre(k); }
  };
  document.addEventListener('keydown', surTouche);
  return {
    el,
    peindre(essais) {
      const st = {};
      for (const e of essais) [...e.w].forEach((c, i) => { const K = c.toUpperCase(); if (!st[K] || VALEUR[e.res[i]] > VALEUR[st[K]]) st[K] = e.res[i]; });
      for (const K of Object.keys(t)) t[K].className = 'kb-key' + (st[K] ? ' ' + st[K] : '');
    },
    pret(oui) { bOk.classList.toggle('pret', oui); },
    stop() { document.removeEventListener('keydown', surTouche); },
  };
}

/**
 * La course : chaque joueur, sa tête et sa petite grille en couleurs (jamais de lettres). `debout` : la télé (personnages debout
 * jusqu'à 4 joueurs). maj(room, [{ pid, res, done }], n, nom)
 */
export function courseMots({ debout = false } = {}) {
  const el = h('div', { class: 'mm-course' }), vus = new Map();
  let figs = null, enPied = null, taille = 0;
  return {
    el,
    maj(room, liste, n, nom) {
      const pied = debout && liste.length <= 4;
      if (pied !== enPied || n !== taille) {
        if (figs) figs.destroy();
        figs = figures({ tete: !pied }); enPied = pied; taille = n; vus.clear(); el.replaceChildren();
      }
      el.dataset.n = liste.length <= 4 ? 'peu' : liste.length <= 8 ? 'moyen' : 'plein';
      el.style.setProperty('--col', liste.length <= 4 ? liste.length : Math.ceil(liste.length / 2));
      const ids = new Set(liste.map((o) => o.pid));
      for (const [pid, c] of vus) if (!ids.has(pid)) { c.el.remove(); vus.delete(pid); }
      for (const o of liste) {
        const p = room.players.find((x) => x.pid === o.pid);
        if (!p) continue;
        let c = vus.get(o.pid);
        if (!c) {
          c = { n: -1, fait: undefined, cases: Array.from({ length: TRIES * n }, () => h('i')), nom: h('b'), rang: h('em', { class: 'sus-tampon bon' }) };
          c.el = h('div', { class: 'mm-adv', 'data-pid': o.pid }, figs.fig(p), c.nom, h('div', { class: 'mm-mini', style: { '--n': n } }, c.cases), c.rang);
          vus.set(o.pid, c); el.append(c.el);
        } else figs.fig(p);
        dire(c.nom, nom(o.pid));
        if (c.n !== o.res.length) {
          c.cases.forEach((x, i) => { const l = o.res[Math.floor(i / n)]; x.className = l ? l[i % n] + (c.n >= 0 && Math.floor(i / n) >= c.n ? ' neuf' : '') : ''; });
          c.n = o.res.length;
        }
        const fait = !o.done ? '' : o.done.ok ? 'ok' : 'non';
        if (fait !== c.fait) {
          const perso = figs.perso(o.pid);
          if (c.fait === '' && perso) { if (fait === 'ok') perso.sauter(); else if (fait === 'non') perso.triste(); }
          c.fait = fait; c.el.dataset.etat = fait;
          c.rang.textContent = fait === 'ok' ? rang(o.done.rank) : '';
        }
      }
    },
    destroy() { if (figs) figs.destroy(); },
  };
}

/** Le mot, lettre par lettre sur ses cases vertes. */
export const motEnCases = (mot) => h('div', { class: 'mm-mot', style: { '--n': mot.length }, role: 'img', 'aria-label': mot }, [...mot.toUpperCase()].map((c, i) => h('span', { class: 'mm-cell good', style: { '--k': i } }, c)));

/** La fin d'un mot : qui l'a trouvé (personnage debout), le mot. { el, set(cle, { p, etat, titre, sous, mot }), destroy() } */
export function finMots() {
  const el = h('div', { class: 'mm-fin' });
  let figs = null, retour = 0;
  const vider = () => { clearTimeout(retour); if (figs) figs.destroy(); figs = null; };
  return {
    el,
    set(cle, q) {
      el.hidden = !cle;
      if ((el.dataset.k || '') === (cle || '')) return;
      vider();
      remplir(el, cle || '', () => {
        if (!cle) return null;
        const { p, etat, titre, sous, mot } = q();
        if (p) figs = figures();
        const f = p ? figs.fig(p) : null;
        if (f) retour = setTimeout(() => { const x = figs && figs.perso(p.pid); if (x) { if (etat === 'non') x.triste(); else x.sauter(); } }, 350);
        return [f, h('div', { class: 'mm-dit', 'aria-live': 'polite' }, h('h2', null, titre), sous ? h('p', null, sous) : null), mot ? motEnCases(mot) : null];
      });
    },
    destroy: vider,
  };
}

/** L'écran de Wordle au téléphone : l'un sous l'autre ; écran couché : la grille à gauche, le reste à droite. */
export const ecranMots = ({ haut, course, grille, info, clavier, fin, dock }) => h('div', { class: 'mm' }, h('div', { class: 'mm-place' }, grille), h('div', { class: 'mm-d' }, haut, course, info, clavier, fin, dock));

// =====================================================================
// MORPION & PUISSANCE 4
// =====================================================================
/**
 * Le duel : les deux joueurs face à face (personnage, signe, points, ce qui se passe), le plateau entre eux, ceux qui attendent.
 * maj(k, { p, nom, points, signe: 'x' | 'o' | 'r' | 'j', actif, dit, etat: '' | 'ok' | 'non', cle }) : k = 0 à gauche, 1 à droite.
 */
export function duel() {
  const cotes = [0, 1].map((k) => {
    const c = { place: h('div', { class: 'mo-place' }), signe: h('i', { class: 'mo-signe', 'aria-hidden': 'true' }), nom: h('b', { class: 'mo-nom' }), pts: h('span', { class: 'mo-pts' }), dit: h('p', { class: 'mo-dit', 'aria-live': 'polite' }), figs: null, cle: null, etat: '', n: null, s: '', retour: 0 };
    c.el = h('div', { class: 'mo-j', 'data-k': k }, c.place, h('div', { class: 'mo-qui' }, h('span', { class: 'mo-ligne' }, c.signe, c.pts), c.nom, c.dit));
    return c;
  });
  const plateau = h('div', { class: 'mo-plateau' }), bas = h('div', { class: 'mo-bas' }), dock = h('div', { class: 'host-dock' });
  const attente = figures({ tete: true });
  return {
    el: h('div', { class: 'mo' }, cotes[0].el, cotes[1].el, plateau, bas, dock), plateau, dock,
    maj(k, v) {
      const c = cotes[k];
      if (c.cle !== v.cle) { // un nouveau venu : son personnage arrive en sautant
        c.cle = v.cle; c.etat = ''; c.n = null; clearTimeout(c.retour);
        if (c.figs) c.figs.destroy();
        c.figs = figures();
        c.place.replaceChildren(c.figs.fig(v.p));
      } else c.figs.fig(v.p);
      if (c.s !== v.signe) { c.s = v.signe; c.signe.dataset.s = v.signe; c.signe.innerHTML = v.signe === 'x' ? X_SVG : v.signe === 'o' ? O_SVG : ''; }
      dire(c.nom, v.nom); dire(c.dit, v.dit || '');
      if (c.n !== v.points) {
        c.pts.textContent = String(v.points); c.pts.title = v.points > 1 ? 'points' : 'point';
        c.pts.classList.remove('monte'); if (c.n !== null && v.points > c.n) { void c.pts.offsetWidth; c.pts.classList.add('monte'); }
        c.n = v.points;
      }
      c.el.classList.toggle('actif', !!v.actif);
      c.el.dataset.etat = v.etat || '';
      const p = c.figs.perso(v.p.pid);
      if (c.etat !== (v.etat || '')) {
        c.etat = v.etat || ''; clearTimeout(c.retour);
        if (c.etat === 'ok') { p.sauter(); c.retour = setTimeout(() => p.sauter(), 750); } else if (c.etat === 'non') p.triste();
      } else if (!c.etat) p.regarder(k ? -0.9 : 0.9, 0.35); // il regarde le plateau
    },
    /** Ceux qui attendent leur tour : leurs têtes, dans l'ordre. */
    file(joueurs, nom) {
      remplir(bas, joueurs.map((p) => p.pid + nom(p.pid)).join(), () => (joueurs.length ? [h('small', null, 'Ensuite'), ...joueurs.map((p) => h('span', { class: 'mo-suiv' }, attente.fig(p), h('b', null, nom(p.pid))))] : null));
    },
    bas,
    perso: (k) => (cotes[k].figs ? cotes[k].figs.perso(cotes[k].cle) : null),
    /** Un élément du jeu sous le nom d'un joueur (Bataille navale : ce qui reste de sa flotte). */
    sousNom(k, e) { cotes[k].nom.after(e); },
    destroy() { cotes.forEach((c) => { clearTimeout(c.retour); if (c.figs) c.figs.destroy(); }); attente.destroy(); },
  };
}
