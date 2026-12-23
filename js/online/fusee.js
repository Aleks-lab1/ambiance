// La Fusée : tout le monde est à bord, la fusée monte d'étage en étage et les points avec. À chaque étage, chacun choisit en
// secret : sauter (il garde les points de l'étage) ou rester (l'étage suivant vaut plus). Mais elle peut exploser à chaque
// montée, et ceux qui sont encore à bord n'ont rien. Le dernier à bord a un bonus ; ceux qui ont sauté parient sur l'explosion.
// Pensé pour les vieilles télés et les mauvaises connexions : rien en temps réel, un seul petit message par joueur et par étage,
// un choix arrivé un peu en retard (RETARD) compte encore, et seulement `transform` et `opacity` à l'écran.
import { h, uid, seg, setText } from '../ui.js';
import { monde, modeDe, rangTetes, figures, remplir, pluriel, liste } from '../partie.js';
import { TV_PID, tvTimer, tvStage, tvSay, endScreen, cote, addScore, oups, playerOf } from './kit.js';
import { secouer } from '../secousse.js';
import { sfx, buzz } from '../sfx.js';

// Chiffres PROVISOIRES. À ces risques, sauter à l'étage 5, 6, 7 ou viser la Lune rapporte autant en moyenne (≈ 4 points).
export const POINTS = [1, 2, 3, 5, 7, 10, 14, 20]; // ce que vaut chaque étage ; le dernier est la Lune
export const DANGER = [8, 12, 16, 20, 24, 28, 32]; // risque d'exploser en quittant l'étage 1, 2… 7 (%)
const LUNE = POINTS.length;
const SEUL = 3; // bonus du dernier à bord (saut réussi ou Lune)
const INTRO = 5000, SUSPENSE = 3200, BILAN = 8000; // étapes sans choix (ms)
const RETARD = 1500; // après la fin du chrono, les choix encore en route sont acceptés (ms)

/** Étage que la fusée ne quittera pas (elle explose en le quittant), ou LUNE si elle va jusqu'au bout. Secret jusqu'à la fin du vol. */
function tirerRupture() {
  for (let e = 1; e < LUNE; e++) if (Math.random() * 100 < DANGER[e - 1]) return e;
  return LUNE;
}
/** Points d'un pari : plus il est fait tôt, plus il reste d'étages possibles, plus il rapporte (1 à 4). */
const valeurPari = (etage) => Math.max(1, Math.min(4, LUNE - etage));
const la = (room, pid) => !!(playerOf(room, pid) || {}).on;
const nomEtage = (e) => (e >= LUNE ? 'la Lune' : `l'étage ${e}`);

function decollage(room, s) {
  s.manche++;
  const on = room.players.filter((p) => p.on);
  const bord = (on.length > 1 ? on : room.players).map((p) => p.pid);
  Object.assign(s, { phase: 'intro', etage: 0, rupture: tirerRupture(), bord, depart: bord.length, choix: {}, sauts: {}, paris: {}, sauteurs: [], bilan: null, deadline: 0, until: Date.now() + INTRO });
}
function etageSuivant(s) {
  s.etage++;
  Object.assign(s, { phase: 'choix', choix: {}, sauteurs: [], until: 0, deadline: Date.now() + s.st.time * 1000 });
}
const tousPrets = (room, s) => s.bord.filter((p) => la(room, p)).every((p) => s.choix[p]);
const gain = (s) => POINTS[s.etage - 1] + (s.bord.length === 1 && s.depart > 1 ? SEUL : 0);

/** Fin du temps de choix : les sauteurs gardent leurs points. Un joueur déconnecté saute (une panne ne fait rien perdre). */
function sauter(room, s) {
  s.bord = s.bord.filter((p) => playerOf(room, p));
  s.sauteurs = s.bord.filter((p) => s.choix[p] === 'saute' || !la(room, p));
  const pts = gain(s);
  for (const p of s.sauteurs) { s.sauts[p] = { etage: s.etage, pts, seul: pts > POINTS[s.etage - 1] }; addScore(room, p, pts); }
  s.bord = s.bord.filter((p) => !s.sauteurs.includes(p));
  s.phase = 'saut'; s.deadline = 0; s.until = Date.now() + SUSPENSE;
}
function finVol(room, s, comment) { // comment : 'boum' (explosion), 'lune' (arrivés), 'vide' (plus personne à bord)
  const perdus = comment === 'boum' ? s.bord : [];
  for (const p of perdus) oups(room, p);
  const arrives = comment === 'lune' ? s.bord : [], pts = comment === 'lune' ? gain(s) : 0;
  for (const p of arrives) addScore(room, p, pts);
  const paris = Object.keys(s.paris).filter((p) => s.paris[p].etage === s.rupture).map((p) => ({ pid: p, pts: s.paris[p].pts }));
  for (const p of paris) addScore(room, p.pid, p.pts);
  s.bilan = { comment, perdus, arrives, pts, paris, rupture: s.rupture };
  s.phase = 'fin'; s.until = Date.now() + BILAN;
}
function suivant(room, s) {
  if (s.phase === 'intro') etageSuivant(s);
  else if (s.phase === 'saut') {
    if (!s.bord.length) finVol(room, s, 'vide');
    else if (s.etage >= s.rupture) finVol(room, s, 'boum');
    else if (s.etage + 1 === LUNE) { s.etage++; finVol(room, s, 'lune'); } else etageSuivant(s);
  } else if (s.phase === 'fin') { if (s.manche >= s.st.rounds) s.phase = 'end'; else decollage(room, s); } else return false;
  return true;
}

// ---------- La fusée dans le ciel (téléphone et télé) ----------
const FUSEE = `<svg viewBox="0 0 100 150" aria-hidden="true"><g stroke="#26114f" stroke-width="4" stroke-linejoin="round">
<g class="fu-flamme"><path d="M35 112C31 130 42 134 50 149 58 134 69 130 65 112Z" fill="#ff9f1c"/><path d="M42 112C40 123 46 126 50 135 54 126 60 123 58 112Z" fill="#ffe066" stroke="none"/></g>
<path d="M29 74 10 101 12 119 34 106ZM71 74 90 101 88 119 66 106Z" fill="#ff5a6e"/>
<path d="M50 4C73 25 78 62 68 112H32C22 62 27 25 50 4Z" fill="#fff"/><path d="M50 4C60 13 66 24 69.500 37H30.500C34 24 40 13 50 4Z" fill="#ff5a6e"/>
<circle cx="50" cy="60" r="13" fill="#6bd0ff"/><path d="M42 57A9 9 0 0 1 51 51" fill="none" stroke="#fff" stroke-linecap="round"/><path d="M32 95H68" fill="none"/></g></svg>`;
const BOUM = `<svg viewBox="-100 -100 200 200" aria-hidden="true">${[[96, '#ff5a3c', 4], [74, '#ff9f1c', 0], [48, '#ffe066', 0]].map(([r, c, t]) => `<path d="M${Array.from({ length: 24 }, (_, i) => { const a = i * Math.PI / 12, k = i % 2 ? r * 0.66 : r; return `${(Math.sin(a) * k).toFixed(1)} ${(-Math.cos(a) * k).toFixed(1)}`; }).join('L')}Z" fill="${c}" stroke="#26114f" stroke-width="${t}" stroke-linejoin="round"/>`).join('')}</svg>`;
const TOILE = '<svg viewBox="0 0 60 60" aria-hidden="true"><path d="M4 27 27 58M56 27 33 58M30 27V58" stroke="#26114f" stroke-width="2"/><path d="M3 28C3 12 15 3 30 3S57 12 57 28C50 22 44 22 39 28 34 22 26 22 21 28 16 22 10 22 3 28Z" fill="#ff5a6e" stroke="#26114f" stroke-width="3" stroke-linejoin="round"/></svg>';

/** Le ciel : la fusée reste au milieu, le décor descend d'un étage à chaque montée. { el, maj(v, room), destroy() } */
function ciel() {
  const figs = figures({ tete: true });
  const decor = h('div', { class: 'fu-decor' }, h('i', { class: 'fu-sol' }), h('i', { class: 'fu-lune' }),
    ...[[1, 6], [1, 58], [2, 22], [3, 4], [3, 60]].map(([e, x]) => h('i', { class: 'fu-nuage', style: { '--i': e, left: x + '%' } })),
    ...[[4, 12], [5, 74], [5, 30], [6, 8], [6, 62], [7, 24], [7, 80], [8, 6]].map(([e, x]) => h('i', { class: 'fu-etoile', style: { '--i': e, left: x + '%' } })),
    ...POINTS.map((n, k) => h('span', { class: 'fu-etage', style: { '--i': k + 1 } }, h('b', null, (k + 1 === LUNE ? '🌙 +' : '+') + n))));
  const fusee = h('div', { class: 'fu-fusee', html: FUSEE }), boum = h('div', { class: 'fu-boum' }, h('div', { html: BOUM }), h('b', null, 'BOUM !')), gens = h('div', { class: 'fu-gens' });
  const el = h('div', { class: 'fu-ciel', 'aria-hidden': 'true' }, h('i', { class: 'fu-nuit' }), decor, fusee, boum, gens);
  let avant = null;
  return {
    el,
    maj(v, room) {
      const etape = [v.gid, v.manche, v.etage, v.phase].join(':');
      if (etape === avant) return;
      const repart = avant && v.phase === 'intro';
      avant = etape;
      const explose = v.phase === 'fin' && v.bilan.comment === 'boum';
      el.classList.toggle('sec', !!repart); // nouveau vol : retour au sol sans redescendre tous les étages
      el.style.setProperty('--e', v.etage);
      if (repart) { void el.offsetWidth; el.classList.remove('sec'); }
      el.dataset.p = v.phase;
      el.dataset.b = v.bilan ? v.bilan.comment : '';
      const qui = v.phase === 'saut' ? v.sauteurs : explose ? v.bilan.perdus : v.phase === 'fin' ? v.bilan.arrives : [];
      const n = Math.min(qui.length, v.phase === 'saut' ? 6 : 10);
      remplir(gens, etape, () => qui.slice(0, n).map((pid, i) => {
        const p = playerOf(room, pid), a = ((i + 0.5) / n) * Math.PI * 2;
        if (!p) return null;
        // Parachutes (6 au plus) : de chaque côté de la fusée ; explosion : têtes projetées tout autour ; Lune : en rang devant.
        const x = v.phase === 'saut' ? (i % 2 ? [66, 80, 74] : [22, 6, 12])[i >> 1] : explose ? 46 + Math.sin(a) * 34 : 46 + (i - (n - 1) / 2) * Math.min(12, 84 / n);
        const y = v.phase === 'saut' ? (i >> 1) * 21 : explose ? 42 - Math.cos(a) * 33 : 74;
        return h('span', { class: v.phase === 'saut' ? 'fu-para' : explose ? 'fu-ejecte' : 'fu-pose', style: { left: x + '%', top: y + '%' } }, v.phase === 'saut' ? h('span', { class: 'fu-toile', html: TOILE }) : null, figs.fig(p));
      }));
      if (explose) secouer(el, 0.9);
    },
    destroy: figs.destroy,
  };
}
const combien = (v) => (v.bord.length === 1 && v.depart > 1 ? POINTS[v.etage - 1] + SEUL : POINTS[v.etage - 1]);

export const fuseeOnline = {
  id: 'fusee', name: 'La Fusée', short: 'Saute avant qu\'elle explose, mais pas trop tôt', emoji: '🚀', minPlayers: 2,
  tele: true, neuf: true,
  defaults: { rounds: 5, time: 10 },

  settingsForm: (st, set) => h('div', { class: 'col' },
    h('label', { class: 'field' }, 'Vols', seg([3, 5, 8].map((n) => ({ value: n, label: String(n) })), st.rounds, (v) => set({ rounds: v }))),
    h('label', { class: 'field' }, 'Temps pour choisir', seg([6, 10, 15].map((n) => ({ value: n, label: n + ' s' })), st.time, (v) => set({ time: v })))),

  init(room, st) {
    const s = { gid: uid(), st, manche: 0 };
    decollage(room, s);
    return s;
  },

  action(room, s, pid, a) {
    if (a.type === 'stop') { if (pid !== room.host || s.phase === 'end') return false; s.phase = 'end'; return true; }
    // Le chef ne peut ni couper un choix ni raccourcir le suspense.
    if (a.type === 'next') return pid === room.host && (s.phase === 'intro' || s.phase === 'fin') && suivant(room, s);
    if (s.phase !== 'choix') return false;
    if (a.type === 'choix') {
      // On peut changer d'avis tant que les autres réfléchissent.
      if (!s.bord.includes(pid) || (a.v !== 'saute' && a.v !== 'reste') || s.choix[pid] === a.v || a.e !== s.etage) return false;
      s.choix[pid] = a.v;
      if (tousPrets(room, s)) sauter(room, s);
      return true;
    }
    if (a.type === 'pari') {
      if (!playerOf(room, pid) || s.bord.includes(pid) || s.paris[pid] || !Number.isInteger(a.etage) || a.etage < s.etage || a.etage > LUNE) return false;
      s.paris[pid] = { etage: a.etage, pts: valeurPari(s.etage) };
      return true;
    }
    return false;
  },

  tick(room, s) {
    const now = Date.now();
    if (s.phase === 'choix') { if (now < s.deadline + RETARD) return false; sauter(room, s); return true; }
    return s.phase !== 'end' && now >= s.until ? suivant(room, s) : false;
  },

  // Arrivé avant le décollage : il monte. Plus tard : il attend au sol le vol suivant (il peut parier).
  onJoin(room, s, pid) { if (s.phase === 'intro' && !s.bord.includes(pid)) { s.bord.push(pid); s.depart++; } },
  onLeave(room, s) { if (s.phase === 'choix' && tousPrets(room, s)) sauter(room, s); },

  // L'étage où elle explose (`rupture`) ne part que dans le bilan ; les choix des autres, seulement une fois tout le monde prêt.
  view(room, s, pid) {
    return {
      gid: s.gid, phase: s.phase, manche: s.manche, manches: s.st.rounds, etage: s.etage, time: s.st.time, deadline: s.deadline, until: s.until,
      bord: s.bord, depart: s.depart, sauts: s.sauts, sauteurs: s.sauteurs, prets: s.phase === 'choix' ? Object.keys(s.choix) : [],
      mine: s.choix[pid] || null, pari: s.paris[pid] || null, bilan: s.phase === 'fin' ? s.bilan : null,
    };
  },

  mount(root, g) {
    const vol = h('span', { class: 'jn-no' }), etage = h('span', { class: 'pill' }), score = h('span', { class: 'pill' });
    const head = h('div', { class: 'row jn-tete-partie' }, vol, h('div', { class: 'grow' }), etage, score);
    const jauge = h('i'), secondes = h('span', { class: 'timer-num' });
    const temps = h('div', { class: 'jn-temps fu-temps' }, h('span', { class: 'jn-jauge' }, jauge), secondes);
    const scene = ciel(), dit = h('div', { class: 'slot' }), actions = h('div', { class: 'slot' }), chef = h('div', { class: 'col host-dock' }), final = h('div', { class: 'col' });
    const rang = rangTetes(), status = h('p', { class: 'status-line' });
    rang.el.append(status);
    const deux = cote([temps, scene.el, final], [dit, actions, rang.el, chef]);
    const el = monde('online', head, deux.el);
    root.append(el);
    let v = null, avant = null, tic = null;

    const iv = setInterval(compte, 200);
    function compte() {
      const choix = v && v.phase === 'choix';
      const left = choix ? Math.max(0, v.deadline - g.now()) : 0, sec = Math.ceil(left / 1000), low = choix && sec <= 3;
      jauge.style.transform = `scaleX(${choix ? Math.min(1, left / (v.time * 1000)) : 0})`;
      secondes.textContent = choix ? String(sec) : '';
      temps.classList.toggle('low', low);
      if (low && sec > 0 && sec !== tic) { tic = sec; if (v.bord.includes(g.me) && !v.mine) sfx.tick(); }
    }
    const bandeau = (titre, texte, ok) => h('div', { class: 'answer-reveal' + (ok ? ' ok' : '') }, h('strong', null, titre), texte ? h('span', null, texte) : null);
    const autres = (pids) => liste(pids.filter((p) => p !== g.me).map(g.nameOf));
    function message() {
      const moi = g.me, bord = v.bord.includes(moi), saut = v.sauts[moi];
      if (v.phase === 'intro') return bandeau(bord ? 'Tout le monde à bord !' : 'Tu montes au prochain vol', bord ? 'Saute quand tu veux pour garder les points. Si elle explose avec toi, tu n\'as rien.' : 'En attendant, parie sur l\'étage où elle explosera.');
      if (v.phase === 'saut') {
        const n = v.sauteurs.length, noms = autres(v.sauteurs), eux = noms ? `${noms} ${v.sauteurs.filter((p) => p !== moi).length > 1 ? 'sautent' : 'saute'}.` : '';
        if (v.sauteurs.includes(moi)) return bandeau(`Ouf, sauvé ! +${pluriel(saut.pts, 'point')}`, saut.seul ? `Dont ${SEUL} de bonus : tu étais le dernier à bord !` : eux, true);
        return bandeau(bord ? 'Accroche-toi…' : 'Va-t-elle tenir ?', eux || (n ? '' : 'Personne ne saute.'));
      }
      if (v.phase === 'fin') {
        const b = v.bilan, pari = b.paris.find((p) => p.pid === moi), bonus = pari ? ` Pari gagné : +${pluriel(pari.pts, 'point')}.` : '';
        const loin = b.comment === 'vide' ? (b.rupture >= LUNE ? 'Vide, elle est allée jusqu\'à la Lune !' : `Vide, elle a explosé en quittant ${nomEtage(b.rupture)}.`) : '';
        if (b.perdus.includes(moi)) return bandeau('💥 Tu étais à bord !', `Rien pour ce vol. ${POINTS[v.etage - 1]} ${v.etage > 1 ? 'points partent' : 'point part'} en fumée.`);
        if (b.arrives.includes(moi)) return bandeau(`🌙 Tu es sur la Lune ! +${pluriel(b.pts, 'point')}`, b.pts > POINTS[LUNE - 1] ? `Dont ${SEUL} de bonus : tu étais seul à bord !` : 'Quel courage !', true);
        const quoi = b.comment === 'boum' ? `💥 Elle explose avec ${autres(b.perdus)} !` : b.comment === 'lune' ? `🌙 ${autres(b.arrives)} sur la Lune !` : 'Tout le monde a sauté';
        return bandeau(quoi, `${loin}${saut ? ` Tu as sauté à temps : +${saut.pts}.` : ''}${bonus}`.trim(), !!(saut || pari));
      }
      return [];
    }
    function agir() {
      if (v.phase !== 'choix') return [];
      if (v.bord.includes(g.me)) {
        const b = (quoi, titre, sous) => h('button', { class: `fu-btn ${quoi}` + (v.mine === quoi ? ' on' : v.mine ? ' dim' : ''), 'aria-pressed': String(v.mine === quoi), onclick: () => { g.send({ type: 'choix', v: quoi, e: v.etage }); sfx.pop(); buzz(15); } }, h('b', null, titre), h('span', null, sous));
        const proche = v.etage + 1 === LUNE;
        return [h('div', { class: 'fu-choix' }, b('saute', 'Sauter', `+${pluriel(combien(v), 'point')}`), b('reste', 'Rester', `${proche ? 'La Lune' : 'Ensuite'} : +${POINTS[v.etage]}`)),
          h('p', { class: 'fu-danger' }, `Risque d'exploser en montant : ${DANGER[v.etage - 1]} %` + (v.bord.length === 1 && v.depart > 1 ? ` · Seul à bord : +${SEUL}` : ''))];
      }
      if (v.pari) return bandeau(v.pari.etage >= LUNE ? 'Tu paries qu\'elle ira sur la Lune' : `Tu paries sur ${nomEtage(v.pari.etage)}`, `+${pluriel(v.pari.pts, 'point')} si c'est juste.`);
      return h('div', { class: 'jn-carte' }, h('h3', null, 'Où va-t-elle exploser ?'), h('p', null, `Pari juste : +${pluriel(valeurPari(v.etage), 'point')}. Plus tard, ça rapporte moins.`),
        h('div', { class: 'fu-paris' }, POINTS.map((_, k) => k + 1).filter((e) => e >= v.etage).map((e) => h('button', { class: 'btn', 'aria-label': e === LUNE ? 'La Lune' : `Étage ${e}`, onclick: () => { g.send({ type: 'pari', etage: e }); sfx.pop(); buzz(15); } }, e === LUNE ? '🌙 Lune' : String(e)))));
    }

    return {
      update(room, vue) {
        v = vue;
        el.dataset.m = modeDe(room);
        const moi = playerOf(room, g.me), etape = [v.gid, v.manche, v.etage, v.phase].join(':');
        const neuf = etape !== avant; avant = etape;
        const fini = v.phase === 'end';
        for (const z of [head, temps, scene.el]) z.classList.toggle('hidden', fini);
        deux.seul(fini);
        rang.el.classList.toggle('hidden', v.phase !== 'choix');
        remplir(final, fini ? etape : '', () => (fini ? endScreen(room, g) : []));
        if (fini) { for (const z of [dit, actions, chef]) remplir(z, etape, () => []); return; }
        remplir(vol, v.manche + '/' + v.manches, () => ['Vol ', h('b', null, String(v.manche)), '/' + v.manches]);
        setText(etage, v.etage >= LUNE ? '🌙 Lune' : v.etage ? `Étage ${v.etage}/${LUNE}` : 'Au sol');
        setText(score, '🏆 ' + (moi ? moi.score : 0));
        compte();
        scene.maj(v, room);
        const bord = v.bord.includes(g.me);
        remplir(dit, etape + bord, message);
        remplir(actions, [etape, bord, v.mine, !!v.pari].join('|'), agir);
        if (v.phase === 'choix') {
          rang.set({ players: room.players.filter((p) => v.bord.includes(p.pid)) }, v.prets);
          setText(status, `${v.prets.length}/${v.bord.filter((p) => (playerOf(room, p) || {}).on).length} ont choisi`);
        }
        remplir(chef, etape + g.isHost, () => (g.isHost ? [
          v.phase === 'intro' || v.phase === 'fin' ? h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => g.send({ type: 'next' }) },
            v.phase === 'intro' ? '🚀 Décollage' : v.manche >= v.manches ? '🏆 Voir le classement' : 'Vol suivant →') : null,
          h('button', { class: 'btn btn-ghost btn-sm', 'aria-label': 'Terminer la partie', onclick: () => g.send({ type: 'stop' }) }, 'Terminer'),
        ] : []));
        if (neuf) {
          tic = null;
          if (v.phase === 'choix') sfx.swoosh();
          else if (v.phase === 'saut') { if (v.sauteurs.includes(g.me)) { sfx.ok(); buzz(40); } else if (bord) buzz([25, 60, 25, 60, 25, 60, 25]); }
          else if (v.phase === 'fin') { if (v.bilan.perdus.includes(g.me)) { sfx.boom(); buzz([90, 40, 160]); } else if (v.bilan.arrives.includes(g.me)) { sfx.fanfare(); buzz([40, 30, 80]); } }
        }
      },
      destroy() { clearInterval(iv); rang.destroy(); scene.destroy(); },
    };
  },

  // ---------- Télé : le ciel à gauche ; à droite l'étage, ce qui se passe et qui est où ----------
  tv(room, s) { return this.view(room, s, TV_PID); },
  tvMount(root, g) {
    const infos = h('span', { class: 'pill' }), reste = h('span', { class: 'pill' }), tm = tvTimer(g), scene = ciel(), figs = figures({ tete: true });
    const carte = h('div'), dit = tvSay(), arene = h('div', { class: 'qr-arene' });
    const stage = tvStage(root, h('div', { class: 'fu-scene' }, scene.el, h('div', { class: 'fu-cote' }, h('div', { class: 'tv-bar' }, infos, reste, h('div', { class: 'grow' }), tm.el), carte, dit.el, arene)));
    stage.main.classList.add('fu-tv');
    const jetons = new Map(); // pid → jeton, gardé d'une mise à jour à l'autre
    let avant = null;

    function peindre(room, v) {
      const ici = new Set(room.players.map((p) => p.pid)), perdus = v.bilan ? v.bilan.perdus : [], arrives = v.bilan ? v.bilan.arrives : [];
      for (const [pid, j] of jetons) if (!ici.has(pid)) { j.el.remove(); jetons.delete(pid); }
      arene.dataset.n = room.players.length > 8 ? 'plein' : '';
      for (const p of room.players) {
        let j = jetons.get(p.pid);
        const tete = figs.fig(p);
        if (!j) {
          j = { nom: h('b'), pts: h('span', { class: 'qr-mises' }) };
          j.el = h('div', { class: 'qr-j', 'data-pid': p.pid }, h('span', { class: 'qr-tete' }, tete, h('span', { class: 'qr-fantome' }, '💥')), j.nom, j.pts);
          jetons.set(p.pid, j);
          arene.append(j.el);
        }
        if (j.nom.textContent !== p.name) j.nom.textContent = p.name;
        const saut = v.sauts[p.pid], t = saut ? '+' + saut.pts : arrives.includes(p.pid) ? '+' + v.bilan.pts : '';
        if (j.pts.textContent !== t) j.pts.textContent = t;
        j.el.classList.toggle('mort', perdus.includes(p.pid));
        j.el.classList.toggle('fait', v.prets.includes(p.pid));
        j.el.classList.toggle('sol', !v.bord.includes(p.pid));
        j.el.classList.toggle('parti', !p.on);
      }
    }
    const noms = (pids, un, plusieurs) => (pids.length > 4 ? `${pids.length} joueurs ${plusieurs}` : `${liste(pids.map(g.nameOf))} ${pids.length > 1 ? plusieurs : un}`);
    function phrase(v) {
      if (v.phase === 'saut') return !v.sauteurs.length ? 'Personne ne saute… va-t-elle tenir ?' : noms(v.sauteurs, 'saute', 'sautent') + (v.bord.length ? ' ! Va-t-elle tenir ?' : ' !');
      if (v.phase !== 'fin') return '';
      const b = v.bilan;
      if (b.comment === 'boum') return `💥 ${noms(b.perdus, 'n\'a pas sauté', 'n\'ont pas sauté')} !`;
      if (b.comment === 'lune') return `🌙 ${noms(b.arrives, 'arrive', 'arrivent')} sur la Lune : +${b.pts} !`;
      return b.rupture >= LUNE ? 'Vide, elle est allée jusqu\'à la Lune !' : `Vide, elle a explosé en quittant ${nomEtage(b.rupture)} !`;
    }

    return {
      update(room, v) {
        if (stage.end(room, v.phase === 'end')) { tm.set(0); avant = null; return; }
        const etape = [v.gid, v.manche, v.etage, v.phase].join(':'), neuf = etape !== avant; avant = etape;
        setText(infos, `🚀 Vol ${v.manche}/${v.manches}`);
        setText(reste, `👥 ${v.phase === 'fin' ? 0 : v.bord.length} à bord`);
        reste.classList.toggle('hidden', v.phase === 'fin');
        tm.set(v.phase === 'choix' ? v.deadline : 0);
        scene.maj(v, room);
        peindre(room, v);
        remplir(carte, [v.gid, v.manche, v.phase === 'fin' ? 'fin' : v.etage, v.bord.length === 1].join(':'), () => {
          const c = (haut, gros, bas) => h('div', { class: 'tv-card' }, h('div', { class: 'kicker' }, haut), h('div', { class: 'q' }, gros), bas ? h('div', { class: 'qr-regle' }, bas) : null);
          if (v.phase === 'intro') return c(`Vol ${v.manche}`, 'Tout le monde à bord !', 'Saute avant qu\'elle explose, mais pas trop tôt');
          if (v.phase === 'fin') {
            const p = v.bilan.paris;
            return c(`Fin du vol ${v.manche}`, v.bilan.comment === 'boum' ? 'BOUM !' : v.bilan.comment === 'lune' ? 'Sur la Lune !' : 'Tout le monde a sauté', p.length ? noms(p.map((x) => x.pid), 'a gagné son pari', 'ont gagné leur pari') : null);
          }
          return c(`Étage ${v.etage}/${LUNE}`, `Sauter : +${combien(v)}`, `${v.etage + 1 === LUNE ? 'La Lune' : 'Rester'} : +${POINTS[v.etage]}, risque ${DANGER[v.etage - 1]} %`);
        });
        dit.set(phrase(v));
        if (neuf) {
          if (v.phase === 'choix') sfx.swoosh();
          else if (v.phase === 'saut') { if (v.sauteurs.length) sfx.boing(); else sfx.thud(); }
          else if (v.phase === 'fin') { if (v.bilan.comment === 'boum') sfx.boom(); else if (v.bilan.comment === 'lune') sfx.fanfare(); else sfx.ok(); }
        }
      },
      destroy() { tm.stop(); scene.destroy(); figs.destroy(); },
    };
  },
};
