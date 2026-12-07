// Jeu du radeau : le transport des manettes-téléphones (SPEC.md §45). TOUT le réseau des manettes passe par ce module,
// derrière une interface simple, pour pouvoir le remplacer plus tard sans toucher au reste :
//
//   creerSalle(cfg, { surArrivee(lien), surMessage(lien, texte), surDepart(lien), surErreur(e), surDiag(d) }) → Promise<salle>
//       salle = { code, envoyer(lien, texte), fermer() }      (côté télé ; lien = un téléphone : { id, fermer() })
//   rejoindre(cfg, code, { surMessage(texte), surFermeture(), surDiag(d) }) → Promise<{ envoyer(texte), fermer() }>
//                                                            (côté téléphone ; échec : Error avec un type, voir rejoindrePeerjs)
//   surDiag(d) : petit diagnostic à afficher (voir « Diagnostic » plus bas).
//
// Les messages sont des textes (le JSON est fait par l'appelant) : la télé vérifie leur taille avant de les lire.
// Façons de faire (cfg.manettes.transport) :
//   · 'peerjs' : WebRTC avec PeerJS (vendor/peerjs.min.js, déjà utilisé par le mode en ligne de l'appli). Le serveur public
//     et gratuit de PeerJS sert seulement à se trouver ; ensuite les messages vont directement du téléphone à la télé, ou
//     par un relais TURN public si le direct est impossible (serveurs : config.manettes.ice, SPEC.md §46).
//   · 'canal' : BroadcastChannel, entre onglets du même navigateur : tests sans réseau.
//   · 'panne' : la connexion échoue tout de suite (tests de l'écran d'échec).
// Les tests choisissent avec window.__radeauTransport (avant le chargement de la page).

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
function diagnostic(cb, depart) {
  const d = { serveur: 'connexion', salle: '', essais: 0, ice: '', chemin: '', candidats: { host: 0, srflx: 0, relay: 0 }, erreur: '', force: forceRelais(), ...depart };
  const maj = (o) => { if (o) Object.assign(d, o); if (cb && cb.surDiag) try { cb.surDiag({ ...d, candidats: { ...d.candidats } }); } catch { /* */ } };
  return { d, maj };
}
/** Relais TURN imposé (aucun chemin direct) : pour essayer le relais chez soi (?relais=1 dans l'adresse) et dans les tests. */
function forceRelais() {
  if (typeof window === 'undefined') return false;
  return window.__radeauIce === 'relais' || /[?&]relais=1\b/.test(location.hash + location.search);
}
const texteErreurPeer = (e) => String((e && (e.type ? `${e.type} : ${e.message || ''}` : e.message)) || e || '').slice(0, 120);

/** Suit une connexion WebRTC (RTCPeerConnection de PeerJS) : état ICE, adresses trouvées, chemin choisi, réponse de la télé. */
function suivre(pc, maj, d) {
  if (!pc || !pc.addEventListener) return;
  const ice = () => {
    maj({ ice: pc.iceConnectionState });
    if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') cheminDe(pc).then((c) => { if (c) maj({ chemin: c }); });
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

async function sallePeerjs(cfg, cb) {
  const { d, maj } = diagnostic(cb);
  maj();
  const ms = cfg.manettes.attente * 1000;
  let Peer;
  try { Peer = await peerjs(); } catch (e) { maj({ serveur: 'injoignable', erreur: texteErreurPeer(e) }); throw e; }
  let peer = null, code = '';
  for (let essai = 0; essai < 6 && !peer; essai++) { // code déjà pris par une autre télé : on en tire un autre
    code = nouveauCode(cfg);
    try { peer = await ouvrirPeer(Peer, cfg.manettes.prefixe + code, ms, cfg); }
    catch (e) { if (!e || e.type !== 'unavailable-id') { maj({ serveur: 'injoignable', erreur: texteErreurPeer(e) }); throw e; } }
  }
  if (!peer) { maj({ serveur: 'injoignable', erreur: 'Aucun code libre.' }); throw echec('Aucun code libre.'); }
  maj({ serveur: 'connecté' });
  let ferme = false, n = 0;
  const liens = new Map(); // lien → connexion PeerJS
  peer.on('connection', (conn) => {
    const lien = { id: 'p' + (++n), fermer: () => { try { conn.close(); } catch { /* */ } } };
    let ouvert = false, enCours = true;
    const finEssai = () => { if (enCours) { enCours = false; clearTimeout(abandon); maj({ essais: Math.max(0, d.essais - 1) }); } };
    maj({ essais: d.essais + 1, ice: 'new', chemin: '' });
    suivre(conn.peerConnection, (o) => maj(o && { ice: o.ice || d.ice, chemin: o.chemin || d.chemin }), d);
    // Tentative restée sans liaison (aucun chemin réseau) : fermée, pour ne pas en garder des dizaines.
    const abandon = setTimeout(() => {
      if (ouvert || ferme) return;
      finEssai();
      maj({ erreur: 'Un téléphone a trouvé la salle, mais aucun chemin réseau n\'a marché (réseau trop restrictif).' });
      try { conn.close(); } catch { /* */ }
    }, (cfg.manettes.connexion + 5) * 1000);
    conn.on('open', () => { finEssai(); if (ferme) { conn.close(); return; } ouvert = true; liens.set(lien, conn); cb.surArrivee(lien); });
    conn.on('data', (x) => { if (ouvert) cb.surMessage(lien, x); });
    const part = () => { finEssai(); if (!ouvert) return; ouvert = false; liens.delete(lien); cb.surDepart(lien); };
    conn.on('close', part);
    conn.on('error', (e) => { maj({ erreur: texteErreurPeer(e) }); try { conn.close(); } catch { /* */ } part(); });
  });
  // Liaison au serveur de connexion perdue (Wi-Fi coupé un instant…) : les téléphones déjà là continuent (liaison directe),
  // on se réinscrit pour que les nouveaux puissent encore venir.
  peer.on('disconnected', () => {
    if (ferme) return;
    maj({ serveur: 'coupé' });
    setTimeout(() => { if (!ferme && !peer.destroyed) try { peer.reconnect(); } catch { /* */ } }, 1500);
  });
  peer.on('open', () => { if (!ferme) maj({ serveur: 'connecté' }); }); // réinscrit
  peer.on('error', (e) => { if (ferme) return; maj({ erreur: texteErreurPeer(e) }); if (cb.surErreur) cb.surErreur(e); });
  return {
    code,
    envoyer(lien, texte) { const c = liens.get(lien); if (c && c.open) try { c.send(texte); } catch { /* */ } },
    fermer() { ferme = true; for (const c of liens.values()) try { c.close(); } catch { /* */ } liens.clear(); try { peer.destroy(); } catch { /* */ } },
  };
}

/**
 * Téléphone : connexion à la télé en cfg.manettes.connexion s AU PLUS (tout compris). Erreurs (champ type) :
 *   'serveur'     le serveur de connexion ne répond pas (pas d'internet ?)
 *   'introuvable' aucune télé n'a ouvert cette salle (code faux, salle fermée)
 *   'injoignable' la salle existe peut-être, mais la télé n'a pas répondu à temps
 *   'reseau'      la télé a répondu, mais aucun chemin réseau ne passe entre les deux (réseau trop restrictif)
 */
async function rejoindrePeerjs(cfg, code, cb) {
  const { d, maj } = diagnostic(cb, { salle: '' });
  maj();
  const t0 = performance.now(), total = cfg.manettes.connexion * 1000;
  const reste = () => Math.max(300, total - (performance.now() - t0));
  let Peer, peer;
  try { Peer = await peerjs(); } catch (e) { maj({ serveur: 'injoignable', erreur: texteErreurPeer(e) }); throw echec('Le programme de connexion n\'a pas pu être chargé.', 'serveur'); }
  try { peer = await ouvrirPeer(Peer, null, reste(), cfg); }
  catch (e) { maj({ serveur: 'injoignable', erreur: texteErreurPeer(e) }); throw echec('Le serveur de connexion ne répond pas.', 'serveur'); }
  maj({ serveur: 'connecté', salle: 'recherche' });
  try {
    const conn = await new Promise((ok, ko) => {
      let fini = false;
      const rate = (e) => { if (fini) return; fini = true; clearTimeout(minuteur); ko(e); };
      const minuteur = setTimeout(() => rate(d.salle === 'trouvée'
        ? echec('La télé a répondu, mais aucun chemin réseau ne passe entre le téléphone et la télé.', 'reseau')
        : echec('La télé ne répond pas.', 'injoignable')), reste());
      const c = peer.connect(cfg.manettes.prefixe + code, { serialization: 'raw', reliable: true });
      suivre(c.peerConnection, (o) => {
        maj(o);
        if (o && o.ice === 'failed') rate(echec('Aucun chemin réseau ne passe entre le téléphone et la télé.', 'reseau'));
      }, d);
      c.on('open', () => { if (fini) return; fini = true; clearTimeout(minuteur); ok(c); });
      c.on('error', (e) => { maj({ erreur: texteErreurPeer(e) }); rate(echec('Connexion à la télé impossible.', 'reseau')); });
      peer.on('error', (e) => {
        maj({ erreur: texteErreurPeer(e) });
        if (e && e.type === 'peer-unavailable') { maj({ salle: 'introuvable' }); rate(echec('Aucune télé avec ce code.', 'introuvable')); }
        else if (e && /network|server|socket/.test(String(e.type))) { maj({ serveur: 'injoignable' }); rate(echec('Liaison au serveur de connexion perdue.', 'serveur')); }
      });
      peer.on('disconnected', () => { if (!fini) maj({ serveur: 'coupé' }); });
    });
    maj({ salle: 'trouvée' });
    let fini = false;
    const fin = () => { if (fini) return; fini = true; try { peer.destroy(); } catch { /* */ } cb.surFermeture(); };
    conn.on('data', (x) => { if (!fini) cb.surMessage(x); });
    conn.on('close', fin);
    conn.on('error', fin);
    return {
      envoyer(texte) { if (!fini && conn.open) try { conn.send(texte); } catch { /* */ } },
      fermer() { fini = true; try { conn.close(); } catch { /* */ } try { peer.destroy(); } catch { /* */ } },
    };
  } catch (e) { try { peer.destroy(); } catch { /* */ } throw e; }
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
  return {
    envoyer(texte) { if (!fini) bc.postMessage({ vers: 'tele', de: moi, type: 'msg', t: texte }); },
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
