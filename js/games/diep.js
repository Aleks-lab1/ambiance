// Diep.io en Local solo : joue seul contre les bots dans les 10 modes de jeu avec toutes les 49 classes,
// et garde ton record personnel. Fait tourner le module en ligne (js/online/diep.js) directement ici.
import { h, topbar, confirmBox, copyView } from '../ui.js';
import { get, set, getPlayers } from '../store.js';
import { loadCss } from '../css.js';
import { onlineBanner, rulesInfo } from '../common.js';
import { diepOnline } from '../online/diep.js';
import { scoreTxt } from '../diep-core.js';

const mod = diepOnline;

export function start(ctx) {
  const { root, meta } = ctx;
  const opts = Object.assign({}, mod.defaults, get('diep', {}));
  const save = () => set('diep', opts);
  let stop = null;
  const clear = () => { if (stop) { stop(); stop = null; } };

  loadCss('tele');

  function setup() {
    clear();
    ctx.setGuard(null);
    const rec = get('diep-record', 0);
    const startBtn = h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => play() }, '🎯 Lancer l\'arène !');
    root.replaceChildren(
      topbar(ctx),
      onlineBanner(ctx, 'diep', { text: 'Affronte tes amis en ligne ou en écran partagé sur la télé dans les 10 modes de Diep.io !' }),
      rulesInfo(meta, 'Ou en solo contre les bots'),
      rec > 0 ? h('div', { class: 'panel center small' }, '🏆 Ton record solo : ', h('b', null, `${scoreTxt(rec)} pts`)) : null,
      mod.settingsForm(opts, (patch) => { Object.assign(opts, patch); save(); }),
      h('div', { class: 'grow' }),
      startBtn,
    );
  }

  async function play() {
    clear();
    await loadCss('tele');
    const names = getPlayers();
    const monNom = (names && names[0]) || 'Toi';
    const room = {
      host: 'p0',
      players: [{ pid: 'p0', name: monNom, score: 0, on: true }],
    };
    const s = mod.init(room, { ...opts }, {});
    const wrap = h('div', { class: 'col' });
    const quit = async () => { if (await confirmBox('Quitter la partie en cours ?', { ok: 'Quitter' })) setup(); };
    ctx.setGuard('Quitter la partie en cours ?');
    root.replaceChildren(topbar(ctx, { onBack: () => (s.phase === 'end' ? setup() : quit()) }), wrap);

    const g = {
      me: 'p0', isHost: true, hotseat: false, now: () => Date.now(),
      nameOf: (pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?',
      partieLocale: () => s,
      menu: () => quit(),
      pleinEcran: () => document.documentElement.requestFullscreen ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}) : Promise.resolve(),
      hostBar: () => h('div', { class: 'row' },
        h('button', { class: 'btn btn-ghost grow', onclick: setup }, '⚙️ Réglages'),
        h('button', { class: 'btn btn-primary grow', onclick: play }, '🔁 Rejouer')),
      send: (a) => { if (mod.action(room, s, 'p0', a)) push(); },
      vite: (a) => { if (mod.action(room, s, 'p0', a)) push(); },
      rapide: () => true,
    };

    const view = mod.mount(wrap, g);
    let saved = false, raf = 0, lastTs = 0;

    const push = () => {
      if (!wrap.isConnected) { clear(); return; }
      const moi = s.world && s.world.tanks.find((t) => t.pid === 'p0');
      if (moi && moi.record > get('diep-record', 0)) set('diep-record', Math.round(moi.record));
      if (s.phase === 'end' && !saved) {
        saved = true;
        ctx.setGuard(null);
      }
      view.update(room, copyView(mod.view(room, s, 'p0')));
    };

    const tick = (ts) => {
      raf = requestAnimationFrame(tick);
      if (!wrap.isConnected) { clear(); return; }
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 1 / 60;
      lastTs = ts;
      if (document.visibilityState === 'hidden') return;
      if (mod.frame(room, s, dt, {})) push();
    };
    raf = requestAnimationFrame(tick);

    stop = () => {
      cancelAnimationFrame(raf);
      view.destroy();
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
    };
    push();
  }

  setup();
  return clear;
}
