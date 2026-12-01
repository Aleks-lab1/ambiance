// Catalogue des jeux en ligne, chargé en fond. Les 63 jeux et tout leur contenu (questions du Quiz…) pèsent
// environ 1,6 Mo : les charger avant d'afficher l'écran « Online » ou « TV Mode » le rendait très lent sur une
// télé ou un vieux téléphone. L'écran s'affiche tout de suite ; loadGames() est attendu avant de créer, rejoindre
// ou reprendre un salon (toute vue de jeu arrive après).
export const cat = { ONLINE_GAMES: [], ready: false, onlineGame: () => undefined, localIdOf: (id) => id };
let loading = null;
export function loadGames() {
  return loading || (loading = import('./games.js').then((m) => {
    Object.assign(cat, { ONLINE_GAMES: m.ONLINE_GAMES, onlineGame: m.onlineGame, localIdOf: m.localIdOf, ready: true });
    return cat;
  }, (e) => { loading = null; throw e; }));
}
export const onlineGame = (id) => cat.onlineGame(id);
export const localIdOf = (id) => cat.localIdOf(id);
