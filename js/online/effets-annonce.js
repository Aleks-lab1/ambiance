// Annonce d'un effet cosmétique qui vient d'être gagné (lot 3.5) : à appeler juste après qu'une mort ou une partie a été comptée
// dans les statistiques de CET appareil. Petit fichier à part : `effets.js` reste sans DOM (testé seul).
import { majDeblocages, texteNouveaux } from '../effets.js';
import { toast } from '../ui.js';

/** Débloque ce que les statistiques de ce jeu permettent et le dit une fois (toast) ; renvoie les nouveaux effets. */
export function annoncerEffets(jeu) {
  const nouveaux = majDeblocages(jeu);
  const texte = texteNouveaux(nouveaux);
  if (texte) toast(texte, 4800);
  return nouveaux;
}
