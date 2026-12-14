// Mode « Sans parler » : pour jouer à distance ou en silence.
// Les jeux où la voix (ou le fait d'être ensemble) est tout le jeu sont cachés ;
// quelques jeux passent en version écrite (réglage `silent` reçu par le jeu en ligne).
import { settings, saveSettings } from './store.js';

/** Jeux du catalogue cachés en mode sans parler. */
export const SILENT_HIDDEN = ['front', 'nioui', 'mime', 'chapeau', 'patate', 'cinq', 'debats',
  'roi', 'bouteille', 'roue', 'cap', 'action'];
/** Les mêmes, avec leur identifiant en ligne. */
export const SILENT_HIDDEN_ONLINE = ['front', 'nioui', 'eq-mime', 'chapeau', 'patate', 'cinq', 'debats',
  'roi', 'bouteille', 'roue', 'cap', 'action'];
/** Jeux en ligne qui ont une version écrite. */
export const SILENT_ADAPTED = ['imposteur', 'quisuisje', 'eq-mi', 'etsi', 'histoire', 'loup'];

export const isSilent = () => !!settings.silent;
export function setSilent(v) { settings.silent = !!v; saveSettings(); }
export const hiddenWhenSilent = (id) => SILENT_HIDDEN.includes(id);
export const hiddenOnlineWhenSilent = (id) => SILENT_HIDDEN_ONLINE.includes(id);
