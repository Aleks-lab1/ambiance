// Diep.io en Local solo : vrai menu Diep.io (arène vivante en arrière-plan, rangée des 10 modes colorés en haut,
// titre diep.io, pseudo + Jouer, modale Options, bouton Jouer en ligne et règles Info repliées).
import { h, topbar, confirmBox, copyView, modal, setText, seg } from '../ui.js';
import { get, set, getPlayers } from '../store.js';
import { loadCss } from '../css.js';
import { rulesInfo } from '../common.js';
import { diepOnline } from '../online/diep.js';
import {
  MODES, modeInfo, XP_CHOIX, BOTS_CHOIX, BOTS_DEFAUT, TEMPS_CHOIX, SCORE_CHOIX,
  creerMonde, pas, scoreTxt,
} from '../diep-core.js';
import { creerRenduDiep } from '../diep-art.js';

const mod = diepOnline;

export function start(ctx) {
  const { root, meta } = ctx;
  const opts = Object.assign({}, mod.defaults, get('diep', {}));
  const save = () => set('diep', opts);
  let stop = null;
  const clear = () => { if (stop) { stop(); stop = null; } };

  loadCss('tele');

  // ---------------- Menu d'accueil fidèle au vrai diep.io ----------------
  function setup() {
    clear();
    ctx.setGuard(null);
    const rec = get('diep-record', 0);
    const names = getPlayers();
    const defaultPseudo = get('diep-pseudo', (names && names[0]) || 'Toi');

    // Arène animée en direct en arrière-plan (bots qui combattent dans le Pentagon Nest !)
    const bgBox = h('div', { class: 'dp-menu-bg' });
    const bgRendu = creerRenduDiep(bgBox);
    const bgMonde = creerMonde([], 8, { mode: opts.mode === 'maze' ? 'maze' : 'ffa', bots: 8 });
    // Placer les bots autour du centre pour que l'arrière-plan soit vivant immédiatement
    for (let i = 0; i < bgMonde.tanks.length; i++) {
      const t = bgMonde.tanks[i];
      const a = (i / Math.max(1, bgMonde.tanks.length)) * Math.PI * 2;
      t.x = bgMonde.nest.x + Math.cos(a) * 420;
      t.y = bgMonde.nest.y + Math.sin(a) * 420;
    }

    const modeDesc = h('div', { class: 'dp-menu-desc' }, modeInfo(opts.mode).desc);
    const modeBtns = new Map();
    const modesBar = h('div', { class: 'dp-menu-modes' }, ...MODES.map((m) => {
      const b = h('button', {
        class: 'dp-mode-btn' + (m.id === opts.mode ? ' active' : ''),
        style: `--mc:${m.color}`,
        onclick: () => {
          opts.mode = m.id;
          if (m.id === 'sandbox') opts.bots = 0;
          else if (opts.bots === 0) opts.bots = BOTS_DEFAUT;
          save();
          for (const [id, el] of modeBtns) el.classList.toggle('active', id === m.id);
          setText(modeDesc, m.desc);
        },
      }, m.nom);
      modeBtns.set(m.id, b);
      return b;
    }));

    const pseudoIn = h('input', {
      class: 'dp-menu-input',
      type: 'text',
      maxlength: '15',
      value: defaultPseudo,
      placeholder: 'Ton pseudo…',
      'aria-label': 'Ton pseudo',
      onkeydown: (e) => { if (e.key === 'Enter') lancer(); },
    });

    const lancer = () => {
      const p = (pseudoIn.value || '').trim() || 'Toi';
      set('diep-pseudo', p);
      play(p);
    };

    const ouvrirOptions = () => {
      const mi = modeInfo(opts.mode);
      const body = h('div', { class: 'col' },
        h('label', { class: 'field' }, 'Vitesse d\'XP', seg(XP_CHOIX.map((n) => ({ value: n, label: n === 1 ? '×1 (Classique)' : `×${n}` })), opts.xp, (v) => { opts.xp = v; save(); })),
        h('label', { class: 'field' }, 'Bots IA', seg(BOTS_CHOIX.map((n) => ({ value: n, label: n ? String(n) : 'Aucun' })), opts.bots, (v) => { opts.bots = v; save(); })),
        mi.teams > 0 ? h('label', { class: 'field' }, 'Équipes (multijoueur)', seg([
          { value: 'equilibre', label: 'Équilibrer' },
          { value: 'ensemble', label: 'Tous ensemble' },
        ], opts.equipes, (v) => { opts.equipes = v; save(); })) : null,
        mi.open ? h('label', { class: 'field' }, 'Limite de temps', seg(TEMPS_CHOIX.map((n) => ({ value: n, label: n ? `${n} min` : 'Aucune' })), opts.temps, (v) => { opts.temps = v; save(); })) : null,
        mi.open ? h('label', { class: 'field' }, 'Score cible', seg(SCORE_CHOIX.map((n) => ({ value: n, label: n ? scoreTxt(n) : 'Aucun' })), opts.scoreBut, (v) => { opts.scoreBut = v; save(); })) : null,
      );
      modal({ title: `⚙️ Options — ${mi.nom}`, content: body, actions: [{ label: 'Fermer', cls: 'btn-primary' }] });
    };

    const backBtn = h('button', { class: 'dp-menu-back', 'aria-label': 'Retour', onclick: () => ctx.back() }, '←');
    const infoRow = rulesInfo(meta, '');

    const menuWrap = h('div', { class: 'dp-menu' },
      bgBox,
      h('div', { class: 'dp-menu-top' }, backBtn, modesBar, infoRow),
      h('div', { class: 'dp-menu-center' },
        h('h1', { class: 'dp-menu-logo' }, 'diep.io'),
        modeDesc,
        h('div', { class: 'dp-menu-play-row' },
          pseudoIn,
          h('button', { class: 'dp-menu-go btn-big', onclick: lancer }, 'Jouer'),
        ),
        h('div', { class: 'dp-menu-sub-row' },
          h('button', { class: 'dp-menu-pill', onclick: () => ctx.open('online', { create: true, game: 'diep' }) }, '🌐 Jouer en ligne'),
          h('button', { class: 'dp-menu-pill', onclick: ouvrirOptions }, '⚙️ Options'),
          rec > 0 ? h('span', { class: 'dp-menu-rec' }, `🏆 Record : ${scoreTxt(rec)}`) : null,
        ),
      ),
    );
    root.replaceChildren(menuWrap);

    let raf = 0, lastTs = 0;
    const tickBg = (ts) => {
      raf = requestAnimationFrame(tickBg);
      if (!menuWrap.isConnected) { clear(); return; }
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 1 / 60;
      lastTs = ts;
      if (document.visibilityState === 'hidden') return;
      pas(bgMonde, dt);
      const cx = bgMonde.nest.x + Math.cos(bgMonde.t * 0.14) * 320;
      const cy = bgMonde.nest.y + Math.sin(bgMonde.t * 0.11) * 260;
      bgRendu.peindreCamera(bgMonde, cx, cy);
    };
    raf = requestAnimationFrame(tickBg);

    stop = () => {
      cancelAnimationFrame(raf);
      bgRendu.destroy();
    };
  }

  // ---------------- Partie solo locale ----------------
  async function play(monNom = 'Toi') {
    clear();
    await loadCss('tele');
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
        h('button', { class: 'btn btn-ghost grow', onclick: setup }, '⚙️ Menu'),
        h('button', { class: 'btn btn-primary grow', onclick: () => play(monNom) }, '🔁 Rejouer')),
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
