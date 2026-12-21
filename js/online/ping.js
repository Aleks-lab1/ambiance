// Ping discret (plan d'amélioration des jeux .io, lot 3.6) : logique pure, sans DOM ni réseau.
// Le téléphone d'un joueur mesure l'aller-retour vers l'hôte avec les « ping » / « pong » qui existaient déjà (aucun message de
// plus) ; l'hôte garde la dernière mesure que chaque joueur lui a rapportée dans son « ping ».
//   const m = creerMesurePing(); m.ajouter(52); m.ms()    // → 52 (médiane des dernières mesures)
//   niveauPing(120)  // → 'moyen' ; texteMs(120) → '120 ms' ; pingPlusLent({ a: 40, b: 210 }) → { pid: 'b', ms: 210 }

/** Seuils de couleur (ms) : en dessous de BON, vert ; en dessous de MOYEN, orange ; au-dessus, rouge. */
export const SEUILS = { bon: 90, moyen: 200 };
/** Une mesure plus longue que ça n'est pas un aller-retour (page endormie, reprise de veille) : ignorée. */
export const MAX_MS = 10000;
/** Nombre de mesures gardées pour la médiane. */
export const GARDEES = 5;

/** Une mesure valable : nombre fini, strictement positif, au plus MAX_MS (arrondi) ; sinon 0. */
export function mesureValable(x) {
  const n = Number(x);
  return Number.isFinite(n) && n > 0 && n <= MAX_MS ? Math.round(n) : 0;
}

/** Garde les dernières mesures et en donne la médiane (moins sensible qu'une moyenne à un seul retard isolé). */
export function creerMesurePing(gardees = GARDEES) {
  let liste = [];
  return {
    ajouter(x) {
      const n = mesureValable(x);
      if (!n) return false;
      liste.push(n);
      if (liste.length > gardees) liste.shift();
      return true;
    },
    /** Médiane des mesures gardées, ou 0 s'il n'y en a pas encore. */
    ms() {
      if (!liste.length) return 0;
      const t = liste.slice().sort((a, b) => a - b);
      const m = t.length >> 1;
      return t.length % 2 ? t[m] : Math.round((t[m - 1] + t[m]) / 2);
    },
    reset() { liste = []; },
    get n() { return liste.length; },
  };
}

/** 'bon' | 'moyen' | 'lent', ou '' quand on ne sait pas (pas de mesure). */
export function niveauPing(ms) {
  const n = mesureValable(ms);
  if (!n) return '';
  return n < SEUILS.bon ? 'bon' : n < SEUILS.moyen ? 'moyen' : 'lent';
}

/** « 45 ms », ou '' quand on ne sait pas. */
export function texteMs(ms) {
  const n = mesureValable(ms);
  return n ? `${n} ms` : '';
}

/** Le joueur le plus lent d'une table { pid: ms } : { pid, ms }, ou null s'il n'y a aucune mesure valable. */
export function pingPlusLent(parPid) {
  let pire = null;
  if (!parPid || typeof parPid !== 'object') return null;
  for (const pid of Object.keys(parPid)) {
    const ms = mesureValable(parPid[pid]);
    if (ms && (!pire || ms > pire.ms)) pire = { pid, ms };
  }
  return pire;
}
