// Loup-garou en mode « Sans parler » : l'appli est le meneur, l'hôte joue aussi.
// Nuit : les loups choisissent une victime (et s'écrivent en secret), la voyante espionne, le docteur protège.
// Jour : on discute par écrit puis on vote. Le chasseur emporte quelqu'un en mourant.
// Utilisé par loupOnline (equipes.js) quand le réglage `silent` est activé.
import { h, uid, shuffle, pick, seg } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { ROLES } from '../games/loup.js';
import { activePids, addScore, isOn, playerOf, patchChildren, textForm, cote } from './kit.js';
import { monde, modeDe, barreTemps, carteRole, village } from '../partie.js';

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
      ((s.seen[pid] || (s.seen[pid] = []))).push({ pid: a.pid, role: s.role[a.pid], day: s.day });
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
    gid: s.gid, silent: true, phase: s.phase, day: s.day, deadline: s.deadline,
    total: 1000 * (s.phase === 'night' ? NIGHT_TIME : s.phase === 'hunter' ? HUNTER_TIME : s.st.debate || 180), players: s.players, alive: s.alive,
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

/** Une personne du village, telle que tout le monde la voit : debout, tombe avec son rôle, ou rôle tamponné à la fin. */
export function habitant(room, v, pid, fini) {
  const role = v.roles[pid], x = { p: playerOf(room, pid) || { pid, name: '?', on: false } };
  if (fini && role) { x.tampon = ROLES[role].name; x.bon = role !== 'loup'; } else if (!v.alive[pid]) { x.mort = true; x.dessous = role ? ROLES[role].name : ''; x.fixe = true; }
  return x;
}
const voixDe = (votes) => { const n = {}; for (const t of Object.values(votes || {})) n[t] = (n[t] || 0) + 1; return n; };
const VICTOIRE = { loups: ['Les loups ont gagné !', 'Ils sont aussi nombreux que les villageois.'], village: ['Le village a gagné !', 'Il ne reste plus aucun loup.'] };

/**
 * Écran télé (vue d'un spectateur : aucun secret) : le village en grand, la phase et la dernière nouvelle dans le ciel, les votes
 * du jour sous les prénoms. `els` = éléments de l'écran télé du Loup-garou (equipes.js), gardés d'une mise à jour à l'autre.
 */
export function silentTv(els, room, v, g) {
  const nm = (p) => g.nameOf(p);
  const nuit = v.phase === 'night', fin = v.phase === 'end';
  els.meneur(`L'appli est le meneur · ${nuit ? 'Nuit' : 'Jour'} ${v.day}`);
  const key = `${v.gid}:${v.phase}:${v.day}`;
  if (key !== els.key) { if (els.key) (nuit ? sfx.swoosh : sfx.go)(); els.key = key; }
  const last = v.news && v.news[v.news.length - 1];
  const n = voixDe(v.votes);
  els.vil.maj({
    nuit: nuit || (fin && v.winner === 'loups'),
    titre: nuit ? 'La nuit tombe…' : fin ? VICTOIRE[v.winner][0] : v.phase === 'hunter' ? `Le chasseur ${nm(v.hunter)} choisit qui il emporte…` : 'Le village discute et vote !',
    sous: nuit ? 'Chacun agit en secret sur son téléphone.' : last ? newsText(last, null, nm) : '',
    gens: v.players.map((p) => { const x = habitant(room, v, p, fin); x.dort = nuit; if (n[p] && !x.mort) x.dessous = `${n[p]} voix`; return x; }),
  });
}

// ---------------- Affichage ----------------
export function silentMount(root, g) {
  const temps = barreTemps(g);
  const chatTf = textForm({ placeholder: 'Ton message…', max: 200, button: '➤', onSubmit: (t) => { g.send({ type: 'say', t }); } });
  const wolfTf = textForm({ placeholder: 'Message secret aux loups…', max: 200, button: '➤', onSubmit: (t) => { g.send({ type: 'say', t }); } });
  const chatLog = h('div', { class: 'chat', 'aria-live': 'polite' });
  const wolfLog = h('div', { class: 'chat', style: { minHeight: '70px' } });
  const role = carteRole({ surOuverture: () => sfx.card() });
  const vil = village();
  const no = h('b'), quand = h('span');
  const tete = h('div', { class: 'row jn-no' }, h('span', null, quand, ' ', no));
  const mort = h('p', { class: 'jn-note' }, 'Tu es mort : tu peux lire, mais plus écrire ni voter.');
  const news = h('div', { class: 'jn-carte jn-news' });
  const discute = h('div', { class: 'jn-carte jn-chat' }), meute = h('div', { class: 'jn-carte jn-chat' });
  const visions = h('div', { class: 'jn-carte jn-chat' }), votes = h('div', { class: 'jn-carte jn-chat' });
  const passer = h('div', { class: 'host-dock' }, h('button', { class: 'btn btn-ghost', onclick: () => g.send({ type: 'skip' }) }, 'Passer à l\'étape suivante'));
  let bar = null; // boutons de fin (gardés)
  const deux = cote(); // grand écran couché : le village à gauche, la discussion à droite
  const el = monde('online', tete, temps.el, deux.el);
  let lastGid = null, lastKey = null, lastMsg = 0, newsCle = null;
  const nm = (p) => g.nameOf(p);
  const R = (x) => `${ROLES[x].emoji} ${ROLES[x].name}`;

  const newsOf = (ev, me) => newsText(ev, me, nm);

  function fillChat(log, list, me) {
    const near = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
    log.replaceChildren(...(list.length ? list.map((m) => (m.sys
      ? h('div', { class: 'm sys' }, newsOf(m.sys, me))
      : h('div', { class: 'm' + (m.pid === me ? ' priv' : '') }, h('b', null, (m.pid === me ? 'Toi' : nm(m.pid)) + ' : '), m.t)))
      : [h('div', { class: 'm sys' }, 'Aucun message pour l\'instant.')]));
    if (near || list.length < 6) log.scrollTop = log.scrollHeight;
  }

  /** Ce que montre le village à cette étape, et ce que fait un toucher : { titre, sous, touche, gens }. */
  function scene(room, v, me, alive) {
    const fin = v.phase === 'end', nuit = v.phase === 'night';
    const gens = v.players.map((p) => { const x = habitant(room, v, p, fin); x.dort = nuit; return x; });
    const viser = (sel, qui, pas = () => false) => { for (const x of gens) { if (x.mort) continue; const p = x.p.pid; x.fixe = pas(p); if (p === sel) x.cls = 'vise'; const t = qui ? qui(p) : ''; if (t) x.dessous = t; } };
    const parQui = (o, p) => Object.entries(o).filter(([, t]) => t === p).map(([w]) => (w === me ? 'toi' : nm(w))).join(', ');
    if (fin) {
      for (const x of gens) if ((v.roles[x.p.pid] === 'loup') !== (v.winner === 'loups')) x.cls = 'autre';
      return { titre: VICTOIRE[v.winner][0], sous: VICTOIRE[v.winner][1], gens };
    }
    if (nuit) {
      if (alive && v.myRole === 'loup') {
        viser(v.wolfVotes[me], (p) => (v.wolves.includes(p) ? 'loup' : parQui(v.wolfVotes, p)), (p) => v.wolves.includes(p));
        for (const x of gens) if (v.wolves.includes(x.p.pid)) x.dort = false;
        return { titre: 'Choisis la victime', sous: v.wolves.length > 1 ? 'Mets-toi d\'accord avec ta meute.' : 'Tout le village dort.', gens, touche: (p) => g.send({ type: 'bite', pid: p }) };
      }
      if (alive && v.myRole === 'voyante') {
        viser(null, null, (p) => p === me);
        for (const x of gens) if (x.p.pid === me) x.dort = v.seerDone;
        return v.seerDone ? { titre: 'C\'est fait. Rendors-toi…', gens } : { titre: 'Qui veux-tu espionner ?', sous: 'Tu verras son vrai rôle.', gens, touche: (p) => g.send({ type: 'see', pid: p }) };
      }
      if (alive && v.myRole === 'docteur') {
        viser(v.save, null, (p) => p === v.lastSave);
        for (const x of gens) if (x.p.pid === me) x.dort = false;
        return { titre: 'Qui protèges-tu cette nuit ?', sous: v.lastSave ? `Pas ${v.lastSave === me ? 'toi' : nm(v.lastSave)} deux nuits de suite.` : 'Tu peux te protéger toi-même.', gens, touche: (p) => g.send({ type: 'save', pid: p }) };
      }
      return { titre: 'Le village dort…', sous: 'Attends le lever du jour.', gens };
    }
    if (v.phase === 'hunter') {
      return v.hunter === me ? { titre: 'Tu es mort… Emporte quelqu\'un avec toi !', gens, touche: (p) => g.send({ type: 'shoot', pid: p }) }
        : { titre: `Le chasseur ${nm(v.hunter)} choisit qui il emporte…`, gens };
    }
    const n = voixDe(v.votes);
    viser(v.votes[me], (p) => (n[p] ? `${n[p]} voix` : ''), (p) => p === me);
    const ont = `${Object.keys(v.votes).length}/${v.players.filter((p) => v.alive[p]).length} ont voté`;
    return { titre: 'Qui éliminer ?', sous: alive ? `Touche celui que tu soupçonnes. ${ont}.` : ont, gens, touche: alive ? (p) => g.send({ type: 'vote', pid: p }) : null };
  }

  function update(r, v) {
    el.dataset.m = modeDe(r);
    if (v.gid !== lastGid) { lastGid = v.gid; role.ferme(); chatTf.clear(); wolfTf.clear(); bar = null; }
    const me = g.me, alive = !!v.alive[me], fin = v.phase === 'end', nuit = v.phase === 'night';
    const key = `${v.gid}:${v.phase}:${v.day}`;
    if (key !== lastKey) role.ferme(); // nouvelle étape : le rôle se recache tout seul
    temps.set(fin ? 0 : v.deadline, v.total);
    quand.textContent = nuit ? 'Nuit' : fin ? 'Fin, jour' : 'Jour';
    no.textContent = v.day;
    const Ro = v.myRole ? ROLES[v.myRole] : null;
    if (Ro) role.set({ role: Ro, plus: v.myRole === 'loup' && v.wolves.length > 1 ? `Ta meute : ${v.wolves.filter((p) => p !== me).map(nm).join(', ')}` : '' });

    const sc = scene(r, v, me, alive);
    vil.maj({ nuit: nuit || (fin && v.winner === 'loups'), titre: sc.titre, sous: sc.sous || '', gens: sc.gens }, sc.touche ? (p) => { sc.touche(p); sfx.pop(); buzz(15); } : null);

    const nk = key + JSON.stringify(v.news);
    if (nk !== newsCle) { newsCle = nk; news.replaceChildren(...v.news.map((ev) => h('b', null, newsOf(ev, me)))); }
    const gauche = [
      Ro && !fin ? role.el : !Ro ? h('p', { class: 'jn-note' }, 'Tu regardes la partie.') : null,
      Ro && !alive && !fin ? mort : null, v.news.length && !nuit ? news : null, vil.el];
    const droite = [];
    if (nuit && alive && v.myRole === 'loup' && v.wolves.length > 1) {
      fillChat(wolfLog, v.wolfChat, me);
      patchChildren(meute, [meute.firstChild || h('h3', null, 'Entre loups'), wolfLog, wolfTf.form]);
      droite.push(meute);
    }
    if (!nuit) {
      // Les nouvelles du moment sont déjà en haut : pas besoin de les répéter dans la discussion.
      const fresh = new Set(fin ? [] : v.news.map((ev) => JSON.stringify(ev)));
      fillChat(chatLog, v.chat.filter((m) => !m.sys || !fresh.has(JSON.stringify(m.sys))), me);
      patchChildren(discute, [discute.firstChild || h('h3', null, 'Le village discute'), chatLog, alive && !fin ? chatTf.form : null]);
      droite.push(discute);
    }
    if (v.phase === 'day' && Object.keys(v.votes).length) {
      votes.replaceChildren(h('h3', null, 'Les votes'), h('div', { class: 'jn-votes' }, Object.entries(v.votes).map(([x, t]) => h('span', null, `${nm(x)} → ${nm(t)}`))));
      droite.push(votes);
    }
    if (v.seen && v.seen.length) {
      visions.replaceChildren(h('h3', null, 'Tes visions'), ...v.seen.map((x) => h('p', null, `Nuit ${x.day} : ${nm(x.pid)} est ${R(x.role)}`)));
      droite.push(visions);
    }
    if (fin) droite.push((bar || (bar = g.hostBar())));
    else if (g.isHost) droite.push(passer);

    if (key !== lastKey) {
      if (nuit) { sfx.swoosh(); if (alive && ['loup', 'voyante', 'docteur'].includes(v.myRole)) buzz([40, 30, 80]); }
      if (v.phase === 'day') { sfx.go(); buzz(30); }
      if (fin) sfx.fanfare();
      lastKey = key;
    }
    const lm = v.chat.length ? v.chat[v.chat.length - 1].id : 0;
    if (lm > lastMsg && lastMsg && v.phase === 'day') sfx.tick();
    lastMsg = lm;
    if (!el.isConnected) root.replaceChildren(el);
    deux.patch(gauche, droite);
  }

  return { update, destroy() { temps.stop(); vil.destroy(); } };
}
