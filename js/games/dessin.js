// Je dessine, tu devines : version un seul écran (+ accès au mode en ligne).
import { h, topbar, seg, confirmBox, shuffle, countdown, setText, modal } from '../ui.js';
import { monde, figures, persoLocal, barreTemps } from '../partie.js';
import { gameColors } from '../themes.js';
import { get, set } from '../store.js';
import { requirePlayers, playersPanel } from '../players.js';
import { createBoard, createTools, logToCanvas } from '../canvas.js';
import { cote } from '../online/kit.js';
import { avantPartie, podium, rulesInfo } from '../common.js';
import { sfx, buzz } from '../sfx.js';

export function start(ctx) {
  const { root, meta } = ctx;
  let alive = true;
  let timer = null;
  const opts = Object.assign({ diff: 'mix', time: 90, rounds: 2 }, get('dessin-local', {}));
  const save = () => set('dessin-local', opts);
  const wordsP = import('../data/dessin.js').then((m) => m.default);

  function setup() {
    ctx.setGuard(null);
    timer && timer.stop();
    avantPartie(ctx,
      h('div', { class: 'online-banner', style: { background: `linear-gradient(135deg, ${gameColors('dessin', ['#ff6b6b', '#f7a531']).join(', ')})` } },
        h('div', { class: 'deco' }, '📱'),
        h('h2', null, '🌐 En ligne (recommandé)'),
        h('p', null, 'Chacun devine sur son propre téléphone, avec points et indices.'),
        h('button', { class: 'btn btn-block', onclick: () => ctx.open('online', { create: true, game: 'dessin' }) }, 'Créer une partie en ligne')),
      rulesInfo(meta, 'Ou sur un seul écran'),
      playersPanel(2),
      h('label', { class: 'field' }, 'Difficulté', seg([{ value: 'facile', label: 'Facile' }, { value: 'moyen', label: 'Moyen' }, { value: 'difficile', label: 'Difficile' }, { value: 'mix', label: 'Mélange' }], opts.diff, (v) => { opts.diff = v; save(); })),
      h('label', { class: 'field' }, 'Temps par dessin', seg([60, 90, 120].map((v) => ({ value: v, label: v + ' s' })), opts.time, (v) => { opts.time = v; save(); })),
      h('label', { class: 'field' }, 'Manches (chacun dessine une fois par manche)', seg([1, 2, 3, 4].map((v) => ({ value: v, label: String(v) })), opts.rounds, (v) => { opts.rounds = v; save(); })),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: async () => { const pl = await requirePlayers(2); if (pl) game(pl, await wordsP); } }, '▶ Jouer sur ce téléphone'));
  }

  async function game(players, words) {
    ctx.setGuard('Quitter la partie en cours ?');
    const pool = shuffle((opts.diff === 'mix' ? [...words.facile, ...words.moyen, ...words.difficile] : words[opts.diff]).slice());
    const scores = Object.fromEntries(players.map((p) => [p, 0]));
    const top = topbar(ctx, { onBack: async () => { if (await confirmBox('Quitter la partie en cours ?')) setup(); } });
    const joueur = (nom) => ({ pid: nom, name: nom, on: true, perso: persoLocal(players.indexOf(nom)) });
    // Un écran : ses personnages sont arrêtés quand on passe au suivant.
    const ecran = (fait) => new Promise((res) => {
      const figs = figures();
      const suite = (x) => { figs.destroy(); res(x); };
      root.replaceChildren(top, monde('ici', ...fait(suite, figs)));
    });
    for (let r = 0; r < opts.rounds; r++) {
      for (const drawer of players) {
        if (!alive || !root.isConnected) return;
        await ecran((suite, figs) => [
          h('div', { class: 'jn-passe pi-passe' }, figs.fig(joueur(drawer)), h('p', null, 'Passe le téléphone à'), h('h2', null, drawer), h('p', null, 'Les autres ne regardent pas l\'écran.')),
          h('div', { class: 'host-dock' }, h('button', { class: 'btn btn-primary', onclick: () => suite() }, 'Voir mes mots'))]);
        if (!alive) return;
        if (pool.length < 3) pool.push(...shuffle((opts.diff === 'mix' ? [...words.facile, ...words.moyen, ...words.difficile] : words[opts.diff]).slice()));
        const choices = pool.splice(0, 3);
        const word = await ecran((suite) => [h('div', { class: 'jn-passe' },
          h('h2', null, 'Choisis ton mot'), h('p', null, `Manche ${r + 1}/${opts.rounds}`),
          h('div', { class: 'choices pi-grands' }, choices.map((w) => h('button', { class: 'btn', onclick: () => suite(w) }, w))))]);
        const finder = await drawTurn(joueur(drawer), word, players);
        if (!alive || !root.isConnected) return;
        if (finder.qui) { scores[finder.qui]++; scores[drawer]++; }
        sfx[finder.qui ? 'ok' : 'end']();
        await ecran((suite, figs) => {
          const gagnants = finder.qui ? [finder.qui, drawer] : [drawer];
          const el = h('div', { class: 'pi-gagnants' }, gagnants.map((n) => figs.fig(joueur(n))));
          setTimeout(() => { for (const n of gagnants) { const p = figs.perso(n); if (p) p[finder.qui ? 'sauter' : 'triste'](); } }, 250);
          return [h('div', { class: 'jn-carte pi-bilan' }, h('p', null, 'Le mot était'), h('div', { class: 'reveal-word' }, word), finder.dessin),
            h('div', { class: 'pi-points' }, el, h('p', null, finder.qui ? `${finder.qui} et ${drawer} gagnent 1 point !` : 'Personne n\'a trouvé.')),
            h('div', { class: 'scoreboard' }, Object.entries(scores).sort((x, y) => y[1] - x[1]).map(([n, sc]) => h('div', { class: 'score-row' }, h('span', { class: 'n' }, n), h('span', { class: 's' }, String(sc))))),
            h('div', { class: 'grow' }),
            h('div', { class: 'host-dock' }, h('button', { class: 'btn btn-primary', onclick: () => suite() }, 'Suivant →'))];
        });
      }
    }
    if (!alive || !root.isConnected) return;
    ctx.setGuard(null);
    root.replaceChildren(topbar(ctx), monde('ici',
      h('div', { class: 'center' }, h('h2', null, 'Fin de la partie !')),
      podium(Object.entries(scores).map(([name, score]) => ({ name, score }))),
      h('div', { class: 'grow' }),
      h('div', { class: 'host-dock' }, h('button', { class: 'btn btn-primary', onclick: setup }, '🔁 Rejouer'))));
  }

  /** Un dessin : → { qui (celui qui a trouvé, ou null), dessin (image à montrer) }. */
  function drawTurn(p, word, players) {
    return new Promise((resolve) => {
      const board = createBoard({ editable: true });
      const figs = figures({ tete: true });
      const temps = barreTemps({ now: () => Date.now() });
      const fin = (qui) => { timer.stop(); temps.stop(); figs.destroy(); const dessin = logToCanvas(board.exportLog()); dessin.className = 'pi-image'; resolve({ qui, dessin: board.isEmpty() ? null : dessin }); };
      const wordBtn = h('button', { class: 'btn pi-voir' }, '👁 Maintenir pour voir le mot');
      const showWord = (on) => { setText(wordBtn, on ? word : '👁 Maintenir pour voir le mot'); };
      wordBtn.addEventListener('pointerdown', () => showWord(true));
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => wordBtn.addEventListener(ev, () => showWord(false)));
      temps.el.prepend(figs.fig(p));
      root.replaceChildren(monde('ici', temps.el, wordBtn,
        cote([board.el], [createTools(board), h('div', { class: 'host-dock' }, h('button', { class: 'btn btn-ghost', onclick: () => fin(null) }, 'Abandonner'), h('button', { class: 'btn btn-primary', onclick: pickFinder }, '✅ Trouvé !'))]).el));
      timer = countdown({
        seconds: opts.time,
        onTick: (left, s, ch) => { if (!root.isConnected) { timer.stop(); temps.stop(); return; } temps.set(Date.now() + left, opts.time * 1000); if (ch && s <= 5 && s > 0) sfx.tick(); },
        onEnd: () => { sfx.bad(); buzz([200, 100, 200]); fin(null); },
      });
      async function pickFinder() {
        timer.pause();
        let close = null;
        const who = await modal({
          title: 'Qui a trouvé ?',
          content: h('div', { class: 'plist-sel' }, players.filter((n) => n !== p.name).map((n) => h('button', { onclick: () => close(n) }, n))),
          actions: [{ label: 'Annuler', value: null }],
          onOpen: (c) => { close = c; },
        });
        if (who) { buzz(40); fin(who); } else timer.resume();
      }
    });
  }

  if (ctx.opts.online) ctx.open('online', { create: true, game: 'dessin' });
  else setup();
  return () => { alive = false; timer && timer.stop(); };
}
