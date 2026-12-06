// Jeu du radeau : le transport des manettes-téléphones (SPEC.md §45). TOUT le réseau des manettes passe par ce module,
// derrière une interface simple, pour pouvoir le remplacer plus tard sans toucher au reste :
//
//   creerSalle(cfg, { surArrivee(lien), surMessage(lien, texte), surDepart(lien), surErreur(e) }) → Promise<salle>
//       salle = { code, envoyer(lien, texte), fermer() }      (côté télé ; lien = un téléphone : { id, fermer() })
//   rejoindre(cfg, code, { surMessage(texte), surFermeture(), surErreur(e) }) → Promise<{ envoyer(texte), fermer() }>
//                                                            (côté téléphone)
//
// Les messages sont des textes (le JSON est fait par l'appelant) : la télé vérifie leur taille avant de les lire.
// Façons de faire (cfg.manettes.transport) :
//   · 'peerjs' : WebRTC avec PeerJS (vendor/peerjs.min.js, déjà utilisé par le mode en ligne de l'appli). Le serveur public
//     et gratuit de PeerJS sert seulement à se trouver ; ensuite les messages vont directement du téléphone à la télé sur le
//     même Wi-Fi, ou par le relais public de PeerJS (TURN) si le direct est impossible.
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
const delai = (ms, texte) => new Promise((_, ko) => setTimeout(() => ko(echec(texte, 'delai')), ms));

// ---------- PeerJS ----------
async function peerjs() { return chargerScript('vendor/peerjs.min.js', 'Peer'); }
/** Ouvre une adresse PeerJS (id = null : tirée au hasard par le serveur). */
function ouvrirPeer(Peer, id, ms) {
  return new Promise((ok, ko) => {
    const peer = id ? new Peer(id, { debug: 1 }) : new Peer({ debug: 1 }); // réglages réseau par défaut de PeerJS (STUN + relais public)
    const t = setTimeout(() => { fin(); try { peer.destroy(); } catch { /* */ } ko(echec('Le serveur de connexion ne répond pas.', 'delai')); }, ms);
    const ouvert = () => { fin(); ok(peer); };
    const erreur = (e) => { fin(); try { peer.destroy(); } catch { /* */ } ko(e); };
    function fin() { clearTimeout(t); peer.off('open', ouvert); peer.off('error', erreur); }
    peer.on('open', ouvert);
    peer.on('error', erreur);
  });
}

async function sallePeerjs(cfg, cb) {
  const Peer = await peerjs(), ms = cfg.manettes.attente * 1000;
  let peer = null, code = '';
  for (let essai = 0; essai < 6 && !peer; essai++) { // code déjà pris par une autre télé : on en tire un autre
    code = nouveauCode(cfg);
    try { peer = await ouvrirPeer(Peer, cfg.manettes.prefixe + code, ms); } catch (e) { if (!e || e.type !== 'unavailable-id') throw e; }
  }
  if (!peer) throw echec('Aucun code libre.');
  let ferme = false, n = 0;
  const liens = new Map(); // lien → connexion PeerJS
  peer.on('connection', (conn) => {
    const lien = { id: 'p' + (++n), fermer: () => { try { conn.close(); } catch { /* */ } } };
    let ouvert = false;
    conn.on('open', () => { if (ferme) { conn.close(); return; } ouvert = true; liens.set(lien, conn); cb.surArrivee(lien); });
    conn.on('data', (d) => { if (ouvert) cb.surMessage(lien, d); });
    const part = () => { if (!ouvert) return; ouvert = false; liens.delete(lien); cb.surDepart(lien); };
    conn.on('close', part);
    conn.on('error', () => { try { conn.close(); } catch { /* */ } part(); });
  });
  // Liaison au serveur de connexion perdue (Wi-Fi coupé un instant…) : les téléphones déjà là continuent (liaison directe),
  // on se réinscrit pour que les nouveaux puissent encore venir.
  peer.on('disconnected', () => { if (!ferme) setTimeout(() => { if (!ferme && !peer.destroyed) try { peer.reconnect(); } catch { /* */ } }, 1500); });
  peer.on('error', (e) => { if (!ferme && cb.surErreur) cb.surErreur(e); });
  return {
    code,
    envoyer(lien, texte) { const c = liens.get(lien); if (c && c.open) try { c.send(texte); } catch { /* */ } },
    fermer() { ferme = true; for (const c of liens.values()) try { c.close(); } catch { /* */ } liens.clear(); try { peer.destroy(); } catch { /* */ } },
  };
}

async function rejoindrePeerjs(cfg, code, cb) {
  const Peer = await peerjs(), ms = cfg.manettes.attente * 1000;
  const peer = await ouvrirPeer(Peer, null, ms);
  try {
    const conn = await Promise.race([
      new Promise((ok, ko) => {
        const c = peer.connect(cfg.manettes.prefixe + code, { serialization: 'raw', reliable: true });
        c.on('open', () => ok(c));
        peer.on('error', (e) => ko(e && e.type === 'peer-unavailable' ? echec('Aucune télé avec ce code.', 'introuvable') : e));
      }),
      delai(ms, 'La télé ne répond pas.'),
    ]);
    let fini = false;
    const fin = () => { if (fini) return; fini = true; try { peer.destroy(); } catch { /* */ } cb.surFermeture(); };
    conn.on('data', (d) => { if (!fini) cb.surMessage(d); });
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
  const bc = new BroadcastChannel(nomCanal(code)), moi = 'm' + Math.random().toString(36).slice(2, 10);
  let fini = false;
  await Promise.race([
    new Promise((ok) => {
      bc.onmessage = ({ data: m }) => {
        if (!m || m.vers !== moi) return;
        if (m.type === 'accepte') ok();
        else if (m.type === 'msg' && !fini) cb.surMessage(m.t);
        else if (m.type === 'ferme' && !fini) { fini = true; bc.close(); cb.surFermeture(); }
      };
      bc.postMessage({ vers: 'tele', de: moi, type: 'ouvre' });
    }),
    // Pas de serveur ici : sans réponse, aucune télé n'a ce code (comme « peer-unavailable » de PeerJS).
    new Promise((_, ko) => setTimeout(() => ko(echec('Aucune télé avec ce code.', 'introuvable')), Math.min(cfg.manettes.attente * 1000, 3000))),
  ]).catch((e) => { bc.close(); throw e; });
  return {
    envoyer(texte) { if (!fini) bc.postMessage({ vers: 'tele', de: moi, type: 'msg', t: texte }); },
    fermer() { if (fini) return; fini = true; bc.postMessage({ vers: 'tele', de: moi, type: 'ferme' }); bc.close(); },
  };
}

// ---------- L'interface ----------
export function creerSalle(cfg, cb) {
  const f = facon(cfg);
  if (f === 'canal') return salleCanal(cfg, cb);
  if (f === 'panne') return Promise.reject(echec('Connexion impossible (essai).'));
  return sallePeerjs(cfg, cb);
}
export function rejoindre(cfg, code, cb) {
  const f = facon(cfg);
  if (f === 'canal') return rejoindreCanal(cfg, code, cb);
  if (f === 'panne') return Promise.reject(echec('Connexion impossible (essai).'));
  return rejoindrePeerjs(cfg, code, cb);
}
