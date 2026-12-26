// La majorité — version en ligne (téléphones + écran télé).
// Deux modes sélectionnables dès le lancement du salon : « Deviner la majorité » ou « Ton propre avis ».
import { h, seg, setText } from '../ui.js';
import { get, set } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { drawNew, activePids, addScore, oups, endScreen, TV_PID, tvWho, tvStage } from './kit.js';
import { monde, modeDe, rangTetes, figures } from '../partie.js';
import { modeCards, barreMajorite } from '../majorite-vue.js';
import DATA from '../data/majorite.js';

const COUNTS = [
  { value: 10, label: '10' },
  { value: 15, label: '15' },
  { value: 20, label: '20' },
  { value: 0, label: '∞' },
];

function drawQ(s) {
  const item = drawNew(s, 'majorite:all', DATA);
  const flip = Math.random() < 0.5;
  s.q = {
    a: flip ? item[1] : item[0],
    b: flip ? item[0] : item[1],
    pctA: flip ? 100 - item[2] : item[2],
    src: item[3],
  };
  s.n++;
  s.votes = {};
  s.phase = 'vote';
}

const allVoted = (room, s) => {
  const act = activePids(room);
  return act.length > 0 && act.every((pid) => s.votes[pid] != null);
};

function reveal(room, s) {
  s.phase = 'results';
  const maj = s.q.pctA >= 50 ? 0 : 1;
  if (s.mode === 'deviner') {
    for (const [pid, v] of Object.entries(s.votes)) {
      if (v === maj) addScore(room, pid, 1);
      else oups(room, pid);
    }
  }
}

function campPlayers(room, votes, idx, nameOf) {
  const list = [];
  for (const [pid, v] of Object.entries(votes || {})) {
    if (v !== idx) continue;
    const p = room.players.find((x) => x.pid === pid) || { pid, name: nameOf(pid), on: false };
    list.push(p);
  }
  return list;
}

export default {
  id: 'majorite',
  name: 'La majorité',
  short: 'Devine la majorité ou donne ton avis',
  emoji: '📊',
  minPlayers: 1,
  neuf: true,
  defaults: { mode: 'deviner', count: 15 },

  settingsForm(st, update) {
    let mode = st.mode === 'avis' || st.mode === 'deviner' ? st.mode : get('majorite:mode', 'deviner');
    let count = COUNTS.some((c) => c.value === Number(st.count)) ? Number(st.count) : get('majorite:count', 15);
    update({ mode, count });
    return h('div', { class: 'col' },
      h('p', { class: 'muted small' }, 'Choisis ton mode'),
      modeCards(mode, (v) => { mode = v; set('majorite:mode', v); update({ mode: v }); }),
      h('p', { class: 'muted small' }, 'Nombre de questions'),
      seg(COUNTS, count, (v) => { count = v; set('majorite:count', v); update({ count: v }); }),
    );
  },

  init(room, st) {
    const mode = st.mode === 'avis' ? 'avis' : 'deviner';
    const total = COUNTS.some((c) => c.value === Number(st.count)) ? Number(st.count) : 15;
    const s = { mode, total, n: 0, q: null, votes: {}, phase: 'vote' };
    drawQ(s);
    return s;
  },

  action(room, s, pid, a) {
    if (a.type === 'vote' && s.phase === 'vote') {
      if (a.v !== 0 && a.v !== 1) return false;
      s.votes[pid] = a.v;
      if (allVoted(room, s)) reveal(room, s);
      return true;
    }
    if (a.type === 'reveal' && pid === room.host && s.phase === 'vote') {
      reveal(room, s);
      return true;
    }
    if (a.type === 'next' && pid === room.host && s.phase === 'results') {
      if (s.total > 0 && s.n >= s.total) { s.phase = 'end'; return true; }
      drawQ(s);
      return true;
    }
    if (a.type === 'end' && pid === room.host && s.phase !== 'end') {
      s.phase = 'end';
      return true;
    }
    return false;
  },

  onLeave(room, s) {
    if (s.phase === 'vote' && Object.keys(s.votes).length && allVoted(room, s)) reveal(room, s);
  },

  view(room, s, pid) {
    const fini = s.phase === 'results';
    return {
      phase: s.phase,
      mode: s.mode,
      n: s.n,
      total: s.total,
      // Jamais de pourcentage envoyé pendant le vote (anti-triche).
      q: s.q ? (fini ? { a: s.q.a, b: s.q.b, pctA: s.q.pctA, src: s.q.src } : { a: s.q.a, b: s.q.b }) : null,
      mine: (s.votes[pid] != null ? s.votes[pid] : null),
      voted: Object.keys(s.votes),
      votes: fini ? s.votes : null,
    };
  },

  tv(room, s) { return this.view(room, s, TV_PID); },

  tvMount(root, g) {
    // Une seule ligne en haut : numéro, titre, mode. Les pourcentages ne sont écrits qu'une fois, dans la barre.
    const num = h('span', { class: 'mj-pill' });
    const quoi = h('span', { class: 'mj-pill' });
    const sub = h('p', { class: 'mj-sub' });
    const choices = h('div', { class: 'mj-choices grand' });
    const bar = barreMajorite({ grand: true });
    const bas = h('div', { class: 'mj-tv-bas' });
    const who = tvWho();
    const status = h('p', { class: 'tv-status' });
    const wrap = h('div', { class: 'mj-tv' },
      h('div', { class: 'mj-tv-haut' },
        h('div', { class: 'mj-tv-tete' }, num, h('h2', { class: 'mj-title' }, 'Tu préfères'), quoi),
        sub,
      ),
      choices,
      bar.el,
      bas,
    );
    const stage = tvStage(root, wrap);
    let figs = null, lastN = -1, lastPhase = null;
    const clearFigs = () => { if (figs) { figs.destroy(); figs = null; } };

    return {
      update(room, v) {
        if (stage.end(room, v.phase === 'end')) {
          if (lastPhase !== 'end') sfx.win();
          lastPhase = 'end';
          return;
        }
        const fresh = v.n !== lastN;
        const fini = v.phase === 'results';
        const change = fresh || v.phase !== lastPhase;
        const isGuess = v.mode === 'deviner';

        if (fresh) {
          bar.reset();
          sfx.swoosh();
        }
        // « Ton propre avis » ne compte pas de points : pas de classement, toute la télé pour la question.
        const tele = root.closest('.tv');
        if (tele) tele.classList.toggle('sans-score', !isGuess);
        if (change) {
          setText(num, v.total ? `${v.n} / ${v.total}` : `Question ${v.n}`);
          setText(quoi, isGuess ? '🎯 Deviner la majorité' : '💭 Ton propre avis');
          setText(sub, isGuess ? 'Lequel la majorité a-t-elle choisi ?' : 'Votez selon votre propre avis sur vos téléphones !');

          clearFigs();
          figs = figures({ tete: true });
          const majIdx = fini ? (v.q.pctA >= 50 ? 0 : 1) : -1;
          // Beaucoup de monde : seulement les têtes, sans les prénoms.
          wrap.dataset.n = room.players.length > 6 ? 'plein' : '';

          const opts = [v.q.a, v.q.b].map((txt, i) => {
            const gens = fini ? campPlayers(room, v.votes, i, g.nameOf) : [];
            return h('div', {
              class: 'mj-opt ' + (i === 0 ? 'a' : 'b') + (fini ? (i === majIdx ? ' winner' : ' loser') : ''),
              style: { '--l': txt.length },
            },
              h('span', { class: 'mj-opt-txt' }, txt),
              i === majIdx ? h('span', { class: 'mj-opt-tag' }, 'Majorité') : null,
              gens.length ? h('div', { class: 'mj-voters' },
                gens.map((p) => h('span', { class: 'mj-voter' }, figs.fig(p), h('span', null, g.nameOf(p.pid)))),
              ) : null,
            );
          });
          choices.replaceChildren(opts[0], h('span', { class: 'mj-ou', 'aria-hidden': 'true' }, 'ou'), opts[1]);
        }

        if (!fini) {
          if (change) bas.replaceChildren(who.el, status);
          who.set(room, v.voted);
          const la = room.players.filter((p) => p.on);
          setText(status, `${la.filter((p) => v.voted.includes(p.pid)).length}/${la.length} ont voté`);
        } else if (change) {
          const instant = lastPhase == null;
          bar.reveal(v.q.pctA, v.q.src, { instant });
          const majIdx = v.q.pctA >= 50 ? 0 : 1;
          const majPct = majIdx === 0 ? v.q.pctA : 100 - v.q.pctA;
          const winners = campPlayers(room, v.votes, majIdx, g.nameOf).map((p) => g.nameOf(p.pid));
          const title = isGuess
            ? (winners.length ? `✅ ${winners.length > 4 ? winners.length + ' joueurs' : winners.join(', ')} (+1 pt)` : '😅 Personne n\'a trouvé la majorité !')
            : (winners.length ? `🙌 Dans la majorité (${majPct} %) : ${winners.length > 4 ? winners.length + ' joueurs' : winners.join(', ')}` : `✨ Tout le monde est dans la minorité !`);
          bas.replaceChildren(h('div', { class: 'mj-verdict ok' }, h('b', null, title)));
          if (!instant) sfx.end();
        }

        lastN = v.n;
        lastPhase = v.phase;
      },
      destroy() { bar.destroy(); clearFigs(); },
    };
  },

  mount(root, g) {
    const hud = h('div', { class: 'mj-hud' });
    const sub = h('p', { class: 'mj-sub' });
    const choices = h('div', { class: 'mj-choices' });
    const bar = barreMajorite();
    const verdictSlot = h('div', { class: 'mj-verdict-slot' });
    const rangs = rangTetes();
    const status = h('p', { class: 'status-line' });
    rangs.el.append(status);
    const dock = h('div', { class: 'host-dock' });

    const board = h('div', { class: 'mj-board' },
      hud,
      h('div', { class: 'mj-head' }, h('h2', { class: 'mj-title' }, 'Tu préfères'), sub),
      choices,
      bar.el,
      verdictSlot,
      rangs.el,
    );
    const endWrap = h('div', { class: 'mj-end' });
    const jn = monde('online', board, g.isHost ? dock : null);
    root.append(jn);

    let figs = null, btns = [], lastN = -1, lastPhase = null;
    const clearFigs = () => { if (figs) { figs.destroy(); figs = null; } };
    const vote = (i) => { g.send({ type: 'vote', v: i }); sfx.pop(); buzz(15); };
    const btn = (label, type, cls) => h('button', { class: 'btn ' + cls, onclick: () => g.send({ type }) }, label);

    return {
      update(room, v) {
        jn.dataset.m = modeDe(room);

        if (v.phase === 'end') {
          if (lastPhase !== 'end') {
            clearFigs();
            endWrap.replaceChildren(...endScreen(room, g, v.mode === 'deviner' ? 'Fin de la partie !' : 'Partie terminée !'));
            board.hidden = true;
            if (!endWrap.isConnected) board.after(endWrap);
            if (g.isHost) dock.replaceChildren();
            sfx.win();
          }
          lastPhase = 'end';
          return;
        }
        if (lastPhase === 'end') {
          board.hidden = false;
          endWrap.remove();
        }

        const fresh = v.n !== lastN;
        const fini = v.phase === 'results';
        const change = fresh || v.phase !== lastPhase;
        const isGuess = v.mode === 'deviner';

        if (fresh) {
          bar.reset();
          verdictSlot.replaceChildren();
          clearFigs();
          btns = [v.q.a, v.q.b].map((txt, i) => {
            const pctBadge = h('span', { class: 'mj-opt-pct' });
            const tag = h('span', { class: 'mj-opt-tag' });
            const voters = h('div', { class: 'mj-voters' });
            const el = h('button', {
              type: 'button',
              class: 'mj-opt ' + (i === 0 ? 'a' : 'b'),
              style: { '--l': txt.length },
              onclick: () => vote(i),
            },
              h('span', { class: 'mj-opt-txt' }, txt),
              h('span', { class: 'mj-opt-meta' }, pctBadge, tag),
              voters,
            );
            return { el, pctBadge, tag, voters };
          });
          choices.replaceChildren(btns[0].el, h('span', { class: 'mj-ou', 'aria-hidden': 'true' }, 'ou'), btns[1].el);
          if (lastN !== -1) sfx.swoosh();
        }

        if (change) {
          const me = room.players.find((p) => p.pid === g.me);
          hud.replaceChildren(
            h('span', { class: 'mj-pill' }, v.total ? `${v.n} / ${v.total}` : `Question ${v.n}`),
            isGuess && me
              ? h('span', { class: 'mj-pill score' }, `🎯 ${me.score} pt${me.score > 1 ? 's' : ''}`)
              : h('span', { class: 'mj-pill' }, isGuess ? '🎯 Deviner la majorité' : '💭 Ton propre avis'),
          );
          setText(sub, isGuess ? 'Lequel la majorité a-t-elle choisi ?' : 'Lequel choisis-tu ?');
        }

        if (!fini) {
          btns.forEach((b, i) => {
            b.el.disabled = false;
            b.el.classList.toggle('picked', v.mine === i);
            b.el.classList.toggle('dim', v.mine != null && v.mine !== i);
            b.el.setAttribute('aria-pressed', String(v.mine === i));
            b.tag.textContent = v.mine === i ? 'Ton choix' : '';
          });
          rangs.el.hidden = false;
          for (const e of rangs.el.querySelectorAll('.jn-tete')) e.hidden = false;
          rangs.set(room, v.voted);
          const la = room.players.filter((p) => p.on);
          const manque = la.filter((p) => !v.voted.includes(p.pid));
          setText(status, v.mine != null && manque.length && manque.length <= 2
            ? `On attend ${manque.map((p) => p.name).join(' et ')}`
            : `${la.length - manque.length}/${la.length} ont voté`);
          if (change && g.isHost) {
            dock.replaceChildren(btn('Révéler sans attendre', 'reveal', 'btn-ghost'));
          }
        } else if (change) {
          const instant = lastPhase == null;
          const pctA = v.q.pctA;
          const pctB = 100 - pctA;
          const majIdx = pctA >= pctB ? 0 : 1;
          clearFigs();
          figs = figures({ tete: true });

          btns.forEach((b, i) => {
            const pct = i === 0 ? pctA : pctB;
            const gens = campPlayers(room, v.votes, i, g.nameOf);
            b.el.disabled = true;
            b.el.classList.remove('dim');
            b.el.classList.toggle('picked', v.mine === i);
            b.el.classList.toggle('winner', i === majIdx);
            b.el.classList.toggle('loser', i !== majIdx);
            b.pctBadge.textContent = `${pct} %`;
            b.tag.textContent = v.mine === i ? 'Ton choix' : (i === majIdx ? 'Majorité' : '');
            b.voters.replaceChildren(...gens.map((p) => h('span', { class: 'mj-voter' }, figs.fig(p), h('span', null, g.nameOf(p.pid)))));
          });

          bar.reveal(pctA, v.q.src, { instant });

          const myPct = v.mine === 0 ? pctA : v.mine === 1 ? pctB : null;
          const inMaj = v.mine === majIdx;
          let titre = '', sous = '', tone = 'ok';
          if (v.mine == null) {
            titre = `Majorité : ${majIdx === 0 ? pctA : pctB} %`;
            sous = 'Tu n\'as pas voté sur cette question.';
            tone = 'alt';
          } else if (isGuess) {
            if (inMaj) {
              titre = `✅ Bien vu ! La majorité (${myPct} %)`;
              sous = '+1 point !';
              tone = 'ok';
              if (!instant) { sfx.ok(); buzz(25); }
            } else {
              titre = `❌ Raté ! La majorité était à ${100 - myPct} %`;
              sous = `Ton choix n'a fait que ${myPct} %.`;
              tone = 'bad';
              if (!instant) { sfx.bad(); buzz([45, 30, 45]); }
            }
          } else {
            if (inMaj) {
              titre = `🙌 Tu penses comme la majorité ! (${myPct} %)`;
              sous = 'La plupart des gens ont choisi comme toi.';
              tone = 'ok';
              if (!instant) { sfx.ok(); buzz(20); }
            } else {
              titre = `✨ Tu fais partie de la minorité ! (${myPct} %)`;
              sous = `${100 - myPct} % des gens préfèrent l'autre choix.`;
              tone = 'alt';
              if (!instant) { sfx.pop(); buzz(20); }
            }
          }

          verdictSlot.replaceChildren(
            h('div', { class: 'mj-verdict ' + tone, 'aria-live': 'polite' },
              h('b', null, titre),
              sous ? h('span', null, sous) : null,
            ),
          );

          rangs.el.hidden = g.isHost;
          for (const e of rangs.el.querySelectorAll('.jn-tete')) e.hidden = true;
          if (!g.isHost) setText(status, 'L\'hôte passe à la question suivante…');
          if (g.isHost) {
            const isLast = v.total > 0 && v.n >= v.total;
            dock.replaceChildren(
              btn(isLast ? '🏆 Voir le classement' : 'Question suivante →', 'next', 'btn-primary btn-big'),
              !v.total ? btn('Terminer', 'end', 'btn-ghost btn-sm') : null,
            );
          }
        }

        lastN = v.n;
        lastPhase = v.phase;
      },
      destroy() { bar.destroy(); rangs.destroy(); clearFigs(); },
    };
  },
};
