// Résumé de fin avec titres (plan jeux .io, lot 2.4) : « Le plus gourmand », « Roi de la boucle », « Le sniper »…
// Logique pure, sans interface : chaque jeu (slither-core, conquete-core, diep-core) donne ses titres et ses candidats,
// cette fonction décide qui gagne quoi. Le dessin des cartes est dans js/online/titres.js.

/** Durée en secondes → « 48 s » ou « 1 min 12 s ». */
export function dureeTxt(s) {
  s = Math.max(0, Math.round(s));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
}

/**
 * Attribue les titres.
 *   defs      : liste dans l'ordre de priorité de { id, titre, mini, val(c), depart?(c), texte(valeur, c) }
 *   candidats : { ref, … } (ref = numéro du joueur dans le monde ; robots compris), dans l'ordre des numéros
 *   min       : nombre de participants en dessous duquel il n'y a aucun titre (partie solo sans robot)
 * Pour chaque titre, le meilleur candidat qui n'a PAS encore de titre, seulement si sa valeur atteint `mini`.
 * Une personne n'a donc qu'un seul titre. **Égalité parfaite en tête = personne n'a le titre** (« le survivant » quand tout
 * le monde a survécu toute la partie n'a aucun sens) ; `depart(c)` (facultatif) départage d'abord les égalités de `val`.
 * Renvoie [{ id, titre, ref, val, texte }] dans l'ordre des defs (données seulement : part dans la vue et la sauvegarde).
 */
export function attribuerTitres(defs, candidats, { min = 2 } = {}) {
  const out = [];
  if (!candidats || candidats.length < min) return out;
  const pris = new Set();
  for (const d of defs) {
    let meilleur = null, vm = -Infinity, dm = -Infinity, egaux = 0;
    for (const c of candidats) {
      if (pris.has(c.ref)) continue;
      const v = d.val(c), dp = d.depart ? d.depart(c) : 0;
      if (v > vm || (v === vm && dp > dm)) { vm = v; dm = dp; meilleur = c; egaux = 1; }
      else if (v === vm && dp === dm) egaux++;
    }
    if (!meilleur || egaux > 1 || !(vm >= d.mini) || !(vm > 0)) continue;
    pris.add(meilleur.ref);
    out.push({ id: d.id, titre: d.titre, ref: meilleur.ref, val: Math.round(vm * 1000) / 1000, texte: d.texte(vm, meilleur) });
  }
  return out;
}
