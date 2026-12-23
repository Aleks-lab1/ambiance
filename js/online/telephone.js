// Téléphone dessiné : écrire → dessiner → deviner → dessiner… puis on révèle chaque chaîne.
// Chaque joueur traite une chaîne différente et tirée au hasard à chaque manche, sans savoir d'où vient ce qu'il reçoit ni où part son envoi.
// Les dessins voyagent sous forme de traits (journal de canvas.js) : à la révélation, ils se retracent sous les yeux, avec le nom et le personnage de chacun.
// Défis (réglage) : certaines manches de dessin ont une contrainte (éclair, une couleur, un seul trait, à l'aveugle…).
// Réactions pendant la révélation : relayées à tous (api.relay, tvRelay) sans renvoyer la vue (les dessins y sont).
// Idées du bouton « Une idée » rangées par thèmes (js/data/telephone.js) : le chef choisit le thème au lancement.
// Après l'envoi, ce qu'on a fait glisse jusqu'à l'attente (sans révéler de destinataire).
import { h, uid, shuffle, pick, seg, setText, modal } from '../ui.js';
import { icon } from '../icons.js';
import { createBoard, createTools, validLog, cleanLog, replayInto, logToCanvas } from '../canvas.js';
import { sfx, buzz } from '../sfx.js';
import { makeDeck } from '../store.js';
import { themeGrid } from '../common.js';
import { creerPerso } from '../perso.js';
import { monde, modeDe, figures, suspects, barreTemps } from '../partie.js';
import { TV_PID, tvTimer, tvSay, drawNew } from './kit.js';
import { THEMES, ideasOf } from '../data/telephone.js';

const GRACE_MS = 4000;
const MAX_ROUNDS = 8;
const kindOf = (r) => (r === 0 ? 'write' : r % 2 === 1 ? 'draw' : 'guess');
const player = (room, pid) => room.players.find((p) => p.pid === pid);
const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const isLite = () => typeof document !== 'undefined' && document.documentElement.classList.contains('lite');

export const DEFIS = [
  { id: 'eclair', name: '⚡ Éclair', desc: '20 secondes pour dessiner !' },
  { id: 'couleur', name: '🎨 Une seule couleur', desc: 'Tout le dessin avec cette couleur (et la gomme).' },
  { id: 'trait', name: '✍️ D\'un seul trait', desc: 'Sans lever le doigt : un seul trait !' },
  { id: 'aveugle', name: '🙈 À l\'aveugle', desc: 'Tu ne vois pas ce que tu dessines…' },
  { id: 'miroir', name: '↔️ Miroir', desc: 'Tout ce que tu dessines apparaît aussi en miroir.' },
  { id: 'gros', name: '🖌️ Gros pinceau', desc: 'Seulement un très gros pinceau.' },
];
const DEFI_COLORS = ['#e53935', '#1e63d6', '#43a047', '#6b3fd1', '#ff7a1a', '#e84aa3'];
const ECLAIR_S = 20;

export const REACTS = [
  { id: 'rire', icon: 'smiley', color: '#ffb020', label: 'Mort de rire' },
  { id: 'feu', icon: 'fire', color: '#ff6a1a', label: 'Génial' },
  { id: 'bravo', icon: 'hands-clapping', color: '#2ea8ff', label: 'Bravo' },
  { id: 'choc', icon: 'smiley-x-eyes', color: '#9a5cff', label: 'Choqué' },
  { id: 'coeur', icon: 'heart', color: '#ff4d6d', label: 'J\'adore' },
  { id: 'mort', icon: 'skull', color: '#64748b', label: 'Mort' },
];
const REACT_IDS = new Set(REACTS.map((r) => r.id));

// Thèmes des idées : 'all' = tout mélanger. Même clé de pioche chez l'hôte (drawNew) et au bouton « Une idée »
// (makeDeck) : les idées déjà vues dans ce téléphone ne reviennent pas avant d'avoir fait le tour.
const themeOf = (id) => THEMES.find((t) => t.id === id) || null;
const themeId = (id) => (themeOf(id) ? id : 'all');
const themeTiles = () => THEMES.map((t) => ({ id: t.id, emoji: t.emoji, name: t.name, n: t.ideas.length }));
const deckKey = (theme) => 'telephone:' + themeId(theme);
const hostIdea = (s) => drawNew(s, deckKey(s.st.theme), ideasOf(themeId(s.st.theme)));

/** Tire une répartition aléatoire par manche (rectangle latin) : personne ne passe deux fois sur la même chaîne, et les passages changent d'une manche à l'autre. */
export function makePlan(order, R) {
  const N = order.length;
  const plan = [order.slice()];
  const used = order.map((pid) => new Set([pid]));
  const prevEdge = new Map();
  for (let r = 1; r < R; r++) {
    const matchP = new Map();
    const matchC = new Array(N).fill(null);
    const chains = shuffle(Array.from({ length: N }, (_, c) => c));
    const tryMatch = (c, seen) => {
      const prev = plan[r - 1][c];
      const edges = prevEdge.get(prev);
      const avail = order.filter((pid) => !used[c].has(pid));
      const fresh = shuffle(avail.filter((pid) => !(edges && edges.has(pid))));
      const stale = shuffle(avail.filter((pid) => edges && edges.has(pid)));
      for (const pid of [...fresh, ...stale]) {
        if (seen.has(pid)) continue;
        seen.add(pid);
        const other = matchP.get(pid);
        if (other === undefined || tryMatch(other, seen)) {
          matchP.set(pid, c);
          matchC[c] = pid;
          return true;
        }
      }
      return false;
    };
    for (const c of chains) tryMatch(c, new Set());
    plan.push(matchC);
    for (let c = 0; c < N; c++) {
      used[c].add(matchC[c]);
      if (!prevEdge.has(plan[r - 1][c])) prevEdge.set(plan[r - 1][c], new Set());
      prevEdge.get(plan[r - 1][c]).add(matchC[c]);
    }
  }
  return plan;
}

function chainFor(s, pid, r) {
  const row = s.plan && s.plan[r];
  return row ? row.indexOf(pid) : -1;
}

function sendInput(s, pid, api) {
  if (s.phase !== 'play') return;
  const c = chainFor(s, pid, s.round);
  if (c < 0) return;
  const prev = s.round > 0 ? s.chains[c].items[s.round - 1] : null;
  api.sendTo(pid, { t: 'tel', gid: s.gid, round: s.round, kind: s.kind, defi: s.defi || null, input: prev ? { kind: prev.kind, content: prev.content, missing: !!prev.missing } : null });
}

function fillMissing(s) {
  for (const pid of s.order) {
    const c = chainFor(s, pid, s.round);
    if (!s.chains[c].items[s.round]) {
      // Texte manquant : on met une idée au hasard pour que la chaîne continue. Dessin manquant : vide.
      s.chains[c].items[s.round] = { by: pid, kind: s.kind, content: s.kind === 'draw' ? null : hostIdea(s), missing: true };
    }
  }
}

function pickDefi(s) {
  const mode = s.st.defis || 'non';
  if (mode === 'non') return null;
  const drawsLeft = Array.from({ length: s.R - s.round }, (_, k) => kindOf(s.round + k)).filter((k) => k === 'draw').length;
  const go = mode === 'toujours' || Math.random() < 0.4 || (!s.hadDefi && drawsLeft <= 1);
  if (!go) return null;
  const list = DEFIS.filter((d) => d.id !== s.lastDefi && !(d.id === 'eclair' && s.st.drawTime <= ECLAIR_S));
  const d = pick(list);
  s.hadDefi = true;
  s.lastDefi = d.id;
  return d.id === 'couleur' ? { id: d.id, c: pick(DEFI_COLORS) } : { id: d.id };
}

function startRound(room, s, api) {
  s.round++;
  if (s.round >= s.R) { s.phase = 'reveal'; s.rc = 0; s.rs = 0; s.defi = null; return; }
  s.kind = kindOf(s.round);
  s.defi = s.kind === 'draw' ? pickDefi(s) : null;
  const sec = s.kind === 'draw' ? (s.defi && s.defi.id === 'eclair' ? ECLAIR_S : s.st.drawTime) : s.st.writeTime;
  s.sec = sec;
  s.deadline = Date.now() + sec * 1000;
  s.done = {};
  for (const pid of s.order) sendInput(s, pid, api);
}

function everyoneDone(room, s) {
  return s.order.every((pid) => s.done[pid] || !(player(room, pid) && player(room, pid).on));
}

const defiOf = (id) => DEFIS.find((d) => d.id === id);
const isLog = (c) => Array.isArray(c);
const emptyDraw = (it) => !it || it.missing || it.content == null || (isLog(it.content) && !it.content.length);

/** Bandeau du défi de la manche (téléphone et télé). */
function defiBanner(defi, big = false) {
  const d = defi && defiOf(defi.id);
  if (!d) return null;
  return h('div', { class: 'tel-defi' + (big ? ' big' : '') },
    h('span', { class: 'tel-defi-k' }, 'Défi'),
    h('b', null, d.name),
    h('span', null, d.desc),
    defi.c ? h('i', { class: 'tel-defi-c', style: { background: defi.c } }) : null);
}

/** Couche où s'envolent les réactions. */
function flyLayer(cls = '') {
  const el = h('div', { class: 'tel-fly ' + cls, 'aria-hidden': 'true' });
  return {
    el,
    go(r, name) {
      const R = REACTS.find((x) => x.id === r);
      if (!R || el.childElementCount > 40) return;
      const f = h('div', {
        class: 'tel-r',
        style: { left: (6 + Math.random() * 84) + '%', color: R.color, '--dx': ((Math.random() - 0.5) * 90) + 'px', '--rot': ((Math.random() - 0.5) * 50) + 'deg' },
      }, icon(R.icon), name ? h('span', null, name) : null);
      el.append(f);
      setTimeout(() => f.remove(), calm() ? 900 : 2300);
    },
  };
}

/** Texte qui s'écrit lettre par lettre. */
function typeText(el, text, animate) {
  if (!animate || calm()) { setText(el, text); return { finish() {} }; }
  let i = 0;
  const step = Math.max(14, Math.min(40, 1400 / Math.max(1, text.length)));
  el.textContent = '';
  const iv = setInterval(() => {
    i++;
    el.textContent = text.slice(0, i);
    if (i >= text.length) { clearInterval(iv); setText(el, text); }
  }, step);
  return { finish() { clearInterval(iv); setText(el, text); } };
}

/** Dessin d'une étape : rejoué (animate) ou affiché d'un coup. → { el, player } */
function drawingEl(content, animate) {
  if (typeof content === 'string') return { el: h('img', { class: 'tel-img', src: content, alt: 'Dessin' }), player: null };
  const board = createBoard({ editable: false });
  board.el.classList.add('tel-board');
  const player = replayInto(board, content || [], { ms: animate ? null : 0 });
  if (animate) { sfx.scribble(); player.done.then(() => sfx.pop()); }
  return { el: board.el, player, board };
}

// ---------- Image d'une chaîne (à enregistrer ou partager) ----------
function wrapLines(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
function roundRect(ctx, x, y, w, hh, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + hh, r); ctx.arcTo(x + w, y + hh, x, y + hh, r);
  ctx.arcTo(x, y + hh, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
export function chainImage(title, steps) {
  const Wd = 900, pad = 40, inner = Wd - pad * 2;
  const font = (px, w = 700) => `${w} ${px}px Fredoka, system-ui, sans-serif`;
  const probe = document.createElement('canvas').getContext('2d');
  const blocks = steps.map((st) => {
    if (st.kind === 'draw') return { st, hh: 40 + (inner * 3) / 4 };
    probe.font = font(34);
    const lines = wrapLines(probe, '« ' + st.text + ' »', inner - 48);
    return { st, lines, hh: 40 + 32 + lines.length * 44 };
  });
  const head = 150;
  const H = head + blocks.reduce((a, b) => a + b.hh + 26, 0) + 40;
  const c = document.createElement('canvas');
  c.width = Wd; c.height = H;
  const ctx = c.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, Wd, H);
  grad.addColorStop(0, '#e9fff6'); grad.addColorStop(1, '#f3ffe0');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, Wd, H);
  const band = ctx.createLinearGradient(0, 0, Wd, 0);
  band.addColorStop(0, '#00b09b'); band.addColorStop(1, '#96c93d');
  ctx.fillStyle = band; ctx.fillRect(0, 0, Wd, 120);
  ctx.fillStyle = '#fff'; ctx.font = font(46); ctx.textBaseline = 'middle';
  ctx.fillText(title, pad, 52);
  ctx.font = font(22, 600); ctx.globalAlpha = 0.9;
  ctx.fillText('Téléphone dessiné · Ambiance', pad, 94);
  ctx.globalAlpha = 1;
  let y = head;
  for (const b of blocks) {
    ctx.fillStyle = '#5b5873'; ctx.font = font(24, 600); ctx.textBaseline = 'top';
    ctx.fillText(b.st.label, pad, y);
    const top = y + 40;
    ctx.save();
    ctx.shadowColor = 'rgba(30, 20, 60, .18)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6;
    roundRect(ctx, pad, top, inner, b.hh - 40, 22); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.restore();
    if (b.st.kind === 'draw') {
      ctx.save(); roundRect(ctx, pad, top, inner, b.hh - 40, 22); ctx.clip();
      if (b.st.image) ctx.drawImage(b.st.image, pad, top, inner, b.hh - 40);
      ctx.restore();
    } else {
      ctx.fillStyle = '#1d1440'; ctx.font = font(34); ctx.textAlign = 'center';
      b.lines.forEach((l, k) => ctx.fillText(l, Wd / 2, top + 22 + k * 44));
      ctx.textAlign = 'left';
    }
    y += b.hh + 26;
  }
  return c;
}

async function loadImg(src) {
  const im = new Image();
  im.src = src;
  try { await im.decode(); } catch { /* */ }
  return im;
}

async function shareChain(title, items, nameOf) {
  const steps = [];
  for (const it of items) {
    if (!it) continue;
    const name = nameOf(it.by);
    if (it.kind === 'draw') {
      if (emptyDraw(it)) { steps.push({ kind: 'write', label: name + ' n\'a rien dessiné', text: '…' }); continue; }
      const image = typeof it.content === 'string' ? await loadImg(it.content) : logToCanvas(it.content);
      steps.push({ kind: 'draw', label: name + ' a dessiné :', image });
    } else steps.push({ kind: 'write', label: name + (it.kind === 'write' ? ' a écrit :' : ' a cru voir :'), text: it.content });
  }
  const canvas = chainImage(title, steps);
  const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
  const file = new File([blob], title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-') + '.png', { type: 'image/png' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title }); return 'share'; }
  } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
  const a = h('a', { href: URL.createObjectURL(blob), download: file.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return 'download';
}

/** Restrictions de la planche pour un défi. */
function applyDefi(board, defi) {
  if (!defi) return;
  if (defi.id === 'couleur') board.restrict({ palette: [defi.c] });
  if (defi.id === 'trait') board.restrict({ maxActions: 1 });
  if (defi.id === 'aveugle') board.restrict({ blind: true });
  if (defi.id === 'miroir') board.restrict({ mirror: true });
  if (defi.id === 'gros') { board.tool.w = 36; board.restrict({ minW: 30 }); }
}

/** Les joueurs (tête et prénom ; vert = a fini), gardés d'une mise à jour à l'autre. */
function chipsView() {
  const figs = figures({ tete: true });
  const el = h('div', { class: 'tel-chips' });
  const left = h('p', { class: 'tel-left muted small' });
  const chips = new Map();
  return {
    el, left,
    destroy: figs.destroy,
    set(v, nameOf, room) {
      const done = new Set(v.doneList || []);
      for (const [pid, c] of chips) if (!v.players.includes(pid)) { c.remove(); chips.delete(pid); }
      for (const pid of v.players) {
        let c = chips.get(pid);
        if (!c) { c = h('span', { class: 'tel-chip' }, figs.fig(player(room, pid) || { pid }), h('span', null, nameOf(pid))); chips.set(pid, c); el.append(c); }
        if (c.classList.contains('done') !== done.has(pid)) { c.classList.toggle('done', done.has(pid)); if (done.has(pid)) { c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); figs.perso(pid).sauter(); } }
      }
      const rest = v.players.filter((p) => !done.has(p) && (v.online || v.players).includes(p));
      setText(left, rest.length === 0 ? 'Tout le monde a fini !' : rest.length <= 2 ? `Plus que ${rest.map(nameOf).join(' et ')}…` : `${rest.length} joueurs n'ont pas encore fini`);
    },
  };
}

function persoOf(r, pid) {
  const p = r && r.players && r.players.find((x) => x.pid === pid);
  return p ? p.perso || null : null;
}

function destroyPersos(list) {
  for (const p of list) { try { p.destroy(); } catch { /* */ } }
  list.length = 0;
}

function headBadge(perso, cls = 'tel-tete') {
  const fig = creerPerso({ perso, tete: true, saut: false, toucher: false, vivant: !isLite(), repos: true });
  return { el: h('span', { class: cls, 'aria-hidden': 'true' }, fig.el), perso: fig };
}

function miniPerso(perso, toucher = true) {
  const fig = creerPerso({ perso, saut: false, toucher, vivant: !isLite(), repos: true });
  return { el: h('span', { class: 'tel-perso' }, fig.el), perso: fig };
}

function chainTrail(steps, room, nameOf, bag, { interactive = true } = {}) {
  const row = h('div', { class: 'tel-trail' });
  steps.forEach((st, idx) => {
    if (!st) return;
    if (idx > 0) row.append(h('span', { class: 'tel-trail-arr', 'aria-hidden': 'true' }, '→'));
    const mp = miniPerso(persoOf(room, st.by), interactive);
    bag.push(mp.perso);
    const role = st.kind === 'write' ? '✍️' : st.kind === 'draw' ? '🎨' : '🤔';
    row.append(h('div', { class: 'tel-node' },
      mp.el,
      h('span', { class: 'tel-node-name' }, nameOf(st.by)),
      h('span', { class: 'tel-node-role', 'aria-hidden': 'true' }, role)));
  });
  return row;
}

function chainQuote(steps) {
  const texts = steps.filter((s) => s && s.text != null);
  if (!texts.length) return null;
  const first = texts[0].text;
  const last = texts[texts.length - 1].text;
  if (texts.length === 1) return h('div', { class: 'tel-recap-quote' }, `«\u00a0${first}\u00a0»`);
  return h('div', { class: 'tel-recap-quote' }, `«\u00a0${first}\u00a0» → «\u00a0${last}\u00a0»`);
}

export default {
  id: 'telephone',
  name: 'Gartic Phone',
  short: 'Écris, dessine, devine',
  emoji: '📞',
  minPlayers: 3,
  sansScore: true, // pas de points : la télé n'affiche pas le classement
  neuf: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf)
  tvRelay: true, // seulement pour les réactions de la révélation (rien de privé ne passe par le relais)
  defaults: { drawTime: 80, writeTime: 40, defis: 'non', theme: 'all' },

  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('div', { class: 'col' }, h('p', { class: 'muted small' }, 'Thème des idées (bouton « Une idée »)'),
        themeGrid(themeTiles(), themeId(st.theme), (v) => set({ theme: v }), 'idées')),
      h('label', { class: 'field' }, 'Temps pour dessiner', seg([60, 80, 100, 120].map((n) => ({ value: n, label: n + ' s' })), st.drawTime, (v) => set({ drawTime: v }))),
      h('label', { class: 'field' }, 'Temps pour écrire', seg([30, 40, 60].map((n) => ({ value: n, label: n + ' s' })), st.writeTime, (v) => set({ writeTime: v }))),
      h('label', { class: 'field' }, 'Défis de dessin', seg([{ value: 'non', label: 'Aucun' }, { value: 'parfois', label: 'De temps en temps' }, { value: 'toujours', label: 'À chaque dessin' }], st.defis || 'non', (v) => set({ defis: v }))),
      h('p', { class: 'muted tiny' }, `Une partie dure autant de manches qu'il y a de joueurs (${MAX_ROUNDS} maximum). Défis : éclair, une seule couleur, d'un seul trait, à l'aveugle, miroir, gros pinceau.`));
  },

  // Au lancement, le chef choisit le thème des idées (ou « Tout mélanger ») : toucher un thème = lancer.
  choose(st, set) {
    let close = null;
    return modal({
      title: '🎨 Quel thème ?',
      content: h('div', { class: 'col' }, h('p', { class: 'muted small' }, 'Le bouton « Une idée » proposera des phrases de ce thème. Touche un thème pour lancer.'),
        themeGrid(themeTiles(), themeId(st.theme), (v) => { set({ theme: v }); if (close) close(true); }, 'idées')),
      actions: [{ label: 'Annuler', value: false }],
      onOpen: (c) => { close = c; },
    }).then((v) => v === true);
  },

  init(room, st, api) {
    const order = shuffle(room.players.filter((p) => p.on).map((p) => p.pid));
    const R = Math.min(order.length, MAX_ROUNDS);
    const s = { gid: uid(), st, order, N: order.length, R, round: -1, phase: 'play', plan: makePlan(order, R), chains: order.map((owner) => ({ owner, items: [] })), defi: null, rl: {} };
    startRound(room, s, api);
    return s;
  },

  action(room, s, pid, a, api) {
    if (a.type === 'submit' && s.phase === 'play' && a.round === s.round && s.order.includes(pid) && !s.done[pid]) {
      let content = a.content;
      if (s.kind === 'draw') {
        if (Array.isArray(content)) {
          if (!validLog(content)) return false;
          content = cleanLog(content);
        } else if (typeof content !== 'string' || !content.startsWith('data:image/') || content.length > 450000) return false;
      } else {
        content = String(content || '').replace(/\s+/g, ' ').trim().slice(0, 120) || hostIdea(s);
      }
      s.chains[chainFor(s, pid, s.round)].items[s.round] = { by: pid, kind: s.kind, content };
      s.done[pid] = true;
      if (everyoneDone(room, s)) { fillMissing(s); startRound(room, s, api); }
      return true;
    }
    if (a.type === 'step' && pid === room.host && s.phase === 'reveal') {
      s.rs++;
      if (s.rs >= s.R) { s.rc++; s.rs = 0; if (s.rc >= s.N) s.phase = 'end'; }
      return true;
    }
    if (a.type === 'react' && (s.phase === 'reveal' || s.phase === 'end') && REACT_IDS.has(a.r) && player(room, pid)) {
      const now = Date.now();
      if (!s.rl) s.rl = {};
      if (now - (s.rl[pid] || 0) < 150) return false;
      s.rl[pid] = now;
      if (api && api.relay) api.relay({ k: 'tel-r', r: a.r, by: pid }, pid);
      return false;
    }
    if (a.type === 'skip' && pid === room.host && s.phase === 'play') { fillMissing(s); startRound(room, s, api); return true; }
    return false;
  },

  tick(room, s, api) {
    if (s.phase === 'play' && (Date.now() > s.deadline + GRACE_MS || (Object.keys(s.done).length && everyoneDone(room, s)))) {
      fillMissing(s);
      startRound(room, s, api);
      return true;
    }
    return false;
  },

  onSync(room, s, pid, api) { sendInput(s, pid, api); },

  view(room, s, pid) {
    const online = s.order.filter((p) => player(room, p) && player(room, p).on);
    const inGame = s.order.includes(pid);
    const v = {
      gid: s.gid, phase: s.phase, round: s.round, R: s.R, N: s.N, kind: s.kind, deadline: s.deadline, sec: s.sec || 0, defi: s.phase === 'play' ? s.defi || null : null,
      theme: themeId(s.st.theme),
      inGame, myDone: !!(s.done && s.done[pid]), players: s.order, online,
      done: s.done ? Object.keys(s.done).length : 0, total: online.length,
      doneList: s.phase === 'play' && s.done ? s.order.filter((p) => s.done[p]) : [],
    };
    if (s.phase === 'reveal') {
      const ch = s.chains[s.rc];
      v.reveal = { rc: s.rc, rs: s.rs, owner: ch.owner, item: ch.items[s.rs] || null };
    }
    if (s.phase === 'end') {
      v.chains = s.chains.map((ch) => ({
        owner: ch.owner,
        steps: ch.items.map((it) => (it ? { by: it.by, kind: it.kind, text: it.kind === 'draw' ? null : it.content, missing: !!it.missing } : null)),
      }));
    }
    return v;
  },

  tv(room, s) { return this.view(room, s, TV_PID); },

  mount(root, g) {
    const box = h('div', { class: 'col tel' });
    const fly = flyLayer();
    const sol = monde('online', box);
    root.append(sol, fly.el);
    const temps = barreTemps(g);
    let v = null;
    const inputs = {};
    let builtKey = null;
    let board = null;
    let autoTimer = null;
    let submitFn = null;
    const sent = {};
    let lastTick = null;
    let chips = null;
    let mine = null; // ce que je viens d'envoyer (affiché pendant l'attente)
    let flight = null; // ce qui vient de partir : { rect } d'où il part, glisse ensuite vers l'attente
    let ghost = null;
    const decks = {};
    // Idée du bouton « Une idée » : thème choisi par le chef, sans répétition dans ce téléphone.
    const idea = () => {
      const th = (v && v.theme) || 'all';
      if (!decks[th]) decks[th] = makeDeck(deckKey(th), ideasOf(th));
      return decks[th].next();
    };
    // Révélation : éléments gardés d'une mise à jour à l'autre.
    const store = {}; // rc → [items]
    let rev = null;
    let roomRef = null;
    let players = [];
    let lastReact = 0;
    const revPersos = [];
    const endPersos = [];

    const iv = setInterval(() => {
      if (!v || v.phase !== 'play') return;
      const sec = Math.ceil(Math.max(0, v.deadline - g.now()) / 1000);
      if (sec <= 5 && sec > 0 && sec !== lastTick && submitFn) { lastTick = sec; sfx.tick(); }
    }, 250);

    // En haut : la manche et le temps qui se vide (la même barre d'une étape à l'autre).
    const manche = h('span', { class: 'pill' });
    temps.el.prepend(manche);
    function head() {
      setText(manche, `${v.round + 1}/${v.R}`);
      temps.set(v.deadline, Math.max(v.deadline - g.now(), (v.sec || 0) * 1000));
      return temps.el;
    }
    function setProgress() { if (chips) chips.set(v, g.nameOf, roomRef); }
    const oublie = () => { if (chips) { chips.destroy(); chips = null; } };

    function react(r) {
      const now = Date.now();
      if (now - lastReact < 150) return;
      lastReact = now;
      fly.go(r, null);
      sfx.pop(); buzz(8);
      g.send({ type: 'react', r });
    }
    const reactBar = () => h('div', { class: 'tel-reacts' }, REACTS.map((R) => h('button', {
      type: 'button', class: 'tel-react', 'aria-label': R.label, title: R.label, style: { color: R.color }, onclick: () => react(R.id),
    }, icon(R.icon))));

    function buildTask(key, msg) {
      clearTimeout(autoTimer);
      board = null;
      submitFn = null;
      oublie();
      const kind = msg.kind;
      // from : élément d'où part l'envoi (planche ou champ), pour le faire glisser vers l'écran d'attente.
      const doSend = (content, show, from) => {
        if (sent[key]) return;
        sent[key] = true;
        clearTimeout(autoTimer);
        mine = show;
        const r = from && from.isConnected ? from.getBoundingClientRect() : null;
        flight = r && r.width > 0 && r.height > 0 ? { rect: r } : null;
        const flies = !!flight;
        buzz(20);
        g.send({ type: 'submit', round: msg.round, content });
        render();
        // Rien à faire glisser, ou pas d'écran d'attente (dernier à envoyer chez l'hôte : la manche suivante
        // s'affiche tout de suite) : un simple « pop ». Sinon, glide() joue ses sons.
        if (!flies || flight) { flight = null; sfx.pop(); }
      };
      if (kind === 'write') {
        const th = themeOf(v.theme);
        const input = h('input', { class: 'input', maxlength: '120', placeholder: 'Ex. : ' + pick(ideasOf(v.theme)), enterkeyhint: 'send' });
        submitFn = () => { const t = input.value.trim() || idea(); doSend(t, { kind: 'write', text: t }, input); };
        const ideaBtn = h('button', {
          class: 'btn btn-soft tel-idea',
          onclick: () => {
            input.value = idea();
            input.classList.remove('tel-flash'); void input.offsetWidth; input.classList.add('tel-flash');
            sfx.card(); buzz(8);
          },
        }, '🎲 Une idée');
        box.replaceChildren(head(),
          h('div', { class: 'jn-carte tel-feuille anim' },
            h('h2', null, 'Écris une phrase'), h('p', null, 'Un autre joueur devra la dessiner.'),
            input,
            h('div', { class: 'tel-idees' }, ideaBtn, th ? h('span', { class: 'tel-theme' }, 'Idées : ', th.emoji, ' ', th.name) : null)),
          h('div', { class: 'host-dock' }, h('button', { class: 'btn btn-primary', onclick: () => submitFn() }, 'Envoyer')));
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitFn(); });
      } else if (kind === 'draw') {
        board = createBoard({ editable: true });
        applyDefi(board, msg.defi);
        const what = msg.input && msg.input.content ? msg.input.content : idea();
        const b = board;
        submitFn = () => { const log = b.exportLog(); doSend(log, { kind: 'draw', log }, b.el); };
        const task = h('div', { class: 'tel-draw' });
        task.append(
          h('div', { class: 'tel-draw-head' }, head(),
            h('div', { class: 'tel-prompt' }, h('span', null, msg.input && msg.input.missing ? 'Personne n\'a rien écrit, voici une idée :' : 'Quelqu\'un a écrit :'), h('b', null, `« ${what} »`)),
            defiBanner(msg.defi)),
          h('div', { class: 'board-area' }, board.el),
          createTools(board, { full: task }),
          h('button', { class: 'btn btn-primary btn-big btn-block tel-send', onclick: () => submitFn() }, 'Envoyer mon dessin'));
        box.replaceChildren(task);
        if (msg.defi) { sfx.boing(); buzz([30, 40, 30]); }
      } else {
        const input = h('input', { class: 'input', maxlength: '120', placeholder: 'Qu\'est-ce que c\'est ?', enterkeyhint: 'send' });
        submitFn = () => { const t = input.value.trim() || 'Aucune idée 🤷'; doSend(t, { kind: 'guess', text: t }, input); };
        let pic;
        let replayBtn = null;
        if (msg.input && !emptyDraw(msg.input)) {
          const d = drawingEl(msg.input.content, true);
          pic = d.el;
          if (d.board) replayBtn = h('button', { class: 'btn btn-sm tel-revoir', onclick: () => { replayInto(d.board, msg.input.content); } }, '🔁 Revoir le dessin');
        } else pic = h('div', { class: 'tel-vide' }, '😶 Quelqu\'un n\'a rien dessiné… invente quelque chose !');
        box.replaceChildren(head(), h('div', { class: 'tel-devine' },
          h('div', { class: 'tel-papier' }, pic, replayBtn),
          h('div', { class: 'tel-reponse' }, h('h2', null, 'Qu\'est-ce que quelqu\'un a dessiné ?'), input,
            h('button', { class: 'btn btn-primary btn-block', onclick: () => submitFn() }, 'Envoyer'))));
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submitFn(); });
      }
      // Envoi automatique juste avant la fin du temps.
      autoTimer = setTimeout(() => submitFn && submitFn(), Math.max(0, v.deadline - g.now() - 900));
      builtKey = key;
      lastTick = null;
      sfx.go(); buzz([40, 30, 40]);
      setProgress();
    }

    function waiting(text) {
      clearTimeout(autoTimer);
      submitFn = null;
      board = null;
      oublie();
      chips = chipsView();
      let shown = null;
      if (mine && mine.kind === 'draw') {
        const d = drawingEl(mine.log, false);
        d.el.classList.add('tel-mine');
        shown = h('div', { class: 'tel-mine-box' }, h('p', null, v.defi && v.defi.id === 'aveugle' ? '🙈 Voilà ce que tu as dessiné à l\'aveugle :' : 'Ton dessin :'), d.el);
      } else if (mine) shown = h('div', { class: 'tel-text small-text' }, `« ${mine.text} »`);
      const hero = h('div', { class: 'hero-emo tel-env', 'aria-hidden': 'true' }, h('i', { class: 'dos' }), h('i', { class: 'mot' }), h('i', { class: 'devant' }), h('i', { class: 'rabat' }));
      const next = v.round + 1 < v.R
        ? h('p', { class: 'tel-next' }, 'Envoyé au hasard à un autre joueur !')
        : h('p', { class: 'tel-next' }, 'Dernière manche : place à la révélation !');
      box.replaceChildren(head(),
        h('div', { class: 'tel-wait' }, hero, h('h2', null, text), next, h('div', { class: 'jn-carte tel-attend' }, chips.left, chips.el), shown));
      setProgress();
      if (flight) { glide(flight.rect, hero); flight = null; }
    }

    // Ce qu'on vient d'envoyer glisse (en arc, en rétrécissant) vers l'attente, sans révéler de destinataire.
    function glide(from, target) {
      if (ghost) { ghost.remove(); ghost = null; }
      const to = target && target.getBoundingClientRect();
      if (calm() || !to || !to.width || typeof Element.prototype.animate !== 'function') { sfx.pop(); return; }
      let face;
      if (mine && mine.kind === 'draw') face = logToCanvas(mine.log);
      else face = h('div', { class: 'tel-ghost-text' }, `« ${mine ? mine.text : ''} »`);
      const isDraw = mine && mine.kind === 'draw';
      // Un dessin part au format de la planche (4:3), centré sur l'endroit où elle était.
      let w = from.width, hh = from.height;
      if (isDraw) { hh = Math.min(hh, w * 0.75); w = hh / 0.75; }
      const x0 = from.left + (from.width - w) / 2, y0 = from.top + (from.height - hh) / 2;
      ghost = h('div', { class: 'tel-ghost' + (isDraw ? ' draw' : ''), 'aria-hidden': 'true', style: { left: x0 + 'px', top: y0 + 'px', width: w + 'px', height: hh + 'px' } }, face);
      document.body.append(ghost);
      const dx = to.left + to.width / 2 - (x0 + w / 2), dy = to.top + to.height / 2 - (y0 + hh / 2);
      const sc = Math.max(0.06, Math.min(0.45, (to.height * 0.9) / hh));
      const lift = Math.min(90, Math.abs(dy) * 0.35 + 30);
      sfx.swoosh();
      const anim = ghost.animate([
        { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
        { transform: `translate(${dx * 0.12}px, ${-lift * 0.5}px) scale(1.04) rotate(-4deg)`, opacity: 1, offset: 0.18 },
        { transform: `translate(${dx * 0.6}px, ${dy * 0.45 - lift}px) scale(${(1 + sc) / 2.4}) rotate(-10deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${dx}px, ${dy}px) scale(${sc}) rotate(8deg)`, opacity: 0.35 },
      ], { duration: 820, easing: 'cubic-bezier(.45, 0, .35, 1)', fill: 'forwards' });
      const g0 = ghost;
      anim.finished.then(() => {
        g0.remove();
        if (ghost === g0) ghost = null;
        if (!target.isConnected) return;
        target.classList.remove('got'); void target.offsetWidth; target.classList.add('got');
        sfx.pop(); buzz(10);
      }, () => g0.remove());
    }

    function itemLabel(it) {
      const name = g.nameOf(it.by);
      if (it.kind === 'draw') return emptyDraw(it) ? `😶 ${name} n'a rien dessiné` : `🎨 ${name} a dessiné :`;
      return `${it.kind === 'write' ? '✍️' : '🤔'} ${name} ${it.kind === 'write' ? 'a écrit' : 'a cru voir'}${it.missing ? ' (au hasard)' : ''} :`;
    }
    // Une étape : la tête de son auteur, puis sa bulle ou sa feuille. À gauche puis à droite, comme une conversation.
    function stepEl(it, animate, bag = revPersos, k = 0) {
      const cls = 'tel-step' + (k % 2 ? ' droite' : '');
      const badge = headBadge(persoOf(roomRef, it.by));
      bag.push(badge.perso);
      if (animate) badge.perso.sauter();
      const label = h('div', { class: 'tel-who' }, badge.el, h('span', null, itemLabel(it)));
      if (it.kind === 'draw') {
        if (emptyDraw(it)) return { el: h('div', { class: cls }, label), finish() {} };
        const d = drawingEl(it.content, animate);
        return { el: h('div', { class: cls }, label, d.el), finish: () => d.player && d.player.finish() };
      }
      const txt = h('div', { class: 'tel-text' });
      const tw = typeText(txt, `« ${it.content} »`, animate);
      return { el: h('div', { class: cls }, label, txt), finish: tw.finish };
    }

    function buildReveal() {
      const title = h('span', { class: 'pill tel-chain-title' });
      const count = h('span', { class: 'pill' });
      const list = h('div', { class: 'tel-chain' });
      const next = h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => { for (const s of rev.steps) if (s) s.finish(); g.send({ type: 'step' }); } });
      const status = h('p', { class: 'status-line' }, 'Le chef dévoile les étapes une par une…');
      const save = h('button', { class: 'btn btn-block hidden tel-save', onclick: () => doSave(rev.rc) }, '💾 Enregistrer la chaîne');
      const foot = h('div', { class: 'tel-foot' }, reactBar(), save, g.isHost ? next : status);
      box.replaceChildren(h('div', { class: 'row tel-chaine-tete' }, title, count), list, h('div', { class: 'grow' }), foot);
      rev = { gid: v.gid, title, count, list, next, save, rc: -1, steps: [] };
    }

    async function doSave(rc) {
      const items = (store[rc] || []).filter(Boolean);
      if (!items.length) return;
      const owner = rc === (v.reveal && v.reveal.rc) ? v.reveal.owner : store[rc].owner;
      try { await shareChain(`Chaîne de ${g.nameOf(owner)}`, items, g.nameOf); } catch (e) { console.warn(e); }
    }

    function renderReveal() {
      if (!rev || rev.gid !== v.gid || !box.contains(rev.list)) buildReveal();
      const { rc, rs, owner, item } = v.reveal;
      if (!store[rc]) { store[rc] = []; store[rc].owner = owner; }
      if (rev.rc !== rc) {
        rev.rc = rc;
        for (const s of rev.steps) if (s) s.finish();
        destroyPersos(revPersos);
        rev.steps = [];
        rev.list.replaceChildren();
        rev.list.classList.remove('tel-swap'); void rev.list.offsetWidth; rev.list.classList.add('tel-swap');
        const ownerBadge = headBadge(persoOf(roomRef, owner));
        revPersos.push(ownerBadge.perso);
        rev.title.replaceChildren(ownerBadge.el, h('span', null, `Chaîne de ${g.nameOf(owner)}`));
        setText(rev.count, `${rc + 1}/${v.N}`);
        sfx.card();
      }
      // Étapes déjà vues de cette chaîne (gardées dans ce téléphone) puis la nouvelle, animée.
      for (let k = 0; k <= rs; k++) {
        if (rev.steps[k]) continue;
        const it = k === rs ? item : store[rc][k];
        if (!it) continue;
        for (const s of rev.steps) if (s) s.finish();
        const st = stepEl(it, k === rs, revPersos, k);
        rev.steps[k] = st;
        store[rc][k] = it;
        rev.list.append(st.el);
        if (k === rs) {
          if (it.kind !== 'draw') sfx.pop();
          requestAnimationFrame(() => st.el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'nearest' }));
        }
      }
      const last = rc === v.N - 1 && rs === v.R - 1;
      const endOfChain = rs === v.R - 1;
      setText(rev.next, last ? '🏁 Terminer' : endOfChain ? 'Chaîne suivante →' : 'Étape suivante →');
      rev.save.classList.toggle('hidden', !endOfChain);
      builtKey = 'reveal';
    }

    function renderEnd() {
      if (builtKey === 'end') return;
      sfx.end();
      destroyPersos(revPersos);
      destroyPersos(endPersos);
      const list = Array.isArray(v.chains) ? v.chains : Object.keys(store).map(Number).sort((a, b) => a - b).map((rc) => ({
        owner: store[rc].owner,
        steps: (store[rc] || []).filter(Boolean).map((it) => ({ by: it.by, kind: it.kind, text: it.kind === 'draw' ? null : it.content, missing: !!it.missing })),
      }));
      const cards = list.map((ch, rc) => {
        const badge = headBadge(persoOf(roomRef, ch.owner));
        endPersos.push(badge.perso);
        const items = (store[rc] || []).filter(Boolean);
        let bodyEl = null;
        let toggleBtn = null;
        if (items.length) {
          bodyEl = h('div', { class: 'tel-recap-body hidden' });
          let loaded = false;
          toggleBtn = h('button', {
            type: 'button',
            class: 'btn btn-ghost btn-sm',
            onclick: () => {
              const open = bodyEl.classList.toggle('hidden');
              if (!open && !loaded) {
                loaded = true;
                items.forEach((it, k) => bodyEl.append(stepEl(it, false, endPersos, k).el));
              }
              setText(toggleBtn, open ? '👁️ Voir les étapes' : '🙈 Masquer');
            },
          }, '👁️ Voir les étapes');
        }
        const saveBtn = items.length ? h('button', { type: 'button', class: 'btn btn-soft btn-sm tel-save-btn', onclick: () => doSave(rc) }, '💾 Enregistrer') : null;
        return h('div', { class: 'tel-recap' },
          h('div', { class: 'tel-recap-head' }, badge.el, h('b', null, `Chaîne de ${g.nameOf(ch.owner)}`)),
          chainTrail(ch.steps, roomRef, g.nameOf, endPersos, { interactive: true }),
          chainQuote(ch.steps),
          toggleBtn || saveBtn ? h('div', { class: 'tel-recap-actions' }, toggleBtn, saveBtn) : null,
          bodyEl);
      });
      box.replaceChildren(
        h('div', { class: 'center tel-fin' }, h('h2', null, 'Toutes les chaînes sont révélées !'), h('p', null, 'Alors, quelle chaîne a le plus dérapé ?')),
        cards.length ? h('div', { class: 'tel-recaps' }, cards) : null,
        h('div', { class: 'grow' }),
        h('div', { class: 'tel-foot' }, reactBar(), g.hostBar()));
      builtKey = 'end';
    }

    function render() {
      if (!v) return;
      if (v.phase === 'play') {
        const key = v.gid + ':' + v.round;
        if (!v.inGame) { if (builtKey !== 'spect') { oublie(); box.replaceChildren(h('div', { class: 'big-center' }, h('div', { class: 'hero-emo' }, '👀'), h('h2', null, 'Partie en cours'), h('p', null, 'Tu pourras jouer à la prochaine partie !'))); builtKey = 'spect'; } return; }
        if (sent[key] || v.myDone) { if (builtKey !== key + ':wait') { waiting('C\'est envoyé !'); builtKey = key + ':wait'; } else setProgress(); return; }
        if (builtKey === key) { setProgress(); return; }
        const msg = inputs[key];
        if (!msg) { if (builtKey !== key + ':load') { box.replaceChildren(h('div', { class: 'big-center' }, h('p', { class: 'muted' }, 'Chargement…'))); builtKey = key + ':load'; } return; }
        mine = null;
        flight = null;
        buildTask(key, msg);
        return;
      }
      clearTimeout(autoTimer);
      submitFn = null;
      oublie();
      temps.set(0);
      if (v.phase === 'reveal') renderReveal();
      else if (v.phase === 'end') renderEnd();
    }

    return {
      update(r, view) {
        roomRef = r;
        players = r.players;
        sol.dataset.m = modeDe(r);
        if (v && view.gid !== v.gid) {
          builtKey = null; rev = null;
          destroyPersos(revPersos); destroyPersos(endPersos);
          for (const k of Object.keys(store)) delete store[k];
        }
        v = view;
        render();
        if (g.isHost && v.phase === 'play' && !box.querySelector('.tel-skip')) {
          box.append(h('button', { class: 'btn btn-ghost btn-sm tel-skip', onclick: () => g.send({ type: 'skip' }) }, '⏭ Passer à la manche suivante'));
        }
      },
      onMessage(m) {
        if (m.t !== 'tel') return;
        inputs[m.gid + ':' + m.round] = m;
        if (v) render();
      },
      onDraw(op) {
        if (op && op.k === 'tel-r') {
          const p = players.find((x) => x.pid === op.by);
          fly.go(op.r, p ? p.name : null);
        }
      },
      destroy() {
        clearInterval(iv); clearTimeout(autoTimer); temps.stop(); oublie();
        destroyPersos(revPersos); destroyPersos(endPersos);
        fly.el.remove(); if (ghost) ghost.remove();
        document.documentElement.classList.remove('drawing-full');
      },
    };
  },

  // ---------- Écran télé ----------
  tvMount(root, g) {
    const say = tvSay();
    const timer = tvTimer(g);
    const mur = suspects(); // tout le monde debout ; un tampon « Fini ! » sur ceux qui ont envoyé
    const sub = h('div', { class: 'tel-tv-sub' });
    const defiBox = h('div', { class: 'tel-tv-defi' });
    const play = h('div', { class: 'tv-fill tel-tv-play' }, h('div', { class: 'tel-tv-haut' }, h('div', null, sub, say.el), timer.el), defiBox, mur.el);
    const title = h('div', { class: 'tel-tv-title' });
    const prevBox = h('div', { class: 'tel-tv-box prev' });
    const curBox = h('div', { class: 'tel-tv-box cur' });
    const trail = h('div', { class: 'tel-tv-trail' });
    const dots = h('div', { class: 'tel-tv-dots' });
    const pair = h('div', { class: 'tel-tv-pair' }, prevBox, h('div', { class: 'tel-tv-arrow', 'aria-hidden': 'true' }, icon('arrow-right')), curBox);
    const rev = h('div', { class: 'tv-fill tel-tv-rev hidden' }, title, pair, trail, dots);
    const endRecaps = h('div', { class: 'tel-tv-recaps' });
    const end = h('div', { class: 'tv-fill tel-tv-end hidden' }, h('h2', null, 'Toutes les chaînes sont révélées !'), h('p', null, 'Alors, quelle chaîne a le plus dérapé ?'), endRecaps);
    const fly = flyLayer('tv');
    root.append(play, rev, end, fly.el);
    let room = null;
    let shownDefi = null;
    let vus = new Set();
    let chainKey = null;
    let stepKey = null;
    let items = [];
    let cur = null;
    let ended = false;
    const tvRevPersos = [];
    const tvStepPersos = [];
    const tvEndPersos = [];

    const box = (it, animate, big) => {
      const name = (room && room.players.find((p) => p.pid === it.by) || {}).name || '?';
      const badge = headBadge(persoOf(room, it.by));
      tvStepPersos.push(badge.perso);
      if (animate) badge.perso.sauter();
      const text = it.kind === 'draw'
        ? (emptyDraw(it) ? `😶 ${name} n'a rien dessiné` : `🎨 ${name} a dessiné :`)
        : `${it.kind === 'write' ? '✍️' : '🤔'} ${name} ${it.kind === 'write' ? 'a écrit' : 'a cru voir'} :`;
      const label = h('div', { class: 'tel-who' }, badge.el, h('span', null, text));
      if (it.kind === 'draw') {
        if (emptyDraw(it)) return { els: [label], finish() {} };
        const d = drawingEl(it.content, animate);
        return { els: [label, d.el], finish: () => d.player && d.player.finish() };
      }
      const txt = h('div', { class: 'tel-text' + (big ? ' big' : '') });
      const tw = typeText(txt, `« ${it.content} »`, animate);
      return { els: [label, txt], finish: tw.finish };
    };

    return {
      update(r, v) {
        room = r;
        play.classList.toggle('hidden', v.phase !== 'play');
        rev.classList.toggle('hidden', v.phase !== 'reveal');
        end.classList.toggle('hidden', v.phase !== 'end');
        if (v.phase === 'play') {
          if (ended) { ended = false; destroyPersos(tvEndPersos); destroyPersos(tvRevPersos); destroyPersos(tvStepPersos); endRecaps.replaceChildren(); }
          setText(sub, `Manche ${v.round + 1} / ${v.R}`);
          say.set(v.kind === 'write' ? '✍️ Chacun écrit une phrase' : v.kind === 'draw' ? '🎨 Tout le monde dessine !' : '🤔 Chacun devine le dessin reçu');
          const dk = v.defi ? v.defi.id + (v.defi.c || '') + v.round : null;
          if (dk !== shownDefi) { shownDefi = dk; defiBox.replaceChildren(...(v.defi ? [defiBanner(v.defi, true)] : [])); if (v.defi) sfx.boing(); }
          timer.set(v.deadline);
          const finis = new Set(v.doneList || []);
          mur.maj((v.players || []).map((pid) => player(r, pid)).filter(Boolean).map((p) => ({ p, tampon: finis.has(p.pid) ? 'Fini !' : '', bon: true })));
          for (const pid of finis) if (!vus.has(pid)) { const f = mur.perso(pid); if (f) f.sauter(); }
          vus = finis;
          return;
        }
        timer.set(0);
        if (v.phase === 'reveal') {
          const { rc, rs, owner, item } = v.reveal;
          const ck = v.gid + ':' + rc;
          if (ck !== chainKey) {
            chainKey = ck; items = []; stepKey = null;
            destroyPersos(tvRevPersos);
            const name = (r.players.find((p) => p.pid === owner) || {}).name || '?';
            const badge = headBadge(persoOf(r, owner));
            tvRevPersos.push(badge.perso);
            title.replaceChildren(badge.el, h('span', null, `Chaîne de ${name}`));
            sfx.card();
          }
          if (item) items[rs] = item;
          const sk = ck + ':' + rs;
          if (sk !== stepKey) {
            stepKey = sk;
            if (cur) cur.finish();
            destroyPersos(tvStepPersos);
            const prev = rs > 0 ? items[rs - 1] : null;
            prevBox.replaceChildren(...(prev ? box(prev, false, false).els : []));
            pair.classList.toggle('solo', !prev); // 1re étape : seule, au milieu
            if (item) { cur = box(item, true, true); curBox.replaceChildren(...cur.els); } else curBox.replaceChildren();
            curBox.classList.remove('in'); void curBox.offsetWidth; curBox.classList.add('in');
            const trailNodes = [];
            for (let k = 0; k < v.R; k++) {
              if (k > 0) trailNodes.push(h('span', { class: 'tel-trail-arr', 'aria-hidden': 'true' }, '→'));
              if (k <= rs && items[k]) {
                const b = headBadge(persoOf(r, items[k].by));
                tvStepPersos.push(b.perso);
                trailNodes.push(h('span', { class: 'tel-tv-trail-item' }, b.el, h('span', null, g.nameOf(items[k].by))));
              } else trailNodes.push(h('span', { class: 'tel-tv-trail-q' }, '?'));
            }
            trail.replaceChildren(...trailNodes);
            dots.replaceChildren(...Array.from({ length: v.R }, (_, k) => h('i', { class: k < rs ? 'seen' : k === rs ? 'now' : '' })));
          }
          return;
        }
        if (v.phase === 'end' && !ended) {
          ended = true;
          sfx.end();
          destroyPersos(tvRevPersos);
          destroyPersos(tvStepPersos);
          destroyPersos(tvEndPersos);
          const list = Array.isArray(v.chains) ? v.chains : [];
          endRecaps.replaceChildren(...list.map((ch) => h('div', { class: 'tel-tv-recap' },
            chainTrail(ch.steps, r, g.nameOf, tvEndPersos, { interactive: false }),
            chainQuote(ch.steps))));
        }
      },
      onDraw(op) {
        if (op && op.k === 'tel-r') {
          const p = room && room.players.find((x) => x.pid === op.by);
          fly.go(op.r, p ? p.name : null);
        }
      },
      destroy() {
        timer.stop();
        mur.destroy();
        if (cur) cur.finish();
        destroyPersos(tvRevPersos);
        destroyPersos(tvStepPersos);
        destroyPersos(tvEndPersos);
      },
    };
  },
};
