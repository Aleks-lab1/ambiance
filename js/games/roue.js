// La roue des gages.
import { h, topbar, pick } from '../ui.js';
import { get, set, makeDeck, getPlayers } from '../store.js';
import { avantPartie, levelPicker, onlineBanner, rulesInfo } from '../common.js';
import { monde, persoLocal } from '../partie.js';
import { cadreTourne, roueGages, resultatRoue, reagir, SEGMENTS } from '../tourne-vue.js';
import { playersPanel } from '../players.js';
import { sfx, buzz } from '../sfx.js';

export const LEVELS = [
  { id: 'soft', name: 'Tranquille', emoji: '😇', desc: 'Des gages gentils.' },
  { id: 'fun', name: 'Ridicule', emoji: '🤡', desc: 'La honte, mais pour rire.' },
  { id: 'hot', name: 'Hot', emoji: '🔥', desc: 'Coquin, réservé aux adultes.', adult: true },
  { id: 'hotpp', name: 'Hot++', emoji: '😈', desc: 'Très explicite, sans filtre. Adultes consentants uniquement : chacun peut refuser sans se justifier.', adult: true, extreme: true },
];

export function start(ctx) {
  const { root, meta } = ctx;
  const selected = new Set(get('lv:roue', ['soft', 'fun']).filter((id) => LEVELS.some((l) => l.id === id)));
  if (!selected.size) selected.add('soft');
  const dataP = import('../data/gages.js').then((m) => m.default);

  let timer = 0, fermer = () => {};
  const clear = () => { clearTimeout(timer); fermer(); fermer = () => {}; };

  function setup() {
    clear();
    avantPartie(ctx,
      onlineBanner(ctx, 'roue', { text: 'La roue tourne sur tous les téléphones en même temps, chacun son tour.' }),
      rulesInfo(meta, 'Ou sur un seul téléphone'),
      playersPanel(0),
      h('div', { class: 'section-title' }, 'Niveaux des gages'),
      levelPicker(LEVELS, selected, (s) => set('lv:roue', [...s])),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => dataP.then(play) }, '🎡 À la roue !'));
  }

  function play(data) {
    clear();
    const deck = makeDeck('roue:' + [...selected].sort(), [...selected].flatMap((l) => data[l] || []));
    const gens = getPlayers().map((name, i) => ({ pid: 'j' + i, name, perso: persoLocal(i) }));
    let angle = 0, phase = 'idle', tour = 0, qui = null;
    const roue = roueGages(tourner), cadre = cadreTourne(roue);
    fermer = roue.destroy;
    root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', cadre.el));

    function peindre(r = null) {
      roue.maj({ p: qui, angle });
      cadre.el.classList.toggle('peut', phase !== 'spin');
      cadre.maj({ phase, cle: `${tour}:${phase}`, titre: r ? r.titre : phase === 'spin' ? 'Ça tourne…' : 'Qui aura un gage ?',
        sous: r ? '' : phase === 'spin' ? (gens.length ? 'Sur qui ça va tomber ?' : 'Croise les doigts !') : 'Touche-la ou lance-la du doigt',
        carte: r && r.carte(),
        boutons: () => (phase === 'spin' ? null : h('button', { class: 'btn btn-primary btn-big', onclick: tourner }, r ? '🎡 Encore un tour' : '🎡 Tourner la roue')) });
    }

    function tourner() {
      if (phase === 'spin') return;
      const n = SEGMENTS.length, idx = Math.floor(Math.random() * n), jitter = (Math.random() - 0.5) * (360 / n) * 0.7;
      angle = angle - (angle % 360) + 360 * (5 + Math.floor(Math.random() * 3)) + (360 - idx * (360 / n)) + jitter;
      phase = 'spin'; tour++;
      peindre();
      sfx.swoosh();
      // Un tic à chaque case qui passe sous la languette ; au milieu, les têtes des joueurs défilent avec.
      let k = Math.floor(Math.random() * 99);
      roue.tourne(4300, gens.length ? () => { qui = gens[++k % gens.length]; roue.montre(qui); } : null);
      timer = setTimeout(() => {
        roue.arrete();
        phase = 'result';
        if (gens.length) qui = pick(gens);
        const { kind } = SEGMENTS[idx];
        const res = { kind, g1: ['gage', 'double', 'tous', 'choisis'].includes(kind) ? deck.next() : null, g2: kind === 'double' ? deck.next() : null };
        peindre(resultatRoue(idx, res, qui ? qui.name : ''));
        if (qui) reagir(roue.perso(qui.pid), kind);
        sfx.fanfare(); buzz([50, 30, 80]);
      }, 4300);
    }
    peindre();
  }

  setup();
  return clear;
}
