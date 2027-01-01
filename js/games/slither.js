// Slither.io en Local solo : joue seul sur ton téléphone ou ordinateur contre les bots, avec ton personnage saucisse
// personnalisé, et garde ton record personnel. Menu d'accueil : js/slither-menu.js. Fait tourner le module en ligne (js/online/slither.js) directement ici.
import { h, topbar, confirmBox, copyView, modal } from '../ui.js';
import { get, set, getPlayers, getName, setName } from '../store.js';
import { loadCss } from '../css.js';
import { lirePerso } from '../perso.js';
import { slitherOnline } from '../online/slither.js';
import { tailleTxt, REGLAGES } from '../slither-core.js';
import { creerMenuSlither } from '../slither-menu.js';
import { rangeeSouris } from '../online/souris.js';

const mod = slitherOnline;

export function start(ctx) {
  const { root, meta } = ctx;
  const opts = Object.assign({}, mod.defaults, get('slither', {}));
  const save = () => set('slither', opts);
  let stop = null;
  const clear = () => { if (stop) { stop(); stop = null; } };

  // Charge tele.css d'avance (styles de la manette plein écran .mt).
  loadCss('tele');

  // ---------------- Menu d'accueil (nappe vivante, titre en ketchup, sa saucisse sur l'assiette) ----------------
  function setup() {
    clear();
    ctx.setGuard(null);
    const rec = get('slither-record', 0);
    const names = getPlayers();
    const nomIn = h('input', {
      class: 'sl-menu-nom', type: 'text', maxlength: '16', value: getName() || (names && names[0]) || '',
      placeholder: 'Ton prénom', 'aria-label': 'Ton prénom', autocomplete: 'off',
      onkeydown: (e) => { if (e.key === 'Enter') lancer(); },
    });
    const lancer = () => {
      const nom = (nomIn.value || '').replace(/\s+/g, ' ').trim().slice(0, 16);
      if (nom) setName(nom);
      play(nom || 'Toi');
    };
    const ouvrirOptions = () => modal({
      title: '⚙️ Options',
      content: h('div', { class: 'col' }, mod.settingsForm(opts, (patch) => { Object.assign(opts, patch); save(); }), rangeeSouris()),
      actions: [{ label: 'Fermer', cls: 'btn-primary' }],
    });
    const menu = creerMenuSlither({
      meta,
      onBack: () => ctx.exit(),
      centerSlot: h('div', { class: 'sl-menu-row' }, nomIn, h('button', { class: 'sl-menu-go', onclick: lancer }, 'Jouer')),
      subSlot: h('div', { class: 'sl-menu-sub' },
        h('button', { class: 'sl-menu-pill', onclick: () => ctx.open('online', { create: true, game: 'slither' }) }, '🌐 Jouer en ligne'),
        h('button', { class: 'sl-menu-pill', onclick: ouvrirOptions }, '⚙️ Options'),
        h('button', { class: 'sl-menu-pill', onclick: () => ctx.open('perso') }, '🙂 Mon perso'),
        rec > REGLAGES.depart ? h('span', { class: 'sl-menu-rec' }, `🏆 Record : ${tailleTxt(rec)}`) : null),
    });
    root.replaceChildren(menu.el);
    stop = () => menu.destroy();
  }

  // ---------------- Partie solo locale ----------------
  async function play(nomJoueur = '') {
    clear();
    await loadCss('tele');
    const names = getPlayers();
    const monNom = nomJoueur || (names && names[0]) || 'Toi';
    const room = { local: true,
      host: 'p0',
      players: [{ pid: 'p0', name: monNom, score: 0, on: true, perso: lirePerso() }],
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
        h('button', { class: 'btn btn-ghost grow', onclick: setup }, '🏠 Menu'),
        h('button', { class: 'btn btn-primary grow', onclick: () => play(nomJoueur) }, '🔁 Rejouer')),
      send: (a) => { if (mod.action(room, s, 'p0', a)) push(); },
      vite: (a) => { if (mod.action(room, s, 'p0', a)) push(); },
      rapide: () => true,
    };

    const view = mod.mount(wrap, g);
    let saved = false, raf = 0, lastTs = 0;

    const push = () => {
      if (!wrap.isConnected) { clear(); return; }
      const moi = s.world && s.world.e[0];
      if (moi && moi.record > get('slither-record', 0)) set('slither-record', Math.round(moi.record));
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
