// Personnage des joueurs (en construction) : le dessin de l'utilisateur (js/perso-data.js, décalqué par
// scripts/gen-perso.py à partir de ses images), monté en SVG et animé morceau par morceau, sans rien redessiner :
// il respire, cligne des yeux (l'œil fermé de la planche), regarde autour de lui et saute quand on le touche.
// Réactions des parties : sauter() (joie), triste() (il fait la tête : il se tasse et regarde par terre, de côté),
// dormir() (joueur déconnecté). Dans le salon (js/perso-place.js), il marche : marcher() (pieds levés l'un après l'autre).
// La couleur du corps change, et il peut porter des pièces dessinées par l'utilisateur (yeux, tête, barbe, oreilles, cou,
// habits : js/perso-pieces.js, décalqué par scripts/gen-pieces.py, chargé à la demande). Rien n'est créé au chargement du module.
import { PERSO } from './perso-data.js';
import { CHOIX } from './perso-choix.js';
import { get, set } from './store.js';
import { nettoyerEffets } from './effets.js';

const NS = 'http://www.w3.org/2000/svg';
const NOIR = '#000';

/** Couleurs proposées, pour le corps comme pour les pièces qui se colorent (casquette, t-shirt…) : la première est celle
 * du dessin. Le noir est un gris très sombre : le contour du dessin (noir) reste visible. */
export const COULEURS_PERSO = [
  { id: 'rouge', nom: 'Rouge', c: PERSO.rouge },
  { id: 'bordeaux', nom: 'Bordeaux', c: '#a3243f' },
  { id: 'orange', nom: 'Orange', c: '#ff8b2c' },
  { id: 'peche', nom: 'Pêche', c: '#ffb48f' },
  { id: 'jaune', nom: 'Jaune', c: '#ffd02e' },
  { id: 'kaki', nom: 'Kaki', c: '#8d9a3c' },
  { id: 'vert', nom: 'Vert', c: '#5fce4b' },
  { id: 'sapin', nom: 'Vert sapin', c: '#23874e' },
  { id: 'menthe', nom: 'Menthe', c: '#2fd2b0' },
  { id: 'turquoise', nom: 'Turquoise', c: '#19b4c9' },
  { id: 'ciel', nom: 'Bleu ciel', c: '#45b8ff' },
  { id: 'bleu', nom: 'Bleu', c: '#4d6bff' },
  { id: 'marine', nom: 'Bleu marine', c: '#283c8f' },
  { id: 'violet', nom: 'Violet', c: '#9d5cff' },
  { id: 'lavande', nom: 'Lavande', c: '#c7a9ff' },
  { id: 'rose', nom: 'Rose', c: '#ff70b6' },
  { id: 'fuchsia', nom: 'Fuchsia', c: '#e02f95' },
  { id: 'beige', nom: 'Beige', c: '#e8cfa4' },
  { id: 'caramel', nom: 'Caramel', c: '#c98a45' },
  { id: 'brun', nom: 'Brun', c: '#8a5a33' },
  { id: 'chocolat', nom: 'Chocolat', c: '#5b3a22' },
  { id: 'blanc', nom: 'Blanc', c: '#ffffff' },
  { id: 'gris', nom: 'Gris', c: '#a4a8b1' },
  { id: 'anthracite', nom: 'Anthracite', c: '#5c606a' },
  { id: 'noir', nom: 'Noir', c: '#3a3a44' },
];

/** Couleurs proposées pour les pièces qui se colorent : les mêmes que pour le corps. */
export const COULEURS_PIECES = COULEURS_PERSO;

/** Couleur (#rrggbb) d'un numéro de couleur ; inconnu = celle du dessin. */
export function couleurPerso(id) {
  return (COULEURS_PERSO.find((x) => x.id === id) || COULEURS_PERSO[0]).c;
}

/** Options d'une pièce de la liste (CHOIX : [id, nom, options]) : { teinte?: 'corps' | 'libre', base?, pardessus? }, ou
 * null si la pièce n'existe pas. */
export function optionsPiece(cat, id) {
  const c = CHOIX.find((x) => x.id === cat);
  const p = c && id && c.pieces.find((x) => x[0] === id);
  return p ? p[2] || {} : null;
}

/** La couleur de cette pièce se choisit-elle ? */
export function pieceColorable(cat, id) {
  const o = optionsPiece(cat, id);
  return !!(o && o.teinte);
}

/** Pièces que le personnage peut porter, par catégorie : [{ id, nom, pieces: [[id, nom, options?]] }] (yeux, cheveux, tete, barbe,
 * bouche, oreilles, cou, habits). */
export const PIECES_PERSO = CHOIX;

const MAX_PIECES = 8; // pièces portées au plus dans une catégorie

/** Pièces portées dans une catégorie (liste, peut-être vide), dans l'ordre où elles ont été choisies. */
export const piecesDe = (p, cat) => (p && Array.isArray(p[cat]) ? p[cat] : []);

/** Le personnage du joueur, gardé dans le téléphone (clé « perso ») : { couleur, yeux?, cheveux?, tete?, barbe?, bouche?, oreilles?,
 * cou?, habits?, teintes?, effets? } : numéro de couleur, listes de pièces par catégorie (plusieurs à la fois, dans l'ordre où
 * elles ont été choisies ; yeux : une seule paire dessinée, et le cache-œil en plus), teintes = { pièce: couleur }
 * (couleur choisie pour une pièce qui se colore ; sinon celle du corps, ou la sienne), effets = { slither?: id, conquete?: id }
 * (effets cosmétiques des jeux .io, js/effets.js : du dessin seulement). Une valeur inconnue ou abîmée
 * donne le personnage par défaut (jamais de plantage). */
export function lirePerso() {
  return nettoyerPerso(get('perso', null));
}
export function ecrirePerso(p) {
  set('perso', nettoyerPerso(p));
}
/** Personnage reçu d'ailleurs (autre joueur, partie enregistrée, ancienne version : une pièce par catégorie, en texte,
 * teintes par catégorie) : seulement des valeurs connues, sinon celui par défaut. Toujours un objet neuf, sans autre
 * champ. */
export function nettoyerPerso(p) {
  const ok = !!p && typeof p === 'object' && !Array.isArray(p);
  const propre = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
  const c = ok && COULEURS_PERSO.find((x) => x.id === propre(p, 'couleur'));
  const out = { couleur: c ? c.id : COULEURS_PERSO[0].id };
  if (!ok) return out;
  for (const cat of CHOIX) {
    let v = propre(p, cat.id);
    if (typeof v === 'string') v = [v]; // ancienne version : une seule pièce
    if (!Array.isArray(v)) continue;
    const l = [];
    for (const id of v.slice(0, 64)) {
      const x = typeof id === 'string' && cat.pieces.find((q) => q[0] === id);
      if (!x || l.includes(id)) continue;
      if (cat.id === 'cheveux') l.length = 0; // une seule coiffure (la dernière choisie)
      // Une seule paire d'yeux dessinés (la dernière choisie) ; le cache-œil se porte en plus.
      if (cat.id === 'yeux' && !(x[2] && x[2].pardessus)) {
        const i = l.findIndex((y) => !optionsPiece('yeux', y).pardessus);
        if (i >= 0) l.splice(i, 1);
      }
      l.push(id);
    }
    if (l.length) out[cat.id] = l.slice(-MAX_PIECES);
  }
  // Couleurs des pièces : gardées pour chaque pièce qui se colore (même si on ne la porte plus : en la remettant, elle a
  // gardé sa couleur). Ancienne version : une couleur par catégorie, pour les pièces portées de cette catégorie.
  const t = propre(p, 'teintes');
  if (t && typeof t === 'object' && !Array.isArray(t)) {
    const tt = {};
    for (const cat of CHOIX) {
      for (const [id, , o] of cat.pieces) {
        if (!o || !o.teinte) continue;
        let v = propre(t, id);
        if (v === undefined && piecesDe(out, cat.id).includes(id)) v = propre(t, cat.id);
        if (typeof v === 'string' && COULEURS_PIECES.some((x) => x.id === v)) tt[id] = v;
      }
    }
    if (Object.keys(tt).length) out.teintes = tt;
  }
  // Effets cosmétiques des jeux .io (js/effets.js) : seulement des ids connus ; du dessin, aucun effet sur les parties.
  const effets = nettoyerEffets(propre(p, 'effets'));
  if (effets) out.effets = effets;
  return out;
}

// Les dessins des pièces (≈ 740 Ko) : chargés une fois, à la demande.
/** Les réglages nettoyés en un texte : deux joueurs habillés pareil ont la même clé (pour savoir s'il faut rhabiller). */
export const clePerso = (p) => JSON.stringify(nettoyerPerso(p));

let PIECES = null, chargement = null;
/** Charge les dessins des pièces (promesse). À appeler d'avance là où des personnages vont réagir (salon, télé). */
export function chargerPieces() {
  if (!chargement) chargement = import('./perso-pieces.js').then((m) => { PIECES = m.PIECES; }, () => { chargement = null; });
  return chargement;
}

// --- Pièces à la couleur du joueur : leurs rouges (ceux du corps du dessin) sont refaits à la couleur voulue, pixel par
// pixel, dans un canvas (une fois par pièce et par couleur, gardé). La pièce garde ses ombres, ses reflets et son contour.
const IMAGES = new Map(); // pièce -> promesse des pixels du dessin (ImageData)
const TEINTES = new Map(); // pièce -> Map(couleur -> adresse de l'image teinte, ou promesse)

function hsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn, s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function rgb(h, s, l, out) {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
  const f = (t) => {
    t = ((t % 1) + 1) % 1;
    return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
  };
  h /= 360;
  out[0] = f(h + 1 / 3); out[1] = f(h); out[2] = f(h - 1 / 3);
  return out;
}
const hslDe = (c) => { const n = parseInt(c.slice(1), 16); return hsl((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const lisse = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Pixels refaits à la couleur c. mode « piece » : tous les rouges assez vifs (le rouge du corps devient c) ; « peau »
 * (yeux) : les rouges sombres (cernes, paupières), pas le blanc ni le rose des yeux ; « libre » : la couleur base de la
 * pièce (son rose, le bleu du jean…) et ses nuances proches, pas ses autres couleurs. Teinte décalée, saturation et
 * clarté mises à l'échelle de celles de la couleur voulue (une ombre reste une ombre, un reflet un reflet). */
export function recolorer(src, c, mode, base) {
  if (mode === 'coiffure') return recolorerCoiffure(src, c, base);
  // Cheveux avec de la peau dessinée (crâne rasé, tempe) : c = « couleur des cheveux|couleur du corps » ; la peau
  // (rouge du corps, souvent dans l'ombre) prend la couleur du corps, comme les cernes (mode « peau »).
  let peau = null;
  if (mode === 'cheveux' && String(c).includes('|')) {
    const [cc, cp] = String(c).split('|');
    if (cp && cp.toLowerCase() !== PERSO.rouge.toLowerCase()) peau = [hslDe(PERSO.rouge), hslDe(cp)];
    c = cc || '';
  }
  if (!c) return peau ? recolorerPeau(src, peau) : new Uint8ClampedArray(src);
  const out = new Uint8ClampedArray(src);
  const libre = (mode === 'libre' || mode === 'cheveux') && !!base;
  const ref = libre ? base : PERSO.rouge;
  const [hr, sr, lr] = hslDe(ref), [hp, sp, lp] = hslDe(c);
  const n = parseInt(ref.slice(1), 16), cr = (Math.max(n >> 16, (n >> 8) & 255, n & 255) - Math.min(n >> 16, (n >> 8) & 255, n & 255)) / 255;
  // Reflets (plus clairs que la couleur de référence) : écart de clarté agrandi pour aller jusqu'au blanc ; pour une base
  // très claire (rose pâle) devenue foncée, au plus × 1,5 (sinon le grain du dessin ressortait en taches).
  const kClair = libre ? Math.min(1.5, (1 - lp) / (1 - lr)) : (1 - lp) / (1 - lr);
  const v = [0, 0, 0];
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue;
    const r = out[i] / 255, g = out[i + 1] / 255, b = out[i + 2] / 255;
    const [h, s, l] = hsl(r, g, b);
    let dh = Math.abs(h - hr); if (dh > 180) dh = 360 - dh;
    // libre : la « vivacité » (écart entre la plus forte et la plus faible composante) plutôt que la saturation, trompeuse
    // pour les couleurs claires (une ombre grise du rose compte, le noir et le blanc non).
    // cheveux : toute la coiffure (le contour noir reste noir par la clarté), sauf les couleurs vives d'une autre teinte
    // (élastiques rouges) ; marche aussi pour des cheveux noirs ou gris (base sans teinte nette).
    const wp = peau ? poidsPeau(h, s, l) : 0;
    if (wp > 0) peindrePeau(out, i, r, g, b, h, s, l, wp, peau, v);
    const w = mode === 'cheveux' ? (1 - wp) * (1 - lisse(0.35, 0.5, s) * lisse(0.2, 0.3, l) * (cr < 0.12 ? 1 : lisse(22, 36, dh))) * lisse(0.04, 0.09, l) * lisse(128, 220, out[i + 3])
      : mode === 'peau' ? lisse(0.1, 0.18, s) * (1 - lisse(16, 26, dh)) * (1 - lisse(0.52, 0.62, l))
      : libre ? lisse(0.3 * cr, 0.6 * cr, Math.max(r, g, b) - Math.min(r, g, b)) * (1 - lisse(8, 14, dh))
        : lisse(0.14, 0.28, s) * (1 - lisse(18, 30, dh));
    if (w <= 0) continue;
    const r0 = out[i] / 255, g0 = out[i + 1] / 255, b0 = out[i + 2] / 255;
    const l2 = l <= lr ? l * lp / lr : lp + (l - lr) * kClair;
    if (mode === 'cheveux') rgb(cr < 0.12 ? hp : hp + (h - hr), cr < 0.12 || !sr ? sp : Math.min(1, s * sp / sr), Math.min(1, l2), v);
    else rgb(hp + (h - hr), Math.min(1, sr ? s * sp / sr : 0), Math.min(1, l2), v);
    out[i] = (r0 + (v[0] - r0) * w) * 255 + 0.5;
    out[i + 1] = (g0 + (v[1] - g0) * w) * 255 + 0.5;
    out[i + 2] = (b0 + (v[2] - b0) * w) * 255 + 0.5;
  }
  return out;
}

// Peau dessinée dans une coiffure : rouge du corps (teinte à moins de ~12°, assez saturé), même dans l'ombre ; pas le
// brun des cheveux (≈ 18°) ni le contour.
const poidsPeau = (h, s, l) => { let d = Math.abs(h); if (d > 180) d = 360 - d; return lisse(0.2, 0.28, s) * (1 - lisse(10, 14, d)) * lisse(0.1, 0.16, l); };
function peindrePeau(out, i, r, g, b, h, s, l, w, [[hr, sr, lr], [hp, sp, lp]], v) {
  const l2 = l <= lr ? l * lp / lr : lp + (l - lr) * (1 - lp) / (1 - lr);
  rgb(hp + (h - hr), Math.min(1, sr ? s * sp / sr : 0), Math.min(1, l2), v);
  out[i] = (r + (v[0] - r) * w) * 255 + 0.5;
  out[i + 1] = (g + (v[1] - g) * w) * 255 + 0.5;
  out[i + 2] = (b + (v[2] - b) * w) * 255 + 0.5;
}
function recolorerPeau(src, peau) {
  const out = new Uint8ClampedArray(src), v = [0, 0, 0];
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue;
    const r = out[i] / 255, g = out[i + 1] / 255, b = out[i + 2] / 255;
    const [h, s, l] = hsl(r, g, b);
    const w = poidsPeau(h, s, l);
    if (w > 0) peindrePeau(out, i, r, g, b, h, s, l, w, peau, v);
  }
  return out;
}

/** Coiffures de la 2e planche (mode « coiffure ») : c = « couleur des cheveux|couleur du corps » (chacune peut manquer). Les cheveux (brun très sombre, base)
 * prennent la couleur choisie : clarté et saturation mises à l'échelle, sans toucher au contour noir, aux perles ni aux
 * coquillages ; la peau des côtés rasés (dégradé rougeâtre du dessin) prend la couleur du corps, comme les cernes. */
function recolorerCoiffure(src, c, base) {
  const out = new Uint8ClampedArray(src);
  const [cc, cp] = String(c || '').split('|');
  const chev = cc && base ? [hslDe(base), hslDe(cc)] : null;
  const peau = cp && cp.toLowerCase() !== PERSO.rouge.toLowerCase() ? [hslDe(PERSO.rouge), hslDe(cp)] : null;
  const v = [0, 0, 0], w2 = [0, 0, 0];
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue;
    const r = out[i] / 255, g = out[i + 1] / 255, b = out[i + 2] / 255;
    const [h, s, l] = hsl(r, g, b);
    const vif = Math.max(r, g, b) - Math.min(r, g, b);
    // Peau : rouge franc (le brun des cheveux tire sur l'orange, ≈ 25°), assez clair (pas les ombres des mèches).
    let dr = Math.abs(h - (peau ? peau[0][0] : 0)); if (dr > 180) dr = 360 - dr;
    const wp = lisse(0.2, 0.32, s) * (1 - lisse(11, 17, dr)) * lisse(0.17, 0.25, l);
    // Cheveux : pas le contour (presque noir), ni ce qui est vif (perles) ou clair (coquillages), ni la peau.
    let dh = chev ? Math.abs(h - chev[0][0]) : 0; if (dh > 180) dh = 360 - dh;
    const wc = chev ? (1 - wp) * lisse(0.035, 0.07, l) * (1 - lisse(0.42, 0.58, l)) * (1 - lisse(0.2, 0.3, vif)) * (1 - lisse(24, 40, dh) * lisse(0.04, 0.08, vif)) * lisse(128, 220, out[i + 3]) : 0;
    const ws = peau ? wp : 0;
    if (wc <= 0 && ws <= 0) continue;
    let R = r, G = g, B = b;
    if (wc > 0) {
      // Écarts de clarté, de saturation et de teinte autour du brun d'origine atténués : multipliés tels quels (× 4 pour
      // un blond), le grain du dessin ressortait en taches.
      const [[hr, sr, lr], [hp, sp, lp]] = chev;
      const k = Math.min(2.2, lp / lr);
      const l2 = l <= lr ? Math.max(l * 0.5, lp - (lr - l) * k) : lp + (l - lr) * Math.min(1.5, (1 - lp) / (1 - lr));
      let dt = h - hr; if (dt > 180) dt -= 360; if (dt < -180) dt += 360;
      rgb(hp + dt * 0.35, Math.max(0, Math.min(1, sp + (s - sr) * 0.5)), Math.min(1, l2), v);
      R += (v[0] - r) * wc; G += (v[1] - g) * wc; B += (v[2] - b) * wc;
    }
    if (ws > 0) {
      const [[hr, sr, lr], [hp, sp, lp]] = peau;
      const l2 = l <= lr ? l * lp / lr : lp + (l - lr) * (1 - lp) / (1 - lr);
      rgb(hp + (h - hr), Math.min(1, sr ? s * sp / sr : 0), Math.min(1, l2), w2);
      R += (w2[0] - r) * ws; G += (w2[1] - g) * ws; B += (w2[2] - b) * ws;
    }
    out[i] = R * 255 + 0.5; out[i + 1] = G * 255 + 0.5; out[i + 2] = B * 255 + 0.5;
  }
  return out;
}

function pixelsDe(piece) {
  let p = IMAGES.get(piece);
  if (!p) {
    p = new Promise((ok, ko) => { const im = new Image(); im.onload = () => ok(im); im.onerror = ko; im.src = piece.img; }).then((im) => {
      const cv = document.createElement('canvas');
      cv.width = im.naturalWidth; cv.height = im.naturalHeight;
      const x = cv.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, 0, 0);
      return x.getImageData(0, 0, cv.width, cv.height);
    });
    p.catch(() => IMAGES.delete(piece));
    IMAGES.set(piece, p);
  }
  return p;
}

/** Adresse de l'image de la pièce à la couleur c (null = sa couleur à elle) : tout de suite si elle est prête, sinon une
 * promesse. */
function imageTeinte(piece, c) {
  const ref = piece.joueur === 'libre' ? piece.base : PERSO.rouge;
  if (piece.joueur === 'coiffure' || piece.peau) {
    const [cc, cp] = String(c || '').split('|');
    if ((!cc || cc.toLowerCase() === String(piece.base).toLowerCase()) && (!cp || cp.toLowerCase() === PERSO.rouge.toLowerCase())) return piece.img;
  } else if (!c || !piece.joueur || !ref || c.toLowerCase() === ref.toLowerCase()) return piece.img;
  let m = TEINTES.get(piece);
  if (!m) TEINTES.set(piece, (m = new Map()));
  let u = m.get(c);
  if (!u) {
    u = pixelsDe(piece).then((src) => {
      const cv = document.createElement('canvas');
      cv.width = src.width; cv.height = src.height;
      cv.getContext('2d').putImageData(new ImageData(recolorer(src.data, c, piece.cheveux ? 'cheveux' : piece.joueur, piece.base), src.width, src.height), 0, 0);
      return new Promise((ok) => (cv.toBlob ? cv.toBlob((b) => ok(b ? URL.createObjectURL(b) : cv.toDataURL()), 'image/png') : ok(cv.toDataURL())));
    });
    u.then((x) => m.set(c, x), () => m.delete(c));
    m.set(c, u);
  }
  return u;
}

/** Pose l'image de la pièce à la couleur c (null = la sienne) sur l'élément <image> (caché le temps de la teindre). */
function teindre(el, piece, c) {
  el.__teinte = c;
  const u = imageTeinte(piece, c);
  if (typeof u === 'string') { el.setAttribute('href', u); el.removeAttribute('visibility'); return; }
  if (!el.getAttribute('href')) el.setAttribute('visibility', 'hidden');
  u.then((x) => { if (el.__teinte === c) { el.setAttribute('href', x); el.removeAttribute('visibility'); } }, () => {});
}

const HAUT = 30; // place gardée au-dessus de la tête pour le saut (unités du dessin)
const SAUT = 26; // hauteur du saut
const SAUT_TETE = 5; // cadré sur la tête : petit saut, moins tassé et moins étiré (la tête ne sort pas du cadre)
const TRISTE = 1.9; // « il fait la tête » : durée (s)
const G = 950; // pesanteur (unités/s²)
const R_REGARD = PERSO.rayonOeil - PERSO.rayonPupille - 1.4; // jusqu'où la pupille peut aller dans l'œil
// L'œil fermé de la planche est aussi large que l'œil ouvert : à cette taille, il dépassait du corps et les deux arcs se
// touchaient (on aurait dit un sourcil). Il est seulement réduit et un peu descendu, sa forme ne change pas.
const FERME = 'translate(0 1.5) scale(0.72)';
const TETE = [-35, -190, 72, 72]; // cadre de la tête (option tete) ; il grandit pour un chapeau
// Pièces posées les unes sur les autres dans cet ordre (cheveux sous la barbe et les chapeaux ; dans une catégorie : par couche, puis dans l'ordre où elles ont été
// choisies : le t-shirt sous la veste, le caleçon sous tout).
const ORDRE = ['habits', 'cou', 'cheveux', 'barbe', 'bouche', 'tete', 'oreilles'];
// Pièces portées sur le corps (colliers, habits) : elles se tassent et s'étirent avec lui, sans le retard des yeux, et
// passent sous les yeux (qui peuvent descendre un peu en rebondissant). Le cadre de la tête ne grandit pas pour elles.
const CORPS = ['cou', 'habits'];
const REGARD_PIECE = [1.4, 1]; // yeux dessinés (pièce) : ils bougent un peu en entier dans le sens du regard

function svgEl(tag, attrs = {}, ...kids) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  for (const k of kids) e.appendChild(k);
  return e;
}

/**
 * Crée un personnage. Options : perso (ses réglages : { couleur, yeux?, tete?, …, habits?, teintes? }, voir lirePerso),
 * couleur (#rrggbb, à la place de celle de perso), saut (place pour sauter au-dessus de la tête, oui par défaut),
 * toucher (sauter quand on le touche, oui par défaut), vivant (animé, oui par défaut), ombre (ombre au sol, qui
 * rapetisse quand il saute), tete (cadré sur la tête seulement : petit bouton rond ; ou [x, y, largeur, hauteur] : autre
 * cadre, par exemple plus bas pour voir une barbe), repos (immobile, ni respiration
 * ni clignement ni regard qui se balade : il ne bouge que pour réagir, et son animation s'arrête dès qu'il est revenu
 * au calme ; pour les petites têtes des classements).
 * Renvoie { el, couleur(c), habiller(perso) (couleur et pièces), sauter(), triste(), regarder(dx, dy) (vecteur de -1 à 1,
 * null = il regarde seul), dormir(oui) (yeux fermés, respiration lente : joueur déconnecté), marcher(cadence, sens)
 * (pas par seconde, 0 = arrêté ; sens -1 / 1 : côté où il va), destroy() }.
 */
export function creerPerso({ perso = null, couleur = null, saut = true, toucher = true, vivant = true, ombre = false, tete = false, repos = false, images = 60 } = {}) {
  let reglages = nettoyerPerso(perso);
  let teinteCorps = couleur || couleurPerso(reglages.couleur);
  let impose = !!couleur; // couleur imposée (silhouette du podium) : les pièces aussi, jusqu'à habiller()
  const calme = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const anime = vivant && !calme;
  const hauteurSaut = tete ? SAUT_TETE : SAUT;
  const ressort = tete ? 0.4 : 1; // force du tassement et de l'étirement du saut
  const haut = saut && !tete ? HAUT : 0;
  const cadreTete = Array.isArray(tete) ? tete : TETE;
  const svg = svgEl('svg', {
    class: 'perso', viewBox: tete ? cadreTete.join(' ') : `-37 ${-186 - haut} 74 ${188 + haut}`, 'aria-hidden': 'true', overflow: tete ? 'hidden' : 'visible',
  });
  const sol = ombre ? svgEl('ellipse', { cx: PERSO.milieuCorps, cy: 0, rx: 25, ry: 3.6, fill: 'rgba(0,0,0,.2)' }) : null;
  // Pieds (derrière le corps) : le gauche est le pied du dessin retourné.
  const pieds = PERSO.pieds.map(([x, y, a], i) => {
    const g = svgEl('g', {}, svgEl('path', { d: PERSO.pied, fill: NOIR, transform: i === 0 ? 'scale(-1 1)' : '' }));
    g.setAttribute('transform', `translate(${x} ${y}) rotate(${a})`);
    return g;
  });
  const coul = svgEl('path', { d: PERSO.corpsCouleur, fill: teinteCorps, class: 'perso-couleur' });
  const corps = svgEl('g', {}, svgEl('path', { d: PERSO.corpsContour, fill: NOIR }), coul);
  // Yeux (le droit passe devant le gauche, comme sur le dessin) : ouvert (contour, blanc, pupille) ou fermé.
  const yeux = PERSO.yeux.map(([x, y, a], i) => {
    const pupille = svgEl('path', { d: PERSO.pupille, fill: NOIR });
    const ouvert = svgEl('g', {}, svgEl('path', { d: PERSO.oeilContour, fill: NOIR }), svgEl('path', { d: PERSO.oeilBlanc, fill: '#fff' }), pupille);
    const ferme = svgEl('path', { d: PERSO.oeilFerme, fill: NOIR, visibility: 'hidden', transform: FERME });
    const g = svgEl('g', { class: 'perso-oeil' }, ouvert, ferme);
    const [px, py] = PERSO.pupilles[i];
    return { g, ouvert, ferme, pupille, x, y, a, bx: px, by: py, px, py, vx: 0, vy: 0, dy: 0, vdy: 0 };
  });
  // Pièces : derrière les yeux, yeux dessinés, yeux tristes (réaction), devant les yeux.
  const gDerriere = svgEl('g'), gYeux = svgEl('g', { visibility: 'hidden' }), gTriste = svgEl('g', { visibility: 'hidden' }), gDevant = svgEl('g');
  let portees = []; // [{ g, ax, ay, corps }] : pièces posées, ancrées au milieu de leur boîte (corps : suit le corps)
  let yeuxPiece = null, tristePiece = null; // { g, ax, ay, cligne }
  let couleurs = []; // [[image, pièce, id]] : pièces à la couleur du joueur (ou à celle choisie)
  if (sol) svg.append(sol);
  svg.append(...pieds, corps, gDerriere, ...yeux.map((o) => o.g), gYeux, gTriste, gDevant);

  // --- état de l'animation (unités du dessin, secondes) ---
  const cx = PERSO.milieuCorps, by = PERSO.basCorps;
  let sy = 1, vsy = 0, cible = 1; // écrasement du corps (ressort)
  let hy = 0, vh = 0, enLair = false, prep = 0; // saut
  let hp = 0, vhp = 0; // hauteur des pieds (suivent le corps avec un peu de retard)
  let t = 0, clin = 0, prochainClin = repos ? Infinity : 1.5 + Math.random() * 2, content = 0;
  let regard = null, balade = null, prochaineBalade = repos ? Infinity : 2 + Math.random() * 2;
  let ferme = null, raf = 0, vu = false, dernier = 0, fini = false, dort = false;
  let triste = 0, cote = 1; // il fait la tête : temps qui reste, côté où il regarde
  let mv = 0, cadence = 0, phaseM = 0, sensM = 0, hb = 0; // marche : force (0…1), pas par seconde, phase, côté, rebond du corps

  function peindre() {
    const sx = 1 + (1 - sy) * 0.7;
    const hc = hy + hb; // hauteur du corps : saut et rebond de la marche
    const mCorps = `matrix(${sx} 0 0 ${sy} ${cx - sx * cx} ${by - sy * by - hc})`;
    corps.setAttribute('transform', mCorps);
    for (const o of yeux) {
      const x = cx + sx * (o.x - cx), y = by + sy * (o.y - by) - hc + o.dy;
      o.g.setAttribute('transform', `translate(${x} ${y}) rotate(${o.a})`);
      o.pupille.setAttribute('transform', `translate(${o.px} ${o.py})`);
    }
    // Pieds : en marchant, l'un puis l'autre se lève et avance un peu du côté où il va.
    PERSO.pieds.forEach(([x, y, a], i) => {
      const lev = mv ? Math.sin(phaseM + i * Math.PI) : 0;
      pieds[i].setAttribute('transform', `translate(${x + sensM * mv * 2.6 * lev} ${y - hp - mv * 6 * Math.max(0, lev)}) rotate(${a})`);
    });
    if (sol) { // plus il est haut, plus l'ombre est petite et pâle
      const k = 1 / (1 + Math.max(0, hp) / 22);
      sol.setAttribute('transform', `translate(${PERSO.milieuCorps} 0) scale(${k * sx} ${k}) translate(${-PERSO.milieuCorps} 0)`);
      sol.setAttribute('opacity', String(0.4 + 0.6 * k));
    }
    // Pièces : elles suivent la tête (place étirée avec le corps, retard des yeux), sans se déformer.
    const jd = (yeux[0].dy + yeux[1].dy) / 2;
    const place = (q, ex = 0, ey = 0) => `translate(${(sx - 1) * (q.ax - cx) + ex} ${(sy - 1) * (q.ay - by) - hc + jd + ey})`;
    for (const q of portees) q.g.setAttribute('transform', q.corps ? mCorps : place(q));
    const mode = triste > 0.25 && tristePiece ? 'triste' : content > 0 || dort ? 'ferme' : yeuxPiece ? 'piece' : clin > 0 ? 'ferme' : 'ouvert';
    if (yeuxPiece) {
      const rx = (yeux[0].px + yeux[1].px - yeux[0].bx - yeux[1].bx) / 2 / R_REGARD, ry = (yeux[0].py + yeux[1].py - yeux[0].by - yeux[1].by) / 2 / R_REGARD;
      const k = clin > 0 && yeuxPiece.cligne ? 0.12 : 1; // clignement : les yeux dessinés s'écrasent
      yeuxPiece.g.setAttribute('transform', place(yeuxPiece, rx * REGARD_PIECE[0], ry * REGARD_PIECE[1]) +
        (k < 1 ? ` translate(0 ${yeuxPiece.ay * (1 - k)}) scale(1 ${k})` : ''));
    }
    if (tristePiece) tristePiece.g.setAttribute('transform', place(tristePiece));
    if (mode !== ferme) {
      ferme = mode;
      const vis = (el, oui) => el.setAttribute('visibility', oui ? 'visible' : 'hidden');
      for (const o of yeux) {
        vis(o.ouvert, mode === 'ouvert');
        vis(o.ferme, mode === 'ferme');
      }
      vis(gYeux, mode === 'piece');
      vis(gTriste, mode === 'triste');
    }
  }

  // Couleur d'une pièce : celle choisie pour elle (pièce qui se colore), sinon celle du corps (« piece », cernes) ou la
  // sienne (« libre » : null). Couleur imposée (silhouette du podium) : tout à cette couleur.
  const couleurDe = (piece, id) => {
    if (impose) return piece.joueur === 'coiffure' || piece.peau ? teinteCorps + '|' + teinteCorps : teinteCorps;
    const t = piece.joueur !== 'peau' && reglages.teintes && reglages.teintes[id];
    // Cheveux : leur couleur (celle choisie, sinon la leur) et celle du corps (peau des côtés rasés).
    if (piece.joueur === 'coiffure' || piece.peau) return (t ? couleurPerso(t) : '') + '|' + teinteCorps;
    if (t) return couleurPerso(t);
    return piece.joueur === 'libre' ? null : teinteCorps;
  };

  // Pose les pièces de reglages (dessins chargés à la demande) ; cadre de la tête agrandi pour un chapeau.
  function poser() {
    for (const g of [gDerriere, gYeux, gTriste, gDevant]) g.replaceChildren();
    portees = []; couleurs = []; yeuxPiece = null; tristePiece = null;
    // Les yeux d'abord : le cache-œil (posé par-dessus les yeux du dessin) passe sous un chapeau.
    const tous = [...piecesDe(reglages, 'yeux').map((id) => ['yeux', id]), ...ORDRE.flatMap((c) => piecesDe(reglages, c).map((id) => [c, id]))];
    if (!PIECES) {
      if (tous.length || chargement) chargerPieces().then(() => { if (!fini && PIECES) { poser(); peindre(); } });
      cadrer([]);
      return;
    }
    const dessiner = (piece, nom, id, boite = piece.boite) => {
      const g = svgEl('g', { 'data-piece': nom }); // « tete:casquette » (lu par les tests)
      const [x, y, w, hh] = piece.place;
      const im = svgEl('image', { x, y, width: w, height: hh, preserveAspectRatio: 'none' });
      if (piece.joueur) { couleurs.push([im, piece, id]); teindre(im, piece, couleurDe(piece, id)); } else im.setAttribute('href', piece.img);
      g.append(im);
      const [x0, y0, x1, y1] = boite;
      return { g, ax: (x0 + x1) / 2, ay: (y0 + y1) / 2, cligne: !!piece.cligne, boite };
    };
    const boites = [];
    // Dans une catégorie : par couche (le t-shirt sous la veste), puis dans l'ordre où elles ont été choisies.
    const couche = ([cat, id]) => (PIECES[cat] && PIECES[cat][id] && PIECES[cat][id].couche) || 0;
    const rang = new Map(tous.map((x, i) => [x, i]));
    tous.sort((a, b) => (a[0] === b[0] ? couche(a) - couche(b) : 0) || rang.get(a) - rang.get(b));
    for (const [cat, id] of tous) {
      const piece = PIECES[cat] && PIECES[cat][id];
      if (!piece) continue;
      const q = dessiner(piece, cat + ':' + id, id);
      q.corps = CORPS.includes(cat);
      if (cat === 'yeux' && !piece.pardessus) { yeuxPiece = q; gYeux.append(q.g); } else {
        portees.push(q);
        (piece.derriere || q.corps ? gDerriere : gDevant).append(q.g);
      }
      if (piece.avant) {
        // Coiffure telle que sur le dessin : sous les yeux (derriere), et les mèches qui passent par-dessus les yeux
        // devant eux. Tout bouge ensemble (même ancre).
        const qa = dessiner(piece.avant, cat + ':' + id + ':avant', id, piece.boite);
        portees.push(qa);
        gDevant.append(qa.g);
      }
      // Barbe et bouche : sous la tête (la rose, le thermomètre la rapetisseraient) ; le cache-œil ne dépasse pas de la tête.
      if (cat !== 'barbe' && cat !== 'bouche' && !q.corps && !piece.pardessus) boites.push(q.boite);
    }
    if (PIECES.yeux.triste) { tristePiece = dessiner(PIECES.yeux.triste, 'triste', 'triste'); gTriste.append(tristePiece.g); }
    ferme = null; // les yeux à montrer sont recalculés
    cadrer(boites);
  }

  // Cadré sur la tête : le cadre grandit (vers le haut et sur les côtés) pour que chapeau et oreilles tiennent dedans.
  function cadrer(boites) {
    if (!tete) return;
    const [x, y, , h] = cadreTete;
    const bas = y + h;
    let gauche = x, droite = x + cadreTete[2], haut2 = y;
    for (const [x0, y0, x1] of boites) { gauche = Math.min(gauche, x0 - 2); droite = Math.max(droite, x1 + 2); haut2 = Math.min(haut2, y0 - 2); }
    const taille = Math.max(droite - gauche, bas - haut2);
    svg.setAttribute('viewBox', `${((gauche + droite) / 2 - taille / 2).toFixed(1)} ${(bas - taille).toFixed(1)} ${taille.toFixed(1)} ${taille.toFixed(1)}`);
  }

  function pas(dt) {
    t += dt;
    // Saut : il se tasse, part, retombe et s'écrase sur ses pieds.
    if (prep > 0) {
      prep -= dt;
      cible = 1 - 0.14 * ressort;
      if (prep <= 0) { enLair = true; vh = Math.sqrt(2 * G * hauteurSaut); vsy += 4.5 * ressort; cible = 1; }
    } else if (triste > 0) {
      // Il fait la tête : il se tasse (vite), puis un long soupir, et se redresse à la fin.
      triste -= dt;
      const e = TRISTE - triste;
      const k = tete ? 0.5 : 1; // cadré sur la tête : la tête ne descend pas hors du cadre
      cible = triste <= 0.25 ? 1 : 1 - k * (0.085 * Math.min(1, e / 0.25) - 0.02 * Math.sin(Math.max(0, e - 0.5) * 2 * Math.PI / 1.3));
    } else if (repos) {
      cible = dort ? 1.02 : 1; // immobile
    } else {
      cible = dort ? 1 + 0.03 * Math.sin(t * 2 * Math.PI / 4.2) : 1 + 0.012 * Math.sin(t * 2 * Math.PI / 2.8); // respiration
    }
    // Marche : un pas après l'autre, le corps rebondit (il monte quand un pied est levé, se tasse quand il se pose).
    mv += ((cadence > 0 && !dort ? 1 : 0) - mv) * Math.min(1, dt * 7);
    if (mv > 0.01) {
      const avant = Math.sin(phaseM);
      phaseM += dt * Math.max(cadence, 1.6) * Math.PI;
      const lev = Math.abs(Math.sin(phaseM));
      hb = mv * 3 * lev;
      if (!enLair && prep <= 0 && triste <= 0) cible -= mv * 0.035 * (1 - lev);
      if ((Math.sin(phaseM) < 0) !== (avant < 0)) for (const o of yeux) o.vdy += 6 * mv; // le pied se pose : les yeux tremblent
    } else { mv = 0; hb = 0; phaseM = 0; }
    if (enLair) {
      hy += vh * dt; vh -= G * dt;
      if (hy <= 0) { hy = 0; enLair = false; vsy -= 6 * ressort; content = 0.35; }
    } else if (content > 0 && prep <= 0) content -= dt;
    vsy += (260 * (cible - sy) - 11 * vsy) * dt; sy += vsy * dt;
    vhp += (700 * (hy - hp) - 40 * vhp) * dt; hp += vhp * dt;
    if (hp > hy + 3.5) hp = hy + 3.5; // les jambes ne sortent jamais du corps
    if (hp < hy - 3.5) hp = hy - 3.5;
    // Les yeux suivent le corps avec un peu de retard (effet gélatine).
    for (const o of yeux) {
      o.vdy += (-320 * o.dy - 16 * o.vdy) * dt;
      o.dy += o.vdy * dt;
    }
    // Clignements (parfois deux de suite).
    if (clin > 0) clin -= dt;
    else if (t > prochainClin) {
      clin = 0.12;
      prochainClin = t + (Math.random() < 0.2 ? 0.3 : 2.4 + Math.random() * 3.4);
    }
    // Regard : celui qu'on lui donne, sinon il regarde parfois ailleurs.
    if (!regard && t > prochaineBalade) {
      if (balade || Math.random() < 0.3) balade = null; // après un coup d'œil, il revient à son regard
      else { const a = Math.random() * 2 * Math.PI, r = 0.5 + Math.random() * 0.5; balade = [Math.cos(a) * r, Math.sin(a) * r * 0.8]; }
      prochaineBalade = t + (balade ? 0.8 + Math.random() * 1.4 : 1.5 + Math.random() * 3);
    }
    const r = triste > 0.25 ? [cote * 0.62, 0.78] : regard || balade; // fâché : par terre, de côté
    for (const o of yeux) {
      let tx = o.bx, ty = o.by;
      if (r) {
        tx = r[0] * R_REGARD; ty = r[1] * R_REGARD;
      }
      o.vx += (190 * (tx - o.px) - 17 * o.vx) * dt; o.px += o.vx * dt;
      o.vy += (190 * (ty - o.py) - 17 * o.vy) * dt; o.py += o.vy * dt;
      const d = Math.hypot(o.px, o.py);
      if (d > R_REGARD) { o.px *= R_REGARD / d; o.py *= R_REGARD / d; }
    }
  }

  // images : au plus ce nombre d'images par seconde (60 = à chaque image de l'écran). Dans une partie (La conquête), les petits
  // personnages sont animés à 30 : le dessin SVG est refait à chaque image, c'est lourd sur un téléphone (leur place, elle, suit à chaque image).
  const pause = images < 60 ? 1000 / images - 5 : 0;
  function image(now) {
    raf = 0;
    if (fini) return;
    if (svg.isConnected) vu = true;
    else if (vu) return destroy();
    if (pause && dernier && now - dernier < pause) { raf = requestAnimationFrame(image); return; }
    const dt = dernier ? Math.min(1 / 30, (now - dernier) / 1000) : 1 / 60;
    dernier = now;
    pas(dt);
    peindre();
    if (repos && auCalme()) { dernier = 0; return; } // revenu au calme : l'animation s'arrête jusqu'à la prochaine réaction
    raf = requestAnimationFrame(image);
  }

  // Mode repos : tout est revenu à sa place (corps, pieds, yeux, pupilles) ?
  function auCalme() {
    if (prep > 0 || enLair || content > 0 || triste > 0 || clin > 0 || mv > 0 || cadence > 0) return false;
    if (Math.abs(sy - cible) > 0.002 || Math.abs(vsy) > 0.02 || Math.abs(hp - hy) > 0.05 || Math.abs(vhp) > 0.1) return false;
    for (const o of yeux) {
      const tx = regard ? regard[0] * R_REGARD : o.bx, ty = regard ? regard[1] * R_REGARD : o.by;
      if (Math.abs(o.dy) > 0.03 || Math.abs(o.vdy) > 0.1 || Math.hypot(o.px - tx, o.py - ty) > 0.03 || Math.hypot(o.vx, o.vy) > 0.1) return false;
    }
    return true;
  }

  // Relance l'animation (mode repos, ou après une pause).
  function reveiller() {
    if (anime && !fini && !raf) raf = requestAnimationFrame(image);
  }

  // Réactions comptées sur le dessin (data-joie, data-triste ; data-dort pendant qu'il dort) : pour les tests.
  const compter = (k) => { svg.dataset[k] = String((+svg.dataset[k] || 0) + 1); };

  function sauter() {
    compter('joie');
    if (!anime) { content = 0.5; peindre(); setTimeout(() => { content = 0; peindre(); }, 500); return; }
    if (enLair || prep > 0) return;
    prep = 0.09; content = 1; triste = 0;
    // Les yeux restent un instant en bas quand il part : petit coup vers le bas.
    for (const o of yeux) o.vdy += 30;
    reveiller();
  }

  // Il fait la tête (son joueur s'est trompé) : il se tasse d'un coup, regarde par terre, de côté, et soupire.
  function triste_() {
    compter('triste');
    if (!PIECES) chargerPieces().then(() => { if (!fini && PIECES && !tristePiece) { poser(); peindre(); } });
    cote = Math.random() < 0.5 ? -1 : 1;
    if (!anime) { // immobile : il regarde seulement par terre un moment
      for (const o of yeux) { o.px = cote * 0.62 * R_REGARD; o.py = 0.78 * R_REGARD; }
      peindre();
      setTimeout(() => { if (fini) return; for (const o of yeux) { o.px = o.bx; o.py = o.by; } peindre(); }, 1400);
      return;
    }
    if (enLair || prep > 0) return;
    triste = TRISTE; content = 0;
    vsy -= 3.5; // petit « plof »
    for (const o of yeux) o.vdy += 18;
    reveiller();
  }

  function recolorerPieces() {
    for (const [el, piece, id] of couleurs) { const c = couleurDe(piece, id); if (el.__teinte !== c) teindre(el, piece, c); }
  }

  // Nouvelle couleur du corps (et des pièces à sa couleur), avec un petit « boing ».
  function changerCouleur(c) {
    teinteCorps = c;
    coul.setAttribute('fill', c);
    recolorerPieces();
    if (anime && !enLair && prep <= 0) { vsy -= 2.5; for (const o of yeux) o.vdy += 12; reveiller(); }
    else if (!anime) peindre();
  }

  function onDown(e) {
    if (e.button > 0) return;
    sauter();
  }

  function destroy() {
    fini = true;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    svg.removeEventListener('pointerdown', onDown);
  }

  if (toucher) {
    svg.style.cursor = 'pointer';
    svg.addEventListener('pointerdown', onDown);
  }
  poser();
  peindre();
  if (anime) raf = requestAnimationFrame(image);

  return {
    el: svg,
    couleur: changerCouleur,
    habiller(p) {
      const r = nettoyerPerso(p);
      const memes = CHOIX.every((cat) => piecesDe(r, cat.id).join() === piecesDe(reglages, cat.id).join());
      const memesTeintes = JSON.stringify(r.teintes || {}) === JSON.stringify(reglages.teintes || {});
      reglages = r;
      impose = false;
      if (!memes) { poser(); peindre(); }
      const c = couleurPerso(r.couleur);
      if (c !== teinteCorps || !memes) changerCouleur(c);
      else if (!memesTeintes) { recolorerPieces(); if (anime) { vsy -= 1.5; reveiller(); } }
    },
    sauter,
    triste: triste_,
    cligner() { if (anime && !dort && clin <= 0) { clin = 0.12; reveiller(); } }, // un clignement (utile en mode repos, sans animation continue)
    dormir(oui) {
      if (dort === !!oui) return;
      dort = !!oui;
      if (dort) svg.dataset.dort = '1'; else delete svg.dataset.dort;
      if (!anime || repos) peindre();
      reveiller();
    },
    // Marche (salon) : cadence = pas par seconde (0 = il s'arrête), sens = côté où il va (-1 à gauche, 1 à droite).
    marcher(c, sens = 0) {
      cadence = c > 0 ? c : 0;
      if (sens) sensM = sens < 0 ? -1 : 1;
      if (cadence) reveiller();
    },
    regarder(dx, dy) {
      if (dx == null) regard = null;
      else {
        const d = Math.hypot(dx, dy);
        regard = d > 1 ? [dx / d, dy / d] : [dx, dy];
      }
      reveiller();
    },
    destroy,
  };
}
