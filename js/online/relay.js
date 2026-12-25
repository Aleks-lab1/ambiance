// Relais de secours pour le jeu en ligne.
//
// Normalement, les téléphones se parlent en direct (WebRTC via PeerJS). Mais en 4G/5G ou entre deux
// box différentes, les opérateurs bloquent souvent cette connexion directe. Dans ce cas, les messages
// passent par des serveurs relais publics et gratuits (MQTT sur WebSocket). Ce module fournit des
// « connexions » qui se comportent comme celles de PeerJS (send, close, on('open'|'data'|'close')),
// pour que le reste du code n'y voie aucune différence.
//
// Chiffrement : ces serveurs sont publics, n'importe qui peut écouter. Chaque connexion par le relais
// commence donc par un échange de clés (ECDH P-256) : le joueur et l'hôte calculent chacun la même clé
// secrète sans jamais l'envoyer, puis tous les messages sont chiffrés (AES-GCM). Un curieux qui écoute
// ne voit que du charabia (mots secrets, rôles, réponses…). Les connexions directes (WebRTC) sont déjà
// chiffrées par le navigateur. Ancienne version de l'appli en face : on reste en clair, comme avant.
import { CONFIG } from '../config.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
const rid = () => Math.random().toString(36).slice(2, 10);

// ---------------- Chiffrement ----------------
const subtle = (typeof crypto !== 'undefined' && crypto.subtle) || null; // absent hors https
const b64 = (u8) => { let t = ''; for (let i = 0; i < u8.length; i += 0x8000) t += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(t); };
const unb64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

/** Paire de clés éphémère : { kp, pub (clé publique en base64) }, ou null si le navigateur ne sait pas chiffrer. */
export async function newKeys() {
  if (!subtle) return null;
  try {
    const kp = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    return { kp, pub: b64(new Uint8Array(await subtle.exportKey('raw', kp.publicKey))) };
  } catch { return null; }
}

/** Clé AES commune, calculée des deux côtés à partir de sa clé privée et de la clé publique de l'autre. */
export async function sharedKey(keys, otherPub, salt) {
  const pk = await subtle.importKey('raw', unb64(otherPub), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const bits = await subtle.deriveBits({ name: 'ECDH', public: pk }, keys.kp.privateKey, 256);
  const hk = await subtle.importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(salt), info: enc.encode('ambiance-relais-v1') },
    hk, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Chiffre / déchiffre dans l'ordre d'arrivée (les opérations sont asynchrones, les messages ne doivent pas se doubler). */
export function cipher(key) {
  let wq = Promise.resolve();
  let rq = Promise.resolve();
  let pending = 0;
  return {
    get pending() { return pending; },
    seal(obj, out) {
      pending++;
      wq = wq.then(async () => {
        try {
          const iv = crypto.getRandomValues(new Uint8Array(12));
          const ct = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
          out(b64(iv), b64(ct));
        } finally {
          pending--;
        }
      }).catch((e) => console.warn('chiffrement', e));
    },
    open(iv, ct, out) {
      rq = rq.then(async () => {
        const pt = await subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, key, unb64(ct));
        out(JSON.parse(dec.decode(pt)));
      }).catch(() => { /* message illisible ou trafiqué : ignoré */ });
    },
    /** Exécute fn après les messages déjà en cours de chiffrement (fermeture). */
    after(fn) { wq = wq.then(fn, fn); },
  };
}

// ---------------- Mini client MQTT 3.1.1 (QoS 0) ----------------
function str(s) {
  const b = enc.encode(s);
  return [b.length >> 8, b.length & 255, ...b];
}
function packet(type, body) {
  const len = [];
  let n = body.length;
  do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; len.push(d); } while (n > 0);
  const out = new Uint8Array(1 + len.length + body.length);
  out[0] = type; out.set(len, 1); out.set(body, 1 + len.length);
  return out;
}

export class Mqtt {
  // url : 'wss://…' ou { url, user, pass } pour les serveurs qui demandent un identifiant
  constructor(server) {
    this.server = server;
    this.url = typeof server === 'string' ? server : server.url;
    this.user = typeof server === 'string' ? null : server.user;
    this.pass = typeof server === 'string' ? null : server.pass;
    this.subs = new Map();
    this.buf = new Uint8Array(0);
    this.pid = 1;
    this.closed = false;
    this.onclose = null;
  }

  connect(timeout = 6000) {
    return new Promise((resolve, reject) => {
      let ws;
      const fail = (e) => { clearTimeout(t); clearInterval(this.ka); try { ws && ws.close(); } catch { /* */ } reject(e || new Error('mqtt')); };
      const t = setTimeout(() => fail(new Error('mqtt timeout')), timeout);
      try { ws = new WebSocket(this.url, 'mqtt'); } catch (e) { fail(e); return; }
      ws.binaryType = 'arraybuffer';
      this.ws = ws;
      this.onConnack = (ok) => { clearTimeout(t); if (ok) { this.ready = true; resolve(this); } else fail(new Error('refusé')); };
      ws.onopen = () => {
        const flags = 0x02 | (this.user ? 0x80 : 0) | (this.user && this.pass ? 0x40 : 0);
        const body = [...str('MQTT'), 4, flags, 0, 60, ...str('amb-' + rid() + rid())];
        if (this.user) body.push(...str(this.user));
        if (this.user && this.pass) body.push(...str(this.pass));
        ws.send(packet(0x10, body));
      };
      ws.onmessage = (e) => { this.lastIn = Date.now(); this.feed(new Uint8Array(e.data)); };
      ws.onerror = () => { if (!this.ready) fail(new Error('ws')); };
      ws.onclose = () => {
        if (!this.ready) { fail(new Error('ws fermé')); return; }
        this.drop();
      };
      // Le serveur répond à chaque « ping » (toutes les 10 s). Plus rien reçu depuis 25 s : la connexion est
      // morte sans prévenir (Wi-Fi coupé, téléphone qui sort de veille…), on la ferme pour en rouvrir une.
      // Après une mise en veille (minuteur très en retard), on vérifie tout de suite au lieu d'attendre 25 s.
      this.lastIn = Date.now();
      let lastKa = Date.now();
      this.ka = setInterval(() => {
        const now = Date.now();
        const slept = now - lastKa > 20000;
        lastKa = now;
        if (slept) { this.probe(); return; }
        if (this.ready && now - this.lastIn > 25000) { this.drop(); return; }
        try { if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0])); } catch { /* */ }
      }, 10000);
    });
  }

  /** La connexion est perdue (fermée, ou muette depuis trop longtemps) : prévient une seule fois. */
  drop() {
    clearInterval(this.ka);
    clearTimeout(this.probeT);
    if (this.closed) return;
    this.closed = true;
    try { this.ws.close(); } catch { /* */ }
    this.onclose && this.onclose();
  }

  /** Le serveur est-il toujours là ? Sans réponse en 6 s, la connexion est considérée comme perdue. */
  probe() {
    if (!this.ready || this.closed) return;
    const sent = Date.now();
    try { if (this.ws.readyState !== 1) { this.drop(); return; } this.ws.send(new Uint8Array([0xc0, 0])); } catch { this.drop(); return; }
    clearTimeout(this.probeT);
    this.probeT = setTimeout(() => { if (!this.closed && this.lastIn < sent) this.drop(); }, 6000);
  }

  feed(chunk) {
    const b = new Uint8Array(this.buf.length + chunk.length);
    b.set(this.buf); b.set(chunk, this.buf.length);
    let i = 0;
    while (i + 2 <= b.length) {
      let mul = 1, len = 0, j = i + 1, d;
      do { if (j >= b.length) { this.buf = b.slice(i); return; } d = b[j++]; len += (d & 127) * mul; mul *= 128; } while (d & 128);
      if (j + len > b.length) break;
      this.onPacket(b[i], b.subarray(j, j + len));
      i = j + len;
    }
    this.buf = b.slice(i);
  }

  onPacket(head, body) {
    const type = head >> 4;
    if (type === 2) this.onConnack && this.onConnack(body[1] === 0);
    else if (type === 3) {
      const tl = (body[0] << 8) | body[1];
      const topic = dec.decode(body.subarray(2, 2 + tl));
      let p = 2 + tl;
      if ((head >> 1) & 3) p += 2; // identifiant de paquet (QoS > 0)
      const cb = this.subs.get(topic);
      if (cb) { try { cb(dec.decode(body.subarray(p))); } catch (e) { console.error(e); } }
    }
  }

  subscribe(topic, cb) {
    this.subs.set(topic, cb);
    const id = this.pid++ & 0xffff || 1;
    this.ws.send(packet(0x82, [id >> 8, id & 255, ...str(topic), 0]));
  }

  /** Fin d'un abonnement (connexion gardée pour resservir : voir rendre()). */
  unsubscribe(topic) {
    if (!this.subs.delete(topic)) return;
    const id = this.pid++ & 0xffff || 1;
    try { if (this.ws && this.ws.readyState === 1) this.ws.send(packet(0xa2, [id >> 8, id & 255, ...str(topic)])); } catch { /* */ }
  }

  publish(topic, text) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    const payload = enc.encode(text);
    const t = str(topic);
    const body = new Uint8Array(t.length + payload.length);
    body.set(t); body.set(payload, t.length);
    this.ws.send(packet(0x30, body));
    return true;
  }

  close() {
    this.closed = true;
    clearInterval(this.ka);
    clearTimeout(this.probeT);
    try { if (this.ws.readyState === 1) this.ws.send(new Uint8Array([0xe0, 0])); } catch { /* */ }
    try { this.ws.close(); } catch { /* */ }
  }
}

const brokers = () => (CONFIG.relayBrokers || []);
const base = (code) => `${CONFIG.relayPrefix || 'ambiance-soiree-v1'}/${code}`;
// Pour les manettes du radeau (js/radeau/transport.js), qui ouvrent leurs propres connexions côté téléphone.
export { brokers as relayServers, base as relayBase };

// ---------------- Connexions prêtes d'avance (écrans Online et TV Mode) ----------------
// Ouvrir une connexion à un serveur relais (WebSocket chiffré, puis MQTT) prend 0,5 à 1,5 s sur un téléphone : c'était
// la plus grosse partie de l'attente après « Rejoindre ». Dès que l'écran pour créer ou rejoindre un salon s'affiche,
// on les ouvre (relayWarm) ; quand le code est tapé, on frappe même déjà à la porte de l'hôte (relayPrepare : échange
// des clés, sans se présenter). « Rejoindre » n'a alors plus qu'un aller-retour à faire. Tout est refermé quand on
// quitte l'écran ou qu'on est dans le salon (relayCool).
const reserve = new Map(); // serveur → { p: Promise<Mqtt>, mq (une fois ouverte) }
const rates = new Map();   // serveur → date du dernier échec (pas de nouvel essai avant 10 s)
let chaud = false;  // un écran veut des connexions prêtes
let froidT = 0;
let reveil = 0;     // retour dans l'appli ou du réseau : une connexion n'est sûre qu'après une réponse du serveur
let ecoute = false;
let prepare = null; // { code, conn, at } : demande faite dès que le code est tapé

/** Connexion encore bonne ? Le serveur répond toutes les 10 s à notre « ping » : sans nouvelles, elle est peut-être morte. */
function utilisable(mq) {
  return !!mq && mq.ready && !mq.closed && !!mq.ws && mq.ws.readyState === 1 && mq.lastIn >= reveil && Date.now() - mq.lastIn < 25000;
}

function garder(url) {
  if (reserve.has(url) || Date.now() - (rates.get(url) || 0) < 10000) return;
  const mq = new Mqtt(url);
  const e = { mq: null, p: mq.connect(6000) };
  reserve.set(url, e);
  e.p.then(() => {
    e.mq = mq;
    mq.onclose = () => { if (reserve.get(url) === e) reserve.delete(url); };
    if (!chaud && reserve.get(url) === e) { reserve.delete(url); mq.close(); }
  }, () => { if (reserve.get(url) === e) reserve.delete(url); rates.set(url, Date.now()); });
}

/** Connexion à ce serveur : celle de la réserve si elle est encore bonne (reprise), sinon une neuve. */
function prendre(url, timeout = 5000) {
  const e = reserve.get(url);
  if (e) {
    reserve.delete(url);
    if (!e.mq) return { p: e.p, reprise: false }; // encore en train de s'ouvrir : comme une neuve
    if (utilisable(e.mq)) { e.mq.onclose = null; return { p: Promise.resolve(e.mq), reprise: true }; }
    e.mq.close();
  }
  return { p: new Mqtt(url).connect(timeout), reprise: false };
}

/** Connexion qui ne sert plus : remise en réserve si un écran en veut encore, sinon fermée. */
function rendre(mq) {
  if (!mq || mq.closed) return;
  const url = mq.server;
  if (chaud && !reserve.has(url) && utilisable(mq)) {
    const e = { mq, p: Promise.resolve(mq) };
    mq.onclose = () => { if (reserve.get(url) === e) reserve.delete(url); };
    reserve.set(url, e);
  } else setTimeout(() => mq.close(), 300); // le temps d'envoyer un dernier message
}

function reveiller() {
  reveil = Date.now();
  if (!chaud) return;
  for (const e of reserve.values()) if (e.mq) e.mq.probe();
  if (prepare && prepare.conn.mq) prepare.conn.mq.probe();
  for (const url of brokers()) garder(url);
}

/** L'écran pour créer ou rejoindre un salon s'affiche : connexions aux serveurs relais ouvertes d'avance. */
export function relayWarm() {
  clearTimeout(froidT); froidT = 0;
  chaud = true;
  if (!ecoute && typeof document !== 'undefined') {
    ecoute = true;
    addEventListener('online', reveiller);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reveiller(); });
  }
  for (const url of brokers()) garder(url);
}

/** Plus besoin de connexions d'avance (écran quitté, salon rejoint ou créé) : fermées dans `delai` ms (un autre écran peut les reprendre d'ici là). */
export function relayCool(delai = 3000) {
  clearTimeout(froidT);
  froidT = setTimeout(() => {
    froidT = 0;
    chaud = false;
    relayForget();
    const tout = [...reserve.values()];
    reserve.clear();
    for (const e of tout) { if (e.mq) e.mq.close(); else e.p.then((mq) => mq.close(), () => {}); }
  }, delai);
}

/** Le code est tapé (4 lettres) : on frappe déjà à la porte de l'hôte. Rejoindre ne fera plus que se présenter. */
export function relayPrepare(code) {
  relayWarm();
  if (prepare && prepare.code === code && valable(prepare)) return;
  relayForget();
  prepare = { code, conn: ouvrir(code), at: Date.now() };
}

/** Code effacé ou changé : la demande faite d'avance est abandonnée (l'hôte l'oublie). */
export function relayForget() {
  const p = prepare;
  prepare = null;
  if (p) { try { p.conn.close(); } catch { /* */ } }
}

function valable(p) {
  const c = p.conn;
  if (c.closedOnce || Date.now() - p.at > 5 * 60000) return false;
  return !c.open || utilisable(c.mq);
}

// ---------------- Qui est l'hôte ? (relève de l'hôte, voir room.js) ----------------
// Chaque hôte a un numéro de mandat (n) : 1 pour celui qui a créé le salon, +1 à chaque relève. Sur le sujet « …/CODE/m »,
// il s'annonce quand il se branche ou sort de veille ; un hôte qui entend un mandat plus grand que le sien se retire.
// Signature : un secret que seuls l'hôte et ses remplaçants connaissent (sinon un curieux pourrait faire partir l'hôte).
async function signer(cle, n, id) {
  if (!subtle) return '';
  return b64(new Uint8Array(await subtle.digest('SHA-256', enc.encode(`${cle}|${n}|${id}`))));
}

/**
 * Un hôte répond-il encore pour ce salon ? Demandé sur tous les serveurs relais.
 * → 'occupe' (oui), 'libre' (personne ne répond) ou 'horsligne' (aucun serveur joignable : c'est peut-être nous le problème).
 */
export async function sonderHote(code, cle) {
  const sujet = base(code) + '/m';
  const pris = [];
  let occupe = false, fini = false;
  await new Promise((ok) => {
    const total = setTimeout(ok, 7000);
    let reste = brokers().length;
    if (!reste) ok();
    for (const url of brokers()) {
      prendre(url, 5000).p.then((mq) => {
        if (fini) { rendre(mq); return; }
        pris.push(mq);
        mq.subscribe(sujet, async (txt) => {
          let m; try { m = JSON.parse(txt); } catch { return; }
          if (m && m.t === 'h' && m.s === await signer(cle, m.n, m.id)) { occupe = true; clearTimeout(total); ok(); }
        });
        const demander = () => { if (!fini) mq.publish(sujet, JSON.stringify({ t: 'q' })); };
        demander(); setTimeout(demander, 1000);
        if (pris.length === 1) setTimeout(ok, 3000);
      }, () => { if (--reste === 0) ok(); });
    }
  });
  fini = true;
  for (const mq of pris) { mq.unsubscribe(sujet); rendre(mq); }
  return occupe ? 'occupe' : pris.length ? 'libre' : 'horsligne';
}

// ---------------- Connexion « façon PeerJS » ----------------
class RelayConn {
  constructor(mq, topicOut, head = {}) {
    this.mq = mq;
    this.topicOut = topicOut;
    this.head = head; // { c: id } côté joueur
    this.open = false;
    this.relay = true;
    this.cipher = null; // chiffrement négocié à l'ouverture
    this.ls = { open: [], data: [], close: [], error: [] };
  }
  on(ev, fn) {
    (this.ls[ev] || (this.ls[ev] = [])).push(fn);
    // Demande faite d'avance (relayPrepare) : elle peut être déjà ouverte quand le joueur s'y branche.
    if (ev === 'open' && this.open && this.topicIn) setTimeout(() => { if (this.open) fn(); }, 0);
    return this;
  }
  emit(ev, x) { for (const fn of this.ls[ev] || []) { try { fn(x); } catch (e) { console.error(e); } } }
  send(obj) {
    if (!this.open) return;
    if (this.cipher) this.cipher.seal(obj, (i, d) => this.mq && this.mq.publish(this.topicOut, JSON.stringify({ ...this.head, t: 'e', i, d })));
    else if (this.mq) this.mq.publish(this.topicOut, JSON.stringify({ ...this.head, t: 'd', d: obj }));
  }
  /** Message reçu : en clair (t: 'd') seulement si la connexion n'est pas chiffrée, sinon chiffré (t: 'e'). */
  receive(m) {
    if (m.t === 'd' && !this.cipher) this.emit('data', m.d);
    else if (m.t === 'e' && this.cipher && typeof m.i === 'string' && typeof m.d === 'string') this.cipher.open(m.i, m.d, (x) => { if (this.open) this.emit('data', x); });
  }
  /** Après les messages en attente de chiffrement (sinon un « au revoir » pourrait arriver après la fermeture). */
  later(fn) { if (this.cipher) this.cipher.after(fn); else fn(); }
  /** Canal engorgé (messages en attente de chiffrement ou dans le tampon WebSocket) : on évite d'empiler le flux temps réel. */
  congested() {
    if (!this.open || !this.mq || !this.mq.ws || this.mq.ws.readyState !== 1) return true;
    if (this.cipher && this.cipher.pending >= 2) return true;
    return this.mq.ws.bufferedAmount > 8192;
  }
  /** La page se ferme : dit tout de suite, sans chiffrer (chiffrer prend un instant que la page n'a plus). Rien de secret. */
  partir() { if (this.open && this.mq) this.mq.publish(this.topicOut, JSON.stringify({ ...this.head, t: 'p' })); }
  /** Vérifie que le serveur relais répond encore (retour de veille). */
  probe() { if (this.mq) this.mq.probe(); }
  closeLocal() { if (this.closedOnce) return; this.closedOnce = true; this.open = false; this.emit('close'); }
}

// Côté hôte : écoute les joueurs qui passent par le relais, sur tous les serveurs joignables.
export class RelayHub {
  // onBack(conns) : des connexions reprennent après le retour d'un serveur (l'hôte leur renvoie l'écran à jour).
  // mandat : { n, cle, onDepose } : ce que cet hôte annonce ; onDepose() quand un autre a pris la relève.
  constructor(code, onConnection, onBack, mandat = null) {
    this.mandat = mandat;
    this.id = rid() + rid();
    this.code = code;
    this.onConnection = onConnection;
    this.onBack = onBack;
    this.conns = new Map(); // cid -> conn
    this.mqs = [];
    this.dead = false;
    this.joining = new Set(); // serveurs en cours de connexion
    this.timers = new Map();  // serveur -> prochain essai
    this.onOnline = () => this.wake();
    window.addEventListener('online', this.onOnline);
    this.cle = newKeys(); // clé prête pour le prochain joueur (une par connexion) : l'hôte répond sans attendre
    for (const server of brokers()) this.join(server, 0);
  }

  // On ne renonce jamais à un serveur : une coupure de quelques minutes (Wi-Fi de la télé, téléphone en veille)
  // ne doit pas laisser l'hôte injoignable pour le reste de la soirée.
  join(server, attempt) {
    if (this.dead || this.joining.has(server)) return;
    clearTimeout(this.timers.get(server));
    this.joining.add(server);
    prendre(server, 6000).p.then((mq) => { // connexion ouverte d'avance par l'écran (relayWarm), sinon neuve
      this.joining.delete(server);
      if (this.dead) { mq.close(); return; }
      this.mqs.push(mq);
      // Les joueurs qui passaient par ce serveur y sont toujours : leurs connexions reprennent telles quelles.
      const back = [];
      for (const c of this.conns.values()) if (!c.mq && c.server === server) { c.mq = mq; back.push(c); }
      mq.subscribe(base(this.code) + '/h', (txt) => this.onMsg(mq, txt));
      if (this.mandat) { mq.subscribe(base(this.code) + '/m', (txt) => this.onMandat(mq, txt)); this.annoncer(mq); }
      if (back.length && this.onBack) { try { this.onBack(back); } catch (e) { console.error(e); } }
      mq.onclose = () => {
        this.mqs = this.mqs.filter((x) => x !== mq);
        for (const c of this.conns.values()) if (c.mq === mq) c.mq = null; // en attente du retour du serveur
        this.retry(server, 0, 1000);
      };
    }).catch(() => { this.joining.delete(server); this.retry(server, attempt + 1); });
  }

  retry(server, attempt, ms) {
    if (this.dead) return;
    clearTimeout(this.timers.get(server));
    this.timers.set(server, setTimeout(() => this.join(server, attempt), (ms != null ? ms : Math.min(20000, 1500 * 2 ** attempt))));
  }

  /** Retour du réseau ou de veille : on rebranche tout de suite les serveurs perdus, sans attendre le prochain essai. */
  wake() {
    if (this.dead) return;
    for (const mq of this.mqs) { mq.probe(); if (this.mandat) this.annoncer(mq); }
    const have = new Set(this.mqs.map((mq) => mq.server));
    for (const server of brokers()) if (!have.has(server) && !this.joining.has(server)) this.join(server, 0);
  }

  async annoncer(mq) {
    const { n, cle } = this.mandat;
    const s = await signer(cle, n, this.id);
    if (!this.dead) mq.publish(base(this.code) + '/m', JSON.stringify({ t: 'h', n, id: this.id, s }));
  }

  async onMandat(mq, txt) {
    let m; try { m = JSON.parse(txt); } catch { return; }
    if (this.dead || !m) return;
    if (m.t === 'q') { this.annoncer(mq); return; }
    if (m.t !== 'h' || !Number.isInteger(m.n) || m.id === this.id) return;
    const { n, cle, onDepose } = this.mandat;
    if (m.n < n || (m.n === n && String(m.id) < this.id)) { this.annoncer(mq); return; } // un ancien hôte est revenu : qu'il le sache
    if (m.s === await signer(cle, m.n, m.id) && !this.dead) onDepose(m.n);
  }

  onMsg(mq, txt) {
    if (this.dead) return;
    let m; try { m = JSON.parse(txt); } catch { return; }
    if (!m || typeof m.c !== 'string' || m.c.length > 40) return;
    let c = this.conns.get(m.c);
    if (m.t === 'open') {
      const k = typeof m.k === 'string' && m.k.length < 200 ? m.k : '';
      // Le joueur répète « open » tant qu'il n'a pas de réponse, éventuellement sur un autre serveur :
      // même demande = même connexion et même réponse (mêmes clés), sur le serveur qu'il utilise maintenant.
      if (c && c.k === k && !c.closedOnce) {
        c.mq = mq; c.server = mq.server;
        if (c.okMsg) mq.publish(c.topicOut, c.okMsg);
        return;
      }
      if (c) { this.conns.delete(m.c); c.closeLocal(); }
      c = new RelayConn(mq, base(this.code) + '/c/' + m.c);
      c.k = k;
      c.server = mq.server;
      c.close = () => {
        if (this.conns.get(m.c) === c) this.conns.delete(m.c);
        c.later(() => c.mq && c.mq.publish(c.topicOut, JSON.stringify({ t: 'x' })));
        c.closeLocal();
      };
      this.conns.set(m.c, c);
      (async () => {
        const ok = { t: 'ok' };
        if (k) {
          const pret = this.cle;
          this.cle = newKeys();
          const keys = await pret;
          if (keys) { try { c.cipher = cipher(await sharedKey(keys, k, this.code + '/' + m.c)); ok.k = keys.pub; } catch { c.cipher = null; } }
        }
        if (this.dead || this.conns.get(m.c) !== c) return;
        c.okMsg = JSON.stringify(ok);
        c.open = true;
        c.mq.publish(c.topicOut, c.okMsg);
        this.onConnection(c);
      })();
      return;
    }
    if (!c) {
      // Connexion inconnue (l'hôte a rechargé la page, ou l'a fermée pendant que le joueur ne regardait pas) :
      // on le lui dit, il se reconnecte aussitôt au lieu d'attendre dans le vide.
      if (m.t === 'e' || m.t === 'd') mq.publish(base(this.code) + '/c/' + m.c, JSON.stringify({ t: 'x' }));
      return;
    }
    if (c.mq !== mq || !c.open) return;
    if (m.t === 'x') { this.conns.delete(m.c); c.closeLocal(); } else c.receive(m);
  }

  destroy() {
    this.dead = true;
    window.removeEventListener('online', this.onOnline);
    for (const t of this.timers.values()) clearTimeout(t);
    setTimeout(() => this.mqs.forEach((mq) => mq.close()), 500);
  }
}

// Côté joueur : se connecte à l'hôte par le relais (premier serveur où l'hôte répond). Si le code a été tapé avant
// (relayPrepare), la demande est déjà faite, souvent déjà acceptée : on la reprend.
export function relayConnect(code) {
  const p = prepare;
  if (p && p.code === code) {
    prepare = null;
    if (valable(p)) { p.conn.prepare = true; return p.conn; }
    try { p.conn.close(); } catch { /* */ }
  }
  return ouvrir(code);
}

function ouvrir(code) {
  const conn = new RelayConn(null, null, { c: rid() + rid() });
  conn.close = () => {
    const mq = conn.mq;
    const cid = conn.head.c;
    const sujet = conn.topicIn;
    if (mq) conn.later(() => { mq.publish(base(code) + '/h', JSON.stringify({ c: cid, t: 'x' })); mq.unsubscribe(sujet); rendre(mq); });
    conn.closeLocal();
    arreter();
  };
  // Tous les serveurs relais en même temps (avant : l'un après l'autre, jusqu'à 11 s perdues par serveur
  // injoignable). Un identifiant par serveur ; le premier où l'hôte répond gagne, les autres sont rendus.
  const cles = newKeys(); // calculée pendant que les connexions s'ouvrent
  let left = 0;
  let won = false;
  // Essais qui attendent la réponse de l'hôte : arrêtés dès qu'un serveur gagne ou que la demande est abandonnée
  // (code changé), pour que leurs connexions resservent tout de suite.
  const arrets = new Set();
  const arreter = () => { for (const f of [...arrets]) f(); };
  const lose = () => { if (--left === 0 && !won) { conn.emit('error', { type: 'relay' }); conn.closeLocal(); } };
  const essai = (url, { p, reprise }) => {
    left++;
    (async () => {
      const cid = rid() + rid();
      const sujet = base(code) + '/c/' + cid;
      let mq;
      try { mq = await p; } catch { lose(); return; }
      const keys = await cles;
      if (won || conn.closedOnce) { rendre(mq); lose(); return; }
      let knock = null;
      let secours = null;
      let ciph = null;
      let stop = null;
      const ok = await new Promise((resolve) => {
        stop = () => resolve(false);
        arrets.add(stop);
        const t = setTimeout(() => resolve(false), 8000);
        let answered = false;
        try {
          mq.subscribe(sujet, async (txt) => {
            let m; try { m = JSON.parse(txt); } catch { return; }
            if (m.t === 'ok') {
              if (answered) return; // réponse répétée (on a frappé plusieurs fois)
              answered = true;
              clearTimeout(t);
              if (keys && typeof m.k === 'string') {
                try { ciph = cipher(await sharedKey(keys, m.k, code + '/' + cid)); } catch { resolve(false); return; }
              }
              resolve(true);
              return;
            }
            if (!conn.open || conn.mq !== mq) return;
            if (m.t === 'x') conn.closeLocal();
            else if (m.t === 'p') conn.emit('data', { t: 'away', gone: true }); // l'hôte ferme sa page
            else conn.receive(m);
          });
        } catch { clearTimeout(t); resolve(false); return; }
        // On frappe à la porte tout de suite (le serveur traite l'abonnement avant, les paquets d'une connexion
        // passent dans l'ordre), puis toutes les 2 s : un hôte qui revient (partie reprise) n'entend que les
        // demandes faites après son retour.
        const hello = JSON.stringify({ c: cid, t: 'open', ...(keys ? { k: keys.pub } : {}) });
        const frapper = () => { if (!answered) mq.publish(base(code) + '/h', hello); };
        frapper();
        knock = setInterval(frapper, 2000);
        // Connexion reprise de la réserve : elle a pu mourir sans prévenir (Wi-Fi qui change…). Sans réponse
        // rapide, on essaie aussi ce serveur avec une connexion neuve.
        if (reprise) secours = setTimeout(() => { if (!answered && !won && !conn.closedOnce) essai(url, { p: new Mqtt(url).connect(5000), reprise: false }); }, 1500);
      });
      clearInterval(knock);
      clearTimeout(secours);
      arrets.delete(stop);
      if (!ok || won || conn.closedOnce) {
        // Perdant : l'hôte oublie cette demande (s'il l'a reçue), la connexion resservira peut-être (réserve).
        mq.publish(base(code) + '/h', JSON.stringify({ c: cid, t: 'x' }));
        mq.unsubscribe(sujet);
        rendre(mq);
        lose();
        return;
      }
      won = true;
      conn.head = { c: cid };
      conn.cipher = ciph;
      conn.mq = mq;
      conn.server = url;
      conn.topicOut = base(code) + '/h';
      conn.topicIn = sujet;
      mq.onclose = () => { if (conn.mq === mq) conn.closeLocal(); };
      conn.open = true;
      arreter();
      conn.emit('open');
    })();
  };
  const list = brokers();
  if (!list.length) { left = 1; setTimeout(lose, 0); return conn; }
  for (const url of list) essai(url, prendre(url));
  return conn;
}
