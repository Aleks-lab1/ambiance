// Jeu du radeau : diagnostic de la télé (SPEC.md §44), seulement avec ?tv=1&debug=1 dans l'adresse.
// En gros, pour une photo de l'écran : images/s, résolution de rendu, mode (normal ou allégé), navigateur et sa version,
// WebGL 2 (et la carte graphique), plus les crans du régulateur télé, la taille de l'écran et la mémoire.
// Affiché aussi quand l'écran ne sait pas afficher la 3D (on voit alors pourquoi).
import { h, setText } from '../ui.js';

/** Navigateur et version, lus dans son identifiant (« Chrome 120.0.6099.230 · Android 12 · WebView »). */
export function navigateur() {
  const ua = navigator.userAgent || '';
  const noms = [['TV Bro', /TV Bro\/([\d.]+)/], ['Puffin', /Puffin\/([\d.]+)/], ['Edge', /Edg[A-Za-z]*\/([\d.]+)/], ['Opera', /OPR\/([\d.]+)/],
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/], ['Firefox', /Firefox\/([\d.]+)/], ['Chrome', /Chrome\/([\d.]+)/], ['Safari', /Version\/([\d.]+).*Safari/]];
  const trouve = noms.find(([, re]) => re.test(ua));
  const parts = [trouve ? `${trouve[0]} ${ua.match(trouve[1])[1]}` : 'inconnu'];
  const android = ua.match(/Android ([\d.]+)/);
  if (android) parts.push(`Android ${android[1]}`);
  if (/; wv\)/.test(ua)) parts.push('WebView');
  return parts.join(' · ');
}

/** WebGL 2 : disponible ? et la carte graphique (si le navigateur la donne). */
export function webgl2() {
  try {
    const cv = document.createElement('canvas'), gl = cv.getContext('webgl2');
    if (!gl) return { ok: false, carte: '' };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const carte = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    const perdre = gl.getExtension('WEBGL_lose_context');
    if (perdre) perdre.loseContext(); // on rend la place tout de suite (la télé n'a pas beaucoup de mémoire graphique)
    return { ok: true, carte };
  } catch { return { ok: false, carte: '' }; }
}

/**
 * Le panneau, en bas à gauche (dans la zone de sécurité). lire() → réglages actuels du rendu (qualite() du moteur) ou null
 * (moteur pas encore prêt) ; relu deux fois par seconde. autres() → une ligne de plus (délai aller-retour de chaque
 * téléphone-manette, SPEC.md §45), ou ''.
 */
export function creerDiagnostic(zone, lire = () => null, autres = () => '') {
  const gl = webgl2();
  const fps = h('b', null, '…'), resolution = h('span'), mode = h('span'), regl = h('span'), dessin = h('span'), ecran = h('span'), memoire = h('span'), plus = h('div');
  const el = h('div', { class: 'r3d-diag', 'aria-hidden': 'true' },
    h('div', null, fps, h('span', null, ' images/s')),
    h('div', null, 'Résolution de rendu : ', resolution),
    h('div', null, 'Mode : ', mode),
    h('div', null, regl),
    h('div', null, dessin),
    h('div', null, 'Navigateur : ', navigateur()),
    h('div', null, `WebGL 2 : ${gl.ok ? 'oui' : 'non'}${gl.carte ? ` (${gl.carte})` : ''} · WebAssembly : ${typeof WebAssembly === 'object' ? 'oui' : 'non'}`),
    h('div', null, ecran, memoire),
    plus,
    h('small', null, navigator.userAgent || ''));
  zone.append(el);
  function maj() {
    const q = lire();
    setText(fps, q && q.fps ? String(Math.round(q.fps)) : '…');
    setText(resolution, q ? `${q.largeur} × ${q.hauteur}` : '…');
    setText(mode, q ? (q.leger ? 'allégé' : 'normal') : '…');
    setText(dessin, q && q.appels != null ? `Dessin : ${q.appels} appels, ${Math.round(q.triangles / 1000)} k triangles, ${q.geometries} formes, ${q.textures} textures` : '');
    setText(regl, q && q.tv ? `Régulateur : ${q.tv.hauteur}p visé, distance ${Math.round(q.tv.distance * 100)} %, ${q.tv.cadence} images/s visées` : '');
    setText(ecran, `Écran : ${innerWidth} × ${innerHeight} (× ${(window.devicePixelRatio || 1).toFixed(2).replace(/\.?0+$/, '')})`);
    const m = performance.memory; // Chrome seulement
    setText(memoire, m ? ` · Mémoire JavaScript : ${Math.round(m.usedJSHeapSize / 1048576)} Mo` : '');
    const p = autres() || '';
    setText(plus, p); plus.hidden = !p;
  }
  maj();
  const minuteur = setInterval(maj, 500);
  return { el, maj, liberer() { clearInterval(minuteur); el.remove(); } };
}
