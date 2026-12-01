// Pétarade : dessin de la rivière, du radeau et des hippos (écran télé, avatar du téléphone).
// Pensé pour les vieilles télés : tout ce qui ne bouge pas de forme (hippos, radeau, rochers, troncs, haricots,
// arbres…) est dessiné une seule fois dans de petites images (« sprites »), qu'on pose ensuite à chaque image
// (tournées, étirées). Par image, il ne reste que quelques formes simples (eau, berges, nuages de pets).
// La qualité baisse toute seule si la télé n'arrive pas à suivre (résolution, nombre de particules, décor).
// Rien ici ne touche l'état de la partie : on ne fait que le lire.
import { levelGeo, logAngle, aimAngle, VIEW_H } from './petarade-core.js';

export const INK = '#33264d';
/** Couleur de chaque joueur (dans l'ordre des places sur le radeau). */
export const COLORS = [
  { name: 'rouge', c: '#ff4d6d' }, { name: 'bleu', c: '#3a86ff' }, { name: 'jaune', c: '#ffbe0b' }, { name: 'vert', c: '#2ec27e' },
  { name: 'violet', c: '#9b5de5' }, { name: 'orange', c: '#ff8a1f' }, { name: 'rose', c: '#f15bb5' }, { name: 'blanc', c: '#f4f1ea' },
];
const WORDS = ['PROUT !', 'POUF !', 'PRRT !', 'BRAAP !', 'POT !', 'FRRT !', 'PFRT !', 'POUÊT !'];

function mix(a, b, k) {
  const p = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const A = p(a), B = p(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join('');
}
const ell = (c, x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); };
const fillStroke = (c, fill, line = INK, lw = 2.4) => { c.fillStyle = fill; c.fill(); c.strokeStyle = line; c.lineWidth = lw; c.stroke(); };
const rnd = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// ---------------------------------------------------------------------------------------------------
// L'hippo, vu de dessus, tourné vers la droite (+x), centré sur (0, 0) : environ 96 × 60 unités.
// eyes : 'open' (normal), 'squint' (il pousse), 'wow' (choc), 'happy' (haricot, arrivée).
export function drawHippo(c, color, eyes = 'open') {
  const body = mix(color, '#a394c9', 0.72), dark = mix(body, '#2d1f47', 0.3), light = mix(body, '#ffffff', 0.45);
  const snout = mix(body, '#f6b8c6', 0.55);
  c.lineJoin = 'round'; c.lineCap = 'round';
  // Pattes (dessous) et queue.
  for (const [x, y] of [[-20, -21], [-20, 21], [12, -20], [12, 20]]) { ell(c, x, y, 8.5, 6.5); fillStroke(c, dark); }
  c.beginPath(); c.moveTo(-34, 0); c.quadraticCurveTo(-42, -2, -44, 4); c.strokeStyle = INK; c.lineWidth = 6; c.stroke();
  c.strokeStyle = dark; c.lineWidth = 3; c.stroke();
  // Corps (dégradé : lumière en haut à gauche).
  const g = c.createRadialGradient(-16, -10, 2, -6, 0, 34);
  g.addColorStop(0, light); g.addColorStop(0.55, body); g.addColorStop(1, dark);
  ell(c, -6, 0, 31, 24.5); fillStroke(c, g);
  ell(c, -14, -9, 9, 5, -0.3); c.fillStyle = 'rgba(255,255,255,.35)'; c.fill();
  // Foulard de la couleur du joueur (avec son nœud qui dépasse).
  c.beginPath(); c.moveTo(17, -15); c.lineTo(27, -24); c.lineTo(25, -12); c.closePath(); fillStroke(c, color, INK, 2);
  c.beginPath(); c.roundRect(8, -21, 10, 42, 5); fillStroke(c, color, INK, 2.2);
  c.beginPath(); c.moveTo(11, -17); c.lineTo(11, 17); c.strokeStyle = 'rgba(255,255,255,.4)'; c.lineWidth = 2; c.stroke();
  // Oreilles, tête, museau.
  for (const s of [-1, 1]) {
    ell(c, 20, s * 15.5, 5.5, 4.5, s * 0.5); fillStroke(c, dark);
    ell(c, 20.5, s * 15.5, 2.6, 2, s * 0.5); c.fillStyle = '#f39bb0'; c.fill();
  }
  const hg = c.createRadialGradient(20, -8, 1, 25, 0, 20);
  hg.addColorStop(0, light); hg.addColorStop(0.6, body); hg.addColorStop(1, dark);
  ell(c, 25, 0, 15.5, 16.5); fillStroke(c, hg);
  ell(c, 39, 0, 11.5, 18.5); fillStroke(c, snout);
  ell(c, 36, -8, 4, 3); c.fillStyle = 'rgba(255,255,255,.45)'; c.fill();
  for (const s of [-1, 1]) { ell(c, 45, s * 6.5, 2.4, 3.4); c.fillStyle = INK; c.fill(); }
  // Yeux (sur le dessus de la tête).
  for (const s of [-1, 1]) {
    const x = 24, y = s * 8;
    if (eyes === 'squint') {
      c.beginPath(); c.moveTo(x - 4, y - s * 4); c.lineTo(x + 2.5, y); c.lineTo(x - 4, y + s * 4);
      c.strokeStyle = INK; c.lineWidth = 2.8; c.stroke();
    } else if (eyes === 'happy') {
      c.beginPath(); c.arc(x, y, 4.2, Math.PI * 0.5 + 0.4 * s, Math.PI * 1.5 - 0.4 * s, s < 0); c.strokeStyle = INK; c.lineWidth = 2.8; c.stroke();
      c.beginPath(); c.arc(x, y, 4.2, -Math.PI / 2, Math.PI / 2); c.strokeStyle = INK; c.stroke();
    } else {
      const r = eyes === 'wow' ? 6.4 : 5.4;
      ell(c, x, y, r, r); fillStroke(c, '#ffffff', INK, 2);
      ell(c, x + (eyes === 'wow' ? 0.5 : 1.8), y, eyes === 'wow' ? 1.8 : 2.8, eyes === 'wow' ? 1.8 : 2.8); c.fillStyle = INK; c.fill();
      ell(c, x + 2.5, y - 1.5, 1, 1); c.fillStyle = '#fff'; c.fill();
    }
  }
}

/** Hippo du téléphone : celui du joueur, vu de dessus, tourné vers la droite (comme sur la télé). */
export function drawAvatar(cv, seat = 0, eyes = 'open') {
  const c = cv.getContext('2d');
  const s = Math.min(cv.width, cv.height) / 104;
  c.clearRect(0, 0, cv.width, cv.height);
  c.save(); c.translate(cv.width / 2, cv.height / 2); c.scale(s, s);
  drawHippo(c, COLORS[seat % COLORS.length].c, eyes);
  c.restore();
}

// ---------------------------------------------------------------------------------------------------
// Sprites : petites images dessinées une fois. sprite(w, h, k, fn) : fn dessine centré sur (0, 0).
function sprite(w, h, k, fn) {
  const cv = document.createElement('canvas');
  cv.width = Math.ceil(w * k); cv.height = Math.ceil(h * k);
  const c = cv.getContext('2d');
  c.scale(k, k); c.translate(w / 2, h / 2);
  fn(c);
  cv._w = w; cv._h = h;
  return cv;
}
const put = (c, s) => c.drawImage(s, -s._w / 2, -s._h / 2, s._w, s._h);

function raftSprite(W, H, k) {
  return sprite(W + 30, H + 30, k, (c) => drawRaft(c, W, H));
}

/** Le radeau vu de dessus (rondins attachés par deux cordes), centré sur (0, 0). */
export function drawRaft(c, W, H) {
  {
    const n = Math.max(4, Math.round(H / 34)), lh = H / n;
    for (let i = 0; i < n; i++) {
      const y = -H / 2 + i * lh;
      const g = c.createLinearGradient(0, y, 0, y + lh);
      const base = i % 2 ? '#c98b52' : '#b97a43';
      g.addColorStop(0, mix(base, '#ffffff', 0.25)); g.addColorStop(0.6, base); g.addColorStop(1, mix(base, '#3b2210', 0.25));
      c.beginPath(); c.roundRect(-W / 2 - (i % 2 ? 4 : 0), y + 1, W + (i % 2 ? 8 : 0), lh - 2, lh / 2);
      fillStroke(c, g, '#5c3517', 2.4);
      // Veines du bois et bouts des rondins.
      c.strokeStyle = 'rgba(92,53,23,.35)'; c.lineWidth = 1.5;
      for (let x = -W / 2 + 20 + (i * 13) % 30; x < W / 2 - 20; x += 46) { c.beginPath(); c.moveTo(x, y + lh * 0.42); c.lineTo(x + 18, y + lh * 0.45); c.stroke(); }
      for (const s of [-1, 1]) { ell(c, s * (W / 2 + (i % 2 ? 4 : 0) - lh / 2), y + lh / 2, lh * 0.3, lh * 0.36); c.fillStyle = '#e8b98a'; c.fill(); c.strokeStyle = 'rgba(92,53,23,.5)'; c.stroke(); }
    }
    // Cordes qui tiennent les rondins.
    for (const x of [-W / 2 + 26, W / 2 - 26]) {
      c.beginPath(); c.roundRect(x - 6, -H / 2 - 5, 12, H + 10, 5); fillStroke(c, '#e9cf96', '#7a5a2a', 2);
      c.strokeStyle = 'rgba(122,90,42,.6)'; c.lineWidth = 1.5;
      for (let y = -H / 2; y < H / 2; y += 9) { c.beginPath(); c.moveTo(x - 6, y); c.lineTo(x + 6, y + 5); c.stroke(); }
    }
  }
}

function rockSprite(r, k, seed) {
  return sprite(r * 2 + 16, r * 2 + 16, k, (c) => {
    const R = rnd(seed + 11);
    const pts = [];
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, rr = r * (0.86 + R() * 0.2); pts.push([Math.cos(a) * rr, Math.sin(a) * rr]); }
    c.beginPath();
    pts.forEach(([x, y], i) => { const [nx, ny] = pts[(i + 1) % pts.length]; if (!i) c.moveTo((x + pts[8][0]) / 2, (y + pts[8][1]) / 2); c.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2); });
    const g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r * 1.1);
    g.addColorStop(0, '#e4e0ef'); g.addColorStop(0.5, '#a9a3bd'); g.addColorStop(1, '#6f6787');
    fillStroke(c, g, INK, 2.6);
    c.strokeStyle = 'rgba(51,38,77,.35)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(r * 0.1, -r * 0.2); c.lineTo(r * 0.35, r * 0.15); c.lineTo(r * 0.2, r * 0.45); c.stroke();
    ell(c, -r * 0.35, -r * 0.4, r * 0.22, r * 0.12, -0.5); c.fillStyle = 'rgba(255,255,255,.55)'; c.fill();
    // Un peu de mousse verte.
    ell(c, r * 0.3, -r * 0.55, r * 0.2, r * 0.12, 0.3); c.fillStyle = '#7cc46a'; c.fill();
  });
}

function logSprite(len, k) {
  return sprite(len + 16, 64, k, (c) => {
    const R = 22;
    const g = c.createLinearGradient(0, -R, 0, R);
    g.addColorStop(0, '#b98552'); g.addColorStop(0.5, '#8d5a2b'); g.addColorStop(1, '#5e3a18');
    c.beginPath(); c.roundRect(-len / 2, -R, len, R * 2, R); fillStroke(c, g, '#3e230c', 2.6);
    c.strokeStyle = 'rgba(62,35,12,.45)'; c.lineWidth = 2;
    for (let x = -len / 2 + 22; x < len / 2 - 22; x += 26) { c.beginPath(); c.moveTo(x, -R * 0.6); c.quadraticCurveTo(x + 8, 0, x, R * 0.6); c.stroke(); }
    for (const s of [-1, 1]) {
      ell(c, s * (len / 2 - 9), 0, 9, R - 3); fillStroke(c, '#e6b98a', '#3e230c', 2);
      ell(c, s * (len / 2 - 9), 0, 4, 9); c.strokeStyle = 'rgba(62,35,12,.5)'; c.stroke();
    }
    // Le pieu au milieu.
    ell(c, 0, 0, 10, 10); fillStroke(c, '#6b4a2a', '#2b1a08', 2.4);
    ell(c, -2.5, -2.5, 3.5, 3.5); c.fillStyle = 'rgba(255,255,255,.3)'; c.fill();
  });
}

function beanSprite(k) {
  return sprite(56, 40, k, (c) => {
    for (const [x, y, a] of [[-8, 2, 0.4], [8, -3, -0.3]]) {
      c.save(); c.translate(x, y); c.rotate(a);
      c.beginPath(); c.moveTo(-14, 0); c.bezierCurveTo(-14, -12, 14, -12, 14, 0); c.bezierCurveTo(14, 9, 4, 7, 0, 4); c.bezierCurveTo(-4, 7, -14, 9, -14, 0);
      const g = c.createLinearGradient(-10, -10, 10, 8); g.addColorStop(0, '#ff9a6b'); g.addColorStop(1, '#b8452a');
      fillStroke(c, g, INK, 2.2);
      ell(c, -5, -4, 4, 2, -0.3); c.fillStyle = 'rgba(255,255,255,.6)'; c.fill();
      c.restore();
    }
  });
}

function treeSprite(k, seed) {
  return sprite(130, 130, k, (c) => {
    const R = rnd(seed);
    ell(c, 10, 12, 52, 40); c.fillStyle = 'rgba(40,70,30,.25)'; c.fill();
    const greens = ['#4f9e45', '#5cb052', '#6dbf5f', '#86cf73'];
    for (let i = 0; i < 7; i++) {
      const a = R() * Math.PI * 2, d = R() * 22;
      ell(c, Math.cos(a) * d, Math.sin(a) * d, 26 + R() * 12, 26 + R() * 12);
      c.fillStyle = greens[(i + 1) % 3]; c.fill();
    }
    ell(c, -10, -12, 18, 14); c.fillStyle = greens[3]; c.fill();
    for (let i = 0; i < 4; i++) { ell(c, -25 + R() * 50, -25 + R() * 50, 4, 4); c.fillStyle = ['#ff8fb4', '#ffd45c', '#ffffff'][i % 3]; c.fill(); }
  });
}

function reedSprite(k, seed) {
  return sprite(60, 60, k, (c) => {
    const R = rnd(seed);
    for (let i = 0; i < 6; i++) {
      const x = -16 + R() * 32, y = 14 + R() * 6, tx = x + (R() - 0.5) * 18, ty = -18 - R() * 10;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x, (y + ty) / 2, tx, ty); c.strokeStyle = '#3f8f3a'; c.lineWidth = 3.5; c.stroke();
      if (i % 2) { ell(c, tx, ty, 3.2, 7, 0.2); c.fillStyle = '#8a5a2b'; c.fill(); }
    }
  });
}

function flowerSprite(k, col) {
  return sprite(28, 28, k, (c) => {
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ell(c, Math.cos(a) * 5, Math.sin(a) * 5, 4, 4); c.fillStyle = col; c.fill(); }
    ell(c, 0, 0, 3, 3); c.fillStyle = '#ffd23f'; c.fill();
  });
}

function nameSprite(text, color, k) {
  const c0 = document.createElement('canvas').getContext('2d');
  c0.font = '700 30px Fredoka, system-ui, sans-serif';
  const w = Math.ceil(c0.measureText(text).width) + 36;
  return sprite(w + 6, 56, k, (c) => {
    c.font = '700 30px Fredoka, system-ui, sans-serif';
    c.beginPath(); c.roundRect(-w / 2, -24, w, 42, 21); fillStroke(c, '#ffffff', color === '#f4f1ea' ? '#b8b0c8' : color, 4);
    c.beginPath(); c.moveTo(-8, 17); c.lineTo(8, 17); c.lineTo(0, 27); c.closePath(); c.fillStyle = color === '#f4f1ea' ? '#b8b0c8' : color; c.fill();
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 0, -2);
  });
}

// Décor des berges d'un niveau (calculé une fois) : roseaux au bord de l'eau, fleurs, arbres plus loin.
function decorFor(g) {
  const R = rnd(97 + g.li * 31), out = [];
  for (let s = -300; s < g.len + 600; s += 55) {
    for (const side of [-1, 1]) {
      const p = g.at(Math.max(0, Math.min(g.len, s)), 0);
      const nx = -p.dy * side, ny = p.dx * side, ex = s < 0 ? p.dx * s : s > g.len ? p.dx * (s - g.len) : 0, ey = s < 0 ? p.dy * s : s > g.len ? p.dy * (s - g.len) : 0;
      const at = (d) => ({ x: p.x + ex + nx * (p.hw + d), y: p.y + ey + ny * (p.hw + d) });
      const k = R();
      if (k < 0.32) out.push({ t: 'reed', v: (R() * 3) | 0, ...at(18 + R() * 16) });
      else if (k < 0.55) out.push({ t: 'flower', v: (R() * 3) | 0, ...at(40 + R() * 90) });
      if (R() < 0.3) out.push({ t: 'tree', v: (R() * 3) | 0, ...at(130 + R() * 380) });
    }
  }
  out.sort((a, b) => a.y - b.y);
  return out;
}

// ---------------------------------------------------------------------------------------------------
/**
 * Scène de la rivière sur un <canvas> : draw(monde, { names, phase, dt }) à chaque image.
 * names : [{ name, seat }] (prénoms affichés au-dessus des hippos quand show = true).
 * sound : { fart(opts) → stop, fizzle(), bump(force), bean() } facultatif.
 * Qualité : 0 (tout), 1 (allégé), 2 (minimum) ; elle baisse toute seule si les images arrivent trop lentement.
 */
export function createScene(cv, { sound = {}, lite = false } = {}) {
  const ctx = cv.getContext('2d', { alpha: false });
  let q = lite ? 1 : 0, cw = 0, chh = 0, px = 1, vs = 1, k = 1.5;
  let fpsN = 0, fpsT = -2, onQ = null, ups = 0, fast = 0; // images par seconde (qualité automatique) ; les 2 premières secondes ne comptent pas
  let world = null, geo = null, decor = [], li = -1;
  let cam = null;
  const S = { hippo: new Map(), raft: null, rock: [], log: new Map(), bean: null, tree: [], reed: [], flower: [], name: new Map(), word: new Map(), puff: [] };
  // Nuage de pet (une bulle, 4 teintes) et mots (« PROUT ! ») : dessinés une fois, posés ensuite avec de la transparence.
  const PUFF_COL = [['#d6ec80', '#96ba3c'], ['#e8f0aa', '#aabe5a'], ['#c4de6e', '#82aa32'], ['#d2d2d2', '#969696']];
  function puffSpr(i) {
    if (!S.puff[i]) S.puff[i] = sprite(68, 60, k, (c) => { ell(c, 0, 0, 30, 26); c.fillStyle = PUFF_COL[i][0]; c.fill(); c.strokeStyle = PUFF_COL[i][1]; c.lineWidth = 3; c.stroke(); ell(c, -9, -8, 9, 6); c.fillStyle = 'rgba(255,255,255,.45)'; c.fill(); });
    return S.puff[i];
  }
  function wordSpr(text, seat) {
    const key = seat + text;
    if (!S.word.has(key)) {
      const col = COLORS[seat % COLORS.length].c;
      S.word.set(key, sprite(text.length * 30 + 30, 60, k, (c) => {
        c.font = '700 40px Fredoka, system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
        c.strokeStyle = INK; c.lineWidth = 9; c.strokeText(text, 0, 2);
        c.fillStyle = col === '#f4f1ea' ? '#ffffff' : mix(col, '#ffffff', 0.35); c.fillText(text, 0, 2);
      }));
    }
    return S.word.get(key);
  }
  const puffs = [], foam = [], words = [], pops = [];
  let anim = [], lastBn = 0, beanSeen = [], grass = null;
  const MAXP = () => [140, 70, 30][q];

  function resize() {
    const r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    cw = r.width; chh = r.height;
    // Résolution du dessin : jamais plus que l'écran, moins sur une télé lente.
    const dpr = Math.min(1.5, window.devicePixelRatio || 1) * [1, 0.8, 0.62][q];
    const max = [1920 * 1080, 1280 * 720, 960 * 540][q];
    px = Math.min(dpr, Math.sqrt(max / (cw * chh)));
    cv.width = Math.round(cw * px); cv.height = Math.round(chh * px);
    vs = cv.height / VIEW_H;
    const nk = vs > 1.1 ? 2 : vs > 0.6 ? 1.5 : 1;
    if (nk !== k) { k = nk; S.hippo.clear(); S.raft = null; S.rock = []; S.log.clear(); S.bean = null; S.tree = []; S.reed = []; S.flower = []; S.name.clear(); S.word.clear(); S.puff = []; grass = null; }
  }

  function hippoSpr(seat, eyes) {
    const key = seat + eyes;
    if (!S.hippo.has(key)) S.hippo.set(key, sprite(104, 72, k, (c) => drawHippo(c, COLORS[seat % COLORS.length].c, eyes)));
    return S.hippo.get(key);
  }
  function nameSpr(text, seat) {
    const key = seat + ':' + text;
    if (!S.name.has(key)) S.name.set(key, nameSprite(text, COLORS[seat % COLORS.length].c, k));
    return S.name.get(key);
  }
  function grassPattern() {
    if (grass) return grass;
    const t = document.createElement('canvas'); t.width = t.height = 160;
    const c = t.getContext('2d'), R = rnd(5);
    c.fillStyle = '#a8d977'; c.fillRect(0, 0, 160, 160);
    for (let i = 0; i < 26; i++) { ell(c, R() * 160, R() * 160, 10 + R() * 18, 5 + R() * 8); c.fillStyle = R() < 0.5 ? 'rgba(255,255,255,.12)' : 'rgba(70,130,40,.12)'; c.fill(); }
    for (let i = 0; i < 30; i++) { const x = R() * 160, y = R() * 160; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 2, y - 6); c.moveTo(x, y); c.lineTo(x + 2, y - 6); c.strokeStyle = 'rgba(70,130,40,.35)'; c.lineWidth = 1.4; c.stroke(); }
    grass = ctx.createPattern(t, 'repeat');
    return grass;
  }

  function setWorld(w) {
    world = w; anim = []; puffs.length = 0; foam.length = 0; words.length = 0; pops.length = 0;
    lastBn = w.bn; beanSeen = w.beans.slice();
    if (w.li !== li) { li = w.li; geo = levelGeo(li); decor = decorFor(geo); S.rock = []; S.log.clear(); }
    S.raft = null;
    cam = null;
  }

  // ---------- Particules ----------
  function puff(x, y, vx, vy, r, life, col) {
    if (puffs.length >= MAXP()) puffs.shift();
    puffs.push({ x, y, vx, vy, r, r0: r, life, max: life, col });
  }
  function splash(x, y, n, force) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 40 + Math.random() * 120 * force;
      if (foam.length >= MAXP()) foam.shift();
      foam.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: 4 + Math.random() * 6, life: 0.6, max: 0.6 });
    }
  }

  // ---------- Animation des hippos (ressorts, nuages, mots, sons) ----------
  function hipAnim(h, i) {
    return { pn: h.pn, fz: h.fz, sq: 0, sqV: 0, face: 'open', faceT: 0, stream: 0, holdSnd: null, ht: 0 };
  }
  function animate(dt, r) {
    const c = Math.cos(r.a), s = Math.sin(r.a);
    world.hip.forEach((h, i) => {
      const a = anim[i] || (anim[i] = hipAnim(h, i));
      const dir = r.a + h.la, ux = Math.cos(dir), uy = Math.sin(dir);
      const hx = r.x + h.sx * c - h.sy * s, hy = r.y + h.sx * s + h.sy * c;
      const bx = hx - ux * 40, by = hy - uy * 40; // le derrière de l'hippo
      if (h.pn !== a.pn) {
        // Un petit pet : l'hippo s'étire, gros nuage, un mot qui saute, le son.
        const pw = h.pw || 1;
        a.pn = h.pn; a.sqV += 7 * pw; a.face = 'squint'; a.faceT = 0.45;
        const n = Math.round([10, 6, 3][q] * (0.5 + pw / 2));
        for (let k2 = 0; k2 < n; k2++) {
          const sp = 170 + Math.random() * 140, side = (Math.random() - 0.5) * 110;
          puff(bx, by, -ux * sp - uy * side + r.vx * 0.5, -uy * sp + ux * side + r.vy * 0.5, 9 + Math.random() * 7, 0.75 + Math.random() * 0.35, k2 % 3);
        }
        if (words.length > 5) words.shift();
        words.push({ x: bx - ux * 30, y: by - uy * 30 - 20, t: WORDS[(Math.random() * WORDS.length) | 0], life: 0.8, size: 26 + 12 * pw, seat: i });
        if (sound.fart) sound.fart({ power: pw, pitch: 0.75 + ((i * 0.37) % 0.65) });
      }
      if (h.fz !== a.fz) {
        a.fz = h.fz;
        for (let k2 = 0; k2 < 3; k2++) puff(bx, by, -ux * 60 + (Math.random() - 0.5) * 40, -uy * 60 + (Math.random() - 0.5) * 40, 4, 0.4, 3);
        if (sound.fizzle) sound.fizzle();
      }
      // Pet tenu : un jet de nuages tant qu'il dure (et son son).
      const holding = h.hold && h.gas > 0.01;
      if (holding) {
        a.ht += dt; a.stream -= dt; a.face = 'squint'; a.faceT = 0.2;
        if (a.stream <= 0) {
          a.stream = [0.035, 0.06, 0.11][q];
          const sp = 150 + Math.random() * 90;
          puff(bx, by, -ux * sp + (Math.random() - 0.5) * 60 + r.vx * 0.5, -uy * sp + (Math.random() - 0.5) * 60 + r.vy * 0.5, 8 + Math.random() * 5, 0.7, (Math.random() * 3) | 0);
        }
        if (a.ht > 0.18 && !a.holdSnd && sound.fart) a.holdSnd = sound.fart({ power: 0.8, pitch: 0.75 + ((i * 0.37) % 0.65), long: true });
        if (a.ht > 0.5 && !a.said) { a.said = true; words.push({ x: bx - ux * 40, y: by - uy * 40 - 20, t: 'BRRRRRT…', life: 1, size: 30, seat: i }); }
      } else {
        a.ht = 0; a.said = false;
        if (a.holdSnd) { a.holdSnd(); a.holdSnd = null; }
      }
      // Ressort (effet gélatine) et expression.
      a.sqV += (-a.sq * 260 - a.sqV * 11) * dt; a.sq += a.sqV * dt;
      a.faceT -= dt;
      if (a.faceT <= 0) a.face = 'open';
    });
  }
  function stopSounds() { for (const a of anim) if (a && a.holdSnd) { a.holdSnd(); a.holdSnd = null; } }

  // ---------- Dessin ----------
  function view() {
    const vw = (cv.width / cv.height) * VIEW_H;
    return { x0: cam.x - vw / 2, y0: cam.y - VIEW_H / 2, x1: cam.x + vw / 2, y1: cam.y + VIEW_H / 2, vw };
  }

  let flowPh = 0;
  function drawRiver(V, t, dt) {
    const P = geo.pts;
    let i0 = 0, i1 = P.length - 1;
    while (i0 < P.length - 1 && P[i0 + 1].x < V.x0 - 500) i0++;
    while (i1 > 0 && P[i1 - 1].x > V.x1 + 500) i1--;
    const band = (k2, extra) => {
      ctx.beginPath();
      for (let i = i0; i <= i1; i++) { const p = P[i]; ctx.lineTo(p.x - p.dy * (p.hw * k2 + extra), p.y + p.dx * (p.hw * k2 + extra)); }
      // Les deux bouts de la rivière continuent hors de l'écran.
      const e = P[i1], b = P[i0];
      if (i1 === P.length - 1) ctx.lineTo(e.x + e.dx * 900 - e.dy * (e.hw * k2 + extra), e.y + e.dy * 900 + e.dx * (e.hw * k2 + extra));
      if (i1 === P.length - 1) ctx.lineTo(e.x + e.dx * 900 + e.dy * (e.hw * k2 + extra), e.y + e.dy * 900 - e.dx * (e.hw * k2 + extra));
      for (let i = i1; i >= i0; i--) { const p = P[i]; ctx.lineTo(p.x + p.dy * (p.hw * k2 + extra), p.y - p.dx * (p.hw * k2 + extra)); }
      if (i0 === 0) { ctx.lineTo(b.x - b.dx * 900 + b.dy * (b.hw * k2 + extra), b.y - b.dy * 900 - b.dx * (b.hw * k2 + extra)); ctx.lineTo(b.x - b.dx * 900 - b.dy * (b.hw * k2 + extra), b.y - b.dy * 900 + b.dx * (b.hw * k2 + extra)); }
      ctx.closePath();
    };
    band(1, 26); ctx.fillStyle = '#efd8a0'; ctx.fill();
    if (q < 2) { ctx.strokeStyle = '#8ec463'; ctx.lineWidth = 8; ctx.stroke(); }
    band(1, 4); ctx.fillStyle = '#3fb0dc'; ctx.fill();
    band(0.72, 0); ctx.fillStyle = '#52c0e8'; ctx.fill();
    // Courant : traits qui filent (plus vite dans les rapides).
    if (q < 2) {
      // Le courant avance (à la vitesse du courant au milieu de l'écran) : un seul trait pointillé par ligne.
      ctx.strokeStyle = 'rgba(255,255,255,.32)'; ctx.lineWidth = 4; ctx.setLineDash([34, 80]);
      flowPh += dt * P[Math.min(P.length - 1, (i0 + i1) >> 1)].flow * 1.4;
      for (const o of [-0.55, -0.15, 0.3, 0.7]) {
        ctx.lineDashOffset = -flowPh + o * 57;
        ctx.beginPath();
        for (let i = i0; i <= i1; i++) { const a = P[i]; ctx.lineTo(a.x - a.dy * a.hw * o, a.y + a.dx * a.hw * o); }
        ctx.stroke();
      }
      // Écume le long des berges.
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 5; ctx.setLineDash([18, 22]); ctx.lineDashOffset = -t * 20;
      for (const sd of [-1, 1]) {
        ctx.beginPath();
        for (let i = i0; i <= i1; i++) { const p = P[i]; ctx.lineTo(p.x - p.dy * (p.hw - 5) * sd, p.y + p.dx * (p.hw - 5) * sd); }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
  }

  function drawDock() {
    const p = geo.at(0, 0), a = Math.atan2(p.dy, p.dx);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
    ctx.fillStyle = '#9b6a3a'; ctx.strokeStyle = '#5c3517'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.roundRect(-110, -p.hw - 20, 120, p.hw * 2 + 40, 8); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(92,53,23,.5)'; ctx.lineWidth = 2;
    for (let y = -p.hw - 20 + 24; y < p.hw + 20; y += 24) { ctx.beginPath(); ctx.moveTo(-110, y); ctx.lineTo(10, y); ctx.stroke(); }
    ctx.restore();
  }

  function drawFinish(t) {
    const p = geo.at(geo.finish, 0), a = Math.atan2(p.dy, p.dx);
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
    const n = Math.ceil((p.hw * 2) / 30);
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) { ctx.fillStyle = (i + j) % 2 ? '#ffffff' : '#2b2140'; ctx.globalAlpha = 0.85; ctx.fillRect(-30 + j * 30, -p.hw + i * 30, 30, 30); }
    ctx.globalAlpha = 1;
    for (const s of [-1, 1]) {
      const y = s * (p.hw + 40);
      ctx.fillStyle = 'rgba(40,60,30,.25)'; ell(ctx, 6, y + 6, 14, 10); ctx.fill();
      ell(ctx, 0, y, 11, 11); fillStroke(ctx, '#ffd23f', INK, 3);
      const wv = Math.sin(t * 6 + s) * 6;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(56, y - 20 * s + wv); ctx.lineTo(0, y - 40 * s); ctx.closePath();
      fillStroke(ctx, s < 0 ? '#ff4d6d' : '#3a86ff', INK, 3);
    }
    ctx.restore();
  }

  function drawWhirl(wh, t) {
    ctx.save(); ctx.translate(wh.x, wh.y);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, wh.r);
    g.addColorStop(0, 'rgba(20,70,120,.55)'); g.addColorStop(0.5, 'rgba(30,110,170,.25)'); g.addColorStop(1, 'rgba(60,170,220,0)');
    ctx.fillStyle = g; ell(ctx, 0, 0, wh.r, wh.r); ctx.fill();
    ctx.rotate(t * 1.6 * wh.spin);
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let k2 = 0; k2 < 3; k2++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      for (let u = 0; u <= 1; u += 0.1) { const rr = wh.r * (0.15 + 0.75 * u), aa = u * 2.6 * wh.spin; ctx.lineTo(Math.cos(aa) * rr, Math.sin(aa) * rr); }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHippos(r, show, names) {
    const c = Math.cos(r.a), s = Math.sin(r.a);
    world.hip.forEach((h, i) => {
      const a = anim[i];
      const hx = r.x + h.sx * c - h.sy * s, hy = r.y + h.sx * s + h.sy * c, dir = r.a + h.la;
      // Anneau de la couleur du joueur sur le radeau, avec une flèche : là où il pousse.
      ctx.save(); ctx.translate(hx, hy); ctx.rotate(dir);
      const col = COLORS[i % COLORS.length].c;
      ctx.strokeStyle = col; ctx.lineWidth = 5; ctx.globalAlpha = 0.9;
      ell(ctx, 0, 0, 44, 34); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(52, -9); ctx.lineTo(64, 0); ctx.lineTo(52, 9); ctx.closePath(); ctx.fillStyle = col; ctx.fill();
      ctx.globalAlpha = 1;
      // L'hippo : il gonfle quand son réservoir se remplit, s'étire quand il pète.
      const inf = 0.9 + 0.12 * h.gas, sq = a ? a.sq : 0;
      ctx.scale(inf * (1 + sq * 0.05), inf * (1 - sq * 0.03));
      put(ctx, hippoSpr(i, a ? a.face : 'open'));
      ctx.restore();
      if (show && names[i]) {
        const sp = nameSpr(names[i], i);
        ctx.save(); ctx.translate(hx, hy - 62); put(ctx, sp); ctx.restore();
      }
    });
  }

  function draw(w, { names = [], show = false, dt = 0.016, focus = null } = {}) {
    if (!cw) resize();
    if (!cw || !w) return;
    if (w !== world) setWorld(w);
    // Qualité automatique : chaque seconde, si la télé a affiché moins de 40 images, on allège d'un cran.
    // (Une seule remontée, après 4 s très fluides : la télé était peut-être juste occupée au démarrage.)
    fpsT += dt;
    if (fpsT > 0) fpsN++;
    if (fpsT >= 1) {
      const fps = fpsN / fpsT;
      if (fps < 40 && q < 2) { q++; cw = 0; resize(); fpsT = -1; if (onQ) onQ(q); }
      else if (fps > 57 && q > (lite ? 1 : 0) && !ups) { if ((fast = (fast || 0) + 1) >= 4) { q--; ups = 1; cw = 0; resize(); fpsT = -1; } }
      else fast = 0;
      fpsN = 0; if (fpsT > 0) fpsT = 0;
    }
    const r = w.r, t = w.t;
    const g = geo;
    // Caméra : elle suit le radeau en regardant devant (dans le sens du courant).
    const here = g.pts[Math.min(w.seg, g.pts.length - 1)];
    const tx = (focus ? focus.x : r.x) + here.dx * 230 + r.vx * 0.45, ty = (focus ? focus.y : r.y) + here.dy * 120 + r.vy * 0.3;
    if (!cam) cam = { x: tx, y: ty };
    const kc = 1 - Math.exp(-dt * 2.6);
    cam.x += (tx - cam.x) * kc; cam.y += (ty - cam.y) * kc;
    const V = view();

    animate(dt, r);
    // Haricots attrapés, chocs.
    w.beans.forEach((b, i) => { if (b && !beanSeen[i]) { beanSeen[i] = 1; const p = g.beans[i]; pops.push({ x: p.x, y: p.y, life: 0.6 }); splash(p.x, p.y, 8, 0.6); if (sound.bean) sound.bean(); anim.forEach((a) => { if (a) { a.face = 'happy'; a.faceT = 1; } }); } });
    if (w.bn !== lastBn) { lastBn = w.bn; splash(w.bx, w.by, [12, 7, 4][q], w.bk); if (sound.bump) sound.bump(w.bk); if (w.bk > 0.35) anim.forEach((a) => { if (a) { a.face = 'wow'; a.faceT = 0.6; } }); }
    // Sillage : de l'écume derrière le radeau quand il avance vite.
    const sp = Math.hypot(r.vx, r.vy);
    if (sp > 60 && Math.random() < dt * [26, 14, 6][q] * Math.min(1, sp / 250)) {
      const bx = r.x - (r.vx / sp) * (r.W / 2 + 10) + (Math.random() - 0.5) * r.H, by = r.y - (r.vy / sp) * (r.W / 2 + 10) + (Math.random() - 0.5) * r.H;
      if (foam.length < MAXP()) foam.push({ x: bx, y: by, vx: 0, vy: 0, r: 6 + Math.random() * 8, life: 0.9, max: 0.9 });
    }
    for (const p of puffs) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 2.4; p.vy *= 1 - dt * 2.4; p.life -= dt; p.r += dt * 30; }
    for (let i = puffs.length - 1; i >= 0; i--) if (puffs[i].life <= 0) puffs.splice(i, 1);
    for (const p of foam) { p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 1 - dt * 3; p.vy *= 1 - dt * 3; p.life -= dt; p.r += dt * 10; }
    for (let i = foam.length - 1; i >= 0; i--) if (foam[i].life <= 0) foam.splice(i, 1);
    for (const p of words) { p.life -= dt; p.y -= dt * 40; }
    for (let i = words.length - 1; i >= 0; i--) if (words[i].life <= 0) words.splice(i, 1);
    for (const p of pops) p.life -= dt;
    for (let i = pops.length - 1; i >= 0; i--) if (pops[i].life <= 0) pops.splice(i, 1);

    // Fond (herbe), puis tout en coordonnées du monde.
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = q < 2 ? grassPattern() : '#a8d977';
    const ox = -V.x0 * vs, oy = -V.y0 * vs;
    if (q < 2) { ctx.save(); ctx.translate(ox % 160, oy % 160); ctx.fillRect(-160, -160, cv.width + 320, cv.height + 320); ctx.restore(); }
    else ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(vs, 0, 0, vs, ox, oy);
    const vis = (x, y, m) => x > V.x0 - m && x < V.x1 + m && y > V.y0 - m && y < V.y1 + m;
    drawRiver(V, t, dt);
    if (vis(g.pts[0].x, g.pts[0].y, 500)) drawDock();
    if (vis(g.at(g.finish).x, g.at(g.finish).y, 500)) drawFinish(t);
    if (q < 2) for (const wh of g.whirls) if (vis(wh.x, wh.y, wh.r)) drawWhirl(wh, t);
    // Décor des berges (sous le radeau : il reste toujours visible).
    if (q < 2) {
      for (const d of decor) {
        if (!vis(d.x, d.y, 80)) continue;
        let sp2;
        if (d.t === 'tree') sp2 = S.tree[d.v] || (S.tree[d.v] = treeSprite(k, 3 + d.v * 13));
        else if (d.t === 'reed') sp2 = S.reed[d.v] || (S.reed[d.v] = reedSprite(k, 9 + d.v * 7));
        else if (q < 1) sp2 = S.flower[d.v] || (S.flower[d.v] = flowerSprite(k, ['#ff8fb4', '#ffffff', '#b9a4ff'][d.v]));
        if (!sp2) continue;
        ctx.save(); ctx.translate(d.x, d.y); put(ctx, sp2); ctx.restore();
      }
    }
    // Haricots (ils flottent).
    if (!S.bean) S.bean = beanSprite(k);
    g.beans.forEach((b, i) => {
      if (w.beans[i] || !vis(b.x, b.y, 60)) return;
      ctx.save(); ctx.translate(b.x, b.y + Math.sin(t * 3 + i) * 4); ctx.rotate(Math.sin(t * 2 + i) * 0.25);
      ell(ctx, 0, 0, 34, 26); ctx.fillStyle = 'rgba(255,240,180,.35)'; ctx.fill();
      put(ctx, S.bean); ctx.restore();
    });
    // Rochers (avec leur ronde d'écume) et troncs qui tournent.
    g.rocks.forEach((rk, i) => {
      if (!vis(rk.x, rk.y, rk.r + 20)) return;
      if (!S.rock[i]) S.rock[i] = rockSprite(rk.r, k, i * 7 + g.li);
      if (q < 2) { ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 4; ell(ctx, rk.x, rk.y, rk.r + 7 + Math.sin(t * 3 + i) * 2.5, rk.r + 6 + Math.sin(t * 3 + i) * 2.5); ctx.stroke(); }
      ctx.save(); ctx.translate(rk.x, rk.y); put(ctx, S.rock[i]); ctx.restore();
    });
    for (const lg of g.logs) {
      if (!vis(lg.x, lg.y, lg.len)) continue;
      if (!S.log.has(lg.len)) S.log.set(lg.len, logSprite(lg.len, k));
      ctx.save(); ctx.translate(lg.x, lg.y); ctx.rotate(logAngle(lg, t)); put(ctx, S.log.get(lg.len)); ctx.restore();
    }
    // Écume, radeau, hippos, nuages, mots.
    for (const p of foam) { const kk = p.life / p.max; ctx.fillStyle = `rgba(255,255,255,${0.75 * kk})`; ell(ctx, p.x, p.y, p.r, p.r); ctx.fill(); }
    ctx.save(); ctx.translate(r.x + 8, r.y + 12); ctx.rotate(r.a);
    ctx.fillStyle = 'rgba(10,50,90,.28)'; ctx.beginPath(); ctx.roundRect(-r.W / 2 - 6, -r.H / 2 - 6, r.W + 12, r.H + 12, 20); ctx.fill();
    ctx.restore();
    if (!S.raft || S.raft._W !== r.W) { S.raft = raftSprite(r.W, r.H, k); S.raft._W = r.W; }
    ctx.save(); ctx.translate(r.x, r.y); ctx.rotate(r.a); put(ctx, S.raft); ctx.restore();
    drawHippos(r, show, names);
    for (const p of puffs) {
      const sp3 = puffSpr(p.col), d = p.r / 30;
      ctx.globalAlpha = 0.85 * (p.life / p.max);
      ctx.drawImage(sp3, p.x - 34 * d, p.y - 30 * d, 68 * d, 60 * d);
    }
    ctx.globalAlpha = 1;
    for (const p of pops) {
      const kk = 1 - p.life / 0.6;
      ctx.strokeStyle = `rgba(255,210,63,${1 - kk})`; ctx.lineWidth = 6; ell(ctx, p.x, p.y, 20 + kk * 60, 20 + kk * 60); ctx.stroke();
    }
    for (const p of words) {
      const sp3 = wordSpr(p.t, p.seat), z = (p.size / 40) * (1 + Math.max(0, p.life - 0.65) * 2);
      ctx.globalAlpha = Math.min(1, p.life / 0.3);
      ctx.drawImage(sp3, p.x - (sp3._w / 2) * z, p.y - (sp3._h / 2) * z, sp3._w * z, sp3._h * z);
    }
    ctx.globalAlpha = 1;
  }

  return { draw, resize, stopSounds, quality: () => q, onQuality(fn) { onQ = fn; } };
}
