// UNO en Local : contre des robots (1 à 3) ou en se passant le téléphone (avec écran de confidentialité entre chaque tour).
// Réutilise exactement la logique et l'interface du module en ligne (js/online/uno.js).
import { h, topbar, seg, confirmBox, copyView } from '../ui.js';
import { get, set, getPlayers, getName } from '../store.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { playersPanel } from '../players.js';
import { persoLocal } from '../partie.js';
import { lirePerso } from '../perso.js';
import { choisirCoupBot } from '../uno-core.js';
import { unoOnline } from '../online/uno.js';

const NOMS_BOTS = ['Léo', 'Mia', 'Noé', 'Zoé', 'Milo', 'Inès'];

export function start(ctx) {
  const { root, meta } = ctx;
  const st = Object.assign(
    { mode: 'bots', bots: 3, level: 'malin', goal: 1, cumul: true, pioche: 'une', memeChiffre: false },
    get('uno', {}),
  );
  const save = () => set('uno', st);
  let stop = null;
  const clear = () => { if (stop) { stop(); stop = null; } };

  function setup() {
    clear();
    ctx.setGuard(null);
    const panelBots = st.mode === 'bots' ? [
      h('label', { class: 'field' }, 'Nombre de robots', seg([1, 2, 3].map((n) => ({ value: n, label: String(n) })), st.bots, (v) => { st.bots = v; save(); })),
      h('label', { class: 'field' }, 'Niveau des robots', seg([
        { value: 'cool', label: 'Cool' },
        { value: 'malin', label: 'Malin' },
      ], st.level, (v) => { st.level = v; save(); })),
    ] : [
      playersPanel(2),
      h('p', { class: 'muted small' }, 'Un écran cache les cartes entre chaque tour pour se passer le téléphone sans tricher.'),
    ];

    avantPartie(ctx,
      onlineBanner(ctx, 'uno', { text: 'Chacun ses cartes sur son téléphone, ou en grand sur la télé (TV Mode) !' }),
      rulesInfo(meta, 'Ou sur un seul téléphone'),
      h('div', { class: 'panel col' },
        h('label', { class: 'field' }, 'Façon de jouer', seg([
          { value: 'bots', label: 'Contre des robots' },
          { value: 'passe', label: 'Se passer le téléphone' },
        ], st.mode, (v) => { st.mode = v; save(); setup(); })),
        ...panelBots,
        unoOnline.settingsForm(st, (patch) => { Object.assign(st, patch); save(); })),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: play }, '🃏 Jouer'));
  }

  function play() {
    clear();
    const isBots = st.mode === 'bots';
    let players;
    if (isBots) {
      const moi = getName() || (getPlayers() && getPlayers()[0]) || 'Toi';
      players = [{ pid: 'p0', name: moi, score: 0, on: true, perso: lirePerso() }];
      for (let i = 0; i < st.bots; i++) {
        players.push({ pid: 'b' + i, name: NOMS_BOTS[i], score: 0, on: true, bot: true, perso: persoLocal(i + 1) });
      }
    } else {
      const names = getPlayers();
      const liste = names.length >= 2 ? names.slice(0, 10) : ['Joueur 1', 'Joueur 2'];
      players = liste.map((n, i) => ({ pid: 'p' + i, name: n, score: 0, on: true, perso: persoLocal(i) }));
    }

    const room = { host: players[0].pid, players };
    const s = unoOnline.init(room, { goal: st.goal, cumul: st.cumul, pioche: st.pioche, memeChiffre: !!st.memeChiffre }, {});
    const wrap = h('div', { class: 'col' });
    const quit = async () => { if (await confirmBox('Quitter la partie en cours ?', { ok: 'Quitter' })) setup(); };
    ctx.setGuard('Quitter la partie en cours ?');
    root.replaceChildren(topbar(ctx, { onBack: () => (s.phase === 'end' ? setup() : quit()) }), wrap);
    wrap.__partie = () => ({ room, s });

    const g = {
      get me() { return isBots ? 'p0' : s.cur; },
      isHost: true,
      local: true,
      hotseat: !isBots,
      now: () => Date.now(),
      nameOf: (pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?',
      hostBar: () => h('div', { class: 'row' },
        h('button', { class: 'btn btn-soft grow', onclick: setup }, 'Réglages'),
        h('button', { class: 'btn btn-primary grow', onclick: play }, '🔁 Rejouer')),
      send: (a) => { if (unoOnline.action(room, s, g.me, a)) push(); },
    };

    const view = unoOnline.mount(wrap, g);
    let botTimer = 0;
    let contreTimer = 0;

    function planifierBots() {
      clearTimeout(botTimer);
      clearTimeout(contreTimer);
      if (!isBots || !wrap.isConnected || s.phase !== 'play') return;

      // Si le joueur humain a oublié de crier UNO, un robot peut le piéger après un délai raisonnable.
      if (s.unoVulnerable === 'p0') {
        const delai = st.level === 'cool' ? 4200 : 2400;
        contreTimer = setTimeout(() => {
          if (!wrap.isConnected || s.phase !== 'play' || s.unoVulnerable !== 'p0') return;
          const attrapeur = room.players.find((p) => p.bot);
          if (attrapeur && Math.random() < (st.level === 'cool' ? 0.5 : 0.85)) {
            if (unoOnline.action(room, s, attrapeur.pid, { type: 'contre' })) push();
          }
        }, delai);
      }

      const courant = room.players.find((p) => p.pid === s.cur);
      if (!courant || !courant.bot) return;
      const attente = s.drawnId ? 650 : 850 + Math.floor(Math.random() * 450);
      botTimer = setTimeout(() => {
        if (!wrap.isConnected || s.phase !== 'play' || s.cur !== courant.pid) return;
        const idx = s.order.indexOf(courant.pid);
        const nextPid = s.order[(idx + s.dir + s.order.length) % s.order.length];
        const coup = choisirCoupBot({
          hand: s.hands[courant.pid] || [],
          top: s.discard[s.discard.length - 1],
          color: s.color,
          pendingDraw: s.pendingDraw,
          cumul: s.st.cumul,
          drawnId: s.drawnId,
          nextCount: (s.hands[nextPid] || []).length,
          level: st.level,
          unoCalled: !!s.unoCall[courant.pid],
          memeChiffre: !!s.st.memeChiffre,
        });
        if (unoOnline.action(room, s, courant.pid, coup)) push();
      }, attente);
    }

    const push = () => {
      if (!wrap.isConnected) { clear(); return; }
      if (s.phase === 'end') ctx.setGuard(null);
      view.update(room, copyView(unoOnline.view(room, s, g.me)));
      planifierBots();
    };

    const iv = setInterval(() => {
      if (!wrap.isConnected) { clear(); return; }
      if (unoOnline.tick(room, s)) push();
    }, 250);

    stop = () => {
      clearTimeout(botTimer);
      clearTimeout(contreTimer);
      clearInterval(iv);
      view.destroy();
    };

    push();
  }

  setup();
  return clear;
}
