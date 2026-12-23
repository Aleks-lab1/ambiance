// Mots interdits & Mime express : jeux de mots en équipes.
import { h, topbar, seg, confirmBox, pick } from '../ui.js';
import { get, set, makeDeck } from '../store.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { teamsSetup, readyScreen, playTurn, reviewTurn, scoresScreen, finalScreen } from '../turn.js';

export function teamWordGame(cfg) {
  return {
    start(ctx) {
      const { root, meta } = ctx;
      let alive = true;
      const opts = Object.assign({ duration: cfg.duration, turns: 3 }, get('tw:' + meta.id, {}));
      const dataP = cfg.data().then((m) => m.default);

      function setup() {
        ctx.setGuard(null);
        const ts = teamsSetup();
        avantPartie(ctx,
          cfg.online ? onlineBanner(ctx, cfg.online, { text: 'Le mot s\'affiche sur le téléphone de celui qui fait deviner, et l\'équipe adverse surveille sur le sien.' }) : null,
          rulesInfo(meta, cfg.online ? 'Ou sur un seul téléphone' : 'Règles'),
          h('div', { class: 'section-title' }, 'Équipes'), ts.el,
          h('div', { class: 'section-title' }, 'Durée d\'un tour'),
          seg([45, 60, 90].map((v) => ({ value: v, label: v + ' s' })), opts.duration, (v) => { opts.duration = v; set('tw:' + meta.id, opts); }),
          h('div', { class: 'section-title' }, 'Tours par équipe'),
          seg([2, 3, 4, 5, 6].map((v) => ({ value: v, label: String(v) })), opts.turns, (v) => { opts.turns = v; set('tw:' + meta.id, opts); }),
          h('div', { class: 'grow' }),
          h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => dataP.then((words) => game(ts.teams, cfg.prepare ? cfg.prepare(words) : words)) }, '▶ Commencer'));
      }

      async function game(teams, words) {
        ctx.setGuard('Quitter la partie en cours ?');
        const deck = makeDeck(meta.id, words);
        const scores = teams.map(() => 0);
        const top = topbar(ctx, { onBack: async () => { if (await confirmBox('Quitter la partie en cours ?')) setup(); } });
        for (let r = 0; r < opts.turns; r++) {
          for (let ti = 0; ti < teams.length; ti++) {
            if (!alive || !root.isConnected) return;
            const team = teams[ti];
            const who = team.members.length ? team.members[r % team.members.length] : null;
            await readyScreen(root, {
              top, title: team.name, color: team.color, who, subtitle: cfg.readySub,
            });
            if (!alive) return;
            const { results } = await playTurn(root, {
              label: team.name, color: team.color, duration: opts.duration,
              draw: () => deck.next(), mot: cfg.mot, buttons: cfg.buttons,
            });
            if (!alive || !root.isConnected) return;
            scores[ti] += await reviewTurn(root, { top, results, title: 'Temps écoulé !', labelOf: cfg.labelOf });
            const last = r === opts.turns - 1 && ti === teams.length - 1;
            if (!last) await scoresScreen(root, { top, teams, scores, info: `Tour ${r + 1} sur ${opts.turns}`, next: teams[(ti + 1) % teams.length] });
          }
        }
        ctx.setGuard(null);
        finalScreen(root, { top: topbar(ctx), teams, scores, onReplay: setup });
      }

      setup();
      return () => { alive = false; };
    },
  };
}

export const motsinterdits = teamWordGame({
  online: 'eq-mi',
  duration: 60,
  data: () => import('../data/motsinterdits.js'),
  verb: 'fait deviner',
  readySub: 'Fais deviner à ton équipe. Une équipe adverse regarde l\'écran et surveille les mots interdits.',
  mot: ([w, ...f]) => ({ w, forbid: f }),
  labelOf: (it) => it[0],
  buttons: [
    { label: '🚫 Interdit', cls: 'eq-non', r: 'buzz' },
    { label: '⏭ Passer', cls: '', r: 'pass' },
    { label: '✓ Trouvé', cls: 'eq-oui', r: 'ok' },
  ],
});

export const mime = teamWordGame({
  online: 'eq-mime',
  duration: 60,
  data: () => import('../data/mime.js'),
  verb: 'mime',
  readySub: 'Fais deviner à ton équipe en mimant, sans parler ni faire de bruit.',
  mot: (w) => ({ w, tag: 'Mime' }),
  labelOf: (it) => it,
  buttons: [
    { label: '⏭ Passer', cls: '', r: 'pass' },
    { label: '✓ Trouvé', cls: 'eq-oui', r: 'ok' },
  ],
});
