// Heads Up! et Ni oui ni non au style de l'accueil : le même écran pour les téléphones, la télé (js/online/oral.js) et, pour Ni oui
// ni non, un seul téléphone (js/games/nioui.js). Tout est gardé d'une mise à jour à l'autre : seul ce qui est nouveau bouge.
import { h } from './ui.js';
import { barreTemps, figures, remplir, pluriel } from './partie.js';
import { scene } from './defi-vue.js';
import { pioche, coup, listeMots } from './equipes-vue.js';
import { sip } from './store.js';

/** La scène d'un côté, le reste de l'autre, la barre du temps au-dessus. `tele` : pas de boutons. */
function cadre(g, jeu, tele) {
  const temps = barreTemps(g), sc = scene(), slot = h('div', { class: 'df-slot or-slot' }), dock = h('div', { class: 'host-dock' });
  const df = tele ? h('div', { class: 'df-tv' }, sc.el, slot) : h('div', { class: 'df' }, h('div', { class: 'df-g' }, sc.el), h('div', { class: 'df-d' }, slot, dock));
  return { temps, sc, slot, dock, el: h('div', { class: 'orl', 'data-jeu': jeu }, temps.el, df), arret: () => temps.set(0), destroy() { temps.stop(); sc.destroy(); } };
}
const bouton = (texte, cls, faire) => h('button', { class: 'btn ' + cls, onclick: faire }, texte);
const boutons = (dock, cle, faire) => { remplir(dock, cle, faire); dock.hidden = !dock.childElementCount; };

// =====================================================================
// HEADS UP! : la carte est sur le front de celui qui devine, les autres lisent le mot
// =====================================================================
/**
 * maj({ cle, p, N, moi, chef, phase, found, wk, word, last, results, fin, duree, suiv, tour }) ; agir(type) : 'start' | 'ok' | 'pass' | 'next'.
 * Celui qui devine et la télé voient passer les mêmes cartes, face cachée (« ? »).
 */
export function ecranFront(g, { tele = false, agir = null } = {}) {
  const E = cadre(g, 'front', tele), pile = pioche(), dit = coup();
  const front = h('i', { class: 'or-front', 'aria-hidden': 'true' }, '?');
  E.sc.el.firstChild.append(front);
  const jeu = h('div', { class: 'or-pile' }, pile.el, dit.el);
  return {
    el: E.el, arret: E.arret,
    maj(v) {
      const { N, moi, phase } = v, mots = pluriel(v.found, 'mot');
      E.el.dataset.phase = phase;
      E.temps.set(phase === 'play' ? v.fin : 0, v.duree);
      front.hidden = phase === 'recap';
      E.sc.maj({ p: v.p, cle: v.cle, joie: v.found, suiv: phase === 'play' ? null : v.suiv,
        plus: phase === 'play' ? `✅ ${v.found} trouvé${v.found > 1 ? 's' : ''}` : v.tour,
        titre: phase === 'recap' ? (moi ? `Tu as trouvé ${mots} !` : `${N} a trouvé ${mots} !`) : moi ? (phase === 'ready' ? 'À toi de deviner !' : 'Devine ton mot !') : `${N} devine`,
        sous: phase === 'recap' ? (v.found ? `+${pluriel(v.found, 'point')}` : 'Pas de chance cette fois')
          : moi ? (phase === 'ready' ? 'Les autres verront ton mot, pas toi.' : 'Écoute les indices, réponds à voix haute.')
            : tele ? 'Le mot est sur les téléphones des autres' : phase === 'ready' ? 'Le mot va s\'afficher ici : à toi de le faire deviner.' : 'Fais deviner le mot, sans le dire.',
        etat: phase !== 'recap' ? '' : v.found ? 'ok' : 'non', tampon: phase === 'recap' ? (v.found ? 'Bravo !' : 'Aïe !') : '' });
      E.slot.dataset.n = phase === 'recap' && v.results.length > 14 ? 'plein' : '';
      if (phase === 'recap') remplir(E.slot, v.cle + 'recap', () => (v.results.length ? [listeMots(v.results.map((x) => ({ label: x.w, r: x.r })))] : [h('p', { class: 'df-invite' }, 'Aucune carte cette fois.')]));
      else {
        remplir(E.slot, 'pile', () => [jeu]);
        // Le mot n'est dans la page que chez ceux qui font deviner.
        pile.set({ w: v.word || '?', tag: v.word ? `Fais deviner à ${N}` : phase === 'ready' ? 'Les cartes sont prêtes' : 'Carte secrète' }, `${v.cle}:${phase}:${v.wk}`, v.last ? v.last.r : '');
        dit.dit(phase === 'play' && !v.word ? v.last : null);
      }
      if (!agir) return;
      const peut = moi || v.chef;
      boutons(E.dock, `${v.cle}:${phase}:${moi}:${peut}`, () => (phase === 'play'
        ? [bouton(moi ? 'Passer ce mot' : 'Passer', 'btn-big', () => agir('pass')), moi ? null : bouton('Trouvé !', 'eq-oui btn-big', () => agir('ok'))]
        : peut ? [bouton(phase === 'ready' ? 'C\'est parti !' : 'Joueur suivant', 'btn-primary btn-big', () => agir(phase === 'ready' ? 'start' : 'next'))]
          : [h('p', { class: 'status-line' }, phase === 'ready' ? `${N} lance le chrono…` : `${N} passe la main…`)]));
    },
    destroy: E.destroy,
  };
}

// =====================================================================
// NI OUI NI NON : la question dans la bulle de celui qui interroge, un gros buzzer pour les autres
// =====================================================================
const INTERDITS = ['oui', 'non', 'ouais', 'nan', 'si', 'ok'];
/**
 * maj({ cle, p, V, moi, a: joueur qui interroge | null, A, inter, chef, phase, q, qn, won, par, time, fin, suiv, tour, plus }) ;
 * agir(type) : 'start' | 'q' | 'fail' | 'next'. `inter` : c'est moi qui pose les questions ; `par` : qui a buzzé.
 */
export function ecranNioui(g, { tele = false, agir = null } = {}) {
  const E = cadre(g, 'nioui', tele);
  let tete = null;
  return {
    el: E.el, arret: E.arret,
    maj(v) {
      const { V, A, moi, phase } = v, qs = pluriel(v.qn, 'question');
      E.el.dataset.phase = phase;
      E.temps.set(phase === 'play' ? v.fin : 0, v.time * 1000);
      const fini = phase === 'result';
      E.sc.maj({ p: v.p, cle: v.cle, suiv: phase === 'play' ? null : v.suiv, plus: phase === 'play' ? qs : v.tour,
        titre: fini ? (v.won ? (moi ? 'Tu as tenu !' : `${V} a tenu !`) : moi ? 'Tu as craqué !' : `${V} a craqué !`) : moi ? (phase === 'ready' ? 'À toi de tenir !' : 'Tiens bon !') : v.inter && phase === 'ready' ? `Tu interroges ${V}` : `${V} doit tenir`,
        sous: fini ? (v.won ? `${v.time} secondes, ${qs} : +1 point` : `${moi ? 'Tu prends' : 'Gage :'} ${sip(2)}${v.par ? `. Buzzé par ${v.par}` : ''}`)
          : phase === 'ready' ? (v.inter ? `Pose les questions très vite, pendant ${v.time} secondes.` : A ? `${A === 'Toi' ? 'Tu poses' : A + ' pose'} les questions pièges pendant ${v.time} secondes.` : `${v.time} secondes de questions pièges.`)
            : 'Ni oui, ni non, ni hochement de tête',
        etat: !fini ? '' : v.won ? 'ok' : 'non', tampon: !fini ? '' : v.won ? 'Tenu !' : 'Perdu !' });
      const suivante = agir && phase === 'play' && v.inter;
      remplir(E.slot, `${v.cle}:${phase === 'ready' ? 'mots' : v.qn}:${suivante}`, () => {
        if (tete) { tete.destroy(); tete = null; }
        if (phase === 'ready') return [h('div', { class: 'nn-mots' }, h('b', null, 'Interdit de dire'), h('div', null, INTERDITS.map((m) => h('span', null, m))))];
        if (v.a) tete = figures({ tete: true });
        return [h(suivante ? 'button' : 'div', { class: 'nn-bulle', onclick: suivante ? () => agir('q') : null },
          h('span', { class: 'nn-qui' }, v.a ? tete.fig(v.a) : null, h('b', null, v.inter ? 'Pose cette question' : moi ? `${A} te demande` : `${A} demande à ${V}`)),
          h('span', { class: 'nn-q', style: { '--l': v.q.length } }, v.q.replace(/ ([?!:»])/g, '\u00a0$1')))];
      });
      E.slot.classList.toggle('passe', fini); // la question qui a fait craquer (ou la dernière) reste, en retrait
      if (!agir) return;
      const peut = moi || v.inter || v.chef;
      boutons(E.dock, `${v.cle}:${phase}:${moi}:${v.inter}:${v.chef}`, () => {
        if (phase !== 'play') return peut ? [bouton(phase === 'ready' ? 'C\'est parti !' : 'Joueur suivant', 'btn-primary btn-big', () => agir(phase === 'ready' ? 'start' : 'next'))] : [h('p', { class: 'status-line' }, phase === 'ready' ? 'Ça va commencer…' : 'Au suivant…')];
        const autre = v.inter || v.chef ? bouton(v.inter ? 'Question suivante' : 'Autre question', v.inter ? 'btn-primary btn-big' : '', () => agir('q')) : null;
        return [autre, moi ? null : bouton(autre ? 'Buzzer !' : 'Oui ou non entendu !', 'eq-non btn-big eq-buzzer', () => agir('fail'))];
      });
    },
    destroy() { E.destroy(); if (tete) tete.destroy(); },
  };
}
