// « Je dessine, tu devines » en ligne.
import { h, pick, norm, levenshtein, seg, toggleRow, setText } from '../ui.js';
import { drawNew, TV_PID, tvTimer, tvEnd, ranking, cote } from './kit.js';
import { monde, modeDe, figures, barreTemps } from '../partie.js';
import { createBoard, createTools, applyToLog, validOp } from '../canvas.js';
import { podium } from '../common.js';
import { sfx, buzz } from '../sfx.js';
import { icon } from '../icons.js';
import WORDS from '../data/dessin.js';

const CHOOSE_MS = 15000;
const REVEAL_MS = 6500;
const LETTER = /[a-zà-öø-ÿœæ0-9]/i;

const player = (room, pid) => room.players.find((p) => p.pid === pid);

function wordPool(diff) {
  if (diff === 'mix') return [...WORDS.facile, ...WORDS.moyen, ...WORDS.difficile];
  return WORDS[diff] || WORDS.facile;
}

function pushMsg(s, m) {
  m.id = ++s.msgId;
  s.chat.push(m);
  if (s.chat.length > 80) s.chat.splice(0, s.chat.length - 80);
}

function drawChoices(s) {
  // 3 mots tirés sans répétition d'une partie à l'autre (mémorisés chez l'hôte).
  const out = [];
  for (let k = 0; out.length < 3 && k < 30; k++) {
    const w = drawNew(s, 'on:dessin:' + s.st.diff, () => wordPool(s.st.diff));
    if (!out.includes(w) && !s.used.has(w)) out.push(w);
  }
  return out;
}

function letterIdx(word) {
  const out = [];
  for (let i = 0; i < word.length; i++) if (LETTER.test(word[i])) out.push(i);
  return out;
}

function mask(word, hints) {
  const parts = [];
  for (let i = 0; i < word.length; i++) {
    const c = word[i];
    if (c === ' ') parts.push(' ');
    else if (!LETTER.test(c)) parts.push(c);
    else parts.push(hints.includes(i) ? c.toUpperCase() : '_');
  }
  return parts.join(' ');
}

function nextTurn(room, s, api) {
  for (;;) {
    if (!s.queue.length) {
      s.round++;
      if (s.round > s.st.rounds) { s.phase = 'end'; s.drawer = null; s.word = ''; return; }
      s.queue = room.players.filter((p) => p.on).map((p) => p.pid);
      if (!s.queue.length) { s.phase = 'end'; return; }
    }
    const pid = s.queue.shift();
    const p = player(room, pid);
    if (p && p.on) { s.drawer = pid; break; }
  }
  s.phase = 'choose';
  s.choices = drawChoices(s);
  s.word = '';
  s.found = {};
  s.hints = [];
  s.summary = null;
  s.deadline = Date.now() + CHOOSE_MS;
  s.log = [];
  s.points = 0;
  api.relay({ k: 'c' });
}

function startDraw(room, s, word) {
  s.word = word;
  s.used.add(word);
  s.phase = 'draw';
  s.start = Date.now();
  s.deadline = s.start + s.st.time * 1000;
  pushMsg(s, { kind: 'sys', text: `✏️ ${((o) => (o == null ? void 0 : o.name))(player(room, s.drawer)) || '?'} dessine !` });
}

function endTurn(room, s, reason) {
  const finders = Object.keys(s.found).length;
  const d = player(room, s.drawer);
  const dp = finders ? Math.min(300, 40 + 50 * finders) : 0;
  if (d) d.score += dp;
  s.summary = { word: s.word, drawer: s.drawer, drawerPts: dp, found: { ...s.found }, reason: reason || null };
  s.phase = 'reveal';
  s.deadline = Date.now() + REVEAL_MS;
  if (s.word) pushMsg(s, { kind: 'sys', text: `Le mot était : ${s.word}` });
}

/** Le mot à trouver : une case par lettre, celles des indices déjà écrites (« _ _ A _ » de mask : un caractère sur deux). */
function cases(m) {
  const mots = [h('span', { class: 'pi-cases-mot' })];
  for (let i = 0; i < m.length; i += 2) {
    if (m[i] === ' ') mots.push(h('span', { class: 'pi-cases-mot' }));
    else mots[mots.length - 1].append(h('i', { class: m[i] === '_' ? '' : /[^\p{L}\p{N}]/u.test(m[i]) ? 'signe' : 'la' }, m[i] === '_' ? '' : m[i]));
  }
  const n = m.replace(/ /g, '').length;
  return h('span', { class: 'word-mask', role: 'img', 'aria-label': `Mot de ${n} lettres : ${m.replace(/_/g, 'tiret')}`, style: { '--n': Math.max(...mots.map((x) => x.childElementCount)) } }, ...mots);
}

/** Les propositions, en bulles : chacune est gardée, seules les nouvelles arrivent. `tetes` : la tête de l'auteur à côté (télé). */
function bulles({ tetes = false, max = 40 } = {}) {
  const figs = figures({ tete: true });
  const el = h('div', { class: 'chat pi-bulles', 'aria-live': 'polite' });
  const la = new Map();
  return {
    el,
    set(room, chat) {
      const bas = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
      const liste = chat.slice(-max), ids = new Set(liste.map((m) => m.id));
      for (const [id, e] of la) if (!ids.has(id)) { e.remove(); la.delete(id); }
      for (const m of liste) {
        if (la.has(m.id)) continue;
        const e = h('div', { class: 'm' + ({ sys: ' sys', found: ' found', close: ' close' }[m.kind] || '') + (m.only ? ' priv' : '') },
          m.kind === 'msg' ? [h('b', null, m.name + ' : '), m.text] : m.text);
        la.set(m.id, e);
        el.append(e);
      }
      if (bas || chat.length < 6) el.scrollTop = el.scrollHeight;
      if (tetes) { // un visage par joueur : devant sa dernière bulle
        const der = new Map();
        for (const m of liste) if (m.pid) der.set(m.pid, m.id);
        for (const [pid, id] of der) { const p = player(room, pid); if (p) { const f = figs.fig(p); if (f.parentNode !== la.get(id)) la.get(id).prepend(f); } }
      }
    },
    destroy: figs.destroy,
  };
}

/** Les joueurs, leur tête et leurs points : celui qui dessine a un crayon, ceux qui ont trouvé se relèvent. */
function rangJoueurs(me) {
  const figs = figures({ tete: true });
  const el = h('div', { class: 'pi-rang' });
  const la = new Map();
  let tour = null;
  return {
    el,
    set(room, v) {
      const neuf = tour !== v.round + ':' + v.drawer;
      tour = v.round + ':' + v.drawer;
      for (const [pid, c] of la) if (!player(room, pid)) { c.el.remove(); la.delete(pid); }
      const rang = room.players.slice().sort((a, b) => b.score - a.score);
      for (const p of room.players) {
        let c = la.get(p.pid);
        const nouveau = !c;
        if (!c) {
          c = { nom: h('b'), pts: h('small'), marque: h('i', { class: 'pi-marque' }), dit: null };
          c.el = h('span', { class: 'pi-j', 'data-pid': p.pid }, figs.fig(p), c.marque, c.nom, c.pts);
          la.set(p.pid, c); el.append(c.el);
        } else figs.fig(p);
        const trouve = v.found[p.pid] != null, dessine = p.pid === v.drawer;
        const gain = v.summary ? (dessine ? v.summary.drawerPts : v.summary.found[p.pid]) : 0;
        c.el.className = 'pi-j' + (p.pid === me ? ' me' : '') + (dessine ? ' dessine' : '') + (trouve ? ' ok' : '') + (p.on ? '' : ' off') + (gain ? ' gain' : '');
        if (c.nom.textContent !== p.name) c.nom.textContent = p.name;
        const pts = gain ? `+${gain}` : String(p.score);
        if (c.pts.textContent !== pts) c.pts.textContent = pts;
        const dit = dessine ? 'pencil-simple' : trouve ? 'ok' : '';
        if (dit !== c.dit) { c.dit = dit; c.marque.replaceChildren(...(dit === 'ok' ? [document.createTextNode('✓')] : dit ? [icon(dit)] : [])); if (trouve && !nouveau) figs.perso(p.pid).sauter(); }
        if (neuf || nouveau) c.el.style.order = rang.indexOf(p); // classement d'avant le tour : personne ne change de place pendant qu'on joue
      }
    },
    destroy: figs.destroy,
  };
}

/** Le personnage de celui qui dessine, debout ; un nouveau à chaque tour. */
function vedette() {
  let figs = null, cle = null;
  const el = h('span', { class: 'pi-vedette' });
  return {
    el,
    set(room, pid, k) {
      const p = player(room, pid);
      if (cle === k || !p) return;
      cle = k;
      if (figs) figs.destroy();
      figs = figures();
      el.replaceChildren(figs.fig(p));
    },
    saute() { const p = figs && el.firstChild && figs.perso(cle.split(':')[1]); if (p) p.sauter(); },
    destroy() { if (figs) figs.destroy(); },
  };
}

/** Ce qui s'est passé pendant le tour. */
function bilan(sm, nameOf) {
  const n = Object.keys(sm.found);
  if (sm.reason === 'left') return 'Le dessinateur n\'est pas là…';
  return !n.length ? 'Personne n\'a trouvé !' : n.length === 1 ? `${nameOf(n[0]) === 'Toi' ? 'Tu as' : nameOf(n[0]) + ' a'} trouvé !` : `${n.length} joueurs ont trouvé !`;
}

export default {
  id: 'dessin',
  name: 'Pictionary',
  short: 'Dessin et devinettes',
  emoji: '🎨',
  minPlayers: 2,
  neuf: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf)
  defaults: { rounds: 2, time: 80, diff: 'mix', hints: true },

  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('label', { class: 'field' }, 'Nombre de manches (chacun dessine une fois par manche)',
        seg([1, 2, 3, 4].map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v }))),
      h('label', { class: 'field' }, 'Temps pour dessiner',
        seg([45, 60, 80, 100, 120].map((n) => ({ value: n, label: n + 's' })), st.time, (v) => set({ time: v }))),
      h('label', { class: 'field' }, 'Difficulté des mots',
        seg([{ value: 'facile', label: 'Facile' }, { value: 'moyen', label: 'Moyen' }, { value: 'difficile', label: 'Difficile' }, { value: 'mix', label: 'Mélange' }], st.diff, (v) => set({ diff: v }))),
      toggleRow('💡 Indices', 'Des lettres se dévoilent au fil du temps.', st.hints, (v) => set({ hints: v })));
  },

  init(room, st, api) {
    const s = { st, round: 0, queue: [], phase: 'choose', drawer: null, word: '', choices: [], deadline: 0, start: 0, found: {}, chat: [], hints: [], log: [], used: new Set(), msgId: 0, summary: null, points: 0 };
    pushMsg(s, { kind: 'sys', text: 'La partie commence ! 🎨' });
    nextTurn(room, s, api);
    return s;
  },

  action(room, s, pid, a, api) {
    const p = player(room, pid);
    if (!p) return false;
    switch (a.type) {
      case 'choose':
        if (pid === s.drawer && s.phase === 'choose' && Number.isInteger(a.i) && s.choices[a.i]) { startDraw(room, s, s.choices[a.i]); return true; }
        return false;
      case 'op': {
        if (pid !== s.drawer || s.phase !== 'draw' || !validOp(a.op)) return false;
        const op = a.op;
        if ((op.k === 's' || op.k === 'a') && s.points > 80000) return false;
        if (op.k === 'c') s.points = 0;
        if (op.p) s.points += op.p.length;
        applyToLog(s.log, op);
        api.relay(op, pid);
        return false;
      }
      case 'skip':
        if (pid !== room.host) return false;
        if (s.phase === 'choose') { nextTurn(room, s, api); return true; }
        if (s.phase === 'draw') { endTurn(room, s, 'skip'); return true; }
        return false;
      case 'guess': {
        const text = String(a.text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
        if (!text) return false;
        if (s.phase === 'draw' && pid !== s.drawer && s.found[pid] == null) {
          const g = norm(text), w = norm(s.word);
          if (g === w || g.replace(/ /g, '') === w.replace(/ /g, '')) {
            const frac = Math.max(0, (s.deadline - Date.now()) / (s.st.time * 1000));
            const first = Object.keys(s.found).length === 0;
            const pts = Math.round(60 + 240 * frac) + (first ? 40 : 0);
            s.found[pid] = pts;
            p.score += pts;
            pushMsg(s, { kind: 'found', pid, text: `🎉 ${p.name} a trouvé ! (+${pts})` });
            const guessers = room.players.filter((x) => x.on && x.pid !== s.drawer);
            if (guessers.every((x) => s.found[x.pid] != null)) endTurn(room, s);
            return true;
          }
          if (w.length >= 4 && levenshtein(g, w) <= (w.length > 7 ? 2 : 1)) {
            pushMsg(s, { kind: 'close', to: pid, text: `« ${text} » : tu chauffes ! 🔥` });
            return true;
          }
          pushMsg(s, { kind: 'msg', pid, name: p.name, text });
          return true;
        }
        const restricted = s.phase === 'draw' && (pid === s.drawer || s.found[pid] != null);
        pushMsg(s, { kind: 'msg', pid, name: p.name, text, only: restricted ? [s.drawer, ...Object.keys(s.found)] : null });
        return true;
      }
      default:
        return false;
    }
  },

  tick(room, s, api) {
    const now = Date.now();
    if (s.phase === 'choose') {
      const d = player(room, s.drawer);
      if (!d || !d.on) { pushMsg(s, { kind: 'sys', text: 'Le dessinateur n\'est pas là, on passe au suivant.' }); nextTurn(room, s, api); return true; }
      if (now >= s.deadline) { startDraw(room, s, pick(s.choices)); return true; }
    } else if (s.phase === 'draw') {
      const d = player(room, s.drawer);
      if (!d || !d.on) { endTurn(room, s, 'left'); return true; }
      const guessers = room.players.filter((x) => x.on && x.pid !== s.drawer);
      if (!guessers.length || (Object.keys(s.found).length && guessers.every((x) => s.found[x.pid] != null))) { endTurn(room, s); return true; }
      if (s.st.hints) {
        const idx = letterIdx(s.word);
        const maxHints = Math.min(3, Math.floor(idx.length / 3));
        const total = s.st.time * 1000;
        const target = Math.min(maxHints, Math.floor(((now - s.start) / total) * (maxHints + 1)));
        if (s.hints.length < target) {
          const free = idx.filter((i) => !s.hints.includes(i));
          if (free.length > 1) { s.hints.push(pick(free)); return true; }
        }
      }
      if (now >= s.deadline) { endTurn(room, s); return true; }
    } else if (s.phase === 'reveal' && now >= s.deadline) {
      nextTurn(room, s, api);
      return true;
    }
    return false;
  },

  onSync(room, s, pid, api) {
    api.sendTo(pid, { t: 'draw', op: { k: 'full', log: s.log } });
  },

  // Écran télé : le dessin se trace en direct en grand, le mot masqué, les propositions et le classement.
  tvRelay: true, // les traits du dessin sont publics : la télé les reçoit (pas ceux du Téléphone dessiné)
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const board = createBoard({ editable: false });
    const debout = vedette();
    const mot = h('div', { class: 'reveal-word' });
    const etiquette = h('div', { class: 'pi-mot-la', hidden: true }, h('small', null, 'Le mot était'), mot);
    const attente = h('div', { class: 'pi-attente' });
    board.el.append(attente, etiquette);
    const word = h('div', { class: 'tv-word' });
    const tm = tvTimer(g);
    const manche = h('span', { class: 'pill' });
    const bar = h('div', { class: 'tv-bar pi-tv-bar' }, manche, word, tm.el);
    const chat = bulles({ tetes: true, max: 9 });
    const qui = h('b');
    const play = h('div', { class: 'tv-draw pi-tv' }, board.el, h('div', { class: 'pi-tv-cote' }, h('div', { class: 'pi-tv-qui' }, debout.el, h('div', null, qui, h('span', null, 'est au crayon'))), chat.el));
    const endWrap = h('div', { class: 'tv-generic hidden' });
    root.append(bar, play, endWrap);
    let lastKey = null, lastMsg = 0, motCle = null;
    return {
      update(room, v) {
        const fini = v.phase === 'end';
        for (const e of [bar, play]) e.classList.toggle('hidden', fini);
        endWrap.classList.toggle('hidden', !fini);
        if (fini) {
          tm.set(0);
          if (lastKey !== 'end') { endWrap.replaceChildren(...tvEnd(room)); }
          lastKey = 'end';
          return;
        }
        const key = v.round + ':' + v.drawer + ':' + v.phase;
        setText(manche, `Manche ${v.round}/${v.rounds}`);
        setText(qui, g.nameOf(v.drawer));
        debout.set(room, v.drawer, v.round + ':' + v.drawer);
        tm.set(v.phase === 'draw' || v.phase === 'choose' ? v.deadline : 0);
        const dit = v.phase === 'draw' ? v.mask || '' : v.phase === 'reveal' && v.summary ? bilan(v.summary, g.nameOf) : 'Un mot, vite !';
        if (dit !== motCle) { motCle = dit; word.replaceChildren(v.phase === 'draw' && v.mask ? cases(v.mask) : h('span', null, dit)); }
        attente.hidden = v.phase !== 'choose';
        if (v.phase === 'choose' && key !== lastKey) attente.replaceChildren(h('h3', null, `${g.nameOf(v.drawer)} choisit un mot…`), h('p', null, 'Devinez sur vos téléphones dès que le dessin commence\u00a0!'));
        etiquette.hidden = !(v.phase === 'reveal' && v.summary && v.summary.word);
        if (!etiquette.hidden) setText(mot, v.summary.word);
        chat.set(room, v.chat);
        for (const m of v.chat) if (m.id > lastMsg && lastMsg && m.kind === 'found') sfx.ok();
        lastMsg = v.chat.length ? v.chat[v.chat.length - 1].id : lastMsg || 0.5;
        if (key !== lastKey && v.phase === 'reveal') { sfx.end(); if (Object.keys(v.summary.found).length) debout.saute(); }
        if (key !== lastKey && v.phase === 'draw') sfx.go();
        lastKey = key;
      },
      onDraw(op) { board.apply(op); },
      destroy() { tm.stop(); chat.destroy(); debout.destroy(); },
    };
  },

  view(room, s, pid) {
    const isDrawer = pid === s.drawer;
    const knows = isDrawer || s.found[pid] != null || s.phase === 'reveal' || s.phase === 'end';
    return {
      phase: s.phase,
      round: s.round,
      rounds: s.st.rounds,
      time: s.st.time,
      drawer: s.drawer,
      deadline: s.deadline,
      choices: isDrawer && s.phase === 'choose' ? s.choices : null,
      word: knows && s.phase !== 'choose' ? s.word : null,
      mask: s.phase === 'draw' && !knows ? mask(s.word, s.hints) : null,
      found: s.found,
      chat: s.chat.filter((m) => (m.to ? m.to === pid : (!m.only || m.only.includes(pid)))).slice(-40),
      summary: s.phase === 'reveal' ? s.summary : null,
    };
  },

  // Téléphone : le mot en haut, la feuille, puis tout de suite dessous la réponse (elle reste collée au dessin quand le clavier
  // s'ouvre) ou les crayons, les joueurs et leurs propositions.
  mount(root, g) {
    const board = createBoard({ editable: false, onOp: (op) => g.send({ type: 'op', op }) });
    const toolsWrap = h('div', { class: 'hidden' }, createTools(board));
    const manche = h('span', { class: 'pill' });
    const temps = barreTemps(g);
    temps.el.prepend(manche);
    const wordEl = h('div', { class: 'word-banner' });
    const joueurs = rangJoueurs(g.me);
    const debout = vedette();
    const choix = h('div', { class: 'pi-choix' });
    const attente = h('div', { class: 'pi-attente' }, debout.el, choix);
    const mot = h('div', { class: 'reveal-word' });
    const etiquette = h('div', { class: 'pi-mot-la', hidden: true }, h('small', null, 'Le mot était'), mot);
    board.el.append(attente, etiquette);
    const chat = bulles();
    const input = h('input', { class: 'input', placeholder: 'Ta réponse…', maxlength: '60', enterkeyhint: 'send', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false' });
    const form = h('form', {
      class: 'chat-form',
      onsubmit: (e) => {
        e.preventDefault();
        const t = input.value.trim();
        if (!t) return;
        g.send({ type: 'guess', text: t });
        input.value = '';
      },
    }, input, h('button', { class: 'btn btn-primary', type: 'submit', 'aria-label': 'Envoyer' }, '➤'));
    const hostSkip = h('button', { class: 'btn btn-ghost btn-sm hidden', onclick: () => g.send({ type: 'skip' }) }, '⏭ Passer ce tour');
    const playWrap = h('div', { class: 'col pi' }, temps.el, wordEl,
      cote([board.el], [toolsWrap, form, joueurs.el, chat.el, hostSkip]).el); // écran large : la feuille à gauche
    const endWrap = h('div', { class: 'col hidden' });
    const el = monde('online', playWrap, endWrap);
    root.append(el);

    let v = null;
    let lastTurnKey = null;
    let lastMsgId = 0;
    let lastTick = null;
    let motCle = null;

    const iv = setInterval(() => {
      if (!v || v.phase !== 'draw') return;
      const sec = Math.ceil(Math.max(0, v.deadline - g.now()) / 1000);
      if (sec <= 5 && sec > 0 && sec !== lastTick) { lastTick = sec; sfx.tick(); }
    }, 200);

    function sonsChat() {
      for (const m of v.chat) {
        if (m.id > lastMsgId && lastMsgId) {
          if (m.kind === 'found') { if (m.pid === g.me) { sfx.fanfare(); buzz([40, 30, 80]); } else sfx.ok(); }
          if (m.kind === 'close') { sfx.pop(); buzz(20); }
        }
      }
      lastMsgId = v.chat.length ? v.chat[v.chat.length - 1].id : lastMsgId || 0.5;
    }

    /** La ligne du mot : refaite seulement quand elle change. */
    function ligneMot(isDrawer) {
      const drawing = v.phase === 'draw';
      const [cls, txt] = drawing && isDrawer ? ['', `Dessine : ${v.word}`]
        : drawing && v.word ? ['ok', `Trouvé : ${v.word}`]
          : drawing ? ['cases', v.mask || '']
            : v.phase === 'choose' ? ['', isDrawer ? 'À toi de dessiner !' : 'Prépare-toi à deviner !']
              : ['', v.summary ? bilan(v.summary, g.nameOf) : ''];
      if (motCle === cls + txt) return;
      motCle = cls + txt;
      wordEl.classList.toggle('ok', cls === 'ok');
      wordEl.replaceChildren(cls === 'cases' ? cases(txt) : h('span', null, txt));
    }

    return {
      update(room, view) {
        v = view;
        el.dataset.m = modeDe(room);
        const isDrawer = v.drawer === g.me;
        const drawing = v.phase === 'draw';
        const turnKey = v.round + ':' + v.drawer + ':' + v.phase;

        playWrap.classList.toggle('hidden', v.phase === 'end');
        endWrap.classList.toggle('hidden', v.phase !== 'end');
        if (v.phase === 'end') {
          temps.set(0);
          endWrap.replaceChildren(h('div', { class: 'center' }, h('h2', null, 'Fin de la partie !')), podium(ranking(room, g)), g.hostBar());
          return;
        }

        setText(manche, `${v.round}/${v.rounds}`);
        temps.set(v.phase === 'reveal' ? 0 : v.deadline, drawing ? v.time * 1000 : CHOOSE_MS);
        board.setEditable(isDrawer && drawing);
        toolsWrap.classList.toggle('hidden', !(isDrawer && drawing));
        form.classList.toggle('hidden', isDrawer && drawing);
        hostSkip.classList.toggle('hidden', !(g.isHost && (drawing || v.phase === 'choose')));
        ligneMot(isDrawer);

        debout.set(room, v.drawer, v.round + ':' + v.drawer);
        attente.hidden = v.phase !== 'choose';
        if (v.phase === 'choose' && turnKey !== lastTurnKey) {
          choix.replaceChildren(...(isDrawer && v.choices
            ? [h('h3', null, 'Choisis ton mot'), h('div', { class: 'choices' }, v.choices.map((w, i) => h('button', { class: 'btn', onclick: () => { g.send({ type: 'choose', i }); sfx.pop(); } }, w)))]
            : [h('h3', null, `${g.nameOf(v.drawer)} choisit un mot…`)]));
        }
        etiquette.hidden = !(v.phase === 'reveal' && v.summary && v.summary.word);
        if (!etiquette.hidden) setText(mot, v.summary.word);

        if (turnKey !== lastTurnKey) {
          if (v.phase === 'choose' && isDrawer) { sfx.go(); buzz([60, 40, 60]); }
          if (v.phase === 'reveal') sfx.end();
          if (drawing && !isDrawer) setTimeout(() => { if (document.activeElement !== input && window.innerWidth > 700) input.focus(); }, 50);
          lastTick = null;
        }
        lastTurnKey = turnKey;

        joueurs.set(room, v);
        chat.set(room, v.chat);
        sonsChat();
      },
      onDraw(op) { board.apply(op); },
      destroy() { clearInterval(iv); temps.stop(); joueurs.destroy(); chat.destroy(); debout.destroy(); },
    };
  },
};
