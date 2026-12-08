// Planche à dessin synchronisable : toutes les actions sont des « ops » rejouables.
// Coordonnées logiques entières sur 800×600, identiques sur tous les écrans.
//
// Journal (log) : liste d'éléments dessinés, dans l'ordre.
//   trait   { k: 's', id, c, w, p: [x, y, x, y…], b?: pinceau, a?: opacité, m?: 1 (miroir) }
//   remplir { k: 'f', x, y, c, m? }
//   forme   { k: 'h', t: 'l' | 'r' | 'e' (trait droit, rectangle, ellipse), x1, y1, x2, y2, c, w, a?, fl?: 1 (pleine), m? }
//   effacer { k: 'c' } : repère « tout effacé » (on peut l'annuler) : on dessine depuis le dernier repère.
// Ops : les mêmes ('s' = début d'un trait, 'a' = points ajoutés au trait id), plus 'u' (annuler le dernier
// élément) et 'full' (journal complet). Pinceaux : 'pen' (feutre, par défaut), 'cal' (calligraphie),
// 'spray' (bombe, points tirés d'après l'id du trait : le même dessin partout), 'neon' (néon).
import { h } from './ui.js';
import { icon } from './icons.js';

export const W = 800;
export const H = 600;

export const COLORS = [
  '#111111', '#555555', '#a0a0a0', '#ffffff', '#8e1b1b', '#e53935', '#ff7eb6', '#e84aa3',
  '#ff7a1a', '#ffb38a', '#ffd23f', '#fff3b0', '#1e6b3a', '#43a047', '#a5e05a', '#1fb5ad',
  '#1a2a6c', '#1e63d6', '#6ec6ff', '#6b3fd1', '#b79cff', '#8b5a2b', '#d2a679', '#f5c9a6',
];
export const SIZES = [4, 9, 18, 36];
export const BRUSHES = ['pen', 'cal', 'spray', 'neon'];
export const SHAPES = ['l', 'r', 'e'];
const MAX_W = 80;
const ERASER = '#ffffff';

const num = Number.isFinite;
const col = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const okA = (a) => a === undefined || (num(a) && a >= 0.05 && a <= 1);
const okB = (b) => b === undefined || BRUSHES.includes(b);
const okFlag = (m) => m === undefined || m === 0 || m === 1;
const okW = (w) => num(w) && w > 0 && w <= MAX_W;
const pts = (p) => Array.isArray(p) && p.length % 2 === 0 && p.every(num);

export function validOp(op) {
  if (!op || typeof op !== 'object') return false;
  switch (op.k) {
    case 's': return num(op.id) && col(op.c) && okW(op.w) && pts(op.p) && op.p.length === 2 && okA(op.a) && okB(op.b) && okFlag(op.m);
    case 'a': return num(op.id) && pts(op.p) && op.p.length <= 400;
    case 'f': return num(op.x) && num(op.y) && col(op.c) && okFlag(op.m);
    case 'h': return SHAPES.includes(op.t) && [op.x1, op.y1, op.x2, op.y2].every(num) && col(op.c) && okW(op.w) && okA(op.a) && okFlag(op.fl) && okFlag(op.m);
    case 'u': case 'c': return true;
    default: return false;
  }
}

/** Élément du journal tiré d'une op (seulement les champs connus). */
function entryOf(op) {
  let e;
  if (op.k === 's') e = { k: 's', id: op.id, c: op.c, w: op.w, p: op.p.slice(0, op.p.length) };
  else if (op.k === 'f') e = { k: 'f', x: op.x, y: op.y, c: op.c };
  else if (op.k === 'h') { e = { k: 'h', t: op.t, x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2, c: op.c, w: op.w }; if (op.fl) e.fl = 1; }
  else if (op.k === 'c') return { k: 'c' };
  else return null;
  if (op.k !== 'f' && op.a !== undefined && op.a < 1) e.a = op.a;
  if (op.k === 's' && op.b && op.b !== 'pen') e.b = op.b;
  if (op.m) e.m = 1;
  return e;
}

/** Journal complet valide ? (dessin envoyé d'un coup : Téléphone dessiné). maxNums = nombre total de coordonnées. */
export function validLog(log, maxNums = 40000) {
  if (!Array.isArray(log) || log.length > 3000) return false;
  let n = 0;
  for (const e of log) {
    if (!e || typeof e !== 'object') return false;
    if (e.k === 's') {
      if (!(num(e.id) && col(e.c) && okW(e.w) && pts(e.p) && e.p.length >= 2 && okA(e.a) && okB(e.b) && okFlag(e.m))) return false;
      n += e.p.length;
    } else if (e.k === 'f' || e.k === 'h') {
      if (!validOp(e)) return false;
      n += 4;
    } else if (e.k !== 'c') return false;
    if (n > maxNums) return false;
  }
  return true;
}

/** Copie propre d'un journal (champs connus seulement). */
export function cleanLog(log) {
  return (log || []).map((e) => entryOf(e)).filter(Boolean);
}

/** Applique une op au journal (côté hôte, sans dessin). */
export function applyToLog(log, op) {
  switch (op.k) {
    case 's': log.push(entryOf({ ...op, p: op.p.slice(0, 2) })); break;
    case 'a': {
      for (let i = log.length - 1; i >= 0; i--) {
        if (log[i].k === 's' && log[i].id === op.id) { log[i].p.push(...op.p); break; }
      }
      break;
    }
    case 'f': case 'h': log.push(entryOf(op)); break;
    case 'u': log.pop(); break;
    case 'c': log.push({ k: 'c' }); break;
    default: break;
  }
}

// ---------- Dessin ----------
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = (r, g, b) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');

function floodFill(g, x, y, color) {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const [r, gg, b] = hexToRgb(color);
  const i0 = (y * W + x) * 4;
  const tr = d[i0], tg = d[i0 + 1], tb = d[i0 + 2];
  if (Math.abs(tr - r) + Math.abs(tg - gg) + Math.abs(tb - b) < 8) return;
  const tol = 90;
  const seen = new Uint8Array(W * H);
  const match = (idx) => {
    const j = idx * 4;
    return Math.abs(d[j] - tr) + Math.abs(d[j + 1] - tg) + Math.abs(d[j + 2] - tb) <= tol;
  };
  const stack = [x, y];
  while (stack.length) {
    const py = stack.pop();
    let px = stack.pop();
    let idx = py * W + px;
    while (px >= 0 && !seen[idx] && match(idx)) { px--; idx--; }
    px++; idx++;
    let up = false, down = false;
    while (px < W && !seen[idx] && match(idx)) {
      seen[idx] = 1;
      const j = idx * 4;
      d[j] = r; d[j + 1] = gg; d[j + 2] = b; d[j + 3] = 255;
      if (py > 0) {
        const u = idx - W;
        if (!seen[u] && match(u)) { if (!up) { stack.push(px, py - 1); up = true; } } else up = false;
      }
      if (py < H - 1) {
        const dn = idx + W;
        if (!seen[dn] && match(dn)) { if (!down) { stack.push(px, py + 1); down = true; } } else down = false;
      }
      px++; idx++;
    }
  }
  // Petit débordement d'1 px pour couvrir l'anticrénelage des bords.
  for (let yy = 1; yy < H - 1; yy++) {
    for (let xx = 1; xx < W - 1; xx++) {
      const k = yy * W + xx;
      if (seen[k]) continue;
      if (seen[k - 1] || seen[k + 1] || seen[k - W] || seen[k + W]) {
        const j = k * 4;
        const dist = Math.abs(d[j] - tr) + Math.abs(d[j + 1] - tg) + Math.abs(d[j + 2] - tb);
        if (dist <= 260) { d[j] = r; d[j + 1] = gg; d[j + 2] = b; }
      }
    }
  }
  g.putImageData(img, 0, 0);
}

/** Petit générateur au hasard reproductible (bombe : les mêmes points sur tous les écrans). */
function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Chemin lissé (courbes passant par le milieu des segments). */
function smoothPath(g, p) {
  g.beginPath();
  g.moveTo(p[0], p[1]);
  if (p.length <= 4) { g.lineTo(p[p.length - 2], p[p.length - 1]); return; }
  for (let i = 2; i < p.length - 2; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2);
  g.lineTo(p[p.length - 2], p[p.length - 1]);
}

function mixWhite(hex, k) {
  const [r, g, b] = hexToRgb(hex);
  return toHex(Math.round(r + (255 - r) * k), Math.round(g + (255 - g) * k), Math.round(b + (255 - b) * k));
}

function rawStroke(g, e) {
  const p = e.p, w = e.w, c = e.c;
  g.strokeStyle = c; g.fillStyle = c; g.lineCap = 'round'; g.lineJoin = 'round';
  const b = e.b || 'pen';
  if (b === 'spray') {
    const rand = rng(e.id);
    const step = Math.max(2, w / 4);
    const dots = Math.round(w * 0.55) + 4;
    const dot = Math.max(1.2, w / 22);
    g.beginPath();
    const stamp = (x, y) => {
      for (let k = 0; k < dots; k++) {
        const ang = rand() * Math.PI * 2, rad = w * Math.sqrt(rand());
        g.rect(x + Math.cos(ang) * rad, y + Math.sin(ang) * rad, dot, dot);
      }
    };
    stamp(p[0], p[1]);
    let carry = 0;
    for (let i = 2; i < p.length; i += 2) {
      const x0 = p[i - 2], y0 = p[i - 1], dx = p[i] - x0, dy = p[i + 1] - y0;
      const len = Math.hypot(dx, dy);
      let t = step - carry;
      while (t <= len) { stamp(x0 + dx * t / len, y0 + dy * t / len); t += step; }
      carry = len - (t - step);
    }
    g.fill();
    return;
  }
  if (b === 'cal') {
    const nx = (w / 2) * 0.7071, ny = -(w / 2) * 0.7071;
    const quad = (ax, ay, bx, by) => {
      g.beginPath();
      g.moveTo(ax + nx, ay + ny); g.lineTo(bx + nx, by + ny); g.lineTo(bx - nx, by - ny); g.lineTo(ax - nx, ay - ny);
      g.closePath(); g.fill();
    };
    if (p.length === 2) quad(p[0] - 0.5, p[1] + 0.5, p[0] + 0.5, p[1] - 0.5);
    for (let i = 2; i < p.length; i += 2) quad(p[i - 2], p[i - 1], p[i], p[i + 1]);
    g.lineWidth = Math.max(1, w * 0.12);
    smoothPath(g, p); g.stroke();
    return;
  }
  if (b === 'neon') {
    g.save();
    g.shadowColor = c; g.shadowBlur = Math.max(6, w * 1.1);
    g.lineWidth = Math.max(2, w * 0.6);
    if (p.length === 2) { g.beginPath(); g.arc(p[0], p[1], g.lineWidth / 2, 0, Math.PI * 2); g.fill(); } else { smoothPath(g, p); g.stroke(); }
    g.shadowBlur = 0;
    g.strokeStyle = mixWhite(c, 0.75); g.fillStyle = g.strokeStyle;
    g.lineWidth = Math.max(1, w * 0.22);
    if (p.length === 2) { g.beginPath(); g.arc(p[0], p[1], g.lineWidth / 2, 0, Math.PI * 2); g.fill(); } else { smoothPath(g, p); g.stroke(); }
    g.restore();
    return;
  }
  g.lineWidth = w;
  if (p.length === 2) { g.beginPath(); g.arc(p[0], p[1], w / 2, 0, Math.PI * 2); g.fill(); return; }
  smoothPath(g, p); g.stroke();
}

function rawShape(g, e) {
  g.strokeStyle = e.c; g.fillStyle = e.c; g.lineWidth = e.w; g.lineCap = 'round'; g.lineJoin = 'round';
  const x = Math.min(e.x1, e.x2), y = Math.min(e.y1, e.y2), w = Math.abs(e.x2 - e.x1), hh = Math.abs(e.y2 - e.y1);
  g.beginPath();
  if (e.t === 'l') { g.moveTo(e.x1, e.y1); g.lineTo(e.x2, e.y2); g.stroke(); return; }
  if (e.t === 'r') g.rect(x, y, w, hh);
  else { if (w < 1 && hh < 1) return; g.ellipse(x + w / 2, y + hh / 2, Math.max(0.5, w / 2), Math.max(0.5, hh / 2), 0, 0, Math.PI * 2); }
  if (e.fl) g.fill(); else g.stroke();
}

let layer = null;
function layerCtx() {
  if (!layer) { layer = document.createElement('canvas'); layer.width = W; layer.height = H; }
  return layer.getContext('2d');
}

/** Dessine un élément du journal (trait, forme, remplissage) sur le contexte g. */
export function drawEntry(g, e) {
  if (e.k === 'f') {
    floodFill(g, e.x, e.y, e.c);
    if (e.m) floodFill(g, W - e.x, e.y, e.c);
    return;
  }
  if (e.k !== 's' && e.k !== 'h') return;
  const a = e.a == null ? 1 : e.a;
  const t = a < 1 ? layerCtx() : g;
  if (a < 1) t.clearRect(0, 0, W, H);
  const raw = e.k === 's' ? rawStroke : rawShape;
  raw(t, e);
  if (e.m) { t.save(); t.translate(W, 0); t.scale(-1, 1); raw(t, e); t.restore(); }
  if (a < 1) { g.save(); g.globalAlpha = a; g.drawImage(layer, 0, 0); g.restore(); }
}

/** Index du premier élément visible (après le dernier « tout effacé »). */
function startOf(log) {
  for (let i = log.length - 1; i >= 0; i--) if (log[i].k === 'c') return i + 1;
  return 0;
}

function paint(g, log) {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  for (let i = startOf(log); i < log.length; i++) drawEntry(g, log[i]);
}

/** Le dessin du journal sur un canvas 800×600 (fond blanc). */
export function logToCanvas(log) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  paint(c.getContext('2d', { willReadFrequently: true }), log || []);
  return c;
}

/** Ramer-Douglas-Peucker : retire les points inutiles d'un trait (sans changement visible). */
function simplify(p, eps) {
  const n = p.length / 2;
  if (n <= 3) return p.slice();
  const keep = new Uint8Array(n);
  keep[0] = 1; keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const ax = p[a * 2], ay = p[a * 2 + 1], bx = p[b * 2], by = p[b * 2 + 1];
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs(dy * p[i * 2] - dx * p[i * 2 + 1] + bx * ay - by * ax) / len;
      if (d > best) { best = d; bi = i; }
    }
    if (best > eps) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(p[i * 2], p[i * 2 + 1]);
  return out;
}

/** Journal compact à envoyer : seulement ce qui est visible, traits allégés. */
export function compactLog(log) {
  const out = [];
  for (let i = startOf(log); i < log.length; i++) {
    const e = entryOf(log[i]);
    if (!e) continue;
    if (e.k === 's' && e.b !== 'spray') e.p = simplify(e.p.map(Math.round), 0.9);
    else if (e.k === 's') e.p = e.p.map(Math.round);
    out.push(e);
  }
  return out;
}

const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Rejoue un journal sur une planche, trait par trait, comme si on le dessinait (ms = durée, sinon d'après la taille).
 * → { done (promesse), finish() (tout de suite à la fin), stop() }
 */
export function replayInto(board, log, { ms = null } = {}) {
  const items = [];
  for (let i = startOf(log || []); i < log.length; i++) items.push(log[i]);
  let total = 0;
  for (const e of items) total += e.k === 's' ? Math.max(1, e.p.length / 2) : 25;
  const dur = ms != null ? ms : Math.max(900, Math.min(4200, total * 3.2));
  let i = 0, j = 0, doneU = 0, raf = 0, stopped = false, t0 = 0, resolve;
  const done = new Promise((r) => { resolve = r; });
  const opOf = (e) => (e.k === 's' ? { ...e, k: 's', id: e.id, p: e.p.slice(0, 2) } : e);
  function advance(target) {
    while (i < items.length && doneU < target) {
      const e = items[i];
      if (e.k !== 's') { board.apply(e); doneU += 25; i++; continue; }
      if (j === 0) { board.apply(opOf(e)); j = 2; doneU += 1; if (j >= e.p.length) { i++; j = 0; } continue; }
      const k = Math.max(1, Math.min((e.p.length - j) / 2, Math.ceil(target - doneU)));
      board.apply({ k: 'a', id: e.id, p: e.p.slice(j, j + k * 2) });
      j += k * 2; doneU += k;
      if (j >= e.p.length) { i++; j = 0; }
    }
  }
  function end() { if (stopped) return; stopped = true; cancelAnimationFrame(raf); resolve(); }
  function frame(now) {
    if (stopped) return;
    if (!t0) t0 = now;
    advance(total * Math.min(1, (now - t0) / dur));
    if (i >= items.length) end(); else raf = requestAnimationFrame(frame);
  }
  board.apply({ k: 'full', log: [] });
  if (!items.length || dur <= 0 || calm()) { advance(Infinity); end(); } else raf = requestAnimationFrame(frame);
  return { done, finish() { if (!stopped) { advance(Infinity); end(); } }, stop: end };
}

/**
 * Crée une planche.
 * onOp(op) est appelé pour chaque action locale à diffuser.
 */
export function createBoard({ editable = false, onOp = () => {} } = {}) {
  const cv = h('canvas', { class: 'board', width: W, height: H });
  const g = cv.getContext('2d', { willReadFrequently: true });
  const base = document.createElement('canvas');
  base.width = W; base.height = H;
  const bg = base.getContext('2d');
  const cover = h('div', { class: 'board-blind' }, '🙈 À l\'aveugle : dessine sans regarder !');
  const zoomChip = h('button', { type: 'button', class: 'board-zoom hidden', 'aria-label': 'Revenir à 100 %' });
  const wrap = h('div', { class: 'board-wrap' + (editable ? '' : ' locked') }, cover, cv, zoomChip);
  let log = [];
  let redoStack = [];
  const tool = { c: COLORS[0], w: SIZES[1], mode: 'pen', b: 'pen', a: 1, shape: 'r', fl: 0, m: 0 };
  const limits = { palette: null, minW: 0, mirror: false, maxActions: 0, blind: false };
  const listeners = new Set();
  let enabled = editable;
  const view = { z: 1, tx: 0, ty: 0 };

  const changed = () => { for (const f of listeners) f(); };
  function clear() { g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H); }
  clear();
  const snapshot = () => { bg.drawImage(cv, 0, 0); };
  const restoreBase = () => { g.drawImage(base, 0, 0); };
  function redraw() { paint(g, log); }

  function apply(op) {
    switch (op.k) {
      case 'full': log = cleanLog(op.log || []); redoStack = []; redraw(); break;
      case 's': { snapshot(); const e = entryOf(op); log.push(e); drawEntry(g, e); break; }
      case 'a': {
        const lastE = log[log.length - 1];
        if (lastE && lastE.k === 's' && lastE.id === op.id) { lastE.p.push(...op.p); restoreBase(); drawEntry(g, lastE); return; }
        for (let i = log.length - 1; i >= 0; i--) if (log[i].k === 's' && log[i].id === op.id) { log[i].p.push(...op.p); redraw(); break; }
        return;
      }
      case 'f': case 'h': { const e = entryOf(op); log.push(e); drawEntry(g, e); break; }
      case 'u': log.pop(); redraw(); break;
      case 'c': log.push({ k: 'c' }); clear(); break;
      default: return;
    }
    changed();
  }
  const emit = (op) => { apply(op); onOp(op); };
  const visibleCount = () => log.length - startOf(log);
  const canAct = () => !limits.maxActions || visibleCount() < limits.maxActions;

  // ---- Zoom et déplacement ----
  function applyView() {
    const ww = wrap.clientWidth || 1, wh = wrap.clientHeight || 1;
    view.z = Math.max(1, Math.min(6, view.z));
    view.tx = Math.min(0, Math.max(ww - ww * view.z, view.tx));
    view.ty = Math.min(0, Math.max(wh - wh * view.z, view.ty));
    cv.style.transform = view.z > 1.001 ? `translate(${view.tx}px, ${view.ty}px) scale(${view.z})` : '';
    zoomChip.classList.toggle('hidden', view.z <= 1.001);
    zoomChip.replaceChildren(icon('magnifying-glass-minus'), ` ${Math.round(view.z * 100)} %`);
    wrap.classList.toggle('zoomed', view.z > 1.001);
  }
  function zoomAt(f, cx, cy) {
    const r = wrap.getBoundingClientRect();
    const mx = cx == null ? r.width / 2 : cx - r.left, my = cy == null ? r.height / 2 : cy - r.top;
    const ux = (mx - view.tx) / view.z, uy = (my - view.ty) / view.z;
    view.z = Math.max(1, Math.min(6, view.z * f));
    view.tx = mx - ux * view.z; view.ty = my - uy * view.z;
    applyView();
  }
  function resetView() { view.z = 1; view.tx = 0; view.ty = 0; applyView(); }
  zoomChip.addEventListener('click', resetView);

  // ---- Saisie ----
  const down = new Map();
  let mode = null; // 'draw' | 'shape' | 'tap' | 'pan' | 'pinch' | 'lock'
  let cur = null, buf = [], flushTimer = null, last = null, downAt = 0, curPts = 0;
  let shapeFrom = null, shapeTo = null, tapAt = null, pan = null, pinch = null;
  const flush = () => {
    clearTimeout(flushTimer); flushTimer = null;
    if (cur && buf.length) { for (let i = 0; i < buf.length; i += 400) onOp({ k: 'a', id: cur, p: buf.slice(i, i + 400) }); buf = []; }
  };
  const pos = (e) => {
    const r = cv.getBoundingClientRect();
    return [
      Math.max(0, Math.min(W, Math.round((e.clientX - r.left) / r.width * W))),
      Math.max(0, Math.min(H, Math.round((e.clientY - r.top) / r.height * H))),
    ];
  };
  const strokeColor = () => (tool.mode === 'eraser' ? ERASER : tool.c);
  const strokeW = () => (tool.mode === 'eraser' ? Math.max(tool.w, 18) : Math.max(tool.w, limits.minW));
  const mirrorOn = () => (limits.mirror || tool.m ? 1 : 0);
  function shapeEntry() {
    const e = { k: 'h', t: tool.shape, x1: shapeFrom[0], y1: shapeFrom[1], x2: shapeTo[0], y2: shapeTo[1], c: tool.c, w: Math.max(tool.w, limits.minW) };
    if (tool.a < 1) e.a = tool.a;
    if (tool.fl && tool.shape !== 'l') e.fl = 1;
    if (mirrorOn()) e.m = 1;
    return e;
  }
  function blocked() {
    wrap.classList.remove('nope'); void wrap.offsetWidth; wrap.classList.add('nope');
    for (const f of listeners) f('blocked');
  }
  function endStroke() { if (cur) { flush(); cur = null; last = null; } }
  function cancelGesture() {
    if (mode === 'draw' && cur) {
      // Un 2e doigt juste après le 1er : c'est un zoom, pas un trait.
      if (performance.now() - downAt < 400 || curPts < 8) { flush(); cur = null; emit({ k: 'u' }); } else endStroke();
    } else if (mode === 'shape') restoreBase();
    tapAt = null;
  }

  cv.addEventListener('pointerdown', (e) => {
    if (!enabled) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (down.size === 2) {
      cancelGesture();
      const [a, b] = [...down.values()];
      const r = wrap.getBoundingClientRect();
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: view.z, ux: ((a.x + b.x) / 2 - r.left - view.tx) / view.z, uy: ((a.y + b.y) / 2 - r.top - view.ty) / view.z };
      mode = 'pinch';
      return;
    }
    if (down.size > 2 || mode === 'lock' || mode === 'pinch') return;
    if (tool.mode === 'hand' || e.button === 1 || e.button === 2 || spaceHeld) {
      mode = 'pan'; pan = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty };
      return;
    }
    const [x, y] = pos(e);
    downAt = performance.now();
    if (tool.mode === 'pick') { mode = 'tap'; tapAt = [x, y]; return; }
    if (!canAct()) { blocked(); mode = 'lock'; return; }
    if (tool.mode === 'fill') { mode = 'tap'; tapAt = [x, y]; return; }
    if (tool.mode === 'shape') { mode = 'shape'; snapshot(); shapeFrom = [x, y]; shapeTo = [x, y]; return; }
    mode = 'draw';
    redoStack = [];
    cur = Math.floor(Math.random() * 1e9) + 1;
    last = [x, y]; curPts = 1;
    const op = { k: 's', id: cur, c: strokeColor(), w: strokeW(), p: [x, y] };
    if (tool.mode !== 'eraser') { if (tool.b !== 'pen') op.b = tool.b; if (tool.a < 1) op.a = tool.a; }
    if (mirrorOn()) op.m = 1;
    emit(op);
  });
  cv.addEventListener('pointermove', (e) => {
    if (!down.has(e.pointerId)) return;
    e.preventDefault();
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (mode === 'pinch' && pinch && down.size >= 2) {
      const [a, b] = [...down.values()];
      const r = wrap.getBoundingClientRect();
      view.z = Math.max(1, Math.min(6, pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d));
      view.tx = (a.x + b.x) / 2 - r.left - pinch.ux * view.z;
      view.ty = (a.y + b.y) / 2 - r.top - pinch.uy * view.z;
      applyView();
      return;
    }
    if (mode === 'pan' && pan) { view.tx = pan.tx + e.clientX - pan.x; view.ty = pan.ty + e.clientY - pan.y; applyView(); return; }
    if (mode === 'shape') { shapeTo = pos(e); restoreBase(); drawEntry(g, shapeEntry()); return; }
    if (mode !== 'draw' || !cur) return;
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    const add = [];
    for (const ev of (evs.length ? evs : [e])) {
      const [x, y] = pos(ev);
      if (last && Math.abs(x - last[0]) + Math.abs(y - last[1]) < 3) continue;
      last = [x, y];
      add.push(x, y);
    }
    if (!add.length) return;
    curPts += add.length / 2;
    apply({ k: 'a', id: cur, p: add });
    buf.push(...add);
    if (buf.length > 300) flush();
    else if (!flushTimer) flushTimer = setTimeout(flush, 45);
  });
  const up = (e, cancelled) => {
    if (!down.has(e.pointerId)) return;
    down.delete(e.pointerId);
    if (mode === 'draw') endStroke();
    else if (mode === 'shape' && !cancelled) {
      restoreBase();
      if (Math.abs(shapeTo[0] - shapeFrom[0]) + Math.abs(shapeTo[1] - shapeFrom[1]) > 3) { redoStack = []; emit(shapeEntry()); }
    } else if (mode === 'tap' && tapAt && !cancelled) {
      const [x, y] = tapAt;
      if (tool.mode === 'fill') {
        redoStack = [];
        const op = { k: 'f', x, y, c: tool.c };
        if (mirrorOn()) op.m = 1;
        emit(op);
      } else if (tool.mode === 'pick') {
        const d = g.getImageData(x, y, 1, 1).data;
        const c = toHex(d[0], d[1], d[2]);
        if (!limits.palette || limits.palette.includes(c)) tool.c = c;
        tool.mode = tool.before || 'pen';
        for (const f of listeners) f('tool');
      }
    }
    tapAt = null;
    if (mode === 'pinch' || mode === 'pan') pinch = pan = null;
    mode = down.size ? 'lock' : null;
  };
  cv.addEventListener('pointerup', (e) => up(e, false));
  cv.addEventListener('pointercancel', (e) => up(e, true));
  cv.addEventListener('lostpointercapture', (e) => { if (down.has(e.pointerId)) up(e, mode === 'tap'); });
  cv.addEventListener('contextmenu', (e) => e.preventDefault());
  wrap.addEventListener('wheel', (e) => {
    if (!enabled) return;
    e.preventDefault();
    zoomAt(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY);
  }, { passive: false });
  let spaceHeld = false;

  function undo() {
    if (!log.length) return;
    redoStack.push(log[log.length - 1]);
    emit({ k: 'u' });
  }
  function redo() {
    const e = redoStack.pop();
    if (!e) return;
    if (e.k === 's') {
      const op = { ...e, p: e.p.slice(0, 2) };
      emit(op);
      for (let i = 2; i < e.p.length; i += 400) emit({ k: 'a', id: e.id, p: e.p.slice(i, i + 400) });
    } else emit({ ...e });
    changed();
  }

  return {
    el: wrap,
    canvas: cv,
    apply,
    tool,
    limits,
    get log() { return log; },
    get enabled() { return enabled; },
    setEditable(v) { enabled = v; wrap.classList.toggle('locked', !v); if (!v) { endStroke(); mode = null; down.clear(); } },
    undo,
    redo,
    canUndo: () => log.length > 0,
    canRedo: () => redoStack.length > 0,
    clearAll() { if (!visibleCount()) return; redoStack = []; emit({ k: 'c' }); },
    isEmpty: () => visibleCount() === 0,
    exportLog: () => compactLog(log),
    onChange(f) { listeners.add(f); return () => listeners.delete(f); },
    /** Défis : { palette: [couleurs], minW, mirror, maxActions, blind }. */
    restrict(l) {
      Object.assign(limits, l);
      if (limits.palette && !limits.palette.includes(tool.c)) tool.c = limits.palette[0];
      if (limits.minW && tool.w < limits.minW) tool.w = limits.minW;
      wrap.classList.toggle('blind', !!limits.blind);
      for (const f of listeners) f('tool');
    },
    zoomBy: (f) => zoomAt(f),
    resetView,
    get zoom() { return view.z; },
    setSpace(v) { spaceHeld = v; wrap.classList.toggle('panning', v); },
  };
}

// ---------- Barre d'outils ----------
const TOOLS = [
  ['pen', 'pencil-simple', 'Crayon'], ['eraser', 'eraser', 'Gomme'], ['fill', 'paint-bucket', 'Remplir'],
  ['pick', 'eyedropper', 'Pipette'], ['shape', 'shapes', 'Formes'], ['hand', 'magnifying-glass-plus', 'Zoom'],
];
const BRUSH_NAMES = [['pen', 'pen-nib', 'Feutre'], ['cal', 'paint-brush-broad', 'Plume'], ['spray', 'spray-bottle', 'Bombe'], ['neon', 'lightning', 'Néon']];
const SHAPE_NAMES = [['l', 'line-segment', 'Trait droit'], ['r', 'rectangle', 'Rectangle'], ['e', 'circle', 'Ellipse']];

/**
 * Barre d'outils complète du dessinateur. opts.full = élément à passer en plein écran (bouton « Agrandir »).
 */
export function createTools(board, opts = {}) {
  const t = board.tool;
  const L = board.limits;
  const el = h('div', { class: 'tools' });
  const mainRow = h('div', { class: 'tool-row tool-main' });
  const subRow = h('div', { class: 'tool-row tool-sub' });
  const colorRow = h('div', { class: 'tool-colors' });
  const current = h('span', { class: 'tool-current', 'aria-hidden': 'true' });
  const picker = h('input', { type: 'color', value: t.c, 'aria-label': 'Choisir une couleur' });
  const pickerWrap = h('label', { class: 'swatch swatch-any', title: 'Toutes les couleurs' }, picker, icon('plus'));
  const sizeIn = h('input', { type: 'range', min: '2', max: '60', step: '1', value: String(t.w), 'aria-label': 'Taille' });
  const alphaIn = h('input', { type: 'range', min: '10', max: '100', step: '5', value: String(Math.round(t.a * 100)), 'aria-label': 'Opacité' });
  const sizeDot = h('i', { class: 'tool-dot' });
  const alphaVal = h('span', { class: 'tool-val' });
  const sliders = h('div', { class: 'tool-sliders' },
    h('label', { class: 'tool-slider' }, h('span', null, 'Taille'), sizeIn, h('span', { class: 'tool-dot-box' }, sizeDot)),
    h('label', { class: 'tool-slider' }, h('span', null, 'Opacité'), alphaIn, alphaVal));
  const hint = h('p', { class: 'tool-hint hidden' });
  el.append(mainRow, subRow, colorRow, sliders, hint);

  const tb = (name, label, onclick, on = false, extra = '') => h('button', {
    type: 'button', class: 'tool-btn' + (on ? ' on' : '') + extra, 'aria-label': label, title: label, 'aria-pressed': on ? 'true' : 'false', onclick,
  }, icon(name), h('span', { class: 'tl' }, label));
  const chip = (name, label, onclick, on = false, extra = '') => h('button', {
    type: 'button', class: 'tool-chip' + (on ? ' on' : '') + extra, 'aria-label': label, title: label, 'aria-pressed': on ? 'true' : 'false', onclick,
  }, icon(name), h('span', { class: 'tl' }, label));
  const setMode = (m) => { if (m === 'pick' && t.mode !== 'pick') t.before = t.mode; t.mode = m; render(); };

  let undoBtn, redoBtn;
  function renderMain() {
    undoBtn = tb('arrow-u-up-left', 'Annuler', () => board.undo(), false, ' tool-hist');
    redoBtn = tb('arrow-u-up-right', 'Refaire', () => board.redo(), false, ' tool-hist');
    mainRow.replaceChildren(...TOOLS.map(([m, ic, label]) => tb(ic, label, () => setMode(m), t.mode === m)), undoBtn, redoBtn);
    refreshHist();
  }
  function refreshHist() {
    if (undoBtn) undoBtn.disabled = !board.canUndo();
    if (redoBtn) redoBtn.disabled = !board.canRedo();
  }
  function renderSub() {
    const parts = [];
    if (t.mode === 'pen') parts.push(...BRUSH_NAMES.map(([b, ic, label]) => chip(ic, label, () => { t.b = b; render(); }, t.b === b)));
    if (t.mode === 'shape') {
      parts.push(...SHAPE_NAMES.map(([s, ic, label]) => chip(ic, label, () => { t.shape = s; render(); }, t.shape === s)));
      if (t.shape !== 'l') parts.push(chip(t.fl ? 'circle' : 'circle-dashed', t.fl ? 'Pleine' : 'Contour', () => { t.fl = t.fl ? 0 : 1; render(); }, !!t.fl, ' tool-keep'));
    }
    if (t.mode === 'pick') parts.push(h('span', { class: 'tool-say' }, 'Touche le dessin pour prendre sa couleur'));
    if (t.mode === 'hand') {
      parts.push(chip('magnifying-glass-minus', 'Moins', () => board.zoomBy(1 / 1.5), false, ' tool-keep'), chip('magnifying-glass-plus', 'Plus', () => board.zoomBy(1.5), false, ' tool-keep'), chip('arrows-in-simple', '100 %', () => board.resetView(), false, ' tool-keep'));
    }
    // Outils de la planche (à droite, en icônes seules sur un écran étroit) ; le reste défile si besoin.
    const mirror = chip('flip-horizontal', 'Miroir', () => { if (!L.mirror) { t.m = t.m ? 0 : 1; render(); } }, !!(t.m || L.mirror), ' tool-x');
    if (L.mirror) mirror.disabled = true;
    const wipe = chip('trash', 'Tout effacer', () => board.clearAll(), false, ' tool-x');
    const extras = [mirror, wipe];
    if (opts.full) extras.push(chip(isFull() ? 'corners-in' : 'corners-out', isFull() ? 'Réduire' : 'Agrandir', () => toggleFull(), false, ' tool-x'));
    subRow.replaceChildren(h('div', { class: 'tool-ctx' }, ...parts), ...extras);
  }
  function renderColors() {
    const list = L.palette || COLORS;
    current.style.background = t.mode === 'eraser' ? '#fff' : t.c;
    current.style.opacity = String(t.mode === 'eraser' ? 1 : Math.max(0.25, t.a));
    picker.value = t.c;
    const sw = list.map((c) => h('button', {
      type: 'button', class: 'swatch' + (t.c === c && t.mode !== 'eraser' ? ' on' : ''), style: { background: c }, 'aria-label': 'Couleur ' + c,
      onclick: () => { t.c = c; if (t.mode === 'eraser' || t.mode === 'pick' || t.mode === 'hand') t.mode = 'pen'; render(); },
    }));
    colorRow.replaceChildren(current, ...(L.palette ? [] : [pickerWrap]), ...sw);
  }
  function renderSliders() {
    sizeIn.min = String(Math.max(2, L.minW || 2));
    sizeIn.value = String(t.w);
    alphaIn.value = String(Math.round(t.a * 100));
    const shown = Math.max(t.w, L.minW || 0);
    const d = Math.min(30, Math.max(3, shown * 0.5));
    sizeDot.style.width = d + 'px'; sizeDot.style.height = d + 'px';
    sizeDot.style.background = t.mode === 'eraser' ? '#bbb' : t.c;
    sizeDot.style.opacity = String(Math.max(0.25, t.a));
    alphaVal.textContent = Math.round(t.a * 100) + ' %';
  }
  function render() { renderMain(); renderSub(); renderColors(); renderSliders(); }
  sizeIn.addEventListener('input', () => { t.w = Math.max(+sizeIn.value, L.minW || 0); renderSliders(); });
  alphaIn.addEventListener('input', () => { t.a = Math.max(0.1, Math.min(1, +alphaIn.value / 100)); renderSliders(); current.style.opacity = String(Math.max(0.25, t.a)); });
  picker.addEventListener('input', () => { t.c = picker.value.toLowerCase(); if (t.mode === 'eraser' || t.mode === 'pick' || t.mode === 'hand') t.mode = 'pen'; render(); });

  let hintTimer = null;
  function say(text) {
    hint.textContent = text;
    hint.classList.remove('hidden');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hint.classList.add('hidden'), 2600);
  }
  board.onChange((why) => {
    if (why === 'tool') { render(); return; }
    if (why === 'blocked') { say(L.maxActions === 1 ? 'Un seul trait ! Annule pour recommencer.' : 'Plus d\'action possible.'); return; }
    refreshHist();
  });

  // Plein écran (la zone de dessin et ses outils prennent tout l'écran).
  const isFull = () => !!(opts.full && opts.full.classList.contains('draw-full'));
  let fullWatch = null;
  function toggleFull(force) {
    if (!opts.full) return;
    const on = force == null ? !isFull() : force;
    opts.full.classList.toggle('draw-full', on);
    document.documentElement.classList.toggle('drawing-full', on);
    clearInterval(fullWatch);
    if (on) fullWatch = setInterval(() => { if (!opts.full.isConnected) { document.documentElement.classList.remove('drawing-full'); clearInterval(fullWatch); } }, 500);
    board.resetView();
    renderSub();
  }

  // Raccourcis clavier (ordinateur).
  const onKey = (e) => {
    if (!el.isConnected) { document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp); return; }
    if (!board.enabled || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'color')) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); if (e.shiftKey) board.redo(); else board.undo(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'y') { e.preventDefault(); board.redo(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k === ' ') { e.preventDefault(); board.setSpace(true); return; }
    const map = { b: 'pen', p: 'pen', e: 'eraser', f: 'fill', g: 'fill', i: 'pick', r: 'shape', h: 'hand' };
    if (map[k]) { setMode(map[k]); return; }
    if (k === '[' || k === '-') { t.w = Math.max(L.minW || 2, t.w - 3); renderSliders(); }
    if (k === ']' || k === '+') { t.w = Math.min(60, t.w + 3); renderSliders(); }
    if (k === 'escape' && isFull()) toggleFull(false);
  };
  const onKeyUp = (e) => { if (e.key === ' ') board.setSpace(false); };
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKeyUp);

  render();
  el.toggleFull = toggleFull;
  return el;
}
