// Intérieur des parties au style de l'accueil (`.jn`, « Dans la partie » de css/jeux.css) : morceaux partagés par le Quiz (et
// les autres jeux de rapidité) et Undercover, en ligne, à la télé et sur un seul téléphone.
import { h, setText } from './ui.js';
import { creerPerso, clePerso } from './perso.js';

/** Le monde d'une partie : couleur du mode ('ici' corail, 'online' menthe, 'tv' jaune), encre et cartes blanches. */
export const monde = (mode, ...enfants) => h('div', { class: 'jn', 'data-m': mode }, ...enfants);
export const modeDe = (room) => (room && room.tvHost ? 'tv' : 'online');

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
