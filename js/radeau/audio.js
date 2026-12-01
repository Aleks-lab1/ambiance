// Jeu du radeau : les sons (tous synthétisés par js/sfx.js, aucun fichier à télécharger).
// Les sons du jeu de référence ne sont pas connus (SPEC.md, question 15) : seul le « plouf » sert pour l'instant.
import { sfx } from '../sfx.js';

export const audio = {
  /** Le radeau tombe dans l'eau. force : 0…1 (vitesse de chute). */
  plouf(force) { sfx.splash(); if (force > 0.5) sfx.thud(); },
  /** Un pet (prévu pour le gros bouton) : renvoie la fonction qui coupe le son. */
  pet(opts) { return sfx.fart(opts); },
};
