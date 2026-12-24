// La majorité : mode local (solo ou à plusieurs sur un seul téléphone).
// Au lancement : choix entre « Deviner la majorité » et « Ton propre avis ».
// Pendant la partie : gros « Tu préfères », 2 choix colorés, barre bicolore 50/50 qui bouge vers le vrai pourcentage.
import { h, topbar, seg } from '../ui.js';
import { get, set, makeDeck, getPlayers, settings, drinks } from '../store.js';
import { avantPartie, rulesInfo, podium } from '../common.js';
import { playersPanel } from '../players.js';
import { sfx, buzz } from '../sfx.js';
import { monde, figures, persoLocal } from '../partie.js';
import { modeCards, barreMajorite } from '../majorite-vue.js';

const COUNTS = [
  { value: 10, label: '10' },
  { value: 15, label: '15' },
  { value: 20, label: '20' },
  { value: 0, label: '∞' },
];

export function start(ctx) {
    const { root, meta } = ctx;
    let data = null;
    let alive = true;
    const loading = import('../data/majorite.js').then((m) => { data = m.default; });

    let mode = get('majorite:mode', 'deviner');
    if (mode !== 'deviner' && mode !== 'avis') mode = 'deviner';
    let count = get('majorite:count', 15);
    if (!COUNTS.some((c) => c.value === count)) count = 15;

    let activeBar = null;
    const cleanupBar = () => { if (activeBar) { activeBar.destroy(); activeBar = null; } };

    function setup() {
      cleanupBar();
      avantPartie(ctx,
        rulesInfo(meta),
        h('div', { class: 'col' },
          h('div', { class: 'section-title' }, 'Choisis ton mode'),
          modeCards(mode, (v) => { mode = v; set('majorite:mode', v); }),
        ),
        h('div', { class: 'col' },
          h('div', { class: 'section-title' }, 'Nombre de questions'),
          seg(COUNTS, count, (v) => { count = v; set('majorite:count', v); }),
        ),
        playersPanel(0),
        h('div', { class: 'grow' }),
        h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => loading.then(play) }, '▶ Jouer sur ce téléphone'),
        h('button', {
          class: 'btn btn-ligne btn-block',
          onclick: () => ctx.open('online', { create: true, game: 'majorite', mode, count }),
        }, '🌐 Jouer en ligne — chacun vote sur son tél'),
      );
    }

    function play() {
      if (!alive || !data || !data.length) return;
      cleanupBar();
      const deck = makeDeck('majorite:all', data);
      const players = getPlayers();
      const multi = players.length >= 2;
      const isGuess = mode === 'deviner';
      const total = count > 0 ? count : 0;

      const scores = multi ? players.map(() => 0) : [0];
      const matches = multi ? players.map(() => 0) : [0];
      let streak = 0;
      let bestStreak = 0;
      let played = 0;
      let turn = 0;

      // Éléments permanents de la partie
      const hud = h('div', { class: 'mj-hud' });
      const whoSlot = h('div', { class: 'mj-who-slot' });
      const choicesSlot = h('div', { class: 'mj-choices' });
      const bar = barreMajorite();
      activeBar = bar;
      const verdictSlot = h('div', { class: 'mj-verdict-slot' });
      const dock = h('div', { class: 'host-dock' });

      const board = h('div', { class: 'mj-board' },
        hud,
        h('div', { class: 'mj-head' },
          h('h2', { class: 'mj-title' }, 'Tu préfères'),
          whoSlot,
        ),
        choicesSlot,
        bar.el,
        verdictSlot,
      );

      root.replaceChildren(
        topbar(ctx, {
          onBack: setup,
          right: h('button', { class: 'icon-btn', 'aria-label': 'Réglages', onclick: setup }, '🎚️'),
        }),
        monde('ici', board, dock),
      );

      function renderHud(qNum) {
        const numTxt = total ? `${qNum} / ${total}` : `Question ${qNum}`;
        const pills = [h('span', { class: 'mj-pill' }, numTxt)];
        if (isGuess) {
          if (!multi) {
            pills.push(h('span', { class: 'mj-pill score' }, `🎯 ${scores[0]} pt${scores[0] > 1 ? 's' : ''}`));
            if (streak >= 2) pills.push(h('span', { class: 'mj-pill fire' }, `🔥 ×${streak}`));
          } else {
            pills.push(h('span', { class: 'mj-pill' }, '🎯 Deviner la majorité'));
          }
        } else {
          if (!multi && played > 0) {
            const pct = Math.round((matches[0] / played) * 100);
            pills.push(h('span', { class: 'mj-pill score' }, `📊 ${pct} % majorité`));
          } else {
            pills.push(h('span', { class: 'mj-pill' }, '💭 Ton propre avis'));
          }
        }
        hud.replaceChildren(...pills);
      }

      function showSummary() {
        cleanupBar();
        const recap = [];
        if (multi) {
          const list = players.map((name, i) => ({
            name,
            score: isGuess ? scores[i] : matches[i],
            perso: persoLocal(i),
          }));
          recap.push(
            h('div', { class: 'center' },
              h('div', { class: 'hero-emo' }, '🏆'),
              h('h2', null, isGuess ? 'Fin de la partie !' : 'Bilan des avis'),
              h('p', { class: 'muted' }, isGuess
                ? 'Classement des meilleurs devins de la majorité'
                : 'Nombre de fois dans la majorité'),
            ),
            podium(list),
          );
        } else {
          const score = isGuess ? scores[0] : matches[0];
          const pct = played ? Math.round((score / played) * 100) : 0;
          const headline = isGuess
            ? (pct >= 75 ? 'Tu lis dans les pensées !' : pct >= 50 ? 'Bien flairé !' : 'La foule t\'a surpris !')
            : (pct >= 70 ? 'En plein dans la majorité !' : pct >= 40 ? 'Entre majorité et originalité !' : 'Un vrai esprit rebelle !');
          recap.push(
            h('div', { class: 'mj-end-card anim' },
              h('div', { class: 'hero-emo' }, isGuess ? (pct >= 60 ? '🏆' : '🎯') : '📊'),
              h('h2', null, headline),
              h('div', { class: 'mj-end-stats' },
                h('div', { class: 'mj-stat' }, h('b', null, `${score} / ${played}`), h('span', null, isGuess ? 'Bonnes réponses' : 'Dans la majorité')),
                h('div', { class: 'mj-stat' }, h('b', null, `${pct} %`), h('span', null, isGuess ? 'Précision' : 'Accord majorité')),
                isGuess ? h('div', { class: 'mj-stat' }, h('b', null, String(bestStreak)), h('span', null, 'Meilleure série')) : null,
              ),
            ),
          );
        }

        const endDock = h('div', { class: 'host-dock' },
          h('button', { class: 'btn btn-primary btn-big', onclick: play }, '🔁 Rejouer'),
          h('button', { class: 'btn btn-ghost', onclick: setup }, 'Changer de mode'),
        );
        root.replaceChildren(
          topbar(ctx, { onBack: setup }),
          monde('ici', h('div', { class: 'mj-end' }, ...recap), endDock),
        );
        sfx.win();
      }

      function nextQuestion() {
        if (!alive) return;
        if (total > 0 && played >= total) { showSummary(); return; }

        const item = deck.next();
        // Mélange aléatoire de l'ordre gauche/droite pour ne jamais deviner par position.
        const flip = Math.random() < 0.5;
        const optA = flip ? item[1] : item[0];
        const optB = flip ? item[0] : item[1];
        const pctA = flip ? 100 - item[2] : item[2];
        const pctB = 100 - pctA;
        const src = item[3];
        const majIdx = pctA >= pctB ? 0 : 1;

        const qNum = played + 1;
        const pIdx = multi ? turn % players.length : 0;
        const pName = multi ? players[pIdx] : null;
        let answered = false;

        renderHud(qNum);
        if (pName) {
          whoSlot.replaceChildren(
            h('div', { class: 'mj-who' },
              figures({ tete: true }).fig({ pid: 'j' + pIdx, perso: persoLocal(pIdx) }),
              h('span', null, `À toi, ${pName} !`),
            ),
          );
        } else {
          whoSlot.replaceChildren(
            h('p', { class: 'mj-sub' }, isGuess ? 'Lequel la majorité a-t-elle choisi ?' : 'Lequel choisis-tu ?'),
          );
        }

        bar.reset();
        verdictSlot.replaceChildren();
        dock.replaceChildren(
          played > 0 && !total ? h('button', { class: 'btn btn-ghost btn-sm', onclick: showSummary }, '🏁 Terminer et voir le bilan') : null,
        );

        const btns = [optA, optB].map((txt, i) => {
          const pctBadge = h('span', { class: 'mj-opt-pct' });
          const tag = h('span', { class: 'mj-opt-tag' });
          const btn = h('button', {
            type: 'button',
            class: 'mj-opt ' + (i === 0 ? 'a' : 'b'),
            style: { '--l': txt.length },
            onclick: () => choose(i),
          },
            h('span', { class: 'mj-opt-txt' }, txt),
            h('span', { class: 'mj-opt-meta' }, pctBadge, tag),
          );
          return { btn, pctBadge, tag };
        });

        choicesSlot.replaceChildren(btns[0].btn, h('span', { class: 'mj-ou', 'aria-hidden': 'true' }, 'ou'), btns[1].btn);

        function choose(pick) {
          if (answered) return;
          answered = true;
          played++;
          if (multi) turn++;

          const inMaj = pick === majIdx;
          const myPct = pick === 0 ? pctA : pctB;

          if (inMaj) {
            if (isGuess) scores[pIdx]++;
            matches[pIdx]++;
            streak++;
            if (streak > bestStreak) bestStreak = streak;
          } else {
            streak = 0;
          }

          btns.forEach((b, i) => {
            b.btn.disabled = true;
            b.btn.classList.toggle('picked', i === pick);
            b.btn.classList.toggle('winner', i === majIdx);
            b.btn.classList.toggle('loser', i !== majIdx);
            b.pctBadge.textContent = (i === 0 ? pctA : pctB) + ' %';
            if (i === pick) b.tag.textContent = 'Ton choix';
            else if (i === majIdx) b.tag.textContent = 'Majorité';
          });

          bar.reveal(pctA, src);
          renderHud(qNum);

          let titre = '';
          let sous = '';
          let tone = '';
          if (isGuess) {
            if (inMaj) {
              titre = `✅ Bien vu ! La majorité (${myPct} %)`;
              sous = multi ? `+1 point pour ${pName} !` : (streak >= 3 ? `Série de ${streak} d'affilée 🔥` : '+1 point !');
              tone = 'ok';
              sfx.ok();
              buzz(25);
            } else {
              titre = `❌ Raté ! C'était l'autre choix (${100 - myPct} %)`;
              sous = settings.drink ? `${pName ? pName : 'Tu'} ${drinks(1)} !` : `Seulement ${myPct} % ont choisi ça.`;
              tone = 'bad';
              sfx.bad();
              buzz([45, 30, 45]);
            }
          } else {
            if (inMaj) {
              titre = `🙌 Tu es dans la majorité ! (${myPct} %)`;
              sous = 'La plupart des gens pensent comme toi.';
              tone = 'ok';
              sfx.ok();
              buzz(20);
            } else {
              titre = `✨ Tu es dans la minorité ! (${myPct} %)`;
              sous = `${100 - myPct} % des gens préfèrent l'autre choix.`;
              tone = 'alt';
              sfx.pop();
              buzz(20);
            }
          }

          verdictSlot.replaceChildren(
            h('div', { class: 'mj-verdict ' + tone, 'aria-live': 'polite' },
              h('b', null, titre),
              sous ? h('span', null, sous) : null,
            ),
          );

          const isLast = total > 0 && played >= total;
          dock.replaceChildren(
            h('button', {
              class: 'btn btn-primary btn-big',
              onclick: isLast ? showSummary : nextQuestion,
            }, isLast ? '🏆 Voir le bilan' : 'Question suivante →'),
            !total ? h('button', { class: 'btn btn-ghost btn-sm', onclick: showSummary }, 'Terminer') : null,
          );
        }
      }

      nextQuestion();
    }

  setup();
  return () => { alive = false; cleanupBar(); };
}

export default { start };
