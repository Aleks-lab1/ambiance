// Petit bac : lettre + catégories + chrono.
import { h, topbar, seg, shuffle, pick, countdown, toggleRow } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { get, set } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { monde, barreTemps } from '../partie.js';
import { tuileLettre, listeBac } from '../lettres-vue.js';

const EASY = 'ABCDEFGHIJLMNOPRSTV';
const ALL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function start(ctx) {
  const { root, meta } = ctx;
  let timer = null;
  let anim = null, suite = null, temps = null;
  const arret = () => { if (timer) timer.stop(); clearInterval(anim); clearTimeout(suite); if (temps) temps.stop(); };
  const opts = Object.assign({ count: 6, time: 120, hard: false }, get('petitbac', {}));
  const save = () => set('petitbac', opts);
  const dataP = import('../data/petitbac.js').then((m) => m.default);
  const used = [];

  function setup() {
    arret();
    avantPartie(ctx,
      onlineBanner(ctx, 'petitbac', { text: 'Chacun écrit ses réponses sur son téléphone : les points sont comptés automatiquement.' }),
      rulesInfo(meta),
      h('label', { class: 'field' }, 'Nombre de catégories', seg([4, 5, 6, 8].map((v) => ({ value: v, label: String(v) })), opts.count, (v) => { opts.count = v; save(); })),
      h('label', { class: 'field' }, 'Chrono', seg([60, 90, 120, 180].map((v) => ({ value: v, label: v < 120 ? v + ' s' : (v / 60) + ' min' })), opts.time, (v) => { opts.time = v; save(); })),
      toggleRow('Lettres difficiles', 'Inclure K, Q, U, W, X, Y, Z', opts.hard, (v) => { opts.hard = v; save(); }),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: () => dataP.then(round) }, '🔤 Tirer une lettre'));
  }

  function round(cats) {
    arret();
    const letters = (opts.hard ? ALL : EASY).split('');
    let avail = letters.filter((l) => !used.includes(l));
    if (!avail.length) { used.length = 0; avail = letters; }
    const letter = pick(avail);
    used.push(letter);
    const chosen = shuffle(cats.slice()).slice(0, opts.count);
    const tuile = tuileLettre('?', 'tirage'), big = tuile.firstChild;
    const top = topbar(ctx, { onBack: setup });
    root.replaceChildren(top, monde('ici', h('div', { class: 'bac-tirage' }, tuile)));
    let i = 0;
    anim = setInterval(() => {
      big.textContent = pick(letters);
      sfx.tick();
      if (++i > 14) {
        clearInterval(anim);
        big.textContent = letter;
        tuile.classList.add('sortie');
        sfx.go(); buzz(60);
        suite = setTimeout(() => play(letter, chosen, top), 900);
      }
    }, 80);
  }

  function play(letter, chosen, top) {
    const t = temps = barreTemps({ now: () => Date.now() });
    const zone = h('div', null, h('p', null, 'Chacun écrit sur sa feuille un mot par catégorie.'), t.el), bas = h('div', { class: 'host-dock' });
    root.replaceChildren(top, monde('ici', h('div', { class: 'bac-tete' }, tuileLettre(letter), zone), listeBac(chosen), bas));
    bas.append(h('button', { class: 'btn btn-big bac-stop', onclick: () => end(true) }, '✋ STOP !'));
    t.set(Date.now() + opts.time * 1000, opts.time * 1000);
    timer = countdown({
      seconds: opts.time,
      onTick: (l, s, ch) => { if (!root.isConnected) { arret(); return; } if (ch && s <= 5 && s > 0) sfx.tick(); },
      onEnd: () => end(false),
    });
    function end(manual) {
      arret();
      sfx.bad(); buzz([200, 100, 200]);
      const pts = (n, cls, quoi) => h('li', null, h('b', { class: cls }, String(n)), h('span', null, quoi));
      zone.replaceChildren(h('h2', null, manual ? 'STOP !' : 'Temps écoulé !'), h('p', null, 'Stylos en l\'air, on lit ses réponses à voix haute.'));
      zone.parentElement.after(h('ul', { class: 'bac-bareme jn-carte' }, pts(2, 'uniq', 'personne d\'autre ne l\'a'), pts(1, 'shared', 'quelqu\'un a écrit la même'), pts(0, 'vide', 'rien, ou refusée par le groupe')));
      bas.replaceChildren(h('button', { class: 'btn btn-primary btn-big', onclick: () => dataP.then(round) }, 'Nouvelle lettre'));
    }
  }

  setup();
  return arret;
}
