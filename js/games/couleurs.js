// Couleurs pièges : touche la couleur de l'ENCRE, pas celle du mot écrit.
import { h, topbar, seg, countdown } from '../ui.js';
import { get, set, getPlayers, sip } from '../store.js';
import { playersPanel } from '../players.js';
import { avantPartie, podium, onlineBanner, rulesInfo } from '../common.js';
import { sfx, buzz } from '../sfx.js';
import { monde, barreTemps, persoLocal, de } from '../partie.js';
import { ecranPlateau } from '../plateau-vue.js';
import { scene } from '../defi-vue.js';
import { encre, exemple, points } from '../vite-vue.js';

export function start(ctx) {
  const { root, meta } = ctx;
  const opts = Object.assign({ time: 30, level: 'normal' }, get('couleurs', {}));
  const save = () => set('couleurs', opts);
  let timer = null;
  let timers = [];
  let M = null, menage = null;
  const clear = () => { timer && timer.stop(); timers.forEach(clearTimeout); timers = []; if (M) { M.fige(); M = null; } if (menage) { menage(); menage = null; } };

  function setup() {
    clear();
    avantPartie(ctx,
      onlineBanner(ctx, 'couleurs', { text: 'Tout le monde joue la même manche en même temps, chacun sur son téléphone.' }),
      rulesInfo(meta),
      playersPanel(0),
      h('label', { class: 'field' }, 'Difficulté', seg([
        { value: 'normal', label: '🙂 Normal' }, { value: 'piege', label: '😈 Piège' },
      ], opts.level, (v) => { opts.level = v; save(); })),
      h('p', { class: 'muted small' }, opts.level === 'piege' ? 'Piège : les boutons portent aussi des noms de couleurs… écrits dans d\'autres couleurs.' : 'Normal : 4 couleurs, les boutons sont de la bonne couleur.'),
      h('label', { class: 'field' }, 'Durée d\'une manche', seg([20, 30, 45].map((v) => ({ value: v, label: v + ' s' })), opts.time, (v) => { opts.time = v; save(); })),
      h('p', { class: 'center muted' }, `🏅 Record : ${get('couleurs-record', 0)} points`),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => series(getPlayers()) }, '🎨 Jouer'));
  }

  // Chaque joueur fait une manche à tour de rôle, puis classement.
  function series(players) {
    const gens = (players.length ? players : ['Toi']).map((name, i) => ({ pid: 'p' + i, name, perso: persoLocal(i) })), scores = [];
    clear();
    const S = scene(), temps = barreTemps({ now: () => Date.now() }), corps = h('div', { class: 'vv-corps' }), dock = h('div', { class: 'host-dock' }), E = ecranPlateau('couleurs', { plateau: corps, bouton: dock });
    const jn = monde('ici', temps.el, E.el);
    menage = () => { temps.stop(); S.destroy(); };
    root.replaceChildren(topbar(ctx, { onBack: setup }), jn);
    const bouton = (texte, faire) => dock.replaceChildren(...(texte ? [h('button', { class: 'btn btn-primary btn-big', onclick: faire }, texte)] : []));
    const gros = h('b', { class: 'cpg-trois' });

    function pret(i) {
      if (i >= gens.length) { fin(); return; }
      const p = gens[i];
      temps.set(0);
      E.dire('L\'encre, pas le mot !', '');
      gros.textContent = '';
      S.maj({ p, cle: 'j' + i, titre: gens.length > 1 ? `Au tour ${de(p.name)}` : 'Tout le monde en place ?', sous: `${opts.time} secondes, le plus de points possible`, suiv: gens[i + 1] ? { p: gens[i + 1], nom: gens[i + 1].name } : null });
      corps.replaceChildren(S.el, h('div', { class: 'cpg-depart' }, exemple(), gros));
      bouton('C\'est parti !', () => {
        bouton('');
        let n = 3;
        const pas = () => { if (n === 0) { manche(i); return; } gros.textContent = String(n); gros.classList.remove('bat'); void gros.offsetWidth; gros.classList.add('bat'); sfx.beep(); n--; timers.push(setTimeout(pas, 800)); };
        pas();
      });
    }
    function manche(i) {
      const dire = (n, serie) => E.dire(points(n), serie >= 5 ? '🔥 Points doublés !' : serie ? `${serie} de suite` : 'La couleur de l\'encre, pas le mot');
      M = encre({ piege: opts.level === 'piege', surPoint: dire });
      dire(0, 0); corps.replaceChildren(M.el); bouton('');
      temps.set(Date.now() + opts.time * 1000, opts.time * 1000);
      sfx.go();
      timer = countdown({
        seconds: opts.time,
        onTick: (l, s, ch) => { if (!root.isConnected) { clear(); return; } if (ch && s <= 3 && s > 0) sfx.tick(); },
        onEnd: () => {
          const n = M.score, rec = get('couleurs-record', 0);
          M.fige(); temps.set(0);
          sfx.end(); buzz(200);
          if (n > rec) set('couleurs-record', n);
          scores[i] = n;
          E.dire(gens.length > 1 ? `${gens[i].name} : ${points(n)}` : points(n), n > rec ? 'Nouveau record !' : `Record : ${points(rec)}`);
          corps.replaceChildren(h('div', { class: 'cpg-fin' }, h('b', null, String(n)), h('span', null, n > 1 ? 'points' : 'point')));
          bouton(i + 1 < gens.length ? `Au tour ${de(gens[i + 1].name)}` : gens.length > 1 ? 'Résultats' : 'Rejouer', () => (gens.length > 1 ? pret(i + 1) : series(players)));
        },
      });
    }
    function fin() {
      const rows = gens.map((p, i) => ({ name: p.name, score: scores[i], perso: p.perso })), dernier = rows.slice().sort((a, b) => a.score - b.score)[0];
      clear();
      jn.replaceChildren(h('div', { class: 'center' }, h('h2', null, 'Résultats')), podium(rows), h('p', { class: 'center' }, `${dernier.name} a le plus petit score : ${sip(2)} !`),
        h('div', { class: 'host-dock' }, h('button', { class: 'btn btn-ghost', onclick: setup }, 'Réglages'), h('button', { class: 'btn btn-primary btn-big', onclick: () => series(getPlayers()) }, 'Rejouer')));
    }
    pret(0);
  }

  setup();
  return clear;
}
