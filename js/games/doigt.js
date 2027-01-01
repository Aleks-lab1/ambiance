// Qui commence ? Chacun pose un doigt, le hasard choisit.
import { h, seg, shuffle } from '../ui.js';
import { avantPartie, onlineBanner, rulesInfo } from '../common.js';
import { get, set } from '../store.js';
import { sfx, buzz } from '../sfx.js';
import { figures } from '../partie.js';
import { couleurPerso } from '../perso.js';

const COULEURS = ['rose', 'ciel', 'jaune', 'vert', 'violet', 'orange', 'turquoise', 'rouge', 'blanc', 'fuchsia'];
const EQUIPES = ['#ffe07a', '#a3d8ff'];

export function start(ctx) {
  const { root, meta } = ctx;
  let cleanupZone = null;
  const opts = Object.assign({ mode: 'one' }, get('doigt', {}));

  function setup() {
    cleanupZone && cleanupZone();
    avantPartie(ctx,
      onlineBanner(ctx, 'doigt', { text: 'Chacun pose son doigt sur son propre téléphone : pratique quand on n\'est pas tous autour du même écran.' }),
      rulesInfo(meta, 'Ou sur un seul téléphone'),
      h('label', { class: 'field' }, 'Mode', seg([{ value: 'one', label: '1 gagnant' }, { value: 'teams', label: '2 équipes' }, { value: 'order', label: 'Ordre de jeu' }], opts.mode, (v) => { opts.mode = v; set('doigt', opts); })),
      h('div', { class: 'grow' }),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: zone }, '☝️ C\'est parti'));
  }

  function zone() {
    const touches = new Map(), figs = figures({ tete: true }); // id -> { x, y, el }
    let phase = 'wait', timer = null, k = 0;
    const hint = h('div', { class: 'hint' }, h('b', null, 'Posez tous un doigt'), h('span', null, 'et ne bougez plus : 2 doigts au moins'));
    const close = h('button', { class: 'icon-btn', 'aria-label': 'Fermer', onclick: () => { teardown(); setup(); } }, '✕');
    const again = h('button', { class: 'btn btn-primary hidden', onclick: reset }, 'Recommencer');
    const dit = h('div', { class: 'chz-dit', 'aria-live': 'polite' });
    const el = h('div', { class: 'touch-zone' }, hint, h('div', { class: 'top-ui' }, close, dit), h('div', { class: 'bas-ui' }, again));
    document.body.append(el);

    function reset() {
      phase = 'wait';
      clearTimeout(timer);
      for (const t of touches.values()) t.el.remove();
      touches.clear();
      again.classList.add('hidden');
      hint.hidden = false; dit.textContent = ''; el.classList.remove('compte');
    }

    function schedule() {
      clearTimeout(timer);
      if (phase !== 'wait') return;
      hint.hidden = touches.size > 0;
      el.classList.remove('compte');
      dit.textContent = touches.size === 1 ? 'Encore un doigt…' : touches.size ? 'Ne bougez plus…' : '';
      if (touches.size >= 2) { void el.offsetWidth; el.classList.add('compte'); timer = setTimeout(choose, 2200); }
    }

    // Un gagnant : une lumière court d'un doigt à l'autre, ralentit et s'arrête.
    function choose() {
      if (touches.size < 2) return;
      phase = 'done'; el.classList.remove('compte');
      const list = shuffle([...touches.values()]);
      if (opts.mode !== 'one') {
        list.forEach((t, i) => { if (opts.mode === 'teams') { t.el.style.setProperty('--f', EQUIPES[i % 2]); t.el.classList.add('equipe'); } t.num.textContent = String(opts.mode === 'teams' ? (i % 2) + 1 : i + 1); });
        fini(opts.mode === 'teams' ? 'Équipe 1 ou équipe 2 ?' : 'Votre ordre de jeu');
        return;
      }
      dit.textContent = 'Qui commence ?';
      const ronde = [...touches.values()], but = ronde.indexOf(list[0]), pas = Math.max(9, ronde.length * 2), calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
      let i = calme ? pas : 0;
      const suite = () => {
        ronde.forEach((t, n) => t.el.classList.toggle('lum', n === ((but - pas + i) % ronde.length + ronde.length) % ronde.length));
        sfx.tick();
        if (i++ < pas) timer = setTimeout(suite, 55 + Math.pow(i / pas, 3) * 260);
        else timer = setTimeout(() => { ronde.forEach((t) => { t.el.classList.remove('lum'); t.el.classList.add(t === list[0] ? 'winner' : 'loser'); }); const p = figs.perso(list[0].pid); if (p) p.sauter(); fini('À toi de commencer !'); }, calme ? 0 : 340);
      };
      suite();
    }
    function fini(texte) { dit.textContent = texte; sfx.fanfare(); buzz([80, 40, 120]); again.classList.remove('hidden'); }

    // Pointer Events : multi-touch sur mobile, et chaque clic = un « doigt » à la souris.
    let mouseId = 100000;
    const onDown = (e) => {
      if (phase !== 'wait' || e.target.closest('button')) return;
      e.preventDefault();
      const id = e.pointerType === 'mouse' ? mouseId++ : e.pointerId;
      const perso = { couleur: COULEURS[k % COULEURS.length] }, pid = 'd' + k++, num = h('b');
      const d = h('div', { class: 'finger', style: { left: e.clientX + 'px', top: e.clientY + 'px', '--f': couleurPerso(perso.couleur) } }, h('i'), figs.fig({ pid, perso }), num);
      el.append(d);
      touches.set(id, { el: d, pid, num });
      sfx.pop();
      schedule();
    };
    const onMove = (e) => {
      const x = touches.get(e.pointerId);
      if (x && e.pointerType !== 'mouse') { x.el.style.left = e.clientX + 'px'; x.el.style.top = e.clientY + 'px'; }
    };
    const onUp = (e) => {
      if (phase !== 'wait' || e.pointerType === 'mouse') return;
      const x = touches.get(e.pointerId);
      if (x) { x.el.remove(); touches.delete(e.pointerId); }
      schedule();
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    function teardown() { clearTimeout(timer); figs.destroy(); el.remove(); cleanupZone = null; }
    cleanupZone = teardown;
  }

  setup();
  return () => cleanupZone && cleanupZone();
}
