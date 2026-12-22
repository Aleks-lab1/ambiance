// Serveur TURN (js/online/turn.js, docs/turn/worker.js) dans un vrai navigateur : vraie liaison PeerJS / WebRTC entre onglets
// (faux serveur PeerJS + faux relais), faux Worker d'identifiants (`page.route`).
// Vérifié : les identifiants demandés en fond arrivent dans la configuration WebRTC de l'hôte ET du joueur, une seule demande
// par page, sans cookie ; un Worker lent, en panne ou injoignable ne retarde rien et ne casse rien ; sans adresse (`__turnUrl`
// vide : les tests coupent TURN par défaut) il n'y a aucune requête ; sans surcharge d'essai, la page appelle l'adresse de CONFIG.turnUrl ; le menu ⋯ dit « via TURN » quand la paire de candidats retenue passe par un serveur TURN.
// NON vérifié ici : une vraie liaison par un vrai serveur TURN (ni serveur TURN ni UDP dans le bac à sable) ; les statistiques
// qui disent « relay » sont simulées dans la page (`__fauxTurn`) pour essayer le chemin « sonde → menu ».
const { relayWorld } = require('../lib/mock-relay.cjs');
const { check, run } = require('../lib/check.cjs');
const fs = require('fs'), path = require('path');

const URL = 'https://app.test/';
const TURN_URL = 'https://turn.exemple.test/';
const W = (p, ms) => p.waitForTimeout(ms);
async function until(page, fn, ms = 30000) {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await W(page, 200)) if (await fn()) return true;
  return false;
}
const CF = { iceServers: [
  { urls: ['stun:stun.exemple.test:3478', 'stun:stun.exemple.test:53'] },
  { urls: ['turn:turn.exemple.test:3478?transport=udp', 'turn:turn.exemple.test:53?transport=udp', 'turns:turn.exemple.test:443?transport=tcp'], username: 'user-essai', credential: 'secret-essai' },
], ttl: 86400 };

/** Dans la page : note la configuration de chaque RTCPeerConnection créée (window.__pcs) et les garde (window.__pcObjs) ; `__fauxTurn` = les statistiques disent « relay ». */
function espion({ urlTurn, fauxTurn, config }) {
  window.__pcs = []; window.__pcObjs = []; window.__fauxTurn = fauxTurn;
  if (urlTurn) window.__turnUrl = urlTurn;
  if (config) window.__turnUrl = null; // ni TURN coupé ni adresse d'essai : la page lit CONFIG.turnUrl
  const Vrai = window.RTCPeerConnection;
  const Faux = function (cfg, ...r) {
    const pc = new Vrai(cfg, ...r);
    try { window.__pcs.push(JSON.parse(JSON.stringify((cfg && cfg.iceServers) || []))); window.__pcObjs.push(pc); } catch { /* */ }
    return pc;
  };
  Faux.prototype = Vrai.prototype;
  if (Vrai.generateCertificate) Faux.generateCertificate = Vrai.generateCertificate.bind(Vrai);
  window.RTCPeerConnection = Faux;
  const gs = Vrai.prototype.getStats;
  Vrai.prototype.getStats = async function (...a) {
    const rap = await gs.apply(this, a);
    if (!window.__fauxTurn) return rap;
    const m = new Map(); rap.forEach((v, k) => m.set(k, v.type === 'local-candidate' ? { ...v, candidateType: 'relay' } : v));
    return m;
  };
}

/** Un « téléphone » avec son faux Worker : mode 'ok' | 'lent' | '500' | 'coupe' | 'aucun' (pas d'adresse TURN dans la page). */
async function telephone(monde, mode, { fauxTurn = false, nom = '' } = {}) {
  const page = await monde.phone({ nom });
  const ctx = page.context();
  const requetes = []; page.__requetes = requetes;
  if (mode !== 'aucun') {
    await ctx.route(/turn\.exemple\.test/, async (route) => {
      const r = route.request();
      requetes.push({ methode: r.method(), entetes: r.headers(), t: Date.now() });
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET' };
      try {
        if (r.method() === 'OPTIONS') return await route.fulfill({ status: 204, headers: cors });
        if (mode === 'coupe') return await route.abort();
        if (mode === '500') return await route.fulfill({ status: 500, headers: cors, contentType: 'application/json', body: '{"erreur":"panne"}' });
        if (mode === 'lent') await new Promise((ok) => setTimeout(ok, 8000));
        return await route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(CF) });
      } catch { /* requête annulée par l'appli (délai) : normal */ }
    });
  }
  await page.addInitScript(espion, { urlTurn: mode === 'aucun' ? '' : TURN_URL, fauxTurn });
  return page;
}

async function creer(p, nom) {
  await p.goto(URL + '#/online'); await W(p, 400);
  await p.getByPlaceholder('Ton prénom').fill(nom);
  const t0 = Date.now();
  await p.getByRole('button', { name: 'Créer le salon' }).click();
  await p.waitForSelector('.room-code', { timeout: 30000 });
  return { code: (await p.locator('.room-code').innerText()).trim(), ms: Date.now() - t0 };
}
async function rejoindre(p, nom, code) {
  await p.goto(URL + '#/join/' + code); await W(p, 300);
  await p.locator('.modal').getByPlaceholder('Ton prénom').fill(nom);
  const t0 = Date.now();
  await p.getByRole('button', { name: 'Rejoindre le salon' }).click();
  await p.waitForSelector('.sal-jeux', { timeout: 40000 });
  return Date.now() - t0;
}
const pcs = (p) => p.evaluate(() => window.__pcs || []);
// PeerJS crée aussi une connexion « pour voir » avec SA configuration par défaut (qui a son propre TURN, peerjs.com) : on ne
// regarde que les serveurs du Worker (noms de domaine d'essai : jamais un vrai serveur contacté).
const aTurnCfg = (cfg) => cfg.some((e) => [].concat(e.urls).some((u) => /^turns?:[^ ]*exemple\.test/.test(u)));
const menu = async (p) => { await p.getByRole('button', { name: 'Menu de la partie' }).click(); await p.locator('.co-detail').waitFor({ timeout: 5000 }); const t = await p.locator('.co-detail').innerText(); await p.getByRole('button', { name: 'Fermer' }).click(); return t; };

run(async () => {
  // ═══ 1. Worker qui répond : les identifiants arrivent dans la configuration WebRTC de l'hôte ET du joueur ═══
  const w1 = await relayWorld({ peer: true });
  const alice = await telephone(w1, 'ok'), bob = await telephone(w1, 'ok');
  const logB = []; bob.on('console', (m) => logB.push(m.text()));
  const { code } = await creer(alice, 'Alice');
  await rejoindre(bob, 'Bob', code);
  check(await until(bob, async () => logB.some((t) => /Connexion directe établie/.test(t)), 25000), 'Worker qui répond : Bob passe en direct (vraie liaison WebRTC)');
  check(await until(bob, async () => (await pcs(alice)).some(aTurnCfg) && (await pcs(bob)).some(aTurnCfg), 15000), 'la configuration WebRTC de l\'hôte ET du joueur contient les serveurs TURN', [await pcs(alice), await pcs(bob)]);
  for (const [n, p] of [['Alice', alice], ['Bob', bob]]) {
    const cfgs = await pcs(p);
    const t = cfgs.find(aTurnCfg) || [];
    const turn = t.find((e) => [].concat(e.urls).some((u) => /^turns?:[^ ]*exemple\.test/.test(u))) || { urls: [] };
    check(turn.username === 'user-essai' && turn.credential === 'secret-essai', `${n} : identifiants passés à WebRTC`, turn);
    check(!turn.urls.some((u) => /:53(\?|$)/.test(u)) && turn.urls.some((u) => u.startsWith('turns:turn.exemple.test:443')), `${n} : pas de port 53, TURN en TLS gardé`, turn.urls);
    check(t.some((e) => [].concat(e.urls).some((u) => /stun\.l\.google\.com/.test(u))), `${n} : les STUN d'avant restent dans la liste`);
    check(p.__requetes.length === 1, `${n} : une seule demande au Worker (pas une par connexion)`, p.__requetes.length);
  }
  const rq = alice.__requetes[0];
  check(rq.methode === 'GET' && !rq.entetes.cookie && !rq.entetes.authorization && !rq.entetes.referer, 'la demande est un GET sans cookie, sans en-tête d\'identification, sans referer', rq.entetes);
  check(await alice.evaluate((u) => { const o = JSON.parse(localStorage.getItem('ambiance:turn') || 'null'); return !!o && o.url === u && o.jusqu > Date.now() && o.ice.length === 2; }, TURN_URL), 'identifiants gardés dans le téléphone (cache)');
  // Les vraies statistiques WebRTC d'une liaison entre onglets : « direct », jamais « TURN » à tort.
  const chemin = await bob.evaluate(async () => {
    const { cheminDeStats } = await import('/js/online/turn.js');
    const sortie = [];
    for (const pc of window.__pcObjs) { try { if (pc.connectionState === 'connected') sortie.push(cheminDeStats(await pc.getStats())); } catch { /* */ } }
    return sortie;
  });
  check(chemin.length >= 1 && chemin.every((c) => c === 'direct'), 'vraies statistiques d\'une liaison entre onglets : « direct »', chemin);
  await W(bob, 3500);
  const mA = await menu(alice), mB = await menu(bob);
  check(/Bob : direct/.test(mA) && !/TURN/.test(mA) && /directe avec l'hôte/.test(mB) && !/TURN/.test(mB), 'menu ⋯ : « direct » sans « via TURN » quand la liaison est vraiment directe', [mA, mB]);
  // Page rechargée : le cache sert, aucune nouvelle demande.
  const avant = bob.__requetes.length;
  await bob.goto(URL + '#/online'); await W(bob, 1500);
  check(bob.__requetes.length === avant, 'page rechargée : identifiants repris du cache, aucune nouvelle demande', [avant, bob.__requetes.length]);
  const e1 = w1.errors.filter((e) => !/PeerJS|ERR_FAILED|peer|stun|turn/i.test(e));
  check(!e1.length, 'aucune erreur JS', e1);
  await w1.browser.close();

  // ═══ 2. La paire de candidats retenue passe par TURN (statistiques simulées) : le menu ⋯ le dit ═══
  const w2 = await relayWorld({ peer: true });
  const alice2 = await telephone(w2, 'ok', { fauxTurn: true }), bob2 = await telephone(w2, 'ok', { fauxTurn: true });
  const { code: code2 } = await creer(alice2, 'Alice');
  await rejoindre(bob2, 'Bob', code2);
  await W(bob2, 20000); // la sonde lit les statistiques 3 s après l'ouverture de la liaison
  const mA2 = await menu(alice2), mB2 = await menu(bob2);
  check(/Bob : direct \(via TURN\)/.test(mA2), 'menu de l\'hôte : « Bob : direct (via TURN) »', mA2);
  check(/directe, acheminée par un serveur TURN/.test(mB2), 'menu du joueur : « directe, acheminée par un serveur TURN »', mB2);
  const mode2 = await bob2.locator('.mode-co').evaluate((e) => e.dataset.mode).catch(() => null);
  check(mode2 === 'direct', 'le point reste « direct » (vert) : c\'est une vraie liaison WebRTC', mode2);
  await w2.browser.close();

  // ═══ 3. Worker lent, en panne, injoignable, ou pas d'adresse du tout : rien n'est retardé, rien ne casse ═══
  const w3 = await relayWorld({ peer: true });
  const a3 = await telephone(w3, 'lent'), b3 = await telephone(w3, '500'), c3 = await telephone(w3, 'coupe'), d3 = await telephone(w3, 'aucun');
  const logs3 = new Map(); for (const [p, n] of [[b3, 'Bob'], [c3, 'Chloé'], [d3, 'Dan']]) { logs3.set(n, []); p.on('console', (m) => logs3.get(n).push(m.text())); }
  const { code: code3, ms: msCreer } = await creer(a3, 'Alice');
  check(msCreer < 6000, 'Worker lent (8 s) : le salon se crée en moins de 6 s, sans attendre le Worker', msCreer);
  const temps = {};
  for (const [p, n] of [[b3, 'Bob'], [c3, 'Chloé'], [d3, 'Dan']]) temps[n] = await rejoindre(p, n, code3);
  check(Object.values(temps).every((ms) => ms < 6000), 'Worker en panne (500), injoignable ou absent : les joueurs entrent en moins de 6 s', temps);
  check(await until(b3, async () => ['Bob', 'Chloé', 'Dan'].every((n) => logs3.get(n).some((t) => /Connexion directe établie/.test(t))), 30000), 'tous passent en direct quand même (STUN seuls)');
  await W(a3, 9000); // la réponse lente finit par arriver : elle est trop tard (abandonnée), rien ne doit casser
  const cfgs3 = { Alice: await pcs(a3), Bob: await pcs(b3), Chloé: await pcs(c3), Dan: await pcs(d3) };
  check(Object.values(cfgs3).every((l) => l.length >= 1 && !l.some(aTurnCfg)), 'aucun serveur TURN dans la configuration (délai dépassé / panne / pas d\'adresse), les STUN d\'avant seuls', Object.fromEntries(Object.entries(cfgs3).map(([n, l]) => [n, l.map((c) => c.length)])));
  check(a3.__requetes.length === 1 && b3.__requetes.length === 1 && c3.__requetes.length === 1, 'une seule demande par page malgré les échecs (pause avant de réessayer)', [a3.__requetes.length, b3.__requetes.length, c3.__requetes.length]);
  check(d3.__requetes.length === 0 && !(await d3.evaluate(() => localStorage.getItem('ambiance:turn'))), 'sans adresse TURN : aucune requête, aucun cache');
  check(!(await b3.evaluate(() => localStorage.getItem('ambiance:turn'))), 'une réponse en panne n\'est pas gardée');
  const sortie = await Promise.all([a3, b3, c3, d3].map((p) => p.locator('.sal-jeux').count()));
  check(sortie.every((n) => n === 1), 'tous les téléphones sont toujours dans le salon');
  const e3 = w3.errors.filter((e) => !/PeerJS|ERR_FAILED|peer|stun|turn|turn\.exemple|Failed to load resource|net::/i.test(e));
  check(!e3.length, 'aucune erreur JS', e3);
  await w3.browser.close();

  // ═══ 4. Sans surcharge d'essai, la page appelle bien l'adresse écrite dans js/config.js (faux Worker à cette adresse) ═══
  const urlConfig = (fs.readFileSync(path.join(__dirname, '../../js/config.js'), 'utf8').match(/turnUrl:\s*'([^']+)'/) || [])[1];
  check(!!urlConfig && /^https:\/\//.test(urlConfig), 'js/config.js a une adresse de Worker TURN', urlConfig);
  const w4 = await relayWorld({ peer: true });
  const a4 = await w4.phone({ nom: 'Alice' }), b4 = await w4.phone({ nom: 'Bob' });
  const req4 = [];
  for (const p of [a4, b4]) {
    await p.context().route((u) => u.href.startsWith(urlConfig), async (route) => {
      const r = route.request(); req4.push({ methode: r.method(), url: r.url(), t: Date.now() });
      const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET' };
      if (r.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(CF) });
    });
    await p.addInitScript(espion, { config: true, fauxTurn: false });
  }
  const { code: code4 } = await creer(a4, 'Alice');
  await rejoindre(b4, 'Bob', code4);
  await W(b4, 1500);
  check(req4.length >= 1 && req4.every((r) => r.methode === 'GET'), 'sans surcharge d\'essai : la page appelle l\'adresse de CONFIG.turnUrl (GET)', req4.map((r) => r.methode + ' ' + r.url));
  check(await until(b4, async () => (await pcs(a4)).some(aTurnCfg) && (await pcs(b4)).some(aTurnCfg), 15000), 'et les serveurs TURN reçus arrivent dans la configuration WebRTC de l\'hôte et du joueur');
  await w4.browser.close();
});
