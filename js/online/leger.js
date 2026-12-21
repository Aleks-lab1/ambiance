// Mode allégé automatique des jeux .io (plan jeux .io, lot 3.3 : vieux téléphones et télés lentes).
// `index.html` pose déjà `html.lite` pour les télés et les appareils faibles, `app.js` sous 30 images/s sur l'accueil et le radeau 3D
// aussi ; ici, c'est PENDANT une partie de Slither.io, de La conquête ou de Diep.io : si l'appareil n'arrive pas à suivre, la classe
// `lite` est posée pour le reste de la visite (rien n'est gardé d'une visite à l'autre) et les dessins la lisent à chaque image.
//   const lent = surveillerImages();   // une fois par écran de jeu
//   lent.image();                      // à chaque image, dans la boucle du jeu
//   lent.destroy();
// Rien dans les tests automatiques (`navigator.webdriver` : navigateur sans carte graphique, toujours lent), sauf si la page pose
// `window.__legerEssai = { fps, fenetreMs, chauffe, fenetres }` (seuils d'essai) : c'est ce que fait le test du branchement.

/** Seuils : sous `fps` images/s pendant `fenetres` fenêtres de `fenetreMs` de suite, après `chauffe` ms de mise en route. */
export const SEUIL_IMAGES = { fps: 30, fenetres: 3, fenetreMs: 1000, chauffe: 2000, trou: 2500 };

/**
 * Logique seule (testée sans navigateur) : `image(maintenant, visible)` à chaque image, renvoie `true` UNE SEULE fois, quand la
 * cadence est restée sous le seuil pendant assez de fenêtres de suite. Une fenêtre rapide remet le compte à zéro ; un trou de
 * plus de `trou` ms entre deux images (page cachée, appareil qui dormait) ou une page cachée recommencent la mesure ;
 * les `chauffe` premières ms (chargement, premières compilations) ne comptent pas.
 */
export function creerMesure(opts = {}) {
  const o = { ...SEUIL_IMAGES, ...opts };
  let depart = 0, debut = 0, dernier = 0, n = 0, lentes = 0, fait = false;
  function recommencer() { depart = 0; debut = 0; n = 0; lentes = 0; }
  return {
    image(maintenant, visible = true) {
      if (fait) return false;
      if (!visible || (dernier && maintenant - dernier > o.trou)) { dernier = maintenant; recommencer(); return false; }
      dernier = maintenant;
      if (!depart) { depart = maintenant; return false; }
      if (maintenant - depart < o.chauffe) return false;
      if (!debut) { debut = maintenant; n = 0; return false; }
      n++;
      const ecoule = maintenant - debut;
      if (ecoule < o.fenetreMs) return false;
      const cadence = (n * 1000) / ecoule;
      debut = maintenant; n = 0;
      lentes = cadence < o.fps ? lentes + 1 : 0;
      if (lentes >= o.fenetres) { fait = true; return true; }
      return false;
    },
    get fait() { return fait; },
  };
}

/** Passe tout le site en mode allégé (comme `app.js` et `radeau/jeu.js`) : classe `lite`, puis le thème est réappliqué (particules). */
export function passerEnLeger() {
  const html = document.documentElement;
  if (html.classList.contains('lite')) return;
  html.classList.add('lite');
  import('../themes.js').then((m) => m.applyTheme()).catch(() => {});
}

/** Surveillance d'un écran de jeu : à appeler à chaque image. Ne fait rien si le site est déjà allégé. */
export function surveillerImages() {
  const rien = { image() {}, destroy() {} };
  if (typeof document === 'undefined') return rien;
  const essai = window.__legerEssai;
  if (document.documentElement.classList.contains('lite')) return rien;
  if (navigator.webdriver && !essai) return rien;
  const mesure = creerMesure(essai && typeof essai === 'object' ? essai : {});
  let actif = true;
  return {
    image() {
      if (!actif) return;
      if (mesure.image(performance.now(), document.visibilityState === 'visible')) { actif = false; passerEnLeger(); }
    },
    destroy() { actif = false; },
  };
}
