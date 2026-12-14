// Loup-garou en mode « Sans parler » : l'appli est le meneur, l'hôte joue aussi.
// Nuit : les loups choisissent une victime (et s'écrivent en secret), la voyante espionne, le docteur protège.
// Jour : on discute par écrit puis on vote. Le chasseur emporte quelqu'un en mourant.
// Utilisé par loupOnline (equipes.js) quand le réglage `silent` est activé.
import { h, uid, shuffle, pick, seg, setText } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { ROLES } from '../games/loup.js';
import { activePids, addScore, isOn, timerPill, patchChildren, textForm, cote } from './kit.js';

const NIGHT_TIME = 75; // secondes
const HUNTER_TIME = 40;

export const DEBATE_TIMES = [120, 180, 300];
export const debateSeg = (st, set) => h('label', { class: 'field' }, '🤫 Temps de discussion (par écrit)',
  seg(DEBATE_TIMES.map((n) => ({ value: n, label: `${n / 60} min` })), st.debate || 180, (v) => set({ debate: v })));

const living = (s) => s.players.filter((p) => s.alive[p]);
const livingWolves = (s) => living(s).filter((p) => s.role[p] === 'loup');
const hasLiving = (s, role) => living(s).some((p) => s.role[p] === role);
const say = (s, m) => { s.chat.push({ id: ++s.msgN, ...m }); if (s.chat.length > 80) s.chat.splice(0, s.chat.length - 80); };

export function silentInit(room, st) {
  const players = shuffle(activePids(room)); // l'hôte joue aussi
  const n = players.length;
  const wolves = st.wolves === 'auto' ? Math.max(1, Math.round(n / 4.5)) : Math.min(Math.max(1, st.wolves), n - 1);
  const roles = Array(wolves).fill('loup');
  for (const k of ['voyante', 'docteur', 'chasseur']) if (st[k] !== false && roles.length < n - 1) roles.push(k);
  while (roles.length < n) roles.push('villageois');
  const deal = shuffle(roles);
  const s = {
    gid: uid(), st, silent: true, players, role: Object.fromEntries(players.map((p, i) => [p, deal[i]])),
    alive: Object.fromEntries(players.map((p) => [p, true])), day: 1, phase: 'night', chat: [], wolfChat: [], msgN: 0,
    news: [], seen: {}, lastSave: null, winner: null,
  };
  startNight(s);
  return s;
}

function startNight(s) {
  s.phase = 'night';
  s.night = { wolf: {}, seer: null, save: null };
  s.votes = {};
  s.deadline = Date.now() + NIGHT_TIME * 1000;
}

function startDay(s) {
  s.phase = 'day';
  s.votes = {};
  s.deadline = Date.now() + (s.st.debate || 180) * 1000;
}

/** Tous ceux qui ont quelque chose à faire cette nuit l'ont fait ? */
function nightReady(room, s) {
  const wolves = livingWolves(s).filter((p) => isOn(room, p));
  if (!wolves.every((p) => s.night.wolf[p])) return false;
  const on = (role) => living(s).some((p) => s.role[p] === role && isOn(room, p));
  if (on('voyante') && !s.night.seer) return false;
  if (on('docteur') && !s.night.save) return false;
  return true;
}

function kill(s, pid, how, by = null) {
  if (!s.alive[pid]) return;
  s.alive[pid] = false;
  const ev = { k: 'kill', how, pid, role: s.role[pid], by };
  s.news.push(ev);
  say(s, { sys: ev });
  if (s.role[pid] === 'chasseur' && how !== 'hunter') s.hunter = pid;
}

function checkWin(room, s) {
  const w = livingWolves(s).length;
  const others = living(s).length - w;
  if (w === 0) s.winner = 'village';
  else if (w >= others) s.winner = 'loups';
  if (!s.winner) return false;
  s.phase = 'end';
  s.deadline = 0;
  for (const p of s.players) if ((s.winner === 'loups') === (s.role[p] === 'loup')) addScore(room, p, 1);
  return true;
}

/** Après une mort : le chasseur tire, ou on vérifie la victoire, puis la suite (jour ou nuit). */
function afterDeaths(room, s, next) {
  if (s.hunter) {
    s.phase = 'hunter';
    s.after = next;
    s.deadline = Date.now() + HUNTER_TIME * 1000;
    return;
  }
  if (checkWin(room, s)) return;
  if (next === 'day') startDay(s);
  else { s.day++; startNight(s); }
}

function endNight(room, s) {
  const tally = {};
  for (const [w, t] of Object.entries(s.night.wolf)) if (s.alive[w] && s.alive[t]) tally[t] = (tally[t] || 0) + 1;
  const max = Math.max(0, ...Object.values(tally));
  const victim = max ? pick(Object.keys(tally).filter((p) => tally[p] === max)) : null;
  s.news = [];
  if (victim && victim === s.night.save) { const ev = { k: 'saved' }; s.news.push(ev); say(s, { sys: ev }); }
  else if (victim) kill(s, victim, 'night');
  else { const ev = { k: 'calm' }; s.news.push(ev); say(s, { sys: ev }); }
  s.lastSave = s.night.save;
  afterDeaths(room, s, 'day');
}

function endDay(room, s) {
  const tally = {};
  for (const [v, t] of Object.entries(s.votes)) if (s.alive[v] && s.alive[t]) tally[t] = (tally[t] || 0) + 1;
  const max = Math.max(0, ...Object.values(tally));
  const top = Object.keys(tally).filter((p) => tally[p] === max);
  s.news = [];
  if (!max || top.length > 1) { const ev = { k: max ? 'tie' : 'novote' }; s.news.push(ev); say(s, { sys: ev }); } else kill(s, top[0], 'day');
  afterDeaths(room, s, 'night');
}

export function silentAction(room, s, pid, a) {
  if (s.phase === 'end') return false;
  const me = s.alive[pid];
  const role = s.role[pid];
  // Messages écrits : le jour pour tous les vivants, la nuit entre loups.
  if (a.type === 'say' && typeof a.t === 'string' && me) {
    const t = a.t.trim().replace(/\s+/g, ' ').slice(0, 200);
    if (!t) return false;
    if (s.phase === 'night' && role === 'loup') { s.wolfChat.push({ id: ++s.msgN, pid, t }); if (s.wolfChat.length > 40) s.wolfChat.shift(); return true; }
    if (s.phase === 'day' || s.phase === 'hunter') { say(s, { pid, t }); return true; }
    return false;
  }
  if (s.phase === 'night' && me && typeof a.pid === 'string' && s.alive[a.pid]) {
    if (a.type === 'bite' && role === 'loup' && s.role[a.pid] !== 'loup') s.night.wolf[pid] = a.pid;
    else if (a.type === 'see' && role === 'voyante' && !s.night.seer && a.pid !== pid) {
      s.night.seer = a.pid;
      (s.seen[pid] ||= []).push({ pid: a.pid, role: s.role[a.pid], day: s.day });
    } else if (a.type === 'save' && role === 'docteur' && a.pid !== s.lastSave) s.night.save = a.pid;
    else return false;
    if (nightReady(room, s)) endNight(room, s);
    return true;
  }
  if (a.type === 'vote' && s.phase === 'day' && me && s.alive[a.pid] && a.pid !== pid) {
    s.votes[pid] = a.pid;
    if (living(s).filter((p) => isOn(room, p)).every((p) => s.votes[p])) endDay(room, s);
    return true;
  }
  if (a.type === 'shoot' && s.phase === 'hunter' && pid === s.hunter && s.alive[a.pid]) {
    s.hunter = null;
    s.news = [];
    kill(s, a.pid, 'hunter', pid);
    afterDeaths(room, s, s.after);
    return true;
  }
  // L'hôte peut abréger une étape (joueur parti, téléphone éteint…).
  if (a.type === 'skip' && pid === room.host) { silentTimeout(room, s); return true; }
  return false;
}

function silentTimeout(room, s) {
  if (s.phase === 'night') endNight(room, s);
  else if (s.phase === 'day') endDay(room, s);
  else if (s.phase === 'hunter') { s.hunter = null; s.news = []; afterDeaths(room, s, s.after); }
}

export function silentTick(room, s) {
  if (s.phase !== 'end' && s.deadline && Date.now() >= s.deadline) { silentTimeout(room, s); return true; }
  return false;
}

export function silentLeave(room, s) {
  if (s.phase === 'night' && nightReady(room, s)) endNight(room, s);
  else if (s.phase === 'day' && living(s).filter((p) => isOn(room, p)).every((p) => s.votes[p])) endDay(room, s);
}

export function silentView(room, s, pid) {
  const role = s.role[pid] || null;
  const isWolf = role === 'loup';
  const end = s.phase === 'end';
  const v = {
    gid: s.gid, silent: true, phase: s.phase, day: s.day, deadline: s.deadline, players: s.players, alive: s.alive,
    myRole: role, winner: s.winner, news: s.news, hunter: s.hunter || null,
    wolves: isWolf || end ? s.players.filter((p) => s.role[p] === 'loup') : null,
    roles: end ? s.role : Object.fromEntries(s.players.filter((p) => !s.alive[p]).map((p) => [p, s.role[p]])),
    chat: s.chat.slice(-50),
    votes: s.phase === 'day' ? s.votes : null,
    seen: role === 'voyante' ? s.seen[pid] || [] : null,
  };
  if (s.phase === 'night' && s.alive[pid]) {
    if (isWolf) { v.wolfVotes = s.night.wolf; v.wolfChat = s.wolfChat.slice(-20); }
    if (role === 'voyante') v.seerDone = !!s.night.seer;
    if (role === 'docteur') { v.save = s.night.save; v.lastSave = s.lastSave; }
  }
  return v;
}

const roleName = (role) => `${ROLES[role].emoji} ${ROLES[role].name}`;

/** Une nouvelle du village en phrase (« Tu » pour soi-même). */
function newsText(ev, me, nm) {
  const self = ev.pid === me;
  if (ev.k === 'kill') {
    if (ev.how === 'night') return self ? `🌅 Tu as été dévoré(e) cette nuit… Ton rôle : ${roleName(ev.role)}.` : `🌅 Cette nuit, ${nm(ev.pid)} a été dévoré(e). Son rôle : ${roleName(ev.role)}.`;
    if (ev.how === 'day') return self ? `🗳️ Le village t'a éliminé(e). Ton rôle : ${roleName(ev.role)}.` : `🗳️ Le village a éliminé ${nm(ev.pid)}. Son rôle : ${roleName(ev.role)}.`;
    return `🏹 Le chasseur ${ev.by === me ? '(toi)' : nm(ev.by)} emporte ${self ? 'toi' : nm(ev.pid)} dans la tombe. Rôle : ${roleName(ev.role)}.`;
  }
  if (ev.k === 'saved') return '🩺 Les loups ont attaqué… mais le docteur a sauvé la victime. Personne n\'est mort !';
  if (ev.k === 'calm') return '🌅 Nuit calme : personne n\'est mort.';
  if (ev.k === 'tie') return '🤝 Égalité au vote : personne n\'est éliminé aujourd\'hui.';
  return '🤷 Personne n\'a voté : personne n\'est éliminé aujourd\'hui.';
}

/**
 * Écran télé (vue d'un spectateur : aucun secret) : la phase en grand, la dernière nouvelle, les votes du jour
 * et le village. `els` = éléments de l'écran télé du Loup-garou (equipes.js), gardés d'une mise à jour à l'autre.
 */
export function silentTv(els, v, g) {
  const { wrap, dayN, script, banner, village } = els;
  const nm = (p) => g.nameOf(p);
  wrap.classList.toggle('day', v.phase !== 'night');
  setText(dayN, `🤖 L'appli est le meneur · ${v.phase === 'night' ? 'Nuit' : 'Jour'} ${v.day}`);
  const key = `${v.gid}:${v.phase}:${v.day}`;
  if (key !== els.key) {
    setText(script, v.phase === 'night' ? '🌙 La nuit tombe… Chacun agit en secret sur son téléphone.'
      : v.phase === 'day' ? '☀️ Le village discute par écrit et vote sur les téléphones !'
        : v.phase === 'hunter' ? `🏹 Le chasseur ${nm(v.hunter)} choisit qui il emporte…`
          : '🏁 La partie est finie : voici tous les rôles !');
    script.style.animation = 'none'; void script.offsetWidth; script.style.animation = '';
    if (els.key) (v.phase === 'night' ? sfx.swoosh : sfx.go)();
    els.key = key;
  }
  const last = v.news && v.news[v.news.length - 1];
  const win = v.phase === 'end' ? (v.winner === 'loups' ? '🐺 Les loups-garous ont gagné !' : '🎉 Le village a gagné !') : '';
  const txt = win || (last ? newsText(last, null, nm) : '');
  banner.classList.toggle('hidden', !txt);
  setText(banner, txt);
  const votes = {};
  if (v.votes) for (const t of Object.values(v.votes)) votes[t] = (votes[t] || 0) + 1;
  village.replaceChildren(...v.players.map((p) => {
    const R = v.roles[p] ? ROLES[v.roles[p]] : null;
    return h('div', { class: 'tv-villager' + (v.alive[p] ? '' : ' dead') },
      h('span', { class: 'e' }, R ? R.emoji : (v.alive[p] ? '🙂' : '💀')), h('span', null, nm(p) + (v.alive[p] ? '' : ' ✝')),
      R ? h('span', { class: 'r' }, R.name) : null, votes[p] ? h('span', { class: 'r' }, `🗳️ ${votes[p]}`) : null);
  }));
}

// ---------------- Affichage ----------------
export function silentMount(main, g) {
  const tp = timerPill(g);
  const chatTf = textForm({ placeholder: 'Ton message…', max: 200, button: '➤', onSubmit: (t) => { g.send({ type: 'say', t }); } });
  const wolfTf = textForm({ placeholder: 'Message secret aux loups…', max: 200, button: '➤', onSubmit: (t) => { g.send({ type: 'say', t }); } });
  const chatLog = h('div', { class: 'chat', 'aria-live': 'polite' });
  const deux = cote(); // grand écran couché : la nuit / la discussion à gauche, vote et joueurs à droite
  const wolfLog = h('div', { class: 'chat', style: { minHeight: '70px' } });
  let shown = false, lastGid = null, lastKey = null, lastMsg = 0;
  const nm = (p) => g.nameOf(p);
  const R = (role) => `${ROLES[role].emoji} ${ROLES[role].name}`;

  const newsOf = (ev, me) => newsText(ev, me, nm);

  function fillChat(el, list, me) {
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
    el.replaceChildren(...(list.length ? list.map((m) => (m.sys
      ? h('div', { class: 'm sys' }, newsOf(m.sys, me))
      : h('div', { class: 'm' + (m.pid === me ? ' priv' : '') }, h('b', null, (m.pid === me ? 'Toi' : nm(m.pid)) + ' : '), m.t)))
      : [h('div', { class: 'm sys' }, 'Aucun message pour l\'instant.')]));
    if (near || list.length < 6) el.scrollTop = el.scrollHeight;
  }

  /** Liste de joueurs à toucher (cible de la nuit, vote du jour…). */
  function pickList(list, onPick, { sel = null, count = null, disabled = () => false } = {}) {
    return h('div', { class: 'plist-sel' }, list.map((p) => h('button', {
      class: sel === p ? 'on' : '', disabled: disabled(p),
      onclick: () => { onPick(p); sfx.pop(); buzz(15); },
    }, h('span', null, p === g.me ? 'Toi' : nm(p)), count ? h('span', { class: 'rl' }, count(p)) : null)));
  }

  function update(r, v) {
    if (v.gid !== lastGid) { shown = false; lastGid = v.gid; chatTf.clear(); wolfTf.clear(); }
    const me = g.me;
    const alive = v.alive[me];
    const key = `${v.gid}:${v.phase}:${v.day}`;
    tp.set(v.phase === 'end' ? 0 : v.deadline);
    const parts = [h('div', { class: 'row' },
      h('span', { class: 'pill' }, v.phase === 'night' ? `🌙 Nuit ${v.day}` : v.phase === 'end' ? '🏁 Fin' : `☀️ Jour ${v.day}`),
      h('div', { class: 'grow' }), tp.el)];
    const droite = [];

    // Carte du rôle (touche pour voir / cacher)
    const Ro = v.myRole ? ROLES[v.myRole] : null;
    if (Ro && v.phase !== 'end') {
      parts.push(h('button', {
        class: 'role-card loup-secret' + (shown ? '' : ' hidden-role'), style: shown ? { '--g1': Ro.colors[0], '--g2': Ro.colors[1], width: '100%', padding: '16px' } : { width: '100%', padding: '16px' }, // caché : couleur neutre (sinon elle trahit le rôle)
        onclick: () => { shown = !shown; sfx.pop(); update(r, v); },
      }, shown ? [h('div', { class: 'emo', style: { fontSize: '54px' } }, Ro.emoji), h('h2', null, Ro.name), h('p', { class: 'small' }, Ro.desc),
        v.myRole === 'loup' && v.wolves.length > 1 ? h('p', null, h('b', null, `Ta meute : ${v.wolves.filter((p) => p !== me).map(nm).join(', ')}`)) : null,
        h('p', { class: 'small' }, 'Touche pour cacher')] : [h('b', null, '🂠 Ton rôle secret'), h('span', { class: 'small' }, 'Touche pour le voir (cache ton écran !)')]));
    } else if (!Ro) parts.push(h('p', { class: 'center muted' }, '👀 Tu regardes la partie.'));
    if (Ro && !alive && v.phase !== 'end') parts.push(h('div', { class: 'conn-banner' }, '✝ Tu es mort : tu peux lire, mais plus écrire ni voter.'));

    // Dernières nouvelles
    if (v.news.length && v.phase !== 'night') parts.push(h('div', { class: 'panel col' }, v.news.map((ev) => h('b', null, newsOf(ev, me)))));

    if (v.phase === 'night') {
      if (alive && v.myRole === 'loup') {
        const targets = v.players.filter((p) => v.alive[p] && !v.wolves.includes(p));
        const voters = (p) => Object.entries(v.wolfVotes).filter(([, t]) => t === p).map(([w]) => (w === me ? 'toi' : nm(w)));
        parts.push(h('div', { class: 'panel col' }, h('h3', null, '🐺 Choisis la victime avec ta meute'),
          pickList(targets, (p) => g.send({ type: 'bite', pid: p }), { sel: v.wolfVotes[me], count: (p) => voters(p).join(', ') })),
        v.wolves.length > 1 ? h('div', { class: 'col' }, h('div', { class: 'section-title' }, '🤫 Entre loups'), wolfLog, wolfTf.form) : null);
        fillChat(wolfLog, v.wolfChat, me);
      } else if (alive && v.myRole === 'voyante') {
        parts.push(h('div', { class: 'panel col' }, h('h3', null, '🔮 Qui veux-tu espionner ?'),
          v.seerDone ? h('p', null, 'C\'est fait. Rendors-toi…') : pickList(v.players.filter((p) => v.alive[p] && p !== me), (p) => g.send({ type: 'see', pid: p }))));
      } else if (alive && v.myRole === 'docteur') {
        parts.push(h('div', { class: 'panel col' }, h('h3', null, '🩺 Qui protèges-tu cette nuit ?'),
          v.lastSave ? h('p', { class: 'muted small' }, `Pas ${v.lastSave === me ? 'toi' : nm(v.lastSave)} deux nuits de suite.`) : null,
          pickList(v.players.filter((p) => v.alive[p]), (p) => g.send({ type: 'save', pid: p }), { sel: v.save, disabled: (p) => p === v.lastSave })));
      } else {
        parts.push(h('div', { class: 'big-center', style: { padding: '12px 0' } }, h('div', { class: 'hero-emo' }, '🌙'), h('h2', null, 'Le village dort…'), h('p', { class: 'muted' }, 'Attends le lever du jour.')));
      }
    } else if (v.phase === 'day' || v.phase === 'hunter') {
      parts.push(h('div', { class: 'section-title' }, '💬 Le village discute'), chatLog, alive ? chatTf.form : null);
      // Les nouvelles du moment sont déjà en haut : pas besoin de les répéter dans la discussion.
      const fresh = new Set(v.news.map((ev) => JSON.stringify(ev)));
      fillChat(chatLog, v.chat.filter((m) => !m.sys || !fresh.has(JSON.stringify(m.sys))), me);
      if (v.phase === 'hunter') {
        droite.push(h('div', { class: 'panel col' }, v.hunter === me
          ? [h('h3', null, '🏹 Tu es mort… Emporte quelqu\'un avec toi !'), pickList(v.players.filter((p) => v.alive[p]), (p) => g.send({ type: 'shoot', pid: p }))]
          : h('h3', null, `🏹 Le chasseur ${nm(v.hunter)} choisit qui il emporte…`)));
      } else {
        const nAlive = v.players.filter((p) => v.alive[p]).length;
        const voters = (p) => Object.entries(v.votes).filter(([, t]) => t === p).map(([x]) => (x === me ? 'toi' : nm(x)));
        droite.push(h('div', { class: 'panel col' }, h('h3', null, '🗳️ Qui éliminer ?'),
          alive ? pickList(v.players.filter((p) => v.alive[p] && p !== me), (p) => g.send({ type: 'vote', pid: p }), { sel: v.votes[me], count: (p) => voters(p).join(', ') })
            : h('div', { class: 'col small' }, Object.entries(v.votes).map(([x, t]) => h('div', null, `${nm(x)} → ${nm(t)}`))),
          h('p', { class: 'status-line' }, `${Object.keys(v.votes).length}/${nAlive} votes`)));
      }
    } else if (v.phase === 'end') {
      parts.push(h('div', { class: 'role-card', style: { '--g1': v.winner === 'loups' ? '#7a0c2e' : '#2f7d32', '--g2': v.winner === 'loups' ? '#2b0a3d' : '#1b4d3e' } },
        h('div', { class: 'emo' }, v.winner === 'loups' ? '🐺' : '🎉'),
        h('h2', null, v.winner === 'loups' ? 'Les loups ont gagné !' : 'Le village a gagné !'),
        h('p', null, v.winner === 'loups' ? 'Ils sont aussi nombreux que les villageois.' : 'Il ne reste plus aucun loup.')),
      h('div', { class: 'section-title' }, '💬 La discussion'), chatLog);
      fillChat(chatLog, v.chat, me);
    }

    if (v.seen && v.seen.length) droite.push(h('div', { class: 'panel col' }, h('h3', null, '🔮 Tes visions'),
      v.seen.map((x) => h('div', { class: 'small' }, `Nuit ${x.day} : ${nm(x.pid)} est ${R(x.role)}`))));

    // Tous les joueurs (rôles des morts révélés, tous à la fin)
    droite.push(h('div', { class: 'scoreboard' }, v.players.map((p) => {
      const rr = v.roles[p] ? ROLES[v.roles[p]] : null;
      return h('div', { class: 'score-row', style: { opacity: v.alive[p] ? 1 : 0.5 } },
        h('span', null, rr ? rr.emoji : '❔'), h('span', { class: 'n' }, (p === me ? 'Toi' : nm(p)) + (v.alive[p] ? '' : ' ✝')),
        h('span', { class: 'muted small' }, rr ? rr.name : ''));
    })));
    if (v.phase === 'end') droite.push(g.hostBar());
    else if (g.isHost) droite.push(h('button', { class: 'btn btn-ghost btn-sm', onclick: () => g.send({ type: 'skip' }) }, '⏭ Passer à l\'étape suivante'));

    if (key !== lastKey) {
      if (v.phase === 'night') { sfx.swoosh(); if (alive && ['loup', 'voyante', 'docteur'].includes(v.myRole)) buzz([40, 30, 80]); }
      if (v.phase === 'day') { sfx.go(); buzz(30); }
      if (v.phase === 'end') sfx.fanfare();
      lastKey = key;
    }
    const lm = v.chat.length ? v.chat[v.chat.length - 1].id : 0;
    if (lm > lastMsg && lastMsg && v.phase === 'day') sfx.tick();
    lastMsg = lm;
    patchChildren(main, [deux.el]);
    deux.patch(parts, droite);
  }

  return { update, destroy() { tp.stop(); } };
}
