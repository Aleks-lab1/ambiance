// Mode en ligne : salon, hôte faisant autorité, clients, reconnexion.
// Architecture : l'hôte garde l'état complet du jeu. Les clients envoient des
// actions ; l'hôte les applique puis diffuse à chacun SA vue de l'état
// (filtrée : par ex. le mot à dessiner n'est envoyé qu'au dessinateur).
import { h, toast, modal, confirmBox, uid, chip, setText, copyView, shuffle } from '../ui.js';
import { getName, setName, get, set } from '../store.js';
import { CONFIG } from '../config.js';
import { cat, loadGames, onlineGame, jeuLeger, localIdOf } from './catalogue.js';
import { gameById } from '../games/index.js';
import { TELE } from '../veille.js';
import {
  RANGEES, NOMS_ENVIES, ENVIES, rangeeActive, jeuxRangee, rangeesDe, dureeText, joueursText, ligne, majFleches, calm, vt, occupe, ficheVue, rangeeMemes, montrerFiche, cacherFiche,
} from '../rangees.js';
import { vitre, couleursCarte } from '../carte-jeu.js';
import { IC } from '../accueil-scenes.js';
import { playersRange, matchSearch } from '../finder.js';
import { RelayHub, relayConnect, relayCool, sonderHote } from './relay.js';
import { envoyerDirect, assembleur, decouper } from './frag.js';
import { serveursIce, turnWarm, cheminReel } from './turn.js';
import { creerMesurePing, mesureValable, pingPlusLent, niveauPing, texteMs } from './ping.js';
import { pack, unpack, shiftTimes, saveHost, loadHost, clearHost, saveSeat, loadSeat, clearSeat, resumeText, setHosting, hebergeEncore } from './save.js';
import { sfx, buzz } from '../sfx.js';
import { createTvUi } from './tv.js';
import { isSilent, setSilent, hiddenOnlineWhenSilent } from '../silent.js';
import { creerPerso, clePerso, chargerPieces, lirePerso, nettoyerPerso } from '../perso.js';
import { creerPlace } from '../perso-place.js';
import { nouvelOrdre } from '../balade.js';
import { rattraper } from './tele-qualite.js';
import { VERSION, chercherMaj, rechargerMaj, proposerMaj } from '../maj.js';
import { creerMenuDiep } from './diep.js';
import { BOTS_DEFAUT } from '../diep-core.js';

// Classes des boutons dans les menus de jeu en plein écran (Diep.io, Slither.io) qui remplacent la fiche du salon.
const CLS_DIEP = { go: 'dp-menu-go btn-big', pill: 'dp-menu-pill', desc: 'dp-menu-desc' };
const CLS_SLITHER = { go: 'sl-menu-go large', pill: 'sl-menu-pill', desc: 'sl-menu-desc' };

const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ';
const makeCode = () => Array.from({ length: 4 }, () => LETTERS[Math.floor(Math.random() * LETTERS.length)]).join('');
const cleanName = (n) => String(n || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 16) || 'Joueur';

function loadScript(src, globalName) {
  if (window[globalName]) return Promise.resolve(window[globalName]);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => (window[globalName] ? resolve(window[globalName]) : reject(new Error(globalName)));
    s.onerror = () => reject(new Error('Chargement impossible : ' + src));
    document.head.append(s);
  });
}

function peerOptions() {
  // `iceServers` est un getter : PeerJS relit `config` à chaque nouvelle connexion WebRTC, une liste de serveurs TURN arrivée
  // après la création du pair (demande en fond, turn.js) sert donc aux connexions suivantes, sans jamais rien retarder.
  const o = { debug: 1, config: { get iceServers() { return serveursIce(); } } };
  const q = new URLSearchParams(location.search);
  const host = q.get('peerhost') || CONFIG.peerHost;
  if (host) {
    o.host = host;
    o.port = Number(q.get('peerport') || CONFIG.peerPort || 443);
    o.path = q.get('peerpath') || CONFIG.peerPath || '/';
    o.secure = q.has('peersecure') ? q.get('peersecure') !== '0' : (q.get('peerhost') ? o.port === 443 : CONFIG.peerSecure);
  }
  return o;
}

function myPid() {
  let pid = null;
  try { pid = sessionStorage.getItem('ambiance:pid'); } catch { /* ignore */ }
  if (!pid) { pid = uid(); try { sessionStorage.setItem('ambiance:pid', pid); } catch { /* ignore */ } }
  return pid;
}

/** Identifiant de l'écran télé (distinct de celui du joueur sur le même appareil). */
function tvPid() {
  let pid = null;
  try { pid = sessionStorage.getItem('ambiance:tvpid'); } catch { /* ignore */ }
  if (!pid) { pid = 'tv-' + uid(); try { sessionStorage.setItem('ambiance:tvpid', pid); } catch { /* ignore */ } }
  return pid;
}

const joinUrl = (code) => location.origin + location.pathname + location.search + '#/join/' + code;
// QR code affiché par une télé : « /tv » à la fin = le téléphone qui le scanne passe en plein écran (manette).
const tvJoinUrl = (code) => joinUrl(code) + '/tv';
/** Dessine le QR code d'un lien dans `el` (SVG qui suit la taille de l'élément). */
function drawQr(el, url) {
  loadScript('vendor/qrcode.js', 'qrcode').then((qrcode) => {
    const q = qrcode(0, 'M'); q.addData(url); q.make();
    el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
  }).catch(() => el.remove());
}

/** Appelle fn quand le téléphone change de réseau (Wi-Fi ↔ 4G ; navigateurs qui le disent). Renvoie de quoi arrêter. */
function surChangementReseau(fn) {
  const c = typeof navigator !== 'undefined' && navigator.connection;
  if (!c || !c.addEventListener) return () => {};
  let type = c.type;
  const h = () => { if (c.type !== type) { type = c.type; if (type !== 'none') fn(); } }; // « change » arrive aussi quand le débit bouge
  c.addEventListener('change', h);
  return () => c.removeEventListener('change', h);
}

function openPeer(Peer, id) {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, peerOptions()) : new Peer(peerOptions());
    const t = setTimeout(() => { cleanup(); try { peer.destroy(); } catch { /* */ } reject(Object.assign(new Error('timeout'), { type: 'timeout' })); }, 15000);
    const onOpen = () => { cleanup(); resolve(peer); };
    const onErr = (e) => { cleanup(); try { peer.destroy(); } catch { /* */ } reject(e); };
    function cleanup() { clearTimeout(t); peer.off('open', onOpen); peer.off('error', onErr); }
    peer.on('open', onOpen);
    peer.on('error', onErr);
  });
}

/**
 * Ouvre une adresse PeerJS sans faire attendre l'écran : si le serveur public de connexion directe ne répond pas
 * en `ms`, on continue sans lui (le relais marche toujours) et `late` donne le pair s'il finit par répondre.
 * → { peer } | { error } | { late: Promise<peer> }
 */
function quickPeer(Peer, id, ms = 4000) {
  const attempt = openPeer(Peer, id);
  return Promise.race([
    attempt.then((peer) => ({ peer }), (error) => ({ error })),
    new Promise((ok) => setTimeout(() => ok({ late: attempt }), ms)),
  ]);
}

/** Pair PeerJS arrivé en retard : branché sur l'hôte s'il n'en a toujours pas, sinon on réessaie plus tard. */
function lateAttach(host, late, Peer) {
  late.then((p) => { if (host.dead || host.peer) { try { p.destroy(); } catch { /* */ } } else host.attachPeer(p); }, () => host.retryPeer(Peer));
}

/**
 * Une liaison PeerJS passe-t-elle par un serveur TURN ? Lu sur les statistiques WebRTC un peu après l'ouverture (la paire de
 * candidats est alors choisie), puis une 2e fois (elle peut changer). Seulement pour le détail du menu ⋯ : aucun message réseau.
 */
function sonderChemin(conn) {
  if (!conn || conn.relay) return;
  for (const ms of [3000, 15000]) setTimeout(() => { cheminReel(conn).then((c) => { if (c) conn._chemin = c; }); }, ms);
}

function errText(e) {
  const t = e && e.type;
  if (t === 'peer-unavailable') return 'Partie introuvable. Vérifie le code (l\'hôte doit garder l\'appli ouverte).';
  if (t === 'network' || t === 'server-error' || t === 'socket-error' || t === 'socket-closed' || t === 'timeout') return 'Impossible de joindre le serveur de connexion. Vérifie ta connexion Internet.';
  if (t === 'browser-incompatible') return 'Ce navigateur ne permet pas le jeu en ligne.';
  if (t === 'webrtc' || t === 'negotiation-failed' || t === 'relay') return 'Partie introuvable ou injoignable. Vérifie le code et ta connexion Internet (l\'hôte doit garder l\'appli ouverte).';
  return 'Erreur de connexion' + (t ? ` (${t})` : '') + '.';
}

// =====================================================================
// HÔTE
// =====================================================================
// Page de test avec des bots (js/bots/page.js) : appelé une seule fois, avec l'hôte du prochain salon créé.
let surSalon = null;
export function brancherSalon(fn) { surSalon = fn; }

// Patience avec une connexion muette (23 décembre 2026 : « on peut la perdre trop facilement »).
const PATIENCE = {
  doute: 7000,      // joueur : l'hôte ne répond plus au « ping » depuis ce temps → une liaison de secours s'ouvre à côté, sans rien couper
  muet: 20000,      // joueur : toujours rien → liaison comptée comme perdue
  hote: 25000,      // hôte : joueur muet depuis ce temps → sa connexion est fermée (il peut revenir)
  retour: 20000,    // hôte : temps laissé pour revenir avant d'être compté parti
  ailleurs: 45000,  // pareil, pour un joueur sorti de l'appli sans la fermer (il répond à un message, change de page…)
  pause: 5000,      // joueur : l'hôte est sorti un instant → rien ne s'affiche avant ce délai
  bandeau: 3000,    // joueur : une coupure réparée plus vite que ça ne s'affiche pas
  attente: 6000,    // joueur : ce qu'il touche pendant une coupure part au retour de la liaison, si elle revient dans ce délai
};

// Relève de l'hôte (23 décembre 2026) : l'hôte envoie en continu une copie de la partie à 2 joueurs tirés au hasard ; s'il
// disparaît, le premier fait tourner la partie à sa place (même code, mêmes scores). Pas dans un salon créé par la télé.
const RELEVE = {
  ferme: 6000,      // l'hôte a fermé (ou rechargé) la page
  sorti: 8000,      // il a quitté l'appli un moment et ne répond plus
  muet: 25000,      // plus de nouvelles sans prévenir (batterie, appli tuée, plus de réseau)
  suivant: 8000,    // en plus, pour le 2e remplaçant (si le 1er n'est plus là non plus)
  gros: 150000,     // copie plus longue que ça : pas envoyée en continu par le relais public, seulement quand l'hôte sort
};

class Host {
  // saved : partie enregistrée dans le téléphone (save.js) à reprendre, ou rien pour une nouvelle partie.
  // tvHost : cet appareil est la télé du TV Mode. Il fait tourner la partie mais n'est pas un joueur : le chef
  // (room.host, qui choisit les jeux et a les boutons « hôte » des jeux) est le premier téléphone arrivé.
  constructor(peer, code, me, deliver, saved, { tvHost = false, releve = false, onDepose = null } = {}) {
    this.peer = null;
    this.code = code;
    this.me = me;
    this.tvHost = !!(tvHost || (saved && saved.room && saved.room.tvHost));
    this.self = this.tvHost ? null : me.pid; // joueur de cet appareil (aucun pour la télé)
    this.deliver = deliver; // livre un message à l'interface locale de l'hôte
    this.room = this.tvHost
      ? { code, host: null, pick: null, players: [], game: null, votes: {}, tvHost: true, silent: isSilent() }
      : { code, host: me.pid, pick: null, players: [{ pid: me.pid, name: me.name, score: 0, on: true, perso: nettoyerPerso(me.perso) }], game: null, votes: {}, silent: isSilent() };
    this.conns = new Map();
    this.tvs = new Map(); // écrans télé (pid → connexion) : ni joueurs, ni secrets, juste la vue publique
    this.fasts = new Map(); // canaux rapides (pid → connexion non ordonnée) : commandes reçues, flux des jeux en temps réel envoyé
    this.mod = null;
    this.gs = null;
    this.leaving = new Map(); // pid -> minuteur : joueur dont la connexion vient de tomber, pas encore compté comme parti
    this.wokeUntil = 0;
    this.remplacants = []; // pid des joueurs qui ont une copie de la partie
    if (saved) this.restore(saved, releve);
    if (!this.room.mandat) { this.room.mandat = 1; this.room.cle = uid() + uid() + uid(); }
    this.iv = setInterval(() => this.tick(), 250);
    this.hb = setInterval(() => this.heartbeat(), 4000);
    if (peer) this.attachPeer(peer);
    // Les joueurs dont la connexion directe échoue arrivent par le relais.
    this.hub = new RelayHub(code, (conn) => this.attach(conn), (back) => this.resend(back),
      this.tvHost ? null : { n: this.room.mandat, cle: this.room.cle, onDepose: (n) => { if (!this.dead && onDepose) onDepose(n); } });
    // La partie est enregistrée dans le téléphone : si l'appli est fermée (téléphone verrouillé, appli
    // tuée, page rechargée…), l'hôte la reprend au même point. Enregistrement immédiat quand on quitte l'écran.
    // Les joueurs sont prévenus tout de suite (« Alice a quitté l'appli un instant… »).
    this.onHide = () => {
      if (this.dead) return;
      this.cacheA = document.visibilityState === 'hidden' ? Date.now() : 0;
      if (this.cacheA) { this.saveNow(true); this.away(false); } else { this.recheck(); this.broadcast(); }
    };
    this.onOnline = () => { if (!this.dead) this.recheck(); };
    window.addEventListener('online', this.onOnline);
    this.finReseau = surChangementReseau(this.onOnline); // Wi-Fi → 4G : souvent sans événement « online »
    this.onPageHide = () => { if (this.dead) return; this.saveNow(true); this.away(true); };
    document.addEventListener('visibilitychange', this.onHide);
    window.addEventListener('pagehide', this.onPageHide);
    this.saveNow();
  }

  attachPeer(peer) {
    this.peer = peer;
    this.Peer = peer.constructor;
    peer.on('connection', (conn) => this.attach(conn));
    peer.on('disconnected', () => { if (!this.dead) setTimeout(() => { try { if (!this.dead && peer.disconnected) peer.reconnect(); } catch { /* */ } }, 1500); });
    peer.on('error', (e) => console.warn('peer host error', e && e.type));
  }

  /** Reprise : l'adresse directe est encore réservée par l'ancienne session. On réessaie en fond (le relais marche déjà). */
  // On réessaie toute la soirée (de plus en plus espacé) : le serveur public de connexion directe a des ratés.
  retryPeer(Peer, n = 0) {
    if (this.dead || this.peer || this.peerT) return;
    this.Peer = Peer;
    this.peerT = setTimeout(async () => {
      try {
        const peer = await openPeer(Peer, CONFIG.idPrefix + this.code);
        this.peerT = null;
        if (this.dead || this.peer) { try { peer.destroy(); } catch { /* */ } return; }
        this.attachPeer(peer);
      } catch { this.peerT = null; this.retryPeer(Peer, n + 1); }
    }, Math.min(30000, 5000 + 2500 * n));
  }

  /** Reprend une partie enregistrée : joueurs, scores, jeu en cours (minuteurs décalés de la durée de la coupure). */
  restore(saved, releve) {
    const r = unpack(saved.room);
    const ancien = r.host;
    if (releve) r.mandat = (r.mandat || 1) + 1;
    r.code = this.code;
    if (this.self) r.host = this.self; // en TV Mode, le chef reste celui d'avant
    r.votes = r.votes || {};
    for (const p of r.players) if (p.pid === this.self) { p.on = true; p.perso = nettoyerPerso(this.me.perso); }
    this.room = r;
    // Les joueurs qui étaient là ont un moment pour revenir avant d'être comptés comme partis.
    this.graceUntil = Date.now() + (CONFIG.rejoinGrace || 45000);
    if (releve && ancien !== this.self) this.laterGone(ancien, saved.quitte ? 500 : PATIENCE.ailleurs, saved.quitte); // l'ancien hôte : comme tout joueur qui sort
    const mod = r.game && onlineGame(r.game.type);
    this.resumedGame = false;
    if (mod && saved.game && saved.game.gs) {
      try {
        const gs = shiftTimes(unpack(saved.game.gs), saved.at, Date.now() - saved.at);
        if (mod.restore) mod.restore(r, gs, this.api);
        this.mod = mod;
        this.gs = gs;
        this.resumedGame = true;
      } catch (e) { console.warn('reprise du jeu impossible', e); }
    }
    if (!this.resumedGame) { r.game = null; this.mod = null; this.gs = null; }
  }

  /** gone : la page se ferme (rechargement, appli tuée) ; sinon l'appli passe juste en arrière-plan. */
  away(gone) { for (const c of [...this.conns.values(), ...this.tvs.values()]) { if (gone && c.partir) c.partir(); else this.safeSend(c, { t: 'away', gone }); } }

  scheduleSave() {
    if (this.saveT || this.dead) return;
    // Jeux en temps réel (frame) : pack(world) + localStorage bloquent le thread principal ; on espace les sauvegardes
    // automatiques (visibilitychange / pagehide sauvegardent toujours immédiatement si l'hôte quitte l'appli).
    const delai = this.room.game && this.mod && this.mod.frame ? 15000 : 1000;
    this.saveT = setTimeout(() => { this.saveT = null; this.saveNow(); }, delai);
  }

  /**
   * Copie de la partie chez 2 joueurs au hasard (gardés tant qu'ils sont là). `vite` : l'hôte est en train de sortir.
   * Jeux en temps réel (copie lourde) : les joueurs en direct d'abord.
   */
  copier(d, vite) {
    if (this.tvHost || this.dead || window.__sansReleve) return;
    const now = Date.now();
    const la = (pid) => { const c = this.conns.get(pid); return !!(c && c._suc && !c._cache && c.open && now - c._seen < 10000); };
    const avant = this.remplacants.join();
    this.remplacants = this.remplacants.filter(la);
    if (this.remplacants.length < 2) {
      const lourd = this.mod && this.mod.frame;
      const autres = shuffle([...this.conns.keys()].filter((pid) => la(pid) && !this.remplacants.includes(pid)));
      if (lourd) autres.sort((a, b) => (this.conns.get(a).relay ? 1 : 0) - (this.conns.get(b).relay ? 1 : 0));
      this.remplacants.push(...autres.slice(0, 2 - this.remplacants.length));
    }
    if (!this.remplacants.length) return;
    const j = JSON.stringify(d);
    if (j === this.copieJ && avant === this.remplacants.join() && !vite) return; // rien n'a changé
    this.copieJ = j;
    this.remplacants.forEach((pid, rang) => {
      const c = this.conns.get(pid);
      if (c.relay && j.length > RELEVE.gros && !vite) return;
      const m = { t: 'copie', rang, at: now, relais: this.hub.mqs.length > 0, ...d };
      for (const p of decouper(m) || [m]) this.safeSend(c, p); // en morceaux aussi par le relais
    });
  }

  /** Un joueur connecté peut-il prendre la suite tout de suite ? */
  get relayable() { return this.remplacants.some((pid) => ((o) => (o == null ? void 0 : o.open))(this.conns.get(pid))) || [...this.conns.values()].some((c) => c._suc && !c._cache && c.open); }

  /** L'hôte quitte exprès : il passe la main avec une copie toute fraîche. false = personne pour la prendre. */
  transmettre() {
    if (this.dead || this.sansSauvegarde) return false;
    this.saveNow(true); // choisit aussi un remplaçant s'il n'y en a pas encore
    const pid = this.remplacants.find((x) => ((o) => (o == null ? void 0 : o.open))(this.conns.get(x)));
    if (!pid) return false;
    this.sendTo(pid, { t: 'prends', quitte: true });
    // Les autres (et le remplaçant, si sa page est cachée) : comme une page fermée, le 2e remplaçant prend le relais au besoin.
    // Chiffré, donc après la copie (partir() la doublerait).
    for (const c of [...this.conns.values(), ...this.tvs.values()]) this.safeSend(c, { t: 'away', gone: true });
    this.destroy(false, true);
    return true;
  }

  saveNow(vite = false) {
    if (this.dead || this.sansSauvegarde) return;
    clearTimeout(this.saveT); this.saveT = null;
    let game = null;
    if (this.room.game && this.mod) {
      let gs = null;
      try { gs = pack(this.gs); } catch (e) { if (!this.packWarned) { this.packWarned = true; console.warn('partie non enregistrable', e.message); } }
      game = { gs, label: `${this.mod.emoji} ${this.mod.name}` };
    }
    this.lastSave = Date.now();
    const d = { code: this.code, room: pack(this.room), game, n: this.room.players.length };
    saveHost(d);
    if (this.hub) this.copier(d, vite);
  }

  get api() {
    return {
      now: () => Date.now(),
      relay: (op, except) => this.relay(op, except),
      sendTo: (pid, msg) => this.sendTo(pid, msg),
      toastAll: (msg) => this.toastAll(msg),
      // Jeux en temps réel : flux (l'état du monde plusieurs fois par seconde) vers les AUTRES appareils, par le canal
      // rapide s'il est ouvert (un paquet perdu ne bloque pas les suivants), sinon par la connexion normale. L'appareil
      // hôte n'en reçoit rien : son écran lit l'état lui-même (g.partieLocale()).
      flux: (pid, msg) => this.fluxVers(pid, msg),
      rapide: (pid) => this.rapideVers(pid),       // ce joueur (ou cette télé) est-il en direct (sinon par le relais : flux moins souvent) ?
      distant: (pid) => !!pid && pid !== this.self, // vrai si cet appareil n'est pas l'hôte local (évite d'envoyer des deltas à soi-même)
      teles: () => Array.from(this.tvs.keys()),     // écrans télé branchés sur le salon (leurs pid, pour flux et rapide)
    };
  }

  attach(conn) {
    if (conn.metadata && conn.metadata.fast) { this.attachFast(conn); return; }
    conn._seen = Date.now();
    conn.on('data', (m) => {
      conn._seen = Date.now();
      if (m && m.t === 'frag') { m = (conn._asm || (conn._asm = assembleur())).ajouter(m); if (!m) return; } // gros message coupé (frag.js)
      try { this.onData(conn, m); } catch (e) { console.error(e); }
    });
    conn.on('close', () => this.onClose(conn));
    conn.on('error', () => this.onClose(conn));
    sonderChemin(conn);
  }

  /**
   * Canal rapide d'un joueur déjà connecté en direct (WebRTC non ordonné : un paquet perdu ne bloque pas les
   * suivants) : seulement ses commandes de jeu en temps réel (g.vite). Il doit venir du même appareil que sa
   * connexion principale (même adresse PeerJS) ; il ne compte ni pour la présence ni pour les départs.
   */
  attachFast(conn) {
    const pid = String(conn.metadata.fast).slice(0, 40);
    const ancien = this.fasts.get(pid);
    if (ancien && ancien !== conn) { try { ancien.close(); } catch { /* */ } }
    this.fasts.set(pid, conn);
    conn.on('data', (m) => {
      if (!m || m.t !== 'act') return;
      const main = this.conns.get(pid);
      if (!main || main.relay || main.peer !== conn.peer) return;
      main._seen = Date.now();
      try { this.handle(pid, m.a); } catch (e) { console.error(e); }
    });
    conn.on('close', () => { if (this.fasts.get(pid) === conn) this.fasts.delete(pid); });
    conn.on('error', () => { /* */ });
  }

  /** Canal déjà saturé (file WebSocket / chiffrement ou buffer WebRTC) ? Si oui, on saute l'image de flux suivante. */
  congested(conn) {
    if (!conn || !conn.open) return true;
    if (conn.congested) return conn.congested();
    const dc = conn.dataChannel || conn._dc;
    return !!(dc && dc.bufferedAmount > 16384);
  }

  /** Flux d'un jeu en temps réel vers un joueur ou une télé (pas vers cet appareil). Renvoie false si sauté (engorgé). */
  fluxVers(pid, msg) {
    if (!pid || pid === this.self) return false;
    const main = this.conns.get(pid) || this.tvs.get(pid);
    if (!main) return false;
    const f = this.fasts.get(pid);
    if (f && f.open && !main.relay && main.peer === f.peer) {
      if (this.congested(f)) return false;
      try { f.send({ t: 'vite', m: msg }); return true; } catch { /* */ }
    }
    if (this.congested(main)) return false;
    this.safeSend(main, msg);
    return true;
  }

  rapideVers(pid) {
    if (pid === this.self) return true;
    const main = this.conns.get(pid) || this.tvs.get(pid);
    return !!main && !main.relay;
  }

  /** Comment chaque joueur connecté est relié à l'hôte : 'direct' (WebRTC, téléphone à téléphone) ou 'relais' (serveur public). */
  modes() {
    const o = {};
    for (const [pid, c] of this.conns) if (c && c.open !== false) o[pid] = c.relay ? 'relais' : 'direct';
    return o;
  }

  /** Les liaisons « directes » qui passent en fait par un serveur TURN (lu sur la paire de candidats retenue) : { pid: 'turn' }. */
  chemins() {
    const o = {};
    for (const [pid, c] of this.conns) if (c && c.open !== false && !c.relay && c._chemin === 'turn') o[pid] = 'turn';
    return o;
  }

  /** Retient la dernière mesure d'aller-retour rapportée par le joueur de cette connexion (ms, valeur nettoyée). */
  noterPing(conn, r) {
    const ms = mesureValable(r);
    if (!ms) return;
    for (const [pid, c] of this.conns) {
      if (c !== conn) continue;
      if (!this.rtts) this.rtts = new Map();
      this.rtts.set(pid, { ms, t: Date.now() });
      return;
    }
  }

  /** Dernier aller-retour de chaque joueur connecté : { pid: ms } (rien pour qui n'a pas rapporté de mesure depuis 15 s). */
  pings() {
    const o = {};
    if (!this.rtts) return o;
    const now = Date.now();
    for (const [pid, v] of this.rtts) {
      const c = this.conns.get(pid);
      if (c && c.open !== false && now - v.t < 15000) o[pid] = v.ms;
    }
    return o;
  }

  onData(conn, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') {
      // Le « pong » reprend le numéro du « ping » (le joueur y lit son aller-retour). Le joueur rapporte aussi sa dernière
      // mesure (r) : l'hôte garde celle de chacun pour afficher le plus lent (aucun message de plus).
      this.safeSend(conn, Number.isFinite(m.i) ? { t: 'pong', i: m.i } : { t: 'pong' });
      this.noterPing(conn, m.r);
      conn._cache = !!m.c;
      return;
    }
    if (m.t === 'ecran') { if (conn._tv) this.versEcran(conn, m); return; }
    if (m.t === 'hello') {
      let pid = String(m.pid || '').slice(0, 40);
      if (!pid || pid === this.self) return;
      // Le joueur se présente par le relais ET en direct (essayés en même temps) : la connexion du « hello » le plus
      // récent gagne (n), même si le relais, plus lent, arrive après. Sans n (ancienne version) : la dernière arrivée.
      const prev = (m.tv ? this.tvs : this.conns).get(pid);
      if (prev && prev !== conn && prev.open && !prev._closed && typeof m.n === 'number' && typeof prev._n === 'number' && m.n < prev._n) {
        conn._replaced = true; try { conn.close(); } catch { /* */ }
        return;
      }
      conn._n = typeof m.n === 'number' ? m.n : undefined;
      // Retiré par le chef : son téléphone ne revient pas tout seul. Ensuite, il peut revenir avec le code.
      const exclus = this.room.exclus;
      if (!m.tv && exclus && pid in exclus) {
        if (!exclus[pid] || Date.now() - exclus[pid] < 5000) {
          exclus[pid] = exclus[pid] || Date.now();
          conn._replaced = true;
          this.safeSend(conn, { t: 'welcome', pid, name: cleanName(m.name), mandat: this.room.mandat, v: VERSION }); // il n'écoute qu'après l'accueil
          this.exclure(conn);
          return;
        }
        delete exclus[pid];
      }
      conn._suc = !!m.suc && !m.tv; // sait prendre la relève de l'hôte
      if (m.tv) { this.addTv(conn, pid); return; }
      let p = this.room.players.find((x) => x.pid === pid);
      if (!p) {
        // Même prénom qu'un joueur parti (appli rouverte depuis un autre onglet, Safari → appli installée…) :
        // c'est sûrement lui, il retrouve sa place et ses points. « Parti » = sans connexion, même s'il n'est
        // pas encore compté comme parti (on lui laisse quelques secondes pour revenir, voir onClose).
        const nm = cleanName(m.name).toLowerCase();
        p = this.room.players.find((x) => x.pid !== this.self && x.name.toLowerCase() === nm && !this.conns.has(x.pid) && (!x.on || this.leaving.has(x.pid) || this.graceUntil)) || null;
        if (p) pid = p.pid;
      }
      if (!p) {
        if (this.room.players.length >= CONFIG.maxPlayers) {
          this.safeSend(conn, { t: 'bye', reason: 'La partie est complète.' });
          setTimeout(() => conn.close(), 400);
          return;
        }
        let name = cleanName(m.name);
        const base = name;
        let i = 2;
        while (this.room.players.some((x) => x.name.toLowerCase() === name.toLowerCase())) name = `${base} ${i++}`;
        p = { pid, name, score: 0, on: true };
        this.room.players.push(p);
        this.toastAll(`👋 ${p.name} a rejoint la partie`, pid);
        if (this.room.game && this.mod.onJoin) this.mod.onJoin(this.room, this.gs, pid, this.api);
      } else {
        p.on = true; // sans message : son personnage se réveille
      }
      p.perso = nettoyerPerso(m.perso); // son personnage (js/perso.js) : seulement des valeurs connues
      if (this.leaving.has(pid)) { clearTimeout(this.leaving.get(pid)); this.leaving.delete(pid); }
      const old = this.conns.get(pid);
      if (old && old !== conn) { old._replaced = true; try { old.close(); } catch { /* */ } }
      conn._pid = pid;
      this.conns.set(pid, conn);
      this.ensureLeader();
      this.safeSend(conn, { t: 'welcome', pid, name: p.name, mandat: this.room.mandat, v: VERSION });
      this.noterVersion(conn, m.v);
      this.broadcast();
      if (this.room.game && this.mod.onSync) this.mod.onSync(this.room, this.gs, pid, this.api);
      return;
    }
    if (m.t === 'act' && conn._pid && this.conns.get(conn._pid) === conn) this.handle(conn._pid, m.a);
    if (m.t === 'leave') conn._left = true; // le joueur quitte exprès : compté comme parti tout de suite
  }

  /** Un joueur n'a pas la même version de l'appli que moi : si c'est la mienne qui est en retard, on me propose de recharger (le salon reprend). */
  noterVersion(conn, v) {
    if (v === VERSION) return;
    // Version d'avant le 1er janvier 2027 : son téléphone ne sait pas se mettre à jour tout seul.
    if (typeof v !== 'string') { this.safeSend(conn, { t: 'toast', msg: '✨ Ton appli n\'est pas à jour : ferme-la, puis rouvre-la.' }); return; }
    if (this.majVue) return;
    this.majVue = true;
    chercherMaj().then((r) => { if (r === 'prete' && !this.dead) proposerMaj(); }); // « enroute » : app.js le propose à la fin du téléchargement
  }

  /** Une télé demande l'image du jeu en vidéo (dessinée par ce téléphone) : js/online/diffusion.js, chargé à la première demande. */
  versEcran(conn, m) {
    if (this.tvHost || typeof m.k !== 'string') return;
    if (this.emetteur) { this.emetteur.message(conn, m); return; }
    if (this.emetteurFile) { this.emetteurFile.push([conn, m]); return; }
    this.emetteurFile = [[conn, m]];
    import('./diffusion.js').then((D) => {
      const file = this.emetteurFile; this.emetteurFile = null;
      if (this.dead) return;
      this.emetteur = D.creerEmetteur(this, (c, x) => this.safeSend(this.tvs.get(c._pid) || c, x)); // sa liaison du moment (relais, puis directe)
      for (const [c, x] of file) this.emetteur.message(c, x);
    }).catch(() => { this.emetteurFile = null; });
  }

  /** Un écran télé se branche : il reçoit la vue publique (jamais les secrets d'un joueur). */
  addTv(conn, pid) {
    const old = this.tvs.get(pid);
    if (old && old !== conn) { old._replaced = true; try { old.close(); } catch { /* */ } }
    conn._pid = pid;
    conn._tv = true;
    this.tvs.set(pid, conn);
    this.safeSend(conn, { t: 'welcome', pid, tv: true, mandat: this.room.mandat, v: VERSION });
    // Le dessin en cours (seulement pour les jeux qui le montrent à la télé).
    if (this.room.game && this.mod && this.mod.tvRelay && this.mod.onSync) { try { this.mod.onSync(this.room, this.gs, pid, this.api); } catch (e) { console.error(e); } }
    this.broadcast();
  }

  onClose(conn) {
    if (conn._replaced || conn._closed) return;
    conn._closed = true;
    if (conn._tv) {
      if (this.emetteur) this.emetteur.partie(conn);
      if (this.tvs.get(conn._pid) === conn) { this.tvs.delete(conn._pid); this.broadcast(); }
      return;
    }
    const pid = conn._pid;
    if (!pid || this.conns.get(pid) !== conn) return;
    this.conns.delete(pid);
    // Une connexion qui tombe revient souvent toute seule en quelques secondes (téléphone verrouillé un instant,
    // Wi-Fi qui change, hôte qui sort de veille) : le joueur n'est compté comme parti que s'il ne revient pas.
    if (conn._left) this.markGone(pid, true);
    else if (!this.leaving.has(pid)) this.laterGone(pid, Math.max(this.delaiRetour(pid, conn), this.wokeUntil - Date.now()));
  }

  /** Temps laissé pour revenir : plus long pour qui est juste allé sur une autre page (son dernier « ping » le disait). */
  delaiRetour(pid, conn) {
    const ms = conn._cache ? PATIENCE.ailleurs : PATIENCE.retour;
    if (pid === this.room.host) this.delaiChef = ms;
    return ms;
  }

  laterGone(pid, wait, expres = false) {
    clearTimeout(this.leaving.get(pid));
    const t = setTimeout(() => {
      this.napCheck(); // la page sort peut-être de veille : wake() a alors repoussé ce départ
      if (this.leaving.get(pid) !== t) return;
      this.leaving.delete(pid);
      if (!this.dead && !this.conns.has(pid)) this.markGone(pid, expres);
    }, wait);
    this.leaving.set(pid, t);
  }

  /** Appelé par chaque minuteur : un trou de plus de 3 s = la page dormait (voir wake). */
  napCheck() {
    const now = Date.now();
    const gap = this.lastAlive ? now - this.lastAlive : 0;
    this.lastAlive = now;
    if (gap > 3000) this.wake(gap - 250);
  }

  /** expres : il a touché « Quitter ». Sinon (appli fermée, plus de réseau) : aucun message, son personnage s'endort. */
  markGone(pid, expres = false) {
    const p = this.room.players.find((x) => x.pid === pid);
    if (!p || !p.on) return;
    p.on = false;
    if (expres) this.toastAll(`👋 ${p.name} a quitté la partie`);
    if (this.room.game && this.mod && this.mod.onLeave) { try { this.mod.onLeave(this.room, this.gs, pid, this.api); } catch (e) { console.error(e); } }
    this.ensureLeader();
    this.broadcast();
  }

  /**
   * La page a été mise en veille (appli en arrière-plan, écran éteint, télé en veille…) : plus aucun minuteur n'a
   * tourné pendant `gap` ms. Personne n'est mis dehors pour ça : chacun a un délai pour se manifester, les
   * minuteurs du jeu reprennent là où ils en étaient (comme une pause), et les connexions sont vérifiées.
   */
  wake(gap) {
    const now = Date.now();
    for (const c of [...this.conns.values(), ...this.tvs.values()]) c._seen = now;
    this.wokeUntil = now + 45000;
    for (const pid of [...this.leaving.keys()]) this.laterGone(pid, 45000);
    if (this.graceUntil) this.graceUntil = Math.max(this.graceUntil, now + 45000);
    if (this.room.game && this.gs && gap > 0) { try { shiftTimes(this.gs, now - gap, gap); } catch (e) { console.warn(e); } }
    this.recheck();
    this.broadcast();
  }

  /** Vérifie les liaisons vers le serveur de connexion directe et les relais (retour de veille, réseau revenu). */
  recheck() {
    if (this.dead) return;
    this.hub.wake();
    const peer = this.peer;
    if (peer && peer.destroyed && this.Peer) { this.peer = null; this.retryPeer(this.Peer); }
    else if (peer && peer.disconnected && Date.now() - (this.peerTry || 0) > 8000) {
      this.peerTry = Date.now();
      try { peer.reconnect(); } catch { /* */ }
    }
  }

  /** TV Mode : il faut toujours un chef connecté (le premier arrivé ; s'il part, le suivant prend la relève). */
  ensureLeader() {
    if (!this.tvHost) return;
    const cur = this.room.players.find((x) => x.pid === this.room.host);
    if (cur && cur.on) return;
    const next = this.room.players.find((x) => x.on);
    if (!next || next.pid === this.room.host) return;
    this.room.host = next.pid;
    this.toastAll(`👑 ${next.name} est le chef : il choisit les jeux`);
  }

  heartbeat() {
    this.napCheck();
    const now = Date.now();
    // Liaison au serveur de connexion directe perdue (il coupe parfois) : on la rétablit, sinon les nouveaux venus
    // et ceux qui reviennent ne pourraient plus se connecter qu'en relais.
    if (this.peer && (this.peer.disconnected || this.peer.destroyed)) this.recheck();
    for (const conn of [...this.conns.values(), ...this.tvs.values()]) {
      if (now - conn._seen > PATIENCE.hote) { try { conn.close(); } catch { /* */ } this.onClose(conn); }
    }
    // Après une reprise : ceux qui ne sont pas revenus à temps sont comptés comme partis.
    if (this.graceUntil && now > this.graceUntil) {
      this.graceUntil = 0;
      let changed = false;
      for (const p of this.room.players) {
        if (p.on && p.pid !== this.self && !this.conns.has(p.pid)) {
          p.on = false; changed = true;
          if (this.room.game && this.mod && this.mod.onLeave) { try { this.mod.onLeave(this.room, this.gs, p.pid, this.api); } catch (e) { console.error(e); } }
        }
      }
      if (changed) { this.ensureLeader(); this.broadcast(); }
    }
    // TV Mode : un chef qui n'est plus connecté depuis 20 s (par ex. il n'est pas revenu après le rechargement
    // de la télé) passe la main à un joueur connecté.
    if (this.tvHost && this.room.host) {
      if (this.conns.has(this.room.host)) this.leaderGone = 0;
      else if (!this.leaderGone) this.leaderGone = now;
      else if (now - this.leaderGone > (this.delaiChef || PATIENCE.retour)) {
        const next = this.room.players.find((x) => x.on && this.conns.has(x.pid));
        if (next) {
          this.room.host = next.pid; this.leaderGone = 0;
          this.toastAll(`👑 ${next.name} est le chef : il choisit les jeux`);
          this.broadcast();
        }
      }
    }
    // Pendant un jeu, les minuteurs avancent sans forcément tout renvoyer : on enregistre régulièrement.
    // Jeux en temps réel (frame) : pack(world) + localStorage gèlent la boucle 60 FPS, on espace à 30 s (et immédiat à la mise en veille).
    const saveEvery = this.room.game && !(this.mod && this.mod.frame) ? 4000 : 30000;
    if (now - (this.lastSave || 0) > saveEvery) this.saveNow();
  }

  /** Même action du même joueur moins de `ms` après la précédente ? (salon : balade, sauts) */
  tropVite(pid, quoi, ms) {
    const k = pid + ':' + quoi, now = Date.now();
    const freins = this.freins || (this.freins = new Map());
    if (now - (freins.get(k) || 0) < ms) return true;
    freins.set(k, now);
    return false;
  }

  handle(pid, a) {
    if (!a || typeof a !== 'object') return;
    const isHost = pid === this.room.host;
    switch (a.type) {
      case 'lobby:pick':
        if (isHost && !(this.room.silent && hiddenOnlineWhenSilent(a.game))) { this.room.pick = a.game; this.broadcast(); }
        return;
      case 'lobby:vote': {
        // Chaque joueur vote pour le jeu qu'il veut (toucher encore = retirer son vote). Le chef décide.
        if (this.room.game || !this.room.players.some((x) => x.pid === pid)) return;
        if (!a.game || !jeuLeger(a.game) || this.room.votes[pid] === a.game || (this.room.silent && hiddenOnlineWhenSilent(a.game))) delete this.room.votes[pid];
        else this.room.votes[pid] = a.game;
        this.broadcast();
        return;
      }
      case 'lobby:silent':
        // Mode « Sans parler » (le chef) : les jeux où il faut parler sont cachés, leurs votes retirés.
        if (isHost && !this.room.game) {
          this.room.silent = !!a.v;
          if (this.room.silent) {
            for (const [p, gid] of Object.entries(this.room.votes)) if (hiddenOnlineWhenSilent(gid)) delete this.room.votes[p];
            if (this.room.pick && hiddenOnlineWhenSilent(this.room.pick)) this.room.pick = null;
          }
          this.broadcast();
        }
        return;
      case 'lobby:go': {
        // Salon : le joueur a touché le sol, son personnage y va (js/balade.js : tout le monde le voit au même endroit).
        const p = this.room.players.find((x) => x.pid === pid);
        const n = (v) => typeof v === 'number' && Number.isFinite(v);
        if (this.room.game || !p || !n(a.x) || !n(a.y) || this.tropVite(pid, 'go', 250)) return;
        const balade = this.room.balade || (this.room.balade = {});
        balade[pid] = nouvelOrdre(pid, balade[pid], a.x, a.y, Date.now());
        this.broadcast();
        return;
      }
      case 'lobby:hop': {
        // Salon : un joueur a touché un personnage (le sien ou un autre) : il saute, chez tout le monde.
        if (this.room.game || !this.room.players.some((x) => x.pid === pid) || !this.room.players.some((x) => x.pid === a.pid && x.on) || this.tropVite(pid, 'hop', 300)) return;
        const sauts = this.room.sauts || (this.room.sauts = {});
        sauts[a.pid] = (sauts[a.pid] || 0) + 1;
        this.broadcast();
        return;
      }
      case 'lobby:profil': {
        // Le joueur a changé son personnage et / ou son prénom (écran « Ton personnage » ouvert depuis le salon).
        // Le personnage est seulement dessiné : il peut changer à tout moment (valeurs nettoyées, comme à l'arrivée).
        // Le prénom, lui, peut être copié dans l'état d'un jeu en cours : seulement au salon, et jamais le même qu'un autre.
        const p = this.room.players.find((x) => x.pid === pid);
        if (!p || this.tropVite(pid, 'profil', 400)) return;
        let change = false;
        if (a.perso && typeof a.perso === 'object') {
          const np = nettoyerPerso(a.perso);
          if (clePerso(np) !== clePerso(p.perso)) { p.perso = np; change = true; }
        }
        if (!this.room.game && typeof a.name === 'string' && a.name.replace(/[<>\s]/g, '')) {
          const base = cleanName(a.name);
          let name = base;
          let i = 2;
          while (this.room.players.some((x) => x.pid !== pid && x.name.toLowerCase() === name.toLowerCase())) name = `${base} ${i++}`;
          if (name !== p.name) {
            const avant = p.name;
            p.name = name;
            change = true;
            this.toastAll(`✏️ ${avant} s'appelle maintenant ${name}`, pid);
          }
        }
        if (change) this.broadcast();
        return;
      }
      case 'lobby:start':
        if (isHost) this.startGame(a.game, a.settings);
        return;
      case 'lobby:restart':
        if (isHost && this.room.game) this.startGame(this.room.game.type, this.room.game.settings);
        return;
      case 'lobby:end':
        if (isHost) { this.room.game = null; this.gs = null; this.mod = null; this.broadcast(); }
        return;
      case 'kick':
        if (isHost && a.pid && a.pid !== pid && a.pid !== this.self) {
          const p = this.room.players.find((x) => x.pid === a.pid);
          if (!p) return;
          const c = this.conns.get(a.pid);
          // Son téléphone peut encore frapper à la porte tout seul (page endormie, liaison de secours) : refusé (voir « hello »).
          (this.room.exclus || (this.room.exclus = {}))[a.pid] = c ? Date.now() : 0;
          if (c) { c._replaced = true; this.exclure(c); }
          this.conns.delete(a.pid);
          clearTimeout(this.leaving.get(a.pid)); this.leaving.delete(a.pid);
          delete this.room.votes[a.pid];
          if (this.room.balade) delete this.room.balade[a.pid];
          // Pour le jeu, c'est un départ comme un autre ; il sort de la liste ensuite.
          const etait = p.on;
          p.on = false;
          if (etait && this.room.game && this.mod.onLeave) { try { this.mod.onLeave(this.room, this.gs, a.pid, this.api); } catch (e) { console.error(e); } }
          this.room.players = this.room.players.filter((x) => x.pid !== a.pid);
          this.broadcast();
        }
        return;
      default: break;
    }
    if (this.room.game && this.mod) {
      try {
        if (this.mod.action(this.room, this.gs, pid, a, this.api)) this.broadcast();
      } catch (e) { console.error(e); }
    }
  }

  /** Le chef l'a retiré : on le lui dit, puis on ferme. */
  exclure(c) {
    this.safeSend(c, { t: 'bye', reason: 'L\'hôte t\'a retiré de la partie.' });
    setTimeout(() => { try { c.close(); } catch { /* */ } }, 400);
  }

  startGame(type, settings) {
    const mod = onlineGame(type);
    if (!mod) { if (!cat.ready) loadGames().then(() => { if (!this.dead) this.startGame(type, settings); }, () => {}); return; } // télé : jeux pas encore chargés
    // Jeux réservés au TV Mode (tvOnly) : c'est la télé qui doit faire tourner la partie.
    if (mod.tvOnly && !this.room.tvHost) {
      this.sendTo(this.room.host, { t: 'toast', msg: `📺 ${mod.name} se joue en TV Mode : c'est la télé qui crée le salon.` });
      return;
    }
    if (this.room.silent && hiddenOnlineWhenSilent(type)) {
      this.sendTo(this.room.host, { t: 'toast', msg: `🔕 ${mod.name} se joue à voix haute : désactive le mode sans parler pour y jouer.` });
      return;
    }
    const active = this.room.players.filter((p) => p.on);
    if (active.length < mod.minPlayers) {
      this.sendTo(this.room.host, { t: 'toast', msg: `Il faut au moins ${mod.minPlayers} joueurs connectés pour ce jeu.` });
      return;
    }
    // On retire les joueurs partis depuis longtemps.
    this.room.players = this.room.players.filter((p) => p.on);
    this.room.players.forEach((p) => { p.score = 0; });
    this.room.votes = {};
    this.ensureLeader();
    // Mode sans parler : le jeu reçoit `silent` dans ses réglages (version écrite).
    const s = { ...mod.defaults, ...(settings || {}), silent: !!this.room.silent };
    this.mod = mod;
    this.room.pick = type;
    this.room.game = { type, settings: s };
    this.gs = mod.init(this.room, s, this.api);
    this.broadcast();
    this.saveNow(); // copie de la nouvelle partie chez les remplaçants
  }

  tick() {
    this.napCheck();
    // Jeu en temps réel et page cachée mais pas endormie (ordinateur, autre onglet) : le jeu est figé (plus d'images), alors
    // que nos réponses font croire que tout va bien. On passe la main soi-même.
    if (this.cacheA && this.remplacants.length && this.mod && this.mod.frame && Date.now() - this.cacheA > RELEVE.sorti) {
      this.cacheA = Date.now(); // redit dans 8 s si besoin
      this.saveNow(true);
      this.sendTo(this.remplacants[0], { t: 'prends' });
    }
    if (this.room.game && this.mod && this.mod.tick) {
      try { if (this.mod.tick(this.room, this.gs, this.api)) this.broadcast(); } catch (e) { console.error(e); }
    }
    if (this.room.game && this.mod && this.mod.frame && !this.raf) this.startFrames();
  }

  /**
   * Jeux en temps réel (mod.frame, ex. Dans la foule) : la partie avance à chaque image de l'écran, pas
   * seulement 4 fois par seconde. frame(room, s, dt, api) renvoie true quand il faut renvoyer la vue à tous.
   * La boucle s'arrête d'elle-même quand le jeu change (et se met en pause quand la page est cachée).
   */
  startFrames() {
    let last = performance.now();
    const loop = (ts) => {
      if (this.dead || !this.room.game || !this.mod || !this.mod.frame) { this.raf = 0; return; }
      this.raf = requestAnimationFrame(loop);
      const ecoule = (ts - last) / 1000, gs = this.gs;
      last = ts;
      // Image en retard : le jeu avance de tout le temps passé (par tranches), il ne ralentit plus avec l'affichage.
      try {
        if (rattraper(ecoule, (dt) => (this.gs === gs && this.room.game ? this.mod.frame(this.room, gs, dt, this.api) : null))) this.broadcast();
      } catch (e) { console.error(e); }
    };
    this.raf = requestAnimationFrame(loop);
  }

  viewFor(pid) {
    const r = this.room;
    return {
      code: r.code, host: r.host, pick: r.pick, tvs: this.tvs.size, tvHost: !!r.tvHost, suite: this.remplacants.length > 0, votes: r.votes || {}, silent: !!r.silent,
      balade: r.game ? {} : r.balade || {}, sauts: r.sauts || {},
      players: r.players.map((p) => ({ pid: p.pid, name: p.name, score: p.score, on: p.on, perso: p.perso, oups: p.oups || 0 })),
      game: r.game ? { type: r.game.type, settings: r.game.settings, v: this.mod.view(r, this.gs, pid) } : null,
    };
  }

  /**
   * Vue de la télé : uniquement ce que tout le monde a le droit de voir. Un jeu qui a un écran télé fournit
   * tv(room, s) ; sinon la télé affiche un écran commun (jeu en cours, classement, podium à la fin).
   */
  viewForTv() {
    const r = this.room;
    let v = null;
    if (r.game && this.mod) {
      try { v = this.mod.tv ? this.mod.tv(r, this.gs) : { ended: !!this.gs && (this.gs.phase === 'end' || this.gs.over === true) }; } catch (e) { console.error(e); v = {}; }
    }
    return {
      tv: true, code: r.code, host: r.host, pick: r.pick, tvs: this.tvs.size, tvHost: !!r.tvHost, suite: this.remplacants.length > 0, votes: r.votes || {}, silent: !!r.silent,
      balade: r.game ? {} : r.balade || {}, sauts: r.sauts || {},
      players: r.players.map((p) => ({ pid: p.pid, name: p.name, score: p.score, on: p.on, perso: p.perso, oups: p.oups || 0 })),
      game: r.game ? { type: r.game.type, special: !!(this.mod && this.mod.tv), v } : null,
    };
  }

  /** Connexions par le relais qui reprennent (serveur revenu) : elles ont pu rater des messages, on renvoie l'écran. */
  resend(back) {
    if (this.dead) return;
    const now = Date.now();
    for (const c of back) {
      c._seen = now;
      if (c._tv) this.safeSend(c, { t: 'state', now, room: this.viewForTv() });
      else if (c._pid && this.conns.get(c._pid) === c) this.safeSend(c, { t: 'state', now, room: this.viewFor(c._pid) });
    }
  }

  safeSend(conn, msg) { try { if (conn.open) envoyerDirect(conn, msg); } catch (e) { console.warn('send', e); } }

  broadcast() {
    const now = Date.now();
    const plus = this.cacheA ? { cache: 1 } : {}; // page cachée : elle peut s'endormir d'un instant à l'autre
    for (const [pid, c] of this.conns) this.safeSend(c, { t: 'state', now, ...plus, room: this.viewFor(pid) });
    if (this.tvs.size) { const tv = this.viewForTv(); for (const c of this.tvs.values()) this.safeSend(c, { t: 'state', now, ...plus, room: tv }); }
    // Écran de cet appareil : la vue de son joueur, ou celle de la télé (TV Mode). Copiée comme si elle passait par le
    // réseau (copyView) : sinon elle partage les tableaux de l'état, et un écran qui compare avec la vue d'avant
    // (« un essai de plus ? ») ne voit rien changer chez l'hôte. Sauf les jeux en temps réel (frame) : leur télé lit
    // le monde lui-même à chaque image.
    const mine = this.self ? this.viewFor(this.self) : this.viewForTv();
    this.deliver({ t: 'state', now, room: this.self || !(this.mod && this.mod.frame) ? copyView(mine) : mine });
    this.scheduleSave();
  }

  relay(op, except) {
    for (const [pid, c] of this.conns) if (pid !== except) this.safeSend(c, { t: 'draw', op });
    // La télé ne reçoit ce qui est relayé que des jeux qui le permettent (tvRelay) : traits de Je dessine, réactions du Téléphone dessiné.
    if (this.mod && this.mod.tvRelay) for (const c of this.tvs.values()) this.safeSend(c, { t: 'draw', op });
    if (this.self ? except !== this.self : this.mod && this.mod.tvRelay) this.deliver({ t: 'draw', op });
  }

  sendTo(pid, msg) {
    if (pid && pid === this.self) { this.deliver(copyView(msg)); return; }
    const c = this.conns.get(pid) || this.tvs.get(pid);
    if (c) this.safeSend(c, msg);
  }

  toastAll(msg, except) {
    for (const [pid, c] of [...this.conns, ...this.tvs]) if (pid !== except) this.safeSend(c, { t: 'toast', msg });
    if (!this.self || except !== this.self) this.deliver({ t: 'toast', msg });
  }

  send(a) { if (this.self) this.handle(this.self, a); }

  // keep = garder la partie enregistrée (fermeture involontaire) ; sinon l'hôte a quitté : plus rien à reprendre.
  // cede = un autre joueur est devenu l'hôte : la partie continue sans nous, personne n'est prévenu d'une fin.
  destroy(keep, cede = false) {
    if (keep) this.saveNow(); else if (!this.sansSauvegarde) clearHost();
    this.dead = true;
    if (this.emetteur) this.emetteur.destroy();
    clearInterval(this.iv);
    clearInterval(this.hb);
    if (this.raf) cancelAnimationFrame(this.raf);
    clearTimeout(this.saveT);
    clearTimeout(this.peerT);
    document.removeEventListener('visibilitychange', this.onHide);
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('online', this.onOnline);
    this.finReseau();
    for (const t of this.leaving.values()) clearTimeout(t);
    for (const c of [...this.conns.values(), ...this.tvs.values()]) { if (cede) setTimeout(() => { try { c.close(); } catch { /* */ } }, 350); else this.safeSend(c, { t: 'bye', reason: 'L\'hôte a fermé la partie.' }); }
    this.hub.destroy();
    setTimeout(() => { try { this.peer && this.peer.destroy(); } catch { /* */ } }, 400);
  }
}

// =====================================================================
// CLIENT
// =====================================================================
class Client {
  // peer : pair PeerJS déjà ouvert, ou null (il peut arriver plus tard : setPeer).
  // Connexion : le relais et la connexion directe sont essayés EN MÊME TEMPS. Le relais répond en général en
  // 1 à 2 s : on joue tout de suite avec lui. Si la connexion directe s'ouvre ensuite (même Wi-Fi…), on passe
  // dessus sans rien couper (plus rapide). Avant : 4 s d'attente du serveur PeerJS + 8 s d'essai direct, puis
  // seulement le relais (jusqu'à 12 s et plus en 4G).
  // mandat : numéro du dernier hôte connu (un hôte plus ancien qui se réveille est refusé) ; onReleve(copie) : à moi d'être l'hôte.
  constructor(peer, code, me, deliver, onStatus, { mandat = 0, onReleve = null } = {}) {
    this.mandat = mandat;
    this.onReleve = onReleve;
    this.copie = null;           // copie de la partie, si l'hôte m'a choisi comme remplaçant
    this.nouvelles = Date.now(); // dernières nouvelles de l'hôte en service
    this.depart = '';            // il a prévenu : 'sorti' (appli quittée) ou 'ferme' (page fermée)
    this.suite = false;          // quelqu'un peut-il prendre sa relève ?
    this.peer = null;
    this.code = code;
    this.me = me;
    this.deliver = deliver;
    this.onStatus = onStatus;
    this.conn = null;   // connexion en service (accueillie par l'hôte)
    this.tries = new Set(); // essais en cours (relais, direct)
    this.dead = false;
    this.attempts = 0;
    this.helloN = 0;
    this.lastMsg = Date.now();
    this.welcomed = false;
    this.lastErr = null;
    this.pingN = 0; this.pingAt = new Map(); this.mesure = creerMesurePing(); // aller-retour jusqu'à l'hôte (ping.js)
    this.file = []; // actions touchées pendant une coupure, envoyées au retour de la liaison
    let vu = Date.now();
    this.garde = setInterval(() => {
      if (Date.now() - vu > 4000) this.nouvelles = Date.now(); // cette page dormait : le silence ne prouve rien
      vu = Date.now();
      this.veiller();
    }, 1000);
    if (peer) this.setPeer(peer);
    let dernier = Date.now();
    this.ping = setInterval(() => {
      if (this.dead) return;
      // Ce minuteur est très en retard : c'est CETTE page qui dormait (écran verrouillé, autre appli). Le silence ne
      // prouve rien : on vérifie la liaison au lieu de la croire perdue (avant : reconnexion à chaque déverrouillage).
      const trou = Date.now() - dernier;
      dernier = Date.now();
      if (trou > 9000) { this.reveil(); return; }
      if (this.conn && this.conn.open) this.envoyerPing(this.conn);
      const quiet = Date.now() - this.lastMsg;
      // L'hôte a prévenu qu'il quittait l'appli un instant : sa page dort, elle ne répond plus. On garde la
      // connexion ouverte (elle repart souvent telle quelle à son retour) au lieu d'en ouvrir de nouvelles.
      const waitHost = this.hostAway && this.conn && this.conn.open && quiet < 75000;
      if (this.welcomed && quiet > PATIENCE.muet && !this.rt && !waitHost) { this.lost(true); return; }
      if (this.welcomed && this.conn && this.conn.open && !this.hostAway && Date.now() - this.conn._in > PATIENCE.doute) this.secourir();
      // L'hôte est sorti et un remplaçant prend la relève : on frappe à la porte, c'est lui qui répondra.
      if (this.hostAway && this.suite && Date.now() - this.nouvelles > RELEVE.sorti) this.secourir(true);
      // Liaison au serveur de connexion directe perdue : on la rétablit (utile pour passer en direct).
      if (this.peer && this.peer.disconnected && !this.peer.destroyed) { try { this.peer.reconnect(); } catch { /* */ } }
      // Resté sur le relais (ex. serveur PeerJS lent au départ) : on retente le direct toutes les 30 s sans rien couper.
      if (this.welcomed && this.conn && this.conn.relay && this.peer && !this.peer.disconnected && !this.peer.destroyed && !this.tries.size) {
        const now = Date.now();
        if (now - (this.lastDirectTry || 0) > 30000) { this.lastDirectTry = now; this.tryDirect(); }
      }
    }, 4000);
    // Retour dans l'appli (téléphone déverrouillé) ou retour du réseau : on vérifie tout de suite la connexion.
    this.onVis = () => {
      if (!this.welcomed) return;
      if (document.visibilityState !== 'visible') { if (!this.ferme && this.conn && this.conn.open) this.envoyerPing(this.conn); return; }
      this.ferme = false;
      if (this.lostAt) this.lostAt = Date.now();
      this.reveil();
    };
    this.onOnline = () => { if (this.welcomed) this.check(); };
    this.finReseau = surChangementReseau(this.onOnline);
    // Page fermée : l'hôte voit la connexion se fermer tout de suite, au lieu d'attendre qu'elle soit muette.
    this.onPageHide = () => { this.ferme = true; if (this.conn && this.conn.open) { try { this.conn.close(); } catch { /* */ } } };
    window.addEventListener('pagehide', this.onPageHide);
    document.addEventListener('visibilitychange', this.onVis);
    window.addEventListener('online', this.onOnline);
  }

  /** Le pair PeerJS est prêt (il peut arriver après le relais) : on essaie la connexion directe en fond. */
  setPeer(peer) {
    if (this.dead || this.peer) { if (peer !== this.peer) { try { peer.destroy(); } catch { /* */ } } return; }
    this.peer = peer;
    peer.on('error', (e) => {
      if (this.dead) return;
      const t = e && e.type;
      // Hôte introuvable en direct, serveur coupé… : l'essai direct en cours échoue (le relais continue).
      if (t === 'peer-unavailable' || t === 'network' || t === 'disconnected' || t === 'server-error' || t === 'socket-error' || t === 'webrtc') {
        for (const c of [...this.tries]) if (c._kind === 'direct') this.giveUp(c, e);
      }
    });
    peer.on('disconnected', () => { if (!this.dead) setTimeout(() => { try { if (!this.dead && peer.disconnected && !peer.destroyed) peer.reconnect(); } catch { /* */ } }, 1000); });
    peer.on('open', () => { if (!this.dead && this.conn && this.conn.relay) this.tryDirect(); }); // serveur retrouvé
    if (!this.conn || this.conn.relay || this.tries.size) this.tryDirect();
  }

  /** Envoie un « ping » numéroté (l'heure d'envoi est gardée : le « pong » qui revient donne l'aller-retour, voir `mesurerPong`).
   * Il porte aussi la dernière mesure (r), que l'hôte retient pour montrer le joueur le plus lent. */
  envoyerPing(conn) {
    const i = ++this.pingN;
    this.pingAt.set(i, performance.now());
    if (this.pingAt.size > 8) this.pingAt.delete(this.pingAt.keys().next().value);
    const r = this.mesure.ms();
    const c = document.visibilityState === 'hidden' ? { c: 1 } : {}; // appli pas à l'écran : pas un bon remplaçant de l'hôte
    try { conn.send(r ? { t: 'ping', i, r, ...c } : { t: 'ping', i, ...c }); } catch { /* */ }
  }

  /** Le « pong » d'un ping numéroté est revenu : aller-retour jusqu'à l'hôte (liaison en service seulement). */
  mesurerPong(m) {
    if (!Number.isFinite(m.i)) return; // ancienne version de l'hôte : pas de numéro, pas de mesure
    const t0 = this.pingAt.get(m.i);
    if (t0 === undefined) return;
    this.pingAt.delete(m.i);
    this.mesure.ajouter(performance.now() - t0);
  }

  /** Aller-retour jusqu'à l'hôte, en ms (médiane des dernières mesures) ; 0 tant qu'on n'a pas de mesure. */
  get ms() { return this.mesure.ms(); }

  /** Cette page sort de veille : le silence d'avant ne compte pas, on vérifie. */
  reveil() {
    if (!this.welcomed) return;
    this.lastMsg = this.nouvelles = Date.now();
    if (this.conn) this.conn._in = Date.now();
    this.check();
  }

  /** Je suis un remplaçant : l'hôte a-t-il disparu ? On demande d'abord sur les relais si un hôte répond encore. */
  async veiller() {
    const c = this.copie;
    if (!c || this.dead || this.sonde || !this.onReleve || document.visibilityState !== 'visible' || window.__sansReleve) return;
    const delai = (this.depart === 'ferme' ? RELEVE.ferme : this.depart === 'sorti' ? RELEVE.sorti : c.relais ? RELEVE.muet : Infinity) + c.rang * RELEVE.suivant;
    const muet = () => !this.dead && this.copie === c && Date.now() - this.nouvelles >= delai;
    if (!muet()) return;
    this.sonde = true;
    const r = await sonderHote(this.code, c.room.cle);
    this.sonde = false;
    if (!muet()) return;
    if (r === 'libre') this.onReleve(c);
    else this.nouvelles = Date.now() - delai + 5000; // on redemande dans 5 s
  }

  /** La liaison en service a-t-elle donné des nouvelles récemment ? */
  saine() { return !!(this.conn && this.conn.open && Date.now() - this.conn._in < PATIENCE.doute); }

  /**
   * Liaison douteuse : une liaison de secours par le relais (tous les serveurs) s'ouvre À CÔTÉ, sans couper la première.
   * La première des deux qui répond sert : une panne se répare le plus souvent sans que rien ne s'affiche.
   */
  secourir(absent = false) {
    if (this.dead || this.rt || (this.hostAway && !absent)) return;
    for (const c of this.tries) if (c._kind === 'relay') return; // déjà en cours
    this.wire(relayConnect(this.code), 'relay', 30000);
  }

  /** Connexion encore vivante ? Un « ping » sans réponse en 2 s ouvre une liaison de secours ; toujours rien en 10 s : perdue. */
  check() {
    if (this.dead || this.rt) return;
    const conn = this.conn;
    if (!(conn && conn.open)) { if (!this.tries.size) this.lost(); return; }
    if (this.hostAway) return; // l'hôte dort : il ne répondra pas, inutile de tout recommencer
    const sent = Date.now();
    this.envoyerPing(conn);
    if (conn.probe) conn.probe();
    clearTimeout(this.checkT);
    const muette = () => !this.dead && this.conn === conn && conn._in <= sent && !this.hostAway;
    this.checkT = setTimeout(() => {
      if (!muette()) return;
      if (Date.now() - sent > 6000) { this.check(); return; } // la page s'est rendormie entre-temps
      conn._in = 0; // plus « saine » : la liaison de secours a le droit de la remplacer
      this.secourir();
      this.checkT = setTimeout(() => { if (muette()) this.lost(true); }, 8000);
    }, 2000);
  }

  connect() {
    return new Promise((resolve, reject) => {
      this.firstResolve = resolve;
      this.firstReject = reject;
      this.open();
    });
  }

  /** (Re)connexion : relais tout de suite, et connexion directe en même temps si le pair PeerJS est prêt. */
  open() {
    if (this.dead) return;
    this.closeFast();
    if (this.conn) { this.conn._stale = true; try { this.conn.close(); } catch { /* */ } }
    this.conn = null;
    for (const c of [...this.tries]) { c._stale = true; try { c.close(); } catch { /* */ } }
    this.tries.clear();
    this.lastMsg = Date.now();
    this.wire(relayConnect(this.code), 'relay', 30000);
    this.tryDirect();
  }

  tryDirect() {
    if (this.dead || !this.peer || this.peer.destroyed || this.peer.disconnected) return;
    if (this.conn && !this.conn.relay && this.conn.open) return; // déjà en direct
    for (const c of this.tries) if (c._kind === 'direct') return; // essai déjà en cours
    let conn;
    try { conn = this.peer.connect(CONFIG.idPrefix + this.code, { reliable: true, serialization: 'json' }); } catch { return; }
    if (conn) this.wire(conn, 'direct', CONFIG.directTimeout || 15000);
  }

  /** Un essai échoue (délai, fermeture, hôte introuvable) : on continue avec les autres, ou on abandonne. */
  giveUp(conn, err) {
    if (!this.tries.has(conn)) return;
    this.tries.delete(conn);
    clearTimeout(conn._t);
    conn._stale = true; try { conn.close(); } catch { /* */ }
    // Demande faite d'avance (code tapé, relayPrepare) que l'hôte ne reconnaît plus (page rechargée, appli fermée un
    // moment depuis) : on recommence aussitôt avec une neuve au lieu d'annoncer un échec.
    if (err && conn.prepare && conn._hello && !this.welcomed && !this.dead) { this.wire(relayConnect(this.code), 'relay', 30000); return; }
    if (err && (!this.lastErr || err.type === 'peer-unavailable')) this.lastErr = err;
    this.settle();
  }

  /** Plus aucun essai en cours et rien en service : reconnexion plus tard (déjà venu) ou échec (première fois). */
  settle() {
    if (this.dead || this.tries.size) return;
    if (this.conn && this.conn.open && !this.conn._stale) return;
    if (this.welcomed) this.retryLater();
    else this.fail(this.lastErr || { type: 'relay' });
  }

  wire(conn, kind, ms) {
    conn._kind = kind;
    this.tries.add(conn);
    conn._t = setTimeout(() => { if (!conn.open) this.giveUp(conn, { type: kind === 'relay' ? 'relay' : 'webrtc' }); }, ms);
    conn.on('open', () => {
      clearTimeout(conn._t);
      if (this.dead || conn._stale) { try { conn.close(); } catch { /* */ } return; }
      // Le relais s'ouvre alors qu'une connexion directe se présente déjà (ou est en service) : inutile.
      if (kind === 'relay' && (this.saine() || [...this.tries].some((c) => c._kind === 'direct' && c._hello))) { this.giveUp(conn); return; }
      // Une connexion directe s'ouvre : les essais de relais pas encore présentés à l'hôte sont abandonnés.
      if (kind === 'direct') for (const c of [...this.tries]) if (c._kind === 'relay' && !c._hello) { this.tries.delete(c); c._stale = true; try { c.close(); } catch { /* */ } }
      conn._hello = true;
      // n : l'hôte garde toujours la connexion du « hello » le plus récent (le relais est plus lent que le direct).
      this.helloN = Math.max(this.helloN + 1, Date.now());
      conn._hn = this.helloN;
      conn.send({ t: 'hello', pid: this.me.pid, name: this.me.name, n: this.helloN, v: VERSION, ...(this.me.tv ? { tv: true } : { perso: this.me.perso, suc: 1 }) });
      // L'hôte répond tout de suite au « hello ». Sans réponse (hôte parti entre-temps, demande faite d'avance devenue
      // vieille), on n'attend pas indéfiniment sur « Connexion à la partie… ».
      clearTimeout(conn._t);
      conn._t = setTimeout(() => { if (conn !== this.conn) this.giveUp(conn, { type: kind === 'relay' ? 'relay' : 'webrtc' }); }, conn.prepare ? 6000 : 12000);
    });
    conn.on('data', (m) => {
      if (conn._stale || this.dead) return;
      this.lastMsg = conn._in = Date.now();
      if (!m || typeof m !== 'object') return;
      if (m.t === 'frag') { m = (conn._asm || (conn._asm = assembleur())).ajouter(m); if (!m) return; } // gros message coupé (frag.js)
      if (m.t === 'welcome') {
        // Ancien hôte qui se réveille sans savoir qu'un autre a pris la relève : on ne retourne pas chez lui.
        const n = Number.isInteger(m.mandat) ? m.mandat : 1;
        if (n < this.mandat) { this.giveUp(conn, { type: 'relay' }); return; }
        if (n > this.mandat) { this.mandat = n; this.copie = null; }
        this.adopt(conn);
      }
      if (conn !== this.conn) return; // pas (encore) la connexion en service
      this.hostAway = m.t === 'away';
      this.nouvelles = Date.now();
      if (m.t === 'away') this.depart = m.gone ? 'ferme' : 'sorti';
      else if (m.t === 'welcome' || (m.t === 'state' && !m.cache)) this.depart = ''; // un dernier écran envoyé en sortant ne compte pas
      if (m.t === 'state') this.suite = !!(m.room && m.room.suite);
      if (m.t === 'copie') { if (m.room && m.room.cle && typeof m.at === 'number') this.copie = m; return; }
      if (m.t === 'prends') { if (this.copie && this.onReleve && document.visibilityState === 'visible' && !window.__sansReleve) this.onReleve(m.quitte ? { ...this.copie, quitte: true } : this.copie); return; }
      if (m.t === 'pong') this.mesurerPong(m);
      if (m.t === 'welcome') {
        this.welcomed = true; this.attempts = 0; this.lostAt = 0;
        this.onStatus('online');
        this.viderFile();
        this.envoyerPing(conn); // première mesure tout de suite (sinon on attendrait le prochain ping, 4 s)
        if (this.firstResolve) { this.firstResolve(m); this.firstResolve = null; this.firstReject = null; }
      }
      if (m.t === 'bye') { this.byeReason = m.reason; }
      if (m.t === 'away') {
        this.onStatus('away');
        // La page de l'hôte se ferme : la connexion va tomber, on passe tout de suite en reconnexion.
        if (m.gone) { setTimeout(() => { if (this.conn === conn && !this.dead) { conn._stale = true; try { conn.close(); } catch { /* */ } this.lost(); } }, 300); }
        return;
      }
      this.deliver(m);
    });
    conn.on('close', () => {
      clearTimeout(conn._t);
      if (conn._stale || this.dead) return;
      if (conn !== this.conn) { this.giveUp(conn, { type: kind === 'relay' ? 'relay' : 'webrtc' }); return; }
      if (this.byeReason) this.onStatus('closed', this.byeReason);
      else if (this.welcomed) this.lost();
      else this.settle();
    });
    conn.on('error', () => { /* géré par close */ });
  }

  /** L'hôte a accueilli cette connexion : elle passe en service (la précédente, s'il y en a une, est refermée). */
  adopt(conn) {
    if (conn === this.conn) return;
    // L'hôte garde la connexion du « hello » le plus récent : un accueil plus ancien, arrivé en retard, ne compte plus.
    if (this.conn && this.conn.open && conn._hn < this.conn._hn) { this.giveUp(conn); return; }
    this.tries.delete(conn);
    clearTimeout(conn._t);
    const old = this.conn;
    this.conn = conn;
    this.mesure.reset(); this.pingAt.clear(); // autre liaison (direct / relais) : autre aller-retour
    if (old) { old._stale = true; setTimeout(() => { try { old.close(); } catch { /* */ } }, 500); }
    // En direct : le relais encore en attente ne sert plus.
    if (!conn.relay) for (const c of [...this.tries]) if (c._kind === 'relay') { this.tries.delete(c); c._stale = true; try { c.close(); } catch { /* */ } }
    console.info(conn.relay ? 'Connexion par le relais.' : old ? 'Connexion directe établie : on quitte le relais.' : 'Connexion directe établie.');
    if (conn.relay) this.closeFast(); else this.openFast();
    sonderChemin(conn);
  }

  /** Canal rapide (non ordonné) pour les commandes des jeux en temps réel, ouvert une fois en direct. */
  openFast() {
    if (this.dead || !this.peer || this.peer.destroyed || this.peer.disconnected || this.fastTry || (this.fast && this.fast.open)) return;
    let f;
    try { f = this.peer.connect(CONFIG.idPrefix + this.code, { reliable: false, serialization: 'json', metadata: { fast: this.me.pid } }); } catch { return; }
    if (!f) return;
    this.fastTry = f;
    const t = setTimeout(() => { if (!f.open) { try { f.close(); } catch { /* */ } } }, 15000);
    f.on('open', () => {
      clearTimeout(t);
      if (this.dead || this.fastTry !== f) { try { f.close(); } catch { /* */ } return; }
      this.fast = f;
      console.info('Canal rapide ouvert (commandes des manettes).');
    });
    // L'hôte y envoie le flux des jeux en temps réel ({ t: 'vite', m } : l'état du monde, plusieurs fois par seconde).
    f.on('data', (m) => {
      if (this.dead || this.fast !== f || !m || m.t !== 'vite' || !m.m || typeof m.m !== 'object') return;
      this.lastMsg = Date.now();
      this.deliver(m.m);
    });
    f.on('close', () => { clearTimeout(t); if (this.fast === f) this.fast = null; if (this.fastTry === f) this.fastTry = null; });
    f.on('error', () => { /* géré par close */ });
  }

  closeFast() {
    const f = this.fastTry || this.fast;
    this.fast = null; this.fastTry = null;
    if (f) { try { f.close(); } catch { /* */ } }
  }

  /** Message de cet écran à l'hôte (télé : vidéo du jeu, voir diffusion.js). */
  envoyer(m) { if (this.conn && this.conn.open) { try { envoyerDirect(this.conn, m); return true; } catch (e) { /* */ } } return false; }

  /** Commande de jeu en temps réel : par le canal rapide s'il est ouvert, sinon comme d'habitude. */
  sendFast(a) {
    const f = this.fast;
    if (f && f.open && this.conn && !this.conn.relay && this.conn.open) { try { f.send({ t: 'act', a }); return true; } catch { /* */ } }
    if (this.conn && this.conn.open) { try { envoyerDirect(this.conn, { t: 'act', a }); return true; } catch { /* */ } }
    return false;
  }

  get rapide() { return !!(this.fast && this.fast.open && this.conn && !this.conn.relay); }
  /** Comment ce téléphone est relié à l'hôte : 'direct', 'relais' ou '' (pas encore connecté). */
  get mode() { return this.conn && this.conn.open ? (this.conn.relay ? 'relais' : 'direct') : ''; }
  /** `'turn'` si la liaison directe est en fait acheminée par un serveur TURN (sinon ''). */
  get chemin() { return this.conn && this.conn.open && !this.conn.relay && this.conn._chemin === 'turn' ? 'turn' : ''; }

  fail(e) {
    if (this.firstReject) { this.firstReject(e); this.firstReject = null; this.destroy(); }
  }

  /** Liaison perdue. Une liaison de secours déjà en route continue (sauf `tout` : elle n'a rien donné, on repart de zéro). */
  lost(tout = false) {
    if (this.dead) return;
    if (!this.lostAt) this.lostAt = Date.now();
    this.onStatus('reconnecting');
    if (!tout && [...this.tries].some((c) => c._kind === 'relay')) {
      this.closeFast();
      if (this.conn) { this.conn._stale = true; try { this.conn.close(); } catch { /* */ } this.conn = null; }
      return; // elle répond (adopt), ou échoue (giveUp → settle → nouvel essai)
    }
    this.retryLater();
  }

  // Premier essai tout de suite, puis de plus en plus espacés. On attend l'hôte jusqu'à CONFIG.hostWait (15 min) : son téléphone peut être verrouillé, ou il reprend la partie.
  retryLater() {
    if (this.dead || !this.welcomed || this.rt) return;
    this.attempts++;
    if (!this.lostAt) this.lostAt = Date.now();
    if (Date.now() - this.lostAt > (CONFIG.hostWait || 300000)) {
      this.onStatus('closed', `L'hôte ne répond plus. S'il reprend la partie, tu pourras la rejoindre avec le code ${this.code} : tu retrouveras tes points.`, true);
      return;
    }
    this.onStatus('reconnecting');
    this.rt = setTimeout(() => {
      this.rt = null;
      if (this.dead) return;
      try { if (this.peer && this.peer.disconnected && !this.peer.destroyed) this.peer.reconnect(); } catch { /* */ }
      this.open();
    }, this.attempts === 1 ? 100 : Math.min(1000 * (this.attempts - 1), 5000));
  }

  send(a) {
    if (this.conn && this.conn.open) { try { envoyerDirect(this.conn, { t: 'act', a }); return true; } catch { /* */ } }
    // Coupure en cours de réparation : l'action part au retour de la liaison (la même touchée deux fois ne compte qu'une fois).
    if (this.welcomed && !this.hostAway && Date.now() - (this.lostAt || Date.now()) < PATIENCE.attente) {
      const j = JSON.stringify(a);
      if (this.file.length < 20 && !(this.file.length && this.file[this.file.length - 1].j === j)) this.file.push({ a, j, t: Date.now() });
      return true;
    }
    toast('Connexion en cours… réessaie dans un instant');
    return false;
  }

  /** La liaison est revenue : ce qui a été touché pendant la coupure part, sauf ce qui est trop vieux. */
  viderFile() {
    const f = this.file;
    this.file = [];
    for (const x of f) if (Date.now() - x.t < PATIENCE.attente) this.send(x.a);
  }

  // releve : on devient l'hôte (on ne « part » pas).
  destroy(releve = false) {
    this.dead = true;
    clearInterval(this.ping);
    clearInterval(this.garde);
    clearTimeout(this.rt);
    clearTimeout(this.checkT);
    document.removeEventListener('visibilitychange', this.onVis);
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('pagehide', this.onPageHide);
    this.finReseau();
    for (const c of this.tries) { clearTimeout(c._t); try { c.close(); } catch { /* */ } }
    this.tries.clear();
    this.closeFast();
    // On part exprès : l'hôte le sait tout de suite (sinon il attendrait notre retour quelques secondes).
    try { if (!releve && this.conn && this.conn.open) this.conn.send({ t: 'leave' }); } catch { /* */ }
    try { this.conn && this.conn.close(); } catch { /* */ }
    setTimeout(() => { try { this.peer && this.peer.destroy(); } catch { /* */ } }, 200);
  }
}

// =====================================================================
// INTERFACE
// =====================================================================
/** Appelé par l'accueil quand on ouvre Online ou TV Mode : ce qui est long à charger l'est pendant qu'on choisit. */
export function prechauffer(tele = false) {
  turnWarm(); // identifiants TURN (rien sans CONFIG.turnUrl)
  if (tele && TELE.test(navigator.userAgent)) return; // télé : le salon s'affiche d'abord, les jeux se chargent ensuite (start)
  loadGames().catch(() => { /* réessayé au moment de créer ou rejoindre */ });
}

export function start(ctx) {
  const { root, opts } = ctx;
  // Écran télé : rejoint la partie comme un écran (pas comme un joueur), affiche la vue publique en grand.
  const tvMode = !!opts.tv;
  const me = tvMode ? { pid: tvPid(), name: 'Écran télé', tv: true } : { pid: myPid(), name: getName(), perso: lirePerso() };
  let tvUi = null;
  let tvHostMode = false; // cet appareil est la télé du TV Mode et fait tourner la partie
  const asTv = () => { tvHostMode = true; Object.assign(me, { pid: tvPid(), name: 'Écran télé', tv: true }); };
  const isLeader = () => !!room && !!me.pid && room.host === me.pid; // le chef : choisit les jeux, a les boutons « hôte »
  let net = null;
  let isHost = false;
  let room = null;
  let offset = 0;
  let view = null;       // vue du jeu montée
  let viewType = null;
  let lobby = null;      // éléments du salon
  let status = 'online';
  let bandeauT = 0, coupeA = 0; // coupure en cours : depuis quand, et minuteur avant de l'afficher
  let hostAway = false; // l'hôte a prévenu qu'il quittait l'appli
  const pendingDraw = [];
  const pendingMsgs = [];

  // ---------- Sortie ----------
  // Pas d'écran d'entrée ici : on crée ou rejoint un salon depuis les feuilles de l'accueil (js/accueil.js), et le
  // prénom d'un invité est demandé par app.js (entrerAvecPrenom). Un salon fini ou introuvable y ramène.
  function sortir() {
    if (closed) return;
    ctx.setGuard(null);
    fermerProfil(false);
    ctx.versAccueil(tvMode || me.tv || opts.viaTv ? 'tv' : 'online');
  }
  /** Le salon ne s'ouvre pas : on dit pourquoi, avec de quoi réessayer. */
  async function echec(e, refaire, rejoint) {
    if (closed) return;
    ctx.setGuard(null);
    const encore = await modal({
      title: rejoint ? 'Impossible d\'entrer' : 'Impossible d\'ouvrir le salon', content: h('p', null, errText(e)),
      actions: [{ label: rejoint ? 'Changer de code' : 'Fermer', value: false }, { label: 'Réessayer', value: true, primary: true }],
    });
    if (closed) return;
    if (encore) refaire(); else sortir();
  }

  function header(extra) {
    return h('div', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Retour', onclick: leave }, '←'),
      h('span', { class: 'emo' }, tvMode ? '📺' : '🌐'),
      h('h1', null, room ? h('span', { class: 'mot-salon' }, 'Salon ') : tvMode ? 'TV Mode' : 'Online', room ? h('span', { class: 'code' }, room.code) : null),
      extra || null);
  }

  function busy(text) {
    fermerProfil(false);
    root.replaceChildren(header(), h('div', { class: 'big-center sal-attente', 'data-m': tvMode || me.tv || opts.viaTv ? 'tv' : 'online' }, h('div', { class: 'hero-emo' }, '📡'), h('h2', null, text), h('p', null, 'Quelques secondes…')));
  }

  async function getPeer() {
    turnWarm(); // identifiants TURN demandés en fond (rien sans CONFIG.turnUrl) pendant que PeerJS se charge
    return loadScript('vendor/peerjs.min.js', 'Peer');
  }

  // tvHost : la télé du TV Mode crée le salon (elle n'est pas un joueur, le premier téléphone arrivé est le chef).
  async function createRoom({ tvHost = false } = {}) {
    if (tvHost) asTv();
    busy(tvHost ? 'Préparation de la télé…' : 'Création du salon…');
    try {
      const games = tvHost && !opts.game ? Promise.resolve() : loadGames(); // déjà en route depuis l'affichage de l'écran ; une télé montre le salon sans l'attendre
      games.catch(() => { /* attendu plus bas */ });
      const Peer = await getPeer();
      await games;
      let peer = null, code = null, late = null;
      for (let i = 0; i < 4 && !peer && !late; i++) {
        code = makeCode();
        const r = await quickPeer(Peer, CONFIG.idPrefix + code);
        if (r.peer) peer = r.peer;
        else if (r.late) late = r.late; // serveur lent : le salon s'ouvre avec le relais, le direct suivra
        // Serveur de connexion directe injoignable : la partie passe par le relais (et on réessaie en fond).
        else if (r.error.type !== 'unavailable-id') { console.warn('PeerJS indisponible, relais seul', r.error && r.error.type); break; }
      }
      isHost = true;
      net = new Host(peer, code, me, hostDeliver, null, { tvHost, onDepose });
      if (surSalon) { const brancher = surSalon; surSalon = null; brancher(net); }
      relayCool();
      if (late) lateAttach(net, late, Peer);
      else if (!peer) net.retryPeer(Peer);
      setHosting(code);
      ctx.setGuard(tvHost ? 'Fermer la télé ? La partie sera fermée pour tout le monde.' : questionQuitter);
      net.broadcast();
      if (opts.game) {
        lobbyPick = opts.game;
        lobbySettings[opts.game] = {
          ...(((o) => (o == null ? void 0 : o.defaults))(onlineGame(opts.game)) || {}),
          ...(opts.levels ? { levels: opts.levels } : {}),
          ...(opts.mode ? { mode: opts.mode } : {}),
          ...(opts.count != null ? { count: opts.count } : {}),
        };
        net.send({ type: 'lobby:pick', game: opts.game });
      }
    } catch (e) {
      console.warn(e);
      echec(e, () => createRoom({ tvHost }));
    }
  }

  // L'hôte revient (appli rouverte, page rechargée…) : même code, mêmes joueurs, mêmes scores, jeu en cours.
  async function resumeRoom(saved) {
    busy(`Reprise de la partie ${saved.code}…`);
    const code = saved.code;
    if (saved.room.tvHost) asTv();
    else {
      const hostP = (saved.room.players || []).find((p) => p.pid === saved.room.host);
      me.pid = saved.room.host;
      if (hostP) me.name = hostP.name;
    }
    try { await loadGames(); } catch (e) { echec(e, () => resumeRoom(saved)); return; }
    let Peer = null, peer = null, late = null;
    try {
      Peer = await getPeer();
      // L'adresse directe peut rester réservée quelques instants par l'ancienne session.
      for (let i = 0; i < 2 && !peer && !late; i++) {
        const r = await quickPeer(Peer, CONFIG.idPrefix + code);
        if (r.peer) peer = r.peer;
        else if (r.late) late = r.late;
        else if (r.error.type !== 'unavailable-id') break;
        else await new Promise((ok) => setTimeout(ok, 1500));
      }
    } catch (e) { console.warn('PeerJS indisponible, relais seul', e && e.type); }
    isHost = true;
    net = new Host(peer, code, me, hostDeliver, saved, { onDepose });
    relayCool();
    setHosting(code);
    if (late) lateAttach(net, late, Peer);
    else if (!peer && Peer) net.retryPeer(Peer);
    ctx.setGuard(tvHostMode ? 'Fermer la télé ? La partie sera fermée pour tout le monde.' : questionQuitter);
    lobbyPick = net.room.pick;
    net.broadcast();
    toast(net.resumedGame ? '🔁 Partie reprise ! Les joueurs reviennent automatiquement.' : '🔁 Partie reprise au salon : les joueurs reviennent automatiquement.', 3500);
  }

  // L'hôte a disparu et j'ai la copie de sa partie : mon téléphone la fait tourner à sa place (même code).
  function prendreLaReleve(client, copie) {
    if (net !== client || client.dead) return;
    const { code } = client;
    client.destroy(true);
    clearSeat();
    fermerProfil(false);
    destroyView(); lobby = null; fermerFiche(true);
    onStatus('online');
    held = null; clearTimeout(heldT);
    const ancien = (copie.room.players || []).find((p) => p.pid === copie.room.host);
    isHost = true;
    net = new Host(null, code, me, hostDeliver, copie, { releve: true, onDepose });
    const hote = net;
    getPeer().then((Peer) => { if (net === hote) hote.retryPeer(Peer); }, () => { /* relais seul */ });
    setHosting(code);
    ctx.setGuard(questionQuitter);
    lobbyPick = net.room.pick;
    net.broadcast();
    toast('👑 C\'est toi l\'hôte maintenant : garde l\'appli ouverte !', 5000);
  }

  // Je reviens, mais un autre joueur est devenu l'hôte entre-temps : je rejoins la partie comme joueur.
  function onDepose(n) {
    if (!isHost || !net || closed) return;
    const { code } = net;
    net.destroy(false, true);
    net = null;
    setHosting(null);
    destroyView(); lobby = null; fermerFiche(true);
    toast('👑 La partie a continué : un autre joueur est devenu l\'hôte.', 4000);
    joinRoom(code, n);
  }

  async function joinRoom(code, mandat = 0) {
    busy(`Connexion à la partie ${code}…`);
    // Déjà venu dans cette partie avec ce téléphone : même identifiant, l'hôte nous rend notre place.
    const seat = !tvMode && loadSeat(code);
    if (seat) me.pid = seat.pid;
    let client = null;
    try {
      const games = tvMode ? Promise.resolve() : loadGames();
      games.catch(() => { /* attendu plus bas */ });
      // Messages arrivés avant la fin du chargement des jeux : gardés, puis livrés dans l'ordre.
      let ready = false;
      const early = [];
      isHost = false;
      // Connexion tout de suite par le relais ; le serveur PeerJS (connexion directe) est contacté en même temps,
      // sans l'attendre : si la connexion directe s'ouvre ensuite, le téléphone passe dessus tout seul.
      client = net = new Client(null, code, me, (m) => { if (ready) onMessage(m); else early.push(m); }, onStatus,
        { mandat, onReleve: tvMode ? null : (copie) => prendreLaReleve(client, copie) });
      getPeer().then((Peer) => openPeer(Peer, null)).then(
        (p) => { if (net === client && !client.dead) client.setPeer(p); else { try { p.destroy(); } catch { /* */ } } },
        (e) => console.warn('PeerJS indisponible, relais seul', e && e.type));
      await Promise.all([client.connect(), games]);
      relayCool(); // dans le salon : les connexions préparées en trop sont refermées
      ready = true;
      for (const m of early.splice(0)) onMessage(m);
      ctx.setGuard(tvMode ? 'Quitter l\'écran télé ?' : 'Quitter la partie ?');
    } catch (e) {
      console.warn(e);
      if (client && !client.dead) client.destroy();
      if (net === client) net = null;
      echec(e, () => joinRoom(code), true);
    }
  }

  // keepSeat : la partie existe peut-être encore (hôte injoignable) → on garde sa place pour revenir.
  function onStatus(s, reason, keepSeat) {
    if (s === 'relay') { if (!room) busy('Connexion directe impossible : passage par le relais…'); return; }
    status = s;
    if (s === 'away') hostAway = true; else if (s !== 'reconnecting') hostAway = false;
    const banner = root.querySelector('.conn-banner.live');
    const coupe = s === 'reconnecting' || s === 'away';
    if (!coupe) { clearTimeout(bandeauT); bandeauT = 0; coupeA = 0; }
    else if (!coupeA) coupeA = Date.now();
    const patience = hostAway ? PATIENCE.pause : PATIENCE.bandeau;
    if (coupe && !banner && Date.now() - coupeA < patience) {
      // Coupure courte, hôte sorti un instant : rien ne s'affiche tant que ça ne dure pas.
      clearTimeout(bandeauT);
      bandeauT = setTimeout(() => { bandeauT = 0; if (net && (status === 'reconnecting' || status === 'away')) onStatus(status); }, patience - (Date.now() - coupeA) + 50);
      return;
    }
    if (s === 'reconnecting' || s === 'away') {
      const hostName = room && ((o) => (o == null ? void 0 : o.name))(room.players.find((p) => p.pid === room.host));
      const text = hostAway
        ? (room && room.suite ? '⏳ Petite pause… la partie reprend dans quelques secondes.' : `⏳ On attend ${hostName || 'l\'hôte'}… la partie reprendra toute seule.`)
        : '📶 Connexion à l\'hôte perdue… on réessaie. La partie reprendra toute seule.';
      if (banner) setText(banner, text);
      else if (room && (tvMode || tvHostMode)) root.prepend(h('div', { class: 'conn-banner live' }, text));
      else if (room) root.insertBefore(h('div', { class: 'conn-banner live' }, text), root.children[1] || null);
    } else if (banner) banner.remove();
    if (s === 'closed') {
      if (!keepSeat) clearSeat();
      if (net) { net.destroy(); net = null; }
      room = null;
      destroyView();
      lobby = null; fermerFiche(true);
      ctx.setGuard(null);
      modal({ title: 'Partie terminée', content: h('p', null, reason || 'La connexion a été perdue.'), actions: [{ label: 'OK', value: true, primary: true }] });
      sortir();
    }
  }

  // ---------- Messages ----------
  function onMessage(m) {
    if (!m) return;
    switch (m.t) {
      case 'state':
        offset = m.now - Date.now();
        if (!isHost && !tvMode && Date.now() - seatAt > 60000) { seatAt = Date.now(); saveSeat(m.room.code, me.pid); }
        if (status === 'away') onStatus('online');
        show(m.room);
        break;
      case 'draw':
        if (tvMode || tvHostMode) { if (tvUi) tvUi.onDraw(m.op); break; }
        if (view && view.onDraw) view.onDraw(m.op); else if (pendingDraw.length < 500) pendingDraw.push(m.op);
        break;
      case 'toast':
        toast(m.msg);
        break;
      case 'bye':
        onStatus('closed', m.reason);
        break;
      case 'welcome':
        if (m.name && m.name !== me.name) me.name = m.name;
        if (m.v && m.v !== VERSION && !autreVersion) { autreVersion = true; majAppli(); }
        // L'hôte peut nous rendre l'identifiant d'un joueur parti du même prénom (= nous, depuis un autre onglet).
        if (tvMode) break;
        if (m.pid && m.pid !== me.pid) { me.pid = m.pid; try { sessionStorage.setItem('ambiance:pid', m.pid); } catch { /* */ } }
        if (net && net.code) { seatAt = Date.now(); saveSeat(net.code, me.pid); }
        break;
      case 'pong':
        break;
      default:
        // Message propre à un jeu : livré à la vue, ou mis de côté si elle n'est pas encore montée.
        if (tvMode || tvHostMode) { if (tvUi && tvUi.onMessage) tvUi.onMessage(m); break; }
        if (view && view.onMessage) view.onMessage(m);
        else if (pendingMsgs.length < 50) pendingMsgs.push(m);
    }
  }

  // ---------- Même version de l'appli que l'hôte ----------
  // Pas la même : on cherche la mise à jour, puis la page se recharge toute seule et retrouve sa place (lien #/join/CODE, même pid).
  // Jamais pendant une partie qui marche : on attend le retour au salon, sauf si le jeu ne peut pas s'afficher ici (`force`).
  let autreVersion = false, majForce = false, majPrete = false;
  function majAppli(force = false) {
    if (isHost || closed) return;
    if (force) { majForce = true; if (majPrete) { rechargerMaj(); return; } }
    chercherMaj().then((r) => { if (r === 'prete' && !closed) { majPrete = true; rechargerMaj(); } });
  }
  const surMaj = (e) => {
    if (isHost || closed || !autreVersion && !majForce) return;
    majPrete = true;
    if (majForce || !room || !room.game) { if (rechargerMaj()) e.preventDefault(); }
  };
  document.addEventListener('maj-prete', surMaj);

  // Doigt posé sur l'écran : la mise à jour venue d'un autre joueur attend qu'il se lève (au plus HOLD ms après
  // l'appui). Sinon le bouton touché pouvait être recréé entre l'appui et le relâcher, et l'appui était perdu
  // (« j'ai touché, rien ne s'est passé » quand un autre joueur votait au même moment). Un geste long (dessin,
  // glisser une carte, joystick) ne bloque rien au-delà de HOLD ms.
  const HOLD = 600;
  let downAt = 0, held = null, heldT = null;
  const onDown = (e) => { if (e.isPrimary !== false) downAt = Date.now(); };
  const onUp = () => { downAt = 0; if (held) { clearTimeout(heldT); heldT = setTimeout(flushHeld, 40); } }; // après le « click »
  function flushHeld() { clearTimeout(heldT); heldT = null; const r = held; held = null; if (r) render(r); }
  function show(r) {
    // Pas d'attente à la télé, ni pour les jeux en temps réel (manette de Dans la foule : le doigt reste sur le joystick).
    const live = viewType && (onlineGame(viewType) || {}).frame;
    const wait = downAt && !tvMode && !tvHostMode && !live ? HOLD - (Date.now() - downAt) : 0;
    if (wait > 0) { held = r; clearTimeout(heldT); heldT = setTimeout(flushHeld, wait); return; }
    held = null; clearTimeout(heldT); heldT = null;
    render(r);
  }
  document.addEventListener('pointerdown', onDown, true);
  document.addEventListener('pointerup', onUp, true);
  document.addEventListener('pointercancel', onUp, true);

  // ---------- Téléphone d'un salon de la télé : plein écran, sans la barre du navigateur ----------
  // Arrivé par le QR code d'une télé (opts.viaTv), par « Je suis un joueur » du TV Mode, ou dans un salon du TV Mode
  // (room.tvHost). Le navigateur ne l'accorde que pendant un toucher : au toucher de « Rejoindre », sinon au premier
  // toucher suivant (arrivé sans toucher avec un prénom connu, sorti du plein écran par le geste Retour…).
  // Pas sur iPhone (Safari n'a pas de plein écran pour une page) ni sur ordinateur (pas d'écran tactile).
  const canFull = !tvMode && !!document.documentElement.requestFullscreen && matchMedia('(pointer: coarse)').matches;
  let wantFull = !!opts.viaTv;
  let fullAsked = false; // demande en cours (le toucher et la touche Entrée peuvent arriver ensemble)
  let closed = false;
  /**
   * Demande le plein écran ; la promesse dit s'il est accordé (false : refusé, impossible, ou demande déjà en cours).
   * forcer : demandé par la manette plein écran d'un jeu, même dans un salon Online sans télé.
   */
  function goFull(forcer = false) {
    if (document.fullscreenElement) return Promise.resolve(true);
    if (!canFull || !(wantFull || forcer) || tvHostMode || closed || fullAsked) return Promise.resolve(false);
    fullAsked = true;
    let p;
    try { p = document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch { fullAsked = false; return Promise.resolve(false); }
    return Promise.resolve(p).then(() => { if (closed && document.fullscreenElement) document.exitFullscreen().catch(() => {}); return !closed; }, () => false /* refusé */)
      .finally(() => { fullAsked = false; });
  }
  // Après le clic (pas au moment où le doigt se lève) : la page qui s'agrandit ne déplace pas le bouton touché.
  // Ni pour un champ de texte (le clavier s'ouvre), ni pour « Retour » et les fenêtres (on est peut-être en train de partir).
  const onTapFull = (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [aria-label="Retour"], .modal-overlay')) return;
    goFull();
  };
  document.addEventListener('click', onTapFull, true);

  const hostDeliver = (m) => queueMicrotask(() => onMessage(m));
  let seatAt = 0;
  const send = (a) => { if (net) net.send(a); };
  const gctx = {
    get me() { return me.pid; },
    get isHost() { return isLeader(); }, // le chef a les boutons « hôte » des jeux (en TV Mode, ce n'est pas l'appareil hôte)
    send,
    // Commandes en temps réel (manette) : canal rapide non ordonné si le téléphone est en direct, sinon comme send.
    vite: (a) => { if (net) { if (net.sendFast) net.sendFast(a); else net.send(a); } },
    rapide: () => !!(net && net.rapide),
    now: () => Date.now() + offset,
    get room() { return room; },
    nameOf: (pid) => (room && ((o) => (o == null ? void 0 : o.name))(room.players.find((p) => p.pid === pid))) || '?',
    hostBar: () => hostBar(),
    menu: () => roomMenu(),     // manette plein écran (barre du salon cachée) : menu de la partie (retour au salon, quitter)
    liaison: () => { const c = modesCo(); return c ? { mode: c.global, n: c.n, ms: c.ms || 0, lent: c.lent || '' } : null; }, // manette : point « direct / relais » sur le ⋯ (la barre du salon est cachée)
    majAppli: () => majAppli(true), // ce jeu ne peut pas s'afficher ici (version différente de celle de l'hôte)
    pleinEcran: () => goFull(true), // manette : plein écran au toucher (promesse : accordé ?)
    // Jeux en temps réel : sur l'appareil qui fait tourner la partie (l'hôte), son état, lu directement à chaque image
    // (les autres reçoivent le flux de l'hôte) ; null ailleurs.
    partieLocale: () => (isHost && !tvHostMode && net && net.gs) || null,
  };

  function hostBar() {
    if (!isLeader()) return h('p', { class: 'status-line' }, `⏳ ${room && room.tvHost ? 'En attente du chef 👑' : 'En attente de l\'hôte'}…`);
    return h('div', { class: 'row' },
      h('button', { class: 'btn btn-soft grow', onclick: () => send({ type: 'lobby:end' }) }, '🎮 Changer de jeu'),
      h('button', { class: 'btn btn-primary grow', onclick: () => send({ type: 'lobby:restart' }) }, '🔁 Rejouer'));
  }

  // ---------- Rendu ----------
  let shell = null;
  let body = null;
  let headCount = null, modePill = null, pingPill = null, modeTimer = 0;
  let moiBtn = null, moi = null, suivi = null; // ma tête dans la barre pendant une partie ; score et erreurs déjà vus
  function ensureShell() {
    if (body && body.isConnected) return;
    // Nouvelle coquille : on oublie l'ancien salon / la vue de jeu.
    destroyView();
    lobby = null; fermerFiche(true);
    headCount = h('span', { class: 'pill' });
    modePill = h('span', { class: 'mode-co', hidden: true });
    pingPill = h('span', { class: 'ping-co', hidden: true }); // aller-retour jusqu'à l'hôte : « 45 ms » (vert, orange, rouge)
    moiBtn = h('button', { class: 'icon-btn perso-btn moi-tete', 'aria-label': 'Ton personnage', title: 'Ton personnage', hidden: true, onclick: () => moi && moi.perso.sauter() });
    moi = null; suivi = null;
    chargerPieces().catch(() => {}); // pièces des personnages (chapeaux, barbes…) : prêtes avant l'arrivée des joueurs
    const menu = h('button', { class: 'icon-btn', 'aria-label': 'Menu de la partie', onclick: roomMenu }, '⋯');
    body = h('div', { class: 'col grow', style: { gap: '14px' } });
    const barre = header(h('div', { class: 'row' }, modePill, pingPill, headCount, menu));
    barre.querySelector('.emo').after(moiBtn); // pendant une partie, ma tête prend la place de l'icône 🌐
    shell = [barre, body];
    root.replaceChildren(...shell);
  }

  // Comment les téléphones sont reliés : « direct » (WebRTC) ou « relais » (serveur public : plus de retard dans les jeux
  // en temps réel). Un joueur voit sa propre liaison ; l'hôte voit « relais ×n » dès que n joueurs passent par le relais.
  // Rien tant que personne n'est connecté. Détail par joueur dans le menu ⋯ (roomMenu).
  /** Liaison de chaque téléphone, pour le diagnostic de la télé qui fait tourner la partie ; null si un téléphone est l'hôte. */
  function liaisons() {
    if (!isHost || !net || !net.modes) return null;
    const m = net.modes(), p = net.pings();
    return (room ? room.players : []).filter((j) => m[j.pid]).map((j) => ({ nom: j.name, mode: m[j.pid], ms: p[j.pid] || 0 }));
  }
  function modesCo() {
    if (!net) return null;
    if (isHost) {
      const m = net.modes ? net.modes() : {};
      const autres = Object.keys(m).filter((pid) => pid !== me.pid);
      // Ping : l'hôte n'a pas de ping à lui ; il voit celui de son joueur le plus lent (rapporté par chaque téléphone).
      const pg = net.pings ? net.pings() : {};
      const pire = pingPlusLent(pg);
      const lent = pire && room ? room.players.find((x) => x.pid === pire.pid) : null;
      return autres.length ? { global: autres.some((pid) => m[pid] === 'relais') ? 'relais' : 'direct', n: autres.filter((pid) => m[pid] === 'relais').length, parJoueur: m, turn: net.chemins ? net.chemins() : {}, parPing: pg, ms: pire ? pire.ms : 0, lent: lent ? lent.name : '' } : null;
    }
    return net.mode ? { global: net.mode, n: net.mode === 'relais' ? 1 : 0, via: net.chemin || '', ms: net.ms || 0 } : null;
  }
  /** Le petit « 45 ms » de la barre : caché tant qu'il n'y a pas de mesure ; couleur d'après `niveauPing`. */
  function majPing(c) {
    if (!pingPill) return;
    const ms = c && c.ms ? c.ms : 0;
    pingPill.hidden = !ms;
    if (!ms) { pingPill.removeAttribute('data-niveau'); return; }
    const txt = texteMs(ms);
    if (pingPill.textContent !== txt) pingPill.textContent = txt;
    pingPill.dataset.niveau = niveauPing(ms);
    const titre = isHost ? `Le joueur le plus lent${c.lent ? ' : ' + c.lent : ''} (aller-retour jusqu'à toi)` : 'Temps de réponse jusqu\'à l\'hôte (aller-retour)';
    if (pingPill.title !== titre) pingPill.title = titre;
  }
  function majConnexion() {
    if (!modePill || !modePill.isConnected) return;
    const c = modesCo();
    modePill.hidden = !c;
    majPing(c);
    if (!c) { modePill.removeAttribute('data-mode'); return; }
    const txt = isHost && c.n > 1 ? `relais ×${c.n}` : c.global;
    if (modePill.textContent !== txt) modePill.textContent = txt;
    modePill.dataset.mode = c.global;
    const titre = isHost
      ? (c.n ? `${c.n} joueur${c.n > 1 ? 's passent' : ' passe'} par le relais (serveur public) : un peu plus de retard dans les jeux en temps réel` : 'Tous les téléphones sont en direct')
      : (c.global === 'relais' ? 'Tu passes par le relais (serveur public) : un peu plus de retard dans les jeux en temps réel' : 'Connexion directe avec l\'hôte');
    if (modePill.title !== titre) modePill.title = titre;
  }

  // Pendant une partie, la tête de mon personnage est dans la barre du haut : elle saute de joie quand je marque des
  // points et fait la tête quand je me trompe (players[].oups, kit.js), comme à la télé. Elle saute aussi au toucher.
  function maTete(r) {
    const p = r.game && r.players.find((x) => x.pid === me.pid);
    moiBtn.hidden = !p;
    moiBtn.parentNode.classList.toggle('avec-moi', !!p);
    if (!p) { // hors partie : tête retirée (elle ne s'anime pas cachée)
      suivi = null;
      if (moi) { moi.perso.destroy(); moi = null; moiBtn.replaceChildren(); }
      return;
    }
    const habit = clePerso(p.perso); // couleur et pièces
    if (!moi) {
      const lite = document.documentElement.classList.contains('lite');
      moi = { habit, perso: creerPerso({ perso: p.perso, tete: true, saut: false, toucher: false, vivant: !lite }) };
      moiBtn.replaceChildren(moi.perso.el);
    } else if (moi.habit !== habit) { moi.habit = habit; moi.perso.habiller(p.perso); }
    const o = p.oups || 0;
    if (suivi && p.score > suivi.score) moi.perso.sauter();
    else if (suivi && o > suivi.oups) moi.perso.triste();
    suivi = { score: p.score, oups: o };
  }

  function render(r) {
    if (room && room.host && r.host !== room.host && r.host !== me.pid && !r.tvHost) { // un autre joueur a pris la relève
      const n = r.players.find((p) => p.pid === r.host);
      if (n) toast(`👑 ${n.name} est l'hôte maintenant : la partie continue`, 3500);
    }
    if (tvMode || tvHostMode) {
      room = r;
      if (!tvUi || !root.querySelector('.tv')) {
        if (tvUi) tvUi.destroy();
        tvUi = createTvUi(root, { now: () => Date.now() + offset, joinUrl: tvJoinUrl, qr: drawQr, host: tvHostMode, leave, liaisons, versHote: tvHostMode ? null : (m) => !!(net && net.envoyer && net.envoyer(m)), connHote: () => (!tvHostMode && net && net.conn && net.conn.open ? net.conn : null), modeHote: () => (tvHostMode || !net ? '' : net.mode || '') });
      }
      tvUi.render(r);
      return;
    }
    const prevPlayers = room ? room.players.length : 0;
    room = r;
    const mien = r.players.find((p) => p.pid === me.pid);
    if (mien && mien.name && mien.name !== me.name) me.name = mien.name; // mon prénom dans le salon (changé au salon, ou « Bob 2 »)
    if (r.tvHost) wantFull = true; // salon du TV Mode (arrivé par le code tapé) : manette en plein écran aussi
    ensureShell();
    setText(headCount, `👤 ${r.players.filter((p) => p.on).length}`);
    majConnexion();
    clearInterval(modeTimer); modeTimer = setInterval(majConnexion, 1500); // la liaison peut changer sans nouvelle vue (passage en direct)
    maTete(r);
    if (!r.game) {
      if (majPrete && !isHost && rechargerMaj()) return; // la partie est finie : la mise à jour qui attendait
      destroyView();
      renderLobby(prevPlayers);
    } else {
      lobby = null; fermerFiche(true); fermerProfil(); // la partie commence : la fiche ouverte (et l'écran du personnage) se ferment
      if (viewType !== r.game.type || !view) {
        destroyView();
        const mod = onlineGame(r.game.type);
        body.replaceChildren();
        view = mod.mount(body, gctx);
        viewType = r.game.type;
        sfx.go();
        if (view.onDraw) while (pendingDraw.length) view.onDraw(pendingDraw.shift());
        else pendingDraw.length = 0;
        view.update(r, r.game.v);
        const msgs = pendingMsgs.splice(0);
        if (view.onMessage) msgs.forEach((x) => view.onMessage(x));
        return;
      }
      view.update(r, r.game.v);
    }
  }

  function destroyView() {
    if (view && view.destroy) { try { view.destroy(); } catch (e) { console.error(e); } }
    view = null; viewType = null;
  }

  // ---------- Salon ----------
  // La pièce où se promènent les personnages prend la place principale ; le code du salon y est accroché (enseigne à
  // toucher pour inviter) et chacun porte au-dessus de sa tête le jeu qu'il demande. Dessous, les jeux en cartes, rangés
  // par envie comme sur l'accueil (puces), et tous d'un coup avec la recherche (loupe). Une carte touchée s'ouvre en
  // fiche : le chef y lance le jeu (le jeu touché est aussi « choisi » : barre du bas, télé), les autres y votent.
  let lobbyPick = null;
  let fiche = null;      // fiche ouverte : { id, g, el, hero, origine, votes, note, act, tiles, cle }
  let ficheJeton = null; // menu Slither.io en cours de chargement (oublié si la fiche est refermée entre-temps)
  let salEnvie = 'tout';  // puce choisie
  let salTout = false;    // tous les jeux d'un coup (la pièce laisse sa place)
  let salCherche = '';    // recherche dans « tous les jeux »
  let aideVue = false;    // l'aide de la pièce ne se montre qu'une fois
  const lobbySettings = {};
  const AV_COLORS = ['#ff8a3d', '#22c3a6', '#4d8dff', '#ff4d8d', '#9b6bff', '#e0a100', '#2fb344', '#00a6d6', '#e0245e', '#8d6e63'];
  const metaOf = (g) => gameById(localIdOf(g.id)) || { id: g.id, colors: ['#7c5cff', '#ff4d8d'], tags: [] };
  const onCount = () => room.players.filter((p) => p.on).length;
  const hideGame = (id) => !!room.silent && hiddenOnlineWhenSilent(id); // mode sans parler : jeux où il faut parler cachés
  /** Votes des joueurs connectés : { jeu: [pid…] }. */
  function voteMap() {
    const out = {};
    for (const [pid, gid] of Object.entries(room.votes || {})) {
      if (!room.players.some((p) => p.pid === pid && p.on)) continue;
      (out[gid] || (out[gid] = [])).push(pid);
    }
    return out;
  }
  /** Pastille d'un joueur : son initiale, une couleur par place dans le salon (la même chez tous). */
  function pastille(pid, cls = '') {
    const i = room.players.findIndex((p) => p.pid === pid);
    const name = i >= 0 ? room.players[i].name : '?';
    return h('span', { class: 'sal-av ' + cls, style: { '--c': AV_COLORS[Math.max(0, i) % AV_COLORS.length] }, title: name, 'data-pid': pid }, ([...name.trim()][0] || '?').toUpperCase());
  }
  // ---- Mon prénom et mon personnage, modifiables depuis le salon ----
  // L'écran « Ton personnage » s'ouvre par-dessus le salon (js/online/profil.js) ; à sa fermeture, le nouveau prénom et le
  // nouveau personnage (gardés dans le téléphone par l'écran) partent chez l'hôte, qui les renvoie à tous et à la télé.
  let profil = null;      // écran ouvert : { fermer(), ouvert() }
  let profilJeton = null; // en cours de chargement (oublié si on ferme ou quitte entre-temps)
  let profilEnvoi = true; // faux quand on le ferme parce qu'on quitte le salon : rien à dire à l'hôte
  async function modifierProfil() {
    if (profil || profilJeton || tvMode || tvHostMode || !room) return;
    const jeton = profilJeton = {};
    sfx.unlock(); sfx.pop(); buzz(10);
    let ouvert = null;
    try {
      const m = await import('./profil.js');
      ouvert = await m.ouvrirProfil({ onFerme: () => { if (profil === ouvert) profil = null; if (profilEnvoi) envoyerProfil(); } });
    } catch (e) { console.error(e); toast('Impossible d\'ouvrir l\'écran du personnage'); }
    if (profilJeton !== jeton) { if (ouvert) { profil = null; ouvert.fermer(); } return; } // fermé ou quitté pendant le chargement
    profilJeton = null;
    profil = ouvert;
  }
  function fermerProfil(envoyer = true) {
    profilJeton = null;
    if (!profil) return;
    const p = profil;
    profil = null;
    profilEnvoi = envoyer;
    try { p.fermer(); } finally { profilEnvoi = true; }
  }
  /** Dit à l'hôte mon prénom et mon personnage s'ils ont changé (l'hôte garde le dernier mot : prénom déjà pris, partie lancée…). */
  function envoyerProfil() {
    if (!room || tvMode || tvHostMode || closed) return;
    const moi = room.players.find((p) => p.pid === me.pid);
    if (!moi) return;
    const perso = lirePerso();
    me.perso = perso; // renvoyé à l'hôte si la connexion est refaite (hello)
    const a = { type: 'lobby:profil' };
    let change = false;
    if (clePerso(perso) !== clePerso(moi.perso)) { a.perso = perso; change = true; }
    const brut = getName();
    if (!String(brut || '').replace(/[<>\s]/g, '')) setName(moi.name); // prénom effacé : on garde celui du salon
    else {
      const nom = cleanName(brut);
      if (nom !== moi.name) { a.name = nom; change = true; }
    }
    if (change) send(a);
  }

  // Touche Retour : l'écran du personnage, la fiche ouverte, puis « tous les jeux » revient au salon.
  if (ctx.setBack) ctx.setBack(() => {
    if (profil || profilJeton) { fermerProfil(); return true; }
    if (!lobby || !room || room.game) return false;
    if (occupe()) return true;
    if (fiche || ficheJeton) { fermerFiche(); return true; } // aussi un menu encore en chargement (Slither.io)
    if (salTout) { voirTout(false); return true; }
    return false;
  });

  // Clavier (ordinateur) : Échap ferme la fiche, puis « tous les jeux ».
  const surEchap = (e) => {
    if (e.key !== 'Escape' || !lobby || profil || document.querySelector('.modal-overlay')) return;
    if (fiche || ficheJeton) fermerFiche(); else if (salTout) voirTout(false);
  };
  document.addEventListener('keydown', surEchap);

  function renderLobby(prevCount) {
    const lead = isLeader();
    if (!lobby || lobby.lead !== lead) {
      if (lobby) fermerFiche(true);
      body.replaceChildren();
      const inTv = !!room.tvHost;
      const tvLine = h('p', { class: 'small center tv-hint' });
      // La pièce où se promènent les personnages (js/perso-place.js) : c'est elle qui prend toute la place de l'écran.
      // Toucher le sol : mon personnage y va ; toucher un personnage : il saute (chez tout le monde).
      const vuAide = () => { if (lobby) lobby.aide.classList.add('vu'); };
      const outils = h('div', { class: 'sal-outils' });
      const bande = creerPlace({
        classe: 'lobby-players', classeCase: 'lp', interactif: true, now: gctx.now, reserve: () => outils.offsetHeight + 4,
        onGo: (x, y) => { send({ type: 'lobby:go', x, y }); vuAide(); },
        onHop: (pid) => { send({ type: 'lobby:hop', pid }); sfx.boing(); buzz(10); vuAide(); },
      });
      const aide = h('p', { class: 'pl-aide' + (aideVue ? ' vu' : '') }, 'Touche le sol pour te promener');
      if (!aideVue) { aideVue = true; setTimeout(() => aide.classList.add('vu'), 9000); }
      const muet = lead ? h('button', { class: 'sal-outil sal-muet', 'aria-label': 'Mode sans parler', title: 'Mode sans parler', onclick: () => { const v = !room.silent; setSilent(v); send({ type: 'lobby:silent', v }); toast(v ? '🔕 Mode sans parler : tout se fait par écrit' : 'Mode sans parler désactivé', 2200); } }, '🔕', h('span', null, 'Sans parler'))
        : h('span', { class: 'sal-outil sal-muet on' }, '🔕', h('span', null, 'Sans parler'));
      outils.append(h('button', { class: 'sal-outil pl-moi', 'aria-label': 'Mon personnage et mon prénom', onclick: modifierProfil }, '🙂', h('span', null, 'Mon personnage')), muet);
      // Le code du salon : une enseigne suspendue au plafond de la pièce (toucher = l'inviter en grand). Avec une télé, il
      // est déjà affiché dessus.
      const enseigne = inTv ? null : h('button', { class: 'sal-enseigne', 'aria-label': `Code du salon ${room.code} : inviter`, onclick: inviter },
        qrSalon('sal-qr'), h('span', { class: 'sal-ens-txt' }, h('b', { class: 'room-code' }, lettresCode()), h('span', { class: 'sal-ens-inv' }, IC.joueurs(), 'Inviter')));
      const piece = h('section', { class: 'sal-piece', 'aria-label': 'Le salon' }, bande.el, enseigne, aide, outils);
      // Les jeux : puces d'envie, cartes à faire glisser, et tous les jeux d'un coup avec la recherche (loupe).
      const envies = h('div', { class: 'nv-envies sal-envies', role: 'group', 'aria-label': 'Envies' });
      const loupe = h('button', { class: 'nv-rond sal-loupe', onclick: () => voirTout(!salTout) });
      const champ = h('input', { type: 'search', class: 'nv-champ', placeholder: 'Chercher un jeu', 'aria-label': 'Chercher un jeu', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false',
        oninput: () => { salCherche = champ.value.trim(); montrerCartes(); }, onkeydown: (e) => { if (e.key === 'Enter') champ.blur(); } });
      const vide = h('p', { class: 'sal-vide hidden' });
      const rail = ligne([]);
      const cartes = rail.firstChild;
      cartes.classList.add('sal-jeux');
      cartes.addEventListener('scroll', eventail, { passive: true });
      cartes.addEventListener('wheel', (e) => { if (salTout || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return; e.preventDefault(); cartes.scrollBy({ left: Math.sign(e.deltaY) * cartes.clientWidth * 0.4, behavior: calm() ? 'auto' : 'smooth' }); }, { passive: false });
      envies.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); envies.scrollLeft += e.deltaY; } }, { passive: false });
      const bar = h('div', { class: 'lobby-bar' });
      const el = h('div', { class: 'sal', 'data-m': inTv ? 'tv' : 'online' }, piece,
        h('section', { class: 'sal-table', 'aria-label': lead ? 'Choisis le jeu' : 'Vote pour ton jeu' },
          h('div', { class: 'sal-tete' }, envies, loupe), h('div', { class: 'sal-cherche nv-cherche' }, IC.loupe(), champ), vide, rail, bar));
      body.append(el);
      salTout = false; salCherche = '';
      lobby = { lead, el, bande, aide, muet, envies, loupe, champ, vide, rail, cartes, toutes: new Map(), vues: [], enviesCle: '', bar, barCle: '', tvLine };
      if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(() => { if (!cartes.isConnected) ro.disconnect(); else eventail(); }); ro.observe(cartes); }
      peindreLoupe();
    }
    // Écran télé (mode Online) : comment l'afficher, et combien sont branchés (dans « Inviter »).
    lobby.tvLine.replaceChildren(...(room.tvs
      ? [`📺 ${room.tvs} écran${room.tvs > 1 ? 's' : ''} télé branché${room.tvs > 1 ? 's' : ''}`]
      : ['📺 Une télé ? Ambiance → ', h('b', null, 'TV Mode'), ' → Afficher un salon déjà créé → code ', h('b', null, room.code)]));
    // Joueurs : leur personnage, puis leur pastille (initiale, même couleur que sur les votes) et leur prénom ; au-dessus de
    // leur tête, le jeu qu'ils demandent (le chef : le jeu qu'il a choisi). Retirer un joueur : menu ⋯ du chef.
    const votes = room.votes || {};
    lobby.bande.maj({ balade: room.balade, sauts: room.sauts, joueurs: room.players.map((p, i) => {
      const moi = p.pid === me.pid, chef = p.pid === room.host;
      const demande = p.on && onlineGame(chef ? room.pick || votes[p.pid] : votes[p.pid]);
      return {
        pid: p.pid, perso: p.perso, off: !p.on, moi,
        cle: [p.name, chef, i, moi].join('|'),
        libelle: () => [
          pastille(p.pid, 'sm'),
          h('span', { class: 'pb-txt' }, (chef ? '👑 ' : '') + p.name),
          moi ? h('span', { class: 'pb-toi' }, 'toi') : null,
        ].filter(Boolean),
        bulle: demande && !hideGame(demande.id) ? { cle: `${demande.id}|${p.name}`, el: () => {
          const m = metaOf(demande);
          const v = h('span', { class: 'nv-vit', style: couleursCarte(m) }, vitre(m));
          return h('button', { 'data-id': demande.id, 'aria-label': `${p.name} ${chef ? 'a choisi' : 'demande'} ${demande.name}`, title: demande.name, onclick: () => ouvrirFiche(demande, v) }, v);
        } } : null,
      };
    }) });
    if (room.players.length > prevCount && prevCount) { sfx.pop(); buzz(20); }
    updatePicker();
  }

  // ---- Inviter : le code, le QR code et le lien ----
  const lettresCode = () => [...room.code].map((l) => h('span', null, l));
  function qrSalon(cls) {
    const qr = h('span', { class: 'qr ' + cls, role: 'img', 'aria-label': 'QR code pour rejoindre' });
    drawQr(qr, joinUrl(room.code));
    return qr;
  }
  async function inviter() {
    if (!lobby || !room) return;
    sfx.unlock(); sfx.pop();
    const url = joinUrl(room.code);
    const partager = async () => {
      try {
        if (navigator.share) await navigator.share({ title: 'Ambiance', text: `Rejoins mon salon sur Ambiance ! Code : ${room.code}`, url });
        else { await navigator.clipboard.writeText(url); toast('Lien copié 📋'); }
      } catch { /* annulé */ }
    };
    await modal({
      title: 'Inviter des joueurs',
      content: h('div', { class: 'col center sal-inviter' },
        h('p', null, 'Ils scannent ce QR code, ou ouvrent Ambiance → Online et tapent le code.'),
        qrSalon('sal-qr-grand'), h('div', { class: 'sal-code-grand' }, lettresCode()),
        h('button', { class: 'btn btn-primary btn-block', onclick: partager }, '🔗 Partager le lien'), lobby.tvLine),
      actions: [{ label: 'Fermer', value: null }],
    });
  }

  // ---- Les jeux : envies, cartes ----
  function pickList() {
    const all = room.tvHost ? cat.ONLINE_GAMES : cat.ONLINE_GAMES.filter((g) => !g.tvOnly);
    return all.filter((g) => !hideGame(g.id));
  }
  /**
   * Jeu du groupe « Spécial télé » : réservé au TV Mode (tvOnly), ou pensé pour la télé et jouable aussi en ligne
   * (tele : La course des radeaux), dans le salon d'une télé seulement.
   */
  const specialTele = (g) => g.tvOnly || (!!g.tele && !!room && !!room.tvHost);
  /** Les puces : « Tous », « Demandés » (s'il y a des votes), « Spécial télé », « Seulement en ligne », puis les envies. */
  function groupesSalon(votes) {
    const list = pickList();
    const byLocal = new Map(list.map((g) => [metaOf(g).id, g]));
    const tele = list.filter(specialTele);
    const seul = list.filter((g) => !specialTele(g) && metaOf(g).onlineOnly);
    const groupes = ENVIES.map((id) => {
      const r = RANGEES.find((x) => x.id === id);
      return { id, titre: NOMS_ENVIES[id], list: r && rangeeActive(r) ? jeuxRangee(r, list.map(metaOf)).map((m) => byLocal.get(m.id)).filter(Boolean) : [] };
    });
    const dans = (id) => groupes.find((x) => x.id === id).list;
    // Les jeux votés, du plus demandé au moins demandé.
    const demandes = Object.entries(votes).sort((a, b) => b[1].length - a[1].length).map(([gid]) => list.find((g) => g.id === gid)).filter(Boolean);
    return [
      { id: 'tout', titre: 'Tous', list: [...new Set([...tele, ...dans('arcade'), ...dans('soiree'), ...list])] },
      { id: 'demandes', titre: 'Demandés', list: demandes },
      { id: 'tele', titre: 'Spécial télé', list: tele },
      { id: 'enligne', titre: 'Seulement en ligne', list: seul }, ...groupes,
    ].filter((x) => x.list.length);
  }
  function creerCarte(g) {
    const m = metaOf(g);
    const vit = h('span', { class: 'nv-vit rg-t', 'data-id': g.id, style: couleursCarte(m) }, vitre(m));
    const votes = h('span', { class: 'sal-votes' });
    const lock = h('span', { class: 'sal-manque hidden' });
    const el = h('button', { class: 'sal-carte', 'data-id': g.id, onclick: () => ouvrirFiche(g, vit) }, vit, votes, lock, h('b', { class: g.name.length > 13 ? 'long' : '' }, g.name));
    return { el, vit, votes, lock, g };
  }
  const carteDe = (g) => { let t = lobby.toutes.get(g.id); if (!t) { t = creerCarte(g); lobby.toutes.set(g.id, t); } return t; };
  /** Puces et cartes de l'envie choisie (ou de la recherche) ; rien n'est touché si rien n'a changé. */
  function montrerCartes() {
    const groupes = groupesSalon(voteMap());
    if (!groupes.some((x) => x.id === salEnvie)) salEnvie = 'tout';
    const cle = groupes.map((x) => x.id + (x.id === 'demandes' ? x.list.length : '')).join('|');
    if (cle !== lobby.enviesCle) {
      lobby.enviesCle = cle;
      const garde = lobby.envies.scrollLeft;
      lobby.envies.replaceChildren(...groupes.map((x) => h('button', { 'data-e': x.id, onclick: (e) => choisirEnvie(x.id, e.currentTarget) }, x.titre, x.id === 'demandes' ? h('span', { class: 'sal-nb' }, String(x.list.length)) : null)));
      lobby.envies.scrollLeft = garde;
    }
    for (const b of lobby.envies.children) b.setAttribute('aria-pressed', !salCherche && b.dataset.e === salEnvie ? 'true' : 'false');
    const mots = (g) => rangeesDe(metaOf(g).id).map((r) => r.titre).join(' ');
    const liste = salCherche ? pickList().filter((g) => matchSearch({ name: g.name, desc: metaOf(g).desc || g.short }, salCherche, mots(g))) : groupes.find((x) => x.id === salEnvie).list;
    const vues = liste.map(carteDe);
    lobby.vide.classList.toggle('hidden', !!vues.length);
    if (!vues.length) setText(lobby.vide, `Aucun jeu ne correspond à « ${salCherche} ». Essaie un autre mot.`);
    if (vues.length === lobby.vues.length && vues.every((t, i) => lobby.vues[i] === t)) return;
    lobby.vues = vues;
    lobby.cartes.replaceChildren(...vues.map((t) => t.el));
    peindreCartes();
    requestAnimationFrame(() => { if (lobby) { eventail(); majFleches(lobby.rail); } });
  }
  function choisirEnvie(id, b) {
    if (!lobby) return;
    sfx.tick(); buzz(4);
    salEnvie = id; salCherche = ''; lobby.champ.value = '';
    montrerCartes();
    (salTout ? lobby.el.querySelector('.sal-table') : lobby.cartes).scrollTo({ left: 0, top: 0 });
    b.scrollIntoView({ inline: 'center', block: 'nearest', behavior: calm() ? 'auto' : 'smooth' });
    if (!calm()) lobby.vues.slice(0, 12).forEach((t, i) => t.vit.parentNode.animate([{ translate: '0 46px', opacity: 0 }, { translate: '0 0', opacity: 1 }], { duration: 360, delay: i * 24, easing: 'cubic-bezier(.2,1.15,.35,1)', fill: 'backwards' }));
  }
  /** Les cartes sont tenues comme une main de cartes : plus elles s'éloignent du milieu, plus elles penchent et descendent. */
  function eventail(e) {
    if (!lobby || !lobby.cartes.isConnected) return;
    const l = lobby.cartes, W = l.clientWidth, x0 = l.scrollLeft;
    // Défilement d'un seul pixel : l'inclinaison déplace le point d'arrêt des cartes, qui déplaçait l'inclinaison… elles tremblaient sans fin.
    if (e && Math.abs(x0 - lobby.xPose) < 2) return;
    lobby.xPose = x0;
    const poses = lobby.vues.map((t) => { if (salTout || !W) return ''; const d = (t.el.offsetLeft + t.el.offsetWidth / 2 - x0) / W * 2 - 1; return Math.abs(d) > 1.6 ? null : `translateY(${(d * d * 13).toFixed(1)}px) rotate(${(d * 4).toFixed(2)}deg)`; });
    lobby.vues.forEach((t, i) => { const p = poses[i]; if (p !== null && p !== t.pose) { t.pose = p; t.el.style.transform = p; } });
  }
  function peindreLoupe() {
    lobby.el.classList.toggle('tout', salTout);
    lobby.loupe.replaceChildren(salTout ? IC.croix() : IC.loupe());
    lobby.loupe.setAttribute('aria-label', salTout ? 'Revenir au salon' : 'Chercher, voir tous les jeux');
    lobby.loupe.title = lobby.loupe.getAttribute('aria-label');
  }
  /** Tous les jeux d'un coup, avec la recherche (la pièce laisse sa place), puis retour au salon. */
  function voirTout(oui) {
    if (occupe() || !lobby || salTout === oui) return;
    sfx.pop();
    vt(() => {
      if (!lobby) return;
      salTout = oui; salCherche = ''; lobby.champ.value = '';
      peindreLoupe(); montrerCartes(); eventail(); majFleches(lobby.rail);
    });
  }
  /** Met une carte à jour (choisie, trop peu de joueurs, votes) sans la recréer. */
  function paintTile(t, s) {
    const id = t.g.id;
    const pids = s.votes[id] || [];
    const tooFew = t.g.minPlayers > s.n;
    t.el.classList.toggle('on', s.lead ? id === lobbyPick : id === s.myVote);
    t.el.classList.toggle('few', tooFew);
    t.el.classList.toggle('voted', pids.length > 0);
    t.lock.classList.toggle('hidden', !tooFew);
    if (tooFew && t.min !== t.g.minPlayers) { t.min = t.g.minPlayers; setText(t.lock, `👥 ${t.g.minPlayers}+`); }
    paintVotes(t.votes, pids);
  }
  /** Pastilles des votes dans `box` : seules les nouvelles arrivent en sautant. */
  function paintVotes(box, pids) {
    const want = new Set(pids);
    for (const c of [...box.children]) if (!want.has(c.dataset.pid)) c.remove();
    const have = new Set([...box.children].map((c) => c.dataset.pid));
    for (const pid of pids) if (!have.has(pid)) box.append(pastille(pid, 'pop'));
  }
  const etatSalon = () => ({ lead: lobby.lead, votes: voteMap(), n: onCount(), myVote: room.votes && room.votes[me.pid] });
  function peindreCartes(s = etatSalon()) { for (const t of lobby.vues) paintTile(t, s); }

  // ---- Fiche du jeu : la case touchée s'ouvre en grand (comme dans Local). Le chef y lance le jeu, les autres votent. ----
  function ouvrirFiche(g, el) {
    if (occupe() || !lobby) return;
    sfx.unlock(); sfx.pop();
    // Chez le chef, le jeu ouvert devient le jeu choisi (barre du bas, « prochain jeu » à la télé).
    if (lobby.lead && lobbyPick !== g.id) { lobbyPick = g.id; send({ type: 'lobby:pick', game: g.id }); }
    if (g.id === 'diep') {
      if (fiche) fermerFiche(true);
      const m = metaOf(g);
      const mod = onlineGame('diep');
      const st = lobbySettings.diep || (lobbySettings.diep = { ...mod.defaults });
      const votes = h('span', { class: 'sal-votes' });
      const votesLine = h('div', { class: 'sal-fiche-votes dp-menu-votes hidden' }, h('span', null, '🗳️ Demandé par'), votes);
      const note = h('p', { class: 'sal-fiche-note dp-menu-desc hidden' });
      const act = h('div', { class: 'dp-menu-sub-row' });
      const menu = creerMenuDiep({
        mode: st.mode,
        meta: m,
        onBack: () => fermerFiche(),
        onMode: (modeObj) => {
          if (!lobby || !lobby.lead) return;
          st.mode = modeObj.id;
          if (modeObj.id === 'sandbox') st.bots = 0;
          else if (st.bots === 0) st.bots = BOTS_DEFAUT;
        },
        centerSlot: act,
        subSlot: h('div', { class: 'col', style: 'align-items:center;gap:6px;' }, note, votesLine),
      });
      document.body.append(menu.el);
      fiche = { custom: true, cls: CLS_DIEP, g, el: menu.el, destroy: menu.destroy, setMode: menu.setMode, votes, votesLine, note, act, tiles: [], cle: '' };
      updatePicker();
      return;
    }
    if (g.id === 'slither') {
      // Menu Slither.io (nappe vivante, titre en ketchup) : chargé à la demande, comme le reste du jeu.
      if (fiche) fermerFiche(true);
      const jeton = (ficheJeton = {});
      import('../slither-menu.js').then(({ creerMenuSlither }) => {
        if (jeton !== ficheJeton || fiche || !lobby) return; // fiche refermée ou autre jeu ouvert entre-temps
        const votes = h('span', { class: 'sal-votes' });
        const votesLine = h('div', { class: 'sal-fiche-votes sl-menu-desc hidden' }, h('span', null, '🗳️ Demandé par'), votes);
        const note = h('p', { class: 'sal-fiche-note sl-menu-desc hidden' });
        const act = h('div', { class: 'sl-menu-sub' });
        const menu = creerMenuSlither({
          meta: metaOf(g),
          onBack: () => fermerFiche(),
          centerSlot: act,
          subSlot: h('div', { class: 'col', style: 'align-items:center;gap:6px;' }, note, votesLine),
        });
        document.body.append(menu.el);
        fiche = { custom: true, cls: CLS_SLITHER, g, el: menu.el, destroy: menu.destroy, votes, votesLine, note, act, tiles: [], cle: '' };
        updatePicker();
      }).catch((e) => { console.error(e); toast('Oups, le menu n\'a pas pu se charger'); });
      return;
    }
    const precedente = fiche;
    const vue = ficheSalon(g);
    vue.el.dataset.m = room.tvHost ? 'tv' : 'online';
    montrerFiche(vue, el, precedente);
    fiche = { ...vue, id: g.id, origine: precedente ? precedente.origine : el };
    updatePicker();
  }
  function fermerFiche(vite) {
    ficheJeton = null;
    if (!fiche || (!vite && occupe())) return;
    const f = fiche;
    fiche = null;
    if (f.custom) { f.destroy(); f.el.remove(); return; }
    cacherFiche(f, body || document.body, null, vite || !body || !body.isConnected);
  }
  function ficheSalon(g) {
    const m = metaOf(g);
    const auCatalogue = !!gameById(m.id);
    const envies = auCatalogue ? rangeesDe(m.id) : [];
    // « Dans le même esprit » : jeux des mêmes rangées, présents dans ce salon.
    const liste = pickList();
    const memes = [];
    for (const r of envies) for (const id of r.jeux || []) {
      const x = liste.find((o) => metaOf(o).id === id);
      if (x && x.id !== g.id && !memes.includes(x)) memes.push(x);
    }
    const tiles = memes.slice(0, 8).map(creerCarte);
    const votes = h('span', { class: 'sal-votes' });
    const votesLine = h('div', { class: 'sal-fiche-votes hidden' }, h('span', null, '🗳️ Demandé par'), votes);
    const note = h('p', { class: 'sal-fiche-note hidden' });
    const act = h('div', { class: 'col sal-fiche-act' });
    const vue = ficheVue({ id: m.id, name: g.name, colors: m.colors, desc: m.desc || g.short, rules: m.rules, emoji: m.emoji || g.emoji }, {
      fermer: () => fermerFiche(),
      faits: [
        specialTele(g) ? '📺 Spécial télé' : null,
        '👥 ' + joueursEnLigne(g, m),
        dureeText(m.id) && '⏱️ ' + dureeText(m.id),
        ...envies.slice(0, 2).map((r) => r.titre)],
      actions: [votesLine, note, act],
      suite: rangeeMemes(tiles.map((t) => t.el)),
    });
    return { ...vue, g, votes, votesLine, note, act, tiles, cle: '' };
  }
  /** Nombre de joueurs du jeu en ligne : celui du catalogue, avec le minimum du module en ligne. */
  function joueursEnLigne(g, m) {
    const [a, b] = m.players ? playersRange(m.players) : [g.minPlayers, Infinity];
    const min = g.minPlayers === 1 ? 1 : Math.max(a, g.minPlayers || 1); // jouable seul en ligne, même si la version à un téléphone ne l'est pas
    return joueursText({ players: b === Infinity ? `${min}+` : `${min}-${Math.max(min, b)}` });
  }
  /** Met la fiche ouverte à jour (votes, boutons) ; les boutons ne sont refaits que si leur contenu change. */
  function paintFiche(s, chef) {
    const f = fiche;
    const g = f.g;
    if (!pickList().includes(g)) { fermerFiche(); return; } // caché par le mode « Sans parler »
    for (const t of f.tiles) paintTile(t, s);
    const pids = s.votes[g.id] || [];
    f.votesLine.classList.toggle('hidden', !pids.length);
    paintVotes(f.votes, pids);
    const voted = s.myVote === g.id;
    const tooFew = g.minPlayers > s.n;
    const chefName = chef ? chef.name : 'Le chef';
    const cle = [s.lead, voted, tooFew, s.n, room.pick === g.id, chefName].join('|');
    if (cle === f.cle) return;
    f.cle = cle;
    const notes = [];
    if (!s.lead) notes.push(room.pick === g.id ? `👑 ${chefName} a choisi ce jeu.` : `👑 ${chefName} lance le jeu.`);
    if (tooFew) notes.push(`👥 Il faut au moins ${g.minPlayers} joueurs connectés (${s.n} pour l'instant).`);
    setText(f.note, notes.join(' '));
    f.note.classList.toggle('hidden', !notes.length);
    if (s.lead) {
      if (f.custom) {
        f.act.replaceChildren(
          h('button', { class: f.cls.go, disabled: tooFew, onclick: () => { lobbyPick = g.id; sfx.go(); launch(); } }, `▶ Lancer ${g.name}`),
          h('button', { class: f.cls.pill, onclick: () => { lobbyPick = g.id; openSettings(); } }, '⚙️ Options'));
      } else {
        f.act.replaceChildren(
          h('button', { class: 'nv-jouer loc-play', disabled: tooFew, onclick: () => { lobbyPick = g.id; sfx.go(); launch(); } }, `▶ Lancer ${g.name}`),
          h('button', { class: 'btn btn-soft btn-block', onclick: () => { lobbyPick = g.id; openSettings(); } }, '⚙️ Réglages du jeu'));
      }
    } else {
      // Vote (toucher encore = retirer son vote).
      const voter = () => { send({ type: 'lobby:vote', game: g.id }); sfx.pop(); buzz(15); };
      if (f.custom) {
        f.act.replaceChildren(...(voted
          ? [h('span', { class: f.cls.desc }, '✅ Tu as voté pour ce jeu'), h('button', { class: f.cls.pill, onclick: voter }, 'Retirer mon vote')]
          : [h('button', { class: f.cls.go, onclick: voter }, '🗳️ Voter pour ce jeu')]));
      } else {
        f.act.replaceChildren(...(voted
          ? [h('p', { class: 'sal-fiche-ok' }, '✅ Tu as voté pour ce jeu'), h('button', { class: 'btn btn-soft btn-block', onclick: voter }, 'Retirer mon vote')]
          : [h('button', { class: 'nv-jouer loc-play', onclick: voter }, '🗳️ Voter pour ce jeu')]));
      }
    }
  }

  // skipChoose : lancé depuis la fenêtre des réglages (le choix y est déjà). Un jeu avec choose(st, set) (ex. le Quiz :
  // choix du thème) demande d'abord au chef ; annulé = pas de lancement.
  async function launch(skipChoose = false) {
    const id = lobbyPick;
    const mod = onlineGame(id);
    if (!mod) return;
    const st = lobbySettings[id] || (lobbySettings[id] = { ...mod.defaults });
    if (mod.choose && !skipChoose && !(await mod.choose(st, (ns) => Object.assign(st, ns)))) return;
    send({ type: 'lobby:start', game: id, settings: st });
  }

  async function openSettings() {
    const mod = onlineGame(lobbyPick);
    if (!mod) return;
    const st = lobbySettings[lobbyPick] || (lobbySettings[lobbyPick] = { ...mod.defaults });
    st.silent = !!room.silent; // pour que les réglages du jeu en tiennent compte (ex. tours d'indices d'Undercover)
    const ok = await modal({
      title: `${mod.emoji} ${mod.name}`,
      content: h('div', { class: 'col' }, h('p', { class: 'muted small' }, mod.short || ''), mod.settingsForm(st, (ns) => { Object.assign(st, ns); }),
        h('p', { class: 'muted small' }, `Minimum ${mod.minPlayers} joueur${mod.minPlayers > 1 ? 's connectés' : ' connecté'}.`)),
      actions: [{ label: 'Fermer', value: false }, { label: `▶ Lancer`, value: true, primary: true }],
    });
    if (fiche && fiche.setMode && st.mode) fiche.setMode(st.mode);
    if (ok) launch(true);
  }

  function updatePicker() {
    if (!lobby) return;
    const lead = lobby.lead;
    if (lead && !lobbyPick) lobbyPick = room.pick || null;
    if (lobbyPick && hideGame(lobbyPick)) lobbyPick = null;
    const s = etatSalon();
    montrerCartes();
    peindreCartes(s);
    if (lead) { lobby.muet.classList.toggle('on', !!room.silent); lobby.muet.setAttribute('aria-pressed', room.silent ? 'true' : 'false'); } else lobby.muet.classList.toggle('hidden', !room.silent);
    const chef = room.players.find((p) => p.pid === room.host);
    if (fiche) paintFiche(s, chef);
    // Barre du bas : le jeu choisi et « Lancer » chez le chef, son vote et le choix du chef chez les autres.
    const mod = lead ? lobbyPick && onlineGame(lobbyPick) : s.myVote && onlineGame(s.myVote);
    const manque = mod ? Math.max(0, mod.minPlayers - s.n) : 0;
    const picked = room.pick && onlineGame(room.pick);
    const cle = [mod && mod.id, manque, lead && s.n, chef && chef.name, lead || room.pick].join('|');
    if (cle === lobby.barCle) return;
    lobby.barCle = cle;
    const m = mod && metaOf(mod);
    const image = m ? h('span', { class: 'nv-vit', style: couleursCarte(m) }, vitre(m)) : null;
    const texte = (titre, sous, cls = '') => h('span', { class: 'lb-name' }, h('b', null, titre), sous ? h('small', { class: cls }, sous) : null);
    const inviterBtn = room.tvHost ? null : h('button', { class: 'lb-go', onclick: inviter }, 'Inviter');
    lobby.bar.classList.toggle('vide', !mod);
    if (lead) {
      const ilManque = `Il manque ${manque} joueur${manque > 1 ? 's' : ''}`;
      lobby.bar.replaceChildren(...(mod
        ? [image, texte(mod.name, manque ? ilManque : null),
          h('button', { class: 'nv-rond', 'aria-label': 'Réglages du jeu', title: 'Réglages du jeu', onclick: openSettings }, '⚙️'),
          manque && inviterBtn ? inviterBtn : h('button', { class: 'lb-go', disabled: !!manque, 'aria-label': `Lancer ${mod.name}`, onclick: () => { sfx.go(); launch(); } }, 'Lancer')]
        : s.n < 2 && inviterBtn ? [texte('Personne d\'autre pour l\'instant', 'Invite tes amis, ils arrivent dans la pièce'), inviterBtn]
          : [texte('Touche un jeu pour le lancer', 'Les bulles montrent ce que chacun demande')]).filter(Boolean));
    } else {
      const nom = chef ? chef.name : 'Le chef';
      lobby.bar.replaceChildren(...[image, texte(mod ? `Ton vote : ${mod.name}` : 'Touche un jeu pour voter', picked ? `${nom} a choisi : ${picked.name}` : `${nom} lancera le jeu`, 'pick-info')].filter(Boolean));
    }
  }

  /** Ligne du menu ⋯ : comment les téléphones sont reliés (« direct » = téléphone à téléphone, « relais » = serveur public). */
  function texteConnexion() {
    const c = modesCo();
    if (!c) return null;
    if (isHost) {
      const noms = Object.entries(c.parJoueur).filter(([pid]) => pid !== me.pid).map(([pid, m]) => {
        const p = room && room.players.find((x) => x.pid === pid);
        return p ? `${p.name} : ${m}${c.turn[pid] ? ' (via TURN)' : ''}${c.parPing && c.parPing[pid] ? ' · ' + texteMs(c.parPing[pid]) : ''}` : null;
      }).filter(Boolean);
      return noms.length ? h('p', { class: 'muted small co-detail' }, 'Connexions : ' + noms.join(' · ') + (c.n ? ' (le relais ajoute un peu de retard dans les jeux en temps réel)' : '')) : null;
    }
    return h('p', { class: 'muted small co-detail' }, 'Ta connexion : ' + (c.global === 'relais' ? 'par le relais (serveur public : un peu plus de retard dans les jeux en temps réel)' : c.via === 'turn' ? 'directe, acheminée par un serveur TURN' : 'directe avec l\'hôte') + (c.ms ? ' · ' + texteMs(c.ms) : ''));
  }

  async function roomMenu() {
    const actions = [];
    if (isLeader() && room && room.game) actions.push({ label: '🎮 Retour au salon', value: 'lobby' });
    let fermer = null; // le chef retire un joueur d'ici, à tout moment (salon ou partie)
    const retirer = (p) => (isLeader() && p.pid !== me.pid ? h('button', { class: 'btn btn-soft btn-retirer', 'aria-label': `Retirer ${p.name}`, onclick: () => fermer({ retirer: p }) }, 'Retirer') : null);
    actions.push({ label: '🚪 Quitter', value: 'leave', cls: 'btn-bad' });
    const share = room ? location.origin + location.pathname + location.search + '#/join/' + room.code : '';
    const v = await modal({
      title: `Partie ${room ? room.code : ''}`,
      content: h('div', { class: 'col' },
        h('p', { class: 'muted small' }, 'Pour inviter : code ', h('b', null, room ? room.code : ''), ' ou lien :'),
        h('input', { class: 'input', value: share, readonly: true, onclick: (e) => e.target.select() }),
        room ? h('div', { class: 'scoreboard' }, room.players.map((p) => h('div', { class: 'score-row' }, h('span', { class: 'n' }, (p.on ? '🟢 ' : '⚪ ') + p.name), h('span', { class: 's' }, String(p.score)), retirer(p)))) : null,
        texteConnexion()),
      onOpen: (c) => { fermer = c; },
      actions: [...actions, { label: 'Fermer', value: null }],
    });
    if (v === 'lobby') send({ type: 'lobby:end' });
    if (v === 'leave') leave();
    if (v && v.retirer && await confirmBox(`Retirer ${v.retirer.name} de la partie ?`, { ok: 'Retirer' })) send({ type: 'kick', pid: v.retirer.pid });
  }

  /** Ce que l'hôte lit avant de quitter. */
  function questionQuitter() {
    return net && isHost && net.relayable ? 'Quitter la partie ? Elle continuera sans toi : un autre joueur deviendra l\'hôte.' : 'Quitter la partie ?';
  }

  async function leave() {
    if (net) {
      const ok = await confirmBox(isHost ? (tvHostMode ? 'Fermer la télé ? La partie sera fermée pour tout le monde.' : questionQuitter()) : tvMode ? 'Quitter l\'écran télé ?' : 'Quitter la partie ?', { ok: 'Quitter', cancel: 'Rester' });
      if (!ok) return;
    }
    ctx.exit();
  }

  // ---------- Démarrage ----------
  // Le catalogue des jeux se charge en fond, une fois l'écran affiché.
  // Sur une télé, il attend que le salon soit en place : 2 Mo de jeux à lire figeaient tout à ce moment-là.
  setTimeout(() => loadGames().catch(() => { /* réessayé au moment de créer ou rejoindre */ }), TELE.test(navigator.userAgent) ? 7000 : 200);
  const toResume = (opts.resume && loadHost()) || (!opts.join && !opts.create && (opts.tv === true || !tvMode) && !opts.lancer && hebergeEncore(tvMode));
  if (tvMode && typeof opts.tv === 'string' && opts.tv.length === 4) joinRoom(opts.tv);
  else if (toResume) resumeRoom(toResume);
  else if (tvMode && opts.lancer) createRoom({ tvHost: true }); // « Lancer la télé » déjà touché sur l'accueil
  else if (opts.create && me.name) createRoom();
  else if (opts.join && opts.join.length === 4 && me.name) joinRoom(opts.join);
  else setTimeout(sortir, 0); // rien à ouvrir (partie oubliée entre-temps)
  // Venu du QR code d'une télé : le toucher de « Rejoindre » vient d'avoir lieu, il suffit pour passer en plein écran.
  if (opts.viaTv && (navigator.userActivation == null ? void 0 : navigator.userActivation.isActive)) goFull();

  return () => {
    closed = true;
    document.removeEventListener('keydown', surEchap);
    clearInterval(modeTimer);
    relayCool(); // un autre écran (Rejoindre depuis le TV Mode) peut reprendre la demande faite d'avance
    document.removeEventListener('click', onTapFull, true);
    if (canFull && document.fullscreenElement) document.exitFullscreen().catch(() => {});
    document.removeEventListener('pointerdown', onDown, true);
    document.removeEventListener('maj-prete', surMaj);
    document.removeEventListener('pointerup', onUp, true);
    document.removeEventListener('pointercancel', onUp, true);
    clearTimeout(heldT); held = null;
    fermerFiche(true);
    fermerProfil(false);
    if (tvUi) { tvUi.destroy(); tvUi = null; }
    destroyView();
    // On quitte l'écran de la partie (bouton retour confirmé) : rien à reprendre.
    if (net && !isHost) clearSeat();
    if (net && isHost) setHosting(null);
    if (net) { if (!isHost || !net.transmettre()) net.destroy(); net = null; }
  };
}

