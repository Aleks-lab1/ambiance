// Mise à jour de l'appli pendant qu'elle tourne (service worker, sw.js). Au démarrage, c'est index.html qui s'en occupe.
// Dans un salon, tous les téléphones doivent avoir la même version que l'hôte : un parcours ou une règle que l'un ne connaît pas, et les
// écrans ne montrent plus la même chose (1er janvier 2027 : « ils ont une autre map »). Voir `hello` / `welcome` dans online/room.js.
import { h, toast } from './ui.js';
import { VERSION } from './version.js';

export { VERSION };

const CACHE = /^ambiance-[0-9a-z]+$/;

/**
 * Cherche une nouvelle version → 'prete' (déjà installée : il suffit de recharger la page), 'enroute' (elle se télécharge ; l'événement
 * « maj-prete » du document suivra, voir app.js) ou '' (rien de nouveau, ou pas de service worker).
 */
export async function chercherMaj() {
  try {
    if (!navigator.serviceWorker || !navigator.serviceWorker.controller || !window.caches) return '';
    const l = (await caches.keys()).filter((k) => CACHE.test(k));
    if (l.length && l.indexOf('ambiance-' + VERSION) < 0) return 'prete'; // mise à jour faite pendant que cette page était ouverte
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) return '';
    await reg.update();
    if (reg.waiting) reg.waiting.postMessage('skipWaiting');
    return reg.installing || reg.waiting ? 'enroute' : '';
  } catch (e) { return ''; }
}

/** Recharge la page avec la nouvelle version (au plus une fois par minute : jamais en boucle). Faux si refusé. */
export function rechargerMaj() {
  try {
    if (Date.now() - Number(sessionStorage.getItem('ambiance:maj-t') || 0) < 60000) return false;
    sessionStorage.setItem('ambiance:maj-t', String(Date.now()));
  } catch (e) { return false; }
  location.reload();
  return true;
}

let propose = false;
/** Message « Nouvelle version prête » avec son bouton : la personne choisit son moment (partie en cours, hôte). */
export function proposerMaj() {
  if (propose) return;
  propose = true;
  setTimeout(() => { propose = false; }, 60000);
  const t = toast(h('span', null, '✨ Nouvelle version prête ', h('button', { class: 'btn btn-sm btn-primary', onclick: () => location.reload() }, 'Recharger')), 60000);
  t.style.pointerEvents = 'auto';
}
