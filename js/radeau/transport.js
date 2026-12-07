// Jeu du radeau : le transport des manettes-téléphones (SPEC.md §45). TOUT le réseau des manettes passe par ce module,
// derrière une interface simple, pour pouvoir le remplacer plus tard sans toucher au reste :
//
//   creerSalle(cfg, { surArrivee(lien), surMessage(lien, texte), surDepart(lien), surErreur(e), surDiag(d) }) → Promise<salle>
//       salle = { code, envoyer(lien, texte), envoyerVite(lien, texte), info(lien), fermer() }
//                                                            (côté télé ; lien = un téléphone : { id, fermer() })
//   rejoindre(cfg, code, { surMessage(texte), surFermeture(), surDiag(d) }) → Promise<{ envoyer(texte), envoyerVite(texte), canal(), fermer() }>
//                                                            (côté téléphone ; échec : Error avec un type, voir rejoindrePeerjs)
//   surDiag(d) : petit diagnostic à afficher (voir « Diagnostic » plus bas).
//
// Deux façons d'envoyer (SPEC.md §50) :
//   · envoyer : canal FIABLE et ORDONNÉ (tout arrive, dans l'ordre ; un message perdu par le Wi-Fi est réexpédié, et les
//     suivants l'attendent) : arrivée, choix, appuis et relâchements du bouton, jauge…
//   · envoyerVite : canal RAPIDE (config.manettes.canal) : NON ordonné et SANS réexpédition, pour l'état continu de la
//     manette (un message perdu ne bloque pas les suivants : le prochain, 1/60 s plus tard, le remplace). Un second canal
//     de données WebRTC « négocié » (même numéro des deux côtés), ouvert à côté de celui de PeerJS. Sans lui (relais
//     WebSocket, navigateur qui ne sait pas), envoyerVite passe par le canal fiable. Côté téléphone, envoyerVite rend
//     true quand le message est parti par le canal rapide.
//   info(lien) (télé) → { chemin, ice, canal } : chemin réseau de CE téléphone, état ICE, canal rapide ouvert ou non.
//
// Les messages sont des textes (le JSON est fait par l'appelant) : la télé vérifie leur taille avant de les lire.
// Façons de faire (cfg.manettes.transport) :
//   · 'peerjs' : WebRTC avec PeerJS (vendor/peerjs.min.js, déjà utilisé par le mode en ligne de l'appli). Le serveur public
//     et gratuit de PeerJS sert seulement à se trouver ; ensuite les messages vont directement du téléphone à la télé, ou
//     par un relais TURN public si le direct est impossible (serveurs : config.manettes.ice, SPEC.md §46).
//     + RELAIS WEBSOCKET de secours (SPEC.md §47, config.manettes.relais) : le relais MQTT chiffré du mode en ligne
//     (js/online/relay.js, serveurs publics CONFIG.relayBrokers, sans compte ni clé). La télé écoute aussi sur le relais ;
//     le téléphone essaie WebRTC d'abord, puis le relais après relais.direct s (tout de suite si WebRTC échoue) : la
//     première liaison ouverte gagne. Il passe quand WebRTC ne passe pas (4G, réseaux différents, Wi-Fi invité).
//   · 'canal' : BroadcastChannel, entre onglets du même navigateur : tests sans réseau.
//   · 'panne' : la connexion échoue tout de suite (tests de l'écran d'échec).
// Les tests choisissent avec window.__radeauTransport (avant le chargement de la page).
import { RelayHub, Mqtt, newKeys, sharedKey, cipher, relayServers, relayBase } from '../online/relay.js';

/** Charge un script classique une seule fois (PeerJS, générateur de QR code) → l'objet global qu'il crée. */
export function chargerScript(src, globalNom) {
  if (window[globalNom]) return Promise.resolve(window[globalNom]);
  return new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = () => (window[globalNom] ? ok(window[globalNom]) : ko(new Error(globalNom)));
    s.onerror = () => ko(new Error('Chargement impossible : ' + src));
    document.head.append(s);
  });
}

const facon = (cfg) => (typeof window !== 'undefined' && window.__radeauTransport) || cfg.manettes.transport;

/** Code de salle tiré au hasard : cfg.manettes.longueurCode lettres de cfg.manettes.lettres (rien qu'on confonde). */
export function nouveauCode(cfg) {
  const L = cfg.manettes.lettres, n = cfg.manettes.longueurCode, t = new Uint32Array(n);
  crypto.getRandomValues(t);
  let c = '';
  for (let i = 0; i < n; i++) c += L[t[i] % L.length];
  return c;
}
/** Code tapé par quelqu'un → code propre (majuscules, lettres permises seulement) ou '' s'il n'a pas la bonne forme. */
export function lireCode(cfg, texte) {
  const c = String(texte || '').toUpperCase().replace(/[^A-Z]/g, '');
  const L = cfg.manettes.lettres;
  return c.length === cfg.manettes.longueurCode && [...c].every((x) => L.includes(x)) ? c : '';
}

const echec = (texte, type = 'echec') => Object.assign(new Error(texte), { type });

// ---------- Diagnostic (SPEC.md §46) ----------
// Chaque côté tient un petit état, envoyé à cb.surDiag(copie) à chaque changement (affiché en petit sur le téléphone et
// sur la télé, sans ?debug=1) :
//   serveur : 'connexion' | 'connecté' | 'coupé' | 'injoignable'   (serveur PeerJS qui sert à se trouver)
//   salle   : '' | 'recherche' | 'trouvée' | 'introuvable'          (téléphone : la télé a-t-elle répondu ?)
//   essais  : téléphones en cours de connexion                       (télé)
//   ice     : '' ou l'état ICE de WebRTC (new, checking, connected, completed, disconnected, failed, closed)
//   chemin  : '' | 'direct' (même réseau) | 'internet' (direct, par l'adresse vue d'internet) | 'relais' (serveur TURN)
//   candidats : { host, srflx, relay } adresses trouvées par ce côté (relay = 0 : aucun relais TURN joignable)
//   erreur  : dernier message d'erreur ('' sinon)
//   force   : true quand le relais TURN est imposé (?relais=1 ou window.__radeauIce = 'relais', essais)
//   relais  : relais WebSocket (§47) : '' (pas utilisé) | 'connexion' | 'connecté' (télé : prête) | 'recherche' (téléphone :
//             serveur joint, attend la télé) | 'trouvée' (téléphone : liaison ouverte) | 'injoignable' | 'coupé'
//   relaisServeurs / relaisTotal : serveurs du relais joints / en tout
//   seul    : true quand le relais WebSocket est imposé (?relais=ws ou window.__radeauRelais = 'seul', essais) : pas de WebRTC
// chemin peut aussi valoir 'websocket' (liaison par le relais WebSocket).
function diagnostic(cb, depart) {
  const d = { serveur: 'connexion', salle: '', essais: 0, ice: '', chemin: '', candidats: { host: 0, srflx: 0, relay: 0 }, erreur: '', force: forceRelais(),
    relais: '', relaisServeurs: 0, relaisTotal: 0, seul: false, ...depart };
  const maj = (o) => { if (o) Object.assign(d, o); if (cb && cb.surDiag) try { cb.surDiag({ ...d, candidats: { ...d.candidats } }); } catch { /* */ } };
  return { d, maj };
}
/** Relais TURN imposé (aucun chemin direct) : pour essayer le relais chez soi (?relais=1 dans l'adresse) et dans les tests. */
function forceRelais() {
  if (typeof window === 'undefined') return false;
  return window.__radeauIce === 'relais' || /[?&]relais=1\b/.test(location.hash + location.search);
}
/** Relais WebSocket imposé (aucun WebRTC) : pour essayer le relais chez soi (?relais=ws) et dans les tests. */
function relaisSeul() {
  if (typeof window === 'undefined') return false;
  return window.__radeauRelais === 'seul' || /[?&]relais=ws\b/.test(location.hash + location.search);
}
const relaisActif = (cfg) => !!(cfg.manettes.relais && cfg.manettes.relais.actif && relayServers().length);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const texteErreurPeer = (e) => String((e && (e.type ? `${e.type} : ${e.message || ''}` : e.message)) || e || '').slice(0, 120);

/** Suit une connexion WebRTC (RTCPeerConnection de PeerJS) : état ICE, adresses trouvées, chemin choisi, réponse de la télé. */
function suivre(pc, maj, d) {
  if (!pc || !pc.addEventListener) return;
  let paire = false;
  const chemin = () => cheminDe(pc).then((c) => { if (c) maj({ chemin: c }); });
  const ice = () => {
    maj({ ice: pc.iceConnectionState });
    if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
      chemin();
      // WebRTC peut changer de chemin en cours de route (direct → relais TURN…) : on le suit.
      const it = !paire && pc.sctp && pc.sctp.transport && pc.sctp.transport.iceTransport;
      if (it && it.addEventListener) { paire = true; it.addEventListener('selectedcandidatepairchange', chemin); }
    }
  };
  pc.addEventListener('iceconnectionstatechange', ice);
  pc.addEventListener('icecandidate', (e) => {
    const t = e.candidate && (e.candidate.type || (/ typ (\w+)/.exec(e.candidate.candidate) || [])[1]);
    if (t === 'host' || t === 'srflx' || t === 'relay') { d.candidats[t]++; maj(); }
  });
  // La télé a répondu (sa réponse SDP est arrivée par le serveur) : la salle existe et la télé est là.
  pc.addEventListener('signalingstatechange', () => { if (pc.signalingState === 'stable' && pc.remoteDescription) maj({ salle: 'trouvée' }); });
}
/** Chemin choisi par WebRTC une fois connecté : relais TURN, direct sur le même réseau, ou direct par internet. */
async function cheminDe(pc) {
  try {
    const st = await pc.getStats();
    let paire = null;
    st.forEach((r) => { if (!paire && r.type === 'transport' && r.selectedCandidatePairId) paire = st.get(r.selectedCandidatePairId); });
    if (!paire) st.forEach((r) => { if (!paire && r.type === 'candidate-pair' && (r.selected || (r.nominated && r.state === 'succeeded'))) paire = r; });
    if (!paire) return '';
    const l = st.get(paire.localCandidateId), dist = st.get(paire.remoteCandidateId);
    if ((l && l.candidateType === 'relay') || (dist && dist.candidateType === 'relay')) return 'relais';
    return l && l.candidateType === 'host' ? 'direct' : 'internet';
  } catch { return ''; }
}

// ---------- Canal rapide (SPEC.md §50) ----------
/**
 * Second canal de données sur la connexion WebRTC de PeerJS : NON ordonné, sans réexpédition (config.manettes.canal).
 * « Négocié » : les deux côtés le créent avec le même numéro (id), sans échange de plus ; PeerJS ne le voit pas. null si
 * le navigateur ne sait pas (le canal fiable sert alors pour tout).
 */
function canalRapide(pc, cfg) {
  const C = cfg.manettes.canal;
  if (!C || !C.actif || !pc || typeof pc.createDataChannel !== 'function') return null;
  try { return pc.createDataChannel(C.nom, { negotiated: true, id: C.id, ordered: false, maxRetransmits: C.reessais }); } catch { return null; }
}
/** Envoi par le canal rapide : true s'il est parti par lui (ou s'il est jeté parce que le canal déborde : il serait périmé). */
function envoiRapide(dc, cfg, texte) {
  if (!dc || dc.readyState !== 'open') return false;
  if (dc.bufferedAmount <= cfg.manettes.canal.tampon) try { dc.send(texte); } catch { return false; }
  return true;
}
const typeCanal = (dc) => (dc && dc.readyState === 'open' ? 'rapide' : 'fiable');

// ---------- PeerJS ----------
async function peerjs() { return chargerScript('vendor/peerjs.min.js', 'Peer'); }
/** Réglages réseau de WebRTC : nos serveurs STUN et TURN (config.manettes.ice), relais imposé pour les essais. */
const optionsPeer = (cfg) => ({ debug: 1, config: { iceServers: cfg.manettes.ice, ...(forceRelais() ? { iceTransportPolicy: 'relay' } : {}) } });
/** Ouvre une adresse PeerJS (id = null : tirée au hasard par le serveur). */
function ouvrirPeer(Peer, id, ms, cfg) {
  return new Promise((ok, ko) => {
    const peer = id ? new Peer(id, optionsPeer(cfg)) : new Peer(optionsPeer(cfg));
    const t = setTimeout(() => { fin(); try { peer.destroy(); } catch { /* */ } ko(echec('Le serveur de connexion ne répond pas.', 'delai')); }, ms);
    const ouvert = () => { fin(); ok(peer); };
    const erreur = (e) => { fin(); try { peer.destroy(); } catch { /* */ } ko(e); };
    function fin() { clearTimeout(t); peer.off('open', ouvert); peer.off('error', erreur); }
    peer.on('open', ouvert);
    peer.on('error', erreur);
  });
}

// ---------- Télé ----------
async function sallePeerjs(cfg, cb) {
  const M = cfg.manettes, R = M.relais || {}, avecRelais = relaisActif(cfg), seul = avecRelais && relaisSeul();
  const { d, maj } = diagnostic(cb, avecRelais ? { relais: 'connexion', relaisTotal: relayServers().length, seul } : {});
  maj();
  const ms = M.attente * 1000;
  let ferme = false, n = 0, peer = null, hub = null, suiviRelais = 0;
  const liens = new Map(); // lien → connexion (PeerJS ou relais WebSocket : mêmes open, send, close, on('data'|'close'))

  // Un téléphone qui se connecte, par WebRTC (relais = false) ou par le relais WebSocket (relais = true).
  function brancher(conn, relais) {
    const lien = { id: (relais ? 'w' : 'p') + (++n), fermer: () => { try { conn.close(); } catch { /* */ } try { lien.vite && lien.vite.close(); } catch { /* */ } },
      vite: null, chemin: relais ? 'websocket' : '', ice: '', relais };
    let ouvert = false, enCours = !relais;
    const finEssai = () => { if (enCours) { enCours = false; maj({ essais: Math.max(0, d.essais - 1) }); } clearTimeout(abandon); };
    const arrive = () => {
      finEssai();
      if (ferme) { lien.fermer(); return; }
      ouvert = true; liens.set(lien, conn);
      if (relais) maj({ chemin: 'websocket' });
      else { // canal rapide : le téléphone crée le même de son côté
        lien.vite = canalRapide(conn.peerConnection, cfg);
        if (lien.vite) lien.vite.onmessage = (e) => { if (ouvert && typeof e.data === 'string') cb.surMessage(lien, e.data); };
      }
      cb.surArrivee(lien);
    };
    if (!relais) {
      maj({ essais: d.essais + 1, ice: 'new', chemin: '' });
      suivre(conn.peerConnection, (o) => { if (o && o.ice) lien.ice = o.ice; if (o && o.chemin) lien.chemin = o.chemin; maj(o && { ice: o.ice || d.ice, chemin: o.chemin || d.chemin }); }, d);
      conn.on('open', arrive);
    }
    // Tentative restée sans liaison : fermée, pour ne pas en garder des dizaines. Par le relais, le téléphone frappe sur
    // tous les serveurs en même temps et ne garde que le premier qui répond : les autres demandes restent muettes.
    const abandon = setTimeout(() => {
      if (ouvert || ferme) return;
      finEssai();
      if (!relais) maj({ erreur: 'Un téléphone a trouvé la salle, mais aucun chemin réseau n\'a marché (réseau trop restrictif).' });
      lien.fermer();
    }, (M.connexion + 5) * 1000);
    // Par le relais, le téléphone n'est compté arrivé qu'à son premier message (« salut », envoyé dès l'ouverture).
    conn.on('data', (x) => { if (relais && (typeof x !== 'string' || ferme)) return; if (relais && !ouvert) arrive(); if (ouvert) cb.surMessage(lien, x); });
    const part = () => { finEssai(); try { lien.vite && lien.vite.close(); } catch { /* */ } if (!ouvert) return; ouvert = false; liens.delete(lien); cb.surDepart(lien); };
    conn.on('close', part);
    conn.on('error', (e) => { if (!relais) maj({ erreur: texteErreurPeer(e) }); try { conn.close(); } catch { /* */ } part(); });
  }

  function brancherPeer(p) {
    peer = p;
    maj({ serveur: 'connecté' });
    p.on('connection', (conn) => brancher(conn, false));
    // Liaison au serveur de connexion perdue (Wi-Fi coupé un instant…) : les téléphones déjà là continuent (liaison
    // directe ou relais), on se réinscrit pour que les nouveaux puissent encore venir.
    p.on('disconnected', () => {
      if (ferme) return;
      maj({ serveur: 'coupé' });
      setTimeout(() => { if (!ferme && !p.destroyed) try { p.reconnect(); } catch { /* */ } }, 1500);
    });
    p.on('open', () => { if (!ferme) maj({ serveur: 'connecté' }); }); // réinscrit
    p.on('error', (e) => {
      if (ferme) return;
      maj({ erreur: texteErreurPeer(e) });
      // Avec le relais prêt, les nouveaux téléphones peuvent encore venir : rien à annoncer.
      if (cb.surErreur && !(hub && hub.mqs.length)) cb.surErreur(e);
    });
  }

  // 1) Adresse PeerJS (WebRTC). Avec le relais, on n'attend le serveur PeerJS que relais.peerTele s : s'il est lent, la
  //    salle s'ouvre par le relais et PeerJS se branche ensuite s'il finit par répondre (comme le mode en ligne).
  let Peer = null, code = '', tard = null;
  if (seul) maj({ serveur: 'non utilisé' });
  else { try { Peer = await peerjs(); } catch (e) { maj({ serveur: 'injoignable', erreur: texteErreurPeer(e) }); if (!avecRelais) throw e; } }
  if (Peer) {
    for (let essai = 0; essai < 6; essai++) { // code déjà pris par une autre télé : on en tire un autre
      code = nouveauCode(cfg);
      const ouverture = ouvrirPeer(Peer, M.prefixe + code, ms, cfg);
      const r = await Promise.race([ouverture.then((p) => ({ p }), (e) => ({ e })),
        ...(avecRelais ? [pause(R.peerTele * 1000).then(() => ({ lent: true }))] : [])]);
      if (r.p) { brancherPeer(r.p); break; }
      if (r.lent) { tard = ouverture; break; }
      if (r.e && r.e.type === 'unavailable-id') { code = ''; continue; }
      maj({ serveur: 'injoignable', erreur: texteErreurPeer(r.e) });
      if (!avecRelais) throw r.e;
      break; // salle par le relais seul, avec ce code (libre sur le serveur PeerJS pour autant qu'on sache)
    }
    if (!code) { maj({ serveur: 'injoignable', erreur: 'Aucun code libre.' }); throw echec('Aucun code libre.'); }
  }
  if (!code) code = nouveauCode(cfg);
  if (tard) {
    tard.then((p) => { if (ferme) { try { p.destroy(); } catch { /* */ } return; } brancherPeer(p); },
      (e) => { if (!ferme) maj({ serveur: 'injoignable', erreur: texteErreurPeer(e) }); });
  }

  // 2) Relais WebSocket : la télé écoute sur tous les serveurs du relais (RelayHub ne renonce jamais à un serveur).
  if (avecRelais) {
    const t0 = performance.now();
    hub = new RelayHub(R.salle + code, (conn) => brancher(conn, true), null);
    const etatRelais = () => {
      if (ferme) return;
      const k = hub.mqs.length;
      const e = k ? 'connecté' : d.relais === 'connecté' || d.relais === 'coupé' ? 'coupé' : performance.now() - t0 > ms ? 'injoignable' : 'connexion';
      if (e !== d.relais || k !== d.relaisServeurs) maj({ relais: e, relaisServeurs: k });
    };
    suiviRelais = setInterval(etatRelais, 500);
    // Sans PeerJS, la salle n'existe que par le relais : on attend qu'au moins un de ses serveurs réponde.
    if (!peer && !tard) {
      while (!hub.mqs.length && performance.now() - t0 < ms) await pause(100);
      etatRelais();
      if (!hub.mqs.length) {
        clearInterval(suiviRelais); hub.destroy();
        maj({ relais: 'injoignable', erreur: d.erreur || 'Ni le serveur PeerJS ni le relais ne répondent.' });
        throw echec('Ni le serveur de connexion ni le relais ne répondent.');
      }
    }
  }
  return {
    code,
    envoyer(lien, texte) { const c = liens.get(lien); if (c && c.open) try { c.send(texte); } catch { /* */ } },
    envoyerVite(lien, texte) { if (!envoiRapide(lien.vite, cfg, texte)) this.envoyer(lien, texte); },
    info: (lien) => ({ chemin: lien.chemin, ice: lien.relais ? '' : lien.ice, canal: lien.relais ? 'websocket' : typeCanal(lien.vite) }),
    fermer() {
      ferme = true; clearInterval(suiviRelais);
      for (const c of liens.values()) try { c.close(); } catch { /* */ }
      liens.clear();
      try { peer && peer.destroy(); } catch { /* */ }
      if (hub) hub.destroy();
    },
  };
}

// ---------- Téléphone ----------
const relaisRetenu = new Set(); // codes où la dernière liaison a dû passer par le relais : il est essayé tout de suite la fois suivante
const rid = () => Math.random().toString(36).slice(2, 10);

/**
 * Téléphone : liaison par le relais WebSocket (le même protocole que relayConnect de js/online/relay.js, que la télé
 * comprend avec RelayHub). Tous les serveurs du relais en même temps, une demande (identifiant) par serveur : le premier
 * où la télé répond gagne ; les autres demandes sont retirées (« x »). Le diagnostic suit l'état (d.relais…).
 * f = { surGagne(liaison), surInjoignable() } ; liaison = { envoyer(texte), fermer(), surMessage, surFermeture } (les deux
 * derniers sont posés par l'appelant). → { arreter() }
 */
function relaisTelephone(cfg, code, maj, d, f) {
  const R = cfg.manettes.relais, sujet = relayBase(R.salle + code), serveurs = relayServers();
  const cles = newKeys(); // chiffrement de bout en bout (ECDH + AES-GCM), absent hors https : en clair
  const essais = [];
  let fini = false, rates = 0;
  maj({ relais: 'connexion', relaisServeurs: 0, relaisTotal: serveurs.length });
  const retirer = (e) => {
    clearInterval(e.frappe);
    if (e.mq && e.joint) { try { e.mq.publish(sujet + '/h', JSON.stringify({ c: e.cid, t: 'x' })); } catch { /* */ } setTimeout(() => e.mq.close(), 300); }
    else if (e.mq) e.mq.close();
  };
  for (const srv of serveurs) {
    const e = { cid: rid() + rid(), mq: new Mqtt(srv), joint: false, repondu: false, frappe: 0 };
    essais.push(e);
    e.mq.connect(5000).then(async () => {
      if (fini) { e.mq.close(); return; }
      e.joint = true;
      maj({ relaisServeurs: d.relaisServeurs + 1, relais: d.relais === 'connexion' ? 'recherche' : d.relais });
      const k = await cles;
      if (fini) { retirer(e); return; }
      e.mq.subscribe(sujet + '/c/' + e.cid, async (txt) => {
        let m; try { m = JSON.parse(txt); } catch { return; }
        if (m.t === 'ok') {
          if (e.repondu || fini) return; // réponse répétée (on a frappé plusieurs fois)
          e.repondu = true; clearInterval(e.frappe);
          let ch = null;
          if (k && typeof m.k === 'string') { try { ch = cipher(await sharedKey(k, m.k, R.salle + code + '/' + e.cid)); } catch { return; } }
          if (fini) { retirer(e); return; }
          gagner(e, ch);
        } else if (e.liaison && !e.ferme) {
          if (m.t === 'x') e.fermer(); // la télé a fermé la liaison
          else if (m.t === 'e' && e.ch && typeof m.i === 'string' && typeof m.d === 'string') e.ch.open(m.i, m.d, (x) => { if (!e.ferme && typeof x === 'string') e.liaison.surMessage(x); });
          else if (m.t === 'd' && !e.ch && typeof m.d === 'string') e.liaison.surMessage(m.d);
        }
      });
      // On frappe à la porte (après la prise en compte de l'abonnement), puis régulièrement : une télé qui vient d'ouvrir
      // sa salle n'entend que les demandes faites après son arrivée.
      const bonjour = JSON.stringify({ c: e.cid, t: 'open', ...(k ? { k: k.pub } : {}) });
      setTimeout(() => { if (!e.repondu && !fini) e.mq.publish(sujet + '/h', bonjour); }, 250);
      e.frappe = setInterval(() => { if (!e.repondu && !fini) e.mq.publish(sujet + '/h', bonjour); }, R.frappe * 1000);
    }).catch(() => {
      if (fini) return;
      if (++rates === serveurs.length) { maj({ relais: 'injoignable' }); f.surInjoignable(); }
    });
  }
  function gagner(e, ch) {
    fini = true;
    for (const x of essais) if (x !== e) retirer(x);
    e.ch = ch; e.ferme = false;
    const sortant = sujet + '/h';
    e.fermer = () => { // fin de liaison vue d'ici (serveur perdu, télé qui ferme) : prévient l'appelant une fois
      if (e.ferme) return; e.ferme = true; clearInterval(e.frappe);
      try { e.mq.close(); } catch { /* */ }
      if (e.liaison.surFermeture) e.liaison.surFermeture();
    };
    e.mq.onclose = () => e.fermer();
    e.liaison = {
      surMessage: () => {}, surFermeture: null,
      envoyer(texte) {
        if (e.ferme) return;
        if (e.ch) e.ch.seal(texte, (i, dd) => { if (!e.ferme) e.mq.publish(sortant, JSON.stringify({ c: e.cid, t: 'e', i, d: dd })); });
        else e.mq.publish(sortant, JSON.stringify({ c: e.cid, t: 'd', d: texte }));
      },
      fermer() { // fermée par l'appelant : on prévient la télé (après les messages en cours de chiffrement), sans rappel
        if (e.ferme) return; e.ferme = true;
        const fin = () => { try { e.mq.publish(sortant, JSON.stringify({ c: e.cid, t: 'x' })); } catch { /* */ } setTimeout(() => e.mq.close(), 300); };
        if (e.ch) e.ch.after(fin); else fin();
      },
    };
    maj({ relais: 'trouvée' });
    f.surGagne(e.liaison);
  }
  return { arreter() { if (fini) return; fini = true; for (const x of essais) retirer(x); } };
}

/**
 * Téléphone : connexion à la télé en cfg.manettes.connexion s AU PLUS (tout compris), par WebRTC (PeerJS) ou par le
 * relais WebSocket (§47). Erreurs (champ type) :
 *   'serveur'     ni le serveur de connexion ni le relais ne répondent (pas d'internet ?)
 *   'introuvable' aucune télé n'a ouvert cette salle (code faux, salle fermée) : le serveur PeerJS le dit, et la télé
 *                 n'a pas répondu non plus sur le relais en relais.introuvable s
 *   'injoignable' la salle existe peut-être, mais la télé n'a pas répondu à temps
 *   'reseau'      la télé a répondu, mais aucun chemin réseau ne passe entre les deux (ni WebRTC, ni le relais)
 */
function rejoindrePeerjs(cfg, code, cb) {
  const M = cfg.manettes, R = M.relais || {}, avecRelais = relaisActif(cfg), seul = avecRelais && relaisSeul();
  const { d, maj } = diagnostic(cb, { salle: '', seul, ...(seul ? { serveur: 'non utilisé' } : {}) });
  maj();
  const t0 = performance.now(), total = M.connexion * 1000;
  const reste = () => Math.max(300, total - (performance.now() - t0));
  return new Promise((ok, ko) => {
    let fini = false, peer = null, rel = null, tRelais = 0, tIntrouvable = 0;
    let direct = seul ? 'aucun' : 'essai'; // WebRTC : 'essai' en cours, sinon la cause de son échec
    const minuteur = setTimeout(() => conclure(), total);
    const nettoyer = () => { clearTimeout(minuteur); clearTimeout(tRelais); clearTimeout(tIntrouvable); };
    const fermerDirect = () => { try { peer && peer.destroy(); } catch { /* */ } peer = null; };

    function conclure() {
      if (fini) return;
      fini = true; nettoyer(); fermerDirect(); if (rel) rel.arreter();
      if (direct === 'introuvable') { maj({ salle: 'introuvable' }); ko(echec('Aucune télé avec ce code.', 'introuvable')); }
      else if (d.salle === 'trouvée' || direct === 'reseau') ko(echec('La télé a répondu, mais aucun chemin réseau ne passe entre le téléphone et la télé.', 'reseau'));
      else if ((direct === 'serveur' || direct === 'aucun') && (!rel || d.relais === 'injoignable')) ko(echec('Le serveur de connexion ne répond pas.', 'serveur'));
      else ko(echec('La télé ne répond pas.', 'injoignable'));
    }
    // Les deux chemins ont échoué (ou WebRTC seul, sans relais) : inutile d'attendre la fin du délai.
    const verifier = () => { if (!fini && direct !== 'essai' && (!avecRelais || (rel && d.relais === 'injoignable'))) conclure(); };
    function lancerRelais() {
      if (rel || fini || !avecRelais) return;
      rel = relaisTelephone(cfg, code, maj, d, {
        surGagne: (liaison) => {
          if (fini) { liaison.fermer(); return; }
          fini = true; nettoyer(); fermerDirect();
          relaisRetenu.add(code);
          maj({ salle: 'trouvée', chemin: 'websocket' });
          liaison.surMessage = (x) => cb.surMessage(x);
          let ferme = false;
          liaison.surFermeture = () => { if (ferme) return; ferme = true; cb.surFermeture(); };
          const envoyer = (t) => { if (!ferme) liaison.envoyer(t); };
          ok({ relais: true, envoyer, envoyerVite: (t) => { envoyer(t); return false; }, canal: () => 'websocket', fermer: () => { ferme = true; liaison.fermer(); } });
        },
        surInjoignable: verifier,
      });
    }
    function echecDirect(type) {
      if (fini || direct !== 'essai') return;
      direct = type; fermerDirect();
      if (!avecRelais) { conclure(); return; }
      lancerRelais(); // WebRTC a échoué : le relais tout de suite
      // « Aucune télé avec ce code » du serveur PeerJS : la télé n'a peut-être que le relais (serveur PeerJS en panne de
      // son côté) ; on lui laisse relais.introuvable s pour répondre avant de le dire.
      if (type === 'introuvable') tIntrouvable = setTimeout(conclure, R.introuvable * 1000);
      verifier();
    }

    // Relais : tout de suite si la liaison précédente avec cette salle a dû passer par lui (ou s'il est imposé), sinon
    // après relais.direct s si WebRTC n'a encore rien ouvert.
    if (avecRelais) { if (seul || relaisRetenu.has(code)) lancerRelais(); else tRelais = setTimeout(lancerRelais, R.direct * 1000); }
    if (seul) return;

    (async () => {
      let Peer;
      try { Peer = await peerjs(); } catch (e) { maj({ serveur: 'injoignable', erreur: texteErreurPeer(e) }); echecDirect('serveur'); return; }
      if (fini) return;
      let p;
      try { p = await ouvrirPeer(Peer, null, reste(), cfg); }
      catch (e) { if (!fini) { maj({ serveur: 'injoignable', erreur: texteErreurPeer(e) }); echecDirect('serveur'); } return; }
      if (fini) { try { p.destroy(); } catch { /* */ } return; }
      peer = p;
      maj({ serveur: 'connecté', salle: 'recherche' });
      const c = p.connect(M.prefixe + code, { serialization: 'raw', reliable: true });
      suivre(c.peerConnection, (o) => { if (fini) return; maj(o); if (o && o.ice === 'failed') echecDirect('reseau'); }, d);
      c.on('open', () => {
        if (fini) { try { c.close(); } catch { /* */ } return; }
        fini = true; nettoyer(); if (rel) rel.arreter();
        relaisRetenu.delete(code);
        maj({ salle: 'trouvée' });
        let ferme = false;
        const vite = canalRapide(c.peerConnection, cfg); // canal rapide : la télé crée le même de son côté
        const fin = () => { if (ferme) return; ferme = true; try { vite && vite.close(); } catch { /* */ } try { p.destroy(); } catch { /* */ } cb.surFermeture(); };
        c.on('data', (x) => { if (!ferme) cb.surMessage(x); });
        if (vite) vite.onmessage = (e) => { if (!ferme && typeof e.data === 'string') cb.surMessage(e.data); };
        c.on('close', fin);
        c.on('error', fin);
        const envoyer = (texte) => { if (!ferme && c.open) try { c.send(texte); } catch { /* */ } };
        ok({
          envoyer,
          envoyerVite(texte) { if (ferme) return false; if (envoiRapide(vite, cfg, texte)) return true; envoyer(texte); return false; },
          canal: () => typeCanal(vite),
          fermer() { ferme = true; try { vite && vite.close(); } catch { /* */ } try { c.close(); } catch { /* */ } try { p.destroy(); } catch { /* */ } },
        });
      });
      c.on('error', (e) => { if (fini) return; maj({ erreur: texteErreurPeer(e) }); echecDirect('reseau'); });
      p.on('error', (e) => {
        if (fini) return;
        maj({ erreur: texteErreurPeer(e) });
        if (e && e.type === 'peer-unavailable') { if (!rel || d.relais !== 'trouvée') maj({ salle: 'introuvable' }); echecDirect('introuvable'); }
        else if (e && /network|server|socket/.test(String(e.type))) { maj({ serveur: 'injoignable' }); echecDirect('serveur'); }
      });
      p.on('disconnected', () => { if (!fini) maj({ serveur: 'coupé' }); });
    })();
  });
}

// ---------- BroadcastChannel (tests : même navigateur, sans réseau) ----------
const nomCanal = (code) => 'ambiance-radeau-' + code;
async function salleCanal(cfg, cb) {
  diagnostic(cb, { serveur: 'connecté', ice: '—' }).maj();
  const code = nouveauCode(cfg), bc = new BroadcastChannel(nomCanal(code)), liens = new Map(); // id du téléphone → lien
  const part = (lien) => { if (liens.delete(lien.id)) cb.surDepart(lien); };
  bc.onmessage = ({ data: m }) => {
    if (!m || m.vers !== 'tele') return;
    if (m.type === 'ouvre' && !liens.has(m.de)) {
      const lien = { id: m.de, fermer: () => { bc.postMessage({ vers: m.de, type: 'ferme' }); part(lien); } };
      liens.set(m.de, lien);
      bc.postMessage({ vers: m.de, type: 'accepte' });
      cb.surArrivee(lien);
    } else if (m.type === 'msg') { const l = liens.get(m.de); if (l) cb.surMessage(l, m.t); }
    else if (m.type === 'ferme') { const l = liens.get(m.de); if (l) part(l); }
  };
  return {
    code,
    envoyer(lien, texte) { if (liens.get(lien.id) === lien) bc.postMessage({ vers: lien.id, type: 'msg', t: texte }); },
    envoyerVite(lien, texte) { this.envoyer(lien, texte); },
    info: () => ({ chemin: 'canal', ice: '', canal: 'essai' }),
    fermer() { for (const id of liens.keys()) bc.postMessage({ vers: id, type: 'ferme' }); liens.clear(); bc.close(); },
  };
}
async function rejoindreCanal(cfg, code, cb) {
  const { maj } = diagnostic(cb, { serveur: 'connecté', salle: 'recherche', ice: '—' });
  maj();
  const bc = new BroadcastChannel(nomCanal(code)), moi = 'm' + Math.random().toString(36).slice(2, 10);
  let fini = false;
  await Promise.race([
    new Promise((ok) => {
      bc.onmessage = ({ data: m }) => {
        if (!m || m.vers !== moi) return;
        if (m.type === 'accepte') { maj({ salle: 'trouvée' }); ok(); }
        else if (m.type === 'msg' && !fini) cb.surMessage(m.t);
        else if (m.type === 'ferme' && !fini) { fini = true; bc.close(); cb.surFermeture(); }
      };
      bc.postMessage({ vers: 'tele', de: moi, type: 'ouvre' });
    }),
    // Pas de serveur ici : sans réponse, aucune télé n'a ce code (comme « peer-unavailable » de PeerJS).
    new Promise((_, ko) => setTimeout(() => ko(echec('Aucune télé avec ce code.', 'introuvable')), Math.min(cfg.manettes.connexion * 1000, 3000))),
  ]).catch((e) => { bc.close(); maj({ salle: 'introuvable', erreur: e.message }); throw e; });
  const envoyer = (texte) => { if (!fini) bc.postMessage({ vers: 'tele', de: moi, type: 'msg', t: texte }); };
  return {
    envoyer,
    envoyerVite(texte) { envoyer(texte); return false; },
    canal: () => 'essai',
    fermer() { if (fini) return; fini = true; bc.postMessage({ vers: 'tele', de: moi, type: 'ferme' }); bc.close(); },
  };
}

// ---------- L'interface ----------
export function creerSalle(cfg, cb) {
  const f = facon(cfg);
  if (f === 'canal') return salleCanal(cfg, cb);
  if (f === 'panne') { diagnostic(cb, { serveur: 'injoignable', erreur: 'panne (essai)' }).maj(); return Promise.reject(echec('Connexion impossible (essai).')); }
  return sallePeerjs(cfg, cb);
}
export function rejoindre(cfg, code, cb) {
  const f = facon(cfg);
  if (f === 'canal') return rejoindreCanal(cfg, code, cb);
  if (f === 'panne') { diagnostic(cb, { serveur: 'injoignable', erreur: 'panne (essai)' }).maj(); return Promise.reject(echec('Connexion impossible (essai).', 'serveur')); }
  return rejoindrePeerjs(cfg, code, cb);
}
