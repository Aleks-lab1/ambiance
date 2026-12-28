// Versions « un seul téléphone » : Wavelength, Timeline, Chifoumi (contre le téléphone).
import { h, topbar, pick, rand } from '../ui.js';
import { get, set, sip } from '../store.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { sfx, buzz } from '../sfx.js';
import { lirePerso } from '../perso.js';
import { monde, pluriel } from '../partie.js';
import { ecranPlateau } from '../plateau-vue.js';
import { cadran, cursorPoints, ORDRE_EDGES, VOLET } from '../cadran-vue.js';
import { mains, choixMains, CHI, beats } from '../mains-vue.js';
import { ordreQuestion } from '../online/soiree.js';
import { sortList } from '../sortable.js';
import { fmtYear } from '../data/ordre.js';
import CURSEUR from '../data/curseur.js';

const grand = (texte, onclick) => h('button', { class: 'btn btn-primary btn-big', onclick }, texte);

// ---------------- Wavelength ----------------
export const curseur = {
  start(ctx) {
    const { root, meta } = ctx;
    let arret = () => {};
    const setup = () => { arret(); avantPartie(ctx,
      onlineBanner(ctx, 'curseur', { text: 'Celui qui donne l\'indice voit la cible sur son téléphone, chacun tourne sa propre aiguille sur le sien.' }),
      rulesInfo(meta, 'Ou sur un seul téléphone'), h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: jouer }, '🎚️ Jouer')); };
    function jouer() {
      const C = cadran(), dock = h('div', { class: 'host-dock' }), E = ecranPlateau('wavelength', { tablee: null, plateau: C.el, bouton: dock });
      let tour = 0, tard = 0, pair, cible;
      arret = () => { clearTimeout(tard); C.destroy(); arret = () => {}; };
      root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', E.el));
      const cad = (x) => C.maj({ cle: tour, pair, cible: null, reglable: false, aiguille: null, gens: null, ...x });
      function round() {
        tour++; pair = pick(CURSEUR); cible = Math.round(rand(6, 94));
        cad({});
        E.dire('Qui donne l\'indice ?', 'Cette personne regarde seule, les autres se tournent');
        dock.replaceChildren(grand('Voir la cible', () => {
          sfx.swoosh(); cad({ cible });
          E.dire('Ta cible secrète', 'Trouve un indice qui tombe pile dessus');
          dock.replaceChildren(grand('J\'ai mon indice, cacher', deviner));
        }));
      }
      function deviner() {
        sfx.swoosh(); cad({ reglable: true });
        E.dire('Dis ton indice !', 'Le groupe se met d\'accord et tourne l\'aiguille');
        dock.replaceChildren(grand('Ouvrir le volet', reveler));
      }
      function reveler() {
        const v = C.valeur(), pts = cursorPoints(Math.abs(v - cible));
        dock.replaceChildren(); sfx.swoosh();
        cad({ cible, aiguille: v });
        tard = setTimeout(() => {
          cad({ cible, gens: [{ p: { pid: 'groupe', name: 'Vous', on: true, perso: lirePerso() }, nom: 'Vous', v, pts, moi: true }] });
          if (pts >= 3) sfx.fanfare(); else if (pts) sfx.ok(); else sfx.bad();
          if (pts === 4) setTimeout(() => C.saute('groupe'), 500);
          E.dire(['Raté !', 'Un peu loin', 'Pas mal !', 'Tout près !', 'En plein dedans !'][pts], pts ? `+${pluriel(pts, 'point')}` : `Pour tout le monde : ${sip(1)}`);
          dock.replaceChildren(grand('Tour suivant', round));
        }, VOLET);
      }
      round();
    }
    setup();
    return () => arret();
  },
};

// ---------------- Timeline ----------------
export const ordre = {
  start(ctx) {
    const { root, meta } = ctx;
    let list = null, tard = 0;
    const setup = () => { clearTimeout(tard); avantPartie(ctx,
      onlineBanner(ctx, 'ordre', { text: 'Chacun classe les événements sur son téléphone, le plus rapide sans faute gagne un bonus.' }),
      rulesInfo(meta, 'Ou sur un seul téléphone'), h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: jouer }, '📅 Jouer')); };
    function jouer() {
      const slot = h('div', { class: 'fr' }), dock = h('div', { class: 'host-dock' }), E = ecranPlateau('timeline', { tablee: null, plateau: slot, bouton: dock });
      root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', E.el));
      let n = 0, total = 0;
      function question() {
        const items = ordreQuestion(), sol = items.map((e, i) => [e[1], i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
        n++;
        if (list) list.destroy();
        list = sortList(items.map((e) => e[0]), ORDRE_EDGES);
        slot.replaceChildren(list.el);
        E.dire('Remettez-les dans l\'ordre', n > 1 ? `Question ${n} : ${total} sur ${(n - 1) * 4} jusqu\'ici` : 'Glissez les cartes, du plus ancien au plus récent');
        dock.replaceChildren(grand('Vérifier', () => {
          const ok = list.check(sol), l = list;
          total += ok;
          dock.replaceChildren(); buzz(30);
          if (ok === 4) sfx.fanfare(); else if (ok) sfx.ok(); else sfx.bad();
          E.dire(ok === 4 ? 'Sans faute !' : ok ? `${ok} sur 4 à leur place` : 'Tout est mélangé !', ok < 2 ? `Moins de 2 bonnes places : ${sip(1)} !` : 'Voici les dates');
          // Les cartes mal placées glissent ensuite à leur vraie place, et les dates apparaissent.
          tard = setTimeout(() => {
            if (!root.isConnected || l !== list) return;
            l.settle(sol, items.map((e) => fmtYear(e[1])));
            if (ok < 4) sfx.swoosh();
            dock.replaceChildren(grand('Question suivante', question));
          }, ok === 4 ? 250 : 750);
        }));
      }
      question();
    }
    setup();
    return () => clearTimeout(tard);
  },
};

// ---------------- Chifoumi contre le téléphone ----------------
export const chifoumi = {
  start(ctx) {
    const { root, meta } = ctx;
    let arret = () => {};
    const setup = () => { arret(); avantPartie(ctx,
      onlineBanner(ctx, 'chifoumi', { text: 'Tout le monde joue en même temps, chacun contre tous : 1 point par joueur battu.' }),
      rulesInfo(meta, 'Ou contre le téléphone'),
      h('p', { class: 'center muted' }, `🏅 Record de victoires d'affilée : ${get('chi-record', 0)}`), h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: jouer }, '✂️ Jouer')); };
    function jouer() {
      const moi = lirePerso(), toi = { pid: 'p0', name: 'Toi', on: true, perso: moi }, tel = { pid: 'p1', name: 'Téléphone', on: true, perso: { couleur: moi.couleur === 'violet' ? 'orange' : 'violet' } };
      const M = mains(), bas = h('div', { class: 'ch-bas' }), choix = choixMains(moi, go);
      const revanche = grand('Revanche', () => { bas.replaceChildren(choix.el); partie(); });
      const E = ecranPlateau('chifoumi', { tablee: null, plateau: [M.el, bas] });
      let me = 0, cpu = 0, serie = 0, busy = false, tard = 0;
      arret = () => { clearTimeout(tard); M.destroy(); arret = () => {}; };
      root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', E.el));
      bas.append(choix.el);
      const table = (a, b, w) => M.maj([{ p: toi, nom: 'Toi', moi: true, pret: true, c: a, points: me, etat: w > 0 ? 'gagne' : '' }, { p: tel, nom: 'Téléphone', pret: true, c: b, points: cpu, etat: w < 0 ? 'gagne' : '' }]);
      function partie() { me = 0; cpu = 0; busy = false; choix.choisi(null); choix.bloque(false); table(null, null, 0); E.dire('À toi !', 'Premier à 3 points'); }
      async function go(c) {
        if (busy) return;
        busy = true; choix.choisi(c); choix.bloque(true); table(null, null, 0);
        const bot = pick(CHI).id;
        await M.compter((m) => E.dire(m, ''));
        if (!M.el.isConnected) return;
        const w = beats(c, bot) ? 1 : beats(bot, c) ? -1 : 0;
        me += w > 0; cpu += w < 0;
        table(c, bot, w);
        if (w > 0) { sfx.ok(); M.saute('p0'); } else if (w < 0) { sfx.bad(); M.triste('p0'); } else sfx.pop();
        buzz(20);
        E.dire(w > 0 ? 'Gagné !' : w < 0 ? 'Perdu !' : 'Égalité !', w ? 'Premier à 3 points' : 'On rejoue');
        if (me < 3 && cpu < 3) { busy = false; choix.choisi(null); choix.bloque(false); return; }
        const won = me >= 3;
        serie = won ? serie + 1 : 0;
        if (serie > get('chi-record', 0)) set('chi-record', serie);
        tard = setTimeout(() => {
          if (won) { sfx.fanfare(); M.saute('p0'); } else sfx.bad();
          E.dire(won ? 'Tu as gagné !' : 'Le téléphone gagne !', won ? (serie > 1 ? `${serie} victoires d'affilée` : `${me} à ${cpu}`) : `${cpu} à ${me}. Ta pénalité : ${sip(1)}`);
          bas.replaceChildren(revanche);
        }, 1100);
      }
      partie();
    }
    setup();
    return () => arret();
  },
};
