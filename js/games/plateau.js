// Versions « un seul téléphone » : Bataille navale (contre le téléphone), Memory et Yam's (chacun son tour).
import { h, topbar, seg, copyView } from '../ui.js';
import { get, set, getPlayers } from '../store.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { playersPanel } from '../players.js';
import { lirePerso } from '../perso.js';
import { aiShot } from '../plateau-core.js';
import { persoLocal } from '../partie.js';
import { batailleOnline, memoryOnline, yamsOnline } from '../online/plateau.js';

/**
 * Fait tourner un jeu « en ligne » chacun son tour sur un seul téléphone :
 * le téléphone affiche toujours la vue du joueur dont c'est le tour.
 */
function hotseat(ctx, mod, st, onExit) {
  const names = getPlayers().length ? getPlayers() : ['Toi'];
  const room = { host: 'p0', players: names.map((n, i) => ({ pid: 'p' + i, name: n, score: 0, on: true, perso: persoLocal(i) })) };
  const s = mod.init(room, st, {});
  const wrap = h('div', { class: 'col grow' });
  ctx.root.replaceChildren(topbar(ctx, { onBack: onExit }), wrap);
  const g = {
    get me() { return s.cur || 'p0'; }, isHost: true, ici: true, hotseat: names.length > 1, now: () => Date.now(),
    nameOf: (pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?',
    hostBar: () => h('div', { class: 'row' }, h('button', { class: 'btn btn-soft grow', onclick: onExit }, 'Réglages'), h('button', { class: 'btn btn-primary grow', onclick: () => hotseat(ctx, mod, st, onExit) }, '🔁 Rejouer')),
    send: (a) => { if (mod.action(room, s, g.me, a)) push(); },
  };
  const view = mod.mount(wrap, g);
  const push = () => { if (wrap.isConnected) view.update(room, copyView(mod.view(room, s, g.me))); };
  const iv = setInterval(() => { if (!wrap.isConnected) { clearInterval(iv); view.destroy(); return; } if (mod.tick && mod.tick(room, s)) push(); }, 200);
  push();
}

// ---------------- Memory ----------------
export const memory = {
  start(ctx) {
    const { root, meta } = ctx;
    const st = Object.assign({ pairs: 10 }, get('memory', {}));
    const setup = () => avantPartie(ctx,
      onlineBanner(ctx, 'memory', { text: 'Chacun retourne les cartes depuis son téléphone, à tour de rôle.' }),
      rulesInfo(meta, 'Ou sur un seul téléphone'), playersPanel(0),
      h('label', { class: 'field' }, 'Nombre de paires', seg([8, 10, 12, 15].map((n) => ({ value: n, label: String(n) })), st.pairs, (v) => { st.pairs = v; set('memory', st); })),
      h('div', { class: 'grow' }), h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => hotseat(ctx, memoryOnline, st, setup) }, '🧩 Jouer'));
    setup();
  },
};

// ---------------- Yam's ----------------
export const yams = {
  start(ctx) {
    const { root, meta } = ctx;
    const setup = () => avantPartie(ctx,
      onlineBanner(ctx, 'yams', { text: 'Chacun lance les dés sur son téléphone, la feuille de score est partagée.' }),
      rulesInfo(meta, 'Ou sur un seul téléphone'), playersPanel(0),
      h('p', { class: 'muted small' }, 'Avec une liste de joueurs, on se passe le téléphone à chaque tour.'),
      h('div', { class: 'grow' }), h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => hotseat(ctx, yamsOnline, {}, setup) }, '🎲 Jouer'));
    setup();
  },
};

// ---------------- Bataille navale contre le téléphone ----------------
export const bataille = {
  start(ctx) {
    const { root, meta } = ctx;
    let arret = () => {};
    const setup = () => { arret(); avantPartie(ctx,
      onlineBanner(ctx, 'bataille', { text: 'Chacun sa flotte sur son téléphone. Le gagnant reste et affronte le suivant !' }),
      rulesInfo(meta, 'Ou contre le téléphone'),
      h('p', { class: 'center muted' }, `🏅 Victoires contre le téléphone : ${get('bn-wins', 0)}`),
      h('div', { class: 'grow' }), h('button', { class: 'btn btn-primary btn-big btn-block', onclick: jouer }, '🚢 Jouer')); };
    /** Le module en ligne, avec un seul joueur : le téléphone est l'autre capitaine. */
    function jouer() {
      arret();
      const mod = batailleOnline, moi = lirePerso();
      const room = { host: 'p0', players: [{ pid: 'p0', name: 'Toi', score: 0, on: true, perso: moi }, { pid: 'p1', name: 'Le téléphone', score: 0, on: true, perso: { couleur: moi.couleur === 'violet' ? 'orange' : 'violet' } }] };
      const s = mod.init(room), wrap = h('div', { class: 'col grow' });
      root.replaceChildren(topbar(ctx, { onBack: setup }), wrap);
      let tour = 0, fini = false;
      const agir = (pid, a) => { if (mod.action(room, s, pid, a)) pousser(); };
      const g = { me: 'p0', isHost: true, ici: true, hotseat: false, now: () => Date.now(), nameOf: (pid) => (pid === 'p0' ? 'Toi' : 'Le téléphone'), send: (a) => agir('p0', a) };
      const vue = mod.mount(wrap, g);
      function pousser() {
        vue.update(room, copyView(mod.view(room, s, 'p0')));
        if (s.phase === 'over' && !fini && s.winner === s.duo.indexOf('p0')) set('bn-wins', get('bn-wins', 0) + 1);
        fini = s.phase === 'over';
        clearTimeout(tour);
        const k = s.duo.indexOf('p1');
        if (s.phase === 'place' && !s.ready[k]) { s.ready[k] = true; pousser(); } else if (s.phase === 'play' && s.turn === k) tour = setTimeout(() => { if (wrap.isConnected) agir('p1', { type: 'fire', i: aiShot(s.shots[1 - k]) }); }, 1250);
      }
      arret = () => { clearTimeout(tour); vue.destroy(); arret = () => {}; };
      pousser();
    }
    setup();
    return () => arret();
  },
};
