// La bande : les joueurs d'un salon, chacun avec son personnage (js/perso.js). Chaque personnage est gardé d'une mise
// à jour à l'autre (son animation ne repart pas) ; seuls le prénom, la couleur et l'état changent. Un nouveau venu
// arrive en sautant et les autres tournent les yeux vers lui ; un joueur déconnecté s'endort.
// Utilisée par le salon en ligne (téléphone) et par la télé.
import { h } from './ui.js';
import { creerPerso, couleurPerso, nettoyerPerso } from './perso.js';

/**
 * classe : classe du conteneur ; classeCase : classe de chaque joueur.
 * Renvoie { el, maj(liste), destroy() } ; liste = [{ pid, perso, off, moi, cle, libelle }] dans l'ordre d'affichage :
 * perso = réglages reçus (nettoyés ici), off = déconnecté, moi = ce téléphone, libelle() = éléments sous le personnage
 * (refaits seulement quand cle change).
 */
export function creerBande({ classe = '', classeCase = '' } = {}) {
  const el = h('div', { class: ('pb ' + classe).trim() });
  const cases = new Map(); // pid → { el, perso, nom, couleur, cle, off }
  let premier = true;
  let regardT = 0;
  const lite = () => document.documentElement.classList.contains('lite');
  const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  function maj(liste) {
    const vus = new Set();
    const nouveaux = [];
    liste.forEach((j, i) => {
      vus.add(j.pid);
      const coul = nettoyerPerso(j.perso).couleur;
      let c = cases.get(j.pid);
      if (!c) {
        const perso = creerPerso({ couleur: couleurPerso(coul), vivant: !lite() });
        const nom = h('div', { class: 'pb-nom' });
        c = { el: h('div', { class: ('pb-case ' + classeCase).trim(), 'data-pid': j.pid }, h('div', { class: 'pb-perso' }, perso.el), nom), perso, nom, couleur: coul, cle: null, off: false };
        cases.set(j.pid, c);
        nouveaux.push(c);
      } else if (coul !== c.couleur) { c.couleur = coul; c.perso.couleur(couleurPerso(coul)); }
      if (j.cle !== c.cle) { c.cle = j.cle; c.nom.replaceChildren(...(j.libelle ? j.libelle() : [])); }
      if (!!j.off !== c.off) { c.off = !!j.off; c.el.classList.toggle('off', c.off); c.perso.dormir(c.off); }
      c.el.classList.toggle('moi', !!j.moi);
      if (el.children[i] !== c.el) el.insertBefore(c.el, el.children[i] || null);
    });
    for (const [pid, c] of cases) if (!vus.has(pid)) { c.perso.destroy(); c.el.remove(); cases.delete(pid); }
    el.dataset.n = String(cases.size);
    if (!premier && nouveaux.length) arrivee(nouveaux);
    premier = false;
  }

  // Un nouveau venu : il tombe à sa place et saute ; les autres le regardent un moment.
  function arrivee(nouveaux) {
    if (calme()) return;
    for (const c of nouveaux) {
      c.el.classList.add('arrive');
      setTimeout(() => { c.el.classList.remove('arrive'); c.perso.sauter(); }, 420);
    }
    requestAnimationFrame(() => {
      const cible = nouveaux[nouveaux.length - 1].el.getBoundingClientRect();
      if (!cible.width) return;
      const cx = cible.left + cible.width / 2, cy = cible.top + cible.height / 2;
      for (const c of cases.values()) {
        if (nouveaux.includes(c)) continue;
        const r = c.el.getBoundingClientRect();
        const dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        c.perso.regarder(dx / d, (dy / d) * 0.7);
      }
      clearTimeout(regardT);
      regardT = setTimeout(() => { for (const c of cases.values()) c.perso.regarder(null); }, 1800);
    });
  }

  return {
    el,
    maj,
    destroy() {
      clearTimeout(regardT);
      for (const c of cases.values()) c.perso.destroy();
      cases.clear();
    },
  };
}
