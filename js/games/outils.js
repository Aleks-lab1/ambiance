// Boîte à outils sur un seul téléphone : les mêmes outils qu'en ligne (js/online/hasard.js), tenus par celui qui a le téléphone.
import { h, toast } from '../ui.js';
import { get, set, getPlayers } from '../store.js';
import { editPlayers } from '../players.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { persoLocal } from '../partie.js';
import { outils } from '../hasard-vue.js';
import { outilsOnline } from '../online/hasard.js';

export function start(ctx) {
  const joueurs = (noms, pts = []) => noms.map((name, i) => ({ pid: 'p' + i, name, score: pts[i] || 0, on: true, perso: persoLocal(i) }));
  const garde = get('counter', null), noms = getPlayers().length ? getPlayers() : ['Joueur 1', 'Joueur 2'];
  const room = { host: 'p0', players: Array.isArray(garde) && garde.length ? joueurs(garde.map((d) => d.n), garde.map((d) => d.s)) : joueurs(noms) };
  const s = outilsOnline.init(room, {});
  s.tab = get('outils-tab', 'des');
  s.dice.n = get('dice-n', 2); s.dice.vals = Array.from({ length: s.dice.n }, (_, i) => 1 + (i % 6));
  s.teams.n = get('teams-n', 2);
  s.chrono.secs = get('chrono-s', 60); s.chrono.left = s.chrono.secs * 1000;

  const nomDe = (pid) => room.players.find((p) => p.pid === pid).name;
  const O = outils({ now: () => Date.now() }, { agir, plus: () => h('button', { class: 'btn', onclick: reprendre }, 'Reprendre les joueurs') });
  const peindre = () => O.maj(JSON.parse(JSON.stringify(outilsOnline.view(room, s))), { chef: true, nom: nomDe, gens: room.players.map((p) => ({ p, nom: p.name, moi: false })) });

  async function agir(a) {
    if (a.type === 'teams') {
      let l = getPlayers();
      if (l.length < s.teams.n) { toast('Ajoute d\'abord les joueurs'); l = await editPlayers(); if (l.length < s.teams.n) return; }
      if (l.join('|') !== room.players.map((p) => p.name).join('|')) changer(l);
    }
    if (!outilsOnline.action(room, s, 'p0', a)) return;
    s.dice.by = null; s.coin.by = null; // on sait qui tient le téléphone
    set('outils-tab', s.tab); set('dice-n', s.dice.n); set('teams-n', s.teams.n); set('chrono-s', s.chrono.secs);
    if (a.type === 'score' || a.type === 'zero') garder();
    peindre();
  }
  const garder = () => set('counter', room.players.map((p) => ({ n: p.name, s: p.score })));
  function changer(l) {
    const avant = new Map(room.players.map((p) => [p.name, p.score]));
    room.players = joueurs(l, l.map((n) => avant.get(n) || 0));
    s.teams.list = null;
    garder();
  }
  function reprendre() {
    const l = getPlayers();
    if (!l.length) { toast('Aucun joueur dans la liste'); return; }
    changer(l); peindre();
  }

  avantPartie(ctx, rulesInfo(ctx.meta), O.el,
    onlineBanner(ctx, 'outils', { title: '🌐 Outils partagés en ligne', text: 'Le chef choisit l\'outil : dés, pièce, équipes, chrono et points s\'affichent sur tous les téléphones.' }));
  peindre();
  const iv = setInterval(() => { if (outilsOnline.tick(room, s)) peindre(); }, 200);
  return () => { clearInterval(iv); O.destroy(); };
}
