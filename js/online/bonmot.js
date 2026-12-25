// Le Bon Mot : un seul module pour le jeu en ligne, l'écran télé et le jeu sur un seul téléphone (js/games/bonmot.js).
// Les lettres imposées sont affichées en tuiles de bois ; le joueur écrit le mot en entier dans le champ du dessous,
// les autres voient chaque lettre arriver. Le temps est une bombe dont la mèche brûle.
import { h, uid, seg, setText, toggleRow, shuffle } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { sip } from '../store.js';
import { themeGrid } from '../common.js';
import { podium } from '../podium.js';
import { TV_PID, oups } from './kit.js';
import { monde, modeDe, figures } from '../partie.js';
import { loadDico, normWord, fits, minLength, LEVELS, levelOf, makeThemes } from '../bonmot-core.js';
import THEMES from '../data/bonmot-themes.js';

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
const RARE_START = new Set(['K', 'W', 'X', 'Y', 'Z']);
const MALUS_MS = 3000;   // mauvais mot : 3 secondes de moins
const PICK_MS = 20000;   // temps pour choisir la première lettre (mode chaîne)
const LONG_WORD = 8;     // mot validé de 8 lettres ou plus : sa longueur est tamponnée
const up = (s) => String(s || '').toUpperCase();
const keep = (e) => e.preventDefault(); // un bouton ne vole pas le focus du champ (le clavier reste ouvert)

// Le dictionnaire n'est chargé que par l'hôte (c'est lui qui vérifie les mots).
let dico = null;
const ensureDico = () => loadDico().then((d) => { dico = d; return d; }).catch(() => null);
let TH = null;
const themes = () => ((TH || (TH = makeThemes(THEMES))));
const themeInfo = (id) => { const t = THEMES.find((x) => x.id === id); return t ? { id: t.id, name: t.name, un: t.un, emoji: t.emoji } : null; };

/** Joueur dont c'est le tour (côté hôte). */
export const curPid = (s) => (s.phase === 'end' || s.phase === 'loading' ? null : s.order[s.turn % s.order.length]);

const bonmot = {
  id: 'bonmot',
  name: 'Bomb Party',
  short: 'Lettres imposées, thèmes ou mots en chaîne, 3 vies',
  emoji: '🔠',
  minPlayers: 2,
  neuf: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf)
  defaults: { mode: 'lettres', len: 'prog', pos: 'mix', chain: 1, time: 15, lives: 3, shrink: true, theme: '' },

  settingsForm(st, set) {
    ensureDico(); // l'hôte commence à charger le dictionnaire pendant qu'il règle la partie
    const box = h('div', { class: 'col' });
    const field = (label, el) => h('label', { class: 'field' }, label, el);
    const render = () => box.replaceChildren(
      field('Mode de jeu', seg([
        { value: 'lettres', label: '🔤 Lettres imposées' }, { value: 'chaine', label: '🔗 Mots en chaîne' },
      ], st.mode, (v) => { set({ mode: v }); render(); })),
      st.mode === 'chaine'
        ? field('Lettres à reprendre à la fin du mot précédent', seg([
          { value: 1, label: 'La dernière' }, { value: 2, label: 'Les 2 dernières' }, { value: 3, label: 'Les 3 dernières' },
        ], st.chain, (v) => set({ chain: v })))
        : [
          field('Les lettres doivent être…', seg([
            { value: 'start', label: 'Au début' }, { value: 'end', label: 'À la fin' }, { value: 'in', label: 'N\'importe où' },
            { value: 'mix', label: '🔀 Mélangé' },
          ], st.pos, (v) => { set({ pos: v }); render(); })),
          st.pos === 'mix' ? h('p', { class: 'muted small' }, '« Mélangé » : au début, à la fin ou n\'importe où, ça change à chaque tour.') : null,
          field('Nombre de lettres imposées', seg([
            { value: 1, label: '1' }, { value: 2, label: '2' }, { value: 3, label: '3' }, { value: 'prog', label: '📈 De + en +' },
          ], st.len, (v) => set({ len: v }))),
          field('Thème', seg([{ value: '', label: 'Sans thème' }, { value: 'on', label: '🎯 Avec un thème' }],
            st.theme ? 'on' : '', (v) => { set({ theme: v ? 'all' : '' }); render(); })),
          st.theme ? themeGrid(THEMES.map((t) => ({ id: t.id, emoji: t.emoji, name: t.name })), st.theme, (id) => set({ theme: id })) : null,
          st.theme ? h('p', { class: 'muted small' }, '« Tout mélanger » : un thème différent à chaque tour. Avec un thème, 1 ou 2 lettres seulement.') : null,
        ],
      field('Temps par joueur', seg([10, 15, 20, 30].map((v) => ({ value: v, label: v + ' s' })), st.time, (v) => set({ time: v }))),
      toggleRow('Le temps raccourcit', 'Une seconde de moins à chaque tour de table (jusqu\'à la moitié)', st.shrink !== false, (v) => set({ shrink: v })),
      field('Vies par joueur', seg([1, 2, 3, 5].map((v) => ({ value: v, label: '❤️ ' + v })), st.lives, (v) => set({ lives: v }))));
    render();
    return box;
  },

  restore() { ensureDico(); }, // partie reprise par l'hôte : on recharge le dictionnaire

  init(room, st) {
    ensureDico();
    const order = room.players.filter((p) => p.on).map((p) => p.pid);
    const chainMode = st.mode === 'chaine';
    return {
      gid: uid(), st, order, solo: order.length === 1, chainMode, pos: chainMode ? 'start' : (POS.includes(st.pos) ? st.pos : 'start'), posBag: [],
      lives: Object.fromEntries(order.map((p) => [p, st.lives])), words: Object.fromEntries(order.map((p) => [p, 0])), best: {},
      out: [], turn: 0, phase: 'loading', letters: '', deadline: 0, until: 0, turnMs: 0, typing: '', used: new Set(), played: [],
      chain: [], recent: [], recentThemes: [], turnsDone: 0, maxLen: 0, last: null, msg: null, refused: null, levelup: 0,
      bestChain: 0, winner: null, n: 0, theme: '', level: 0,
    };
  },

  action(room, s, pid, a) {
    if (!a || typeof a !== 'object') return false;
    const cur = curPid(s);
    if (a.type === 'typing') {
      if (pid !== cur || s.phase !== 'play') return false;
      const v = cleanTyping(a.v);
      if (v === s.typing) return false;
      s.typing = v;
      return true;
    }
    if (a.type === 'pick') {
      if (pid !== cur || s.phase !== 'pick' || !ALPHABET.includes(up(a.c))) return false;
      s.letters = String(a.c).toLowerCase();
      startPlay(room, s);
      return true;
    }
    if (a.type === 'word') {
      if (pid !== cur || s.phase !== 'play' || !dico) return false; // !dico : partie reprise, dictionnaire en chargement
      return submit(room, s, a.v);
    }
    if (a.type === 'accept') {
      if (pid !== room.host || s.phase !== 'play' || !s.refused) return false;
      accept(room, s, s.refused);
      return true;
    }
    return false;
  },

  tick(room, s) {
    const now = Date.now();
    if (s.phase === 'loading') {
      if (!dico) return false;
      firstTurn(room, s);
      return true;
    }
    if (s.phase === 'count' && now >= s.until) { startPlay(room, s); return true; }
    if (s.phase === 'play' && now >= s.deadline) { fail(room, s); return true; }
    if (s.phase === 'pick' && now >= s.until && dico) { s.letters = dico.randomStart(); startPlay(room, s); return true; }
    return false;
  },

  onLeave(room, s, pid) {
    // Le joueur dont c'est le tour est parti : on passe au suivant sans lui retirer de vie.
    if (pid === curPid(s) && (s.phase === 'play' || s.phase === 'count' || s.phase === 'pick')) {
      s.last = { id: s.n + 1, kind: 'left', pid };
      nextTurn(room, s);
      afterTurn(room, s, gapOk(s));
    }
  },

  view(room, s) {
    // Pendant le compte à rebours, les prochaines lettres (et le thème) restent secrètes, sauf en chaîne.
    const hide = s.phase === 'count' && !s.chainMode;
    return {
      gid: s.gid, phase: s.phase, cur: curPid(s), order: s.order, lives: s.lives, max: s.st.lives, words: s.words,
      letters: hide ? '' : s.letters, pos: s.pos, chainMode: s.chainMode, deadline: s.deadline, until: s.until,
      turnMs: s.turnMs, time: s.st.time, typing: s.typing, last: s.last, msg: s.msg, refused: s.refused, levelup: s.levelup,
      len: s.letters ? s.letters.length : lenAt(s, s.turnsDone), chain: s.chain.slice(-14), played: s.played.slice(-24),
      bestChain: s.bestChain, winner: s.winner, out: s.out, best: s.best, n: s.n, solo: s.solo, record: s.st.record || 0,
      theme: !hide && s.theme ? themeInfo(s.theme) : null, themed: !!s.st.theme && !s.chainMode, mix: isMix(s), minLen: minLength(s.letters, !!s.theme),
      gapMs: s.phase === 'count' ? s.until - Date.now() : 0,
    };
  },

  // Écran télé : le même cadre en très grand (lettres en bois, mot tapé en direct, bombe), les vies et le podium.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const ui = createUI(g, { tv: true });
    root.append(ui.el);
    return ui;
  },
  mount(root, g) {
    const ui = createUI(g, { tv: false });
    root.append(ui.el);
    return ui;
  },
};

// ---------------- Logique (côté hôte) ----------------
const isOn = (room, pid) => room.players.some((p) => p.pid === pid && p.on);
const aliveIds = (s) => s.order.filter((p) => s.lives[p] > 0);
const cleanTyping = (v) => String((v != null ? v : '')).replace(/\s+/g, ' ').replace(/^ /, '').slice(0, 32);
// Temps entre deux joueurs : court en ligne (chacun son téléphone), plus long quand on se passe le téléphone.
const gapOk = (s) => s.st.gap || (s.solo ? 1200 : 1600);
const gapFail = (s) => gapOk(s) + 1700;

// Lettres imposées : 1 au début, puis une de plus tous les 2 tours de table (3 au maximum).
// « N'importe où » commence à 2 lettres (1 seule lettre, n'importe où, c'est trop facile).
function lenAt(s, k, pos = s.pos) {
  if (s.chainMode) return s.letters.length || 1;
  if (s.st.len !== 'prog') return Number(s.st.len) || 1;
  const first = pos === 'in' ? 2 : 1;
  const per = Math.max(4, 2 * aliveIds(s).length);
  return Math.min(3, first + Math.floor(k / per));
}

function nextTheme(s) {
  const t = s.st.theme;
  if (!t || s.chainMode) return '';
  if (t !== 'all') return themeInfo(t) ? t : '';
  const ids = THEMES.map((x) => x.id).filter((id) => !s.recentThemes.includes(id));
  const id = ids[Math.floor(Math.random() * ids.length)];
  s.recentThemes.push(id);
  if (s.recentThemes.length > 4) s.recentThemes.shift();
  return id;
}

// Réglage « Mélangé » : la place des lettres change à chaque tour. Les 3 places reviennent à tour de rôle, dans un
// ordre tiré au hasard (jamais deux fois la même de suite), pour qu'on les voie toutes.
const POS = ['start', 'end', 'in'];
const isMix = (s) => s.st.pos === 'mix' && !s.chainMode;
function nextPos(s) {
  if (!Array.isArray(s.posBag) || !s.posBag.length) {
    s.posBag = shuffle(POS.slice());
    if (s.turnsDone > 0 && s.posBag[0] === s.pos) s.posBag.push(s.posBag.shift());
  }
  return s.posBag.shift();
}

function drawLetters(s) {
  const k = s.turnsDone;
  s.theme = nextTheme(s);
  if (isMix(s)) s.pos = nextPos(s);
  const len = lenAt(s, k);
  const l = s.theme ? themes().draw(s.theme, s.pos, len, s.recent).s : dico.draw(s.pos, len, s.recent);
  // « Ça se corse » : en mélangé, d'après la progression commune (« n'importe où » a toujours une lettre de plus).
  const grow = isMix(s) ? lenAt(s, k, 'start') : l.length;
  if (k > 0 && grow > s.maxLen) s.levelup++;
  s.maxLen = Math.max(s.maxLen, grow);
  s.recent.push(l);
  if (s.recent.length > 20) s.recent.shift();
  return l;
}

/** Temps de ce tour : une seconde de moins à chaque tour de table (pas sous la moitié), + bonus des tirages durs. */
function turnTime(s) {
  const T = s.st.time;
  const per = Math.max(1, aliveIds(s).length);
  const base = s.st.shrink === false ? T : Math.max(Math.ceil(T / 2), T - Math.floor(s.turnsDone / per));
  return (base + LEVELS[s.level].bonus) * 1000;
}

function firstTurn(room, s) {
  // Le premier joueur connecté et en vie commence.
  for (let i = 0; i < s.order.length && !(s.lives[curOf(s)] > 0 && isOn(room, curOf(s))); i++) s.turn++;
  if (s.chainMode) toPick(s); else toCount(room, s, Math.max(2200, gapOk(s)));
}
const curOf = (s) => s.order[s.turn % s.order.length];

function toCount(room, s, gap) {
  s.n++;
  s.phase = 'count';
  s.until = Date.now() + gap;
  s.typing = '';
  s.refused = null;
  if (!s.chainMode) s.letters = drawLetters(s);
}
function toPick(s) {
  s.n++;
  s.phase = 'pick';
  s.until = Date.now() + PICK_MS;
  s.letters = '';
  s.theme = '';
  s.chain = [];
  s.typing = '';
  s.refused = null;
}
function startPlay(room, s) {
  s.phase = 'play';
  const count = s.theme ? themes().countFor(s.theme, s.letters, s.pos) : dico ? dico.countFor(s.letters, s.pos) : 999;
  s.level = levelOf(count, !!s.theme);
  s.turnMs = turnTime(s);
  s.deadline = Date.now() + s.turnMs;
  s.turnsDone++;
  s.typing = '';
  s.refused = null;
}

function nextTurn(room, s) {
  for (let i = 0; i < s.order.length; i++) {
    s.turn++;
    const p = curOf(s);
    if (s.lives[p] > 0 && isOn(room, p)) return;
  }
}

function afterTurn(room, s, gap) {
  const alive = aliveIds(s);
  const aliveOn = alive.filter((p) => isOn(room, p));
  if (s.solo ? alive.length === 0 : (alive.length <= 1 || aliveOn.length === 0)) {
    s.phase = 'end';
    s.winner = !s.solo && alive.length === 1 ? alive[0] : null;
    return;
  }
  if (!s.solo && aliveOn.length === 1) {
    // Tous les autres survivants sont déconnectés : le dernier présent gagne.
    s.phase = 'end';
    s.winner = aliveOn[0];
    return;
  }
  if (s.chainMode && !s.letters) toPick(s); else toCount(room, s, gap);
}

function names(room) { return new Set(room.players.map((p) => normWord(p.name))); }
function known(room, raw, n) {
  const nm = names(room);
  if (dico.has(n) || nm.has(n)) return true;
  const parts = raw.split(/[\s'’-]+/).map(normWord).filter(Boolean);
  return parts.length > 1 && parts.every((x) => dico.has(x) || nm.has(x));
}
// Mot déjà joué : avec un thème, « chat » et « chats » comptent pour le même mot.
const usedKey = (s, n) => (s.theme && n.length > 3 ? n.replace(/[sx]$/, '') : n);

function reject(s, text, word = null) {
  s.deadline -= MALUS_MS;
  s.msg = { n: (s.msg ? s.msg.n : 0) + 1, text: `${text} −3 s`, turn: `${curPid(s)}:${s.letters}:${s.n}` };
  s.refused = word;
  return true;
}

/** Ce qui ne va pas avec ce mot (null = il est bon). */
function problem(room, s, raw) {
  const n = normWord(raw);
  if (!n) return { text: 'Écris un mot !' };
  const L = up(s.letters);
  if (!fits(n, s.letters, s.pos)) return { text: `« ${raw} » ${s.pos === 'in' ? 'ne contient pas' : s.pos === 'end' ? 'ne finit pas par' : 'ne commence pas par'} ${L}.` };
  const min = minLength(s.letters, !!s.theme);
  if (n.length < min) return { text: `Trop court ! Au moins ${min} lettres.` };
  if (s.used.has(usedKey(s, n))) return { text: `« ${raw} » a déjà été joué !` };
  if (s.theme) {
    if (!themes().has(s.theme, raw)) return { text: `« ${raw} » n'est pas dans la liste « ${themeInfo(s.theme).name} ».`, refusable: true };
  } else if (s.st.dico !== false && !known(room, raw, n)) return { text: `« ${raw} » n'est pas dans le dictionnaire.`, refusable: true };
  return null;
}

function submit(room, s, typed) {
  const word = String((typed != null ? typed : '')).trim().replace(/\s+/g, ' ').slice(0, 32);
  if (!word) return false;
  const err = problem(room, s, word);
  if (err) return reject(s, err.text, err.refusable ? word : null);
  accept(room, s, word);
  return true;
}

function accept(room, s, raw) {
  const n = normWord(raw);
  const pid = curPid(s);
  s.used.add(usedKey(s, n));
  s.played.push({ w: raw, pid });
  s.words[pid] = (s.words[pid] || 0) + 1;
  const p = room.players.find((x) => x.pid === pid);
  if (p) p.score++;
  if (!s.best[pid] || n.length > normWord(s.best[pid]).length) s.best[pid] = raw;
  s.last = { id: s.n + 1, kind: 'ok', pid, word: raw, letters: s.letters, pos: s.pos, nlen: n.length };
  if (s.chainMode) {
    s.chain.push(raw);
    s.bestChain = Math.max(s.bestChain, s.chain.length);
    const next = dico.chainLetters(n, s.st.chain, s.used);
    s.letters = next.letters;
    if (next.reduced) s.last.reduced = `Aucun mot ne commence par ${up(n.slice(-s.st.chain))} : on garde ${up(next.letters)}.`;
  }
  nextTurn(room, s);
  afterTurn(room, s, gapOk(s));
}

function fail(room, s) {
  const pid = curPid(s);
  s.lives[pid] = Math.max(0, s.lives[pid] - 1);
  oups(room, pid); // BOUM : son personnage fait la tête
  const dead = s.lives[pid] === 0;
  if (dead) s.out.push(pid);
  const ex = s.theme ? themes().examples(s.theme, s.letters, s.pos, s.used) : dico.examples(s.letters, s.pos, s.used);
  s.last = {
    id: s.n + 1, kind: 'fail', pid, dead, lives: s.lives[pid], letters: s.letters, pos: s.pos, typed: s.typing, ex,
    theme: s.theme ? themeInfo(s.theme) : null, chainLen: s.chainMode ? s.chain.length : 0,
  };
  if (s.chainMode) s.letters = ''; // la chaîne est cassée : le joueur suivant choisit une lettre
  nextTurn(room, s);
  afterTurn(room, s, gapFail(s));
}

// ---------------- Dessins : tuiles en bois, bombe, cœurs ----------------

/** Position (dans le texte brut) des lettres imposées : [début, fin[, ou null. « Éléphant » + « le » → [1, 3]. */
function matchRange(raw, letters, pos = 'in') {
  if (!letters) return null;
  let n = '';
  const idx = [];
  const chars = [...raw];
  chars.forEach((ch, i) => { for (const c of normWord(ch)) { n += c; idx.push(i); } });
  const at = pos === 'start' ? (n.startsWith(letters) ? 0 : -1) : pos === 'end' ? (n.endsWith(letters) ? n.length - letters.length : -1) : n.indexOf(letters);
  if (at < 0) return null;
  return [idx[at], idx[at + letters.length - 1] + 1];
}
const commonPrefix = (a, b) => { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; return i; };

/** Les lettres imposées, dans leur zone à elles : des tuiles en bois que le joueur ne touche pas. */
function promptLine(maxPx) {
  const el = h('div', { class: 'bm-letters' });
  let key = '';
  return {
    el,
    /** `drop` : les tuiles tombent une à une (début du tour). */
    set(letters, { drop = false } = {}) {
      const k = String(letters || '');
      if (k === key && !drop) return;
      key = k;
      el.style.fontSize = maxPx + 'px';
      el.replaceChildren(...[...up(k)].map((c, i) => h('span', { class: 'bm-t' + (drop ? ' drop' : ''), style: drop ? { animationDelay: i * 90 + 'ms' } : null }, c)));
    },
  };
}

/**
 * Le champ du mot, sous les lettres : on y écrit le mot en entier. Les lettres imposées s'y allument quand elles sont
 * à la bonne place. Seules les nouvelles lettres arrivent avec un petit saut.
 */
function wordLine(maxPx) {
  const el = h('div', { class: 'bm-word' });
  let key = null, shown = '';
  const ch = (c, pop, hit) => h('span', { class: 'bm-c' + (pop ? ' pop' : '') + (hit ? ' hit' : '') + (c === ' ' ? ' sp' : '') }, c === ' ' ? '\u00a0' : c);

  function fit() {
    const w = el.clientWidth;
    if (!w) return;
    const chars = el.querySelectorAll('.bm-c').length;
    el.style.fontSize = Math.max(16, Math.min(maxPx, (w - 20) / (chars * 0.62 + 0.4))).toFixed(1) + 'px';
  }

  return {
    el,
    /** Pendant le tour : `typed` = le mot écrit par le joueur. `hint` : texte du champ vide. */
    live(letters, typed, pos, { hint = '' } = {}) {
      typed = String(typed || '');
      const k = 'live|' + letters + '|' + pos;
      const prev = k === key ? shown : '';
      key = k;
      shown = typed;
      const keepN = commonPrefix([...prev], [...typed]);
      const m = matchRange(typed, letters, pos);
      const caret = h('i', { class: 'bm-caret' });
      el.className = 'bm-word' + (el.classList.contains('nope') ? ' nope' : '');
      el.replaceChildren(...(typed
        ? [...[...typed].map((c, i) => ch(c, i >= keepN, !!m && i >= m[0] && i < m[1])), caret]
        : [caret, hint ? h('span', { class: 'bm-ph' }, hint) : null].filter(Boolean)));
      fit();
    },
    /** Mot fini (validé ou raté), les lettres imposées allumées. */
    final(raw, letters, pos, cls = '') {
      key = null;
      shown = '';
      const m = matchRange(raw, letters, pos);
      el.replaceChildren(...[...raw].map((c, i) => ch(c, false, !!m && i >= m[0] && i < m[1])));
      el.className = 'bm-word' + (cls ? ' ' + cls : '');
      fit();
    },
    clear() { key = null; shown = ''; el.className = 'bm-word'; el.replaceChildren(); },
    fit,
  };
}

/** Petites tuiles de bois (aperçu des prochaines lettres). */
const miniTiles = (letters) => h('span', { class: 'bm-mini' }, up(letters).split('').map((c) => h('span', { class: 'bm-t' }, c)));

const BOMB_SVG = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <path class="bm-fuse-burnt" d="M66 27 C 71 12, 84 16, 90 5"/>
  <path class="bm-fuse" d="M66 27 C 71 12, 84 16, 90 5"/>
  <g class="bm-body"><circle cx="43" cy="59" r="33"/><rect x="56" y="23" width="17" height="12" rx="3" transform="rotate(38 64.5 29)"/>
  <ellipse class="bm-shine" cx="31" cy="45" rx="9" ry="6" transform="rotate(-35 31 45)"/></g>
  <text class="bm-num" x="43" y="69">15</text>
  <g class="bm-spark"><g class="bm-spark-in"><polygon points="0,-11 3,-3 11,-4 4,2 7,10 0,5 -7,10 -4,2 -11,-4 -3,-3"/><circle r="3"/></g></g>
</svg>`;

/** La bombe : la mèche raccourcit avec le temps qui reste, l'étincelle brûle au bout. */
function bombView() {
  const el = h('div', { class: 'bm-bomb', html: BOMB_SVG, 'data-state': 'idle' });
  const fuse = el.querySelector('.bm-fuse'), spark = el.querySelector('.bm-spark'), num = el.querySelector('.bm-num');
  let L = 0, lastF = -1, lastN = null;
  return {
    el,
    set(f, sec) {
      f = Math.max(0, Math.min(1, f));
      if (!L) { try { L = fuse.getTotalLength(); } catch { L = 0; } }
      if (L && Math.abs(f - lastF) > 0.002) {
        lastF = f;
        fuse.style.strokeDasharray = `${(f * L).toFixed(2)} ${L.toFixed(2)}`;
        const p = fuse.getPointAtLength(f * L);
        spark.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
      }
      if (sec !== lastN) { lastN = sec; num.textContent = String(sec); }
      el.classList.toggle('low', typeof sec === 'number' && sec <= 3);
    },
    state(st) { el.dataset.state = st; if (st !== 'live') el.classList.remove('low'); },
    malus() { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); },
  };
}

const HEART_D = 'M12 21.2s-7.6-4.6-9.7-9.5C.8 8.2 2.9 4.4 6.6 4.4c2.2 0 3.7 1.2 4.6 2.7.9-1.5 2.4-2.7 4.6-2.7 3.7 0 5.8 3.8 4.3 7.3-2.1 4.9-8.1 9.5-8.1 9.5z';
const heartSvg = (cls = '') => h('span', { class: 'bm-heart' + cls, html: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${HEART_D}"/></svg>` });
/** Cœur qui se brise : deux moitiés qui s'écartent et tombent, puis il reste un cœur vide. */
const brokenHeart = () => h('span', { class: 'bm-heart broken' },
  h('span', { class: 'half l', html: `<svg viewBox="0 0 24 24"><path d="${HEART_D}"/></svg>` }),
  h('span', { class: 'half r', html: `<svg viewBox="0 0 24 24"><path d="${HEART_D}"/></svg>` }));

/**
 * Les joueurs en rang, leurs cœurs dessous, et la bombe au-dessus de celui dont c'est le tour : elle saute de l'un à l'autre.
 * Chacun reste le même d'une mise à jour à l'autre (un cœur qui se brise n'est pas coupé). Trop de monde : le rang défile et suit.
 */
function rangBombe(nameOf, bombe, { tv = false } = {}) {
  const figs = figures({ tete: !tv });
  const vol = h('div', { class: 'bm-vol' }, bombe);
  const rail = h('div', { class: 'bm-rail' }, vol);
  const el = h('div', { class: 'bm-lives' }, rail);
  const chips = new Map();
  let gid = null, chez = null;
  function placer(saute) {
    const c = chips.get(chez);
    if (!c || !el.clientWidth) return;
    const x = c.el.offsetLeft + c.el.offsetWidth / 2;
    vol.classList.toggle('saute', saute);
    vol.style.transform = `translateX(${x}px)`;
    if (saute) { bombe.classList.remove('hop'); void bombe.offsetWidth; bombe.classList.add('hop'); }
    el.scrollTo({ left: x - el.clientWidth / 2, behavior: saute ? 'smooth' : 'auto' });
  }
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => placer(false)) : null;
  if (ro) ro.observe(el);
  return {
    el,
    perso: figs.perso,
    update(v, room) {
      if (v.gid !== gid) { gid = v.gid; for (const c of chips.values()) c.el.remove(); chips.clear(); chez = null; }
      for (const pid of v.order) {
        const p = (room && room.players ? room.players.find((x) => x.pid === pid) : null) || { pid, name: nameOf(pid), on: false };
        let c = chips.get(pid);
        const fig = figs.fig(p);
        if (!c) {
          c = { name: h('b'), hearts: h('span', { class: 'bm-hearts' }), n: null, max: null };
          c.el = h('div', { class: 'bm-life', 'data-pid': pid }, fig, c.name, c.hearts);
          chips.set(pid, c);
          rail.append(c.el);
        }
        const nom = nameOf(pid);
        if (c.name.textContent !== nom) c.name.textContent = nom;
        const l = (v.lives[pid] != null ? v.lives[pid] : 0);
        c.el.className = 'bm-life' + (pid === v.cur ? ' cur' : '') + (l ? '' : ' dead') + (p.on ? '' : ' off');
        if (c.n !== l || c.max !== v.max) {
          const lost = c.n != null && l < c.n && c.max === v.max ? c.n - l : 0;
          c.hearts.replaceChildren(...Array.from({ length: v.max }, (_, i) => (i < l ? heartSvg() : i < l + lost ? brokenHeart() : heartSvg(' empty'))));
          c.n = l;
          c.max = v.max;
        }
      }
      if (v.cur && v.cur !== chez) { const saute = !!chez && bombe.dataset.state !== 'boom'; chez = v.cur; placer(saute); }
    },
    destroy() { if (ro) ro.disconnect(); figs.destroy(); },
  };
}

// ---------------- Écran (téléphone et télé) ----------------
const HINT = 'Écris ton mot';
const NEXT_POS = { start: 'les lettres au début', end: 'les lettres à la fin', in: 'les lettres n\'importe où' };
const kickerText = (v) => `${v.theme ? v.theme.un : 'Un mot'} qui ${v.pos === 'in' ? 'contient' : v.pos === 'end' ? 'finit par' : 'commence par'}`;

/** Classement : le dernier en vie d'abord, puis ceux qui ont tenu le plus longtemps. */
function rankPids(v) {
  const score = (pid) => (v.lives[pid] > 0 ? 1e6 + v.lives[pid] * 1e3 + (v.words[pid] || 0) : v.out.indexOf(pid) * 1e3 + (v.words[pid] || 0));
  return v.order.slice().sort((a, b) => score(b) - score(a));
}

function createUI(g, { tv = false } = {}) {
  let v = null, room = null, lastKey = null, lastFxId = null, lastMsgN = -1, ended = false, nextTick = Infinity, tickN = 0;
  let raf = 0, alive = true, hideMsgAt = 0, usedShown = null;
  const mine = () => !tv && !!v && v.cur === g.me;
  const nm = (pid) => (!tv && !g.hotseat && pid === g.me ? 'Toi' : g.nameOf(pid));

  const modeChip = h('span', { class: 'jn-theme bm-mode' });
  const bomb = bombView();
  const lives = rangBombe(nm, bomb.el, { tv });
  const kicker = h('div', { class: 'kicker bm-kicker' });
  const grand = (px, part) => Math.round(Math.min(px, Math.max(40, innerHeight * part))); // télé : selon sa hauteur
  const prompt = promptLine(tv ? grand(130, 0.082) : 46);
  const word = wordLine(tv ? grand(96, 0.068) : 34);
  const sub = h('div', { class: 'sub bm-sub' });
  const next = h('div', { class: 'bm-next' });
  const fx = h('div', { class: 'bm-fx' });
  const input = tv ? null : h('input', {
    class: 'bm-input', type: 'text', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false',
    enterkeyhint: 'send', maxlength: '32', 'aria-label': 'Ton mot',
    oninput: onType, onkeydown: onKey, onfocus: () => { card.classList.add('focused'); toEnd(); }, onblur: () => card.classList.remove('focused'),
    onclick: toEnd,
  });
  const score = tv ? null : h('span', { class: 'bm-score' });
  const card = h('div', { class: 'bm-card' + (tv ? ' tv-bm-card' : '') },
    modeChip, score, kicker,
    prompt.el, h('div', { class: 'bm-wordwrap' }, word.el, fx), sub, next, input);
  const msg = h('div', { class: 'bm-msg', 'aria-live': 'polite' });
  const okBtn = tv ? null : h('button', { class: 'btn btn-primary bm-ok', type: 'button', onmousedown: keep, onclick: submitWord }, 'Valider');
  const hostSlot = h('div', { class: 'bm-host' });
  const used = h('div', { class: 'bm-used' });
  const game = h('div', { class: 'bm-game' }, lives.el, card, h('div', { class: 'bm-under' }, msg, okBtn), hostSlot, used);
  const endBox = h('div', { class: 'bm-end' });
  const root = h('div', { class: 'bm-root' + (tv ? ' tv-bm' : '') }, game, endBox);
  const el = tv ? root : monde(g.ici ? 'ici' : 'online', root);

  // ----- Saisie dans le gros cadre (joueur dont c'est le tour) -----
  function toEnd() { if (input) { const n = input.value.length; try { input.setSelectionRange(n, n); } catch { /* rien */ } } }
  function onType() {
    if (!v || !mine() || v.phase !== 'play') { if (v && v.phase !== 'play') input.value = ''; return; }
    if (v.pos !== 'in') input.value = input.value.replace(/^\s+/, '');
    toEnd();
    word.live(v.letters, input.value, v.pos, { hint: HINT });
    g.send({ type: 'typing', v: input.value });
  }
  function onKey(e) {
    if (e.key === 'Enter') { e.preventDefault(); submitWord(); return; }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') e.preventDefault();
  }
  function submitWord() {
    if (!mine()) return;
    if (v.phase !== 'play') return;
    if (!input.value.trim()) { input.focus(); return; }
    g.send({ type: 'word', v: input.value });
  }

  // ----- Bombe : mèche, tic-tac qui accélère -----
  function frame() {
    if (!alive) return;
    raf = requestAnimationFrame(frame);
    if (!v || ended) return;
    if (v.phase === 'play') {
      const left = Math.max(0, v.deadline - g.now());
      bomb.set(v.turnMs ? left / v.turnMs : 0, Math.ceil(left / 1000));
      card.classList.toggle('panic', left > 0 && left <= 3000);
      if (left <= nextTick && left > 0) {
        (tickN++ % 2 ? sfx.tock : sfx.tick)();
        if (mine() && left < 1600) buzz(12);
        const step = left > 3000 ? 1000 : left > 1500 ? 500 : 250;
        while (nextTick >= left) nextTick -= step;
      }
    } else if (v.phase === 'pick') {
      const t = card.querySelector('.bm-pick-time');
      if (t) { const sec = Math.ceil(Math.max(0, v.until - g.now()) / 1000); if (t.dataset.s !== String(sec)) { t.dataset.s = String(sec); setText(t, `⏱ ${sec} s`); } }
    }
    if (hideMsgAt && Date.now() > hideMsgAt) { hideMsgAt = 0; msg.replaceChildren(); msg.className = 'bm-msg'; }
  }
  raf = requestAnimationFrame(frame);

  // ----- Effets : mot tamponné, explosion -----
  function stamp(L) {
    prompt.set(L.letters);
    word.final(L.word, L.letters, L.pos, 'done');
    const long = L.nlen >= LONG_WORD;
    fx.replaceChildren(h('div', { class: 'bm-stamp' + (long ? ' long' : '') }, long ? `${L.nlen} lettres !` : 'Validé !'));
    sfx.thud();
    const joie = lives.perso(L.pid);
    if (joie) joie.sauter();
    if (L.pid === g.me && !tv) { sfx.ok(); buzz(30); } else setTimeout(() => sfx.ok(), 90);
  }
  function boom(L) {
    prompt.set(L.letters);
    word.final(L.typed || '', L.letters, L.pos, 'burnt');
    fx.replaceChildren(h('div', { class: 'bm-boom' }, h('div', { class: 'bm-burst' }), h('b', null, 'BOUM !')));
    bomb.state('boom');
    card.classList.remove('shake', 'panic'); void card.offsetWidth; card.classList.add('shake');
    sfx.boom();
    const rate = lives.perso(L.pid);
    if (rate) rate.triste();
    if (!tv && (L.pid === g.me || g.hotseat)) buzz(L.dead ? [300, 100, 300, 100, 500] : [200, 80, 200]);
  }

  function lastText(L) {
    if (!L) return null;
    if (L.kind === 'left') return h('div', { class: 'sub' }, `${g.nameOf(L.pid)} n'est pas là, on passe au suivant.`);
    if (L.kind !== 'fail') return null;
    const who = L.pid === g.me && !tv && !g.hotseat ? null : g.nameOf(L.pid);
    const drink = v.solo ? '' : L.dead ? ` et ${who ? 'prend' : 'prends'} ${sip(2)}` : ` et ${who ? 'prend' : 'prends'} ${sip(1)}`;
    return h('div', { class: 'bm-lost' },
      h('div', null, L.dead
        ? (v.solo ? '💀 Plus de vies !' : `💀 ${who ? who + ' est éliminé(e)' : 'Tu es éliminé(e)'}${drink} !`)
        : `${who ? who + ' perd' : 'Tu perds'} une vie${drink}.`),
      L.ex && L.ex.length ? h('div', { class: 'bm-ex' }, 'Il y avait : ', L.ex.map((w, i) => [i ? ', ' : '', h('b', null, w)])) : null,
      L.chainLen ? h('div', { class: 'small' }, `🔗 Chaîne de ${L.chainLen} mot${L.chainLen > 1 ? 's' : ''}`) : null);
  }

  function whoNext() {
    const N = g.nameOf(v.cur);
    const deN = /^[aeiouyhàâäéèêëîïôöûüœ]/i.test(N) ? `d'${N}` : `de ${N}`; // « Au tour d'Alice »
    if (tv) return `Au tour ${deN} !`;
    if (v.solo) return 'Prépare-toi…';
    if (g.hotseat) return `Passe le téléphone à ${N} !`;
    return mine() ? 'À toi !' : `Au tour ${deN}…`;
  }

  // ----- Entrée dans une nouvelle étape -----
  function enter() {
    card.dataset.phase = v.phase;
    card.classList.remove('typing', 'panic');
    hostSlot.replaceChildren();
    const L = v.last;
    const fxNew = L && L.id !== lastFxId;
    if (v.phase === 'loading') {
      setText(kicker, '⏳ Chargement du dictionnaire…');
      prompt.set(''); word.clear(); sub.replaceChildren(); next.replaceChildren(); fx.replaceChildren();
      bomb.state('idle');
      return;
    }
    if (v.phase === 'play') {
      fx.replaceChildren();
      next.replaceChildren();
      word.clear();
      setText(kicker, kickerText(v));
      prompt.set(v.letters, { drop: true });
      const lastWord = v.chain[v.chain.length - 1];
      setText(sub, lastWord ? `après « ${lastWord} »` : `Au moins ${v.minLen} lettres · accents facultatifs`);
      bomb.state('live');
      nextTick = 5000;
      if (input && mine()) input.value = '';
      word.live(v.letters, mine() ? '' : v.typing, v.pos, { hint: mine() ? HINT : '' });
      for (let i = 0; i < v.letters.length; i++) setTimeout(() => sfx.clack(0.6), 220 + i * 90);
      sfx.go();
      if (mine()) {
        card.classList.add('typing');
        input.focus();
        buzz([30, 30, 60]);
      }
      return;
    }
    // Compte à rebours entre deux joueurs, ou choix de la lettre (chaîne).
    bomb.state(L && L.kind === 'fail' && fxNew ? 'boom' : 'idle');
    if (L && fxNew && L.kind === 'ok') stamp(L);
    else if (L && fxNew && L.kind === 'fail') boom(L);
    else if (!L || fxNew) { prompt.set(''); word.clear(); fx.replaceChildren(); }
    if (!(L && L.kind === 'fail' && fxNew)) bomb.set(1, '');
    if (L) lastFxId = L.id;
    const okLine = L && L.kind === 'ok' ? (v.solo || g.hotseat ? 'Bien joué !' : `${nm(L.pid)} · +1 mot`) : null;
    setText(kicker, L && L.kind === 'fail' ? '⏰ Temps écoulé !' : okLine || (v.phase === 'pick' ? '🔗 Nouvelle chaîne' : 'C\'est parti !'));
    sub.replaceChildren(lastText(L), L && L.reduced ? h('div', { class: 'small' }, L.reduced) : null);
    if (v.phase === 'count') {
      const lvUp = !!v.levelup && String(v.levelup) !== card.dataset.lv;
      next.replaceChildren(
        h('div', { class: 'bm-who' + (mine() ? ' me' : '') }, whoNext()),
        v.chainMode && v.letters ? h('div', { class: 'bm-nextl' }, 'Prochain mot : commence par ', miniTiles(v.letters)) : null,
        v.mix ? h('div', { class: 'bm-nextl bm-nextpos' }, '🔀 Prochain mot : ', h('b', null, NEXT_POS[v.pos] || '')) : null,
        lvUp ? h('div', { class: 'bm-levelup' }, v.mix ? '⬆️ Ça se corse : une lettre de plus !' : `⬆️ Ça se corse : ${v.len} lettres maintenant !`) : null,
        h('div', { class: 'bm-gapbar' }, h('i', { style: { animationDuration: Math.max(300, v.gapMs) + 'ms' } })));
      if (lvUp) { card.dataset.lv = String(v.levelup); setTimeout(() => sfx.fanfare(), 350); }
      if (input) { if (mine() || g.hotseat) input.value = ''; else input.blur(); }
    } else if (v.phase === 'pick') {
      const me = mine();
      next.replaceChildren(
        h('div', { class: 'bm-who' + (me ? ' me' : '') }, me ? (g.hotseat ? `${g.nameOf(v.cur)}, choisis la première lettre` : 'Choisis la première lettre') : `${g.nameOf(v.cur)} choisit la première lettre…`),
        me ? h('div', { class: 'bm-pick' },
          ALPHABET.map((c) => h('button', { class: 'bm-t' + (RARE_START.has(c) ? ' rare' : ''), onclick: () => pickLetter(c) }, c)),
          h('button', { class: 'bm-t rnd', 'aria-label': 'Lettre au hasard', onclick: () => pickLetter(ALPHABET[Math.floor(Math.random() * 26)]) }, '🎲')) : null,
        h('div', { class: 'small bm-pick-time' }, ''));
      if (input && !me && !g.hotseat) input.blur();
    }
  }
  function pickLetter(c) {
    if (!mine() || v.phase !== 'pick') return;
    input.value = '';
    input.focus(); // dans le geste de l'utilisateur : ouvre le clavier
    sfx.clack();
    g.send({ type: 'pick', c });
  }

  function renderEnd() {
    if (ended) return;
    ended = true;
    if (input) input.blur();
    game.hidden = true;
    const ranked = rankPids(v);
    const longest = Object.entries(v.best).sort((a, b) => normWord(b[1]).length - normWord(a[1]).length)[0];
    const extras = h('div', { class: 'scoreboard bm-extras' },
      longest ? h('div', { class: 'score-row' }, h('span', { class: 'n' }, '📏 Mot le plus long'), h('b', null, `${longest[1]}${v.solo ? '' : ' · ' + g.nameOf(longest[0])}`)) : null,
      v.chainMode ? h('div', { class: 'score-row' }, h('span', { class: 'n' }, '🔗 Plus longue chaîne'),
        h('b', null, `${v.bestChain} mot${v.bestChain > 1 ? 's' : ''}${v.record ? ` (record : ${Math.max(v.record, v.bestChain)})` : ''}`)) : null);
    let show;
    if (v.solo) {
      const n = v.words[v.order[0]] || 0;
      show = [h('div', { class: 'center' }, h('div', { class: 'hero-emo' }, '🏁'), h(tv ? 'h1' : 'h2', null, 'Fin de la partie !'),
        h('p', null, 'Tu as trouvé ', h('b', null, `${n} mot${n > 1 ? 's' : ''}`), '.'))];
      sfx.end();
    } else {
      const list = ranked.map((pid, i) => ({ name: g.nameOf(pid), score: v.words[pid] || 0, me: !tv && !g.hotseat && pid === g.me, rank: i + 1,
        perso: g.hotseat ? undefined : (room == null ? void 0 : ((o) => (o == null ? void 0 : o.perso))(room.players.find((p) => p.pid === pid))) }));
      const title = v.winner ? (!tv && !g.hotseat && v.winner === g.me ? 'Tu as gagné !' : `${g.nameOf(v.winner)} gagne !`) : 'Fin de la partie !';
      show = tv
        ? [h('div', { class: 'tv-end' }, h('h1', null, '🏆 ' + title), h('div', { class: 'tv-podium' }, podium(list)))]
        : [h('div', { class: 'center' }, h('h2', null, title)), podium(list)];
      show.push(h('p', { class: 'muted small center' }, 'Le dernier en vie gagne. Sous chaque nom : les mots trouvés.'));
    }
    endBox.replaceChildren(...show, extras, tv || !g.hostBar ? null : g.hostBar());
  }

  return {
    el,
    update(r, view) {
      room = r;
      v = view;
      if (v.phase === 'end') { renderEnd(); lastKey = null; return; }
      if (!tv && el.dataset.m !== 'ici') el.dataset.m = modeDe(r);
      if (ended) { ended = false; game.hidden = false; endBox.replaceChildren(); lastFxId = null; card.dataset.lv = ''; }
      const key = `${v.gid}:${v.phase}:${v.cur}:${v.n}`;
      if (score) { score.hidden = !!g.hotseat || v.solo === false && !v.order.includes(g.me); setText(score, `${v.words[g.me] || 0} mot${(v.words[g.me] || 0) > 1 ? 's' : ''}`); }
      setText(modeChip, v.chainMode ? `🔗 ${v.chain.length} mot${v.chain.length > 1 ? 's' : ''}` : v.theme ? `${v.theme.emoji} ${v.theme.name}`
        : v.themed ? '🎯 Thème' : `🔤 ${v.len} lettre${v.len > 1 ? 's' : ''}`);
      if (key !== lastKey) enter();
      lastKey = key;
      lives.update(v, r); // après enter() : la bombe qui vient d'exploser ne saute pas, elle reparaît chez le suivant

      if (v.phase === 'play') {
        // Le joueur voit ce qu'il tape tout de suite ; les autres (et la télé) le voient arriver lettre par lettre.
        if (!mine()) {
          const before = word.el.querySelectorAll('.bm-c').length;
          word.live(v.letters, v.typing, v.pos);
          const after = word.el.querySelectorAll('.bm-c').length;
          if (after > before) sfx.clack(tv ? 0.35 : 0.2);
        }
        // Mot refusé : message, mèche raccourcie, le mot tremble.
        if (v.msg && v.msg.n !== lastMsgN && v.msg.turn === `${v.cur}:${v.letters}:${v.n}`) {
          sfx.bad();
          if (mine()) buzz([60, 40, 60]);
          bomb.malus();
          word.el.classList.remove('nope'); void word.el.offsetWidth; word.el.classList.add('nope');
          msg.className = 'bm-msg bad';
          msg.replaceChildren(h('span', null, (mine() ? '' : g.nameOf(v.cur) + ' : ') + v.msg.text));
          hideMsgAt = Date.now() + 4000;
        }
        hostSlot.replaceChildren(!tv && g.isHost && v.refused
          ? h('button', { class: 'btn btn-soft btn-block', onmousedown: keep, onclick: () => g.send({ type: 'accept' }) },
            g.hotseat || v.solo ? `👍 Le groupe accepte « ${v.refused} »` : `👍 Accepter « ${v.refused} » (chef)`)
          : null);
      } else if (v.phase !== 'loading') { msg.replaceChildren(); msg.className = 'bm-msg'; hideMsgAt = 0; }
      if (v.msg) lastMsgN = v.msg.n;
      if (okBtn) okBtn.hidden = !(mine() && v.phase === 'play');

      const uk = (v.chainMode ? v.chain.map((w) => w) : v.played.map((x) => x.w)).join('|');
      if (uk !== usedShown) usedShown = uk, used.replaceChildren(...(v.chainMode
        ? (v.chain.length ? [h('div', { class: 'bm-chain' }, v.chain.map((w, i) => [i ? h('span', { class: 'arr' }, '→') : null, h('span', { class: 'chip' }, w)]))] : [])
        : (v.played.length ? [h('p', { class: 'muted small' }, 'Déjà joués :'), h('div', { class: 'chips' }, v.played.slice(tv ? -12 : -24).reverse().map((x) => h('span', { class: 'chip' }, x.w)))] : [])));
    },
    destroy() { alive = false; cancelAnimationFrame(raf); lives.destroy(); },
  };
}

export default bonmot;
