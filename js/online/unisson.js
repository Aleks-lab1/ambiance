// À l'unisson (en ligne) : un thème s'affiche, chacun écrit UNE réponse en secret.
// On marque autant de points que de joueurs qui ont écrit la même chose. Les « moutons noirs » sont seuls.
import { h, uid, seg, levenshtein, setText } from '../ui.js';
import { drawNew, TV_PID, tvStage, tvSay, textForm, endScreen } from './kit.js';
import { levelPicker } from '../common.js';
import { monde, modeDe, barreTemps, remplir, pluriel } from '../partie.js';
import { pre } from '../troupeau-vue.js';
import { sfx, buzz } from '../sfx.js';
import { softNorm } from '../race-core.js';
import DATA from '../data/unisson.js';

const LEVELS = [
  { id: 'fun', name: 'Classique', emoji: '🤝', desc: 'Des thèmes pour tout le monde.' },
  { id: 'hot', name: 'Hot', emoji: '🔥', desc: 'Amour et séduction, réservé aux adultes.', adult: true },
];
const REVEAL_MS = 14000;
const player = (room, pid) => room.players.find((p) => p.pid === pid);
// « Chats », « chat », « Le chat » : même réponse.
const key = (s) => { const k = softNorm(s).replace(/ /g, ''); return k.length > 3 ? k.replace(/[sx]$/, '') : k; };

function group(answers) {
  const groups = [];
  for (const [pid, text] of Object.entries(answers)) {
    const k = key(text);
    if (!k) continue;
    let g = groups.find((x) => x.k === k || (k.length >= 5 && Math.abs(x.k.length - k.length) <= 1 && levenshtein(x.k, k) <= 1));
    if (!g) { g = { k, text, pids: [] }; groups.push(g); }
    g.pids.push(pid);
  }
  return groups.sort((a, b) => b.pids.length - a.pids.length);
}

const unisson = {
  id: 'unisson',
  name: 'Herd Mentality',
  short: 'Répondez tous pareil',
  emoji: '🤝',
  minPlayers: 3,
  neuf: true, // style de l'accueil dans la partie, aussi à la télé (.tv.neuf)
  defaults: { rounds: 8, time: 25, levels: ['fun'] },

  settingsForm(st, set) {
    const sel = new Set((st.levels || []).filter((l) => LEVELS.some((x) => x.id === l)));
    if (!sel.size) sel.add('fun');
    set({ levels: [...sel] });
    return h('div', { class: 'col' },
      h('label', { class: 'field' }, 'Nombre de manches', seg([5, 8, 12].map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v }))),
      h('label', { class: 'field' }, 'Temps pour répondre', seg([15, 25, 40].map((n) => ({ value: n, label: n + ' s' })), st.time, (v) => set({ time: v }))),
      h('p', { class: 'muted small' }, 'Thèmes'),
      levelPicker(LEVELS, sel, (s) => set({ levels: [...s] })));
  },

  init(room, st) {
    const lv = (st.levels || ['fun']).filter((l) => DATA[l]);
    const lvs = (lv.length ? lv : ['fun']).slice().sort();
    const s = { gid: uid(), st, all: lvs.flatMap((l) => DATA[l]), key: 'on:unisson:' + lvs, round: 0, phase: 'write' };
    next(room, s);
    return s;
  },

  action(room, s, pid, a) {
    if (a.type === 'next' && pid === room.host) {
      if (s.phase === 'write') { reveal(room, s); return true; }
      if (s.phase === 'reveal') { next(room, s); return true; }
      return false;
    }
    if (a.type !== 'answer' || s.phase !== 'write' || !player(room, pid)) return false;
    const t = String(a.v || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!t) return false;
    s.answers[pid] = t;
    const active = room.players.filter((p) => p.on).map((p) => p.pid);
    if (active.every((p) => s.answers[p])) reveal(room, s);
    return true;
  },

  tick(room, s) {
    const now = Date.now();
    if (s.phase === 'write' && now >= s.deadline) { reveal(room, s); return true; }
    if (s.phase === 'reveal' && now >= s.deadline) { next(room, s); return true; }
    return false;
  },

  onLeave(room, s) {
    if (s.phase !== 'write') return;
    const active = room.players.filter((p) => p.on).map((p) => p.pid);
    if (active.length && active.every((p) => s.answers[p])) reveal(room, s);
  },

  view(room, s, pid) {
    return {
      gid: s.gid, phase: s.phase, round: s.round, rounds: s.st.rounds, prompt: s.prompt, deadline: s.deadline, time: s.st.time,
      answered: Object.keys(s.answers), mine: s.answers[pid] || null,
      groups: s.phase === 'reveal' ? s.groups : null, gains: s.phase === 'reveal' ? s.gains : null,
    };
  },

  // Écran télé : le thème en grand, le troupeau dans le pré ; à la révélation, chacun rejoint ceux qui ont répondu comme lui.
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const temps = barreTemps(g), slot = h('div', { class: 'tr-carte' }), le = pre({ grand: true }), say = tvSay();
    const st = tvStage(root, temps.el, slot, say.el, le.el);
    let lastKey = null;
    return {
      update(r, v) {
        if (st.end(r, v.phase === 'end')) { temps.set(0); lastKey = null; return; }
        const k = `${v.gid}:${v.round}:${v.phase}`;
        temps.set(v.phase === 'write' ? v.deadline : 0, v.time * 1000);
        remplir(slot, `${v.gid}:${v.round}`, () => carte(v));
        le.maj(r.players.filter((p) => p.on), troupeaux(r, v), { faits: v.answered, nom: g.nameOf });
        say.set(v.phase === 'write' ? 'Écrivez la même chose que les autres !' : bilan(v)[0]);
        if (k !== lastKey) { if (v.phase === 'write') sfx.go(); else { sfx.end(); reagir(le, v); } }
        lastKey = k;
      },
      destroy() { temps.stop(); le.destroy(); },
    };
  },
  mount(root, g) {
    const temps = barreTemps(g), slot = h('div', { class: 'tr-carte' }), le = pre(), dock = h('div', { class: 'host-dock' });
    const titre = h('h2'), sous = h('p'), dit = h('div', { class: 'pt-dit', 'aria-live': 'polite' }, titre, sous), mienne = h('p', { class: 'df-mienne' });
    const tf = textForm({ placeholder: 'Un mot ou deux…', max: 40, button: 'Valider', onSubmit: (t) => { g.send({ type: 'answer', v: t }); sfx.pop(); buzz(15); } });
    const bouton = h('button', { class: 'btn', onclick: () => g.send({ type: 'next' }) });
    const ecran = h('div', { class: 'hm' }, h('div', { class: 'hm-g' }, slot, dit, tf.form, mienne), h('div', { class: 'hm-d' }, le.el, dock));
    const jn = monde('online', temps.el, ecran);
    root.append(jn);
    let v = null, lastKey = null, lastTick = null, fini = false;
    const iv = setInterval(() => {
      if (!v || v.phase !== 'write') return;
      const sec = Math.ceil((v.deadline - g.now()) / 1000);
      if (sec <= 3 && sec > 0 && sec !== lastTick) { lastTick = sec; sfx.tick(); }
    }, 200);
    return {
      update(r, view) {
        v = view;
        jn.dataset.m = modeDe(r);
        const k = `${v.gid}:${v.round}:${v.phase}`, frais = k !== lastKey, ecrire = v.phase === 'write';
        lastKey = k;
        if (v.phase === 'end') { temps.set(0); fini = true; jn.replaceChildren(...endScreen(r, g)); return; }
        if (fini) { fini = false; jn.replaceChildren(temps.el, ecran); }
        const me = r.players.find((p) => p.pid === g.me);
        ecran.dataset.phase = v.phase;
        temps.set(ecrire ? v.deadline : 0, v.time * 1000);
        remplir(slot, `${v.gid}:${v.round}`, () => carte(v));
        if (frais && ecrire) tf.clear();
        tf.form.hidden = !ecrire || !!v.mine;
        mienne.textContent = ecrire && v.mine ? `Ta réponse : ${v.mine}` : '';
        const [t, s] = ecrire ? ['', v.mine ? 'On attend les autres…' : 'Réponds comme la majorité !'] : bilan(v, g.me);
        titre.hidden = !t;
        if (titre.textContent !== t) titre.textContent = t;
        const ss = s + (!ecrire && me ? ` Tu as ${pluriel(me.score, 'point')}.` : '');
        if (sous.textContent !== ss) sous.textContent = ss;
        le.maj(r.players.filter((p) => p.on), troupeaux(r, v), { faits: v.answered, nom: (pid) => (pid === g.me ? 'Toi' : g.nameOf(pid)), moi: g.me });
        dock.hidden = !g.isHost;
        bouton.className = 'btn ' + (ecrire ? '' : 'btn-primary btn-big');
        setText(bouton, ecrire ? 'Révéler maintenant' : 'Manche suivante');
        if (!bouton.parentNode) dock.append(bouton);
        if (!frais) return;
        if (ecrire) { lastTick = null; sfx.go(); return; }
        reagir(le, v);
        if (v.gains[g.me]) { sfx.ok(); buzz(40); } else sfx.bad();
      },
      destroy() { clearInterval(iv); temps.stop(); le.destroy(); },
    };
  },
};

const carte = (v) => h('div', { class: 'qcard anim' }, h('span', { class: 'jn-theme' }, `Manche ${v.round} sur ${v.rounds}`), h('div', { class: 'big' }, v.prompt));

/** Les enclos de la révélation : du plus grand groupe aux moutons noirs, puis ceux qui n'ont rien écrit. */
function troupeaux(r, v) {
  if (v.phase !== 'reveal') return null;
  const lone = v.groups.length > 1 && v.groups[0].pids.length > 1; // un vrai troupeau : les autres sont des moutons noirs
  const muets = r.players.filter((p) => p.on && !v.groups.some((x) => x.pids.includes(p.pid))).map((p) => p.pid);
  return [...v.groups.map((x) => ({ text: x.text, pids: x.pids, seul: x.pids.length < 2, note: x.pids.length > 1 ? `+${x.pids.length - 1} chacun` : lone ? 'Mouton noir' : '' })),
    ...(muets.length ? [{ text: 'Sans réponse', pids: muets, muet: true }] : [])];
}
/** [ce qui s'est passé, ce que j'y gagne] */
function bilan(v, moi = null) {
  const n = v.groups.length ? v.groups[0].pids.length : 0;
  const g = v.gains[moi];
  return [n > 1 ? `${n} dans le même troupeau !` : v.groups.length ? 'Que des moutons noirs !' : 'Personne n\'a répondu !', g ? `+${pluriel(g, 'point')} pour toi.` : g === 0 ? 'Rien pour toi.' : 'Tu n\'as pas répondu.'];
}
function reagir(le, v) {
  setTimeout(() => { le.saute(Object.keys(v.gains).filter((p) => v.gains[p])); if (v.groups.length > 1 && v.groups[0].pids.length > 1) le.triste(Object.keys(v.gains).filter((p) => !v.gains[p])); }, 800);
}

function next(room, s) {
  s.round++;
  if (s.round > s.st.rounds) { s.phase = 'end'; return; }
  s.prompt = drawNew(s, s.key, s.all);
  s.answers = {};
  s.phase = 'write';
  s.deadline = Date.now() + s.st.time * 1000;
}

function reveal(room, s) {
  s.groups = group(s.answers).map((gr) => ({ text: gr.text, pids: gr.pids }));
  s.gains = {};
  for (const gr of s.groups) {
    const pts = gr.pids.length - 1;
    for (const pid of gr.pids) {
      s.gains[pid] = pts;
      const p = player(room, pid);
      if (p) p.score += pts;
    }
  }
  s.phase = 'reveal';
  s.deadline = Date.now() + REVEAL_MS;
}

export default unisson;
