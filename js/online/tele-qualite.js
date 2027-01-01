// Réglage automatique de l'écran télé pendant les jeux en temps réel : image nette d'abord, fluide ensuite.
// La télé mesure ses images par seconde ; si elle peine, elle coupe les effets (`html.lite`), puis baisse la netteté cran par cran
// (jamais sous 720 lignes), et remonte dès que c'est fluide. Branché une seule fois, par `createTvUi` (tv.js), pour tout jeu
// qui a `frame`. Les dessins demandent leur résolution à `ratioDessin(lite)` : hors télé, elle rend exactement la règle d'avant.
// Rien ne se règle tout seul sous `navigator.webdriver` (navigateur de test sans carte graphique), sauf si la page pose
// `window.__teleEssai = { bas, haut, fenetreMs, chauffe, … }` (voir SEUILS).

/** Chiffres à retoucher après de vrais essais. `bas` / `haut` : images/s ; durées en ms ; `lentes` / `fluides` : fenêtres de suite. */
export const SEUILS = { bas: 42, haut: 48, fenetreMs: 1000, chauffe: 2000, pause: 1000, lentes: 2, fluides: 8, essai: 10000, gain: 1.15, trou: 2500 };
/** Du plus beau au plus léger. `lignes` : hauteur de l'image dessinée (Infinity = tous les pixels de l'écran, au plus 2×). */
export const CRANS = [
  { effets: true, lignes: Infinity }, { effets: false, lignes: Infinity },
  { effets: false, lignes: 1080 }, { effets: false, lignes: 900 }, { effets: false, lignes: 720 },
];
const CRAN_TELE = 2; // télé reconnue (déjà en mode allégé) : 1080 lignes, sans effets

/** Pixels du dessin par pixel CSS : dessiner plus fin que l'écran ne sert à rien, d'où le plafond `dpr`. */
export function ratioDe(cran, hauteur, dpr) {
  return Math.min(2, dpr || 1, CRANS[cran].lignes / Math.max(1, hauteur));
}

/**
 * Logique seule (testée sans navigateur). `image(maintenant, visible)` à chaque image → vrai si le cran vient de changer.
 * `ratio(cran)` : résolution d'un cran sur cet écran (deux crans identiques n'en font qu'un). `plafond` : cran le plus beau permis.
 */
export function creerRegulateur({ depart = 0, plafond = 0, ratio = (c) => CRANS.length - c, seuils = {}, fige = false } = {}) {
  const o = { ...SEUILS, ...seuils };
  let cran = Math.max(depart, plafond), haut = plafond, attente = 0, debut = 0, n = 0, dernier = 0, fps = 0;
  let lentes = 0, fluides = 0, monteA = -1e9, avant = 0;
  const pareil = (a, b) => CRANS[a].effets === CRANS[b].effets && Math.abs(ratio(a) - ratio(b)) < 0.01;
  function voisin(sens) {
    let c = cran + sens;
    while (c >= haut && c < CRANS.length && pareil(c, cran)) c += sens;
    return c >= haut && c < CRANS.length ? c : -1;
  }
  function passer(c, t) { cran = c; attente = t + o.pause; debut = 0; lentes = 0; fluides = 0; return true; }
  function image(t, visible = true) {
    if (!visible || (dernier && t - dernier > o.trou) || !dernier) { dernier = t; attente = t + o.chauffe; debut = 0; lentes = 0; fluides = 0; return false; }
    dernier = t;
    if (t < attente) return false;
    if (!debut) { debut = t; n = 0; return false; }
    n++;
    if (t - debut < o.fenetreMs) return false;
    fps = (n * 1000) / (t - debut); debut = t; n = 0;
    lentes = fps < o.bas ? lentes + 1 : 0;
    fluides = fps >= o.haut ? fluides + 1 : 0;
    if (fige) return false;
    if (lentes >= o.lentes) {
      const c = voisin(1);
      if (c >= 0) {
        if (t - monteA < o.essai) haut = c; // on venait de remonter : trop beau pour cette télé, on n'y revient plus
        if (!avant) avant = fps;
        return passer(c, t);
      }
      // Tout en bas et toujours lent. Si baisser n'a rien apporté, le dessin n'est pas en cause (écran limité à 30 images/s,
      // calcul du jeu…) : autant garder une image nette.
      const net = Math.max(haut, CRAN_TELE);
      if (fps < avant * o.gain && net < cran && !pareil(net, cran)) { fige = true; return passer(net, t); }
      return false;
    }
    if (fluides >= o.fluides) {
      const c = voisin(-1);
      avant = 0;
      if (c < 0) { fluides = 0; return false; }
      monteA = t;
      return passer(c, t);
    }
    return false;
  }
  return { image, get cran() { return cran; }, get fps() { return fps; }, get fige() { return fige; }, get plafond() { return haut; } };
}

// ---------- Dans la page ----------
let actif = null;   // { reg, ratio } pendant un jeu en temps réel à la télé
let memoire = null; // { cran, fige } trouvé à la partie précédente : on ne recommence pas à ramer à chaque partie

/** Résolution d'un dessin : celle du réglage télé s'il tourne, sinon 2× au plus, et 1× en mode allégé. */
export function ratioDessin(lite) {
  return actif ? actif.ratio : lite ? 1 : Math.min(2, window.devicePixelRatio || 1);
}

/** Démarre le réglage ; `{ etat(), destroy() }`. À appeler AVANT de monter l'écran du jeu (ses dessins lisent la résolution). */
export function reglerTele() {
  const html = document.documentElement;
  const reconnue = html.classList.contains('lite');   // télé reconnue par index.html, ou appareil faible
  const essai = window.__teleEssai;
  const mesure = !navigator.webdriver || !!essai;
  const plafond = reconnue ? CRAN_TELE : 0;
  const ratio = (c) => ratioDe(c, window.innerHeight, window.devicePixelRatio);
  const reg = creerRegulateur({ depart: memoire ? memoire.cran : plafond, fige: !!memoire && memoire.fige, plafond, ratio, seuils: essai && typeof essai === 'object' ? essai : {} });
  const moi = { reg, ratio: 1 };
  let raf = 0, vues = 0, t0 = performance.now(), ips = 0;
  function appliquer() {
    moi.ratio = ratio(reg.cran);
    if (!reconnue) html.classList.toggle('lite', !CRANS[reg.cran].effets);
  }
  function boucle() {
    raf = requestAnimationFrame(boucle);
    const t = performance.now();
    vues++;
    if (t - t0 >= 1000) { ips = (vues * 1000) / (t - t0); vues = 0; t0 = t; }
    if (mesure && reg.image(t, document.visibilityState === 'visible')) { memoire = { cran: reg.cran, fige: reg.fige }; appliquer(); }
  }
  actif = moi;
  appliquer();
  window.addEventListener('resize', appliquer);
  raf = requestAnimationFrame(boucle);
  return {
    etat: () => ({
      ips: Math.round(ips), cran: reg.cran, effets: CRANS[reg.cran].effets, fige: reg.fige,
      largeur: Math.round(window.innerWidth * moi.ratio), hauteur: Math.round(window.innerHeight * moi.ratio),
      ecran: `${window.innerWidth} × ${window.innerHeight}`, dpr: window.devicePixelRatio || 1,
    }),
    destroy() {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', appliquer);
      if (!reconnue) html.classList.remove('lite');
      if (actif === moi) actif = null;
    },
  };
}

/** Images affichées par seconde pendant `ms`. */
function compterImages(ms) {
  return new Promise((ok) => {
    let n = 0, t0 = 0;
    const pas = (t) => { if (!t0) t0 = t; else n++; if (t - t0 < ms) requestAnimationFrame(pas); else ok(Math.round((n * 1000) / (t - t0))); };
    requestAnimationFrame(pas);
  });
}
let faits = null; // résultats des essais : une fois par visite
/**
 * La télé rame et aucune image n'arrive du téléphone : chercher pourquoi, en vrai, pendant la partie (6 s). On coupe une chose à la fois
 * et on regarde si c'est plus fluide. Ce qui aide nettement est gardé : l'autre façon de dessiner (`basculer`), et l'anti-veille en vidéo
 * coupée si le verrou d'écran suffit (`verrou()`). `figer(oui)` : le jeu cesse son dessin, l'image reste ; `continuer()` : encore d'actualité ?
 */
export async function essaisTele({ continuer, figer, ceder, verrou, basculer = null }, ms = 1200) {
  if (faits || (navigator.webdriver && !window.__teleEssai)) return;
  const r = faits = {}, pause = () => new Promise((ok) => setTimeout(ok, 400));
  const essai = async (cle, mettre, oter) => {
    if (!continuer()) return;
    await mettre(); await pause();
    const n = await compterImages(ms);
    if (!continuer()) { await oter(); return; }
    r[cle] = n;
    if (await oter(n) !== 'garde') await pause();
  };
  r.base = await compterImages(ms);
  await essai('fige', () => figer(true), () => figer(false));
  const mieux = (n) => n > r.base * 1.25 && n > r.base + 3;
  await essai('veille', () => ceder(true), (n) => { if (n && mieux(n) && verrou()) { r.sansVeille = true; return 'garde'; } ceder(false); return ''; });
  if (basculer) await essai('autre', basculer, (n) => { if (n && mieux(n)) { r.change = true; return 'garde'; } basculer(); return ''; });
}
/** L'anti-veille en vidéo ralentit cette télé, et le verrou d'écran suffit. */
export const veilleInutile = () => !!(faits && faits.sansVeille);
/** Les essais en une ligne, pour le diagnostic. */
export function texteEssais() {
  if (!faits || !faits.base) return '';
  const f = faits, out = [`${f.base} images/s`];
  if (f.fige) out.push(`${f.fige} sans dessiner le jeu`);
  if (f.veille) out.push(`${f.veille} sans anti-veille${f.sansVeille ? ' (gardé)' : ''}`);
  if (f.autre) out.push(`${f.autre} avec l'autre dessin${f.change ? ' (gardé)' : ''}`);
  return `Essais : ${out.join(', ')}`;
}

/** Ce que dit le diagnostic, en une phrase. `tel` : [{ nom, mode: 'direct' | 'relais', ms }]. */
export function verdict(ips, tel = []) {
  if (ips && ips < 40) return 'La télé peine à dessiner le jeu.';
  const lents = tel.filter((p) => p.mode === 'relais' || p.ms >= 200).map((p) => p.nom);
  if (lents.length) return `Liaison lente : ${lents.join(', ')}.`;
  return ips ? 'Tout va bien.' : 'Mesure en cours…';
}

// ---------- Avancée du jeu ----------
/**
 * Fait avancer le jeu du vrai temps écoulé, par tranches de 0,05 s au plus (ce que chaque jeu accepte), pour qu'il garde sa vitesse
 * quand l'affichage saccade. Au plus 0,25 s par image, et on s'arrête si le calcul lui-même prend trop de temps (sinon il s'enliserait).
 * Un trou de plus d'une seconde = page cachée ou endormie : une pause, pas du temps à rattraper. `avancer(dt)` → vrai s'il s'est passé
 * quelque chose, `null` pour s'arrêter.
 */
export function rattraper(ecoule, avancer, horloge = () => performance.now()) {
  let reste = ecoule > 1 ? 0.05 : Math.min(0.25, Math.max(0, ecoule)), change = false;
  const debut = horloge();
  do {
    const dt = Math.min(0.05, reste), r = avancer(dt);
    if (r === null) break;
    if (r) change = true;
    reste -= dt;
  } while (reste > 1e-4 && horloge() - debut < 40);
  return change;
}
