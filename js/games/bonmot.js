// Le Bon Mot sur un seul téléphone : le module en ligne (js/online/bonmot.js) tourne dans ce téléphone,
// qui affiche toujours la vue du joueur dont c'est le tour (on se passe le téléphone). Seul ou à plusieurs.
import { h, topbar, toggleRow, confirmBox } from '../ui.js';
import { get, set, getPlayers } from '../store.js';
import { playersPanel } from '../players.js';
import { onlineBanner } from '../common.js';
import bonmotOnline, { curPid } from '../online/bonmot.js';
import { loadDico } from '../bonmot-core.js';

const mod = bonmotOnline;

export function start(ctx) {
  const { root, meta } = ctx;
  const opts = Object.assign({}, mod.defaults, { dico: true }, get('bonmot', {}));
  if (opts.len === 'mix') opts.len = 'prog'; // ancien réglage « Mélange »
  const save = () => set('bonmot', opts);
  let stop = null;
  const clear = () => { if (stop) { stop(); stop = null; } };

  // ---------------- Réglages ----------------
  function setup() {
    clear();
    ctx.setGuard(null);
    const startBtn = h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => play() }, '🔠 C\'est parti !');
    loadDico().catch(() => {}); // chargé pendant qu'on règle la partie
    root.replaceChildren(
      topbar(ctx),
      onlineBanner(ctx, 'bonmot', { text: 'Chacun écrit sur son téléphone, à tour de rôle, et tout le monde voit le mot s\'écrire en direct.' }),
      h('div', { class: 'section-title' }, 'Ou sur un seul téléphone'),
      h('div', { class: 'panel rules' }, meta.rules.map((r) => h('p', { html: r }))),
      playersPanel(0),
      mod.settingsForm(opts, (patch) => { Object.assign(opts, patch); save(); }),
      toggleRow('Vérifier avec le dictionnaire', 'Refuse les mots inconnus (le groupe peut quand même les accepter)', opts.dico, (v) => { opts.dico = v; save(); }),
      h('div', { class: 'grow' }),
      startBtn);
  }

  // ---------------- Partie ----------------
  function play() {
    clear();
    const names = getPlayers().length ? getPlayers() : ['Toi'];
    const room = { host: 'p0', players: names.map((n, i) => ({ pid: 'p' + i, name: n, score: 0, on: true })) };
    const hot = names.length > 1;
    // Plus de temps entre deux joueurs : il faut se passer le téléphone.
    const st = { ...opts, gap: hot ? 2600 : 1300, record: get('bonmot-record', 0) };
    const s = mod.init(room, st, {});
    const wrap = h('div', { class: 'col' });
    const quit = async () => { if (await confirmBox('Quitter la partie en cours ?', { ok: 'Quitter' })) setup(); };
    ctx.setGuard('Quitter la partie en cours ?');
    root.replaceChildren(topbar(ctx, { onBack: () => (s.phase === 'end' ? setup() : quit()) }), wrap);
    const g = {
      get me() { return curPid(s) || s.order[0]; },
      isHost: true, hotseat: hot, now: () => Date.now(),
      nameOf: (pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?',
      hostBar: () => h('div', { class: 'row' },
        h('button', { class: 'btn btn-ghost grow', onclick: setup }, '⚙️ Réglages'),
        h('button', { class: 'btn btn-primary grow', onclick: play }, '🔁 Rejouer')),
      send: (a) => { if (mod.action(room, s, g.me, a)) push(); },
    };
    const view = mod.mount(wrap, g);
    let saved = false;
    const push = () => {
      if (!wrap.isConnected) { clear(); return; }
      if (s.phase === 'end' && !saved) {
        saved = true;
        ctx.setGuard(null);
        if (s.chainMode && s.bestChain > get('bonmot-record', 0)) set('bonmot-record', s.bestChain);
      }
      view.update(room, mod.view(room, s, g.me));
    };
    const iv = setInterval(() => { if (mod.tick(room, s)) push(); }, 100);
    stop = () => { clearInterval(iv); view.destroy(); };
    push();
  }

  setup();
  return clear;
}
