// Modifier son prénom et son personnage depuis le salon, sans le quitter : l'écran « Ton personnage » (js/perso-ecran.js,
// le même que celui de l'accueil, #/perso) s'ouvre par-dessus le salon dans une couche plein écran. Y aller par
// l'adresse #/perso ferait quitter le salon (et fermerait la partie de l'hôte).
// Le choix est gardé dans le téléphone à chaque changement (comme sur l'accueil) ; c'est room.js qui le dit aux autres
// à la fermeture (action `lobby:profil`).
import { h } from '../ui.js';
import { loadCss } from '../css.js';
import { gameColors } from '../themes.js';

const META = { id: 'perso', name: 'Ton personnage', emoji: '🙂', colors: ['#ff4d8d', '#7c5cff'] };

/**
 * Ouvre l'écran « Ton personnage » par-dessus la page. `onFerme` est appelé une seule fois, quand il se ferme
 * (« C'est moi ! », ←, Échap, ou `fermer()`). Renvoie { fermer(), ouvert() }.
 */
export async function ouvrirProfil({ onFerme } = {}) {
  const [mod] = await Promise.all([import('../perso-ecran.js'), loadCss('jeux')]);
  const gc = gameColors(META.id, META.colors);
  const ecran = h('div', { class: 'screen game-screen', style: { '--g1': gc[0], '--g2': gc[1] } });
  const voile = h('div', { class: 'pe-voile', role: 'dialog', 'aria-modal': 'true', 'aria-label': META.name }, ecran);
  let nettoyage = null;
  let ouvert = true;
  const touche = (e) => { if (e.key === 'Escape' && !document.querySelector('.modal-overlay')) fermer(); };
  function fermer() {
    if (!ouvert) return;
    ouvert = false;
    document.removeEventListener('keydown', touche);
    try { if (nettoyage) nettoyage(); } catch (e) { console.error(e); }
    voile.remove();
    document.documentElement.classList.remove('pe-lock');
    if (onFerme) onFerme();
  }
  // Ce que l'écran attend d'un écran d'appli (js/app.js, openScreen) : rien d'autre qu'un point de sortie.
  const ctx = { root: ecran, meta: META, opts: {}, exit: fermer, setGuard() {}, setBack() {}, saveState() {} };
  document.body.append(voile);
  document.documentElement.classList.add('pe-lock');
  document.addEventListener('keydown', touche);
  try { nettoyage = mod.start(ctx) || null; } catch (e) { console.error(e); fermer(); throw e; }
  return { fermer, ouvert: () => ouvert };
}
