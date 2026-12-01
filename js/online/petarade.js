// Pétarade (TV Mode seulement) : un radeau sur une rivière, un hippo par joueur assis dessus. Chaque téléphone
// devient une manette : un joystick pour viser (l'hippo se tourne), un gros bouton pour péter (le pet pousse le
// radeau dans la direction où regarde l'hippo, depuis l'endroit où il est assis : il faut s'accorder pour aller
// droit). Petits pets = plus de force qu'un long pet. 3 niveaux : rochers, rapides, troncs qui tournent, tourbillons.
// Jeu en temps réel : la télé fait tourner la partie (room.tvHost) et appelle frame() à chaque image ; les
// téléphones n'envoient que leur visée (quand elle change) et l'appui / le lâcher du bouton.
import { h, setText, seg } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { activePids, addScore, endScreen, TV_PID, tvSay, tvStage } from './kit.js';
import { LEVELS, makeWorld, step, starsFor, aimIndex, AIMS, GAS_PUFF, GAS_HOLD, GAS_REGEN, REGEN_DELAY, GAS_MIN, PUFF_GAP, levelGeo } from '../petarade-core.js';
import { createScene, drawAvatar, COLORS } from '../petarade-art.js';

const READY = 3.5;   // compte à rebours (le radeau est attaché : on peut essayer son bouton)
const DONE = 7;      // résultat du niveau, avant le suivant
const CREW = 8;      // au plus 8 hippos sur le radeau
const ENGINE = 2;    // bonus du « moteur du radeau » (celui qui a le plus poussé dans le bon sens)

const nameOf = (room, pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?';
const say = (s, text) => { s.say = { n: (s.say ? s.say.n : 0) + 1, text }; };
const tell = (s, pid, text, tone = '') => { s.mseq = (s.mseq || 0) + 1; s.msg[pid] = { n: s.mseq, text, tone }; };
const stars = (n) => '⭐'.repeat(n);
export const clock = (sec) => { const x = Math.max(0, Math.floor(sec)); return `${Math.floor(x / 60)}:${String(x % 60).padStart(2, '0')}`; };
const levelList = (v) => (v === 'tout' || v == null ? LEVELS.map((_, i) => i) : [Number(v)].filter((i) => LEVELS[i]));

function startLevel(room, s) {
  const crew = activePids(room).slice(0, CREW);
  s.crew = crew;
  s.seats = {};
  crew.forEach((p, i) => { s.seats[p] = i; });
  s.li = s.list[s.k];
  s.world = makeWorld(s.li, Math.max(1, crew.length));
  s.phase = 'ready'; s.until = READY; s.t0 = READY; s.res = null;
  s.msg = {};
  say(s, `Niveau ${s.k + 1} : ${LEVELS[s.li].name}`);
}

function endLevel(room, s, finished) {
  const w = s.world, time = Math.round((w.t - s.t0) * 10) / 10, n = starsFor(s.li, time, finished);
  let engine = null;
  if (s.crew.length > 1) {
    let best = 0;
    s.crew.forEach((p, i) => { const pu = w.hip[i] ? w.hip[i].push : 0; if (pu > best * 1.001) { best = pu; engine = p; } });
  }
  for (const p of s.crew) if (room.players.some((x) => x.pid === p)) addScore(room, p, n);
  if (engine) { addScore(room, engine, ENGINE); tell(s, engine, `💪 Tu es le moteur du radeau : c'est toi qui as le plus poussé ! +${ENGINE}`, 'good'); }
  const total = w.hip.reduce((a, x) => a + x.push, 0) || 1;
  s.res = { finished: !!finished, time, stars: n, engine, share: engine ? Math.round((w.hip[s.seats[engine]].push / total) * 100) : 0, beans: w.beans.filter(Boolean).length, nb: w.beans.length };
  s.phase = 'done'; s.until = w.t + DONE;
  say(s, finished ? `🏁 Arrivée ! ${stars(n)}` : '⏱️ Trop tard ! Le niveau est fini.');
}

export const petaradeOnline = {
  id: 'petarade', name: 'Pétarade', short: 'Un radeau, des hippos… et beaucoup de gaz. Pétez ensemble pour avancer !', emoji: '💨',
  minPlayers: 1, tvOnly: true,
  defaults: { levels: 'tout' },
  settingsForm: (st, set) => h('div', { class: 'col' },
    h('label', { class: 'field' }, 'Parcours', seg([['tout', 'Les 3 niveaux'], ...LEVELS.map((L, i) => [String(i), `${i + 1}. ${L.name}`])].map(([value, label]) => ({ value, label })), String(st.levels), (v) => set({ levels: v })))),

  init(room, st) {
    const s = { st: { ...st }, list: levelList(st.levels), k: 0, beanN: 0, rescueN: 0, mseq: 0, msg: {}, results: [] };
    if (!s.list.length) s.list = [0];
    startLevel(room, s);
    return s;
  },

  action(room, s, pid, a) {
    const w = s.world, seat = s.seats ? s.seats[pid] : undefined;
    if (!w || seat == null || !w.hip[seat]) return false;
    const hp = w.hip[seat];
    const dirOk = (d) => Number.isInteger(d) && d >= 0 && d < AIMS;
    if (a.type === 'aim') {
      hp.aim = dirOk(a.d) ? a.d : -1; hp.aimT = w.t;
      return false;
    }
    if (a.type === 'f') {
      if (s.phase !== 'ready' && s.phase !== 'play') { hp.hold = 0; return false; }
      if (dirOk(a.d)) { hp.aim = a.d; hp.aimT = w.t; }
      if (!a.on) { hp.hold = 0; return false; }
      if (a.k) { if (hp.hold) hp.hat = w.t; return false; } // « je tiens toujours le bouton »
      hp.press = 1; hp.hold = 1; hp.hat = w.t;
      return false;
    }
    return false;
  },

  // Appelé à chaque image par l'hôte (la télé). true = renvoyer la vue à tous (événement seulement).
  frame(room, s, dt) {
    const w = s.world;
    if (!w || s.phase === 'end') return false;
    let changed = false;
    for (const e of step(w, dt, { frozen: s.phase === 'ready', calm: s.phase === 'done' })) {
      if (e.k === 'bean') { s.beanN++; changed = true; }
      else if (e.k === 'rescue' && s.phase === 'play') { s.rescueN++; say(s, '🛟 Coincés ? Un petit coup de main !'); changed = true; }
      else if (e.k === 'finish' && s.phase === 'play') { endLevel(room, s, true); return true; }
    }
    if (s.phase === 'ready' && w.t >= s.until) {
      s.phase = 'play'; s.t0 = w.t;
      for (const hp of w.hip) { hp.gas = 1; hp.push = 0; }
      say(s, 'C\'est parti !');
      return true;
    }
    if (s.phase === 'play' && w.t - s.t0 >= LEVELS[s.li].limit) { endLevel(room, s, false); return true; }
    if (s.phase === 'done' && w.t >= s.until) {
      s.results.push({ li: s.li, ...s.res });
      s.k++;
      if (s.k >= s.list.length) { s.phase = 'end'; say(s, ''); }
      else startLevel(room, s);
      return true;
    }
    return changed;
  },

  onLeave(room, s, pid) {
    // Son hippo reste sur le radeau (sans bouger) jusqu'au niveau suivant.
    const seat = s.seats ? s.seats[pid] : undefined;
    if (seat != null && s.world && s.world.hip[seat]) { s.world.hip[seat].hold = 0; s.world.hip[seat].aim = -1; }
  },

  view(room, s, pid) {
    const L = LEVELS[s.li];
    const v = { phase: s.phase, k: s.k, n: s.list.length, li: s.li, name: L.name, sub: L.sub, par: L.par, limit: L.limit, beans: s.beanN,
      res: s.res ? { ...s.res, engine: s.res.engine ? { pid: s.res.engine, name: nameOf(room, s.res.engine) } : null } : null };
    if (pid === TV_PID) {
      // Tout est public dans ce jeu : la télé voit le radeau, les hippos et les prénoms.
      return { ...v, world: s.world, t0: s.t0, until: s.until, say: s.say, rescue: s.rescueN,
        names: s.crew.map((p) => nameOf(room, p)), results: s.results };
    }
    const seat = s.seats[pid];
    return { ...v, seat: seat == null ? -1 : seat, crew: s.crew.length, msg: s.msg[pid] || null };
  },
  tv(room, s) { return this.view(room, s, TV_PID); },

  // ---------- Téléphone : la manette ----------
  mount(root, g) {
    // Ton hippo en grand au milieu : il se tourne là où tu vises et sursaute quand tu pètes (tout de suite, sans réseau).
    const avatar = h('canvas', { class: 'pt-me-cv', width: 240, height: 240, 'aria-hidden': 'true' });
    const meTurn = h('div', { class: 'pt-me-turn' }, avatar);
    const me = h('div', { class: 'pt-me' }, meTurn);
    const levelEl = h('span', { class: 'pill' });
    const who = h('p', { class: 'pt-who' });
    const status = h('p', { class: 'pt-status' });
    const msg = h('div', { class: 'fp-msg hidden', role: 'status' });
    const over = h('div', { class: 'fp-over hidden' });
    const knob = h('div', { class: 'fp-knob' });
    const arrow = h('div', { class: 'pt-arrow' });
    const base = h('div', { class: 'fp-base' }, arrow, knob);
    const stick = h('div', { class: 'fp-stick pt-stick', role: 'application', 'aria-label': 'Joystick : glisse le doigt pour viser (ou flèches du clavier)' },
      base, h('span', { class: 'fp-hint' }, 'Glisse pour viser'));
    const clouds = [0, 1, 2].map(() => h('span', { class: 'pt-cloud' }));
    const btn = h('button', { class: 'pt-fart', 'aria-label': 'Péter' }, ...clouds, h('span', { class: 'pt-fart-in' }, '💨', h('b', null, 'PROUT')));
    const gasEl = h('div', { class: 'pt-gas' }, btn);
    const gasTxt = h('span', { class: 'pt-gas-txt' });
    const ctrl = h('div', { class: 'pt-ctrl' }, stick, h('div', { class: 'pt-right' }, gasEl, gasTxt));
    const pad = h('div', { class: 'pt-pad' },
      h('div', { class: 'col', style: { gap: '6px' } }, levelEl, who),
      status, msg, over, me, ctrl);
    const endBox = h('div', { class: 'col hidden' });
    root.append(pad, endBox);

    let view = null, seat = -2, lastMsg = 0, msgT = null, ended = false, beans = -1, phase = '', k = -1;
    let aim = -1, sentAim = -1, aimT = null, active = null, center = null, held = false, keys = new Set();
    // Jauge de gaz calculée ici, avec les mêmes règles que la télé : elle bouge tout de suite sous le doigt.
    let gas = 1, last = -9, lp = -9, pending = false, raf = 0, shownGas = -1;
    const now = () => performance.now() / 1000;
    const can = () => view && view.seat >= 0 && (view.phase === 'ready' || view.phase === 'play');

    function sendAim(d) {
      aim = d;
      if (aimT) return; // au plus un envoi toutes les 50 ms (le dernier part toujours)
      const flush = () => { aimT = null; if (aim !== sentAim) { sentAim = aim; g.send({ type: 'aim', d: aim }); aimT = setTimeout(() => { aimT = null; if (aim !== sentAim) flush(); }, 50); } };
      flush();
    }
    // Tant qu'on vise ou qu'on tient le bouton, on le redit régulièrement (l'hôte oublie un téléphone muet).
    const keep = setInterval(() => {
      if (held) g.send({ type: 'f', on: 1, k: 1 });
      if (aim >= 0) g.send({ type: 'aim', d: aim });
    }, 400);

    // Joystick : la base se place sous le doigt, le bouton suit le doigt (32 directions).
    const R = 52;
    function moveTo(x, y) {
      let dx = x - center.x, dy = y - center.y;
      const m = Math.hypot(dx, dy);
      if (m > R) { dx = (dx / m) * R; dy = (dy / m) * R; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      if (m >= 14) { const a = Math.atan2(dy, dx); arrow.style.transform = `rotate(${a}rad)`; meTurn.style.transform = `rotate(${a}rad)`; }
      arrow.classList.toggle('on', m >= 14);
      sendAim(m < 14 || !can() ? -1 : aimIndex(Math.atan2(dy, dx)));
    }
    function releaseStick() {
      active = null; center = null;
      knob.style.transform = ''; base.style.left = ''; base.style.top = '';
      stick.classList.remove('on'); arrow.classList.remove('on');
      sendAim(-1);
    }
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (active != null) return;
      active = e.pointerId;
      try { stick.setPointerCapture(e.pointerId); } catch { /* */ }
      const r = stick.getBoundingClientRect();
      const x = Math.max(R + 8, Math.min(r.width - R - 8, e.clientX - r.left)), y = Math.max(R + 8, Math.min(r.height - R - 8, e.clientY - r.top));
      base.style.left = x + 'px'; base.style.top = y + 'px';
      center = { x: r.left + x, y: r.top + y };
      stick.classList.add('on');
      moveTo(e.clientX, e.clientY);
    });
    stick.addEventListener('pointermove', (e) => { if (e.pointerId === active) moveTo(e.clientX, e.clientY); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(ev, (e) => { if (e.pointerId === active) releaseStick(); });

    // Le bouton : le pet part dès que le doigt touche l'écran (pointerdown), pas au relâcher.
    let cloudI = 0, btnPtr = null;
    function press() {
      if (!can() || held) return;
      held = true;
      btn.classList.add('down');
      g.send({ type: 'f', on: 1, d: aim >= 0 ? aim : undefined });
      if (gas >= GAS_MIN && now() - lp >= PUFF_GAP) puffLocal();
      else if (gas >= GAS_MIN) pending = true;
      else { btn.classList.remove('empty'); void btn.offsetWidth; btn.classList.add('empty'); }
    }
    function puffLocal() {
      gas = Math.max(0, gas - GAS_PUFF); lp = last = now(); pending = false;
      const c = clouds[cloudI++ % clouds.length];
      c.classList.remove('go'); void c.offsetWidth; c.classList.add('go');
      avatar.classList.remove('puff'); void avatar.offsetWidth; avatar.classList.add('puff');
      buzz(18);
    }
    function release() {
      if (!held) return;
      held = false; pending = false;
      btn.classList.remove('down');
      g.send({ type: 'f', on: 0 });
    }
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (btnPtr != null) return;
      btnPtr = e.pointerId;
      try { btn.setPointerCapture(e.pointerId); } catch { /* */ }
      press();
    });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, (e) => { if (e.pointerId === btnPtr) { btnPtr = null; release(); } });
    btn.addEventListener('contextmenu', (e) => e.preventDefault());
    btn.addEventListener('click', (e) => { if (e.detail === 0) { press(); setTimeout(release, 120); } }); // clavier (Entrée) sans pointeur

    // Clavier (ordinateur) : flèches ou ZQSD/WASD pour viser, Espace pour péter (tenir = pet tenu).
    const KEYS = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], d: [1, 0], q: [-1, 0], a: [-1, 0], z: [0, -1], w: [0, -1], s: [0, 1] };
    const onKey = (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === ' ') { e.preventDefault(); if (e.type === 'keydown' && !e.repeat) press(); else if (e.type === 'keyup') release(); return; }
      if (!KEYS[key]) return;
      e.preventDefault();
      if (e.type === 'keydown') keys.add(key); else keys.delete(key);
      if (active != null) return;
      let x = 0, y = 0;
      for (const kk of keys) { x += KEYS[kk][0]; y += KEYS[kk][1]; }
      if (x || y) meTurn.style.transform = `rotate(${Math.atan2(y, x)}rad)`;
      sendAim(!x && !y ? -1 : aimIndex(Math.atan2(y, x)));
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('keyup', onKey);

    // Jauge : un tour par image (seulement quand la valeur affichée change).
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const t = now(), dt = Math.min(0.1, t - (loop.t || t));
      loop.t = t;
      if (pending && t - lp >= PUFF_GAP) { if (gas >= GAS_MIN) puffLocal(); else pending = false; }
      if (held && gas > 0) { gas = Math.max(0, gas - GAS_HOLD * dt); last = t; }
      else if (t - last > REGEN_DELAY) gas = Math.min(1, gas + GAS_REGEN * dt);
      const shown = Math.round(gas * 50) / 50;
      if (shown !== shownGas) {
        shownGas = shown;
        gasEl.style.setProperty('--gas', shown);
        gasEl.classList.toggle('low', shown < GAS_PUFF);
        setText(gasTxt, shown >= 1 ? 'Réservoir plein' : shown < GAS_PUFF ? 'Ça se recharge…' : 'Gaz ' + Math.round(shown * 100) + ' %');
      }
    };
    raf = requestAnimationFrame(loop);

    function showMsg(m) {
      setText(msg, m.text);
      msg.className = 'fp-msg pop-in ' + (m.tone || '');
      clearTimeout(msgT);
      msgT = setTimeout(() => msg.classList.add('hidden'), 4500);
      if (m.tone === 'good') { sfx.ok(); buzz([30, 40, 30]); }
    }

    function resultText(v) {
      const r = v.res;
      if (!r) return '';
      const head = r.finished ? `🏁 Arrivée en ${clock(r.time)} ! ${stars(r.stars)} (+${r.stars} pour chacun)` : '⏱️ Trop tard ! Le niveau est fini (0 étoile).';
      const eng = r.engine ? (r.engine.pid === g.me ? `\n💪 Tu es le moteur du radeau (${r.share} % de la poussée) : +${ENGINE}` : `\n💪 Moteur du radeau : ${r.engine.name} (${r.share} %)`) : '';
      return head + eng + (v.k + 1 < v.n ? '\nNiveau suivant dans un instant…' : '');
    }

    return {
      update(room, v) {
        view = v;
        if (v.phase === 'end') {
          if (!ended) { ended = true; release(); releaseStick(); pad.classList.add('hidden'); endBox.classList.remove('hidden'); endBox.replaceChildren(...endScreen(room, g)); }
          return;
        }
        if (ended) { ended = false; pad.classList.remove('hidden'); endBox.classList.add('hidden'); }
        if (v.seat !== seat) { seat = v.seat; if (seat >= 0) drawAvatar(avatar, seat); }
        // Nouveau niveau, départ, haricot : réservoir plein (comme sur la télé).
        if (v.k !== k || (v.phase === 'play' && phase !== 'play') || (beans >= 0 && v.beans !== beans)) { gas = 1; last = -9; pending = false; }
        if (v.beans !== beans && beans >= 0) buzz([20, 30, 20]);
        k = v.k; phase = v.phase; beans = v.beans;
        setText(levelEl, `Niveau ${v.k + 1} / ${v.n} · ${v.name}`);
        const col = seat >= 0 ? COLORS[seat % COLORS.length] : null;
        setText(who, col ? `Tu es l'hippo ${col.name}` : '');
        who.style.setProperty('--c', col ? col.c : 'transparent');
        const playing = seat >= 0 && (v.phase === 'ready' || v.phase === 'play');
        ctrl.classList.toggle('hidden', !playing);
        me.classList.toggle('hidden', !playing);
        ctrl.classList.toggle('wait', v.phase === 'ready');
        if (!playing) { release(); if (active != null) releaseStick(); }
        let text = '';
        if (seat < 0) text = v.crew >= CREW ? '👀 Le radeau est plein (8 hippos) ! Regarde la télé.' : '👀 Tu montes à bord au prochain niveau. Regarde la télé !';
        else if (v.phase === 'done') text = resultText(v);
        over.classList.toggle('hidden', !text);
        if (text) setText(over, text);
        setText(status, v.phase === 'ready' ? '📺 Repère ton hippo sur la télé : essaie ton bouton, le radeau est encore attaché !'
          : '🕹️ Vise avec le joystick, pète avec le bouton. Petits pets = plus de force !');
        status.classList.toggle('hidden', !playing);
        if (v.msg && v.msg.n !== lastMsg) { lastMsg = v.msg.n; showMsg(v.msg); }
      },
      destroy() {
        cancelAnimationFrame(raf); clearInterval(keep); clearTimeout(msgT); clearTimeout(aimT);
        document.removeEventListener('keydown', onKey);
        document.removeEventListener('keyup', onKey);
        if (held) g.send({ type: 'f', on: 0 });
      },
    };
  },

  // ---------- Télé : la rivière en grand ----------
  tvMount(root) {
    const cv = h('canvas', { class: 'pt-cv', 'aria-label': 'La rivière et le radeau' });
    const levelEl = h('span', { class: 'fh-pill' });
    const timeEl = h('span', { class: 'fh-pill fh-time' });
    const starEl = h('span', { class: 'fh-pill pt-star' });
    const flag = h('span', { class: 'pt-prog-flag' }, '🏁');
    const boat = h('span', { class: 'pt-prog-boat' });
    const prog = h('div', { class: 'pt-prog', 'aria-hidden': 'true' }, h('span', { class: 'pt-prog-bar' }), flag, boat);
    const tip = h('div', { class: 'fh-tip' });
    const big = tvSay();
    const sayBox = h('div', { class: 'foule-say pt-say hidden' }, big.el);
    const card = h('div', { class: 'pt-card hidden' });
    const wrap = h('div', { class: 'foule-tv pt-tv' }, cv,
      h('div', { class: 'foule-hud' }, levelEl, prog, starEl, timeEl), sayBox, card, tip);
    let sayT = null;
    const shout = (text, keep = false) => {
      clearTimeout(sayT);
      sayBox.classList.toggle('hidden', !text);
      sayBox.classList.toggle('num', /^\d$/.test(text));
      if (text) big.set(text);
      if (text && !keep) sayT = setTimeout(() => sayBox.classList.add('hidden'), 2400);
    };
    const stg = tvStage(root, wrap);
    const lite = document.documentElement.classList.contains('lite');
    const scene = createScene(cv, { lite, sound: {
      fart: (o) => sfx.fart(o), fizzle: () => sfx.fizzle(), bean: () => { sfx.pop(); sfx.ok(); },
      bump: (f) => (f > 0.45 ? sfx.thud() : sfx.splash()),
    } });
    // Télé qui n'arrive pas à suivre même en qualité minimale : on coupe aussi les effets de la page (mode allégé).
    let addedLite = false;
    scene.onQuality((q) => { if (q >= 2 && !document.documentElement.classList.contains('lite')) { document.documentElement.classList.add('lite'); addedLite = true; } });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => scene.resize()) : null;
    if (ro) ro.observe(cv);
    let v = null, last = 0, raf = 0, lastSec = null, lastSay = 0, lastTip = null, tSec = null, lastStar = '', lastPct = -1, cardKey = '';

    function hud() {
      const w = v.world, t = w.t;
      if (v.phase === 'ready') {
        const n = Math.ceil(v.until - t);
        if (n !== lastSec && n > 0 && n <= 3) { lastSec = n; shout(String(n), true); sfx.tick(); }
      }
      const el = v.phase === 'ready' ? 0 : v.phase === 'play' ? t - v.t0 : v.res ? v.res.time : 0;
      const sec = Math.floor(el);
      if (sec !== tSec) {
        tSec = sec;
        setText(timeEl, `⏱️ ${clock(el)}`);
        const [a, b] = v.par;
        const st = el <= a ? `⭐⭐⭐ avant ${clock(a)}` : el <= b ? `⭐⭐ avant ${clock(b)}` : `⭐ fin à ${clock(v.limit)}`;
        if (st !== lastStar) { lastStar = st; setText(starEl, st); }
        timeEl.classList.toggle('low', v.phase === 'play' && v.limit - el <= 15);
      }
      const geo = levelGeo(v.li), pct = Math.round(Math.max(0, Math.min(1, (w.s - 260) / (geo.finish - 260))) * 1000) / 10;
      if (pct !== lastPct) { lastPct = pct; boat.style.left = pct + '%'; }
    }
    const loop = (ts) => {
      raf = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.1, (ts - last) / 1000) : 0.016;
      last = ts;
      if (!v || !v.world || !cv.isConnected) return;
      const showNames = v.phase !== 'play' || v.world.t - v.t0 < 4;
      scene.draw(v.world, { names: v.names, show: showNames, dt });
      hud();
    };
    raf = requestAnimationFrame(loop);

    return {
      update(room, nv) {
        v = nv;
        if (stg.end(room, v.phase === 'end')) { scene.stopSounds(); return; }
        setText(levelEl, `Niveau ${v.k + 1} / ${v.n} · ${v.name}`);
        const t = v.phase === 'ready' ? '📱 Repérez votre hippo (même couleur que sur votre téléphone) et essayez votre bouton !'
          : v.phase === 'play' ? '💨 Petits pets = plus de force · Visez ensemble pour aller droit !' : '';
        if (t !== lastTip) { lastTip = t; setText(tip, t); tip.classList.toggle('hidden', !t); }
        if (v.say && v.say.n !== lastSay) {
          lastSay = v.say.n;
          if (v.say.text) { shout(v.say.text, v.phase === 'done'); if (v.say.text === 'C\'est parti !') sfx.go(); }
          else { lastSec = null; shout(''); }
          if (v.phase === 'ready') lastSec = null;
        }
        // Résultat du niveau : une carte au milieu de l'écran.
        const key = v.phase === 'done' && v.res ? v.k + ':' + v.res.time : '';
        if (key !== cardKey) {
          cardKey = key;
          card.classList.toggle('hidden', !key);
          if (key) {
            const r = v.res;
            card.replaceChildren(
              h('div', { class: 'pt-card-stars' }, ...[0, 1, 2].map((i) => h('span', { class: 'pt-st' + (i < r.stars ? ' on' : ''), style: { animationDelay: (0.25 + i * 0.3) + 's' } }, '⭐'))),
              h('div', { class: 'pt-card-big' }, r.finished ? `Arrivée en ${clock(r.time)} !` : 'Trop tard !'),
              h('div', { class: 'pt-card-sub' }, `🫘 Haricots : ${r.beans} / ${r.nb}` + (r.engine ? ` · 💪 Moteur du radeau : ${r.engine.name} (${r.share} %)` : '')));
            shout('');
            if (r.finished) sfx.fanfare();
            scene.stopSounds();
          }
        }
      },
      destroy() { cancelAnimationFrame(raf); clearTimeout(sayT); if (ro) ro.disconnect(); scene.stopSounds(); if (addedLite) document.documentElement.classList.remove('lite'); },
    };
  },
};
