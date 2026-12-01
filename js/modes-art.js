// Les 3 grandes cases de l'accueil (Local, Online, TV Mode). Chaque case est un gros bouton qui s'enfonce sous le
// doigt, avec une petite scène dessinée en SVG : trois pions de jeu de société (toujours les mêmes joueurs) racontent
// le mode. Local : le téléphone saute de pion en pion. Online : chacun son téléphone, tous reliés au code du salon.
// TV Mode : la télé s'allume sur le QR code, les pions tiennent leur téléphone comme une manette.
// Chaque scène a une petite histoire animée (`play`) : au chargement, quand on appuie, et de temps en temps pour
// donner envie (une case à la fois). Styles : css/style.css (« Cases des modes »).

const CAST = ['#8f73ff', '#ffffff', '#3b7cff']; // les trois mêmes joueurs dans les trois scènes

/** Animations réduites : pas d'histoire, la scène reste immobile. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Petits dessins (repère 170 × 170) ----------
/** Un pion posé en (x, y) (milieu de son socle). `held` : ce qu'il tient (dessiné dans le pion, il saute avec lui). */
function pawn(x, y, fill, held = '') {
  return `<g transform="translate(${x} ${y})"><ellipse class="m-shadow" cy="1.5" rx="18" ry="4.4"/>`
    + `<g class="m-pawn"><path class="m-pp" fill="${fill}" d="M-16 0C-16-5-11-7-8-9.5C-6-12.5-6-17-5.2-21H5.2C6-17 6-12.5 8-9.5C11-7 16-5 16 0Z"/>`
    + `<rect class="m-pp" fill="${fill}" x="-9.5" y="-26.5" width="19" height="6" rx="3"/>`
    + `<circle class="m-pp" fill="${fill}" cy="-36" r="10.5"/><path class="m-shine" d="M-6.6-38.4a7 7 0 0 1 5.2-4.9"/>`
    + `${held}</g></g>`;
}

/** Un téléphone centré en (0, 0) (24 × 42). */
const phone = (screen = '') => '<rect class="m-ph" x="-12" y="-21" width="24" height="42" rx="5.5"/>'
  + `<rect class="m-scr" x="-9" y="-17" width="18" height="31" rx="2.5"/>${screen}`
  + '<rect class="m-bar" x="-3.2" y="16.3" width="6.4" height="1.9" rx=".95"/>';

const svg = (body) => `<svg viewBox="0 0 170 170" preserveAspectRatio="xMidYMax meet">${body}</svg>`;
const disc = '<circle class="m-disc" cx="90" cy="96" r="70"/>';

// QR code de la télé : 9 × 9 cases, les trois carrés de repère dans les coins.
const QR = ['111010111', '101100101', '111011111', '010110100', '101001011', '001110110', '111010011', '101110100', '111001101'];
function qr(x, y, size) {
  const c = size / 9;
  let out = '';
  QR.forEach((row, j) => [...row].forEach((v, i) => {
    if (v === '1') out += `<rect x="${(x + i * c).toFixed(2)}" y="${(y + j * c).toFixed(2)}" width="${(c + .25).toFixed(2)}" height="${(c + .25).toFixed(2)}"/>`;
  }));
  return `<g class="m-qr">${out}</g>`;
}

// ---------- Outils d'animation (Web Animations, rien si elles n'existent pas) ----------
const anim = (el, frames, opts) => (el && el.animate ? el.animate(frames, opts) : null);

/** Petit saut d'un pion (avec l'élan : il s'écrase, monte, retombe et s'écrase un peu). */
function hop(p, delay = 0, high = 1) {
  return anim(p, [
    { transform: 'none' },
    { transform: 'scale(1.1, .86)', offset: .14 },
    { transform: `translateY(${-13 * high}px) scale(.94, 1.08)`, offset: .45, easing: 'ease-in' },
    { transform: 'scale(1.1, .9)', offset: .78 },
    { transform: 'none' },
  ], { duration: 520, delay, easing: 'ease-out' });
}

/** Un écran qui s'illumine (téléphone qui reçoit le signal). */
function flash(scr, delay = 0) {
  const glow = getComputedStyle(scr).getPropertyValue('--glow').trim() || '#ffe066';
  return anim(scr, [{ fill: '#fff' }, { fill: glow, offset: .3 }, { fill: '#fff' }], { duration: 700, delay, easing: 'ease-out' });
}

/** Une pastille qui suit un chemin SVG (signal qui voyage). */
function travel(dot, path, delay, duration, reverse = false) {
  const len = path.getTotalLength();
  const frames = [];
  for (let k = 0; k <= 14; k++) {
    const t = k / 14;
    const p = path.getPointAtLength(len * (reverse ? 1 - t : t));
    frames.push({ transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${(.6 + .4 * Math.sin(Math.PI * t)).toFixed(2)})`, opacity: t === 0 || t === 1 ? 0 : 1 });
  }
  return anim(dot, frames, { duration, delay, easing: 'ease-in-out' });
}

// ---------- Les trois scènes ----------
// Local : trois pions, un seul téléphone qui passe de l'un à l'autre (tour complet : le dernier le rend au premier).
const LX = [34, 88, 142], LY = [150, 160, 150];
const carryAt = (i) => [LX[i], LY[i] - 79];
function passPath(a, b) {
  const [x0, y0] = carryAt(a), [x1, y1] = carryAt(b);
  const lift = b === 0 ? 34 : 22;
  const cy = 2 * (Math.min(y0, y1) - lift) - (y0 + y1) / 2;
  return `M${x0} ${y0}Q${(x0 + x1) / 2} ${cy} ${x1} ${y1}`;
}

function localScene() {
  const holder0 = 1;
  const [cx, cy] = carryAt(holder0);
  const html = svg(disc
    + `<path class="m-dash m-pass" d="${passPath(holder0, 2)}"/>`
    + LX.map((x, i) => pawn(x, LY[i], CAST[i])).join('')
    + `<g class="m-carry" style="transform: translate(${cx}px, ${cy}px) rotate(-10deg)">${phone('<text class="m-q" y="5.5" text-anchor="middle">?</text>')}</g>`);
  return {
    html,
    setup(root) {
      let holder = holder0;
      const carry = root.querySelector('.m-carry');
      const pass = root.querySelector('.m-pass');
      const pawns = root.querySelectorAll('.m-pawn');
      let busy = false;
      return {
        play(strong = false) {
          if (busy) return;
          busy = true;
          const from = holder, to = (holder + 1) % 3;
          const [x0, y0] = carryAt(from), [x1, y1] = carryAt(to);
          const lift = (to === 0 ? 34 : 22) * (strong ? 1.25 : 1);
          const turn = to === 0 ? -360 : 360;
          const frames = [];
          for (let k = 0; k <= 20; k++) {
            const t = k / 20;
            const e = t < .5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
            const x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e - lift * 4 * e * (1 - e);
            frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(-10 + turn * e).toFixed(1)}deg)` });
          }
          const dur = to === 0 ? 760 : 600;
          hop(pawns[from], 0, .5);
          anim(pass, [{ opacity: .5 }, { opacity: 0, offset: .25 }, { opacity: 0 }], { duration: dur + 200 });
          carry.style.transform = `translate(${x1}px, ${y1}px) rotate(-10deg)`;
          anim(carry, frames, { duration: dur, easing: 'linear' });
          hop(pawns[to], dur - 120, strong ? 1.3 : 1);
          holder = to;
          setTimeout(() => { pass.setAttribute('d', passPath(to, (to + 1) % 3)); busy = false; }, dur + 120);
        },
      };
    },
  };
}

// Online : chaque pion tient son téléphone, tous reliés au code du salon (le code se tape, le signal descend).
const OX = [30, 88, 146], OY = [152, 161, 152];
const CODE = 'KWPZ';
function onlineScene() {
  const held = `<g class="m-held" transform="translate(12 -18) rotate(10) scale(.6)">${phone()}</g>`;
  const ends = OX.map((x, i) => [x + 14, OY[i] - 36]);
  const html = svg(disc
    + ends.map(([x, y]) => `<path class="m-dash m-link" d="M88 37C88 62 ${x} ${y - 30} ${x} ${y}"/>`).join('')
    + [...CODE].map((c, i) => `<g class="m-tile"><rect x="${49 + i * 20}" y="11" width="17" height="21" rx="4.5"/><text x="${57.5 + i * 20}" y="27" text-anchor="middle">${c}</text></g>`).join('')
    + OX.map((x, i) => pawn(x, OY[i], CAST[i], held)).join('')
    + OX.map(() => '<circle class="m-dot" r="4.2"/>').join(''));
  return {
    html,
    setup(root) {
      const tiles = root.querySelectorAll('.m-tile');
      const links = root.querySelectorAll('.m-link');
      const dots = root.querySelectorAll('.m-dot');
      const pawns = root.querySelectorAll('.m-pawn');
      const screens = root.querySelectorAll('.m-held .m-scr');
      return {
        play(strong = false) {
          tiles.forEach((t, i) => anim(t, [{ transform: 'none' }, { transform: 'translateY(-5px) scale(1.12)', offset: .4 }, { transform: 'none' }], { duration: 300, delay: i * 70, easing: 'ease-out' }));
          [1, 0, 2].forEach((i, k) => {
            const d = 300 + k * 110;
            travel(dots[i], links[i], d, 460);
            flash(screens[i], d + 400);
            hop(pawns[i], d + 380, strong ? 1.3 : 1);
          });
        },
      };
    },
  };
}

// TV Mode : la télé s'allume sur le QR code ; les pions tiennent leur téléphone en travers, comme une manette.
const TX = [36, 88, 140], TY = [158, 162, 158];
function tvScene() {
  // Téléphone tenu en travers : une croix et deux boutons à l'écran, comme une manette.
  const pad = '<g class="m-held" transform="translate(0 -15) scale(.62)">'
    + '<rect class="m-ph" x="-21" y="-12" width="42" height="24" rx="5.5"/><rect class="m-scr" x="-17" y="-8.5" width="34" height="17" rx="2.5"/>'
    + '<path class="m-padx" d="M-9.5-4.5v9M-14 0h9"/><circle class="m-btn" cx="7" cy="-2.5" r="2.4"/><circle class="m-btn" cx="11.5" cy="2.5" r="2.4"/></g>';
  const html = svg(disc
    + '<path class="m-leg" d="M78 84l-7 11M120 84l7 11"/>'
    + '<rect class="m-tv" x="34" y="8" width="120" height="78" rx="10"/>'
    + `<g class="m-screen"><rect class="m-tvscr" x="41" y="15" width="106" height="64" rx="4"/>${qr(72, 20, 54)}</g>`
    + '<rect class="m-blink" x="41" y="15" width="106" height="64" rx="4"/>'
    + TX.map((x, i) => pawn(x, TY[i], CAST[i], pad)).join(''));
  return {
    html,
    setup(root) {
      const screen = root.querySelector('.m-screen');
      const blink = root.querySelector('.m-blink');
      const pawns = root.querySelectorAll('.m-pawn');
      const pads = root.querySelectorAll('.m-held .m-scr');
      return {
        play(strong = false) {
          anim(screen, [{ transform: 'scale(1, .02)', opacity: 1 }, { transform: 'scale(1, .02)', offset: .2 }, { transform: 'scale(1, 1)' }], { duration: 420, easing: 'cubic-bezier(.2, .9, .3, 1.2)' });
          anim(blink, [{ opacity: 1 }, { opacity: .9, offset: .3 }, { opacity: 0 }], { duration: 520, easing: 'ease-out' });
          [0, 1, 2].forEach((i) => {
            flash(pads[i], 420 + i * 100);
            hop(pawns[i], 400 + i * 100, strong ? 1.3 : 1);
          });
        },
      };
    },
  };
}

const SCENES = { local: localScene, online: onlineScene, tv: tvScene };

/** Scène d'une case : { el, play(fort) }. `play` ne fait rien en animations réduites. */
export function modeScene(id) {
  const s = SCENES[id]();
  const el = document.createElement('span');
  el.className = 'mode-scene';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = s.html;
  const story = s.setup(el);
  let last = 0;
  return {
    el,
    play(strong = false) {
      // Pas deux histoires l'une sur l'autre (survol + tour automatique), sauf l'appui qui passe toujours.
      if (calm() || (!strong && performance.now() - last < 1200)) return;
      last = performance.now();
      story.play(strong);
    },
  };
}

/**
 * Gros bouton qui s'enfonce : la face descend sur sa tranche tant que le doigt appuie (les pions se tassent),
 * puis au lâcher la scène joue son histoire et on part un instant après (le temps de voir le bouton remonter).
 */
export function pressable(card, { play, onDown, onGo }) {
  let leaving = false;
  const release = () => card.classList.remove('is-down');
  card.addEventListener('pointerdown', (e) => {
    if (e.button || leaving) return;
    card.classList.add('is-down');
    onDown?.();
  });
  // Souris : la scène joue son histoire quand on arrive sur la case.
  card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') play(); });
  card.addEventListener('pointerup', release);
  card.addEventListener('pointercancel', release);
  card.addEventListener('pointerleave', release);
  card.addEventListener('click', () => {
    if (leaving) return;
    leaving = true;
    card.classList.add('is-down'); // clavier (Entrée, Espace) : on montre l'appui aussi
    requestAnimationFrame(() => setTimeout(release, 70));
    play(true);
    setTimeout(() => { leaving = false; onGo(); }, calm() ? 60 : 240);
  });
}
