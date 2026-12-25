// Un joueur à la fois, au style de l'accueil (Et si… ?, Cap ou pas cap ?, Action ou vérité) : morceaux partagés par les téléphones
// et la télé (js/online/cartes.js) et par Action ou vérité sur un seul téléphone (js/games/action.js).
import { h, setText } from './ui.js';
import { figures } from './partie.js';
import { niveau } from './vote-vue.js';

/**
 * La scène : celui dont c'est le tour, debout dans la lumière, le suivant qui attend à côté.
 * maj({ p, titre, sous, suiv: { p, nom } | null, plus, etat: '' | 'ok' | 'non', tampon, cle }) ; `cle` : un nouveau tour (le
 * personnage est refait, il arrive en sautant). `joie` : un nombre qui monte = il saute (bonne lettre du Pendu). `etat` : il saute de joie ou fait la tête, une seule fois.
 */
export function scene() {
  const place = h('div', { class: 'df-place' }), tampon = h('em', { class: 'sus-tampon' });
  const titre = h('h2'), sous = h('p'), suiv = h('div', { class: 'df-suiv' }), plus = h('span', { class: 'df-plus' });
  const el = h('div', { class: 'df-scene' }, h('div', { class: 'df-lumiere' }, place, tampon),
    h('div', { class: 'df-dit', 'aria-live': 'polite' }, titre, sous), h('div', { class: 'df-coin' }, plus, suiv));
  let figs = null, tete = null, cle = null, attend = null, etat = '', retour = 0, joie = 0;
  const dire = (e, t) => { if (e.dataset.t !== t) { e.dataset.t = t; setText(e, t); } };
  return {
    el,
    maj(v) {
      if (v.cle !== cle) {
        cle = v.cle; etat = ''; joie = v.joie || 0;
        if (figs) figs.destroy();
        figs = figures();
        place.replaceChildren(figs.fig(v.p));
      } else figs.fig(v.p); // son habit ou sa connexion ont pu changer
      dire(titre, v.titre); dire(sous, v.sous || ''); dire(plus, v.plus || '');
      const s = v.suiv ? v.suiv.p.pid + v.suiv.nom : '';
      if (s !== attend) {
        attend = s;
        if (tete) { tete.destroy(); tete = null; }
        if (v.suiv) tete = figures({ tete: true });
        suiv.replaceChildren(...(v.suiv ? [h('small', null, 'Ensuite'), tete.fig(v.suiv.p), h('b', null, v.suiv.nom)] : []));
      }
      el.dataset.etat = v.etat || '';
      tampon.textContent = v.tampon || '';
      tampon.classList.toggle('bon', v.etat === 'ok');
      if ((v.joie || 0) > joie && !v.etat) ((o) => (o == null ? void 0 : o.sauter()))(figs.perso(v.p.pid));
      joie = v.joie || 0;
      if ((v.etat || '') !== etat) {
        etat = v.etat || '';
        const p = figs.perso(v.p.pid);
        clearTimeout(retour);
        if (p && etat === 'ok') { p.sauter(); retour = setTimeout(() => p.sauter(), 750); } else if (p && etat === 'non') p.triste();
      }
    },
    destroy() { clearTimeout(retour); if (figs) figs.destroy(); if (tete) tete.destroy(); },
  };
}

/** Les deux sortes de cartes d'Action ou vérité. */
export const SORTES = {
  action: { nom: 'Action', ic: '🎯', dit: 'Un défi à relever' },
  verite: { nom: 'Vérité', ic: '💬', dit: 'Une question, sans mentir' },
};

/** La carte : papier blanc, son étiquette collée au bord. `sorte` : 'action' | 'verite' (elle se retourne en arrivant). */
export const carteDefi = ({ texte, titre, sorte = '', lvl, n }) => h('div', { class: 'qcard anim df-carte' + (sorte ? ' tourne' : ''), 'data-k': sorte || null, 'data-extreme': lvl.extreme ? '1' : null },
  h('span', { class: 'jn-theme' }, sorte ? `${SORTES[sorte].ic} ${SORTES[sorte].nom}` : titre),
  h('div', { class: 'big', style: { '--l': texte.length } }, texte.replace(/ ([?!:»])/g, '\u00a0$1')), niveau(lvl, n));

/** Action ou vérité ? Deux cartes à toucher (surChoix), ou juste à regarder. */
export function choixSorte(surChoix = null) {
  const carte = (k) => h(surChoix ? 'button' : 'div', { class: 'df-choix', 'data-k': k, onclick: surChoix ? () => surChoix(k) : null },
    h('span', { class: 'df-ic', 'aria-hidden': 'true' }, SORTES[k].ic), h('b', null, SORTES[k].nom), h('small', null, SORTES[k].dit));
  return h('div', { class: 'df-duo' }, carte('action'), h('i', { class: 'df-ou' }, 'ou'), carte('verite'));
}

/** Les réponses écrites (sans parler). liste : [{ t, nom, p, votes, gagne, mien, i }] ; surVote(i) pendant le vote anonyme. */
export function reponses(liste, surVote = null) {
  const figs = figures({ tete: true });
  const signes = liste.reduce((n, x) => n + x.t.length + 40, 0); // beaucoup de texte : écrit plus petit à la télé
  const el = h('div', { class: 'df-reps', 'data-n': liste.length, style: { '--f': Math.max(0.5, Math.min(1, Math.sqrt(560 / signes))).toFixed(2) } }, liste.map((x, k) => {
    const votable = surVote && !x.mien;
    return h(votable ? 'button' : 'div', { class: 'df-rep' + (x.gagne ? ' gagne' : '') + (x.mien && surVote ? ' mienne' : ''), style: { '--k': k }, 'data-i': x.i, 'aria-pressed': votable ? 'false' : null, onclick: votable ? () => surVote(x.i) : null },
      x.p ? h('span', { class: 'df-qui' }, figs.fig(x.p), h('b', null, x.nom), x.votes != null ? h('em', null, `${x.votes} vote${x.votes > 1 ? 's' : ''}`) : null) : x.mien ? h('small', null, 'Ta réponse') : null,
      h('span', null, x.t));
  }));
  return { el, choisi(i) { for (const e of el.querySelectorAll('button')) { const oui = Number(e.dataset.i) === i; e.classList.toggle('on', oui); e.setAttribute('aria-pressed', String(oui)); } }, destroy: figs.destroy };
}
