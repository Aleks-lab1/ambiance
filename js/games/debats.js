// Pour ou contre : débats absurdes chronométrés.
import { h, topbar, shuffle, countdown, seg } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { get, set, makeDeck, drinks } from '../store.js';
import { requirePlayers, playersPanel } from '../players.js';
import { sfx, buzz } from '../sfx.js';
import { monde, barreTemps, persoLocal, de } from '../partie.js';
import { ecranPlateau } from '../plateau-vue.js';
import { debat, CAMPS } from '../debat-vue.js';

export function start(ctx) {
  const { root, meta } = ctx;
  let timer = null, menage = null;
  const opts = Object.assign({ time: 45 }, get('debats', {}));
  const dataP = import('../data/debats.js').then((m) => m.default);

  function setup() {
    fermer();
    avantPartie(ctx,
      onlineBanner(ctx, 'debats', { text: 'Les deux orateurs sont tirés au sort, le chrono et le vote s\'affichent sur tous les téléphones.' }),
      rulesInfo(meta),
      playersPanel(2),
      h('label', { class: 'field' }, 'Temps de parole', seg([30, 45, 60, 90].map((v) => ({ value: v, label: v + ' s' })), opts.time, (v) => { opts.time = v; set('debats', opts); })),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: async () => { const pl = await requirePlayers(2); if (pl) play(pl, await dataP); } }, '▶ Commencer'));
  }

  function play(players, topics) {
    fermer();
    const deck = makeDeck('debats', topics), gens = players.map((name, i) => ({ pid: 'j' + i, name, perso: persoLocal(i) }));
    const temps = barreTemps({ now: () => Date.now() }), D = debat(), dock = h('div', { class: 'host-dock' }), E = ecranPlateau('debats', { plateau: D.el, bouton: dock });
    menage = () => { temps.stop(); D.destroy(); };
    root.replaceChildren(topbar(ctx, { onBack: setup }), monde('ici', temps.el, E.el));
    let n = 0, sujet = '', duo = [];
    const b = (texte, faire, cls = 'btn-primary btn-big') => h('button', { class: 'btn ' + cls, onclick: faire }, texte);
    const peindre = (x, surTouche) => D.maj({ cle: 'd' + n, sujet, gens: duo.map((p) => ({ p, nom: p.name })), parle: -1, mien: null, votes: null, gagne: null, ...x }, surTouche);
    const stop = () => { if (timer) timer.stop(); timer = null; temps.set(0); };

    function nouveau() {
      stop();
      n++; sujet = deck.next(); duo = shuffle(gens.slice()).slice(0, 2);
      E.dire(`${duo[0].name} contre ${duo[1].name}`, 'Chacun défend son camp, même sans y croire');
      peindre({});
      dock.replaceChildren(b('Autre sujet', nouveau, 'btn-ghost'), b(`${duo[0].name} commence`, () => parler(0)));
      sfx.swoosh();
    }
    function parler(i) {
      stop();
      E.dire(`${duo[i].name} défend le ${CAMPS[i]}`, 'À voix haute');
      peindre({ parle: i });
      dock.replaceChildren(b(i ? 'Passer au vote' : `Au tour ${de(duo[1].name)}`, () => (i ? voter() : parler(1))));
      sfx.go();
      temps.set(Date.now() + opts.time * 1000, opts.time * 1000);
      timer = countdown({ seconds: opts.time, onTick: (l, s, ch) => { if (!root.isConnected) { stop(); return; } if (ch && s <= 5 && s > 0) sfx.tick(); }, onEnd: () => { E.dire('Temps écoulé !', i ? 'Place au vote' : `À ${duo[1].name} de répondre`); sfx.bad(); buzz([150, 80, 150]); } });
    }
    function voter() {
      stop();
      E.dire('Votez à main levée !', 'Touche celui qui a le plus convaincu');
      dock.replaceChildren();
      peindre({}, (i) => {
        E.dire(`${duo[i].name} gagne le débat !`, `${duo[1 - i].name} ${drinks(2)}`);
        peindre({ gagne: i });
        sfx.fanfare();
        dock.replaceChildren(b('Débat suivant', nouveau));
      });
    }
    nouveau();
  }
  function fermer() { if (timer) timer.stop(); timer = null; if (menage) { menage(); menage = null; } }

  setup();
  return fermer;
}
