// Nappe de Slither.io et carte de La conquête : variantes de nuit, de Noël et d'Halloween (plan d'amélioration des jeux .io,
// lot 3.6). Logique et couleurs seulement (aucun dessin) : `slither-art.js` et `conquete-art.js` lisent la variante courante.
//   - nuit      : thème de l'appli sombre (`themeEstSombre()` de themes.js) ;
//   - noel      : du 1er décembre au 6 janvier ;
//   - halloween : du 20 octobre au 1er novembre ;
//   - classique : le reste du temps (les couleurs d'origine, claires).
// La fête passe avant la nuit. Rien n'est gardé ni envoyé : chaque appareil choisit d'après sa date et son thème.
//
// Chaque variante a `nappe` (Slither.io : motif vichy `fond` / `bande` / `croix`, couture `fil`, `contour` de la saucisse : noir sur
// fond clair, CLAIR sur fond sombre, sinon il disparaîtrait) et `carte` (La conquête : `dehors` autour de la carte, `joint` entre les
// hexagones, `vide` et `vide2` cases à personne, `miniJoint` mini-carte). Les 25 couleurs de personnage doivent y rester lisibles :
// vérifié par `unit/nappe.test.mjs` (contraste du contour sur la nappe ; couleurs sur les cases vides).
import { themeEstSombre } from './themes.js';

export const VARIANTES = {
  classique: {
    id: 'classique', nom: 'Pique-nique',
    nappe: { fond: '#fdf6e7', bande: '#f5e4cb', croix: '#ecd3b2', fil: 'rgba(220, 96, 86, 0.24)', contour: '#0e0c14' },
    carte: { dehors: '#cdd7ef', joint: '#dbe1f0', vide: '#f6f8fd', vide2: '#eef2fa', miniJoint: '#c5cde3' },
  },
  nuit: {
    id: 'nuit', nom: 'Nuit',
    nappe: { fond: '#1a2342', bande: '#212c54', croix: '#28366a', fil: 'rgba(140, 170, 255, 0.38)', contour: '#eef2ff' },
    carte: { dehors: '#090d1f', joint: '#2a3a74', vide: '#161e42', vide2: '#121932', miniJoint: '#33448a' },
  },
  noel: {
    id: 'noel', nom: 'Noël',
    nappe: { fond: '#fffaf5', bande: '#f6c9c9', croix: '#e9a3a3', fil: 'rgba(30, 125, 72, 0.4)', contour: '#0e0c14' },
    carte: { dehors: '#cfe6d6', joint: '#ecc7c7', vide: '#fff9f7', vide2: '#fdeeed', miniJoint: '#c9a4a4' },
  },
  halloween: {
    id: 'halloween', nom: 'Halloween',
    nappe: { fond: '#1f1625', bande: '#3f2410', croix: '#6a3a0c', fil: 'rgba(255, 138, 31, 0.5)', contour: '#ffe3b8' },
    carte: { dehors: '#0d0812', joint: '#4d2c10', vide: '#1c1424', vide2: '#160f1e', miniJoint: '#5a3416' },
  },
};

/** Date (mois × 100 + jour) → dans la période de Noël (1er déc. → 6 janv.) ? */
const enNoel = (md) => md >= 1201 || md <= 106;
/** … dans la période d'Halloween (20 oct. → 1er nov.) ? */
const enHalloween = (md) => md >= 1020 && md <= 1101;

/** Id de la variante pour une date (heure locale) et un thème sombre ou non. La fête passe avant la nuit. */
export function choisirVariante(date, sombre) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const md = (d.getMonth() + 1) * 100 + d.getDate();
  if (enNoel(md)) return 'noel';
  if (enHalloween(md)) return 'halloween';
  return sombre ? 'nuit' : 'classique';
}

// La variante ne change pas à chaque image : elle est relue une fois par seconde.
let cache = { t: -1e9, v: VARIANTES.classique };

/**
 * Variante à dessiner maintenant. Porte d'essai des tests : `window.__nappeEssai = 'nuit' | 'noel' | 'halloween' | 'classique'`
 * (et `window.__nappeDate = '2026-12-25'` pour jouer une date). Jamais utilisée par l'appli elle-même.
 */
export function lireVariante(maintenant = typeof performance !== 'undefined' ? performance.now() : Date.now()) {
  if (maintenant - cache.t < 1000) return cache.v;
  let id = 'classique';
  try {
    const w = typeof window !== 'undefined' ? window : null;
    const auto = typeof navigator !== 'undefined' && navigator.webdriver; // navigateur piloté (tests) : nappe d'origine, sauf porte d'essai
    if (w && w.__nappeEssai && VARIANTES[w.__nappeEssai]) id = w.__nappeEssai;
    else if (auto && !(w && w.__nappeDate)) id = 'classique';
    else id = choisirVariante(w && w.__nappeDate ? new Date(w.__nappeDate) : new Date(), themeEstSombre());
  } catch { /* thème ou date illisible : nappe classique */ }
  cache = { t: maintenant, v: VARIANTES[id] };
  return cache.v;
}

/** Oublie la variante en cache (tests, changement de thème). */
export function oublierVariante() { cache = { t: -1e9, v: VARIANTES.classique }; }

// Contraste WCAG entre deux couleurs #rrggbb (pour les tests et les réglages) : de 1 (identiques) à 21.
export function luminanceRelative(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(hex || ''));
  if (!m) return 1;
  const n = parseInt(m[1], 16);
  const lin = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}
export function contraste(a, b) {
  const la = luminanceRelative(a), lb = luminanceRelative(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
