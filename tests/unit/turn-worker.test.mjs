// Worker Cloudflare des identifiants TURN (docs/turn/worker.js) : joué hors de Cloudflare, avec un faux Cloudflare.
import assert from 'node:assert/strict';
import worker from '../../docs/turn/worker.js';

let ok = 0;
let aOublier = true;
const t = async (nom, fn) => { aOublier = true; await fn(); ok++; console.log('  ✓ ' + nom); };
// Chaque vérification repart d'un Worker vide ; à l'intérieur d'une vérification, la mémoire du Worker est gardée.
const repondre = (request, env, essai = {}) => { const oublier = aOublier; aOublier = false; return worker.fetch(request, env, { essai: { ...essai, oublier } }); };
const ENV = { TURN_KEY_ID: 'cle-123', TURN_KEY_API_TOKEN: 'jeton-secret-xyz' };
const SITE = 'https://ambiance.cheff.ch';
const req = (methode = 'GET', origine = SITE) => new Request('https://turn.exemple.workers.dev/', { method: methode, headers: origine === null ? {} : { Origin: origine } });
const CF_LISTE = { iceServers: [
  { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
  { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u', credential: 'c' },
] };
const CF_OBJET = { iceServers: { urls: ['stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp'], username: 'u', credential: 'c' } };
function faux(reponses) { // reponses : { 'generate-ice-servers': [statut, corps], 'generate': [...] }
  const f = async (url, opts) => { f.appels.push({ url, opts }); const [s, c] = reponses[url.split('/').pop()] || [404, {}]; return new Response(JSON.stringify(c), { status: s }); };
  f.appels = []; return f;
}
const lire = async (r) => ({ statut: r.status, entetes: r.headers, corps: await r.json().catch(() => null) });

await t('GET depuis le site : les identifiants de Cloudflare (liste), sans port 53, avec la durée qui reste', async () => {
  const f = faux({ 'generate-ice-servers': [200, CF_LISTE] });
  const r = await lire(await repondre(req(), ENV, { fetchFn: f, maintenant: () => 5000 }));
  assert.equal(r.statut, 200);
  assert.equal(r.entetes.get('Access-Control-Allow-Origin'), SITE);
  assert.equal(r.entetes.get('Vary'), 'Origin');
  assert.equal(r.entetes.get('Cache-Control'), 'no-store');
  assert.deepEqual(r.corps.iceServers[0].urls, ['stun:stun.cloudflare.com:3478']);
  assert.deepEqual(r.corps.iceServers[1].urls, ['turn:turn.cloudflare.com:3478?transport=udp', 'turns:turn.cloudflare.com:443?transport=tcp']);
  assert.equal(r.corps.iceServers[1].credential, 'c');
  assert.equal(r.corps.ttl, 86400);
  // L'appel à Cloudflare : bonne adresse, jeton en Bearer, durée demandée.
  assert.equal(f.appels.length, 1);
  assert.equal(f.appels[0].url, 'https://rtc.live.cloudflare.com/v1/turn/keys/cle-123/credentials/generate-ice-servers');
  assert.equal(f.appels[0].opts.method, 'POST');
  assert.equal(f.appels[0].opts.headers.Authorization, 'Bearer jeton-secret-xyz');
  assert.deepEqual(JSON.parse(f.appels[0].opts.body), { ttl: 86400 });
  assert.ok(!JSON.stringify(r.corps).includes('jeton-secret-xyz') && !JSON.stringify(r.corps).includes('cle-123'), 'ni la clé ni le jeton ne sortent');
});

await t('route récente absente : repli sur l\'ancienne route, dont la réponse est un objet (rendu en liste)', async () => {
  const f = faux({ 'generate-ice-servers': [404, {}], generate: [200, CF_OBJET] });
  const r = await lire(await repondre(req(), ENV, { fetchFn: f }));
  assert.equal(r.statut, 200);
  assert.ok(Array.isArray(r.corps.iceServers) && r.corps.iceServers.length === 1);
  assert.equal(r.corps.iceServers[0].username, 'u');
  assert.deepEqual(f.appels.map((a) => a.url.split('/').pop()), ['generate-ice-servers', 'generate']);
});

await t('jeton refusé (401) : pas d\'autre essai, 502 sans rien dévoiler', async () => {
  const f = faux({ 'generate-ice-servers': [401, { errors: ['jeton-secret-xyz invalide'] }] });
  const r = await lire(await repondre(req(), ENV, { fetchFn: f }));
  assert.equal(r.statut, 502);
  assert.equal(f.appels.length, 1);
  assert.ok(!JSON.stringify(r.corps).includes('jeton-secret-xyz'));
  assert.equal(r.entetes.get('Access-Control-Allow-Origin'), SITE, 'l\'appli peut lire l\'erreur et se replier sur les STUN');
});

await t('les mêmes identifiants servent 30 min, puis on en redemande', async () => {
  const f = faux({ 'generate-ice-servers': [200, CF_LISTE] });
  let h = 1_000_000;
  const o = { fetchFn: f, maintenant: () => h };
  await repondre(req(), ENV, o);
  h += 29 * 60 * 1000;
  const r2 = await lire(await repondre(req(), ENV, o));
  assert.equal(f.appels.length, 1);
  assert.equal(r2.corps.ttl, 86400 - 29 * 60, 'la durée qui reste baisse');
  h += 2 * 60 * 1000;
  await repondre(req(), ENV, o);
  assert.equal(f.appels.length, 2);
});

await t('Cloudflare en panne : on redonne les identifiants gardés tant qu\'il en reste plus de 2 h, pas au-delà', async () => {
  let h = 0; const o = { maintenant: () => h };
  let f = faux({ 'generate-ice-servers': [200, CF_LISTE] });
  await repondre(req(), ENV, { ...o, fetchFn: f });
  h += 40 * 60 * 1000;
  f = faux({ 'generate-ice-servers': [500, {}], generate: [500, {}] });
  const r = await lire(await repondre(req(), ENV, { ...o, fetchFn: f }));
  assert.equal(r.statut, 200);
  assert.equal(r.corps.iceServers.length, 2);
  h += 23 * 3600 * 1000; // 23 h 40 : il reste moins de 2 h
  const r2 = await lire(await repondre(req(), ENV, { ...o, fetchFn: f }));
  assert.equal(r2.statut, 502);
});

await t('autre site, ou aucune origine (curl) : refusé, rien demandé à Cloudflare', async () => {
  const f = faux({ 'generate-ice-servers': [200, CF_LISTE] });
  for (const o of ['https://evil.example', 'http://ambiance.cheff.ch', 'https://ambiance.cheff.ch.evil.example', '', null]) {
    const r = await repondre(req('GET', o), ENV, { fetchFn: f });
    assert.equal(r.status, 403, String(o));
    assert.equal(r.headers.get('Access-Control-Allow-Origin'), null);
  }
  assert.equal(f.appels.length, 0);
});

await t('ORIGINES réglé : seuls ces sites (virgules et espaces tolérés)', async () => {
  const f = faux({ 'generate-ice-servers': [200, CF_LISTE] });
  const env = { ...ENV, ORIGINES: ' https://a.example , https://b.example ' };
  assert.equal((await repondre(req('GET', 'https://b.example'), env, { fetchFn: f })).status, 200);
  assert.equal((await repondre(req('GET', SITE), env, { fetchFn: f })).status, 403, 'le site par défaut n\'est plus permis');
});

await t('OPTIONS répond au contrôle du navigateur ; POST refusé ; clé ou jeton manquant = 500 clair', async () => {
  const f = faux({});
  const o = await repondre(req('OPTIONS'), ENV, { fetchFn: f });
  assert.equal(o.status, 204);
  assert.equal(o.headers.get('Access-Control-Allow-Origin'), SITE);
  const p = await repondre(req('POST'), ENV, { fetchFn: f });
  assert.equal(p.status, 405);
  const m = await lire(await repondre(req(), { TURN_KEY_ID: 'x' }, { fetchFn: f }));
  assert.equal(m.statut, 500);
  assert.match(m.corps.erreur, /TURN_KEY_API_TOKEN/);
  assert.equal(f.appels.length, 0);
});

await t('format module de Cloudflare : un seul export (default) avec fetch ; sans `ctx.essai` (comme chez Cloudflare) il fait de vrais appels', async () => {
  assert.equal(typeof worker.fetch, 'function');
  const r = await worker.fetch(req('GET', 'https://evil.example'), ENV, {});
  assert.equal(r.status, 403);
  const reel = globalThis.fetch; const appels = [];
  globalThis.fetch = async (u) => { appels.push(u); return new Response(JSON.stringify(CF_OBJET), { status: 200 }); };
  try {
    const ok2 = await worker.fetch(req(), ENV, { essai: { oublier: true } }); // ni fetchFn ni horloge : les vrais
    assert.equal(ok2.status, 200);
    assert.deepEqual(appels, ['https://rtc.live.cloudflare.com/v1/turn/keys/cle-123/credentials/generate-ice-servers']);
  } finally { globalThis.fetch = reel; }
  const mod = await import('../../docs/turn/worker.js');
  assert.deepEqual(Object.keys(mod), ['default']);
});

await t('réponse de Cloudflare sans adresse utilisable : 502', async () => {
  const f = faux({ 'generate-ice-servers': [200, { iceServers: [{ urls: ['turn:a:53'] }, null] }], generate: [200, {}] });
  const r = await repondre(req(), ENV, { fetchFn: f });
  assert.equal(r.status, 502);
});

console.log(`\n${ok} vérifications du Worker TURN : OK`);
