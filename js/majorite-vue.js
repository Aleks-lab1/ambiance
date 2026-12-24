// Composants visuels partagés pour « La majorité » (local, en ligne et TV).
// Barre bicolore 50/50 qui glisse en douceur vers le vrai pourcentage après réponse,
// sélecteur des 2 modes au lancement et mise en forme des choix.
import { h, setText } from './ui.js';
import { calm } from './rangees.js';

export const MODES_MAJORITE = [
  {
    id: 'deviner',
    emoji: '🎯',
    name: 'Deviner la majorité',
    desc: 'Trouve ce que la plupart des gens ont choisi pour marquer des points.',
  },
  {
    id: 'avis',
    emoji: '💭',
    name: 'Ton propre avis',
    desc: 'Vote selon tes goûts et découvre si tu penses comme la majorité.',
  },
];

/** Sélecteur visuel des 2 modes de jeu (2 grandes cartes cliquables dès le lancement). */
export function modeCards(value, onPick) {
  const wrap = h('div', { class: 'mj-modes', role: 'radiogroup', 'aria-label': 'Mode de jeu' });
  const render = () => wrap.replaceChildren(...MODES_MAJORITE.map((m) => h('button', {
    type: 'button',
    class: 'mj-mode-card' + (m.id === value ? ' on' : ''),
    role: 'radio',
    'aria-checked': m.id === value ? 'true' : 'false',
    onclick: () => { value = m.id; render(); onPick(m.id); },
  },
    h('span', { class: 'mj-mode-emo' }, m.emoji),
    h('span', { class: 'mj-mode-txt' }, h('b', null, m.name), h('small', null, m.desc)),
    h('span', { class: 'mj-mode-check', 'aria-hidden': 'true' }, m.id === value ? '✓' : ''),
  )));
  render();
  return wrap;
}

/**
 * Barre de pourcentage bicolore : part toujours de 50 % / 50 % aux couleurs des 2 choix,
 * puis glisse vers le vrai pourcentage (pctA / 100 - pctA) quand reveal(pctA) est appelé.
 */
export function barreMajorite({ grand = false } = {}) {
  const fillA = h('div', { class: 'mj-fill a' });
  const fillB = h('div', { class: 'mj-fill b' });
  const pin = h('div', { class: 'mj-pin', 'aria-hidden': 'true' }, '?');
  const numA = h('span', { class: 'mj-num a' }, '50 %');
  const numB = h('span', { class: 'mj-num b' }, '50 %');
  const track = h('div', { class: 'mj-bar' }, fillA, fillB, pin, h('div', { class: 'mj-nums' }, numA, numB));
  const srcEl = h('div', { class: 'mj-src', hidden: true });
  const el = h('div', { class: 'mj-bar-wrap' + (grand ? ' grand' : '') }, track, srcEl);
  let raf = 0;

  const stop = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };

  function reset() {
    stop();
    track.classList.remove('revealed', 'instant');
    delete track.dataset.win;
    track.style.setProperty('--p', '50%');
    pin.textContent = '?';
    numA.textContent = '50 %';
    numB.textContent = '50 %';
    numA.classList.remove('win');
    numB.classList.remove('win');
    srcEl.hidden = true;
    srcEl.textContent = '';
  }

  /** Dévoile le vrai pourcentage (0..100 pour l'option A). `instant` évite l'animation (reconnexion / reprise). */
  function reveal(pctA, source = '', { instant = false } = {}) {
    stop();
    const targetA = Math.max(1, Math.min(99, Math.round(pctA)));
    const targetB = 100 - targetA;
    const win = targetA >= targetB ? 0 : 1;
    const skip = instant || calm();

    track.dataset.win = String(win);
    pin.textContent = '★';
    if (source) {
      srcEl.hidden = false;
      setText(srcEl, `📊 Vrai sondage · ${source}`);
    }

    if (skip) {
      track.classList.add('instant', 'revealed');
      track.style.setProperty('--p', targetA + '%');
      numA.textContent = targetA + ' %';
      numB.textContent = targetB + ' %';
      numA.classList.toggle('win', win === 0);
      numB.classList.toggle('win', win === 1);
      return;
    }

    // Repart visuellement de 50 % puis lance la transition CSS + compteur fluide.
    track.classList.remove('instant', 'revealed');
    track.style.setProperty('--p', '50%');
    void track.offsetWidth;
    track.classList.add('revealed');
    requestAnimationFrame(() => {
      track.style.setProperty('--p', targetA + '%');
    });

    const t0 = performance.now();
    const dur = 900;
    const easeOut = (t) => 1 - Math.pow(1 - t, 3);
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const curA = Math.round(50 + (targetA - 50) * easeOut(t));
      numA.textContent = curA + ' %';
      numB.textContent = (100 - curA) + ' %';
      if (t < 1) {
        raf = requestAnimationFrame(step);
      } else {
        raf = 0;
        numA.textContent = targetA + ' %';
        numB.textContent = targetB + ' %';
        numA.classList.toggle('win', win === 0);
        numB.classList.toggle('win', win === 1);
      }
    };
    raf = requestAnimationFrame(step);
  }

  reset();
  return { el, reset, reveal, destroy: stop };
}
