// Feuilles de style chargées à la demande. L'accueil n'a besoin que de css/style.css (thèmes, boutons, accueil,
// fenêtres) : c'est la seule qui bloque le premier affichage. Les autres arrivent ensuite :
//   jeux   : css/jeux.css   (écran Local, salon en ligne, écrans des jeux, podium), chargée juste après l'accueil ;
//   tele   : css/tele.css   (écran télé du TV Mode), chargée à l'ouverture d'Online / TV Mode et par createTvUi ;
//   radeau : css/radeau.css (jeu du radeau en 3D, manette-téléphone), chargée à l'ouverture de ces pages.
// Elles sont toujours rangées dans le même ordre après style.css (jeux, tele, radeau), quel que soit l'ordre
// d'ouverture des écrans : la cascade reste celle de l'ancienne feuille unique.
const PARTS = ['jeux', 'tele', 'radeau'];
const loading = new Map();

/** Charge une ou plusieurs parties (« jeux », « tele », « radeau ») ; la promesse se résout quand elles sont prêtes. */
export function loadCss(...names) {
  return Promise.all(names.map(one));
}

function one(name) {
  let p = loading.get(name);
  if (p) return p;
  const k = PARTS.indexOf(name);
  if (k < 0) throw new Error('Feuille inconnue : ' + name);
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = `css/${name}.css`;
  link.dataset.part = name;
  // Échec (hors ligne sans cache) : on affiche quand même l'écran plutôt que de rester bloqué.
  p = new Promise((res) => { link.onload = res; link.onerror = res; });
  const parts = [...document.querySelectorAll('link[data-part]')];
  const next = parts.find((l) => PARTS.indexOf(l.dataset.part) > k);
  if (next) next.before(link);
  else {
    const prev = parts[parts.length - 1] || document.querySelector('link[rel="stylesheet"][href$="css/style.css"]');
    if (prev) prev.after(link); else document.head.append(link);
  }
  loading.set(name, p);
  return p;
}
