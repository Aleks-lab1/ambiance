// Faux serveur relais MQTT 3.1.1 (dans le test, via routeWebSocket de Playwright) + PeerJS bloqué.
// Ça force l'appli à passer par le relais, comme deux téléphones qui ne sont pas sur le même Wi-Fi.
// Dépendance : npm install (dans tests/) pour mqtt-packet.
const { chromium, devices } = require('playwright');
const mqtt = require('mqtt-packet');
const { serveRepo, collectErrors, SETTINGS } = require('./pw-helper.cjs');

// Toutes les adresses de CONFIG.relayBrokers (js/config.js) : shiftr.io et les « …/mqtt ».
const BROKER_RE = /shiftr\.io|\/mqtt$/;

function makeBroker({ down } = {}) {
  const subs = new Map(); // sujet -> Set(ws)
  const stats = { published: 0, hits: {}, payloads: [] }; // payloads : ce qu'un curieux verrait passer
  const open = new Set(); // connexions ouvertes (pour kill)
  const enPanne = new Set(); // téléphones sans réseau (panne)
  function handle(ws) {
    const url = ws.url();
    if (enPanne.has(ws._qui)) { ws.close(); return; }
    stats.hits[url] = (stats.hits[url] || 0) + 1;
    if (down && url.includes(down)) { ws.close(); return; } // simule un serveur en panne
    const parser = mqtt.parser({ protocolVersion: 4 });
    const send = (p) => ws.send(mqtt.generate(p));
    parser.on('packet', (p) => {
      if (p.cmd === 'connect') send({ cmd: 'connack', returnCode: 0 });
      else if (p.cmd === 'subscribe') {
        for (const s of p.subscriptions) { if (!subs.has(s.topic)) subs.set(s.topic, new Set()); subs.get(s.topic).add(ws); (ws._topics || (ws._topics = new Set())).add(s.topic); }
        send({ cmd: 'suback', messageId: p.messageId, granted: p.subscriptions.map(() => 0) });
      } else if (p.cmd === 'unsubscribe') {
        for (const t of p.unsubscriptions) { const s = subs.get(t); if (s) s.delete(ws); if (ws._topics) ws._topics.delete(t); }
        send({ cmd: 'unsuback', messageId: p.messageId });
      } else if (p.cmd === 'publish') {
        if (ws._muet) return; // connexion « morte sans le savoir » : rien ne passe
        stats.published++;
        if (stats.payloads.length < 5000) stats.payloads.push(p.payload.toString());
        for (const w of subs.get(p.topic) || []) if (!w._closed && !w._muet) w.send(mqtt.generate({ cmd: 'publish', topic: p.topic, payload: p.payload, qos: 0 }));
      } else if (p.cmd === 'pingreq') { if (!ws._muet) send({ cmd: 'pingresp' }); }
    });
    ws.onMessage((m) => { if (!ws._closed) parser.parse(Buffer.isBuffer(m) ? m : Buffer.from(m)); });
    ws.onClose(() => { ws._closed = true; open.delete(ws); });
    open.add(ws);
  }
  /** Coupe les connexions abonnées à un sujet qui correspond à `re` (ex. /\/h$/ : celles de l'hôte), comme un
   *  téléphone dont l'appli passe en arrière-plan. Renvoie le nombre de connexions coupées. */
  function kill(re) {
    let n = 0;
    for (const ws of [...open]) if ([...(ws._topics || [])].some((t) => re.test(t))) { ws._closed = true; open.delete(ws); try { ws.close(); } catch { /* */ } n++; }
    return n;
  }
  /** Rend muettes les connexions ouvertes d'un téléphone (option `nom` de phone()) : elles restent ouvertes côté page,
   *  mais plus rien ne passe, comme après un changement de réseau. Les connexions ouvertes ensuite marchent. */
  function muet(nom) {
    let n = 0;
    for (const ws of open) if (ws._qui === nom) { ws._muet = true; n++; }
    return n;
  }
  /** Téléphone sans réseau (oui) : ses connexions sont coupées et les nouvelles refusées, jusqu'à panne(nom, false). */
  function panne(nom, oui) {
    if (!oui) { enPanne.delete(nom); return; }
    enPanne.add(nom);
    for (const ws of [...open]) if (ws._qui === nom) { ws._closed = true; open.delete(ws); try { ws.close(); } catch { /* */ } }
  }
  return { handle, stats, kill, muet, panne };
}

/**
 * Faux serveur PeerJS (signalisation seulement, via route / routeWebSocket de Playwright) : les connexions directes
 * WebRTC passent alors vraiment entre les onglets (Chromium, adresses locales). Option `peer: true` de relayWorld.
 */
function makePeerServer({ delay = 0 } = {}) {
  const clients = new Map(); // id -> ws
  const stats = { offers: 0, expire: 0 };
  let n = 0;
  async function http(route) {
    const u = route.request().url();
    const headers = { 'access-control-allow-origin': '*' };
    if (delay) await new Promise((ok) => setTimeout(ok, delay)); // serveur PeerJS lent
    if (/\/id(\?|$)/.test(u)) return route.fulfill({ status: 200, contentType: 'text/plain', headers, body: 'auto-' + (++n) + '-' + Math.random().toString(36).slice(2, 8) });
    return route.fulfill({ status: 200, contentType: 'application/json', headers, body: '[]' });
  }
  function ws(w) {
    const id = new URL(w.url()).searchParams.get('id');
    if (!id || clients.has(id)) { w.send(JSON.stringify({ type: 'ID-TAKEN', payload: { msg: 'ID is taken' } })); w.close(); return; }
    clients.set(id, w);
    w.send(JSON.stringify({ type: 'OPEN' }));
    w.onMessage((m) => {
      let x; try { x = JSON.parse(String(m)); } catch { return; }
      if (!x || !x.dst || x.type === 'HEARTBEAT') return;
      if (x.type === 'OFFER') stats.offers++;
      const d = clients.get(x.dst);
      if (d) d.send(JSON.stringify({ ...x, src: id }));
      else if (x.type === 'OFFER') { stats.expire++; w.send(JSON.stringify({ type: 'EXPIRE', src: x.dst, dst: id })); }
    });
    w.onClose(() => { if (clients.get(id) === w) clients.delete(id); });
  }
  return { http, ws, stats, clients };
}

/** Navigateur + fabrique de « téléphones » reliés au faux relais (et au faux serveur PeerJS avec `peer: true`). */
async function relayWorld(opts = {}) {
  const browser = await chromium.launch();
  const broker = makeBroker(opts);
  const errors = [];
  const peerServer = opts.peer ? makePeerServer({ delay: opts.peerDelay }) : null;
  // ctxOpts : pour un autre appareil, ex. un écran télé { viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false } ;
  // sansPeer: true = ce téléphone n'atteint pas le serveur PeerJS (il ne passe que par le relais) ;
  // nom : pour broker.muet(nom).
  async function phone({ sansPeer = false, nom = '', ...ctxOpts } = {}) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], serviceWorkers: 'block', ...ctxOpts });
    await serveRepo(ctx);
    if (peerServer && !sansPeer) {
      await ctx.route(/peerjs\.com/, peerServer.http);
      await ctx.routeWebSocket(/peerjs\.com/, peerServer.ws);
    } else {
      await ctx.route(/peerjs\.com/, (r) => r.abort());
      await ctx.routeWebSocket(/peerjs\.com/, (ws) => ws.close());
    }
    await ctx.routeWebSocket(BROKER_RE, (ws) => { ws._qui = nom; broker.handle(ws); });
    const page = await ctx.newPage();
    collectErrors(page, errors);
    await page.addInitScript((s) => { if (window.__turnUrl === undefined) window.__turnUrl = ''; try { localStorage.setItem('ambiance:settings', JSON.stringify(s)); } catch {} }, SETTINGS);
    return page;
  }
  return { browser, phone, broker, errors, peerServer };
}

module.exports = { makeBroker, makePeerServer, relayWorld, BROKER_RE };
