// Jeu du radeau : les joueurs. Pas encore de gameplay : seulement leur place sur le radeau.
// SPEC.md §4.2 et réponses validées : chaque personnage est au bord du radeau, tourné vers l'intérieur. Il ne marche
// pas, mais GLISSE autour du bord (son angle change). Un seul gros bouton : péter (vers l'extérieur du radeau).
// Les personnages (4 animaux « dans le même style », pas des copies) seront dessinés dans une prochaine étape.

/** Joueurs de départ : n personnages répartis régulièrement autour du bord (angle en radians, 0 = vers l'avant). */
export function creerJoueurs(n, cfg) {
  const k = Math.max(1, Math.min(cfg.joueurs.max, n));
  return Array.from({ length: k }, (_, i) => ({ id: i, angle: Math.PI + (i * 2 * Math.PI) / k }));
}

/**
 * Où se tient un personnage sur le radeau (repère du radeau) : sur le milieu du boudin, à l'angle donné.
 * → { x, z, dirX, dirZ } : sa position et la direction de son pet (vers l'extérieur).
 */
export function placeSurBord(angle, cfg) {
  const r = cfg.radeau.rayon - cfg.radeau.rayonBoudin, dx = Math.sin(angle), dz = Math.cos(angle);
  return { x: dx * r, z: dz * r, dirX: dx, dirZ: dz };
}
