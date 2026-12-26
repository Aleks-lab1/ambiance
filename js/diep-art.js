// Diep.io : rendu Canvas 2D fidèle (solo, Online, split-screen TV 1-4 joueurs, vue entière 5+ joueurs,
// mini-carte, flèche du leader, aperçus de chars pour les cartes d'évolution) + sons synthétiques légers.
import { TANKS, SHAPE_DEFS, TEAM_COLORS, champVueDe, scoreTxt, premierDuClassement } from './diep-core.js';
import { settings } from './store.js';
import { buzz } from './sfx.js';
import { ratioDessin } from './online/tele-qualite.js';

const TAU = Math.PI * 2;
const STROKE_LIGHT = '#555555';
const STROKE_DARK = '#161b26';
const BARREL_FILL = '#999999';
const BARREL_DARK = '#7b8496';
const COLOR_SELF = '#00b2e1';
const COLOR_ENEMY = '#f14e54';
const COLOR_NEUTRAL = '#ffe869';

// ---------- Sons synthétiques discrets (liés à settings.sound) ----------
let audioCtx = null;
let lastShootSfx = 0;
let lastPopSfx = 0;
function ac() {
  if (!settings.sound) return null;
  if (!audioCtx) {
    const C = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!C) return null;
    audioCtx = new C();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}
function playTone(f0, f1, dur, vol, type = 'triangle', when = 0) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + when;
  const o = c.createOscillator(), g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

export const diepSfx = {
  play(ev) {
    if (!ev) return;
    const now = performance.now();
    if (ev.type === 'shoot' || ev.type === 'trap' || ev.type === 'drone') {
      if (now - lastShootSfx < 55) return;
      lastShootSfx = now;
      const r = ev.extra || 10;
      const heavy = r >= 16;
      const f = ev.type === 'trap' ? 210 : ev.type === 'drone' ? 360 : heavy ? 165 : Math.max(240, 520 - r * 14);
      playTone(f, f * 0.48, heavy ? 0.11 : 0.06, heavy ? 0.11 : 0.055, heavy ? 'sawtooth' : 'triangle');
    } else if (ev.type === 'pop') {
      if (now - lastPopSfx < 45) return;
      lastPopSfx = now;
      const f = ev.extra > 40 ? 280 : 560;
      playTone(f, f * 1.45, 0.065, 0.08, 'sine');
    } else if (ev.type === 'stat') {
      playTone(620 + (ev.extra || 0) * 35, 840 + (ev.extra || 0) * 35, 0.07, 0.09, 'triangle');
    } else if (ev.type === 'lvl') {
      playTone(523, 659, 0.09, 0.11, 'triangle', 0);
      playTone(784, 1046, 0.14, 0.11, 'triangle', 0.07);
    } else if (ev.type === 'evo') {
      [523, 659, 784, 1047].forEach((f, i) => playTone(f, f, 0.12, 0.11, 'triangle', i * 0.06));
      buzz(35);
    } else if (ev.type === 'kill') {
      playTone(440, 880, 0.11, 0.14, 'triangle', 0);
      playTone(660, 1175, 0.16, 0.13, 'sine', 0.08);
      buzz([25, 30, 40]);
    } else if (ev.type === 'death') {
      playTone(260, 72, 0.34, 0.16, 'sawtooth');
      buzz([60, 40, 90]);
    } else if (ev.type === 'dom' || ev.type === 'boss') {
      playTone(330, 440, 0.18, 0.14, 'sawtooth', 0);
      playTone(440, 330, 0.24, 0.13, 'sawtooth', 0.18);
    }
  },
};

// ---------- Détection thème sombre Ambiance ----------
// Le thème ne change pas à chaque image : `getComputedStyle` (recalcul de style) n'est relu qu'une fois par seconde.
const SOMBRE = { t: -1e9, v: false };
function estSombre() {
  if (typeof document === 'undefined') return false;
  const now = typeof performance !== 'undefined' ? performance.now() : 0;
  if (now - SOMBRE.t < 1000) return SOMBRE.v;
  SOMBRE.t = now;
  SOMBRE.v = lireSombre();
  return SOMBRE.v;
}
function lireSombre() {
  const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg') || '';
  const m = bg.match(/#([0-9a-f]{6})/i);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const lum = ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114;
  return lum < 110;
}

function couleurEntite(e, viewer) {
  const def = TANKS[e.tank];
  if (e.boss && def && def.color) return def.color;
  if (e.closer) return COLOR_NEUTRAL;
  if (e.dominator && e.team === -2) return COLOR_NEUTRAL;
  if (e.team >= 0) return TEAM_COLORS[e.team % TEAM_COLORS.length];
  if (viewer && e.id === viewer.id) return COLOR_SELF;
  if (!viewer && e.pid) {
    // Vue TV globale 5+ joueurs : distinguer les joueurs humains par teinte nette
    let h = 0;
    for (let i = 0; i < e.pid.length; i++) h = (h * 31 + e.pid.charCodeAt(i)) >>> 0;
    return TEAM_COLORS[h % TEAM_COLORS.length];
  }
  return COLOR_ENEMY;
}

function couleurProj(p, viewer) {
  if (p.closer) return COLOR_NEUTRAL;
  if (p.boss) return '#f177dd';
  if (p.kind === 'sunchip') return '#ffe869';
  if (p.team >= 0) return TEAM_COLORS[p.team % TEAM_COLORS.length];
  if (viewer && p.ownerId === viewer.id) return COLOR_SELF;
  return COLOR_ENEMY;
}

/**
 * Mode allégé (lot 3.3) : `html.lite`, posé pour les télés et les appareils faibles ou tout seul quand la partie tombe sous 30 images/s
 * (`js/online/leger.js`). Lu à chaque image. Il coupe la netteté (pixels normaux au lieu de 2×, 4 fois moins à peindre) et les petits
 * effets (cercles d'explosion, pulsations) ; le champ de vision, les formes, les noms et la vue d'ensemble de la télé ne changent pas.
 */
function modeLeger() {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('lite');
}

// ---------- Primitives géométriques Diep.io ----------
function polyPath(ctx, x, y, r, sides, rot) {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = rot + (i * TAU) / sides;
    const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function trapPath(ctx, x, y, r, rot) {
  // Étoile/trappe concave iconique de Diep.io (3 pointes larges)
  ctx.beginPath();
  const pts = 6;
  for (let i = 0; i < pts; i++) {
    const a = rot + (i * TAU) / pts;
    const rr = i % 2 === 0 ? r * 1.15 : r * 0.52;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function starPath(ctx, x, y, rOut, rIn, spikes, rot) {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = rot + (i * Math.PI) / spikes;
    const rr = i % 2 === 0 ? rOut : rIn;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function dessinerCanon(ctx, R, b, rec, strokeCol, barrelCol) {
  const push = (rec || 0) * R * 0.22;
  const l = Math.max(0.4 * R, b.l * R - push);
  const hw = (b.w * R) / 2;
  const off = (b.off || 0) * R;
  ctx.save();
  ctx.rotate(b.a || 0);
  ctx.fillStyle = barrelCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = Math.max(2, R * 0.13);
  ctx.lineJoin = 'round';

  if (b.shape === 'mg' || b.shape === 'drone' || b.shape === 'skimmer') {
    const flare = b.shape === 'drone' ? 1.38 : b.shape === 'skimmer' ? 0.72 : 1.24;
    const hw0 = b.shape === 'skimmer' ? hw * 1.15 : hw * 0.85;
    const hw1 = hw * flare;
    ctx.beginPath();
    ctx.moveTo(0, off - hw0);
    ctx.lineTo(l, off - hw1);
    ctx.lineTo(l, off + hw1);
    ctx.lineTo(0, off + hw0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else if (b.shape === 'trap') {
    // Tube + embout évasé de lance-trappe
    const mid = l * 0.72;
    ctx.beginPath();
    ctx.moveTo(0, off - hw * 0.75);
    ctx.lineTo(mid, off - hw * 0.75);
    ctx.lineTo(l, off - hw * 1.22);
    ctx.lineTo(l, off + hw * 1.22);
    ctx.lineTo(mid, off + hw * 0.75);
    ctx.lineTo(0, off + hw * 0.75);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.rect(0, off - hw, l, hw * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

export function dessinerChar(ctx, e, t, fillCol, strokeCol, barrelCol, alpha = 1, leger = false) {
  const def = TANKS[e.tank] || TANKS.tank;
  const R = e.r || 22;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(e.x, e.y);

  // Coque tournante (Smasher, Landmine, Spike, Dominator)
  if (def.body === 'smasher') {
    ctx.fillStyle = strokeCol;
    polyPath(ctx, 0, 0, R * 1.24, 6, t * 2.2);
    ctx.fill();
  } else if (def.body === 'landmine') {
    ctx.fillStyle = strokeCol;
    polyPath(ctx, 0, 0, R * 1.28, 6, t * 1.8);
    ctx.fill();
    polyPath(ctx, 0, 0, R * 1.28, 6, -t * 1.4 + Math.PI / 6);
    ctx.fill();
  } else if (def.body === 'spike') {
    ctx.fillStyle = strokeCol;
    starPath(ctx, 0, 0, R * 1.38, R * 0.94, 12, t * 2.8);
    ctx.fill();
  } else if (def.body === 'dominator') {
    ctx.fillStyle = strokeCol;
    polyPath(ctx, 0, 0, R * 1.22, 6, 0);
    ctx.fill();
  }

  // Canons arrière puis canons avant
  ctx.save();
  ctx.rotate(e.a);
  for (let i = 0; i < def.barrels.length; i++) {
    if (def.barrels[i].back) dessinerCanon(ctx, R, def.barrels[i], e.recoil && e.recoil[i], strokeCol, barrelCol);
  }
  for (let i = 0; i < def.barrels.length; i++) {
    if (!def.barrels[i].back) dessinerCanon(ctx, R, def.barrels[i], e.recoil && e.recoil[i], strokeCol, barrelCol);
  }
  ctx.restore();

  // Auto-tourelles périphériques (Auto 3, Auto 5) sous ou sur le corps
  const lw = Math.max(2.2, R * 0.14);
  ctx.fillStyle = fillCol;
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = lw;
  ctx.lineJoin = 'round';

  if (def.body === 'square' || def.body === 'summoner') {
    ctx.save();
    ctx.rotate(e.a);
    ctx.beginPath();
    ctx.rect(-R, -R, R * 2, R * 2);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  } else if (def.body === 'guardian' || def.body === 'defender') {
    polyPath(ctx, 0, 0, R * 1.22, 3, e.a);
    ctx.fill(); ctx.stroke();
  } else if (def.body === 'mothership') {
    polyPath(ctx, 0, 0, R * 1.05, 16, t * 0.25);
    ctx.fill(); ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.fill(); ctx.stroke();
  }

  // Halo clignotant d'invincibilité au spawn
  if (e.invinc > 0) {
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = alpha * (leger ? 0.7 : 0.45 + 0.45 * Math.sin(t * 14));   // allégé : l'info « invincible » reste, sans clignoter
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, R + 7, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  // Auto-tourelles (centrées ou montées sur le bord)
  if (def.turrets && def.turrets.length) {
    for (let ti = 0; ti < def.turrets.length; ti++) {
      const td = def.turrets[ti];
      const ts = (e.turrets && e.turrets[ti]) || { a: e.a + td.a, recoil: 0 };
      const mountA = e.a + (td.a || 0);
      const tx = Math.cos(mountA) * (td.dist * R);
      const ty = Math.sin(mountA) * (td.dist * R);
      const tR = R * (td.size || 0.44);
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(ts.a);
      const l = td.l * R * 0.72 - (ts.recoil || 0) * R * 0.14;
      const hw = (td.w * R) * 0.36;
      ctx.fillStyle = barrelCol;
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = Math.max(1.8, R * 0.1);
      ctx.beginPath(); ctx.rect(0, -hw, l, hw * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, tR, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

// Aperçu miniature d'un char (pour les cartes d'évolution en haut à gauche)
export function dessinerApercuChar(canvas, tankId) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth || 56, h = canvas.clientHeight || 56;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const fake = {
    tank: tankId, x: w / 2, y: h / 2, a: -Math.PI / 4, r: Math.min(w, h) * 0.23,
    recoil: [], turrets: [], invinc: 0,
  };
  dessinerChar(ctx, fake, 0.6, COLOR_SELF, STROKE_LIGHT, BARREL_FILL, 1);
}

// ---------- Dessin d'un viewport complet ----------
function dessinerViewport(ctx, w, vx, vy, vw, vh, viewer, titre, isDark, nowSec, leger = false, premier) {
  const strokeCol = isDark ? STROKE_DARK : STROKE_LIGHT;
  const barrelCol = isDark ? BARREL_DARK : BARREL_FILL;
  const bgGrid = isDark ? '#1e2430' : '#cdcdcd';
  const bgOut = isDark ? '#141922' : '#b8b8b8';
  const gridCol = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.075)';

  // Caméra : soit centrée sur viewer (avec zoom Sniper/FoV + décalage Predator), soit vue entière
  let camX = w.W / 2, camY = w.H / 2, zoom = 1;
  if (viewer) {
    const camTarget = viewer.pilotingDom ? (w.tanks.find((t) => t.id === viewer.pilotingDom) || viewer) : viewer;
    camX = camTarget.x + (camTarget.predOff ? camTarget.predOff.x : 0);
    camY = camTarget.y + (camTarget.predOff ? camTarget.predOff.y : 0);
    const fov = champVueDe(camTarget);
    const baseSpan = 1680 * fov;
    zoom = Math.max(vw, vh) / baseSpan;
  } else {
    zoom = Math.min((vw - 24) / w.W, (vh - 24) / w.H);
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(vx, vy, vw, vh);
  ctx.clip();

  // Fond hors-carte
  ctx.fillStyle = bgOut;
  ctx.fillRect(vx, vy, vw, vh);

  // Transformer dans le repère monde
  ctx.translate(vx + vw / 2, vy + vh / 2);
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // Fond de l'arène
  ctx.fillStyle = bgGrid;
  ctx.fillRect(0, 0, w.W, w.H);

  // Cases Breakout
  if (w.mode === 'breakout' && w.breakout) {
    for (const tl of w.breakout.tiles) {
      ctx.fillStyle = tl.team >= 0 ? TEAM_COLORS[tl.team % TEAM_COLORS.length] : (isDark ? '#2a3242' : '#dcdcdc');
      ctx.globalAlpha = tl.team >= 0 ? 0.24 : 0.35;
      ctx.fillRect(tl.x + 2, tl.y + 2, tl.w - 4, tl.h - 4);
      if (tl.hp < tl.maxHp && tl.attTeam >= 0) {
        const ratio = 1 - tl.hp / tl.maxHp;
        ctx.fillStyle = TEAM_COLORS[tl.attTeam % TEAM_COLORS.length];
        ctx.globalAlpha = 0.28 * ratio;
        ctx.fillRect(tl.x + 2, tl.y + 2, (tl.w - 4) * ratio, tl.h - 4);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Bases d'équipe
  for (const b of w.bases) {
    ctx.fillStyle = TEAM_COLORS[b.team % TEAM_COLORS.length];
    ctx.globalAlpha = 0.22;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.globalAlpha = 1;
  }

  // Pentagon Nest (léger repère au centre)
  if (w.mode !== 'breakout') {
    ctx.fillStyle = isDark ? 'rgba(118,141,252,0.06)' : 'rgba(118,141,252,0.07)';
    ctx.beginPath();
    ctx.arc(w.nest.x, w.nest.y, w.nest.r, 0, TAU);
    ctx.fill();
  }

  const step = 25; // 1 case = 25 unités = 50 du : un char de niv. 1 fait 2 cases de large, comme dans Diep.io
  const x0 = Math.max(0, Math.floor((camX - vw / (2 * zoom)) / step) * step);
  const x1 = Math.min(w.W, Math.ceil((camX + vw / (2 * zoom)) / step) * step);
  const y0 = Math.max(0, Math.floor((camY - vh / (2 * zoom)) / step) * step);
  const y1 = Math.min(w.H, Math.ceil((camY + vh / (2 * zoom)) / step) * step);
  ctx.strokeStyle = gridCol;
  ctx.lineWidth = Math.max(1, 1.3 / zoom);
  ctx.beginPath();
  for (let gx = x0; gx <= x1; gx += step) { ctx.moveTo(gx, y0); ctx.lineTo(gx, y1); }
  for (let gy = y0; gy <= y1; gy += step) { ctx.moveTo(x0, gy); ctx.lineTo(x1, gy); }
  ctx.stroke();

  // Zone dangereuse Survival
  if (w.mode === 'survival' && w.safePad > 0) {
    const p = w.safePad;
    ctx.fillStyle = 'rgba(241, 78, 84, 0.26)';
    ctx.fillRect(0, 0, w.W, p);
    ctx.fillRect(0, w.H - p, w.W, p);
    ctx.fillRect(0, p, p, w.H - p * 2);
    ctx.fillRect(w.W - p, p, p, w.H - p * 2);
    ctx.strokeStyle = '#f14e54';
    ctx.lineWidth = 5;
    ctx.strokeRect(p, p, w.W - p * 2, w.H - p * 2);
  }

  // Culling viewport
  const halfW = vw / (2 * zoom) + 140;
  const halfH = vh / (2 * zoom) + 140;
  const inView = (x, y) => Math.abs(x - camX) <= halfW && Math.abs(y - camY) <= halfH;

  // Murs Maze (cullés hors écran pour garder 60 FPS sur grande map 18000×18000)
  if (w.murs.length) {
    const x0 = camX - halfW, x1 = camX + halfW, y0 = camY - halfH, y1 = camY + halfH;
    ctx.fillStyle = isDark ? '#3a4457' : '#bbbbbb';
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    for (const m of w.murs) {
      if (m.x + m.w < x0 || m.x > x1 || m.y + m.h < y0 || m.y > y1) continue;
      ctx.fillRect(m.x, m.y, m.w, m.h);
      ctx.strokeRect(m.x, m.y, m.w, m.h);
    }
  }

  // Formes (polygones, alpha pentagons, crashers, polygones verts)
  for (const s of w.shapes) {
    if (!inView(s.x, s.y)) continue;
    const def = SHAPE_DEFS[s.kind] || SHAPE_DEFS.square;
    if (s.green) {
      ctx.save();
      ctx.fillStyle = 'rgba(118, 255, 122, 0.25)';
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r * 1.55 + (leger ? 0 : Math.sin(w.t * 8) * 3), 0, TAU); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = s.hitFlash > 0.25 ? '#ff7b7b' : def.color;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = Math.max(2.5, s.r * 0.14);
    ctx.lineJoin = 'round';
    polyPath(ctx, s.x, s.y, s.r, def.sides, s.a);
    ctx.fill(); ctx.stroke();
    if (s.hp < s.maxHp) dessinerBarreVie(ctx, s.x, s.y + s.r + 9, s.r * 1.7, s.hp / s.maxHp);
  }

  // Effets d'explosion légers (polygones & chars détruits)
  if (!leger && w.fx && w.fx.length) {
    for (let i = 0; i < w.fx.length; i++) {
      const f = w.fx[i];
      if (!inView(f.x, f.y)) continue;
      const p = Math.min(1, f.t / (f.dur || 0.28));
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.7;
      ctx.strokeStyle = f.color || '#ffe869';
      ctx.lineWidth = Math.max(2, (1 - p) * 5);
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r * (0.7 + p * 1.15), 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  // Base Drones
  for (const d of w.baseDrones) {
    if (!inView(d.x, d.y)) continue;
    ctx.fillStyle = TEAM_COLORS[d.team % TEAM_COLORS.length];
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.4;
    polyPath(ctx, d.x, d.y, d.r, 3, d.a);
    ctx.fill(); ctx.stroke();
  }

  // Balles, Trappes, Skimmer, Rocketeer, Glider
  for (const b of w.bullets) {
    if (!inView(b.x, b.y)) continue;
    ctx.fillStyle = couleurProj(b, viewer);
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = Math.max(2.2, b.r * 0.22);
    ctx.lineJoin = 'round';
    if (b.kind === 'trap') {
      trapPath(ctx, b.x, b.y, b.r, b.a);
      ctx.fill(); ctx.stroke();
    } else if (b.kind === 'skimmer' || b.kind === 'rocketeer' || b.kind === 'glider') {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.kind === 'skimmer' ? (b.spin || w.t * 7.5) : b.a);
      ctx.fillStyle = barrelCol;
      if (b.kind === 'skimmer') {
        ctx.fillRect(-b.r * 1.35, -b.r * 0.35, b.r * 2.7, b.r * 0.7);
        ctx.strokeRect(-b.r * 1.35, -b.r * 0.35, b.r * 2.7, b.r * 0.7);
      } else {
        ctx.fillRect(-b.r * 1.35, -b.r * 0.42, b.r * 1.35, b.r * 0.84);
        ctx.strokeRect(-b.r * 1.35, -b.r * 0.42, b.r * 1.35, b.r * 0.84);
      }
      ctx.restore();
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill(); ctx.stroke();
    }
  }

  // Drones
  for (const d of w.drones) {
    if (!inView(d.x, d.y)) continue;
    const col = couleurProj(d, viewer);
    ctx.fillStyle = col;
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = 'round';
    if (d.kind === 'sunchip') {
      polyPath(ctx, d.x, d.y, d.r * 1.15, 4, d.a + Math.PI / 4);
      ctx.fill(); ctx.stroke();
    } else if (d.kind === 'minion') {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.a);
      ctx.fillStyle = barrelCol;
      ctx.fillRect(0, -d.r * 0.4, d.r * 1.5, d.r * 0.8);
      ctx.strokeRect(0, -d.r * 0.4, d.r * 1.5, d.r * 0.8);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(0, 0, d.r, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.restore();
    } else {
      polyPath(ctx, d.x, d.y, d.r * 1.15, 3, d.a);
      ctx.fill(); ctx.stroke();
    }
  }

  // Chars
  const interp = w._recvT && w._recvDt ? Math.min(1, Math.max(0, (nowSec - w._recvT) / w._recvDt)) : 1;
  for (const e of w.tanks) {
    if (!e.vivant) continue;
    const drawX = e.px != null ? e.px + (e.x - e.px) * interp : e.x;
    const drawY = e.py != null ? e.py + (e.y - e.py) * interp : e.y;
    if (!inView(drawX, drawY)) continue;

    const isSelfOrAlly = viewer && (e.id === viewer.id || (viewer.team >= 0 && e.team === viewer.team));
    const visAlpha = isSelfOrAlly ? Math.max(0.35, e.alpha) : e.alpha;
    if (visAlpha < 0.03) continue;

    const fakeE = drawX === e.x && drawY === e.y ? e : { ...e, x: drawX, y: drawY };
    const bodyCol = e.hitFlash > 0.3 ? '#ff7b7b' : couleurEntite(e, viewer);
    dessinerChar(ctx, fakeE, w.t, bodyCol, strokeCol, barrelCol, visAlpha, leger);

    // Barre de vie + Nom + Score
    if (visAlpha > 0.2) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, visAlpha * 1.2);
      if (e.hp < e.maxHp) dessinerBarreVie(ctx, drawX, drawY + e.r + 12, Math.max(40, e.r * 2.1), e.hp / e.maxHp);
      ctx.font = `800 ${Math.max(12, Math.min(18, Math.round(e.r * 0.62)))}px 'Fredoka', system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = '#222222';
      ctx.fillStyle = '#ffffff';
      const label = e.dominator ? e.nom : e.boss ? e.nom : e.nom;
      ctx.strokeText(label, drawX, drawY - e.r - 10);
      ctx.fillText(label, drawX, drawY - e.r - 10);
      if (!e.boss && !e.closer && !e.dominator && e.score > 0) {
        ctx.font = `700 11px 'Fredoka', system-ui, sans-serif`;
        ctx.strokeText(scoreTxt(e.score), drawX, drawY - e.r - 24);
        ctx.fillText(scoreTxt(e.score), drawX, drawY - e.r - 24);
      }
      ctx.restore();
    }
  }

  // Bordure de l'arène
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = 8;
  ctx.strokeRect(0, 0, w.W, w.H);
  ctx.restore();

  // Flèche du leader (si hors écran pour ce viewer)
  if (viewer) {
    const top = premier === undefined ? premierDuClassement(w) : premier;
    if (top && top.vivant && top.id !== viewer.id && top.alpha > 0.25) {
      const dx = top.x - camX, dy = top.y - camY;
      const sx = dx * zoom, sy = dy * zoom;
      if (Math.abs(sx) > vw * 0.46 || Math.abs(sy) > vh * 0.46) {
        const ang = Math.atan2(dy, dx);
        const pad = 28;
        const rx = vw / 2 - pad, ry = vh / 2 - pad;
        const scale = Math.min(rx / Math.max(1, Math.abs(Math.cos(ang))), ry / Math.max(1, Math.abs(Math.sin(ang))));
        const ax = vx + vw / 2 + Math.cos(ang) * Math.min(scale, Math.hypot(sx, sy));
        const ay = vy + vh / 2 + Math.sin(ang) * Math.min(scale, Math.hypot(sx, sy));
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(0,0,0,0.42)';
        ctx.beginPath();
        ctx.moveTo(12, 0); ctx.lineTo(-8, -8); ctx.lineTo(-4, 0); ctx.lineTo(-8, 8);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }

  // Étiquette de joueur en split-screen TV
  if (titre) {
    ctx.save();
    ctx.font = '800 13px Fredoka, system-ui, sans-serif';
    const tw = ctx.measureText(titre).width + 18;
    ctx.fillStyle = 'rgba(20, 24, 34, 0.72)';
    ctx.beginPath();
    ctx.roundRect(vx + 8, vy + 8, tw, 24, 999);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(titre, vx + 17, vy + 24);
    ctx.restore();
  }
}

function dessinerBarreVie(ctx, cx, y, width, ratio) {
  const r = Math.max(0, Math.min(1, ratio));
  const h = 6;
  ctx.save();
  ctx.fillStyle = '#333333';
  ctx.beginPath();
  ctx.roundRect(cx - width / 2, y, width, h, 3);
  ctx.fill();
  ctx.fillStyle = '#85e37d';
  if (r > 0) {
    ctx.beginPath();
    ctx.roundRect(cx - width / 2 + 1, y + 1, Math.max(2, (width - 2) * r), h - 2, 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- Mini-carte Diep.io ----------
const TAILLES_MINI = new WeakMap();   // canvas → { t, cw, ch } : la taille CSS n'est relue que 2 fois par seconde (lecture = mise en page)
export function dessinerMiniCarte(canvas, w, viewer, leger = modeLeger()) {
  const ctx = canvas.getContext('2d');
  const dpr = ratioDessin(leger);
  const now = performance.now();
  let tl = TAILLES_MINI.get(canvas);
  if (!tl || now - tl.t > 500 || !tl.cw) {
    tl = { t: now, cw: canvas.clientWidth || 120, ch: canvas.clientHeight || 120 };
    TAILLES_MINI.set(canvas, tl);
  }
  const cw = tl.cw, ch = tl.ch;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);

  ctx.fillStyle = 'rgba(210, 210, 210, 0.85)';
  ctx.fillRect(0, 0, cw, ch);
  const sx = cw / w.W, sy = ch / w.H;

  // Cases Breakout
  if (w.mode === 'breakout' && w.breakout) {
    for (const tl of w.breakout.tiles) {
      if (tl.team < 0) continue;
      ctx.fillStyle = TEAM_COLORS[tl.team % TEAM_COLORS.length];
      ctx.globalAlpha = 0.45;
      ctx.fillRect(tl.x * sx, tl.y * sy, tl.w * sx, tl.h * sy);
    }
    ctx.globalAlpha = 1;
  }

  // Bases
  for (const b of w.bases) {
    ctx.fillStyle = TEAM_COLORS[b.team % TEAM_COLORS.length];
    ctx.globalAlpha = 0.4;
    ctx.fillRect(b.x * sx, b.y * sy, b.w * sx, b.h * sy);
    ctx.globalAlpha = 1;
  }

  // Murs Maze
  if (w.murs.length) {
    ctx.fillStyle = '#777';
    for (const m of w.murs) ctx.fillRect(m.x * sx, m.y * sy, Math.max(1, m.w * sx), Math.max(1, m.h * sy));
  }

  // Zone Survival
  if (w.mode === 'survival' && w.safePad > 0) {
    ctx.strokeStyle = '#f14e54';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w.safePad * sx, w.safePad * sy, (w.W - w.safePad * 2) * sx, (w.H - w.safePad * 2) * sy);
  }

  // Dominators, Motherships, Boss, Leader & Soi-même
  const top = premierDuClassement(w);
  for (const t of w.tanks) {
    if (!t.vivant) continue;
    if (t.dominator || t.mothership || t.boss) {
      ctx.fillStyle = couleurEntite(t, viewer);
      ctx.beginPath();
      ctx.arc(t.x * sx, t.y * sy, t.mothership || t.dominator ? 4.2 : 3.6, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#222'; ctx.lineWidth = 1; ctx.stroke();
    } else if (viewer && t.id === viewer.id) {
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(t.x * sx, t.y * sy, 3.2, 0, TAU); ctx.fill();
    } else if (top && t.id === top.id && t.alpha > 0.25) {
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath(); ctx.arc(t.x * sx, t.y * sy, 2.8, 0, TAU); ctx.fill();
    } else if (!viewer && !t.bot) {
      ctx.fillStyle = couleurEntite(t, null);
      ctx.beginPath(); ctx.arc(t.x * sx, t.y * sy, 3, 0, TAU); ctx.fill();
    }
  }
}

// ---------- Moteur de rendu principal (solo, Online, TV Split-Screen 1-4 ou Vue Globale 5+) ----------
export function creerRenduDiep(box, opts = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'dp-cv';
  box.append(cv);
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 0, aRelire = true;
  const lite = typeof opts.lite === 'function' ? opts.lite : modeLeger;
  // Taille de la boîte : relue seulement quand elle change (ResizeObserver), quand le mode allégé change la résolution, ou tant
  // qu'elle est cachée. Avant : une lecture de mise en page (getBoundingClientRect) à CHAQUE image.
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => { aRelire = true; }) : null;
  if (ro) ro.observe(box);

  function resize(leger) {
    const fixe = opts.taille; // toile cachée filmée pour la télé (js/online/diffusion.js)
    if (fixe) {
      W = fixe.w; H = fixe.h; dpr = fixe.dpr;
      const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
      if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
      return;
    }
    const cible = ratioDessin(leger);
    if (ro && !aRelire && cible === dpr && W > 1 && H > 1) return;
    aRelire = false;
    dpr = cible;
    const r = box.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width));
    H = Math.max(1, Math.round(r.height));
    const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
    if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; }
  }

  function peindre(w, viewerPid = null, tvMode = false) {
    if (!w) return;
    const leger = lite();
    resize(leger);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const isDark = estSombre();
    const nowSec = performance.now() / 1000;
    const premier = premierDuClassement(w);   // une seule fois par image (flèche du leader de chaque vue)

    if (tvMode) {
      const humains = w.tanks.filter((t) => !t.bot && !t.boss && !t.closer && !t.dominator);
      const n = humains.length;
      if (n >= 1 && n <= 4) {
        if (n === 1) {
          dessinerViewport(ctx, w, 0, 0, W, H, humains[0], `${humains[0].nom} · Niv. ${humains[0].niv}`, isDark, nowSec, leger, premier);
        } else if (n === 2) {
          const hw = Math.floor(W / 2);
          dessinerViewport(ctx, w, 0, 0, hw, H, humains[0], `${humains[0].nom} · Niv. ${humains[0].niv}`, isDark, nowSec, leger, premier);
          dessinerViewport(ctx, w, hw, 0, W - hw, H, humains[1], `${humains[1].nom} · Niv. ${humains[1].niv}`, isDark, nowSec, leger, premier);
          ctx.fillStyle = '#222'; ctx.fillRect(hw - 2, 0, 4, H);
        } else {
          // 3 ou 4 joueurs : grille 2×2
          const hw = Math.floor(W / 2), hh = Math.floor(H / 2);
          const rects = [[0, 0, hw, hh], [hw, 0, W - hw, hh], [0, hh, hw, H - hh], [hw, hh, W - hw, H - hh]];
          for (let i = 0; i < n; i++) {
            const [rx, ry, rw, rh] = rects[i];
            dessinerViewport(ctx, w, rx, ry, rw, rh, humains[i], `${humains[i].nom} · Niv. ${humains[i].niv}`, isDark, nowSec, leger, premier);
          }
          if (n === 3) {
            // 4e case dédiée : vue globale de l'arène + classement !
            const [rx, ry, rw, rh] = rects[3];
            dessinerViewport(ctx, w, rx, ry, rw, rh, null, 'Vue d\'ensemble', isDark, nowSec, leger, premier);
          }
          ctx.fillStyle = '#222';
          ctx.fillRect(hw - 2, 0, 4, H);
          ctx.fillRect(0, hh - 2, W, 4);
        }
        return { mode: 'split', n };
      }
      // 5+ joueurs : vue globale de toute l'arène
      dessinerViewport(ctx, w, 0, 0, W, H, null, '', isDark, nowSec, leger, premier);
      return { mode: 'global', n };
    }

    // Mode Solo / Online : caméra centrée sur le joueur
    const viewer = viewerPid ? w.tanks.find((t) => t.pid === viewerPid) : null;
    dessinerViewport(ctx, w, 0, 0, W, H, viewer, '', isDark, nowSec, leger, premier);
    return { mode: 'single', W, H, viewer: viewer ? viewer.id : null };
  }

  return {
    cv,
    peindre,
    peindreCamera(w, cx, cy) {
      if (!w) return;
      const leger = lite();
      resize(leger);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const fake = { id: -999, team: -99, x: cx, y: cy, tank: 'sniper', niv: 20, predOff: { x: 0, y: 0 } };
      dessinerViewport(ctx, w, 0, 0, W, H, fake, '', estSombre(), performance.now() / 1000, leger);
    },
    ecranVersMonde(clientX, clientY, w, viewer) {
      if (!w || !viewer) return { x: 0, y: 0 };
      const r = cv.getBoundingClientRect();
      const camTarget = viewer.pilotingDom ? (w.tanks.find((t) => t.id === viewer.pilotingDom) || viewer) : viewer;
      const camX = camTarget.x + (camTarget.predOff ? camTarget.predOff.x : 0);
      const camY = camTarget.y + (camTarget.predOff ? camTarget.predOff.y : 0);
      const fov = champVueDe(camTarget);
      const zoom = Math.max(r.width, r.height) / (1680 * fov);
      return {
        x: camX + (clientX - r.left - r.width / 2) / zoom,
        y: camY + (clientY - r.top - r.height / 2) / zoom,
      };
    },
    destroy() { if (ro) ro.disconnect(); cv.remove(); },
  };
}
