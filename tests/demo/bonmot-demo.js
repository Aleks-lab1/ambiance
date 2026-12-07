// Page de test du Bon Mot en ligne, sans réseau : ce téléphone est le chef de la partie (il fait tourner la
// logique de l'hôte, comme dans un vrai salon) et joue contre de faux joueurs qui écrivent lettre par lettre.
// Si la page est dans un cadre (page de test : téléphone + télé), la vue télé est envoyée au cadre parent
// (postMessage), qui la passe à tele.html. Hors appli : rien n'est publié, rien ne passe par Internet.
import { h, setText, seg, toast } from '../../js/ui.js';
import { applyTheme } from '../../js/themes.js';
import { sfx } from '../../js/sfx.js';
import { get, set, getName } from '../../js/store.js';
import bonmot, { curPid } from '../../js/online/bonmot.js';
import { loadDico, makeThemes, normWord } from '../../js/bonmot-core.js';
import THEMES from '../../js/data/bonmot-themes.js';

const G = bonmot;
applyTheme();
document.addEventListener('pointerdown', () => sfx.unlock(), { once: true });

const BOTS = ['Léa', 'Hugo', 'Inès', 'Malik'];
// Niveau des faux joueurs : chance de trouver (moins quand c'est dur), temps de réflexion, vitesse de frappe.
const SKILLS = {
  debutant: { label: 'Débutants', ok: 0.62, think: [1600, 4200], key: [150, 330], slip: 0.35 },
  moyen: { label: 'Moyens', ok: 0.8, think: [900, 2800], key: [110, 250], slip: 0.2 },
  fort: { label: 'Forts', ok: 0.93, think: [500, 1600], key: [70, 160], slip: 0.08 },
};
const themes = makeThemes(THEMES);
let dico = null;
loadDico().then((d) => { dico = d; });

const app = document.getElementById('app');
const opts = { bots: 2, skill: 'moyen', name: getName() || 'Alex', ...get('demo-bonmot', {}) };
let st = { ...G.defaults, ...get('demo-bonmot-st', {}) };
const save = () => { set('demo-bonmot', opts); set('demo-bonmot-st', st); };

let room = null, s = null, ui = null, iv = null, game = 0;
const api = { now: () => Date.now(), relay() {}, sendTo() {}, toastAll: (m) => toast(m) };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = ([a, b]) => a + Math.random() * (b - a);
const isBot = (pid) => pid && pid !== 'A';
const nameOf = (pid) => (room && room.players.find((p) => p.pid === pid)?.name) || '?';

// ---------------- Salon ----------------
function lobby() {
  stop();
  const players = h('div', { class: 'chips' });
  const showPlayers = () => {
    players.replaceChildren(
      h('span', { class: 'chip on' }, `👑 ${opts.name || 'Alex'}`),
      ...BOTS.slice(0, opts.bots).map((n) => h('span', { class: 'chip' }, `🤖 ${n}`)));
    // La télé montre le salon avec les joueurs.
    room = { code: 'TEST', host: 'A', players: [opts.name || 'Alex', ...BOTS.slice(0, opts.bots)].map((name, i) => ({ pid: 'ABCDE'[i], name, score: 0, on: true })) };
    tellTv(null);
  };
  showPlayers();
  const name = h('input', { class: 'input', value: opts.name, maxlength: 16, placeholder: 'Ton prénom', oninput: () => { opts.name = name.value.trim() || 'Alex'; save(); showPlayers(); } });
  const form = G.settingsForm(st, (patch) => { Object.assign(st, patch); save(); });
  app.replaceChildren(h('div', { class: 'screen demo' },
    h('div', { class: 'topbar' }, h('span', { class: 'emo' }, '🔠'), h('h1', null, 'Le Bon Mot · salon de test')),
    h('p', { class: 'muted small' }, 'Tu es le chef de la partie. Les faux joueurs écrivent lettre par lettre dans le cadre, comme de vrais joueurs sur leur téléphone. Rien ne passe par Internet.'),
    h('div', { class: 'panel col' },
      h('label', { class: 'field' }, 'Ton prénom', name),
      h('label', { class: 'field' }, 'Faux joueurs', seg([0, 1, 2, 3, 4].map((n) => ({ value: n, label: n ? '🤖 ' + n : 'Seul' })), opts.bots, (v) => { opts.bots = v; save(); showPlayers(); })),
      h('label', { class: 'field' }, 'Leur niveau', seg(Object.entries(SKILLS).map(([value, k]) => ({ value, label: k.label })), opts.skill, (v) => { opts.skill = v; save(); })),
      players),
    h('div', { class: 'panel' }, form),
    h('button', { class: 'btn btn-primary btn-block', onclick: start }, '▶ Lancer la partie')));
}

// ---------------- Partie ----------------
function start() {
  stop();
  sfx.unlock();
  game++;
  const names = [opts.name || 'Alex', ...BOTS.slice(0, opts.bots)];
  room = { code: 'TEST', host: 'A', tvHost: false, players: names.map((name, i) => ({ pid: 'ABCDE'[i], name, score: 0, on: true })) };
  s = G.init(room, { ...st }, api);
  const root = h('div', { class: 'col grow', style: { gap: '14px' } });
  const quit = h('button', { class: 'icon-btn', 'aria-label': 'Retour au salon', onclick: lobby }, '←');
  app.replaceChildren(h('div', { class: 'screen' }, h('div', { class: 'topbar' }, quit, h('span', { class: 'emo' }, '🔠'), h('h1', null, 'Le Bon Mot')), root));
  ui = G.mount(root, {
    me: 'A', isHost: true, hotseat: false, room, now: () => Date.now(), nameOf,
    send: (a) => act('A', a),
    hostBar: () => h('div', { class: 'row', style: { gap: '8px' } },
      h('button', { class: 'btn btn-primary grow', onclick: start }, '🔁 Rejouer'),
      h('button', { class: 'btn grow', onclick: lobby }, '⚙️ Réglages')),
  });
  push();
  iv = setInterval(() => { try { if (G.tick(room, s, api)) push(); } catch (e) { console.error(e); } }, 250);
}

function stop() {
  clearInterval(iv); iv = null;
  if (ui) { try { ui.destroy(); } catch { /* */ } ui = null; }
  s = null;
}

function act(pid, a) {
  if (!s) return;
  let ok = false;
  try { ok = G.action(room, s, pid, a, api); } catch (e) { console.error(e); }
  if (ok) push();
}

function push() {
  if (!s || !ui) return;
  ui.update(room, G.view(room, s, 'A'));
  tellTv(G.tv(room, s));
  botTurn();
}

// Vue télé : envoyée au cadre parent, qui l'affiche dans tele.html (copie : la vue partage les tableaux de l'état).
function tellTv(v) {
  if (window.parent === window) return;
  try {
    window.parent.postMessage({ demo: 'tv', id: G.id, v: v ? JSON.parse(JSON.stringify(v)) : null,
      room: room && { code: room.code, host: room.host, players: room.players.map((p) => ({ ...p })) } }, '*');
  } catch (e) { console.warn(e); }
}

// ---------------- Faux joueurs ----------------
let botKey = null;
function botTurn() {
  if (!s || s.phase === 'end' || s.phase === 'loading') return;
  const pid = curPid(s);
  if (!isBot(pid)) return;
  const key = `${game}:${s.gid}:${s.phase}:${s.n}`;
  if (key === botKey) return;
  botKey = key;
  if (s.phase === 'pick') botPick(pid, key);
  else if (s.phase === 'play') botPlay(pid, key);
}
const still = (pid, key, phase) => s && `${game}:${s.gid}:${s.phase}:${s.n}` === key && s.phase === phase && curPid(s) === pid;

async function botPick(pid, key) {
  await sleep(rnd([900, 2200]));
  if (!still(pid, key, 'pick')) return;
  const c = 'abcdefgilmnoprstv'[Math.floor(Math.random() * 17)];
  act(pid, { type: 'pick', c });
}

// Ce que le faux joueur tape pour écrire `word` (sans les lettres déjà posées en tuiles).
function toType(word, letters, pos) {
  const low = word.toLowerCase();
  const w = normWord(low).length === low.length ? low : normWord(low);
  if (pos === 'start') return w.slice(letters.length);
  if (pos === 'end') return w.slice(0, w.length - letters.length);
  return w;
}

async function botPlay(pid, key) {
  const k = SKILLS[opts.skill] || SKILLS.moyen;
  const ok = () => still(pid, key, 'play');
  const letters = s.letters, pos = s.pos, level = s.level || 0;
  let typed = '';
  const typeOut = async (txt) => {
    for (const ch of txt) {
      await sleep(rnd(k.key) * (Math.random() < 0.12 ? 2.6 : 1));
      if (!ok()) return false;
      typed += ch;
      act(pid, { type: 'typing', v: typed });
    }
    return true;
  };
  const erase = async () => {
    while (typed) {
      await sleep(rnd([60, 120]));
      if (!ok()) return false;
      typed = typed.slice(0, -1);
      act(pid, { type: 'typing', v: typed });
    }
    return true;
  };
  await sleep(rnd(k.think) * (1 + level * 0.35));
  if (!ok()) return;
  const pool = s.theme ? themes.examples(s.theme, letters, pos, s.used, 4) : dico ? dico.examples(letters, pos, s.used, 4) : [];
  const success = pool.length && Math.random() < k.ok - level * 0.09;
  if (success) {
    // Fausse piste de temps en temps : 2 ou 3 lettres, puis il efface.
    if (Math.random() < k.slip) {
      const other = pool[pool.length - 1];
      if (!(await typeOut(toType(other, letters, pos).slice(0, 2 + Math.floor(Math.random() * 2))))) return;
      await sleep(rnd([300, 700]));
      if (!(await erase())) return;
    }
    const target = toType(pool[0], letters, pos);
    if (!(await typeOut(target))) return;
    await sleep(rnd([200, 550]));
    if (ok()) act(pid, { type: 'word', v: typed });
    return;
  }
  // Il sèche : il commence un mot, efface, propose parfois un mot qui n'existe pas (−3 s), puis la bombe explose.
  const junk = 'aeioulnrst';
  const fake = Array.from({ length: 3 + Math.floor(Math.random() * 3) }, () => junk[Math.floor(Math.random() * junk.length)]).join('');
  if (!(await typeOut(fake.slice(0, 2)))) return;
  await sleep(rnd([600, 1400]));
  if (!(await erase())) return;
  if (Math.random() < 0.5) {
    await sleep(rnd([500, 1500]));
    if (!(await typeOut(fake))) return;
    await sleep(rnd([300, 600]));
    if (!ok()) return;
    act(pid, { type: 'word', v: typed });
    await sleep(rnd([700, 1200]));
    await erase();
  }
}

lobby();
