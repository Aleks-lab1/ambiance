// La bombe dessinée du Bon Mot et de Patate chaude (styles « La bombe » de css/jeux.css).
import { h } from './ui.js';

const BOMB_SVG = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <path class="bm-fuse-burnt" d="M66 27 C 71 12, 84 16, 90 5"/>
  <path class="bm-fuse" d="M66 27 C 71 12, 84 16, 90 5"/>
  <g class="bm-body"><circle cx="43" cy="59" r="33"/><rect x="56" y="23" width="17" height="12" rx="3" transform="rotate(38 64.5 29)"/>
  <ellipse class="bm-shine" cx="31" cy="45" rx="9" ry="6" transform="rotate(-35 31 45)"/></g>
  <text class="bm-num" x="43" y="69">15</text>
  <g class="bm-spark"><g class="bm-spark-in"><polygon points="0,-11 3,-3 11,-4 4,2 7,10 0,5 -7,10 -4,2 -11,-4 -3,-3"/><circle r="3"/></g></g>
</svg>`;

/** La bombe : la mèche raccourcit avec le temps qui reste, l'étincelle brûle au bout. */
export function bombView() {
  const el = h('div', { class: 'bm-bomb', html: BOMB_SVG, 'data-state': 'idle' });
  const fuse = el.querySelector('.bm-fuse'), spark = el.querySelector('.bm-spark'), num = el.querySelector('.bm-num');
  let L = 0, lastF = -1, lastN = null;
  return {
    el,
    set(f, sec, chaude = typeof sec === 'number' && sec <= 3) {
      f = Math.max(0, Math.min(1, f));
      if (!L) { try { L = fuse.getTotalLength(); } catch (e) { L = 0; } }
      if (L && Math.abs(f - lastF) > 0.002) {
        lastF = f;
        fuse.style.strokeDasharray = `${(f * L).toFixed(2)} ${L.toFixed(2)}`;
        const p = fuse.getPointAtLength(f * L);
        spark.setAttribute('transform', `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`);
      }
      if (sec !== lastN) { lastN = sec; num.textContent = String(sec); }
      el.classList.toggle('low', chaude);
    },
    state(st) { el.dataset.state = st; if (st !== 'live') el.classList.remove('low'); },
    malus() { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); },
  };
}
