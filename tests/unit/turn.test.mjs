// Serveur TURN (js/online/turn.js) : identifiants demandés en fond, remis au propre, gardés en cache, sans jamais retarder
// ni faire planter l'entrée dans un salon. Sans navigateur ni réseau (fetch, stockage et horloge simulés).
import assert from 'node:assert/strict';
import { nettoyerIce, aTurn, creerTurn, cheminDeStats, TURN } from '../../js/online/turn.js';
import { CONFIG } from '../../js/config.js';

let ok = 0;
const t = async (nom, fn) => { await fn(); ok++; console.log('  ✓ ' + nom); };
const BASE = [{ urls: 'stun:stun.l.google.com:19302' }];
const URL_W = 'https://turn.exemple.workers.dev/';

// Ce que renvoie Cloudflare (forme « generate-ice-servers » : une liste) et l'ancienne forme (un objet).
const CF_LISTE = {
  iceServers: [
    { urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.cloudflare.com:53'] },
    { urls: ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:3478?transport=tcp', 'turns:turn.cloudflare.com:5349?transport=tcp', 'turn:turn.cloudflare.com:53?transport=udp', 'turn:turn.cloudflare.com:80?transport=tcp', 'turns:turn.cloudflare.com:443?transport=tcp'], username: 'u1', credential: 'c1' },
  ],
  ttl: 86400,
};
const CF_OBJET = { iceServers: { urls: ['stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp'], username: 'u2', credential: 'c2' } };

const reponse = (data, ok = true, status = 200) => ({ ok, status, json: async () => data });
const stockageFaux = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
function monde(options = {}) {
  const w = { horloge: 1_000_000, appels: [], reponses: [], stockage: stockageFaux(), ...options };
  w.fetchFn = (url, opts) => { w.appels.push({ url, opts }); const r = w.reponses.length > 1 ? w.reponses.shift() : w.reponses[0]; return typeof r === 'function' ? r(url, opts) : Promise.resolve(r); };
  w.turn = (extra = {}) => creerTurn({ url: () => w.url ?? URL_W, base: () => BASE, fetchFn: w.fetchFn, maintenant: () => w.horloge, stockage: w.stockage, ...extra });
  return w;
}

await t('nettoyerIce : la réponse de Cloudflare (liste) garde les STUN et les TURN, sans le port 53 que les navigateurs refusent', () => {
  const l = nettoyerIce(CF_LISTE);
  assert.equal(l.length, 2);
  assert.deepEqual(l[0], { urls: ['stun:stun.cloudflare.com:3478'] });
  assert.deepEqual(l[1].urls, ['turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:3478?transport=tcp', 'turns:turn.cloudflare.com:5349?transport=tcp', 'turn:turn.cloudflare.com:80?transport=tcp', 'turns:turn.cloudflare.com:443?transport=tcp']);
  assert.equal(l[1].username, 'u1'); assert.equal(l[1].credential, 'c1');
  assert.ok(aTurn(l));
});

await t('nettoyerIce : la forme « objet » est acceptée aussi', () => {
  const l = nettoyerIce(CF_OBJET);
  assert.equal(l.length, 1);
  assert.deepEqual(l[0].urls, ['stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp']);
  assert.equal(l[0].credential, 'c2');
});

await t('nettoyerIce : rien d\'autre que turn / turns / stun, jamais de plantage sur n\'importe quoi', () => {
  for (const v of [null, undefined, 3, 'x', [], {}, { iceServers: null }, { iceServers: 'turn:a:1' }, { iceServers: [null, 4, 'turn:a:1', []] }]) assert.deepEqual(nettoyerIce(v), []);
  const sale = nettoyerIce({ iceServers: [
    { urls: ['http://evil.example/x', 'javascript:alert(1)', 'file:///etc/passwd', 'turn:ok.example:3478', 'turn:sans espace.example:1'], username: 'u', credential: 'c' },
    { urls: 'turn:sans-identifiants.example:3478' },
    { urls: 'turn:identifiant-vide.example:3478', username: '', credential: '' },
    { urls: 'turn:nombres.example:3478', username: 12, credential: 34 },
    { urls: 'turn:trop-long.example:3478', username: 'u'.repeat(TURN.max.texte + 1), credential: 'c' },
  ] });
  assert.equal(sale.length, 1);
  assert.deepEqual(sale[0], { urls: ['turn:ok.example:3478'], username: 'u', credential: 'c' });
  assert.ok(!aTurn(nettoyerIce({ iceServers: [{ urls: 'stun:a.example:3478' }] })), 'des STUN seuls ne sont pas du TURN');
});

await t('nettoyerIce : au plus quelques entrées et quelques adresses, adresse démesurée refusée', () => {
  const beaucoup = { iceServers: Array.from({ length: 30 }, (_, i) => ({ urls: Array.from({ length: 30 }, (_, j) => `turn:h${i}-${j}.example:3478`), username: 'u', credential: 'c' })) };
  const l = nettoyerIce(beaucoup);
  assert.equal(l.length, TURN.max.entrees);
  assert.ok(l.every((e) => e.urls.length === TURN.max.urls));
  assert.deepEqual(nettoyerIce({ iceServers: [{ urls: 'turn:' + 'a'.repeat(300), username: 'u', credential: 'c' }] }), []);
});

await t('sans adresse (CONFIG.turnUrl vide) : la liste d\'avant, aucune requête, jamais', async () => {
  const w = monde(); w.url = ''; w.reponses = [reponse(CF_LISTE)];
  const x = w.turn();
  assert.equal(x.liste(), BASE);
  assert.deepEqual(await x.charger(), []);
  assert.equal(x.liste(), BASE);
  assert.equal(w.appels.length, 0);
});

await t('avec une adresse : la liste est rendue tout de suite (STUN seuls), la demande part en fond, les TURN arrivent ensuite', async () => {
  const w = monde(); w.reponses = [reponse(CF_LISTE)];
  const x = w.turn();
  assert.deepEqual(x.liste(), BASE, 'rien n\'attend la réponse');
  assert.equal(w.appels.length, 1);
  await x.charger();
  const l = x.liste();
  assert.deepEqual(l.slice(0, BASE.length), BASE, 'les STUN d\'avant restent en tête');
  assert.ok(aTurn(l));
  assert.equal(w.appels.length, 1, 'une seule demande');
  const { url, opts } = w.appels[0];
  assert.equal(url, URL_W);
  assert.equal(opts.method, 'GET'); assert.equal(opts.credentials, 'omit'); assert.equal(opts.cache, 'no-store'); assert.equal(opts.referrerPolicy, 'no-referrer');
  assert.equal(x.etat().requetes, 1);
});

await t('plusieurs demandes en même temps = une seule requête', async () => {
  const w = monde(); w.reponses = [reponse(CF_LISTE)];
  const x = w.turn();
  const r = await Promise.all([x.charger(), x.charger(), x.charger(), Promise.resolve(x.liste()), x.charger()]);
  assert.equal(w.appels.length, 1);
  assert.ok(aTurn(r[0]));
});

await t('le cache du téléphone sert à la page suivante : aucune nouvelle requête', async () => {
  const w = monde(); w.reponses = [reponse(CF_LISTE)];
  await w.turn().charger();
  assert.equal(w.appels.length, 1);
  const x2 = w.turn(); // autre page, même stockage
  assert.ok(aTurn(x2.liste()), 'dès le premier appel, sans attendre');
  await x2.charger();
  assert.equal(w.appels.length, 1);
  assert.equal(x2.etat().cache, 1);
});

await t('cache périmé, d\'une autre adresse ou abîmé : on redemande', async () => {
  const w = monde(); w.reponses = [reponse(CF_LISTE)];
  await w.turn().charger();
  w.horloge += 7 * 3600 * 1000; // plus de 6 h : périmé
  const x = w.turn(); x.liste(); await x.charger();
  assert.equal(w.appels.length, 2);
  w.url = 'https://autre.exemple/'; // l'adresse a changé : l'ancien cache ne vaut rien
  const y = w.turn(); y.liste(); await y.charger();
  assert.equal(w.appels.length, 3);
  w.url = URL_W; w.stockage.setItem(TURN.cle, '{pas du json'); // cache abîmé
  const z = w.turn(); z.liste(); await z.charger();
  assert.equal(w.appels.length, 4);
  w.stockage.setItem(TURN.cle, JSON.stringify({ url: URL_W, jusqu: w.horloge + 1e6, ice: [{ urls: 'http://evil.example' }] })); // cache trafiqué : nettoyé, pas de TURN, on redemande
  const v = w.turn(); v.liste(); await v.charger();
  assert.equal(w.appels.length, 5);
});

await t('la durée gardée suit la durée annoncée par le Worker (la moitié), au plus 6 h', async () => {
  const w = monde(); w.reponses = [reponse({ ...CF_LISTE, ttl: 3600 })];
  const x = w.turn(); await x.charger();
  assert.equal(x.etat().jusqu - w.horloge, 1800 * 1000);
  const w2 = monde(); w2.reponses = [reponse({ ...CF_LISTE, ttl: 10 * 86400 })];
  const y = w2.turn(); await y.charger();
  assert.equal(y.etat().jusqu - w2.horloge, TURN.cache);
});

await t('échec (500, réseau coupé, JSON abîmé, réponse sans TURN) : les STUN d\'avant, pas de plantage, pause avant de réessayer', async () => {
  for (const r of [reponse({}, false, 500), () => Promise.reject(new TypeError('Failed to fetch')), { ok: true, status: 200, json: async () => { throw new SyntaxError('JSON'); } }, reponse({ iceServers: [{ urls: 'stun:a.example:3478' }] })]) {
    const w = monde(); w.reponses = [r];
    const x = w.turn();
    assert.deepEqual(x.liste(), BASE);
    assert.deepEqual(await x.charger(), []);
    assert.deepEqual(x.liste(), BASE);
    assert.equal(w.appels.length, 1);
    assert.equal(x.etat().echecs, 1);
    assert.equal(w.stockage.getItem(TURN.cle), null, 'rien d\'inutilisable dans le cache');
    // Pendant la pause, on ne martèle pas le Worker (liste() est appelée à chaque nouvelle connexion).
    for (let i = 0; i < 10; i++) { x.liste(); await x.charger(); }
    assert.equal(w.appels.length, 1);
    w.horloge += TURN.pause + 1; // la pause est finie : un nouvel essai
    w.reponses = [reponse(CF_LISTE)];
    x.liste(); await x.charger();
    assert.equal(w.appels.length, 2);
    assert.ok(aTurn(x.liste()));
  }
});

await t('Worker qui ne répond pas : abandon après le délai (requête annulée), les STUN d\'avant, sans attendre davantage', async () => {
  const w = monde(); let signal = null;
  w.reponses = [(u, o) => { signal = o.signal; return new Promise(() => { /* ne répond jamais */ }); }];
  const x = w.turn({ reglages: { ...TURN, delai: 40 } });
  assert.deepEqual(x.liste(), BASE);
  const t0 = Date.now();
  assert.deepEqual(await x.charger(), []);
  const ecoule = Date.now() - t0;
  assert.ok(ecoule >= 30 && ecoule < 400, `abandon en ${ecoule} ms`);
  assert.ok(signal && signal.aborted, 'la requête est annulée');
  assert.equal(x.etat().echecs, 1);
});

await t('réponse qui arrive après le délai (corps trop lent) : abandon aussi', async () => {
  const w = monde();
  w.reponses = [{ ok: true, status: 200, json: () => new Promise((ok) => setTimeout(() => ok(CF_LISTE), 200)) }];
  const x = w.turn({ reglages: { ...TURN, delai: 40 } });
  assert.deepEqual(await x.charger(), []);
  assert.ok(!aTurn(x.liste()));
});

await t('identifiants bientôt périmés : renouvelés en fond, les anciens servent encore (même si le renouvellement échoue)', async () => {
  const w = monde(); w.reponses = [reponse(CF_LISTE)];
  const x = w.turn(); await x.charger();
  w.horloge += TURN.cache - TURN.renouveler + 1000; // il reste moins de 10 min
  w.reponses = [reponse({}, false, 503)];
  const l = x.liste();
  assert.ok(aTurn(l), 'les anciens servent encore');
  assert.equal(w.appels.length, 2, 'renouvellement lancé');
  await x.charger(true);
  assert.ok(aTurn(x.liste()));
  w.horloge += TURN.pause + 1;
  w.reponses = [reponse({ iceServers: { urls: 'turn:neuf.example:3478', username: 'n', credential: 'n' }, ttl: 86400 })];
  x.liste(); await x.charger(true);
  assert.ok(x.liste().some((e) => e.username === 'n'), 'les nouveaux ont pris la place');
});

await t('stockage interdit ou plein : tout marche quand même', async () => {
  const w = monde(); w.reponses = [reponse(CF_LISTE)];
  const x = w.turn({ stockage: { getItem() { throw new Error('refusé'); }, setItem() { throw new Error('plein'); } } });
  await x.charger();
  assert.ok(aTurn(x.liste()));
  const y = w.turn({ stockage: null }); await y.charger();
  assert.ok(aTurn(y.liste()));
});

// ── Chemin réel d'une liaison (statistiques WebRTC) ────────────────────────────────────────────────────────────────
const stats = (liste) => ({ forEach: (f) => liste.forEach(f) });
const cand = (id, type, candidateType) => ({ id, type, candidateType });
await t('cheminDeStats : paire retenue passant par un candidat « relay » = TURN, sinon direct', () => {
  const base = (loc, dist, extra = {}) => stats([
    { id: 'T', type: 'transport', selectedCandidatePairId: 'P1' },
    { id: 'P0', type: 'candidate-pair', localCandidateId: 'L0', remoteCandidateId: 'R0', state: 'failed' },
    { id: 'P1', type: 'candidate-pair', localCandidateId: 'L1', remoteCandidateId: 'R1', state: 'succeeded', nominated: true, ...extra },
    cand('L0', 'local-candidate', 'relay'), cand('R0', 'remote-candidate', 'relay'),
    cand('L1', 'local-candidate', loc), cand('R1', 'remote-candidate', dist),
  ]);
  assert.equal(cheminDeStats(base('host', 'host')), 'direct');
  assert.equal(cheminDeStats(base('srflx', 'prflx')), 'direct', 'les STUN ne sont pas du TURN, et une autre paire en « relay » qui a échoué ne compte pas');
  assert.equal(cheminDeStats(base('relay', 'srflx')), 'turn');
  assert.equal(cheminDeStats(base('host', 'relay')), 'turn');
});

await t('cheminDeStats : sans « transport » (Firefox ancien), la paire nominée ; rien de choisi = inconnu', () => {
  const s = stats([
    { id: 'P', type: 'candidate-pair', localCandidateId: 'L', remoteCandidateId: 'R', state: 'succeeded', nominated: true },
    cand('L', 'local-candidate', 'relay'), cand('R', 'remote-candidate', 'host'),
  ]);
  assert.equal(cheminDeStats(s), 'turn');
  assert.equal(cheminDeStats(stats([])), '');
  assert.equal(cheminDeStats(stats([{ id: 'P', type: 'candidate-pair', localCandidateId: 'L', remoteCandidateId: 'R', state: 'in-progress' }])), '');
  assert.equal(cheminDeStats(stats([null, { type: 'codec' }])), '');
});

await t('CONFIG.turnUrl : une adresse https de Worker, sans identifiant ni jeton dedans', () => {
  assert.match(CONFIG.turnUrl, /^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev\/?$/);
  assert.ok(!/[?@#]/.test(CONFIG.turnUrl), 'rien d\'autre que l\'adresse');
});

console.log(`\n${ok} vérifications turn : OK`);
