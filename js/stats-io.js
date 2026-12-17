// Statistiques locales et anonymes des trois jeux .io (plan d'amélioration, lot 2.6).
// Chaque téléphone garde, pour chaque jeu, des TOTAUX seulement : jamais de prénom, de code de salon, ni de liste de parties.
// Rien n'est envoyé : ni dans le réseau, ni dans la sauvegarde de l'hôte, ni dans l'état du monde. Les robots ne comptent pas :
// seulement ce que vit le joueur de CET appareil. Lecture : `lireStats(jeu)` ; fenêtre « Mes statistiques » : js/stats-ecran.js.
//   noterMort('slither', { cle, cause: 'tete', vie: 48, mesure: 142 })        // une vie qui finit (cle = partie + numéro de mort)
//   noterPartie('diep', { cle, place: 1, mesure: 31, mode: 'ffa' })           // une partie terminée où l'on jouait
import { get, set } from './store.js';

/** Ce que mesure chaque jeu et les causes de mort connues (clé → texte). */
export const JEUX_STATS = {
  slither: {
    nom: 'Slither.io', icone: '🍟', mesure: 'Taille moyenne', unite: 'cm', arrondi: 0,
    causes: { tete: 'Avalé en tête-à-tête', boost: 'Percuté en plein boost', choc: 'Double K.-O.', corps: 'Foncé dans une saucisse' },
  },
  conquete: {
    nom: 'Paper.io', icone: '🗺️', mesure: 'Terrain moyen au plus haut', unite: '%', arrondi: 1,
    causes: { coupe: 'Traînée coupée', entoure: 'Encerclé', terrain: 'Terrain pris en entier' },
  },
  diep: {
    nom: 'Diep.io', icone: '🎯', mesure: 'Niveau moyen avant d\'être détruit', unite: '', arrondi: 1,
    causes: { char: 'Détruit par un char', polygone: 'Détruit par un polygone', zone: 'Détruit par la zone' },
  },
};

export const CLE_STATS = (jeu) => 'stats:' + jeu;
const AUTRE = 'autre';

/** Un nombre fini et positif (sinon 0) : tout ce qui vient d'ailleurs que du moteur est nettoyé. */
function nb(x, max = 1e9) {
  const n = Number(x);
  return Number.isFinite(n) && n > 0 ? Math.min(max, n) : 0;
}

function vide() {
  return { parties: 0, victoires: 0, morts: 0, vieTotale: 0, vieMax: 0, mesureTotale: 0, mesureMax: 0, causes: {}, modes: {} };
}

/** Réglages lus et nettoyés : valeur absente, abîmée ou d'un autre type = zéro (jamais de plantage). */
export function nettoyerStats(jeu, brut) {
  const s = vide();
  if (!brut || typeof brut !== 'object' || !JEUX_STATS[jeu]) return s;
  for (const k of ['parties', 'victoires', 'morts']) s[k] = Math.floor(nb(brut[k]));
  for (const k of ['vieTotale', 'vieMax', 'mesureTotale', 'mesureMax']) s[k] = nb(brut[k]);
  const causes = JEUX_STATS[jeu].causes;
  for (const k of Object.keys(causes).concat(AUTRE)) {
    const n = Math.floor(nb(brut.causes && brut.causes[k]));
    if (n) s.causes[k] = n;
  }
  if (brut.modes && typeof brut.modes === 'object') {
    for (const k of Object.keys(brut.modes).slice(0, 24)) {
      const n = Math.floor(nb(brut.modes[k]));
      if (n && /^[a-z0-9_]{1,16}$/.test(k)) s.modes[k] = n;
    }
  }
  if (s.victoires > s.parties) s.victoires = s.parties;
  return s;
}

export function lireStats(jeu) {
  return nettoyerStats(jeu, get(CLE_STATS(jeu), null));
}

// Dernière mort / partie comptée, pour ne pas compter deux fois la même quand l'écran se met à jour (clé = partie + numéro).
const dejaVu = { mort: new Map(), partie: new Map() };
function nouveau(type, jeu, cle) {
  if (cle == null) return true;
  if (dejaVu[type].get(jeu) === cle) return false;
  dejaVu[type].set(jeu, cle);
  return true;
}

/** Une vie du joueur de cet appareil vient de finir. `vie` en secondes, `mesure` = taille (cm), terrain (%) ou niveau. */
export function noterMort(jeu, { cle, cause, vie, mesure } = {}) {
  if (!JEUX_STATS[jeu] || !nouveau('mort', jeu, cle)) return false;
  const s = lireStats(jeu);
  const c = cause && JEUX_STATS[jeu].causes[cause] ? cause : AUTRE;
  const v = nb(vie, 86400), m = nb(mesure);
  s.morts++;
  s.vieTotale += v; s.vieMax = Math.max(s.vieMax, v);
  s.mesureTotale += m; s.mesureMax = Math.max(s.mesureMax, m);
  s.causes[c] = (s.causes[c] || 0) + 1;
  set(CLE_STATS(jeu), s);
  return true;
}

/** Une partie où l'on jouait est terminée. `place` = rang final (1 = gagné), `mesure` = chiffre final (pour le record), `mode` = id du mode. */
export function noterPartie(jeu, { cle, place, mesure, mode } = {}) {
  if (!JEUX_STATS[jeu] || !nouveau('partie', jeu, cle)) return false;
  const s = lireStats(jeu);
  s.parties++;
  if (place === 1) s.victoires++;
  s.mesureMax = Math.max(s.mesureMax, nb(mesure));
  if (mode && /^[a-z0-9_]{1,16}$/.test(String(mode))) s.modes[mode] = (s.modes[mode] || 0) + 1;
  set(CLE_STATS(jeu), s);
  return true;
}

/** Efface les statistiques d'un jeu, ou de tous. */
export function effacerStats(jeu) {
  for (const j of jeu ? [jeu] : Object.keys(JEUX_STATS)) {
    set(CLE_STATS(j), null);
    dejaVu.mort.delete(j); dejaVu.partie.delete(j);
  }
}

/** Chiffres à afficher : moyennes calculées, rien (null) quand il n'y a pas de donnée. */
export function resumeStats(jeu) {
  const s = lireStats(jeu), d = JEUX_STATS[jeu];
  if (!d) return null;
  const morts = s.morts;
  return {
    vide: !s.parties && !s.morts,
    parties: s.parties, victoires: s.victoires, morts,
    vieMoyenne: morts ? s.vieTotale / morts : null, vieMax: s.vieMax || null,
    mesureMoyenne: morts ? s.mesureTotale / morts : null, mesureMax: s.mesureMax || null,
    causes: Object.keys(d.causes).concat(AUTRE)
      .map((k) => ({ cle: k, texte: k === AUTRE ? 'Autre' : d.causes[k], n: s.causes[k] || 0 }))
      .filter((c) => c.n > 0).sort((a, b) => b.n - a.n),
    modes: s.modes,
  };
}
