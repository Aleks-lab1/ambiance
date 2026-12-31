// Patate chaude : on répond et on passe avant l'explosion.
import { h, topbar, seg, rand } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { get, set, makeDeck, sip } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { monde } from '../partie.js';
import { grosseBombe, meche } from '../patate-vue.js';

const DURATIONS = { court: [10, 25], normal: [20, 45], long: [35, 70] };

export function start(ctx) {
  const { root, meta } = ctx;
  let timer = null, M = null;
  const clear = () => { clearTimeout(timer); if (M) M.stop(); M = null; };
  const opts = Object.assign({ mode: 'categories', dur: 'normal' }, get('patate', {}));
  const dataP = import('../data/patate.js').then((m) => m.default);

  function setup() {
    clear();
    avantPartie(ctx,
      onlineBanner(ctx, 'patate', { text: 'La bombe passe de téléphone en téléphone : touche « Passer » avant qu\'elle explose !' }),
      rulesInfo(meta),
      h('label', { class: 'field' }, 'Type de thème', seg([
        { value: 'categories', label: 'Catégories' }, { value: 'syllabes', label: 'Syllabes' }, { value: 'lettres', label: 'Lettres' }, { value: 'mix', label: 'Mélange' },
      ], opts.mode, (v) => { opts.mode = v; set('patate', opts); })),
      h('label', { class: 'field' }, 'Durée de la mèche', seg([
        { value: 'court', label: 'Courte' }, { value: 'normal', label: 'Normale' }, { value: 'long', label: 'Longue' },
      ], opts.dur, (v) => { opts.dur = v; set('patate', opts); })),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => dataP.then(play) }, '💣 Allumer la mèche'));
  }

  function themeOf() {
    const mode = opts.mode === 'mix' ? ['categories', 'syllabes', 'lettres'][Math.floor(Math.random() * 3)] : opts.mode;
    if (mode === 'categories') return { kicker: 'Cite…', text: decks.categories.next() };
    if (mode === 'syllabes') return { kicker: 'Un mot qui contient', text: `« ${decks.syllabes.next()} »` };
    return { kicker: 'Un mot qui commence par', text: decks.lettres.next() };
  }
  let decks = null;

  function play(data) {
    decks = decks || {
      categories: makeDeck('patate:c', data.categories),
      syllabes: makeDeck('patate:s', data.syllabes),
      lettres: makeDeck('patate:l', data.lettres),
    };
    clear();
    const G = grosseBombe(themeOf()), dock = h('div', { class: 'host-dock' });
    root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', G.el, dock));
    G.dire('Réponds, puis passe le téléphone !', 'Vite, avant que ça explose');
    sfx.go();
    const [a, b] = DURATIONS[opts.dur], debut = Date.now(), duree = rand(a, b) * 1000;
    M = meche({ now: () => Date.now() }, G.bombe);
    M.lancer(debut, debut + duree);
    timer = setTimeout(() => {
      clear();
      if (!root.isConnected) return;
      G.exploser();
      G.dire(`Perdu : ${sip(2)} !`, 'Pour celui qui tient le téléphone');
      sfx.boom(); buzz([400, 100, 400, 100, 600]);
      dock.replaceChildren(h('button', { class: 'btn btn-primary btn-big', onclick: () => play(data) }, 'Nouvelle manche'));
    }, duree);
  }

  setup();
  return clear;
}
