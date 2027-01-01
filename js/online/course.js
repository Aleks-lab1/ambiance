// La Grande Course (TV Mode seulement) : la télé montre une piste, un couloir par joueur, avec les bonshommes mous
// de Dans la foule (une couleur par joueur). Chacun TAPE le plus vite possible sur son téléphone pour faire courir le
// sien. Taper avant « Partez ! » = faux départ : il glisse et repart en retard. 3 manches (réglable), points 3-2-1.
// Jeu en temps réel : la télé fait tourner la partie (room.tvHost) et appelle frame() à chaque image ; les téléphones
// n'envoient que leur nombre de tapes de la manche (cumulé, au plus ~12 fois par seconde).
import { h, setText, seg } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { addScore, activePids, endScreen, TV_PID, tvSay, tvStage } from './kit.js';
import { modeDe, monde } from '../partie.js';
import { drawGuy, drawAvatar, palette, tint, INK } from '../foule-art.js';
import { ratioDessin } from './tele-qualite.js';

/** Une couleur par joueur (16 au plus), dans l'ordre d'arrivée dans la partie. */
export const COULEURS_COURSE = [
  ['rose', '#ff8fb4'], ['bleu', '#6cb8ff'], ['vert', '#4fd39c'], ['jaune', '#ffc94d'], ['violet', '#b59bff'], ['orange', '#ffa066'],
  ['rouge', '#ff6b6b'], ['turquoise', '#3fd0d4'], ['vert pomme', '#a3d65c'], ['magenta', '#f28ce0'], ['pervenche', '#8aa1ff'],
  ['caramel', '#e0a96d'], ['menthe', '#5fe0b5'], ['corail', '#ff8a5c'], ['lilas', '#c9a0ff'], ['bleu ciel', '#7fc8f8'],
].map(([nom, c]) => ({ nom, ...tint(c) }));

export const PISTE = 50;   // longueur de la piste (m)
const READY = 3.2;         // compte à rebours (3, 2, 1, Partez !)
const IMP = 0.9;           // chaque tape ajoute 0,9 m/s…
const DRAG = 1.6;          // … qui se perd vite (par seconde) : à 8 tapes/s on court à ≈ 4,5 m/s (≈ 11 s la course)
const VMAX = 9;            // vitesse maximale (m/s)
const MAX_RATE = 20;       // au plus 20 tapes par seconde comptées (au-delà : on ne triche pas avec un robot)
const FAUX = 1.4;          // faux départ : il repart 1,4 s après « Partez ! »
const AFTER = 10;          // après le premier arrivé, les autres ont encore 10 s
const MAXT = 40;           // une course dure au plus 40 s
const RESULT = 6;          // résultats de la manche à l'écran
const POINTS = [3, 2, 1];

const nameOf = (room, pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?';
const say = (s, text) => { s.say = { n: (s.say ? s.say.n : 0) + 1, text }; };
const tell = (s, pid, text, tone = '') => { s.mseq = (s.mseq || 0) + 1; s.msg[pid] = { n: s.mseq, text, tone }; };
const ordinal = (n) => (n === 1 ? '1er' : `${n}e`);
const secondes = (t) => t.toFixed(1).replace('.', ',') + ' s';

function startRound(room, s) {
  const pids = activePids(room);
  s.round++;
  // Chacun garde sa couleur d'une manche à l'autre ; un nouveau venu prend la première couleur libre.
  for (const p of pids) if (s.col[p] == null) { const used = new Set(Object.values(s.col)); let k = 0; while (used.has(k)) k++; s.col[p] = k % COULEURS_COURSE.length; }
  s.world = {
    t: 0, goAt: null, len: PISTE,
    runners: pids.map((pid, lane) => ({ pid, name: nameOf(room, pid), c: s.col[pid], lane, x: 0, v: 0, last: 0, lastAt: 0, faux: false, down: -1, fin: null, place: 0, gone: false })),
  };
  s.placed = 0; s.msg = {};
  s.phase = 'ready'; s.until = READY;
  s.results = null;
  say(s, '');
}

function endRace(room, s) {
  const w = s.world;
  // Classement : les arrivés dans l'ordre, puis les autres selon la distance parcourue.
  const rest = w.runners.filter((r) => r.fin == null && !r.gone).sort((a, b) => b.x - a.x);
  for (const r of rest) r.place = ++s.placed;
  // Pas de points pour qui n'a pas couru (resté sur la ligne de départ).
  for (const r of rest) if (r.x < 1) r.nul = true;
  s.results = w.runners.filter((r) => r.place).sort((a, b) => a.place - b.place)
    .map((r) => ({ pid: r.pid, name: r.name, c: r.c, place: r.place, fin: r.fin, x: Math.min(PISTE, r.x), pts: r.nul ? 0 : POINTS[r.place - 1] || 0 }));
  for (const r of rest) if (!r.nul && POINTS[r.place - 1]) addScore(room, r.pid, POINTS[r.place - 1]);
  s.phase = 'result';
  s.until = w.t + RESULT;
  const win = s.results[0];
  say(s, win ? `🏆 ${win.name} gagne la manche !` : 'Personne n\'a couru…');
}

export const courseOnline = {
  id: 'course', name: 'La Grande Course', short: 'Tape le plus vite possible sur ton téléphone pour faire courir ton bonhomme !', emoji: '🏃',
  minPlayers: 2, tvOnly: true, neuf: true,
  defaults: { rounds: 3 },
  settingsForm: (st, set) => h('div', { class: 'col' },
    h('label', { class: 'field' }, 'Nombre de manches', seg([1, 3, 5].map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v })))),

  init(room, st) {
    const s = { st: { ...st }, round: 0, col: {}, mseq: 0, msg: {} };
    startRound(room, s);
    return s;
  },

  action(room, s, pid, a) {
    const w = s.world;
    if (!w || a.type !== 'tap' || a.r !== s.round) return false;
    const r = w.runners.find((x) => x.pid === pid);
    const n = Number(a.n);
    if (!r || !Number.isFinite(n) || n <= r.last) return false;
    if (s.phase === 'ready') {
      r.last = n;
      if (r.faux) return false;
      r.faux = true; r.down = w.t;
      tell(s, pid, '😬 Faux départ ! Attends « Partez ! » : tu repars en retard.', 'bad');
      return true;
    }
    if (s.phase !== 'go' || r.fin != null) { r.last = n; return false; }
    // Tapes reçues depuis le dernier message (au plus MAX_RATE par seconde écoulée).
    const allowed = Math.max(2, Math.ceil((w.t - r.lastAt) * MAX_RATE) + 2);
    const k = Math.min(n - r.last, allowed);
    r.last = n; r.lastAt = w.t;
    if (r.faux && w.t < w.goAt + FAUX) return false; // encore par terre
    r.v = Math.min(VMAX, r.v + IMP * k);
    return false;
  },

  // Appelé à chaque image par l'hôte (la télé). true = renvoyer la vue à tous (événement).
  frame(room, s, dt) {
    const w = s.world;
    if (!w || s.phase === 'end') return false;
    w.t += dt;
    if (s.phase === 'ready') {
      if (w.t < s.until) return false;
      s.phase = 'go'; w.goAt = w.t; s.until = w.t + MAXT;
      say(s, 'Partez !');
      return true;
    }
    if (s.phase === 'go') {
      let ev = false;
      for (const r of w.runners) {
        if (r.fin != null) { r.v *= Math.exp(-5 * dt); r.x = Math.min(PISTE + 2.5, r.x + r.v * dt); continue; } // il s'arrête juste après la ligne
        if (r.gone || (r.faux && w.t < w.goAt + FAUX)) { r.v = 0; continue; }
        if (r.faux && r.down >= 0) r.down = -1; // il se relève
        r.v *= Math.exp(-DRAG * dt);
        r.x += r.v * dt;
        if (r.x >= PISTE) {
          // Temps exact du passage de la ligne (entre deux images).
          r.fin = w.t - w.goAt - (r.v > 0 ? (r.x - PISTE) / r.v : 0);
          r.place = ++s.placed;
          const pts = POINTS[r.place - 1] || 0;
          if (pts) addScore(room, r.pid, pts);
          tell(s, r.pid, `🏁 Arrivé ${ordinal(r.place)} en ${secondes(r.fin)} !${pts ? ` +${pts}` : ''}`, r.place === 1 ? 'good' : '');
          if (r.place === 1) { s.until = Math.min(s.until, w.t + AFTER); say(s, `🏁 ${r.name} passe la ligne en premier !`); }
          ev = true;
        }
      }
      const running = w.runners.filter((r) => r.fin == null && !r.gone);
      if (!running.length || w.t >= s.until) { endRace(room, s); return true; }
      return ev;
    }
    if (s.phase === 'result' && w.t >= s.until) {
      if (s.round >= s.st.rounds) s.phase = 'end';
      else startRound(room, s);
      return true;
    }
    return false;
  },

  onLeave(room, s, pid) {
    const r = s.world && s.world.runners.find((x) => x.pid === pid);
    if (r) { r.gone = true; r.v = 0; }
  },

  view(room, s, pid) {
    const v = { phase: s.phase, round: s.round, rounds: s.st.rounds, say: s.say, results: s.results };
    if (pid === TV_PID) return { ...v, world: s.world, until: s.until };
    const r = s.world && s.world.runners.find((x) => x.pid === pid);
    return { ...v, msg: s.msg[pid] || null,
      me: r ? { c: r.c, lane: r.lane + 1, faux: r.faux, fin: r.fin, place: r.place } : null };
  },
  tv(room, s) { return this.view(room, s, TV_PID); },

  // ---------- Téléphone : le gros bouton ----------
  mount(root, g) {
    const avatar = h('canvas', { class: 'gc-avatar', width: 132, height: 132, 'aria-hidden': 'true' });
    const roundEl = h('span', { class: 'pill' });
    const who = h('p', { class: 'gc-who' });
    const msg = h('div', { class: 'fp-msg hidden', role: 'status' });
    const label = h('span', { class: 'gc-label' });
    const count = h('span', { class: 'gc-count' });
    const btn = h('button', { class: 'gc-tap', 'aria-label': 'Taper pour courir' }, label, count);
    const pad = h('div', { class: 'gc-pad' }, h('div', { class: 'fp-top' }, avatar, h('div', { class: 'col', style: { gap: '4px' } }, roundEl, who)), msg, btn);
    const endBox = h('div', { class: 'col hidden' });
    const jn = monde('tv', pad, endBox);
    root.append(jn);

    let view = null, round = 0, n = 0, sent = 0, sendT = null, lastMsg = 0, msgT = null, ended = false, col = -1;
    const flush = () => { sendT = null; if (n > sent && view) { sent = n; g.send({ type: 'tap', r: round, n }); } };
    function tap() {
      if (!view || !view.me || view.me.fin != null || !(view.phase === 'ready' || view.phase === 'go')) return;
      n++;
      btn.classList.remove('hit'); void btn.offsetWidth; btn.classList.add('hit');
      if (view.phase === 'go') setText(count, String(n));
      buzz(12);
      // Première tape tout de suite, puis un envoi groupé toutes les 80 ms au plus.
      if (!sendT) { if (n - sent === 1) flush(); sendT = setTimeout(flush, 80); }
    }
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); tap(); });
    btn.addEventListener('click', (e) => { if (e.detail === 0) tap(); }); // clavier (Entrée)
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    const onKey = (e) => {
      if (e.repeat || (e.target && /INPUT|TEXTAREA|BUTTON/.test(e.target.tagName))) return;
      if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); tap(); }
    };
    document.addEventListener('keydown', onKey);

    function showMsg(m) {
      setText(msg, m.text);
      msg.className = 'fp-msg pop-in ' + (m.tone || '');
      clearTimeout(msgT);
      msgT = setTimeout(() => msg.classList.add('hidden'), 4200);
      if (m.tone === 'good') { sfx.ok(); buzz([30, 40, 30]); } else if (m.tone === 'bad') { sfx.bad(); buzz(200); }
    }

    return {
      update(room, v) {
        view = v;
        if (v.phase === 'end') {
          if (!ended) { ended = true; pad.classList.add('hidden'); endBox.classList.remove('hidden'); endBox.replaceChildren(...endScreen(room, g)); }
          return;
        }
        if (ended) { ended = false; pad.classList.remove('hidden'); endBox.classList.add('hidden'); }
        if (v.round !== round) { round = v.round; n = 0; sent = 0; clearTimeout(sendT); sendT = null; setText(count, ''); }
        setText(roundEl, `Manche ${v.round} / ${v.rounds}`);
        const me = v.me;
        if (me && me.c !== col) { col = me.c; drawAvatar(avatar, COULEURS_COURSE[col], 'happy'); }
        setText(who, me ? `Couloir ${me.lane} : tu es le bonhomme ${COULEURS_COURSE[me.c].nom}.` : '👀 Tu cours à la prochaine manche. Regarde la télé !');
        if (me) { btn.style.setProperty('--gc', COULEURS_COURSE[me.c].base); btn.style.setProperty('--gc-d', COULEURS_COURSE[me.c].dark); }
        let text = '', state = 'off';
        if (!me) text = 'Regarde la télé !';
        else if (v.phase === 'ready') { text = me.faux ? 'Faux départ…' : 'Attends « Partez ! »'; state = 'wait'; }
        else if (v.phase === 'go' && me.fin == null) { text = 'TAPE !'; state = 'go'; }
        else if (me.fin != null) text = `Arrivé ${ordinal(me.place)} !`;
        else if (v.phase === 'result') text = me.place ? `${ordinal(me.place)} de la manche` : 'Manche finie';
        setText(label, text);
        btn.dataset.state = state;
        btn.disabled = state === 'off';
        if (v.msg && v.msg.n !== lastMsg) { lastMsg = v.msg.n; showMsg(v.msg); }
      },
      destroy() { clearTimeout(sendT); clearTimeout(msgT); document.removeEventListener('keydown', onKey); },
    };
  },

  // ---------- Télé : la piste en grand ----------
  tvMount(root) {
    const cv = h('canvas', { class: 'foule-cv', 'aria-label': 'La piste et les coureurs' });
    const roundEl = h('span', { class: 'fh-pill' });
    const tip = h('div', { class: 'fh-tip' });
    const big = tvSay();
    const sayBox = h('div', { class: 'foule-say' }, big.el);
    const board = h('div', { class: 'gc-board hidden' });
    const wrap = h('div', { class: 'foule-tv gc-tv' }, cv, h('div', { class: 'foule-hud' }, roundEl), sayBox, board, tip);
    const stg = tvStage(root, wrap);
    const ctx = cv.getContext('2d');
    let v = null, last = 0, raf = 0, lastSec = null, lastSay = 0, lastTip = null, boardOf = '', sayT = null;
    let W = 0, H = 0, dpr = 1;
    const anim = new Map(); // pid → ressorts du dessin (phase des pas, chute…)
    const pals = new Map();
    const dust = [];
    let seenFin = new Set();

    const shout = (text, keep = false) => {
      clearTimeout(sayT);
      sayBox.classList.toggle('hidden', !text);
      sayBox.classList.toggle('num', /^\d$/.test(text));
      if (text) big.set(text);
      if (text && !keep) sayT = setTimeout(() => sayBox.classList.add('hidden'), 2200);
    };
    function resize() {
      const r = cv.getBoundingClientRect();
      if (!r.width || !r.height) return;
      dpr = ratioDessin(false);
      W = r.width; H = r.height;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(cv);
    const palOf = (c) => { if (!pals.has(c)) pals.set(c, palette(ctx, COULEURS_COURSE[c % COULEURS_COURSE.length])); return pals.get(c); };

    function draw(dt) {
      if (!W || ratioDessin(false) !== dpr) resize();
      if (!W || !v || !v.world) return;
      const w = v.world, rs = w.runners, n = Math.max(1, rs.length);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Pelouse, piste, lignes.
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#b6e38f'); g.addColorStop(1, '#86c965');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const top = H * 0.13, bot = H * 0.96, laneH = (bot - top) / n;
      const x0 = W * 0.1, x1 = W * 0.84, px = (x) => x0 + (x / w.len) * (x1 - x0);
      ctx.fillStyle = '#e07a55'; ctx.fillRect(0, top - laneH * 0.08, W, bot - top + laneH * 0.16);
      ctx.fillStyle = 'rgba(255,255,255,.07)';
      for (let i = 0; i < n; i += 2) ctx.fillRect(0, top + i * laneH, W, laneH);
      ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = Math.max(1.5, laneH * 0.035);
      for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.moveTo(0, top + i * laneH); ctx.lineTo(W, top + i * laneH); ctx.stroke(); }
      // Départ (blanc) et arrivée (damier).
      ctx.fillStyle = '#fff'; ctx.fillRect(px(0) - 3, top, 6, bot - top);
      const sq = Math.max(6, Math.min(16, laneH / 3));
      for (let y = top, k = 0; y < bot; y += sq, k++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (k + j) % 2 ? '#222' : '#fff'; ctx.fillRect(px(w.len) + j * sq - sq, y, sq, Math.min(sq, bot - y)); }
      // Numéros des couloirs.
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const fs = Math.max(11, Math.min(26, laneH * 0.42));
      ctx.font = `800 ${fs}px Fredoka, system-ui, sans-serif`;
      rs.forEach((r, i) => {
        const cy = top + (i + 0.5) * laneH;
        ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(W * 0.035, cy, fs * 0.8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = COULEURS_COURSE[r.c].line; ctx.fillText(String(i + 1), W * 0.035, cy + 1);
      });
      // Poussière derrière les plus rapides.
      for (const d of dust) { d.x += d.vx * dt; d.y += d.vy * dt; d.life -= dt; d.r += dt * 14; }
      for (let i = dust.length - 1; i >= 0; i--) if (dust[i].life <= 0) dust.splice(i, 1);
      for (const d of dust) { ctx.fillStyle = `rgba(255,236,214,${Math.max(0, d.life / d.max) * 0.7})`; ctx.beginPath(); ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2); ctx.fill(); }
      // Les coureurs (du haut vers le bas : ceux de devant passent par-dessus).
      const guyH = Math.max(28, Math.min(150, laneH * 1.55)), k = guyH / 100;
      rs.forEach((r, i) => {
        let a = anim.get(r.pid);
        if (!a) { a = { ph: i * 1.3, fall: 0, fallV: 0, lean: 0, leanV: 0, head: 0, headV: 0, sq: 0, sqV: 0, dustT: 0 }; anim.set(r.pid, a); }
        const down = r.down >= 0 && r.fin == null;
        const sp = Math.min(1, r.v / 4.5);
        a.ph += dt * (3 + r.v * 2.4);
        a.fallV += (((down ? 1 : 0) - a.fall) * (down ? 90 : 42) - a.fallV * (down ? 5 : 6.5)) * dt; a.fall += a.fallV * dt;
        if (a.fall > 1) { a.fall = 1; a.fallV = -a.fallV * 0.3; }
        if (a.fall < -0.12) { a.fall = -0.12; a.fallV = 0; }
        a.leanV += ((sp * 0.42 - a.lean) * 55 - a.leanV * 5) * dt; a.lean += a.leanV * dt;
        a.headV += ((a.lean * 1.6 - a.head) * 38 - a.headV * 4) * dt; a.head += a.headV * dt;
        a.sqV += (-a.sq * 240 - a.sqV * 8) * dt; a.sq += a.sqV * dt;
        const x = px(Math.min(r.x, w.len + 2.5)), y = top + (i + 0.92) * laneH;
        a.dustT -= dt;
        if (r.v > 3 && a.dustT < 0) { a.dustT = 0.12; dust.push({ x: x - guyH * 0.2, y: y - 4, vx: -40 - r.v * 6, vy: -10, r: guyH * 0.06, life: 0.5, max: 0.5 }); }
        if (r.fin != null && !seenFin.has(r.pid)) { seenFin.add(r.pid); a.sqV = 3; }
        ctx.save();
        ctx.globalAlpha = r.gone ? 0.4 : 1;
        ctx.fillStyle = 'rgba(90,40,30,.22)';
        ctx.beginPath(); ctx.ellipse(x, y, guyH * 0.26, guyH * 0.06, 0, 0, Math.PI * 2); ctx.fill();
        ctx.translate(x, y); ctx.scale(k, k);
        const mood = down ? 'ko' : r.fin != null ? 'happy' : r.v > 6 ? 'angry' : 'open';
        drawGuy(ctx, palOf(r.c), { sp, ph: a.ph, dirX: 1, lookX: 0.9, lookY: 0.2, lean: a.lean, leanV: a.leanV, head: a.head, sq: a.sq,
          fall: a.fall, fallDir: 1, flail: down ? 1 : 0, mood, t: w.t, seed: i * 7.3 });
        ctx.restore();
        // Prénom au-dessus ; place à l'arrivée.
        ctx.font = `800 ${Math.max(11, Math.min(22, guyH * 0.16))}px Fredoka, system-ui, sans-serif`;
        const tw = ctx.measureText(r.name).width + 14, ly = y - guyH * 1.02;
        ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.beginPath(); ctx.roundRect(x - tw / 2, ly - guyH * 0.1, tw, guyH * 0.2, guyH * 0.1); ctx.fill();
        ctx.fillStyle = INK; ctx.fillText(r.name, x, ly);
        if (r.place && r.fin != null) {
          const bx = W * 0.955, by = top + (i + 0.5) * laneH;
          ctx.fillStyle = ['#ffd24a', '#d9dde6', '#e8a46a'][r.place - 1] || '#fff';
          ctx.beginPath(); ctx.arc(bx, by, fs * 0.85, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = INK; ctx.font = `900 ${fs}px Fredoka, system-ui, sans-serif`; ctx.fillText(String(r.place), bx, by + 1);
        }
      });
    }

    function hud() {
      const t = v.world.t;
      if (v.phase === 'ready') {
        const n = Math.ceil(v.until - t);
        if (n !== lastSec && n > 0) { lastSec = n; shout(String(n), true); sfx.tick(); }
      }
    }
    const loop = (ts) => {
      raf = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
      last = ts;
      if (!v || !v.world || !cv.isConnected) return;
      draw(dt);
      hud();
    };
    raf = requestAnimationFrame(loop);

    return {
      update(room, nv) {
        if (!v || nv.round !== v.round) { anim.clear(); seenFin = new Set(); dust.length = 0; }
        v = nv;
        if (stg.end(room, v.phase === 'end')) return;
        setText(roundEl, `Manche ${v.round} / ${v.rounds}`);
        const t = v.phase === 'ready' ? '📱 Tapez sur votre téléphone dès « Partez ! »… pas avant !' : v.phase === 'go' ? '📱 Tapez, tapez, tapez !' : '';
        if (t !== lastTip) { lastTip = t; setText(tip, t); tip.classList.toggle('hidden', !t); }
        if (v.say && v.say.n !== lastSay) {
          lastSay = v.say.n;
          if (v.phase === 'result') shout('');
          else if (v.say.text) { shout(v.say.text); if (v.say.text === 'Partez !') sfx.go(); else if (v.phase === 'go') sfx.ok(); }
          else { lastSec = null; shout(''); }
        }
        // Résultats de la manche.
        const key = v.phase === 'result' && v.results ? v.round + ':' + v.results.length : '';
        if (key !== boardOf) {
          boardOf = key;
          board.classList.toggle('hidden', !key);
          if (key) {
            sfx.fanfare();
            const win = v.results[0];
            board.replaceChildren(h('h2', null, win ? `🏆 ${win.name} gagne la manche ${v.round} !` : `Manche ${v.round}`), h('ol', null, v.results.map((r) => h('li', { style: { '--c': COULEURS_COURSE[r.c].base } },
              h('b', null, ordinal(r.place)), h('span', { class: 'nm' }, r.name),
              h('span', { class: 'tm' }, r.fin != null ? secondes(r.fin) : `${Math.round(r.x)} m`), h('span', { class: 'pt' }, r.pts ? `+${r.pts}` : '')))));
          }
        }
      },
      destroy() { cancelAnimationFrame(raf); clearTimeout(sayT); if (ro) ro.disconnect(); },
    };
  },
};
