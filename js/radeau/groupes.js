// Jeu du radeau : groupes de collision (Rapier) : qui touche qui.
// - décor (berges, sol, fond) : touche le radeau seulement ;
// - obstacles : touchent le radeau ET les hippos (réponse 2 de l'utilisateur : ils poussent le radeau et les hippos) ;
// - radeau : touche le décor et les obstacles ;
// - hippos (une forme par joueur, accrochée au radeau) : touchent les obstacles seulement (pas les berges : c'est le
//   radeau qui frotte contre elles).
export const GROUPES = { decor: 1, obstacle: 2, radeau: 4, hippo: 8 };

/** Groupes Rapier : membre = groupes auxquels la forme appartient, filtre = groupes qu'elle peut toucher. */
export const groupes = (membre, filtre) => (((membre & 0xffff) << 16) | (filtre & 0xffff)) >>> 0;
