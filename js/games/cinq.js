// 3 en 5 secondes.
import { h, topbar } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { makeDeck, getPlayers } from '../store.js';
import { playersPanel } from '../players.js';
import { sfx, buzz } from '../sfx.js';
import { monde, persoLocal } from '../partie.js';
import { tablee } from '../plateau-vue.js';
import { ecranCinq } from '../oral-vue.js';

export function start(ctx) {
  const { root, meta } = ctx;
  let timer = null, ecran = null, table = null;
  const autre = h('button', { class: 'btn btn-ghost btn-sm' }, 'Autre consigne');
  const dataP = import('../data/cinq.js').then((m) => m.default);

  function setup() {
    fermer();
    avantPartie(ctx,
      onlineBanner(ctx, 'cinq', { text: 'Le chrono s\'affiche sur tous les téléphones et les autres jugent sur le leur.' }),
      rulesInfo(meta),
      playersPanel(0),
      h('p', { class: 'muted small' }, 'Avec une liste de joueurs, l\'appli désigne qui joue et compte les points.'),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => dataP.then(play) }, '▶ Commencer'));
  }

  function play(prompts) {
    const deck = makeDeck('cinq', prompts), players = getPlayers(), pts = players.map(() => 0);
    const gens = players.map((name, i) => ({ pid: 'p' + i, name, perso: persoLocal(i) })), seul = { pid: 'j', name: '', perso: persoLocal(0) };
    let turn = Math.floor(Math.random() * Math.max(1, players.length)), n = 0, phase = 'ready', q = deck.next(), fin = 0, ok = null;
    fermer();
    table = tablee();
    const vue = ecran = ecranCinq({ now: () => Date.now() }, { agir });
    root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', gens.length > 1 ? table.el : null, vue.el, h('div', { class: 'c5s-autre' }, autre)));

    function peindre() {
      const p = gens.length ? gens[turn % gens.length] : seul, s = gens.length > 1 ? gens[(turn + 1) % gens.length] : null;
      if (gens.length > 1) table.maj(gens.map((x, i) => ({ p: x, nom: x.name, points: pts[i], actif: x === p })));
      vue.maj({ cle: String(n), p, N: p.name, ici: true, phase, q, fin, ok, jures: null, faits: [], votes: null, mien: null, suiv: s ? { p: s, nom: s.name } : null, tour: '' });
      autre.hidden = phase !== 'ready';
    }
    function agir(type, oui) {
      if (type === 'go') { phase = 'run'; fin = Date.now() + 5000; sfx.go(); timer = setTimeout(() => { if (!root.isConnected) return; phase = 'judge'; sfx.end(); buzz([200, 80, 200]); peindre(); }, 5000); }
      if (type === 'judge') { phase = 'result'; ok = oui; if (ok) { sfx.ok(); if (gens.length) pts[turn % gens.length]++; } else sfx.bad(); }
      if (type === 'next') { turn++; n++; q = deck.next(); phase = 'ready'; }
      peindre();
    }
    autre.onclick = () => { q = deck.next(); sfx.swoosh(); peindre(); };
    peindre();
  }

  function fermer() {
    clearTimeout(timer);
    if (ecran) { ecran.destroy(); ecran = null; }
    if (table) { table.destroy(); table = null; }
  }

  setup();
  return fermer;
}
