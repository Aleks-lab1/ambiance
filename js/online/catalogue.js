// Catalogue des jeux en ligne, chargé en fond. Les jeux et tout leur contenu (questions du Quiz…) pèsent
// environ 1,6 Mo : les charger avant d'afficher l'écran « Online » ou « TV Mode » le rendait très lent sur une
// télé ou un vieux téléphone. L'écran s'affiche tout de suite ; loadGames() est attendu avant de créer, rejoindre
// ou reprendre un salon (toute vue de jeu arrive après).
import { gameById } from '../games/index.js';

// Jeu du catalogue général (js/games/index.js) de chaque jeu en ligne : même identifiant, sauf ceux-ci.
const LOCAL_OF = {
  'race-quiz': 'quiz', 'race-emoji': 'emojis', 'race-anag': 'anagrammes', 'race-estim': 'estimations', 'race-vf': 'vraifaux', 'race-calc': 'calcul',
  'vote-tp': 'tupreferes', 'vote-dix': 'dix', 'vote-qui': 'qui', 'vote-op': 'opinions', 'vote-jamais': 'jamais',
  'eq-mi': 'motsinterdits', 'eq-mime': 'mime',
  reflexes: 'duel',
};
export const localIdOf = (onlineId) => LOCAL_OF[onlineId] || onlineId;

export const cat = { ONLINE_GAMES: [], ready: false, onlineGame: () => undefined, localIdOf };
let loading = null;
export function loadGames() {
  return loading || (loading = import('./games.js').then((m) => {
    Object.assign(cat, { ONLINE_GAMES: m.ONLINE_GAMES, onlineGame: m.onlineGame, ready: true });
    return cat;
  }, (e) => { loading = null; throw e; }));
}
export const onlineGame = (id) => cat.onlineGame(id);

/**
 * De quoi montrer un jeu (nom, image, phrase) sans avoir chargé les jeux : une télé affiche le salon tout de suite, et ne charge
 * les 2 Mo des jeux qu'ensuite, au calme (ou quand une partie commence).
 */
export function jeuLeger(id) {
  const g = onlineGame(id);
  if (g) return g;
  const l = typeof id === 'string' && gameById(localIdOf(id));
  return l ? { id, name: l.name, short: l.desc || '', emoji: l.emoji, colors: l.colors } : undefined;
}
