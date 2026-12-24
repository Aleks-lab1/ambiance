// Dessin SVG fidèle des vraies cartes UNO (chiffres 0-9 avec soulignement 6/9, Passer, Inversion,
// +2, Joker 4 couleurs, Super Joker +4, et dos classique ovale rouge / logo UNO jaune).
// Aucun emoji : tout est vectoriel, net à toutes les tailles (téléphone, PC, télé).
import { HEX_COULEUR } from './uno-core.js';

const NOIR = '#18181D';
const BLANC = '#FFFFFF';
const ROUGE = HEX_COULEUR.r;
const JAUNE = HEX_COULEUR.y;
const VERT = HEX_COULEUR.g;
const BLEU = HEX_COULEUR.b;

// Ovale blanc incliné emblématique des vraies cartes UNO (repère 120 × 180).
const OVALE = 'cx="60" cy="90" rx="43" ry="66" transform="rotate(30 60 90)"';

/** Petite icône de coin (haut-gauche et bas-droite inversé) pour les cartes spéciales. */
function coinSvg(v) {
  if (v === 'skip') {
    return `<g transform="translate(23 26)">
      <circle r="10.5" fill="none" stroke="${NOIR}" stroke-width="4.2"/>
      <line x1="-7.2" y1="7.2" x2="7.2" y2="-7.2" stroke="${NOIR}" stroke-width="4.2" stroke-linecap="round"/>
      <circle r="10.5" fill="none" stroke="${BLANC}" stroke-width="2.6"/>
      <line x1="-7.2" y1="7.2" x2="7.2" y2="-7.2" stroke="${BLANC}" stroke-width="2.6" stroke-linecap="round"/>
    </g>`;
  }
  if (v === 'rev') {
    const fl = `<path d="M-7 -3 L2 -11 L2 -6 C7 -6 9 -2 7 3 C5 -1 2 -1 2 -1 L2 2 Z" />
      <path d="M7 3 L-2 11 L-2 6 C-7 6 -9 2 -7 -3 C-5 1 -2 1 -2 1 L-2 -2 Z" />`;
    return `<g transform="translate(23 27)">
      <g fill="${NOIR}" stroke="${NOIR}" stroke-width="2.6" stroke-linejoin="round" transform="translate(1 1.4)">${fl}</g>
      <g fill="${BLANC}" stroke="${NOIR}" stroke-width="1.2" stroke-linejoin="round">${fl}</g>
    </g>`;
  }
  if (v === 'wild') {
    return `<g transform="translate(23 26) rotate(30)">
      <ellipse rx="8.5" ry="12.5" fill="${BLANC}" stroke="${NOIR}" stroke-width="1.6"/>
      <path d="M0 0 L0 -11 A7.5 11 0 0 0 -7.5 0 Z" fill="${ROUGE}"/>
      <path d="M0 0 L7.5 0 A7.5 11 0 0 0 0 -11 Z" fill="${BLEU}"/>
      <path d="M0 0 L0 11 A7.5 11 0 0 0 7.5 0 Z" fill="${VERT}"/>
      <path d="M0 0 L-7.5 0 A7.5 11 0 0 0 0 11 Z" fill="${JAUNE}"/>
    </g>`;
  }
  const soul = v === '6' || v === '9'
    ? `<rect x="15.5" y="37" width="13" height="2.8" rx="1.2" fill="${NOIR}"/><rect x="15" y="36.3" width="13" height="2.5" rx="1.2" fill="${BLANC}"/>`
    : '';
  const fs = v.length > 1 ? 21 : 25;
  const x = v.length > 1 ? 23 : 22;
  return `<text x="${x + 1.4}" y="34.5" text-anchor="middle" font-family="Fredoka, 'Arial Black', sans-serif" font-weight="800" font-size="${fs}" fill="${NOIR}" stroke="${NOIR}" stroke-width="3.2" stroke-linejoin="round">${v}</text>
    <text x="${x}" y="33" text-anchor="middle" font-family="Fredoka, 'Arial Black', sans-serif" font-weight="800" font-size="${fs}" fill="${BLANC}" stroke="${NOIR}" stroke-width="1.2" paint-order="stroke">${v}</text>${soul}`;
}

/** Motif central d'une carte UNO (chiffre, Passer, Inversion, +2, Joker ou +4). */
function centreSvg(v, fill) {
  if (v === 'skip') {
    const forme = `<circle cx="60" cy="90" r="27" fill="none" stroke-width="10.5"/>
      <line x1="41" y1="109" x2="79" y2="71" stroke-width="10.5" stroke-linecap="round"/>`;
    return `<g stroke="${NOIR}" transform="translate(3.5 4.5)">${forme}</g>
      <g stroke="${NOIR}" stroke-width="15">${forme.replace(/stroke-width="10\.5"/g, 'stroke-width="15"')}</g>
      <g stroke="${fill}">${forme}</g>`;
  }
  if (v === 'rev') {
    // Deux grosses flèches UNO opposées en diagonale, avec ombre noire décalée.
    const fleches = `
      <path d="M40 83 C40 65 55 57 69 62 L69 52 L87 69 L69 84 L69 75 C59 73 51 77 49 87 Z"/>
      <path d="M80 97 C80 115 65 123 51 118 L51 128 L33 111 L51 96 L51 105 C61 107 69 103 71 93 Z"/>`;
    return `<g fill="${NOIR}" stroke="${NOIR}" stroke-width="4.5" stroke-linejoin="round" transform="translate(3.5 4.5)">${fleches}</g>
      <g fill="${fill}" stroke="${NOIR}" stroke-width="3.4" stroke-linejoin="round" paint-order="stroke">${fleches}</g>`;
  }
  if (v === '+2') {
    // Deux mini-cartes inclinées qui se chevauchent dans l'ovale blanc.
    const mini = (x, y) => `<g transform="translate(${x} ${y}) skewX(-12)">
      <rect x="2" y="3" width="32" height="48" rx="6" fill="${NOIR}"/>
      <rect width="32" height="48" rx="6" fill="${BLANC}" stroke="${NOIR}" stroke-width="2.5"/>
      <rect x="4" y="4" width="24" height="40" rx="3.5" fill="${fill}"/>
    </g>`;
    return mini(35, 72) + mini(56, 56);
  }
  if (v === 'wild') {
    // Grand ovale incliné découpé en 4 quadrants Rouge / Bleu / Vert / Jaune.
    return `<g transform="translate(60 90) rotate(30)">
      <ellipse rx="43" ry="66" fill="${BLANC}" stroke="${NOIR}" stroke-width="2"/>
      <path d="M0 0 L0 -61 A38 61 0 0 0 -38 0 Z" fill="${ROUGE}"/>
      <path d="M0 0 L38 0 A38 61 0 0 0 0 -61 Z" fill="${BLEU}"/>
      <path d="M0 0 L0 61 A38 61 0 0 0 38 0 Z" fill="${VERT}"/>
      <path d="M0 0 L-38 0 A38 61 0 0 0 0 61 Z" fill="${JAUNE}"/>
      <ellipse rx="38" ry="61" fill="none" stroke="${BLANC}" stroke-width="2.5"/>
    </g>`;
  }
  if (v === '+4') {
    // Quatre mini-cartes en éventail (Rouge, Bleu, Jaune, Vert) sur l'ovale blanc.
    const cartes = [
      [25, 76, ROUGE],
      [42, 60, BLEU],
      [53, 80, JAUNE],
      [69, 64, VERT],
    ];
    return `<ellipse ${OVALE} fill="${BLANC}"/>` + cartes.map(([x, y, col]) => `<g transform="translate(${x} ${y}) skewX(-11)">
      <rect x="2" y="3" width="27" height="42" rx="5" fill="${NOIR}"/>
      <rect width="27" height="42" rx="5" fill="${BLANC}" stroke="${NOIR}" stroke-width="2.2"/>
      <rect x="3.5" y="3.5" width="20" height="35" rx="3" fill="${col}"/>
    </g>`).join('');
  }
  // Chiffres 0 à 9 : typographie UNO grasse avec grosse ombre portée noire + soulignement 6 / 9.
  const soul = v === '6' || v === '9'
    ? `<rect x="43" y="128" width="38" height="7" rx="3" fill="${NOIR}"/>
       <rect x="40" y="125" width="38" height="7" rx="3" fill="${fill}" stroke="${NOIR}" stroke-width="2.5"/>`
    : '';
  return `<g transform="skewX(-8) translate(12 0)">
    <text x="64" y="116" text-anchor="middle" font-family="Fredoka, 'Arial Black', sans-serif" font-weight="800" font-size="78" fill="${NOIR}" stroke="${NOIR}" stroke-width="8" stroke-linejoin="round">${v}</text>
    <text x="59" y="111" text-anchor="middle" font-family="Fredoka, 'Arial Black', sans-serif" font-weight="800" font-size="78" fill="${fill}" stroke="${NOIR}" stroke-width="4.5" stroke-linejoin="round" paint-order="stroke">${v}</text>
  </g>${soul}`;
}

/**
 * Renvoie le SVG complet d'une face de carte UNO (`card = { c, v }`).
 * Si `activeColor` est fourni sur un Joker / +4 (sur la défausse), une pastille/bordure rappelle la couleur active.
 */
export function svgCarteUno(card, activeColor = null) {
  const isWild = card.c === 'w';
  const bg = isWild ? NOIR : (HEX_COULEUR[card.c] || ROUGE);
  const coin = coinSvg(card.v);
  const ovaleFond = isWild ? '' : `<ellipse ${OVALE} fill="${BLANC}"/>`;
  const halo = isWild && activeColor && HEX_COULEUR[activeColor]
    ? `<rect x="7" y="7" width="106" height="166" rx="9" fill="none" stroke="${HEX_COULEUR[activeColor]}" stroke-width="5.5"/>`
    : '';
  return `<svg class="uno-svg" viewBox="0 0 120 180" aria-hidden="true">
    <rect x="1" y="1" width="118" height="178" rx="13" fill="${BLANC}" stroke="rgba(0,0,0,.18)" stroke-width="1.5"/>
    <rect x="7" y="7" width="106" height="166" rx="9" fill="${bg}"/>
    ${ovaleFond}
    ${halo}
    ${centreSvg(card.v, bg)}
    ${coin}
    <g transform="rotate(180 60 90)">${coin}</g>
  </svg>`;
}

/** Renvoie le SVG fidèle du dos d'une carte UNO (fond noir, ovale rouge incliné, logo UNO doré 3D). */
export function svgDosUno() {
  return `<svg class="uno-svg" viewBox="0 0 120 180" aria-hidden="true">
    <rect x="1" y="1" width="118" height="178" rx="13" fill="${BLANC}" stroke="rgba(0,0,0,.2)" stroke-width="1.5"/>
    <rect x="7" y="7" width="106" height="166" rx="9" fill="${NOIR}"/>
    <ellipse ${OVALE} fill="${ROUGE}"/>
    <g transform="translate(60 92) rotate(-22) skewX(-8)">
      <text x="3.5" y="14" text-anchor="middle" font-family="Fredoka, 'Arial Black', sans-serif" font-weight="800" font-size="37" letter-spacing="-1" fill="${NOIR}" stroke="${NOIR}" stroke-width="8" stroke-linejoin="round">UNO</text>
      <text x="0" y="10" text-anchor="middle" font-family="Fredoka, 'Arial Black', sans-serif" font-weight="800" font-size="37" letter-spacing="-1" fill="#F8D616" stroke="${NOIR}" stroke-width="4" stroke-linejoin="round" paint-order="stroke">UNO</text>
    </g>
  </svg>`;
}

/** Mini-éventail de dos de cartes UNO (pour afficher la main cachée d'un adversaire ou à la télé). */
export function miniEventailDos(nb) {
  const n = Math.max(0, Math.min(nb, 7));
  if (!n) return '';
  let out = '';
  const mid = (n - 1) / 2;
  for (let i = 0; i < n; i++) {
    const deg = (i - mid) * 9;
    const dx = (i - mid) * 7;
    out += `<span class="uno-mini-dos" style="--r:${deg}deg;--x:${dx}px">${svgDosUno()}</span>`;
  }
  return out;
}
