// Ni oui ni non : tenir sans dire « oui » ni « non ».
import { h, topbar, seg, countdown } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { get, set, makeDeck, getPlayers } from '../store.js';
import { playersPanel } from '../players.js';
import { sfx, buzz } from '../sfx.js';
import { monde, persoLocal } from '../partie.js';
import { tablee } from '../plateau-vue.js';
import { ecranNioui } from '../oral-vue.js';

export function start(ctx) {
  const { root, meta } = ctx;
  let timer = null, ecran = null, table = null;
  const opts = Object.assign({ time: 60 }, get('nioui', {}));
  const dataP = import('../data/nioui.js').then((m) => m.default);

  function setup() {
    fermer();
    avantPartie(ctx,
      onlineBanner(ctx, 'nioui', { text: 'Les questions arrivent sur le téléphone de celui qui interroge, et tous les autres ont un buzzer.' }),
      rulesInfo(meta, 'Ou sur un seul téléphone', h('p', null, 'Mots interdits : oui, non, ouais, nan, si, ok… et les hochements de tête !')),
      playersPanel(0),
      h('label', { class: 'field' }, 'Temps à tenir', seg([30, 45, 60, 90].map((v) => ({ value: v, label: v + ' s' })), opts.time, (v) => { opts.time = v; set('nioui', opts); })),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => dataP.then(play) }, '▶ Commencer'));
  }

  function play(questions) {
    const deck = makeDeck('nioui', questions);
    const players = getPlayers();
    const pts = players.map(() => 0);
    const gens = players.map((name, i) => ({ pid: 'p' + i, name, perso: persoLocal(i) }));
    const autre = { pid: 'j', name: 'Joueur suivant', perso: persoLocal(0) };
    let turn = 0, phase = 'ready', q = '', n = 0, won = false, fin = 0;
    fermer();
    table = tablee();
    const vue = ecran = ecranNioui({ now: () => Date.now() }, { agir });
    root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', gens.length > 1 ? table.el : null, vue.el));

    const a = (i) => (gens.length ? gens[i % gens.length] : autre);
    function peindre() {
      const p = a(turn), inter = gens.length > 1 ? a(turn + 1) : null;
      if (gens.length > 1) table.maj(gens.map((x, i) => ({ p: x, nom: x.name, points: pts[i], actif: x === p })));
      vue.maj({ cle: String(turn), p, V: gens.length ? p.name : phase === 'ready' ? 'Le joueur suivant' : 'Le joueur', moi: false, a: phase === 'play' ? inter : null, A: inter ? inter.name : 'Quelqu\'un', inter: phase !== 'ready', chef: true, phase, q, qn: n, won,
        time: opts.time, fin, suiv: inter && phase !== 'ready' ? { p: inter, nom: inter.name } : null, tour: phase === 'ready' && inter ? `${inter.name} prend le téléphone` : '' });
    }
    function agir(type) {
      if (type === 'start') {
        phase = 'play'; q = deck.next(); n = 1; fin = Date.now() + opts.time * 1000; sfx.go();
        timer = countdown({ seconds: opts.time, onTick: (l, s, ch) => { if (!root.isConnected) { timer.stop(); return; } if (ch && s <= 5 && s > 0) sfx.tick(); }, onEnd: () => finir(true) });
      }
      if (type === 'q') { q = deck.next(); n++; sfx.pop(); }
      if (type === 'fail') { finir(false); return; }
      if (type === 'next') { turn++; phase = 'ready'; }
      peindre();
    }
    function finir(oui) {
      if (phase !== 'play') return;
      timer.stop();
      phase = 'result'; won = oui;
      if (won) { sfx.fanfare(); buzz([60, 40, 100]); if (gens.length) pts[turn % gens.length]++; } else { sfx.bad(); buzz([150, 80, 150]); }
      peindre();
    }
    peindre();
  }

  function fermer() {
    if (timer) timer.stop();
    if (ecran) { ecran.destroy(); ecran = null; }
    if (table) { table.destroy(); table = null; }
  }

  setup();
  return fermer;
}
