// Intérieur des parties au style de l'accueil (`.jn`, « Dans la partie » de css/jeux.css) : morceaux partagés par le Quiz (et
// les autres jeux de rapidité) et Undercover, en ligne, à la télé et sur un seul téléphone.
import { h, setText } from './ui.js';
import { creerPerso, clePerso } from './perso.js';

/** Le monde d'une partie : couleur du mode ('ici' corail, 'online' menthe, 'tv' jaune), encre et cartes blanches. */
export const monde = (mode, ...enfants) => h('div', { class: 'jn', 'data-m': mode }, ...enfants);
export const modeDe = (room) => (room && room.tvHost ? 'tv' : room && room.local ? 'ici' : 'online');

/** Remplit une zone seulement quand son contenu change (`cle`) : rien n'est recréé quand un autre joueur répond. */
export function remplir(zone, cle, faire) {
  if (zone.dataset.k === cle) return;
  zone.dataset.k = cle;
  zone.replaceChildren(...[faire()].flat().filter(Boolean));
}
export const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
/** « de Bob », « d'Alice ». */
export const de = (N) => (/^[aeiouyhàâäéèêëîïôöûüœ]/i.test(N) ? 'd\'' : 'de ') + N;
/** « Alice, Bob et Chloé » */
export const liste = (noms) => (noms.length > 1 ? noms.slice(0, -1).join(', ') + ' et ' + noms[noms.length - 1] : noms[0] || '');

const lite = () => document.documentElement.classList.contains('lite');

/**
 * Personnages des joueurs, un par pid, gardés d'une mise à jour à l'autre : fig(p) → élément. `tete` : petites têtes immobiles
 * qui ne bougent que pour réagir (classement) ; sinon le personnage debout, vivant.
 */
export function figures({ tete = false } = {}) {
  const tous = new Map();
  return {
    fig(p) {
      const habit = clePerso(p.perso);
      let f = tous.get(p.pid);
      if (!f) {
        const perso = creerPerso({ perso: p.perso, tete, saut: false, toucher: false, vivant: !lite(), repos: tete, images: 30 });
        f = { habit, perso, dort: false, el: h('span', { class: tete ? 'jn-tete' : 'jn-perso', 'aria-hidden': 'true' }, perso.el) };
        tous.set(p.pid, f);
      } else if (f.habit !== habit) { f.habit = habit; f.perso.habiller(p.perso); }
      if (f.dort !== (p.on === false)) { f.dort = p.on === false; f.perso.dormir(f.dort); }
      return f.el;
    },
    perso: (pid) => (tous.get(pid) || {}).perso,
    destroy() { for (const f of tous.values()) f.perso.destroy(); tous.clear(); },
  };
}

/** Qui a déjà répondu : les têtes de tous, pâles, qui se relèvent une par une. { el, set(room, faits), destroy() } */
export function rangTetes() {
  const figs = figures({ tete: true });
  const el = h('div', { class: 'jn-rang' });
  const vus = new Map();
  return {
    el,
    set(room, faits) {
      const la = room.players.filter((p) => p.on), ids = new Set(la.map((p) => p.pid));
      for (const [pid, e] of vus) if (!ids.has(pid)) { e.remove(); vus.delete(pid); }
      for (const p of la) {
        const f = figs.fig(p);
        if (!vus.has(p.pid)) { vus.set(p.pid, f); el.insertBefore(f, el.querySelector('.status-line')); }
        f.title = p.name;
        f.classList.toggle('fait', faits.includes(p.pid));
      }
    },
    destroy: figs.destroy,
  };
}

/**
 * L'enveloppe du mot secret : fermée, on la touche, le rabat s'ouvre et la carte en sort ; on la retouche, elle se referme.
 * Le mot n'est dans la page que pendant qu'elle est ouverte. { el, set({ mot, sans }) , ferme() }
 */
export function enveloppe({ invite = 'Touche pour voir ton mot', surOuverture = null } = {}) {
  let quoi = {}, ouverte = false, vide = 0;
  const carte = h('span', { class: 'env-carte' });
  const texte = h('span', { class: 'env-invite' }, h('b', null, invite), h('small', null, 'Cache ton écran !'));
  const el = h('button', { class: 'env', 'aria-expanded': 'false', onclick: () => basculer(!ouverte) },
    h('span', { class: 'env-dos' }), carte, h('span', { class: 'env-devant' }, texte), h('span', { class: 'env-rabat' }), h('span', { class: 'env-sceau' }, '🔒'));
  function peindre() {
    carte.replaceChildren(...(!ouverte ? [] : quoi.mot
      ? [h('small', null, 'Ton mot secret'), h('b', { class: 'reveal-word', style: { '--l': Math.max(8, quoi.mot.length) } }, quoi.mot)]
      : [h('b', null, 'Tu n\'as pas de mot !'), h('small', null, quoi.sans || '')]));
  }
  function basculer(oui) {
    ouverte = oui;
    clearTimeout(vide);
    el.classList.toggle('ouverte', oui);
    el.setAttribute('aria-expanded', String(oui));
    setText(texte.firstChild, oui ? 'Touche pour cacher' : invite);
    if (oui) peindre(); else vide = setTimeout(peindre, 260); // le mot s'efface une fois la carte rentrée
    if (surOuverture) surOuverture(oui);
  }
  return {
    el,
    set(q) { if (q.mot === quoi.mot && q.sans === quoi.sans) return; quoi = q; if (ouverte) peindre(); },
    ferme() { ouverte = false; clearTimeout(vide); el.classList.remove('ouverte'); el.setAttribute('aria-expanded', 'false'); setText(texte.firstChild, invite); carte.replaceChildren(); },
  };
}

/**
 * La rangée de suspects : tous les joueurs debout contre le mur, leur nom sur une plaque. Sert à l'ordre de parole, au vote
 * (on touche celui qu'on soupçonne) et à la révélation (tampons). Tout est gardé d'une mise à jour à l'autre.
 * maj([{ p, num, dessous, tampon, bon, cls }], surTouche | null) ; p = joueur de room.players.
 */
export function suspects() {
  const figs = figures();
  const el = h('div', { class: 'sus' });
  const cases = new Map();
  return {
    el,
    perso: figs.perso,
    maj(liste, surTouche = null) {
      el.dataset.n = liste.length;
      const n = liste.length;
      el.style.setProperty('--col', n <= 4 ? n : n <= 6 ? 3 : 4); // téléphone : jamais plus de 4 par rangée (les noms restent lisibles)
      el.style.setProperty('--col-l', n <= 5 ? n : Math.ceil(n / (n > 10 ? 3 : 2)));
      el.style.setProperty('--col-tv', n <= 8 ? n : Math.ceil(n / 2));
      const ids = new Set(liste.map((x) => x.p.pid));
      for (const [pid, c] of cases) if (!ids.has(pid)) { c.el.remove(); cases.delete(pid); }
      let avant = null;
      for (const x of liste) {
        let c = cases.get(x.p.pid);
        if (!c) {
          c = { num: h('i', { class: 'sus-num' }), nom: h('b', { class: 'sus-nom' }), dessous: h('small', { class: 'sus-dessous' }), tampon: h('em', { class: 'sus-tampon' }) };
          c.el = h('button', { class: 'sus-j', 'data-pid': x.p.pid, onclick: () => c.touche && c.touche(x.p.pid) }, c.num, figs.fig(x.p), c.nom, c.dessous, c.tampon);
          cases.set(x.p.pid, c);
        } else figs.fig(x.p);
        c.touche = x.fixe ? null : surTouche;
        c.el.disabled = !c.touche;
        c.el.className = 'sus-j ' + (x.cls || '');
        c.el.setAttribute('aria-pressed', String(/\bvise\b/.test(x.cls || '')));
        c.num.textContent = x.num || '';
        if (c.nom.textContent !== x.p.name) c.nom.textContent = x.p.name;
        c.dessous.textContent = x.dessous || '';
        c.tampon.textContent = x.tampon || '';
        c.tampon.classList.toggle('bon', !!x.bon);
        // Bon ordre sans déplacer ceux qui y sont déjà.
        const ici = avant ? avant.nextSibling : el.firstChild;
        if (ici !== c.el) el.insertBefore(c.el, ici);
        avant = c.el;
      }
    },
    destroy: figs.destroy,
  };
}

/** Les deux mots de la manche, côte à côte. */
export const deuxMots = (civ, imp) => h('div', { class: 'jn-mots' },
  h('div', null, h('small', null, 'Mot des civils'), h('b', null, civ)),
  h('div', { class: 'imp' }, h('small', null, 'Mot de l\'imposteur'), h('b', null, imp)));

/** Personnage d'un joueur quand on se passe un seul téléphone : une saucisse d'une couleur à lui (pas de réglages en Local). */
const COULEURS_LOCAL = ['vert', 'rouge', 'ciel', 'jaune', 'violet', 'orange', 'rose', 'bleu'];
export const persoLocal = (i) => ({ couleur: COULEURS_LOCAL[i % COULEURS_LOCAL.length] });

/** Barre du temps qui se vide, secondes en gros à côté. { el, set(fin, durée en ms), stop() } */
export function barreTemps(g) {
  const i = h('i'), sec = h('span', { class: 'timer-num' });
  const el = h('div', { class: 'jn-temps' }, h('span', { class: 'jn-jauge' }, i), sec);
  let fin = 0, total = 1;
  const peindre = () => {
    const reste = fin ? Math.max(0, fin - g.now()) : 0;
    i.style.transform = `scaleX(${Math.min(1, reste / total)})`;
    const s = Math.ceil(reste / 1000), t = s >= 100 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : String(s);
    if (sec.textContent !== t) sec.textContent = t;
    el.classList.toggle('low', !!fin && s <= 10);
  };
  const iv = setInterval(peindre, 250);
  return { el, set(f, ms) { fin = f || 0; total = ms || 1; el.hidden = !fin; peindre(); }, stop() { clearInterval(iv); } };
}

/**
 * La carte de rôle : face cachée, on la touche, elle se retourne ; on la retouche, elle se recache. Le rôle n'est dans la page que
 * pendant qu'elle est retournée. set({ role: { name, emoji, desc, colors }, plus }) ; `invite` : texte du dos.
 */
export function carteRole({ invite = 'Ton rôle secret', surOuverture = null } = {}) {
  let quoi = {}, ouverte = false;
  const el = h('button', { class: 'role', 'aria-expanded': 'false', onclick: () => basculer(!ouverte) });
  function peindre() {
    el.classList.toggle('ouverte', ouverte);
    el.setAttribute('aria-expanded', String(ouverte));
    const R = quoi.role;
    el.replaceChildren(...(ouverte && R
      ? [h('span', { class: 'role-rond', style: { background: R.colors[0] } }, R.emoji), h('span', { class: 'role-txt' }, h('b', null, R.name), h('span', null, R.desc), quoi.plus ? h('strong', null, quoi.plus) : null, h('small', null, 'Touche pour cacher'))]
      : [h('span', { class: 'role-rond' }, '🔒'), h('span', { class: 'role-txt' }, h('b', null, invite), h('small', null, 'Touche, mais cache ton écran !'))]));
  }
  function basculer(oui) {
    ouverte = oui;
    peindre();
    el.classList.remove('vire'); void el.offsetWidth; el.classList.add('vire');
    if (surOuverture) surOuverture(oui);
  }
  peindre();
  return {
    el,
    set(q) { const change = !quoi.role || quoi.role !== q.role || quoi.plus !== q.plus; quoi = q; if (change && ouverte) peindre(); },
    ferme() { ouverte = false; peindre(); },
  };
}

/**
 * Le village du Loup-garou : la nuit (lune, étoiles, tout le monde dort debout) ou le jour (soleil), les morts sont des tombes.
 * Même rangée que les suspects : on touche quelqu'un pour voter ou agir.
 * maj({ nuit, titre, sous, gens: [{ p, dort, mort, dessous, tampon, bon, cls, fixe }] }, surTouche | null)
 */
export function village() {
  const sus = suspects();
  const titre = h('h3'), sous = h('p');
  let dit = null;
  const el = h('div', { class: 'vil' }, h('div', { class: 'vil-ciel', 'aria-hidden': 'true' }, h('i', { class: 'vil-astre' }), ...Array.from({ length: 9 }, () => h('i', { class: 'vil-etoile' }))),
    h('div', { class: 'vil-dit', 'aria-live': 'polite' }, titre, sous), sus.el);
  return {
    el,
    perso: sus.perso,
    maj({ nuit, titre: t, sous: s = '', gens }, surTouche = null) {
      el.classList.toggle('nuit', !!nuit);
      if (dit !== t + '|' + s) {
        if (titre.dataset.t !== t) { titre.dataset.t = t; setText(titre, t); titre.classList.remove('arrive'); void titre.offsetWidth; titre.classList.add('arrive'); }
        setText(sous, s);
        dit = t + '|' + s;
      }
      sus.maj(gens.map((x) => ({ ...x, p: x.dort ? { ...x.p, on: false } : x.p, cls: (x.cls || '') + (x.mort ? ' mort' : '') })), surTouche);
    },
    destroy: sus.destroy,
  };
}
