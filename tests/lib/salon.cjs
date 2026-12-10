// Salon en ligne (js/online/room.js) : un jeu touché s'ouvre en fiche (comme dans Local). Le chef y lance le jeu,
// les autres y votent. Petits outils pour les tests qui passent par le salon.
const W = (p, ms) => p.waitForTimeout(ms);

/** Touche la case du jeu `nom` dans le salon et attend que sa fiche soit ouverte (transition finie). */
async function ouvrirFiche(p, nom, zone = '.sal-jeux') {
  await p.locator(`${zone} .pick-tile`, { hasText: nom }).first().click();
  await p.waitForSelector('.loc-fiche .loc-fiche-body', { timeout: 10000 });
  await W(p, 550);
}
/** Referme la fiche ouverte (bouton ←) et attend qu'elle ait disparu. */
async function fermerFiche(p) {
  await p.locator('.loc-fiche-top .icon-btn').first().click();
  await p.waitForFunction(() => !document.querySelector('.loc-fiche'), null, { timeout: 10000 });
  await W(p, 200);
}
/** Le chef lance le jeu `nom` : case → fiche → « ▶ Lancer … ». */
async function lancer(p, nom) {
  await ouvrirFiche(p, nom);
  await p.locator('.loc-fiche .loc-play').click();
}
/** Un joueur vote pour le jeu `nom` (ou retire son vote) : case → fiche → bouton → fiche refermée. */
async function voter(p, nom) {
  await ouvrirFiche(p, nom);
  await p.locator('.loc-fiche .sal-fiche-act .btn').last().click();
  await W(p, 300);
  await fermerFiche(p);
}

module.exports = { ouvrirFiche, fermerFiche, lancer, voter };
