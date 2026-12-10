// Jeu du radeau : dessins et couleurs des hippos qui ne demandent ni 3D ni réseau, partagés par la page manette
// (manette.js), la salle des manettes (manettes.js) et la course des radeaux en 2D (js/online/radeaux.js).
import { CONFIG } from './config.js';

// Couleur de la jauge (bouton « Péter » du téléphone) : EXACTEMENT le calcul des fesses (rougir() de joueurs.js) :
// couleur du corps → teinte intermédiaire (fessesMilieu) à personnages.milieuFesses → rouge (pets.rougeFesses), mélangés
// en couleurs linéaires comme Three.js, puis rendus en sRGB comme getHexString().
const versLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const versSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const lin = (hex) => { const n = parseInt(hex.slice(1), 16); return [versLin(((n >> 16) & 255) / 255), versLin(((n >> 8) & 255) / 255), versLin((n & 255) / 255)]; };
export function couleurJauge(cfg, hippo, k) {
  const t = Math.max(0, Math.min(1, Number(k) || 0)), m = cfg.personnages.milieuFesses;
  const a = lin(hippo.corps), b = lin(hippo.fessesMilieu), c = lin(cfg.pets.rougeFesses);
  const [x, y, f] = t <= m ? [a, b, t / m] : [b, c, (t - m) / (1 - m)];
  return '#' + [0, 1, 2].map((i) => Math.round(Math.max(0, Math.min(1, versSrgb(x[i] + (y[i] - x[i]) * f))) * 255).toString(16).padStart(2, '0')).join('');
}

// Tête d'un hippo pour le choix de l'animal (SVG, repère 100 × 100), d'après ses couleurs et ses traits de config.js
// (oreilles, yeux, museau, dents, bouche ; les mêmes que le hippo 3D de joueurs.js), vue de face. Le téléphone n'a pas de 3D.
export function teteHippo(hp, n) {
  const hx = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + hx(a).map((x, i) => Math.round(x + (hx(b)[i] - x) * t).toString(16).padStart(2, '0')).join('');
  const K = CONFIG.couleurs, c = hp.corps, clair = mix(c, '#ffffff', 0.28), fonce = mix(c, '#000000', 0.28), sombre = mix(c, '#000000', 0.5);
  const blanc = K.yeux.blanc, pupille = K.yeux.pupille, id = 'mnth' + n;
  const oreille = (x) => (hp.oreilles === 'pointues'
    ? `<path d="M${x - 10} 30 L${x - 2} 6 L${x + 9} 27 Z" fill="${c}" stroke="${fonce}" stroke-width="2.5" stroke-linejoin="round"/><path d="M${x - 5} 26 L${x - 2} 14 L${x + 4} 25 Z" fill="${fonce}"/>`
    : `<ellipse cx="${x}" cy="20" rx="${hp.oreilles === 'petites' ? 6.5 : 9}" ry="${hp.oreilles === 'petites' ? 6.5 : 9.5}" fill="${c}" stroke="${fonce}" stroke-width="2.5"/><ellipse cx="${x}" cy="21" rx="${hp.oreilles === 'petites' ? 3 : 4.5}" ry="${hp.oreilles === 'petites' ? 3 : 5}" fill="${fonce}"/>`);
  const yeux = { petits: [13, 6, 9, 4], enormes: [12, 11, 12, 6], cote: [21, 7, 11, 3.6] }[hp.yeux] || [13, 6, 9, 4]; // écart, rayon, hauteur (depuis 40), pupille
  const oeil = (s) => `<circle cx="${50 + s * yeux[0]}" cy="${40 - yeux[2] / 3}" r="${yeux[1]}" fill="${blanc}" stroke="${sombre}" stroke-width="1.6"/><circle cx="${50 + s * yeux[0] + s * 0.6}" cy="${40 - yeux[2] / 3 + 0.6}" r="${yeux[3]}" fill="${pupille}"/>`;
  const sourcil = (s) => (hp.sourcils ? `<path d="M${50 + s * (yeux[0] - 7)} ${29 - yeux[1] / 2} L${50 + s * (yeux[0] + 6)} ${27 - yeux[1] / 2}" stroke="${sombre}" stroke-width="3" stroke-linecap="round"/>` : '');
  const L = hp.museau === 'long' ? 1.12 : 1, W = hp.museau === 'carre' ? 1.06 : hp.museau === 'rond' ? 0.96 : 0.92;
  const museau = hp.museau === 'rond'
    ? `<ellipse cx="50" cy="68" rx="${33 * W}" ry="23" fill="url(#${id})" stroke="${fonce}" stroke-width="2.5"/>`
    : `<rect x="${50 - 33 * W}" y="${48}" width="${66 * W}" height="${40 * L}" rx="${hp.museau === 'carre' ? 15 : 19}" fill="url(#${id})" stroke="${fonce}" stroke-width="2.5"/>`;
  const nez = hp.nez || fonce, narine = hp.nez ? mix(hp.nez, '#000000', 0.38) : sombre, bas = 48 + 40 * L;
  const narines = [-1, 1].map((s) => `<ellipse cx="${50 + s * 11}" cy="${59}" rx="4.4" ry="3.2" fill="${narine}"/>`).join('');
  const bout = hp.nez ? `<ellipse cx="50" cy="59" rx="${22 * W}" ry="8" fill="${nez}" opacity=".9"/>` : '';
  const yB = bas - 14, grandes = hp.dents === 'grandes', dw = grandes ? 7 : 5, dh = grandes ? 8 : 5.5, ecart = grandes ? 9 : 7;
  const bouche = hp.bouche === 'ouverte'
    ? `<path d="M${36} ${yB - 3} Q50 ${yB + 13} ${64} ${yB - 3} Z" fill="${K.bouche}" stroke="${sombre}" stroke-width="2" stroke-linejoin="round"/>`
    : `<path d="M${34} ${yB} Q50 ${yB + 6} ${66} ${yB}" fill="none" stroke="${sombre}" stroke-width="2.5" stroke-linecap="round"/>`;
  const dents = [-1, 1].map((s) => `<rect x="${50 + s * ecart - dw / 2}" y="${yB + (hp.bouche === 'ouverte' ? -2.5 : 1.5)}" width="${dw}" height="${dh}" rx="1.5" fill="${blanc}"/>`).join('');
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${clair}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${fonce}"/></linearGradient></defs>`
    + oreille(29) + oreille(71)
    + `<ellipse cx="50" cy="42" rx="${30 * (hp.large || 1)}" ry="25" fill="url(#${id})" stroke="${fonce}" stroke-width="2.5"/>`
    + museau + bout + narines + bouche + dents + oeil(-1) + oeil(1) + sourcil(-1) + sourcil(1) + '</svg>';
}
