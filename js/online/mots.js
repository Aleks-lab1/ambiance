// Jeux en ligne de lettres et de plateau : Petit bac, Mot mystère (course), Le Pendu, Morpion & 4 en ligne.
import { h, uid, shuffle, seg, pick, norm, toast, setText } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { sip } from '../store.js';
import { activePids, addScore, oups, playerOf, nextOn, timerPill, endScreen, actBtn, TV_PID, tvSay, tvStage, tvTimer, cote } from './kit.js';
import { softNorm } from '../race-core.js';
import { loadDico, normWord } from '../bonmot-core.js';
import { score as mmScore } from '../games/motmystere.js';
import { win3, win4, drop, W } from '../games/morpion.js';
import { c4View, tttView } from '../morpion-vue.js';
import { monde, modeDe, de, figures, rangTetes, suspects, barreTemps, remplir } from '../partie.js';
import { scene } from '../defi-vue.js';
import { KEYS as PENDU_KEYS, MAX as PENDU_MAX, casesDuMot, feuillePendu, clavier, clavierPhysique, choixMot, ecranPendu, scenePendu, tuileLettre, feuilleBac, listeBac, correctionBac, encoreCases, dire } from '../lettres-vue.js';
import PB from '../data/petitbac.js';

const name = (g, pid) => (pid === g.me ? 'Toi' : g.nameOf(pid));
const roundsSeg = (st, set, vals = [3, 5]) => h('label', { class: 'field' }, 'Nombre de manches', seg(vals.map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v })));

// =====================================================================
// PETIT BAC
// =====================================================================
const EASY = 'ABCDEFGHIJLMNOPRSTV';
const pbKey = (t) => { const k = softNorm(t).replace(/ /g, ''); return k.length > 3 ? k.replace(/[sx]$/, '') : k; };

export const petitbacOnline = {
  id: 'petitbac', name: 'Petit bac', short: 'Une lettre, des catégories, chacun écrit', emoji: '🔤', minPlayers: 2, neuf: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf)
  defaults: { count: 6, time: 120, rounds: 3 },
  settingsForm(st, set) {
    return h('div', { class: 'col' },
      h('label', { class: 'field' }, 'Catégories', seg([4, 5, 6, 8].map((n) => ({ value: n, label: String(n) })), st.count, (v) => set({ count: v }))),
      h('label', { class: 'field' }, 'Chrono', seg([60, 90, 120, 180].map((n) => ({ value: n, label: n < 120 ? n + ' s' : n / 60 + ' min' })), st.time, (v) => set({ time: v }))),
      roundsSeg(st, set, [1, 3, 5]));
  },
  init(room, st) {
    const s = { gid: uid(), st, round: 0, used: [], totals: Object.fromEntries(room.players.map((p) => [p.pid, 0])) };
    pbRound(s);
    return s;
  },
  action(room, s, pid, a) {
    if (a.type === 'save' && s.phase === 'write' && Array.isArray(a.list)) {
      const avant = (s.answers[pid] || []).filter(Boolean).length;
      s.answers[pid] = s.cats.map((_, i) => String(a.list[i] || '').trim().slice(0, 40));
      return s.answers[pid].filter(Boolean).length !== avant; // les autres voient seulement combien de cases sont remplies
    }
    if (a.type === 'stop' && s.phase === 'write') {
      const mine = s.answers[pid] || [];
      if (s.cats.some((_, i) => !mine[i])) return false;
      s.stopBy = pid; pbReview(room, s); return true;
    }
    if (a.type === 'toggle' && s.phase === 'review' && pid === room.host) { const k = `${a.c}:${a.pid}`; s.invalid[k] = !s.invalid[k]; pbReview(room, s); return true; }
    if (a.type === 'next' && s.phase === 'review' && pid === room.host) {
      for (const p of room.players) s.totals[p.pid] = p.score;
      pbRound(s); return true;
    }
    return false;
  },
  tick(room, s) { if (s.phase === 'write' && Date.now() >= s.deadline + 800) { pbReview(room, s); return true; } return false; },
  view(room, s, pid) { return { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, letter: s.letter, cats: s.cats, deadline: s.deadline, stopBy: s.stopBy, time: s.st.time, plein: pbPlein(s), mes: s.phase === 'write' ? s.answers[pid] : null, review: s.phase === 'review' ? s.review : null }; },
  // Écran télé : la lettre géante, les catégories et où en est chacun ; puis le tableau de toutes les réponses.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const manche = h('span', { class: 'pill' }), titre = h('div', { class: 'tv-say' }), tm = tvTimer(g);
    const bar = h('div', { class: 'tv-bar' }, manche, titre, h('div', { class: 'grow' }), tm.el), body = h('div', { class: 'bac-tv' });
    const st = tvStage(root, bar, body);
    let lastKey = null, rang = null, figs = null;
    const ranger = () => { if (rang) rang.destroy(); if (figs) figs.destroy(); rang = figs = null; };
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { tm.set(0); ranger(); lastKey = null; return; }
        const key = `${v.gid}:${v.round}:${v.phase}`, neuf = key !== lastKey, ecrit = v.phase === 'write';
        lastKey = key;
        dire(manche, `Manche ${v.round}/${v.rounds}`);
        tm.set(ecrit ? v.deadline : 0);
        body.dataset.phase = v.phase;
        if (ecrit) {
          if (neuf) {
            ranger(); rang = suspects();
            dire(titre, 'Un mot par catégorie !');
            body.replaceChildren(tuileLettre(v.letter, 'tv-letter'), listeBac(v.cats), rang.el);
            sfx.go();
          }
          const n = v.cats.length;
          rang.maj(r.players.filter((p) => p.on).map((p) => { const k = v.plein[p.pid] || 0; return { p, dessous: `${k} sur ${n}`, tampon: k === n ? 'Tout rempli' : '', bon: true }; }));
          return;
        }
        dire(titre, v.stopBy ? `STOP ${de(g.nameOf(v.stopBy))} !` : 'Temps écoulé !');
        if (neuf) { ranger(); figs = figures({ tete: true }); body.dataset.k = ''; sfx.bad(); }
        remplir(body, JSON.stringify(v.review), () => {
          const pl = r.players.filter((p) => v.review.cats.some((c) => c.some((x) => x.pid === p.pid)));
          return [h('div', { class: 'tv-pb', style: { gridTemplateColumns: `minmax(9em, 1.35fr) repeat(${pl.length}, minmax(0, 1fr))`, '--n': v.cats.length } },
            tuileLettre(v.letter), ...pl.map((p) => h('span', { class: 'hd' }, figs.fig(p), h('b', null, p.name))),
            ...v.cats.flatMap((c, ci) => [h('span', { class: 'cat' + (c.length > 26 ? ' long' : '') }, c), ...pl.map((p) => {
              const x = v.review.cats[ci].find((y) => y.pid === p.pid);
              return h('span', { class: 'ans ' + (!x || !x.text ? 'none' : x.valid ? (x.pts === 2 ? 'uniq' : 'shared') : 'bad') + (x && x.text.length > 8 && pl.length > 3 ? ' long' : '') }, x && x.text ? x.text : '—');
            })])),
          h('p', { class: 'tv-status bac-legende' }, h('span', { class: 'ans uniq' }, 'Unique, 2 points'), h('span', { class: 'ans shared' }, 'Partagée, 1 point'), h('span', { class: 'ans bad' }, 'Refusée'))];
        });
      },
      destroy() { tm.stop(); ranger(); },
    };
  },
  mount(root, g) {
    const temps = barreTemps(g), rang = rangTetes(), corr = correctionBac(), figs = figures({ tete: true });
    const jn = monde('online');
    root.append(jn);
    let lastKey = null, feuille = null, saveT = null, finT = null, bilan = null, titre = null, stop = null;
    const save = () => { clearTimeout(saveT); if (feuille) g.send({ type: 'save', list: feuille.liste() }); };
    const peindreStop = (vides) => { stop.disabled = vides > 0; dire(stop, vides ? encoreCases(vides) : '✋ STOP !'); };
    const arret = () => { clearTimeout(saveT); clearTimeout(finT); feuille = null; };
    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        if (v.phase === 'end') { arret(); temps.set(0); jn.replaceChildren(...endScreen(r, g)); lastKey = 'end'; return; }
        const key = `${v.gid}:${v.round}:${v.phase}`, neuf = key !== lastKey;
        lastKey = key;
        if (v.phase === 'write') {
          rang.set(r, Object.keys(v.plein).filter((p) => v.plein[p] === v.cats.length));
          if (!neuf) return; // on écrit : rien ne bouge sous les doigts
          arret();
          temps.set(v.deadline, v.time * 1000);
          stop = h('button', { class: 'btn btn-big bac-stop', onclick: () => { save(); g.send({ type: 'stop' }); } });
          feuille = feuilleBac(v.cats, v.letter, { textes: v.mes || [], surSaisie: (l, vides) => { clearTimeout(saveT); saveT = setTimeout(save, 400); peindreStop(vides); }, surFin: save });
          peindreStop(feuille.vides());
          jn.replaceChildren(h('div', { class: 'bac-tete' }, tuileLettre(v.letter), h('div', null, h('p', null, h('b', null, `Manche ${v.round} sur ${v.rounds}`)), temps.el, rang.el)), feuille.el, stop);
          // Sauvegarde finale juste avant la fin du chrono.
          finT = setTimeout(save, Math.max(0, v.deadline - g.now() - 300));
          sfx.go(); buzz(60);
          return;
        }
        if (neuf) {
          arret(); temps.set(0);
          titre = h('h2'); bilan = h('div', { class: 'bac-bilan' });
          jn.replaceChildren(h('div', { class: 'bac-tete' }, tuileLettre(v.letter), h('div', null, titre, h('p', null, g.isHost ? 'Touche une réponse pour la refuser ou l\'accepter.' : '2 points si personne d\'autre ne l\'a, 1 si elle est partagée.'))),
            bilan, corr.el, g.isHost ? h('div', { class: 'host-dock' }, h('button', { class: 'btn btn-primary btn-big', onclick: () => g.send({ type: 'next' }) }, v.round < v.rounds ? 'Manche suivante' : 'Classement final')) : h('p', { class: 'status-line' }, 'On attend le chef pour la suite.'));
          sfx.bad(); buzz([200, 100, 200]);
        }
        dire(titre, v.stopBy ? (v.stopBy === g.me ? 'Tu as dit STOP !' : `STOP ${de(g.nameOf(v.stopBy))} !`) : 'Temps écoulé !');
        const rows = r.players.map((p) => ({ p, pts: v.review.pts[p.pid] || 0 })).sort((a, b) => b.pts - a.pts);
        remplir(bilan, JSON.stringify(rows.map((x) => [x.p.pid, x.p.name, x.pts, x.p.score])), () => rows.map((x) => h('div', { class: 'bac-score' + (x.p.pid === g.me ? ' moi' : '') }, figs.fig(x.p), h('span', null, h('b', null, x.p.pid === g.me ? 'Toi' : x.p.name), h('small', null, `Total ${x.p.score}`)), h('em', null, `+${x.pts}`))));
        corr.maj(key, v.cats, v.review.cats, (pid) => name(g, pid), g.isHost ? (c, pid) => g.send({ type: 'toggle', c, pid }) : null);
      },
      destroy() { arret(); temps.stop(); rang.destroy(); figs.destroy(); },
    };
  },
};
/** Combien de cases remplies chez chacun (public : jamais les mots). */
const pbPlein = (s) => Object.fromEntries(Object.entries(s.answers).map(([p, l]) => [p, l.filter(Boolean).length]));
function pbRound(s) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  let avail = EASY.split('').filter((l) => !s.used.includes(l));
  if (!avail.length) { s.used = []; avail = EASY.split(''); }
  s.letter = pick(avail); s.used.push(s.letter);
  s.cats = shuffle(PB.slice()).slice(0, s.st.count);
  s.answers = {}; s.invalid = {}; s.stopBy = null; s.review = null;
  s.phase = 'write';
  s.deadline = Date.now() + s.st.time * 1000;
}
function pbReview(room, s) {
  const L = s.letter.toLowerCase();
  const pids = room.players.map((p) => p.pid);
  const pts = Object.fromEntries(pids.map((p) => [p, 0]));
  const cats = s.cats.map((_, ci) => {
    const list = pids.map((pid) => {
      const text = (s.answers[pid] || [])[ci] || '';
      const n = norm(text).replace(/ /g, '');
      const valid = !!n && n[0] === L && n.length >= 2 && !s.invalid[`${ci}:${pid}`];
      return { pid, text, valid, k: pbKey(text) };
    }).filter((x) => x.text || s.answers[x.pid]);
    for (const x of list) {
      x.pts = x.valid ? (list.some((y) => y !== x && y.valid && y.k === x.k) ? 1 : 2) : 0;
      pts[x.pid] += x.pts;
    }
    for (const x of list) delete x.k;
    return list;
  });
  s.review = { cats, pts };
  for (const p of room.players) p.score = (s.totals[p.pid] || 0) + pts[p.pid];
  s.phase = 'review';
}

// =====================================================================
// MOT MYSTÈRE (course)
// =====================================================================
let dico = null;
const ensureDico = () => loadDico().then((d) => { dico = d; }).catch(() => {});
const TRIES = 6;

export const motmystereOnline = {
  id: 'motmystere', name: 'Wordle', short: 'Course : trouve le mot avant les autres', emoji: '🟩', minPlayers: 2,
  defaults: { len: 5, rounds: 3, time: 180 },
  settingsForm(st, set) {
    ensureDico();
    return h('div', { class: 'col' },
      h('label', { class: 'field' }, 'Longueur du mot', seg([5, 6, 7].map((n) => ({ value: n, label: `${n} lettres` })), st.len, (v) => set({ len: v }))),
      h('label', { class: 'field' }, 'Temps par mot', seg([120, 180, 300].map((n) => ({ value: n, label: n / 60 + ' min' })), st.time, (v) => set({ time: v }))),
      roundsSeg(st, set, [1, 3, 5]));
  },
  init(room, st) { ensureDico(); return { gid: uid(), st, round: 0, phase: 'loading', recent: [] }; },
  restore() { ensureDico(); }, // partie reprise par l'hôte
  action(room, s, pid, a) {
    if (a.type === 'guess' && s.phase === 'play' && !s.done[pid]) {
      const w = normWord(a.w || '');
      const rows = s.rows[pid] || (s.rows[pid] = []);
      const sent = s.sent || (s.sent = {}); // essais reçus (comptés ou refusés) : le téléphone sait que l'hôte a répondu
      sent[pid] = (sent[pid] || 0) + 1;
      s.msg[pid] = null;
      if (w.length !== s.target.length) { s.msg[pid] = `Il faut ${s.target.length} lettres`; return true; }
      if (!dico) { s.msg[pid] = 'Dictionnaire en cours de chargement… réessaie'; return true; }
      if (!dico.has(w)) { s.msg[pid] = `« ${w.toUpperCase()} » n'est pas dans le dictionnaire`; return true; }
      rows.push({ w, res: mmScore(w, s.target) });
      if (w === s.target) {
        s.finish.push(pid);
        s.done[pid] = { ok: true, tries: rows.length, rank: s.finish.length };
        addScore(room, pid, [3, 2][s.finish.length - 1] || 1);
      } else if (rows.length >= TRIES) s.done[pid] = { ok: false };
      if (activePids(room).every((p) => s.done[p])) s.phase = 'result';
      return true;
    }
    if (a.type === 'next' && s.phase === 'result' && pid === room.host) { mmRound(s); return true; }
    return false;
  },
  tick(room, s) {
    if (s.phase === 'loading' && dico) { mmRound(s); return true; }
    if (s.phase === 'play' && Date.now() >= s.deadline) { s.phase = 'result'; return true; }
    return false;
  },
  view(room, s, pid) {
    if (s.phase === 'loading' || s.phase === 'end') return { gid: s.gid, phase: s.phase };
    return {
      gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, len: s.target.length, deadline: s.deadline,
      rows: s.rows[pid] || [], done: s.done[pid] || null, msg: s.msg[pid] || null, n: (s.sent && s.sent[pid]) || 0,
      others: room.players.filter((p) => p.pid !== pid).map((p) => ({ pid: p.pid, res: (s.rows[p.pid] || []).map((r) => r.res), done: s.done[p.pid] || null })),
      target: s.phase === 'result' ? s.targetShown : null, finish: s.finish,
    };
  },
  // Écran télé : la course de tous les joueurs, en couleurs seulement (aucune lettre), puis le mot.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const bar = h('div', { class: 'tv-bar' });
    const boards = h('div', { class: 'tv-mm' });
    const say = tvSay();
    const tm = tvTimer(g);
    const st = tvStage(root, bar, boards, say.el);
    let lastKey = null;
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { tm.set(0); lastKey = null; return; }
        if (v.phase === 'loading') { say.set('⏳ Chargement du dictionnaire…'); return; }
        bar.replaceChildren(h('span', { class: 'pill' }, `🟩 Mot ${v.round}/${v.rounds} · ${v.len} lettres`), h('div', { class: 'grow' }), tm.el);
        tm.set(v.phase === 'play' ? v.deadline : 0);
        boards.replaceChildren(...v.others.map((o) => h('div', { class: 'tv-mm-p' + (o.done ? (o.done.ok ? ' won' : ' lost') : '') },
          h('b', null, `${g.nameOf(o.pid)}${o.done ? (o.done.ok ? ` ✅ ${o.done.rank === 1 ? '1er' : o.done.rank + 'e'}` : ' ❌') : ''}`),
          h('div', { class: 'tv-mm-g', style: { '--n': v.len } }, Array.from({ length: TRIES }, (_, k) => {
            const res = o.res[k];
            return Array.from({ length: v.len }, (_, c) => h('i', { class: res ? res[c] : '' }));
          }).flat()))));
        const key = `${v.gid}:${v.round}:${v.phase}`;
        if (v.phase === 'result') {
          const w = v.finish[0];
          say.set(`Le mot était « ${v.target.toUpperCase()} » · ${w ? `🏆 ${g.nameOf(w)} a trouvé en premier !` : `Personne n'a trouvé : tout le monde prend ${sip(1)} !`}`);
          if (key !== lastKey) sfx.end();
        } else {
          say.set('📱 Trouvez le mot sur vos téléphones !');
          if (key !== lastKey) sfx.go();
        }
        lastKey = key;
      },
      destroy() { tm.stop(); },
    };
  },
  mount(root, g) {
    // Grille gardée d'un coup à l'autre (comme sur un seul téléphone) : seule la ligne en cours change quand on tape,
    // un essai validé se retourne lettre par lettre, puis le clavier prend ses couleurs. Le mot tapé est effacé dès
    // que l'hôte a compté l'essai (compteur `n` de la vue : répondu = n a augmenté) ; pendant l'envoi, Entrée ne
    // renvoie pas le même mot (sinon un essai perdu).
    const main = h('div', { class: 'col' });
    const tp = timerPill(g);
    root.append(main);
    let lastKey = null, cur = '', v = null, cells = [], rowEls = [], shown = 0, seenN = 0, pending = 0, timers = [];
    let kb = null, keys = {}, others = null, msgEl = null, after = null;
    const ROWS = ['AZERTYUIOP', 'QSDFGHJKLM', 'WXCVBN'];
    const RANK = { absent: 0, near: 1, good: 2 };
    const later = (fn, ms) => timers.push(setTimeout(fn, ms));
    const playing = () => v && v.phase === 'play' && !v.done;
    function paintKeys(rows) {
      const st = {};
      rows.forEach((row) => [...row.w].forEach((ch, i) => { const K = ch.toUpperCase(); if (!st[K] || RANK[row.res[i]] > RANK[st[K]]) st[K] = row.res[i]; }));
      Object.entries(keys).forEach(([K, el]) => { el.classList.remove('good', 'near', 'absent'); if (st[K]) el.classList.add(st[K]); });
    }
    function drawTyping() {
      const line = cells[v.rows.length];
      if (!line) return;
      const typing = playing();
      line.forEach((t, i) => {
        const ch = typing ? (cur[i] || '').toUpperCase() : '';
        if (t.textContent !== ch) t.textContent = ch;
        t.classList.toggle('filled', !!ch);
      });
    }
    // Essais pas encore affichés : retournés lettre par lettre (anim), ou posés tels quels (arrivée en cours de manche).
    function reveal(anim) {
      const rows = v.rows.slice(shown);
      rows.forEach((row, k) => {
        const line = cells[shown + k];
        if (!line) return;
        line.forEach((t, i) => {
          t.textContent = row.w[i].toUpperCase();
          t.classList.add('filled');
          if (anim) later(() => t.classList.add('flip', row.res[i]), i * 160); else t.classList.add(row.res[i]);
        });
      });
      shown = v.rows.length;
      const all = v.rows.slice();
      if (anim && rows.length) later(() => paintKeys(all), v.len * 160); else paintKeys(all);
      return rows.length;
    }
    function shake() {
      const row = rowEls[v.rows.length];
      if (row) { row.classList.remove('shake'); void row.offsetWidth; row.classList.add('shake'); }
      sfx.bad(); buzz([60, 40, 60]);
    }
    const type = (k) => { if (!playing() || pending || cur.length >= v.len) return; cur += k.toLowerCase(); sfx.tick(); drawTyping(); };
    const back = () => { if (!playing() || pending || !cur) return; cur = cur.slice(0, -1); drawTyping(); };
    const enter = () => {
      if (!playing() || pending) return;
      if (cur.length < v.len) { toast(`Il faut ${v.len} lettres`, 1200); shake(); return; }
      pending = setTimeout(() => { pending = 0; }, 5000); // filet : réponse perdue
      msgEl.textContent = '';
      g.send({ type: 'guess', w: cur });
    };
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Enter') { e.preventDefault(); enter(); } else if (e.key === 'Backspace') back();
      else { const k = normWord(e.key).toUpperCase(); if (k.length === 1 && keys[k]) type(k); }
    };
    document.addEventListener('keydown', onKey);
    function build() {
      timers.forEach(clearTimeout); timers = [];
      clearTimeout(pending); pending = 0;
      cur = ''; keys = {}; cells = []; rowEls = []; shown = 0; seenN = v.n || 0;
      const grid = h('div', { class: 'mm-grid', style: { '--n': v.len } });
      for (let r = 0; r < TRIES; r++) {
        const line = Array.from({ length: v.len }, () => h('div', { class: 'mm-cell' }));
        const rowEl = h('div', { class: 'mm-row', style: { '--n': v.len } }, line);
        cells.push(line); rowEls.push(rowEl); grid.append(rowEl);
      }
      msgEl = h('p', { class: 'center small', style: { minHeight: '20px', color: '#ffb3b6' } });
      others = h('div', { class: 'mm-others' });
      after = h('div', { class: 'mm-after col' });
      kb = h('div', { class: 'kb mm-kb' }, ROWS.map((row, i) => h('div', { class: 'kb-row' },
        i === 2 ? h('button', { class: 'kb-key wide', onclick: enter }, 'OK') : null,
        [...row].map((k) => (keys[k] = h('button', { class: 'kb-key', onclick: () => type(k) }, k))),
        i === 2 ? h('button', { class: 'kb-key wide', 'aria-label': 'Effacer', onclick: back }, '⌫') : null)));
      main.replaceChildren(h('div', { class: 'row' }, h('span', { class: 'pill' }, `🟩 Mot ${v.round}/${v.rounds}`), h('div', { class: 'grow' }), tp.el),
        cote([others, grid, msgEl], [kb, after], { centre: true }).el); // écran large : la grille à gauche, le clavier à droite
      sfx.go();
    }
    return {
      update(r, view) {
        v = view;
        if (v.phase === 'end') { tp.set(0); timers.forEach(clearTimeout); timers = []; main.replaceChildren(...endScreen(r, g)); lastKey = 'end'; return; }
        if (v.phase === 'loading') { main.replaceChildren(h('div', { class: 'big-center' }, h('h2', null, '⏳ Chargement du dictionnaire chez l\'hôte…'))); lastKey = null; return; }
        const key = `${v.gid}:${v.round}`;
        const fresh = key !== lastKey && key + ':r' !== lastKey;
        if (fresh) build();
        // Réponse de l'hôte à un essai : compté (une ligne de plus) ou refusé (message).
        const answered = (v.n || 0) > seenN;
        seenN = v.n || 0;
        const added = reveal(!fresh);
        if (answered || added) { clearTimeout(pending); pending = 0; }
        if (added) {
          cur = '';
          if (!fresh) { const last = v.rows[v.rows.length - 1]; last.res.every((x) => x === 'good') ? (sfx.fanfare(), buzz([40, 30, 120])) : sfx.pop(); }
        } else if (answered && v.msg) shake();
        msgEl.textContent = v.msg || '';
        tp.set(v.phase === 'play' ? v.deadline : 0);
        drawTyping();
        others.replaceChildren(...v.others.map((o) => h('div', { class: 'mm-other' + (o.done && o.done.ok ? ' won' : '') },
          h('span', { class: 'nm' }, `${g.nameOf(o.pid)}${o.done ? (o.done.ok ? ' ✅' : ' ❌') : ''}`),
          h('span', { class: 'dots' }, o.res.slice(-1).flatMap((res) => res.map((x) => h('i', { class: x })))))));
        kb.classList.toggle('done', !playing());
        if (v.phase === 'result') {
          const winner = v.finish[0];
          after.replaceChildren(h('div', { class: 'panel center col' },
            h('h3', null, `Le mot était « ${v.target.toUpperCase()} »`),
            h('p', null, winner ? (winner === g.me ? '🏆 Tu as trouvé en premier !' : `🏆 ${g.nameOf(winner)} a trouvé en premier !`) : `Personne n'a trouvé : tout le monde prend ${sip(1)} !`)),
          g.isHost ? actBtn(g, v.round < v.rounds ? 'Mot suivant →' : '🏆 Classement final', 'next', 'btn-primary btn-big') : null);
          if (lastKey !== key + ':r') sfx.end();
          lastKey = key + ':r';
          return;
        }
        after.replaceChildren(v.done ? h('p', { class: 'center' }, v.done.ok ? `🎉 Trouvé (${v.done.rank === 1 ? '1er' : v.done.rank + 'e'}) ! On attend les autres…` : '😵 Plus d\'essais… On attend les autres.') : null);
        lastKey = key;
      },
      destroy() { tp.stop(); timers.forEach(clearTimeout); clearTimeout(pending); document.removeEventListener('keydown', onKey); },
    };
  },
};
function mmRound(s) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  const n = s.st.len;
  const list = dico.playable(n, n).slice(n === 5 ? 80 : 50, n === 5 ? 1800 : 2600).filter((x) => !s.recent.includes(x.n));
  const w = pick(list);
  s.recent.push(w.n);
  s.target = w.n; s.targetShown = w.w;
  s.rows = {}; s.done = {}; s.msg = {}; s.sent = {}; s.finish = [];
  s.phase = 'play';
  s.deadline = Date.now() + s.st.time * 1000;
}

// =====================================================================
// MORPION & 4 EN LIGNE (le gagnant reste, le suivant prend la place du perdant)
// =====================================================================
export const morpionOnline = {
  id: 'morpion', name: 'Morpion & Puissance 4', short: 'Le gagnant reste, au suivant !', emoji: '⭕', minPlayers: 2,
  defaults: { game: 'morpion' },
  settingsForm(st, set) { return h('label', { class: 'field' }, 'Jeu', seg([{ value: 'morpion', label: '❌⭕ Morpion' }, { value: 'quatre', label: '🔴🟡 Puissance 4' }], st.game, (v) => set({ game: v }))); },
  init(room, st) {
    const order = activePids(room);
    const s = { gid: uid(), st, quatre: st.game === 'quatre', duo: [order[0], order[1]], queue: order.slice(2), first: 0, n: 0 };
    newBoard(s);
    return s;
  },
  action(room, s, pid, a) {
    if (a.type === 'play' && s.phase === 'play' && pid === s.duo[s.turn] && Number.isInteger(a.i)) {
      const i = s.quatre ? (a.i >= 0 && a.i < W ? drop(s.board, a.i) : -1) : (a.i >= 0 && a.i < 9 && s.board[a.i] === null ? a.i : -1);
      if (i < 0) return false;
      s.board[i] = s.turn;
      s.last = i;
      const w = s.quatre ? win4(s.board) : win3(s.board);
      if (w) {
        s.phase = 'over'; s.win = w;
        if (w.p >= 0) addScore(room, s.duo[w.p], 1);
      } else s.turn = 1 - s.turn;
      return true;
    }
    if (a.type === 'again' && s.phase === 'over' && (pid === room.host || s.duo.includes(pid))) {
      if (s.win.p >= 0 && s.queue.length) {
        const loser = s.duo[1 - s.win.p];
        const challenger = s.queue.shift();
        s.queue.push(loser);
        s.duo[1 - s.win.p] = challenger;
        s.first = 1 - s.win.p; // le challenger commence
      } else s.first = 1 - s.first;
      newBoard(s);
      return true;
    }
    return false;
  },
  onJoin(room, s, pid) { if (!s.duo.includes(pid) && !s.queue.includes(pid)) s.queue.push(pid); },
  onLeave(room, s, pid) {
    const k = s.duo.indexOf(pid);
    if (k >= 0 && s.queue.length) { s.duo[k] = s.queue.shift(); newBoard(s); }
  },
  view(room, s) { return { gid: s.gid, n: s.n, quatre: s.quatre, board: s.board, duo: s.duo, queue: s.queue, turn: s.turn, phase: s.phase, win: s.win, last: s.last }; },
  // Écran télé : le même plateau animé que sur les téléphones (vu par un spectateur), en grand, les textes à côté.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const wrap = h('div', { class: 'tv-morpion' });
    root.append(wrap);
    return this.mount(wrap, { ...g, me: TV_PID, isHost: false, send() {}, hostBar: () => null });
  },
  mount(root, g) {
    // Plateau animé gardé d'une mise à jour à l'autre (js/morpion-vue.js) : chaque nouveau coup est joué en
    // animation (jeton qui tombe, trait au feutre), dans l'ordre d'arrivée, puis les textes sont mis à jour.
    const head = h('p', { class: 'center' }), status = h('h2', { class: 'center' }), slot = h('div'), foot = h('div', { class: 'col' });
    root.append(h('div', { class: 'col jeu-morpion' }, head, status, slot, foot)); // grand écran : plateau à gauche, textes à droite (css/jeux.css)
    let view = null, kind = null, boardKey = null, shown = [], cur = null, chain = Promise.resolve(), dead = false, lastKey = null, wonKey = null;
    const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
    function choose(x) {
      const v = cur;
      if (!v || v.phase !== 'play' || v.duo.indexOf(g.me) !== v.turn) return;
      if (v.quatre ? drop(v.board, x) < 0 : v.board[x] !== null) { if (v.quatre) view.nope(); return; }
      g.send({ type: 'play', i: x });
    }
    function texts(r, v) {
      const meIdx = v.duo.indexOf(g.me);
      const myTurn = v.phase === 'play' && meIdx === v.turn;
      const sym = (p) => (v.quatre ? (p ? '🟡' : '🔴') : (p ? '⭕' : '❌'));
      const pScore = (pid) => (playerOf(r, pid) || {}).score || 0;
      head.replaceChildren(h('b', null, `${sym(0)} ${name(g, v.duo[0])} (${pScore(v.duo[0])})`), '  contre  ', h('b', null, `${sym(1)} ${name(g, v.duo[1])} (${pScore(v.duo[1])})`));
      setText(status, v.phase === 'play' ? (myTurn ? `${sym(v.turn)} À toi de jouer !` : `${sym(v.turn)} À ${g.nameOf(v.duo[v.turn])} de jouer`)
        : v.win.p < 0 ? '🤝 Match nul !' : v.duo[v.win.p] === g.me ? '🏆 Tu as gagné !' : `🏆 ${g.nameOf(v.duo[v.win.p])} gagne !`);
      foot.replaceChildren(
        v.queue.length ? h('p', { class: 'center muted small' }, `⏳ Prochains challengers : ${v.queue.map((p) => name(g, p)).join(', ')}`) : null,
        v.phase === 'over' && v.win.p >= 0 ? h('p', { class: 'center' }, v.duo[1 - v.win.p] === g.me ? `Tu prends ${sip(1)}.` : `${g.nameOf(v.duo[1 - v.win.p])} prend ${sip(1)}.`) : null,
        v.phase === 'over' && (g.isHost || meIdx >= 0) ? actBtn(g, v.queue.length && v.win.p >= 0 ? '🔁 Au suivant !' : '🔁 Revanche', 'again', 'btn-primary btn-big') : null);
      const key = `${v.gid}:${v.n}:${v.phase}:${v.turn}`;
      if (key !== lastKey) {
        if (v.phase === 'over') { v.win.p >= 0 && v.duo[v.win.p] === g.me ? (sfx.fanfare(), buzz([40, 30, 120])) : sfx.end(); } else if (myTurn) buzz(15);
      }
      lastKey = key;
      if (v.phase === 'over') {
        if (wonKey !== boardKey) { wonKey = boardKey; view.win(v.win.cells); }
        if (v.quatre) view.rest(); else view.setTurn(v.turn, false);
      } else view.setTurn(v.turn, myTurn);
    }
    async function show(r, v) {
      const bk = `${v.gid}:${v.n}`;
      if (!view || kind !== v.quatre) {
        view = v.quatre ? c4View({ onPick: choose }) : tttView({ onPick: choose });
        kind = v.quatre; boardKey = null; shown = Array(v.board.length).fill(null);
        slot.replaceChildren(view.el);
      }
      if (boardKey !== bk) {
        // Nouvelle manche : les jetons tombent par le bas (ou les traits s'effacent).
        if (boardKey !== null && shown.some((x) => x !== null)) await view.clear();
        shown = Array(v.board.length).fill(null);
        boardKey = bk;
        if (v.quatre && view.back) view.back();
      }
      const adds = v.board.map((p, i) => (p !== null && shown[i] === null ? i : -1)).filter((i) => i >= 0);
      const anim = adds.includes(v.last) ? v.last : -1;
      // Les coups « en retard » (on rejoint une partie en cours) s'affichent directement, le dernier est animé.
      if (v.quatre) { const pre = v.board.slice(); if (anim >= 0) pre[anim] = null; view.set(pre); } else for (const i of adds) if (i !== anim) view.set(i, v.board[i], false);
      if (anim >= 0) {
        if (v.quatre) await view.drop(anim, v.board[anim]);
        else { view.set(anim, v.board[anim], true); await pause(260); }
      }
      shown = v.board.slice();
      if (!dead) texts(r, v);
    }
    return {
      update(r, v) {
        // Copie : chez l'hôte, la vue partage les tableaux de l'état du jeu, qui changent au coup suivant.
        const snap = { ...v, board: v.board.slice(), duo: v.duo.slice(), queue: v.queue.slice(), win: v.win ? { p: v.win.p, cells: v.win.cells.slice() } : null };
        cur = snap;
        chain = chain.then(() => (dead ? null : show(r, snap))).catch((e) => console.error(e));
      },
      destroy() { dead = true; },
    };
  },
};
function newBoard(s) { s.n++; s.board = Array(s.quatre ? 42 : 9).fill(null); s.turn = s.first; s.phase = 'play'; s.win = null; s.last = -1; }

// =====================================================================
// LE PENDU : chacun son tour propose une lettre.
// =====================================================================
const PENDU_LEN = { court: [4, 6], moyen: [6, 9], long: [9, 13] };

export const penduOnline = {
  id: 'pendu', name: 'Le Pendu', short: 'Chacun son tour propose une lettre', emoji: '🪢', minPlayers: 2, neuf: true,
  defaults: { mode: 'hasard', len: 'moyen', rounds: 3 },
  settingsForm(st, set) {
    ensureDico();
    return h('div', { class: 'col' },
      h('label', { class: 'field' }, 'Le mot', seg([{ value: 'hasard', label: '🎲 Au hasard' }, { value: 'secret', label: '🤫 Un joueur choisit' }], st.mode, (v) => set({ mode: v }))),
      h('label', { class: 'field' }, 'Longueur (mot au hasard)', seg([{ value: 'court', label: 'Court' }, { value: 'moyen', label: 'Moyen' }, { value: 'long', label: 'Long' }], st.len, (v) => set({ len: v }))),
      h('label', { class: 'field' }, 'Nombre de mots', seg([3, 5, 8].map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v }))),
      h('p', { class: 'muted small' }, 'Bonne lettre : +1 et tu rejoues. Mot trouvé : +2. En mode « Un joueur choisit », celui qui a choisi le mot gagne 3 points si personne ne le trouve.'));
  },
  restore() { ensureDico(); }, // partie reprise par l'hôte
  init(room, st) {
    ensureDico();
    const s = { gid: uid(), st, order: shuffle(activePids(room)), round: 0, phase: 'loading', recent: [], chooser: null, cur: null };
    if (st.mode === 'secret') penduRound(room, s);
    return s;
  },
  action(room, s, pid, a) {
    if (a.type === 'word' && s.phase === 'choose' && pid === s.chooser) {
      const w = String(a.w || '').trim().slice(0, 24);
      if (normWord(w).length < 3 || !/^[\p{L}' -]+$/u.test(w)) { s.msg = 'Un mot d\'au moins 3 lettres, sans chiffres'; return true; }
      s.msg = null;
      penduStart(room, s, w);
      return true;
    }
    if (a.type === 'letter' && s.phase === 'play' && pid === s.cur && PENDU_KEYS.includes(a.k) && !s.tried.includes(a.k)) {
      const k = a.k;
      s.tried.push(k);
      const good = s.target.includes(k.toLowerCase());
      s.last = { k, good, by: pid };
      if (good) addScore(room, pid, 1);
      else { s.errors++; oups(room, pid); s.cur = penduNext(room, s, pid); }
      if ([...new Set(s.target)].every((c) => s.tried.includes(c.toUpperCase()))) { s.phase = 'over'; s.won = pid; addScore(room, pid, 2); }
      else if (s.errors >= PENDU_MAX) { s.phase = 'over'; s.won = null; if (s.chooser) addScore(room, s.chooser, 3); }
      return true;
    }
    if (a.type === 'next' && s.phase === 'over' && (pid === room.host || pid === s.chooser) && (dico || s.st.mode === 'secret')) { penduRound(room, s); return true; }
    return false;
  },
  tick(room, s) {
    if (s.phase === 'loading' && dico) { penduRound(room, s); return true; }
    return false;
  },
  onJoin(room, s, pid) { if (!s.order.includes(pid)) s.order.push(pid); },
  onLeave(room, s, pid) {
    if (pid === s.chooser && s.phase === 'choose') { s.round--; penduRound(room, s); }
    else if (pid === s.cur && s.phase === 'play') s.cur = penduNext(room, s, pid);
  },
  view(room, s, pid) {
    if (s.phase === 'loading' || s.phase === 'end') return { gid: s.gid, phase: s.phase };
    const base = { gid: s.gid, round: s.round, rounds: s.st.rounds, phase: s.phase, chooser: s.chooser, msg: pid === s.chooser ? s.msg : null };
    if (s.phase === 'choose') return base;
    const over = s.phase === 'over';
    const slots = casesDuMot(s.word, s.tried, over || pid === s.chooser);
    return { ...base, cur: s.cur, suiv: over ? null : penduNext(room, s, s.cur), tried: s.tried, errors: s.errors, slots, won: s.won, last: s.last,
      good: s.tried.filter((k) => s.target.includes(k.toLowerCase())) };
  },
  // Écran télé : celui qui propose, et la grande feuille (la potence, les lettres ratées, le mot).
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const sc = scene(), papier = feuillePendu();
    const st = tvStage(root, h('div', { class: 'df-tv pd-tv' }, sc.el, papier.el));
    let lastKey = null;
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { lastKey = null; return; }
        sc.el.hidden = v.phase === 'loading';
        const key = penduCle(v), neuf = key !== lastKey;
        lastKey = key;
        penduPeindre(sc, papier, r, v, g.nameOf);
        if (!neuf || v.phase === 'loading' || v.phase === 'choose') return;
        if (v.phase === 'over') v.won ? sfx.fanfare() : sfx.boom();
        else if (v.last) v.last.good ? sfx.ok() : sfx.bad();
      },
      destroy() { sc.destroy(); },
    };
  },
  mount(root, g) {
    let v = null, lastKey = null, onKey = null, finie = false;
    const myTurn = () => v && v.phase === 'play' && v.cur === g.me;
    const send = (k) => { if (myTurn() && !v.tried.includes(k)) { sfx.pop(); g.send({ type: 'letter', k }); } };
    const sc = scene(), papier = feuillePendu(), clav = clavier(send), info = h('div', { class: 'df-suite' }), dock = h('div', { class: 'host-dock' });
    const choix = choixMot((w, champ) => { champ.blur(); g.send({ type: 'word', w }); }, 'Personne ne le voit : il reste sur ton téléphone.');
    const df = ecranPendu(sc, choix, papier, clav, info, dock), jn = monde('online', df);
    root.append(jn);
    const unbind = () => { if (onKey) onKey(); onKey = null; };
    return {
      update(r, view) {
        v = view;
        jn.dataset.m = modeDe(r);
        if (v.phase === 'end') { unbind(); finie = true; lastKey = 'end'; jn.replaceChildren(...endScreen(r, g)); return; }
        if (finie) { finie = false; jn.replaceChildren(df); }
        const key = penduCle(v), neuf = key !== lastKey, over = v.phase === 'over', choose = v.phase === 'choose', monMot = choose && v.chooser === g.me, chef = over && (g.isHost || v.chooser === g.me);
        lastKey = key;
        penduPeindre(sc, papier, r, v, g.nameOf, g.me);
        df.dataset.phase = v.phase;
        sc.el.hidden = v.phase === 'loading';
        choix.el.hidden = !monMot; papier.el.hidden = monMot;
        clav.el.hidden = v.phase !== 'play';
        if (monMot) { if (neuf) choix.vider(); choix.dire(v.msg); }
        if (v.phase === 'play') clav.maj({ tried: v.tried, good: v.good, actif: myTurn() });
        remplir(info, `${v.phase}:${chef}`, () => (v.phase === 'loading' ? h('p', { class: 'status-line' }, 'On cherche un mot dans le dictionnaire…') : over && !chef ? h('p', { class: 'status-line' }, 'On attend le chef pour la suite.') : null));
        remplir(dock, chef ? key : '', () => (chef ? h('button', { class: 'btn btn-primary btn-big', onclick: () => g.send({ type: 'next' }) }, v.round < v.rounds ? 'Mot suivant' : 'Classement final') : null));
        dock.hidden = !chef;
        unbind();
        if (myTurn()) onKey = clavierPhysique(send);
        if (!neuf || v.phase === 'loading') return;
        const L = v.last;
        if (choose) { if (monMot) { sfx.go(); buzz([40, 30, 80]); } return; }
        if (over) v.won ? (sfx.fanfare(), buzz([40, 30, 40, 30, 120])) : (sfx.boom(), buzz([300, 100, 300]));
        else if (L) L.good ? (sfx.ok(), buzz(15)) : (sfx.bad(), buzz([80, 40, 80]));
        if (myTurn() && (!L || !L.good || L.by !== g.me)) buzz(30);
      },
      destroy() { unbind(); sc.destroy(); },
    };
  },
};
const penduCle = (v) => `${v.gid}:${v.round}:${v.phase}:${(v.tried || []).length}`;
/** La scène et la feuille, au téléphone (`me`) et à la télé. */
function penduPeindre(sc, papier, r, v, nom, me = null) {
  if (v.phase === 'loading') { papier.maj({ cle: 'rien', slots: [], errors: 0, rates: [] }); return; }
  const pid = v.phase === 'choose' ? v.chooser : v.phase === 'over' ? v.won || v.chooser || v.last.by : v.cur;
  const qui = (x) => { const p = playerOf(r, x); return p.pid ? p : { ...p, pid: x }; };
  sc.maj(scenePendu(v, { p: qui(pid), cle: `${v.gid}:${v.round}:${v.phase === 'choose'}:${pid}`, moi: pid === me, suiv: v.suiv && v.suiv !== pid ? { p: qui(v.suiv), nom: v.suiv === me ? 'Toi' : nom(v.suiv) } : null }, nom, me));
  papier.maj({ cle: `${v.gid}:${v.round}:${v.phase === 'choose'}`, slots: v.slots || [], errors: v.errors || 0, rates: (v.tried || []).filter((k) => !v.good.includes(k)), etat: v.phase !== 'over' ? '' : v.won ? 'ok' : 'non' });
}
function penduNext(room, s, from) {
  let p = nextOn(room, s.order, from);
  if (p === s.chooser) p = nextOn(room, s.order, p);
  return p;
}
function penduRound(room, s) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  s.tried = []; s.errors = 0; s.won = null; s.last = null; s.msg = null;
  if (s.st.mode === 'secret') {
    s.chooser = s.chooser ? nextOn(room, s.order, s.chooser) : s.order[0];
    s.word = null;
    s.phase = 'choose';
    return;
  }
  const [a, b] = PENDU_LEN[s.st.len] || PENDU_LEN.moyen;
  const all = dico.playable(a, b);
  const list = all.slice(60, 5000).filter((x) => !s.recent.includes(x.n));
  const w = pick(list.length ? list : all).w;
  s.recent.push(normWord(w)); if (s.recent.length > 40) s.recent.shift();
  penduStart(room, s, w);
}
function penduStart(room, s, w) {
  s.word = w;
  s.target = normWord(w);
  s.phase = 'play';
  s.cur = penduNext(room, s, s.cur || s.chooser || s.order[s.order.length - 1]);
}
