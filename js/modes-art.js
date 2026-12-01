// Les 3 grandes cases de l'accueil (Local, Online, TV Mode). Chaque case est un gros bouton qui s'enfonce sous le
// doigt (et bascule du côté où on appuie), avec un petit diorama dessiné en SVG : trois pions de jeu de société
// (toujours les mêmes joueurs, ombrés comme de vraies pièces) posés sur un plateau en damier vu en perspective.
// Local : un seul plateau, le téléphone saute de pion en pion. Online : chacun sur sa petite île, tous reliés au code
// du salon. TV Mode : la télé au fond du plateau affiche le QR code, les pions tiennent leur téléphone comme une manette.
// Au chargement, les plateaux surgissent et les pions tombent dessus (`intro`) ; chaque scène a aussi une petite histoire
// (`play`) : à l'appui, au survol de la souris et de temps en temps pour donner envie. Styles : css/style.css
// (« Cases des modes »).
// Détails marrants : chapeau de fête du pion blanc, dé et confettis sur le plateau, téléphone qui vibre avant d'être
// passé (et le pion blanc qui le garde parfois pour lui : il triche), un joueur en ligne depuis son île à palmier, un
// chat qui dort sur la télé (sa queue bouge, il sursaute quand la télé s'allume), pions qui trépignent si on garde le
// doigt appuyé.

// Les trois mêmes joueurs dans les trois scènes.
const CAST = ['#8f73ff', '#ffffff', '#3b7cff'];

/** Animations réduites : pas d'entrée en scène ni d'histoire, tout reste immobile. */
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- Petits dessins (repère 170 × 170) ----------
// Silhouette d'un pion (milieu du socle en 0, 0) : socle évasé, col, tête.
const SIL = '<path d="M-16 0C-16-5-11-7-8-9.5C-6-12.5-6-17-5.2-21H5.2C6-17 6-12.5 8-9.5C11-7 16-5 16 0Z"/>'
  + '<rect x="-9.5" y="-26.5" width="19" height="6" rx="3"/><circle cy="-36" r="10.5"/>';

/** Définitions communes d'une scène : la silhouette du pion et son ombre propre (le bord droit, plus sombre). */
const defs = (u) => `<defs><g id="msil-${u}">${SIL}</g>`
  + `<mask id="mshade-${u}" maskUnits="userSpaceOnUse" x="-30" y="-60" width="60" height="70">`
  + `<use href="#msil-${u}" fill="#fff"/><use href="#msil-${u}" x="-6" y="-2" fill="#000"/></mask></defs>`;

/**
 * Un pion posé en (x, y). Il est dessiné à plat (couleur + trait), puis son bord droit est assombri (masque) et un reflet
 * éclaire sa tête. `held` : ce qu'il tient (dessiné dans le pion : il saute avec lui).
 */
function pawn(u, x, y, fill, { s = .84, held = '' } = {}) {
  return `<g transform="translate(${x} ${y}) scale(${s})"><ellipse class="m-shadow" cx="4" cy="1" rx="20" ry="5.5"/>`
    + `<g class="m-drop"><g class="m-pawn"><use href="#msil-${u}" class="m-pp" fill="${fill}"/>`
    + `<rect class="m-shade" x="-20" y="-50" width="40" height="52" mask="url(#mshade-${u})"/>`
    + '<path class="m-shine" d="M-6.6-38.4a7 7 0 0 1 5.2-4.9"/><path class="m-shine m-shine2" d="M-10.5-4.5c.6-2.4 2-3.9 3.6-5"/>'
    + `${held}</g></g></g>`;
}

/** Un téléphone centré en (0, 0) (24 × 42). */
const phone = (screen = '') => '<rect class="m-ph" x="-12" y="-21" width="24" height="42" rx="5.5"/>'
  + `<rect class="m-scr" x="-9" y="-17" width="18" height="31" rx="2.5"/>${screen}`
  + '<rect class="m-bar" x="-3.2" y="16.3" width="6.4" height="1.9" rx=".95"/>';

/**
 * Plateau de jeu vu en perspective (losange de dessus en damier n × n, deux tranches), centré en (cx, cy) :
 * demi-largeur w, demi-hauteur w / 2, épaisseur t.
 */
function board(cx, cy, w, t, n = 4) {
  const h = w / 2, p = (x, y) => `${+x.toFixed(2)} ${+y.toFixed(2)}`;
  const top = `M${p(cx, cy - h)}L${p(cx + w, cy)}L${p(cx, cy + h)}L${p(cx - w, cy)}Z`;
  const left = `M${p(cx - w, cy)}L${p(cx, cy + h)}L${p(cx, cy + h + t)}L${p(cx - w, cy + t)}Z`;
  const right = `M${p(cx, cy + h)}L${p(cx + w, cy)}L${p(cx + w, cy + t)}L${p(cx, cy + h + t)}Z`;
  let cells = '';
  const ux = w / n, uy = h / n; // un pas vers la droite (u) ou vers la gauche (v) sur le dessus
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if ((i + j) % 2) continue;
      const x = cx + (i - j) * ux, y = cy - h + (i + j) * uy;
      cells += `M${p(x, y)}L${p(x + ux, y + uy)}L${p(x, y + 2 * uy)}L${p(x - ux, y + uy)}Z`;
    }
  }
  return `<g class="m-board"><path class="m-bl" d="${left}"/><path class="m-br" d="${right}"/><path class="m-bt" d="${top}"/>`
    + `<path class="m-ba" d="${cells}"/><path class="m-bo" d="${top}"/></g>`;
}

/** Petit dé posé sur le plateau (vu en perspective comme lui), centré en (cx, cy), demi-largeur s. */
function die(cx, cy, s) {
  const h = s / 2, t = s * .95;
  const pip = (x, y) => `<ellipse class="m-pip" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(s * .14).toFixed(2)}" ry="${(s * .08).toFixed(2)}"/>`;
  const side = (x, y) => `<circle class="m-pip" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(s * .1).toFixed(2)}"/>`;
  return '<g class="m-die">'
    + `<path class="m-dl" d="M${cx - s} ${cy}L${cx} ${cy + h}L${cx} ${cy + h + t}L${cx - s} ${cy + t}Z"/>`
    + `<path class="m-dr" d="M${cx} ${cy + h}L${cx + s} ${cy}L${cx + s} ${cy + t}L${cx} ${cy + h + t}Z"/>`
    + `<path class="m-dt" d="M${cx} ${cy - h}L${cx + s} ${cy}L${cx} ${cy + h}L${cx - s} ${cy}Z"/>`
    + pip(cx, cy - h * .5) + pip(cx, cy) + pip(cx, cy + h * .5)
    + side(cx - s * .72, cy + t * .3) + side(cx - s * .28, cy + h * .62 + t * .62)
    + side(cx + s * .5, cy + h * .5 + t * .5) + '</g>';
}
/** Confettis tombés sur le plateau : [x, y, angle, couleur]. */
const confetti = (list) => `<g class="m-confetti">${list.map(([x, y, a, c]) => `<rect x="${x - 2.4}" y="${y - 1.2}" width="4.8" height="2.4" rx=".6" fill="${c}" transform="rotate(${a} ${x} ${y})"/>`).join('')}</g>`;
/** Chapeau de fête (dans le repère du pion : posé de travers sur sa tête). */
const HAT = '<g class="m-hat"><path class="m-hatc" d="M-8-43.8 6.8-46.2 1.2-64Z"/>'
  + '<path class="m-hats" d="M-4.96-50.47 4.95-52.07M-2.3-56.3 3.33-57.24"/><circle class="m-pom" cx="1.2" cy="-64.5" r="3.2"/></g>';
/** Palmier (Online : un des joueurs joue depuis son île). */
const PALM = '<g class="m-palm"><path class="m-trunko" d="M13 134C11 121 13 109 19 100"/><path class="m-trunk" d="M13 134C11 121 13 109 19 100"/>'
  + '<path class="m-leaf" d="M19 100C14 93 7 92 1.5 96C7 95 13 96 19 100Z"/><path class="m-leaf" d="M19 100C17 91 20 84 26 81C23 87 21 93 19 100Z"/>'
  + '<path class="m-leaf" d="M19 100C25 93 32 93 37 97C31 96 25 97 19 100Z"/><path class="m-leaf" d="M19 100C12 100 6 105 5 112C9 106 14 103 19 100Z"/>'
  + '<path class="m-leaf" d="M19 100C26 100 31 105 32 111C28 106 24 103 19 100Z"/>'
  + '<circle class="m-nut" cx="17" cy="102.6" r="2.5"/><circle class="m-nut" cx="21.6" cy="103" r="2.5"/></g>';
/** Chat qui dort sur la télé (queue qui pend devant l'écran ; ses petits « z » sont dessinés à côté). */
const CAT = '<g class="m-cat"><g class="m-tailg"><path class="m-tailo" d="M124 13C132 13.5 134 23 130 31"/><path class="m-tail" d="M124 13C132 13.5 134 23 130 31"/></g>'
  + '<path class="m-catb" d="M101 16.5C101 8.5 107.5 5.5 114 5.5C120.5 5.5 127 9 127 16.5Z"/><path class="m-stripe" d="M115.5 6.5v4M121 8.2v3.8"/>'
  + '<path class="m-catb" d="M97.6 8.6 97.4 1.4 102.6 5.2ZM105.4 5.2 110.6 1.4 110.4 8.6Z"/><circle class="m-catb" cx="104" cy="10.6" r="6"/>'
  + '<path class="m-eye" d="M100.4 10.4q1.5 1.3 3 0M104.6 10.4q1.5 1.3 3 0"/></g>';

const svg = (u, body) => `<svg viewBox="0 0 170 170" preserveAspectRatio="xMidYMax meet">${defs(u)}${body}</svg>`;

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
    { transform: `translateY(${-15 * high}px) scale(.94, 1.08)`, offset: .45, easing: 'ease-in' },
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
function travel(dot, path, delay, duration) {
  const len = path.getTotalLength();
  const frames = [];
  for (let k = 0; k <= 14; k++) {
    const t = k / 14;
    const p = path.getPointAtLength(len * t);
    frames.push({ transform: `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) scale(${(.6 + .4 * Math.sin(Math.PI * t)).toFixed(2)})`, opacity: t === 0 || t === 1 ? 0 : 1 });
  }
  return anim(dot, frames, { duration, delay, easing: 'ease-in-out' });
}

/** Entrée en scène : les plateaux surgissent (rebond), puis les pions tombent dessus l'un après l'autre. */
function intro(root, delay) {
  const pop = { easing: 'cubic-bezier(.2, .9, .3, 1.35)', fill: 'backwards' };
  root.querySelectorAll('.m-board').forEach((b, i) => anim(b, [
    { transform: 'translateY(18px) scale(.7)', opacity: 0 }, { transform: 'none', opacity: 1 },
  ], { ...pop, duration: 480, delay: delay + i * 70 }));
  root.querySelectorAll('.m-rise').forEach((b, i) => anim(b, [
    { transform: 'translateY(10px) scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 },
  ], { ...pop, duration: 420, delay: delay + 140 + i * 50 }));
  // L'ombre de chaque pion grandit pendant qu'il tombe ; les pointillés arrivent quand tout est posé.
  root.querySelectorAll('.m-shadow').forEach((sh, i) => anim(sh, [
    { transform: 'scale(.2)', opacity: 0 }, { transform: 'scale(1)', opacity: .2 },
  ], { duration: 360, delay: delay + 260 + i * 110, easing: 'ease-in', fill: 'backwards' }));
  root.querySelectorAll('.m-dash').forEach((d) => anim(d, [{ opacity: 0 }, { opacity: .55 }], { duration: 400, delay: delay + 800, fill: 'backwards' }));
  root.querySelectorAll('.m-drop').forEach((p, i) => anim(p, [
    { transform: 'translateY(-90px)', opacity: 0 },
    { transform: 'translateY(0)', opacity: 1, offset: .55, easing: 'ease-out' },
    { transform: 'scale(1.18, .8)', offset: .72 },
    { transform: 'scale(.96, 1.05)', offset: .86 },
    { transform: 'none' },
  ], { duration: 620, delay: delay + 260 + i * 110, easing: 'ease-in', fill: 'backwards' }));
}

// ---------- Les trois scènes ----------
// Local : un plateau, trois pions, un seul téléphone qui passe de l'un à l'autre (le dernier le rend au premier).
const LX = [50, 86, 122], LY = [122, 141, 122];
const carryAt = (i) => [LX[i], LY[i] - 63];
const LIFT = (to) => (to === 0 ? 30 : 20);
function passPath(a, b) {
  const [x0, y0] = carryAt(a), [x1, y1] = carryAt(b);
  const cy = 2 * (Math.min(y0, y1) - LIFT(b)) - (y0 + y1) / 2;
  return `M${x0} ${y0}Q${(x0 + x1) / 2} ${cy} ${x1} ${y1}`;
}

function localScene() {
  const holder0 = 1;
  const [cx, cy] = carryAt(holder0);
  const html = svg('l', board(86, 116, 74, 12)
    + confetti([[68, 101, 25, '#ffd84d'], [104, 99, -30, '#8f73ff'], [36, 117, 60, '#2fd4b6'], [112, 137, -15, '#3b7cff'], [58, 139, 40, '#ff4d8d'], [131, 112, 75, '#ffd84d']])
    + die(100, 104, 6.5)
    + `<path class="m-dash m-pass" d="${passPath(holder0, 2)}"/>`
    + LX.map((x, i) => pawn('l', x, LY[i], CAST[i], { held: i === 1 ? HAT : '' })).join('')
    + `<g class="m-carry" style="transform: translate(${cx}px, ${cy}px) rotate(-10deg)"><path class="m-buzz" d="M-14.5-6q-3 6 0 12M14.5-6q3 6 0 12M-18.5-9q-4.5 9 0 18M18.5-9q4.5 9 0 18"/>`
    + '<g class="m-rise"><g class="m-shake"><g transform="scale(.82)">'
    + `${phone('<text class="m-q" y="5.5" text-anchor="middle">?</text>')}</g></g></g></g>`);
  return {
    html,
    setup(root) {
      let holder = holder0;
      const carry = root.querySelector('.m-carry');
      const shake = root.querySelector('.m-shake');
      const buzz = root.querySelector('.m-buzz');
      const pass = root.querySelector('.m-pass');
      const pawns = root.querySelectorAll('.m-pawn');
      let busy = false;
      return {
        play(strong = false) {
          if (busy) return;
          busy = true;
          const from = holder;
          // De temps en temps, le pion blanc garde le téléphone pour lui (il triche) : il le lance en l'air et le rattrape.
          const cheat = !strong && from === 1 && Math.random() < .35;
          const to = cheat ? from : (from + 1) % 3;
          const [x0, y0] = carryAt(from), [x1, y1] = carryAt(to);
          const lift = (cheat ? 28 : LIFT(to)) * (strong ? 1.3 : 1);
          const turn = to === 0 || cheat ? -360 : 360;
          const frames = [];
          for (let k = 0; k <= 20; k++) {
            const t = k / 20;
            const e = t < .5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
            const x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e - lift * 4 * e * (1 - e);
            frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(-10 + turn * e).toFixed(1)}deg)` });
          }
          const dur = to === 0 ? 760 : 600;
          // Le téléphone vibre d'abord (« à toi ! ») ; à l'appui, il part tout de suite.
          const wait = strong ? 0 : 380;
          if (wait) {
            anim(shake, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => ({ transform: k % 8 ? `translateX(${k % 2 ? 1.6 : -1.6}px) rotate(${k % 2 ? 7 : -7}deg)` : 'none' })), { duration: wait, easing: 'linear' });
            anim(buzz, [{ opacity: 0 }, { opacity: .8, offset: .15 }, { opacity: .8, offset: .85 }, { opacity: 0 }], { duration: wait });
          }
          hop(pawns[from], wait, .5);
          anim(pass, [{ opacity: .55 }, { opacity: 0, offset: .25 }, { opacity: 0 }], { duration: dur + 200, delay: wait });
          carry.style.transform = `translate(${x1}px, ${y1}px) rotate(-10deg)`;
          anim(carry, frames, { duration: dur, delay: wait, easing: 'linear', fill: 'backwards' });
          if (cheat) {
            anim(pawns[1], [{ transform: 'none' }, { transform: 'rotate(-12deg)' }, { transform: 'rotate(11deg)' }, { transform: 'rotate(-8deg)' }, { transform: 'rotate(5deg)' }, { transform: 'none' }], { duration: 640, delay: wait + dur - 60, easing: 'ease-in-out' });
          } else hop(pawns[to], wait + dur - 120, strong ? 1.3 : 1);
          holder = to;
          setTimeout(() => { pass.setAttribute('d', passPath(to, (to + 1) % 3)); busy = false; }, wait + dur + (cheat ? 640 : 120));
        },
      };
    },
  };
}

// Online : chacun sur sa petite île avec son téléphone, tous reliés au code du salon (le code se tape, le signal descend).
const OX = [31, 88, 145], OY = [134, 146, 134];
const CODE = 'KWPZ';
function onlineScene() {
  const held = `<g class="m-held" transform="translate(13 -19) rotate(10) scale(.62)">${phone()}</g>`;
  const ends = OX.map((x, i) => [x + 11, OY[i] - 38]);
  const html = svg('o', OX.map((x, i) => board(x, OY[i] + 1, 27, 9, 2)).join('') + PALM
    + ends.map(([x, y]) => `<path class="m-dash m-link" d="M88 33C88 58 ${x} ${y - 26} ${x} ${y}"/>`).join('')
    + [...CODE].map((c, i) => `<g class="m-tile m-rise"><rect x="${49 + i * 20}" y="9" width="17" height="21" rx="4.5"/><text x="${57.5 + i * 20}" y="25" text-anchor="middle">${c}</text></g>`).join('')
    + OX.map((x, i) => pawn('o', x, OY[i], CAST[i], { held })).join('')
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

// TV Mode : la télé au fond du plateau s'allume sur le QR code ; devant, les pions tiennent leur téléphone en travers.
const TX = [53, 88, 123], TY = [130, 147, 130];
function tvScene() {
  // Téléphone tenu en travers : une croix et deux boutons à l'écran, comme une manette.
  const pad = '<g class="m-held" transform="translate(0 -15) scale(.62)">'
    + '<rect class="m-ph" x="-21" y="-12" width="42" height="24" rx="5.5"/><rect class="m-scr" x="-17" y="-8.5" width="34" height="17" rx="2.5"/>'
    + '<path class="m-padx" d="M-9.5-4.5v9M-14 0h9"/><circle class="m-btn" cx="7" cy="-2.5" r="2.4"/><circle class="m-btn" cx="11.5" cy="2.5" r="2.4"/></g>';
  const html = svg('t', board(88, 122, 72, 11)
    + '<g class="m-rise"><path class="m-leg" d="M74 86l-3 14M102 86l3 14"/>'
    + '<rect class="m-tv" x="41" y="25" width="94" height="62" rx="9"/>'
    + `<g class="m-screen"><rect class="m-tvscr" x="47.5" y="31.5" width="81" height="49" rx="4"/>${qr(67, 35, 42)}</g>`
    + `<rect class="m-blink" x="47.5" y="31.5" width="81" height="49" rx="4"/>`
    + `<g class="m-zz"><text class="m-z" x="84" y="20">z</text><text class="m-z m-z2" x="75" y="12">z</text></g>`
    + `<g transform="translate(114 25.6) scale(1.4) translate(-114 -16.5)">${CAT}</g></g>`
    + TX.map((x, i) => pawn('t', x, TY[i], CAST[i], { held: pad })).join(''));
  return {
    html,
    setup(root) {
      const screen = root.querySelector('.m-screen');
      const blink = root.querySelector('.m-blink');
      const pawns = root.querySelectorAll('.m-pawn');
      const pads = root.querySelectorAll('.m-held .m-scr');
      const cat = root.querySelector('.m-cat');
      const zz = root.querySelector('.m-zz');
      return {
        play(strong = false) {
          // La télé s'allume : le chat qui dormait dessus sursaute (et se rendort un peu plus tard).
          anim(cat, [
            { transform: 'none' }, { transform: 'translateY(-12px) scale(.94, 1.12)', offset: .32, easing: 'ease-in' },
            { transform: 'scale(1.14, .84)', offset: .62 }, { transform: 'scale(.98, 1.03)', offset: .8 }, { transform: 'none' },
          ], { duration: 560, delay: 60, easing: 'ease-out' });
          anim(zz, [{ opacity: 1 }, { opacity: 0, offset: .05 }, { opacity: 0, offset: .85 }, { opacity: 1 }], { duration: 2800 });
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

/** Scène d'une case : { el, intro(délai), play(fort) }. Rien ne bouge en animations réduites. */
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
    intro(delay = 0) { if (!calm()) intro(el, delay); },
    play(strong = false) {
      // Pas deux histoires l'une sur l'autre (survol + tour automatique), sauf l'appui qui passe toujours.
      if (calm() || (!strong && performance.now() - last < 1200)) return;
      last = performance.now();
      story.play(strong);
    },
  };
}

/**
 * Gros bouton qui s'enfonce : la face descend sur sa tranche tant que le doigt appuie, en basculant un peu du côté
 * où l'on appuie (les pions se tassent) ; au lâcher la scène joue son histoire et on part un instant après (le temps
 * de voir le bouton remonter). À la souris, la case s'incline vers le pointeur et la scène glisse un peu (profondeur).
 */
export function pressable(card, { play, onDown, onGo }) {
  let leaving = false, impatient = 0;
  // Doigt gardé appuyé : au bout d'un moment, les pions trépignent d'impatience.
  const release = () => { clearTimeout(impatient); card.classList.remove('is-down', 'is-held'); };
  const at = (e) => {
    const b = card.getBoundingClientRect();
    return [Math.max(-1, Math.min(1, ((e.clientX - b.left) / b.width) * 2 - 1)), Math.max(-1, Math.min(1, ((e.clientY - b.top) / b.height) * 2 - 1))];
  };
  card.addEventListener('pointerdown', (e) => {
    if (e.button || leaving) return;
    card.style.setProperty('--tilt', `${(at(e)[0] * .9).toFixed(2)}deg`);
    card.classList.add('is-down');
    clearTimeout(impatient);
    impatient = setTimeout(() => card.classList.add('is-held'), 650);
    onDown?.();
  });
  card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') play(); });
  card.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || calm()) return;
    const [x, y] = at(e);
    card.style.setProperty('--mx', x.toFixed(3));
    card.style.setProperty('--my', y.toFixed(3));
  });
  card.addEventListener('pointerleave', () => { release(); card.style.setProperty('--mx', 0); card.style.setProperty('--my', 0); });
  card.addEventListener('pointerup', release);
  card.addEventListener('pointercancel', release);
  card.addEventListener('click', () => {
    if (leaving) return;
    leaving = true;
    card.classList.add('is-down'); // clavier (Entrée, Espace) : on montre l'appui aussi
    requestAnimationFrame(() => setTimeout(release, 70));
    play(true);
    setTimeout(() => { leaving = false; onGo(); }, calm() ? 60 : 240);
  });
}
