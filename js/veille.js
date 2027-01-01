// Écran toujours allumé pendant qu'on joue. Une télé qui ne reçoit rien de sa télécommande croit que personne ne la regarde :
// au bout de quelques minutes elle lance sa veille ou s'éteint, alors que tout le monde joue sur son téléphone.
// Deux moyens, ensemble :
//   - le verrou d'écran du navigateur (`navigator.wakeLock`, Chrome 84 et plus) : téléphones et ordinateurs récents ;
//   - sur un écran télé, une VRAIE vidéo muette (assets/veille/), aussi grande que l'écran, en boucle, cachée SOUS la page : les
//     télés ne se mettent pas en veille pendant une vidéo plein écran (guide de LG). Les vieilles (webOS 5 = Chrome 68) n'ont que ça.
// La vidéo reste sous le fond de la page, jamais transparente ni en `display: none` : une télé montre la vidéo sur un plan à
// part (la transparence y ferait un trou noir), et Chrome ne compte pas une vidéo trop petite ou hors de l'écran.

/** Télé reconnue à son navigateur (même liste que dans index.html). */
export const TELE = /SmartTV|SMART-TV|Tizen|Web0S|WebOS|NetCast|HbbTV|BRAVIA|VIDAA|PhilipsTV|Viera|AFT[A-Z]|CrKey|GoogleTV|Android TV|AndroidTV|Roku|; TV\b/i;

const RONDE = 15000; // toutes les 15 s : verrou perdu ou vidéo arrêtée → on relance
let voulu = false;   // un écran de jeu est ouvert (keepAwake)
let tele = false;    // l'écran télé d'une partie est affiché (ecranTele)
let verrou = null, demande = false;
let video = null, vu = -1;
let cedee = false;   // la télé lit une autre vidéo (image du jeu envoyée par le téléphone) : beaucoup de télés n'en lisent qu'une à la fois
let ronde = 0;

const visible = () => document.visibilityState === 'visible';
const besoinVideo = () => !cedee && (tele || (voulu && TELE.test(navigator.userAgent)));

async function majVerrou() {
  if (!('wakeLock' in navigator) || demande) return;
  const oui = voulu || tele;
  if (oui && !verrou && visible()) {
    demande = true;
    try {
      const v = await navigator.wakeLock.request('screen');
      if (!v.released) {
        verrou = v;
        v.addEventListener('release', () => { if (verrou === v) verrou = null; });
      }
    } catch (e) { /* refusé (batterie faible…) : nouvel essai à la prochaine ronde */ }
    demande = false;
    if (!(voulu || tele)) majVerrou(); // plus besoin entre-temps
  } else if (!oui && verrou) {
    const v = verrou;
    verrou = null; // tout de suite : un nouvel écran peut le redemander sans attendre
    v.release().catch(() => {});
  }
}

function source(ext, type) {
  const s = document.createElement('source');
  s.src = new URL('../assets/veille/veille.' + ext, import.meta.url).href;
  s.type = type;
  return s;
}
function lancer() { const p = video.play(); if (p && p.catch) p.catch(() => {}); } // refusée : la ronde ou une touche réessaie

function majVideo() {
  if (!besoinVideo()) {
    if (video) { // rendre vraiment le lecteur de la télé : sans source, pas seulement en pause
      const v = video; video = null;
      v.pause(); v.replaceChildren(); v.removeAttribute('src'); v.load(); v.remove();
    }
    return;
  }
  if (!visible()) return;
  if (!video) {
    vu = -1;
    video = document.createElement('video');
    video.className = 'veille';
    video.muted = true;
    video.loop = true;
    for (const a of ['muted', 'playsinline', 'webkit-playsinline', 'disablepictureinpicture', 'disableremoteplayback']) video.setAttribute(a, '');
    video.setAttribute('aria-hidden', 'true');
    video.tabIndex = -1;
    video.append(source('mp4', 'video/mp4'), source('webm', 'video/webm'));
    document.body.appendChild(video);
  }
  lancer();
}

function surveiller() {
  if (!visible()) return;
  majVerrou();
  if (!video) return;
  // Elle n'avance plus (coupée par la télé, boucle ratée, réseau absent au départ) : on la recharge.
  if (video.currentTime === vu) { vu = -1; video.load(); lancer(); } else { vu = video.currentTime; if (video.paused) lancer(); }
}

function maj() {
  majVerrou();
  majVideo();
  const oui = voulu || tele;
  if (oui && !ronde) ronde = setInterval(surveiller, RONDE);
  else if (!oui && ronde) { clearInterval(ronde); ronde = 0; }
}

/** Un écran de jeu s'ouvre (oui) ou se ferme (non). */
export function keepAwake(oui = true) { voulu = oui; maj(); }
/** L'écran télé d'une partie est affiché, sur une télé ou un ordinateur. */
export function ecranTele(oui) { tele = oui; maj(); }
/** Laisser le lecteur vidéo de la télé à quelqu'un d'autre (oui), ou le reprendre (non). */
export function cederLecteur(oui) { if (cedee === oui) return; cedee = oui; maj(); }
/** Pour le diagnostic de la télé et les tests. */
export function etatVeille() {
  return { verrou: !!verrou, video: !!video && !video.paused && video.readyState > 2, temps: video ? video.currentTime : 0 };
}

if (typeof document !== 'undefined') {
  const reprendre = () => { if ((voulu || tele) && visible()) { majVerrou(); majVideo(); } };
  document.addEventListener('visibilitychange', reprendre);
  // Télé qui refuse de lancer une vidéo toute seule : la première touche ou le premier clic la lance.
  const toucher = () => { if (video && video.paused) lancer(); };
  document.addEventListener('click', toucher, true);
  document.addEventListener('keydown', toucher, true);
}
