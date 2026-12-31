// Dans sa tête (la bulle de pensée) et Qui suis-je ? (les papiers collés sur le front) au style de l'accueil : morceaux partagés par
// les téléphones et la télé (js/online/soiree.js). Tout est gardé d'une mise à jour à l'autre.
import { h, setText } from './ui.js';
import { figures } from './partie.js';

const dire = (e, t) => { if (e.dataset.t !== t) { e.dataset.t = t; setText(e, t); } };

/**
 * Celui dont on devine les goûts, et tout ce qu'il a dans la tête : une grande bulle de pensée au-dessus de lui (`lieu` : la liste).
 * maj({ cle, p, theme, titre, sous, etat: '' | 'ok' | 'non', tampon })
 */
export function pensee() {
  const lieu = h('div', { class: 'tet-lieu' }), theme = h('h3'), place = h('div', { class: 'tet-place' }), titre = h('h2'), sous = h('p'), tampon = h('em', { class: 'sus-tampon' });
  const bulle = h('div', { class: 'tet-bulle' }, theme, lieu);
  const qui = h('div', { class: 'tet-qui' }, place, h('div', { class: 'tet-dit', 'aria-live': 'polite' }, titre, sous), tampon);
  let figs = null, cle = null, etat = '';
  return {
    bulle, qui, lieu,
    maj(v) {
      if (v.cle !== cle) { cle = v.cle; etat = ''; if (figs) figs.destroy(); figs = figures(); place.replaceChildren(figs.fig(v.p)); bulle.classList.remove('nait'); void bulle.offsetWidth; bulle.classList.add('nait'); } else figs.fig(v.p);
      dire(theme, v.theme); dire(titre, v.titre); dire(sous, v.sous || '');
      tampon.textContent = v.tampon || ''; tampon.classList.toggle('bon', v.etat === 'ok');
      if ((v.etat || '') !== etat) { etat = v.etat || ''; const p = figs.perso(v.p.pid); if (p && etat === 'ok') p.sauter(); else if (p && etat === 'non') p.triste(); }
    },
    destroy() { if (figs) figs.destroy(); },
  };
}

/** Les têtes de ceux qui avaient mis cette carte à la bonne place ; plus de 4 : « +3 ». */
export function trouveurs(joueurs, nom) {
  const figs = figures({ tete: true }), vus = joueurs.slice(0, joueurs.length > 4 ? 3 : 4);
  return h('span', { class: 'tet-gens', title: joueurs.map((p) => nom(p.pid)).join(', ') }, vus.map((p) => figs.fig(p)), joueurs.length > vus.length ? h('b', null, `+${joueurs.length - vus.length}`) : null);
}

/**
 * Qui suis-je ? : chacun a un papier collé sur le front, avec qui il est ; le mien ne montre que « ? ».
 * maj([{ p, nom, mot | null, etat: '' | 'trouve' | 'abandon', dit, actif, moi }])
 */
export function papiers({ grand = false } = {}) {
  const figs = figures({ tete: !grand }), vus = new Map();
  const el = h('div', { class: 'qsj' + (grand ? ' grand' : '') });
  return {
    el, perso: figs.perso,
    maj(gens) {
      const ids = new Set(gens.map((x) => x.p.pid)), n = gens.length;
      el.dataset.n = n <= 4 ? 'peu' : n <= 6 ? 'moyen' : 'plein';
      el.style.setProperty('--col', n <= 4 ? 2 : 3); el.style.setProperty('--col-l', n <= 3 ? n : n <= 8 ? Math.ceil(n / 2) : Math.ceil(n / 3)); el.style.setProperty('--col-tv', n <= 6 ? n : Math.ceil(n / 2));
      for (const [pid, c] of vus) if (!ids.has(pid)) { c.el.remove(); vus.delete(pid); }
      for (const x of gens) {
        let c = vus.get(x.p.pid);
        if (!c) {
          c = { mot: h('span', { class: 'qsj-mot' }), nom: h('b'), dit: h('small'), etat: x.etat };
          c.el = h('div', { class: 'qsj-j', 'data-pid': x.p.pid }, c.mot, figs.fig(x.p), h('span', { class: 'qsj-nom' }, c.nom, c.dit));
          vus.set(x.p.pid, c); el.append(c.el);
        } else figs.fig(x.p);
        c.el.className = 'qsj-j' + (x.actif ? ' actif' : '') + (x.moi ? ' moi' : '') + (x.etat ? ' ' + x.etat : '');
        const mot = x.mot || '?';
        if (c.mot.textContent !== mot) { c.mot.textContent = mot; c.mot.style.setProperty('--l', mot.length); c.mot.style.setProperty('--m', Math.max(...mot.split(/[\s-]+/).map((y) => y.length))); }
        c.mot.classList.toggle('secret', !x.mot);
        dire(c.nom, x.nom); dire(c.dit, x.dit || '');
        if (c.etat !== x.etat) { c.etat = x.etat; const p = figs.perso(x.p.pid); if (p && x.etat === 'trouve') p.sauter(); else if (p && x.etat === 'abandon') p.triste(); }
      }
    },
    destroy: figs.destroy,
  };
}
