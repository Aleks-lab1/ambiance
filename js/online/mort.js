// Écran de mort commun de Slither.io et de La conquête (plan jeux .io, lot 1.1) : pendant les 3 s avant de revenir, une
// carte dit QUI vous a éliminé (avec son personnage), COMMENT, les chiffres de la vie qui vient de finir et propose
// « Rejouer tout de suite » (touche Entrée sur ordinateur). La carte ne capte aucun toucher sauf son bouton, grisé
// pendant 0,7 s : le pouce qui tient encore le joystick ne doit pas le toucher par erreur.
//   const mort = ecranMort(m.el, { onRejouer: () => g.send({ type: 'respawn' }) });
//   mort.maj({ id, tueur: { nom, perso, couleur } | null, phrase, stats: [[valeur, libellé], …], retour })  // ou maj(null)
import { h, setText } from '../ui.js';

const GRISE = 700; // ms pendant lesquelles le bouton est grisé

/** Durée en secondes → « 48 s » ou « 1 min 12 s ». */
export function dureeTxt(s) {
  s = Math.max(0, Math.round(s));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

export function ecranMort(parent, { onRejouer, titre = 'Éliminé !' } = {}) {
  const tete = h('span', { class: 'mort-tete', 'aria-hidden': 'true' });
  const phrase = h('span', { class: 'mort-phrase' });
  const stats = h('div', { class: 'mort-stats' });
  const bouton = h('button', { class: 'btn btn-primary mort-rejouer', type: 'button', onclick: () => rejouer() });
  const el = h('div', { class: 'mort-carte hidden', role: 'status' },
    h('b', { class: 'mort-titre' }, titre), h('div', { class: 'mort-tueur' }, tete, phrase), stats, bouton);
  parent.append(el);

  let id = null, debut = 0, fin = 0, timer = null, teteCle = '', fig = null, detruit = false, envoye = false;

  function rejouer() {
    if (envoye || performance.now() - debut < GRISE) return;
    envoye = true;
    if (onRejouer) onRejouer();
  }
  const onKey = (e) => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); rejouer(); } };

  function tic() {
    const reste = Math.max(0, Math.ceil((fin - performance.now()) / 1000));
    setText(bouton, `Rejouer tout de suite${reste ? ` (${reste})` : ''}`);
    bouton.disabled = envoye || performance.now() - debut < GRISE;
  }

  function peindreTete(t) {
    const cle = t ? JSON.stringify(t.perso || null) + t.couleur : '';
    if (cle === teteCle) return;
    teteCle = cle;
    tete.replaceChildren();
    if (fig) { fig.destroy(); fig = null; }
    if (!t) return;
    import('../perso.js').then(({ creerPerso }) => {
      if (detruit || cle !== teteCle) return;
      fig = creerPerso({ perso: { ...(t.perso || {}), couleur: t.couleur }, tete: true, saut: false, toucher: false, vivant: false });
      tete.replaceChildren(fig.el);
    });
  }

  function cacher() {
    if (id === null) return;
    id = null; clearInterval(timer); timer = null;
    window.removeEventListener('keydown', onKey);
    el.classList.add('hidden');
  }

  return {
    maj(info) {
      if (!info) { cacher(); return; }
      if (info.id !== id) {                       // une nouvelle mort : on repart de zéro
        id = info.id; envoye = false;
        debut = performance.now(); fin = debut + Math.max(0, info.retour) * 1000;
        el.classList.remove('hidden');
        el.classList.remove('entre'); void el.offsetWidth; el.classList.add('entre');
        window.addEventListener('keydown', onKey);
        clearInterval(timer); timer = setInterval(tic, 150);
        peindreTete(info.tueur || null);
        setText(phrase, info.phrase || '');
        el.classList.toggle('sans-tueur', !info.tueur);
        stats.replaceChildren(...(info.stats || []).map(([v, l]) => h('span', { class: 'mort-stat' }, h('b', null, String(v)), h('small', null, l))));
        tic();
      }
    },
    visible: () => id !== null,
    destroy() { detruit = true; cacher(); if (fig) fig.destroy(); el.remove(); },
  };
}
