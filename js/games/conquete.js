// La conquête (Paper.io) en Local, seul sur ton téléphone ou ton ordinateur, contre des robots, avec ton personnage.
// Le même jeu qu'en ligne : on fait tourner le module en ligne (js/online/conquete.js) directement ici, comme Slither.io
// en Local (js/games/slither.js). Ton téléphone fait « l'hôte » : il lit sa partie sans réseau, aucun message.
// Plusieurs joueurs chacun sur son téléphone : « En ligne » (bandeau de l'écran de réglages).
import { h, topbar, confirmBox, copyView } from '../ui.js';
import { get, set, getPlayers, getName, setName } from '../store.js';
import { loadCss } from '../css.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { lirePerso } from '../perso.js';
import { conqueteOnline } from '../online/conquete.js';

const mod = conqueteOnline;
// En Local, on joue contre des robots (sans eux, personne à couper ni à fuir) ; réglable, 0 = seul sur la carte.
const BOTS_LOCAL = 4;

export function start(ctx) {
  const { root, meta } = ctx;
  const opts = Object.assign({}, mod.defaults, { bots: BOTS_LOCAL }, get('conquete', {}));
  const save = () => set('conquete', opts);
  let stop = null;
  const clear = () => { if (stop) { stop(); stop = null; } };

  // Charge tele.css d'avance (styles de la manette plein écran .mt, de la carte et du podium).
  loadCss('tele');

  // ---------------- Réglages ----------------
  function setup() {
    clear();
    ctx.setGuard(null);
    const names = getPlayers();
    const nomIn = h('input', {
      class: 'input', type: 'text', maxlength: '16', value: getName() || (names && names[0]) || '',
      placeholder: 'Ton prénom', 'aria-label': 'Ton prénom', autocomplete: 'off',
      onkeydown: (e) => { if (e.key === 'Enter') lancer(); },
    });
    const lancer = () => {
      const nom = (nomIn.value || '').replace(/\s+/g, ' ').trim().slice(0, 16);
      if (nom) setName(nom);
      play(nom || 'Toi');
    };
    avantPartie(ctx,
      onlineBanner(ctx, 'conquete', { text: 'Chacun sur son téléphone, sur la même carte : un joueur crée la partie, les autres la rejoignent avec le code.' }),
      rulesInfo(meta, 'Comment on joue ?'),
      h('div', { class: 'panel col' },
        h('label', { class: 'field' }, 'Ton prénom (écrit sur ton personnage)', nomIn),
        h('button', { class: 'btn btn-soft btn-block', onclick: () => ctx.open('perso') }, '🙂 Mon personnage'),
        mod.settingsForm(opts, (patch) => { Object.assign(opts, patch); save(); })),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: lancer }, '🗺️ Jouer'));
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
    wrap.__partie = () => ({ room, s });   // pour les tests

    const g = {
      me: 'p0', isHost: true, hotseat: false, now: () => Date.now(),
      nameOf: (pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?',
      partieLocale: () => s,
      menu: () => quit(),
      pleinEcran: () => document.documentElement.requestFullscreen ? document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}) : Promise.resolve(),
      hostBar: () => h('div', { class: 'row' },
        h('button', { class: 'btn btn-ghost grow', onclick: setup }, '🏠 Réglages'),
        h('button', { class: 'btn btn-primary grow', onclick: () => play(nomJoueur) }, '🔁 Rejouer')),
      send: (a) => { if (mod.action(room, s, 'p0', a)) push(); },
      vite: (a) => { if (mod.action(room, s, 'p0', a)) push(); },
      rapide: () => true,
    };

    const view = mod.mount(wrap, g);
    let raf = 0, lastTs = 0;

    const push = () => {
      if (!wrap.isConnected) { clear(); return; }
      if (s.phase === 'end') ctx.setGuard(null);
      view.update(room, copyView(mod.view(room, s, 'p0')));
    };

    const tick = (ts) => {
      raf = requestAnimationFrame(tick);
      if (!wrap.isConnected) { clear(); return; }
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 1 / 60;
      lastTs = ts;
      if (document.visibilityState === 'hidden') { lastTs = 0; return; }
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
