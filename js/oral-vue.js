// Heads Up!, Ni oui ni non et 3 en 5 secondes au style de l'accueil : le même écran pour les téléphones, la télé (js/online/oral.js,
// js/online/tour.js) et, sauf Heads Up!, un seul téléphone (js/games/nioui.js, js/games/cinq.js). Tout est gardé d'une mise à jour à l'autre : seul ce qui est nouveau bouge.
import { h } from './ui.js';
import { barreTemps, figures, rangTetes, remplir, pluriel, de } from './partie.js';
import { scene } from './defi-vue.js';
import { pioche, coup, listeMots } from './equipes-vue.js';
import { sip } from './store.js';
import { sfx } from './sfx.js';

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

// =====================================================================
// 3 EN 5 SECONDES : le gros chrono rond, puis les autres jugent
// =====================================================================
const TOUR = 2 * Math.PI * 44;
/** Le chrono rond de 5 secondes : l'anneau se vide, le chiffre bat. set(fin | 0) ; `surTouche` : on le touche pour le lancer. */
function chrono(g, surTouche) {
  const n = h('b'), el = h('button', { class: 'c5s', onclick: () => surTouche && surTouche() }, h('span', { class: 'c5s-anneau', html: '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44"/><circle class="reste" cx="50" cy="50" r="44" transform="rotate(-90 50 50)"/></svg>' }), n);
  const reste = el.querySelector('.reste');
  reste.style.strokeDasharray = TOUR;
  let iv = null, dit = '';
  const ecrire = (t) => { if (t === dit) return false; dit = t; n.textContent = t; n.classList.remove('bat'); void n.offsetWidth; n.classList.add('bat'); return true; };
  return {
    el,
    set(fin, pret) {
      clearInterval(iv);
      el.disabled = !pret; el.classList.toggle('pret', !!pret); el.classList.toggle('court', !!fin);
      el.setAttribute('aria-label', pret ? 'Go ! 5 secondes' : '5 secondes');
      if (!fin) { ecrire(pret ? 'Go !' : '5'); reste.style.strokeDashoffset = 0; return; }
      const pas = () => { const ms = Math.max(0, fin - g.now()), s = Math.ceil(ms / 1000); reste.style.strokeDashoffset = TOUR * (1 - Math.min(1, ms / 5000)); if (ecrire(String(Math.min(5, s))) && s > 0) sfx.tick(); };
      pas(); iv = setInterval(pas, 100);
    },
    stop() { clearInterval(iv); },
  };
}

/**
 * maj({ cle, p, N, moi, chef, phase: 'ready' | 'run' | 'judge' | 'result', q, fin, ok, jures: [joueur], faits: [pid], votes | null, mien, suiv, tour, ici }) ;
 * agir(type, ok) : 'go' | 'judge' | 'next'. `ici` : un seul téléphone, celui qui le tient lance le chrono et dit si c'est réussi.
 */
export function ecranCinq(g, { tele = false, agir = null } = {}) {
  const E = cadre(g, 'cinq', tele), carte = h('div', { class: 'tr-carte' }), bas = h('div', { class: 'c5s-bas' }), rangs = rangTetes(), dit = h('p', { class: 'status-line' });
  const C = chrono(g, agir ? () => agir('go') : null);
  const jury = h('div', { class: 'c5s-jury' }, rangs.el, dit);
  E.slot.append(carte, bas);
  let figs = null, avis = null;
  return {
    el: E.el, arret: C.stop,
    maj(v) {
      const { N, moi, phase } = v, fini = phase === 'result', peut = moi || v.chef || v.ici;
      E.el.dataset.phase = phase;
      E.temps.set(0);
      E.sc.maj({ p: v.p, cle: v.cle, suiv: fini || phase === 'ready' ? v.suiv : null, plus: phase === 'ready' || tele ? v.tour : '',
        titre: fini ? (v.ok ? (moi ? 'Bien joué !' : (N ? `Bravo ${N} !` : 'Bien joué !')) : 'Raté !') : moi ? (phase === 'ready' ? 'À toi !' : phase === 'run' ? 'Vite, vite !' : 'Verdict ?') : phase === 'judge' ? 'Alors, réussi ?' : phase === 'run' ? (N ? `Vas-y ${N} !` : 'Vite, vite !') : N ? `Au tour ${de(N)}` : 'À qui le tour ?',
        sous: fini ? (v.ok ? '+1 point' : `${moi ? 'Tu prends' : N ? `${N} prend` : 'Gage :'} ${sip(1)}`) : phase === 'judge' ? (moi ? 'Les autres jugent…' : tele ? 'Jugez sur vos téléphones' : `3 bonnes réponses en 5 secondes ?`)
          : phase === 'run' ? 'À voix haute !' : moi || v.ici ? 'Touche le chrono et réponds à voix haute.' : `5 secondes pour en citer 3.`,
        etat: !fini ? '' : v.ok ? 'ok' : 'non', tampon: !fini ? '' : v.ok ? 'Réussi !' : 'Raté !' });
      remplir(carte, v.cle + v.q, () => h('div', { class: 'qcard anim' }, h('span', { class: 'jn-theme' }, 'Cite 3…'), h('div', { class: 'big', style: { '--l': v.q.length } }, v.q)));
      const juge = agir && phase === 'judge' && !moi;
      remplir(bas, phase === 'ready' || phase === 'run' ? 'chrono' : `${v.cle}:${phase}:${juge}`, () => {
        if (figs) { figs.destroy(); figs = null; }
        avis = null;
        if (phase === 'ready' || phase === 'run') return C.el;
        if (fini) {
          if (!v.votes) return [];
          figs = figures({ tete: true });
          const camp = (oui) => { const la = v.jures.filter((p) => v.votes[p.pid] === oui); return h('div', { class: 'c5s-camp' + (oui ? ' oui' : ''), 'data-n': la.length }, h('b', null, oui ? 'Réussi' : 'Raté'), h('span', null, la.map((p, i) => h('span', { class: 'dv-j', style: { '--k': i }, title: p.name }, figs.fig(p))))); };
          return h('div', { class: 'c5s-avis' + (v.jures.length > 7 ? ' plein' : '') }, camp(false), camp(true));
        }
        if (juge) avis = [false, true].map((oui) => h('button', { class: `btn btn-big ${oui ? 'eq-oui' : 'eq-non'}`, onclick: () => agir('judge', oui) }, oui ? 'Réussi' : 'Raté'));
        return [avis ? h('div', { class: 'c5s-choix' }, avis) : null, v.jures ? jury : null];
      });
      if (avis) avis.forEach((b, i) => { const oui = v.mien === !!i; b.setAttribute('aria-pressed', String(oui)); b.classList.toggle('autre', v.mien != null && !oui); });
      if (v.jures && phase === 'judge') { rangs.set({ players: v.jures }, v.faits); const t = juge && v.mien == null ? 'À toi de juger' : `${v.faits.length} avis sur ${v.jures.length}`; if (dit.textContent !== t) dit.textContent = t; }
      if (phase === 'ready' || phase === 'run') C.set(phase === 'run' ? v.fin : 0, agir && phase === 'ready' && (moi || v.ici)); else C.stop();
      if (agir) boutons(E.dock, `${v.cle}:${phase}:${peut}`, () => (fini && peut ? [bouton('Joueur suivant', 'btn-primary btn-big', () => agir('next'))] : []));
    },
    destroy() { C.stop(); E.destroy(); rangs.destroy(); if (figs) figs.destroy(); },
  };
}
