// Worker Cloudflare : fabrique des identifiants TURN à durée courte pour Ambiance (https://ambiance.cheff.ch).
//
// Pourquoi un Worker : le site est statique (GitHub Pages), la clé TURN ne peut pas être écrite dans la page. Ce petit
// programme garde la clé chez Cloudflare (secrets), demande à Cloudflare des identifiants valables 24 h et les donne à
// l'appli, qui les passe à PeerJS (js/online/turn.js). Mode d'emploi : docs/turn/LISEZMOI.md.
//
// Réglages (Cloudflare → ton Worker → Settings → Variables and Secrets) :
//   TURN_KEY_ID         (texte)   identifiant de la clé TURN
//   TURN_KEY_API_TOKEN  (secret)  jeton de la clé TURN (affiché une seule fois à sa création)
//   ORIGINES            (texte, facultatif) sites autorisés, séparés par des virgules ; par défaut https://ambiance.cheff.ch
//
// Ce fichier est aussi testé hors de Cloudflare (tests/unit/turn-worker.test.mjs) : le 3e paramètre de `fetch` (`ctx`, rempli par
// Cloudflare) peut porter `ctx.essai` = { fetchFn, maintenant, oublier } ; chez Cloudflare il n'existe pas et rien ne change.
// Un seul export (`default`) : c'est ce que Cloudflare attend d'un Worker.

const API = 'https://rtc.live.cloudflare.com/v1/turn/keys';
const TTL = 86400;                    // durée des identifiants chez Cloudflare (s)
const GARDE = 30 * 60 * 1000;         // ms pendant lesquelles ce Worker réutilise les mêmes identifiants (moins d'appels à Cloudflare)
const ORIGINES = ['https://ambiance.cheff.ch'];

let memoire = null;                   // { cree, ice } : gardé tant que ce Worker reste en mémoire

const json = (corps, statut, entetes) => new Response(JSON.stringify(corps), {
  status: statut,
  headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...entetes },
});

/** Cloudflare répond une liste (`generate-ice-servers`) ou un objet (`generate`) : on rend toujours une liste. */
function normaliser(data) {
  let l = data && data.iceServers;
  if (l && !Array.isArray(l)) l = [l];
  if (!Array.isArray(l)) return [];
  return l
    .filter((e) => e && typeof e === 'object' && e.urls)
    .map((e) => {
      const urls = (Array.isArray(e.urls) ? e.urls : [e.urls]).filter((u) => typeof u === 'string' && !/:53(\?|$)/.test(u)); // port 53 : refusé par les navigateurs
      return { ...e, urls };
    })
    .filter((e) => e.urls.length);
}

/** Demande des identifiants à Cloudflare. Essaie la route récente puis l'ancienne ; lève une erreur sans jamais citer la clé. */
async function fabriquer(env, fetchFn) {
  let derniere = 0;
  for (const route of ['generate-ice-servers', 'generate']) {
    const r = await fetchFn(`${API}/${encodeURIComponent(env.TURN_KEY_ID)}/credentials/${route}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TTL }),
    });
    derniere = r.status;
    if (r.ok) {
      const ice = normaliser(await r.json());
      if (ice.length) return ice;
    }
    if (r.status === 401 || r.status === 403) break; // clé ou jeton refusé : l'autre route n'y changera rien
  }
  throw Object.assign(new Error('Cloudflare a répondu ' + derniere), { statut: derniere });
}

async function repondre(request, env, { maintenant = () => Date.now(), fetchFn = (...a) => fetch(...a) } = {}) {
  const permises = (env.ORIGINES ? String(env.ORIGINES).split(',') : ORIGINES).map((o) => o.trim()).filter(Boolean);
  const origine = request.headers.get('Origin') || '';
  if (!permises.includes(origine)) return json({ erreur: 'origine refusée' }, 403, {});
  const cors = { 'Access-Control-Allow-Origin': origine, 'Vary': 'Origin' };

  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...cors, 'Access-Control-Allow-Methods': 'GET', 'Access-Control-Max-Age': '86400' } });
  if (request.method !== 'GET') return json({ erreur: 'méthode refusée' }, 405, { ...cors, Allow: 'GET, OPTIONS' });
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json({ erreur: 'Worker mal réglé : TURN_KEY_ID ou TURN_KEY_API_TOKEN manque' }, 500, cors);

  const t = maintenant();
  try {
    if (!memoire || t - memoire.cree > GARDE) memoire = { cree: t, ice: await fabriquer(env, fetchFn) };
  } catch (e) {
    console.error('TURN : ' + (e && e.message)); // visible seulement dans les journaux du Worker
    // Cloudflare ne répond pas : si on a encore des identifiants valables (il en reste plus de 2 h), on les redonne.
    if (!memoire || t - memoire.cree > (TTL - 7200) * 1000) return json({ erreur: 'Cloudflare n\'a pas donné d\'identifiants' }, 502, cors);
  }
  const ttl = Math.max(0, Math.floor(TTL - (t - memoire.cree) / 1000)); // durée qui reste (s) : l'appli en garde la moitié
  return json({ iceServers: memoire.ice, ttl }, 200, cors);
}

export default {
  fetch(request, env, ctx) {
    const essai = ctx && ctx.essai; // tests seulement
    if (essai && essai.oublier) memoire = null;
    return repondre(request, env, essai || {});
  },
};
