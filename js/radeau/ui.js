// Jeu du radeau : l'interface par-dessus la 3D. Pour l'instant (base technique) : un panneau de mesures pour régler
// la physique, et un bouton pour relâcher le radeau. Le HUD du jeu (SPEC.md §11) viendra avec le gameplay.
import { h, setText } from '../ui.js';

export function creerInterface(conteneur, { onLacher }) {
  const lignes = {};
  const ligne = (cle, nom) => { const v = h('b'); lignes[cle] = v; return h('div', { class: 'r3d-ligne' }, h('span', null, nom), v); };
  const panneau = h('div', { class: 'r3d-panneau', 'aria-live': 'off' },
    ligne('etat', 'Radeau'), ligne('hauteur', 'Fond / eau'), ligne('vitesse', 'Vitesse verticale'), ligne('penche', 'Inclinaison'),
    ligne('images', 'Images/s'), ligne('pas', 'Pas physiques/s'), ligne('resolution', 'Résolution'));
  const bouton = h('button', { class: 'btn r3d-lacher', onclick: () => onLacher() }, 'Relâcher le radeau');
  conteneur.append(panneau, bouton);
  const vu = {};
  return {
    /** Met à jour une mesure (seulement si le texte change : rien n'est redessiné pour rien). */
    montre(cle, texte) { if (vu[cle] !== texte) { vu[cle] = texte; setText(lignes[cle], texte); } },
    liberer() { panneau.remove(); bouton.remove(); },
  };
}
