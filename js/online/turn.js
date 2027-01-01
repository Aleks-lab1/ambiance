// Serveur TURN : le secours des liaisons directes (téléphone à téléphone) qui échouent en 4G / 5G.
//
// Sans TURN, un téléphone derrière un réseau mobile « strict » ne peut pas s'ouvrir en direct : il retombe sur le relais
// (serveur public, un peu plus de retard dans les jeux en temps réel). Avec TURN, la liaison reste une vraie liaison
// WebRTC (canal rapide, flux à 20 images/s), seulement acheminée par un serveur de Cloudflare.
//
// Les identifiants TURN sont à durée courte et ne peuvent pas être écrits dans la page (le site est statique) : un
// petit Worker de Cloudflare les fabriquer à la demande (`docs/turn/worker.js`, mode d'emploi `docs/turn/LISEZMOI.md`).
// `CONFIG.turnUrl` = son adresse. **Vide = rien ne change** (liste de serveurs STUN d'avant, aucune requête).
//
// Règle d'or (« PeerJS ne fait jamais attendre ») : on ne bloque jamais l'entrée dans un salon. La demande se fait en fond
// (2,5 s au plus) ; tant que la réponse n'est pas là, ou si elle échoue, on garde les serveurs STUN. PeerJS relit sa liste
// de serveurs à chaque nouvelle connexion (`peerOptions()` de room.js la donne par un getter) : une réponse tardive sert
// aux connexions suivantes.
import { CONFIG } from '../config.js';

export const TURN = {
  delai: 2500,              // ms laissées à la demande d'identifiants
  cache: 6 * 3600 * 1000,   // validité maximale gardée dans le téléphone (les identifiants durent 24 h chez Cloudflare)
  pause: 60 * 1000,         // après un échec, on ne redemande pas avant
  renouveler: 10 * 60 * 1000, // il reste moins que ça : on redemande en fond
  cle: 'ambiance:turn',     // clé du cache (localStorage)
  max: { entrees: 6, urls: 6, texte: 512 },
};

const URL_OK = /^(turns?|stun):[^\s]{1,190}$/i;
const URL_TURN = /^turns?:/i;
// Le port 53 est refusé par les navigateurs (Firefox attend alors longtemps avant d'abandonner) : on ne le garde pas.
const PORT_53 = /:53(\?|$)/;

/**
 * Remet au propre ce que répond le Worker : `{ iceServers: [...] }` ou `{ iceServers: {...} }` (les deux formes de
 * Cloudflare). Seulement des adresses `turn:` / `turns:` / `stun:` (jamais `http:`…), des identifiants en texte, au plus
 * quelques entrées. Une adresse TURN sans identifiant est retirée. Ne plante jamais ; `[]` si rien n'est utilisable.
 */
export function nettoyerIce(data) {
  let liste = data && typeof data === 'object' ? data.iceServers : null;
  if (liste && !Array.isArray(liste)) liste = [liste];
  if (!Array.isArray(liste)) return [];
  const { entrees, urls: maxUrls, texte } = TURN.max;
  const sortie = [];
  for (const e of liste) {
    if (sortie.length >= entrees) break;
    if (!e || typeof e !== 'object') continue;
    const brut = typeof e.urls === 'string' ? [e.urls] : Array.isArray(e.urls) ? e.urls : [];
    const user = typeof e.username === 'string' && e.username.length <= texte ? e.username : '';
    const cred = typeof e.credential === 'string' && e.credential.length <= texte ? e.credential : '';
    const urls = [];
    for (const u of brut) {
      if (urls.length >= maxUrls) break;
      if (typeof u !== 'string' || !URL_OK.test(u) || PORT_53.test(u)) continue;
      if (URL_TURN.test(u) && !(user && cred)) continue;
      urls.push(u);
    }
    if (!urls.length) continue;
    sortie.push(urls.some((u) => URL_TURN.test(u)) ? { urls, username: user, credential: cred } : { urls });
  }
  return sortie;
}

/** Y a-t-il au moins un serveur TURN dans la liste ? */
export const aTurn = (ice) => Array.isArray(ice) && ice.some((e) => e && e.urls && [].concat(e.urls).some((u) => URL_TURN.test(u)));

/**
 * Gestionnaire d'identifiants. Tout vient de l'extérieur pour pouvoir être testé sans réseau :
 * `url()` (adresse du Worker, vide = désactivé), `base()` (serveurs STUN), `fetchFn`, `maintenant`, `stockage`.
 * → { liste(), charger(), etat() }
 */
export function creerTurn({ url, base, fetchFn, maintenant = () => Date.now(), stockage = null, reglages = TURN } = {}) {
  let ice = [];            // serveurs reçus (nettoyés)
  let jusqu = 0;           // date de fin de validité de `ice`
  let enCours = null;      // demande en route
  let pauseJusqu = 0;      // pas de nouvelle demande avant
  let lu = false;          // cache déjà relu ?
  const st = { requetes: 0, echecs: 0, cache: 0 };

  function lireCache() {
    if (lu) return; lu = true;
    try {
      const o = JSON.parse(stockage && stockage.getItem(reglages.cle));
      if (o && o.url === url() && o.jusqu > maintenant()) {
        const l = nettoyerIce({ iceServers: o.ice });
        if (aTurn(l)) { ice = l; jusqu = o.jusqu; st.cache++; }
      }
    } catch { /* cache absent ou abîmé : on redemande */ }
  }
  const valide = () => ice.length > 0 && jusqu > maintenant();

  async function demander(adresse) {
    st.requetes++;
    const ctl = typeof AbortController === 'function' ? new AbortController() : null;
    let t = null;
    const limite = new Promise((_, non) => { t = setTimeout(() => { try { if (ctl) ctl.abort(); } catch { /* */ } non(new Error('delai')); }, reglages.delai); });
    try {
      const r = await Promise.race([
        fetchFn(adresse, { method: 'GET', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', ...(ctl ? { signal: ctl.signal } : {}) }),
        limite,
      ]);
      if (!r || !r.ok) throw new Error('http ' + (r && r.status));
      const data = await Promise.race([r.json(), limite]);
      const l = nettoyerIce(data);
      if (!aTurn(l)) throw new Error('vide');
      const ttl = Number(data && data.ttl);
      const duree = Math.max(60000, Math.min(reglages.cache, Number.isFinite(ttl) && ttl > 0 ? ttl * 500 : reglages.cache)); // au plus la moitié de la durée annoncée
      ice = l; jusqu = maintenant() + duree;
      try { if (stockage) stockage.setItem(reglages.cle, JSON.stringify({ url: adresse, jusqu, ice: l })); } catch { /* stockage plein ou interdit */ }
      return ice;
    } catch (e) {
      st.echecs++;
      pauseJusqu = maintenant() + reglages.pause;
      return valide() ? ice : []; // un renouvellement raté garde les anciens identifiants tant qu'ils valent
    } finally { clearTimeout(t); }
  }

  /**
   * Va chercher les identifiants si besoin (cache, pause après échec, une seule demande à la fois). Ne plante jamais.
   * `renouveler` : refaire la demande même si le cache vaut encore (identifiants bientôt périmés).
   */
  function charger(renouveler = false) {
    const adresse = url();
    if (!adresse) return Promise.resolve([]);
    lireCache();
    if (valide() && !renouveler) return Promise.resolve(ice);
    if (enCours) return enCours;
    if (maintenant() < pauseJusqu) return Promise.resolve(valide() ? ice : []);
    enCours = demander(adresse).finally(() => { enCours = null; });
    return enCours;
  }

  /** Liste donnée à PeerJS : les STUN d'avant + les TURN si on les a. Redemande en fond quand ils ont expiré. */
  function liste() {
    const b = base();
    if (!url()) return b;
    lireCache();
    if (!valide()) { charger(); return b; }
    if (jusqu - maintenant() < reglages.renouveler) charger(true); // bientôt périmés : on prépare les suivants
    return b.concat(ice);
  }

  return { liste, charger, etat: () => ({ ...st, valide: valide(), n: ice.length, jusqu }) };
}

// ── Instance de l'appli ────────────────────────────────────────────────────────────────────────────────────────────
// __turnUrl : tests seulement. Une chaîne (même vide = TURN coupé) l'emporte sur CONFIG ; absent ou null = l'adresse de CONFIG.
const adresseTurn = () => (typeof window !== 'undefined' && typeof window.__turnUrl === 'string' ? window.__turnUrl : CONFIG.turnUrl) || '';
let defaut = null;
function instance() {
  if (!defaut) {
    let stockage = null;
    try { stockage = localStorage; } catch { /* */ }
    defaut = creerTurn({ url: adresseTurn, base: () => CONFIG.iceServers, fetchFn: (u, o) => fetch(u, o), stockage });
  }
  return defaut;
}
/** Serveurs STUN (+ TURN) pour PeerJS, relus à chaque nouvelle connexion. Sans `turnUrl` : la liste de `CONFIG` telle quelle. */
export const serveursIce = () => instance().liste();
/** Lance la demande d'identifiants en fond (idempotent) : à appeler dès l'entrée dans l'écran Online / TV Mode. */
export function turnWarm() { instance().charger(); }
export const etatTurn = () => instance().etat();

/**
 * Par où passe vraiment une liaison WebRTC : `'turn'` (acheminée par un serveur TURN), `'direct'` (téléphone à téléphone,
 * ou via les STUN) ou `''` (on ne sait pas). Lit les statistiques de la paire de candidats retenue.
 */
export function cheminDeStats(stats) {
  const cand = new Map(); const paires = []; let choisie = null;
  stats.forEach((r) => {
    if (!r) return;
    if (r.type === 'transport' && r.selectedCandidatePairId) choisie = r.selectedCandidatePairId;
    else if (r.type === 'local-candidate' || r.type === 'remote-candidate') cand.set(r.id, r);
    else if (r.type === 'candidate-pair') paires.push(r);
  });
  const p = paires.find((x) => x.id === choisie) || paires.find((x) => x.selected) || paires.find((x) => x.nominated && x.state === 'succeeded');
  if (!p) return '';
  const l = cand.get(p.localCandidateId), d = cand.get(p.remoteCandidateId);
  return (l && l.candidateType === 'relay') || (d && d.candidateType === 'relay') ? 'turn' : 'direct';
}
/** Par où passe une liaison, en clair, pour le diagnostic de la télé. */
export async function cheminEnClair(conn) {
  if (!conn) return '';
  if (conn.relay) return 'par un serveur relais';
  const c = await cheminReel(conn);
  return c === 'turn' ? 'par Internet' : c ? 'directe' : '';
}
export async function cheminReel(conn) {
  try {
    const pc = conn && conn.peerConnection;
    return pc && pc.getStats ? cheminDeStats(await pc.getStats()) : '';
  } catch { return ''; }
}
