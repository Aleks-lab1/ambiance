// Jeu du radeau : les manettes-téléphones (TV Mode, SPEC.md §45). Adaptation pour jouer sur la télé : la télé fait
// autorité et fait tourner TOUT le jeu (physique, 3D, sons) ; chaque téléphone n'est qu'une manette (joystick + bouton
// « Péter ») qui envoie ses commandes. Seules les commandes changent : aucune mécanique de jeu ici.
// Ce module (sans 3D ni écran) : le protocole, le nettoyage des noms, la couleur de la jauge (même calcul que les fesses)
// et la salle côté télé (places, validation de tout ce qui arrive, présence, déconnexions, délai aller-retour).
// Le réseau lui-même est dans transport.js (une seule interface : on peut le remplacer).
//
// Messages : textes JSON, champ t = type. Rien de personnel : une identité tirée au hasard dans le téléphone (pour
// retrouver sa place après une coupure) et un nom facultatif choisi par le joueur.
//   téléphone → télé : salut { v, id, nom, a }  arrivée (v = version du protocole, a = animal voulu)
//                      choix { a, nom }         animal (0-3) et nom, dans la salle d'attente
//                      c<n>,<x>,<p>,<appuis>,<temps>,<geste>   ÉTAT COMPLET de la manette (SPEC.md §50), texte court
//                               (pas du JSON : lu sans rien créer) : n = numéro croissant, x = joystick (-1…1),
//                               p = bouton (0/1), appuis = nombre d'appuis sur « Péter » depuis l'ouverture de la page,
//                               temps = horloge du téléphone (ms, sert à mesurer l'âge des commandes), geste = 1
//                               pendant un geste. Par le canal rapide
//                               (non ordonné, sans réexpédition) au moins config.manettes.envois fois/s pendant un geste ;
//                               chaque appui, relâchement, début et fin de glisse partent AUSSI par le canal fiable.
//                               La télé ignore tout état plus ancien que le dernier reçu.
//                      la {}                    présence, chaque seconde
//                      pong { n }               réponse à un ping (délai aller-retour)
//                      quitte {}                le joueur s'en va
//   télé → téléphone : bienvenue { a, nom, libres, etat }   etat : 'attente' | 'jeu' | 'spectateur'
//                      libres { libres }        animaux libres (salle d'attente)
//                      choix { a, nom }         choix accepté (ou corrigé)
//                      etat { e, a }            la partie commence ('jeu' / 'spectateur') ou se termine ('attente')
//                      j { k, b }               jauge du joueur (0…1, même valeur que ses fesses) et blocage (0/1)
//                      ping { n, r }            r = délai aller-retour moyen mesuré (ms)
//                      refus { raison }         'plein' | 'version'
//                      adieu {}                 la télé ferme la salle
import { creerSalle } from './transport.js';
import { Fenetre } from './fenetre.js';

export const VERSION = 2; // 2 : état complet numéroté, canal rapide (SPEC.md §50)

/** État de la manette → texte « c<n>,<x>,<p>,<appuis>,<temps>,<geste> » (côté téléphone). */
export const texteEtat = (n, x, p, appuis, temps, geste) => 'c' + n + ',' + x + ',' + p + ',' + appuis + ',' + temps.toFixed(1) + ',' + geste;
/**
 * Texte « c<n>,<x>,<p>,<appuis>,<temps>,<geste> » → ses 6 nombres dans `sortie` (Float64Array), SANS rien créer (côté
 * télé, à chaque message). false s'il est mal formé (le sens des nombres est vérifié ensuite).
 */
export function lireEtat(s, sortie) {
  const L = s.length;
  if (L < 12 || L > 80 || s.charCodeAt(0) !== 99) return false;
  let i = 1, n = 0;
  while (n < 6) {
    let neg = false, ent = 0, frac = 0, div = 1, chiffres = 0, point = false;
    if (i < L && s.charCodeAt(i) === 45) { neg = true; i++; }
    for (; i < L; i++) {
      const c = s.charCodeAt(i);
      if (c === 44) break; // virgule
      if (c === 46 && !point) { point = true; continue; }
      if (c < 48 || c > 57 || ++chiffres > 16) return false;
      if (point) { frac = frac * 10 + (c - 48); div *= 10; } else ent = ent * 10 + (c - 48);
    }
    if (!chiffres) return false;
    sortie[n++] = (neg ? -(ent + frac / div) : ent + frac / div);
    if (i >= L) break;
    i++;
  }
  return n === 6 && i >= L;
}

/** Nom choisi par le joueur → nom propre : lettres, chiffres, espaces, ' - . seulement, `max` caractères au plus. */
export function nettoyerNom(texte, max) {
  const s = String(texte == null ? '' : texte).normalize('NFC').replace(/[^\p{L}\p{N} '\-.]/gu, '').replace(/\s+/g, ' ').trim();
  return [...s].slice(0, max).join('').trim();
}

/** Texte reçu → message (objet avec un type), ou null s'il est trop long ou mal formé. */
export function lireMessage(texte, max) {
  if (typeof texte !== 'string' || texte.length > max) return null;
  let m;
  try { m = JSON.parse(texte); } catch { return null; }
  return m && typeof m === 'object' && !Array.isArray(m) && typeof m.t === 'string' ? m : null;
}

/** Identité d'un téléphone : tirée au hasard (lettres et chiffres). */
export const identiteValide = (id) => typeof id === 'string' && /^[a-z0-9]{8,32}$/.test(id);
export function nouvelleIdentite() {
  const t = new Uint32Array(4);
  crypto.getRandomValues(t);
  return [...t].map((n) => n.toString(36)).join('').slice(0, 24).padEnd(8, '0');
}

// Couleur de la jauge (bouton « Péter » du téléphone) : EXACTEMENT le calcul des fesses (rougir() de joueurs.js) :
// couleur du corps → teinte intermédiaire (fessesMilieu) à personnages.milieuFesses → rouge (pets.rougeFesses), mélangés
// en couleurs linéaires comme Three.js, puis rendus en sRGB comme getHexString().
const versLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const versSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
const lin = (hex) => { const n = parseInt(hex.slice(1), 16); return [versLin(((n >> 16) & 255) / 255), versLin(((n >> 8) & 255) / 255), versLin((n & 255) / 255)]; };
export function couleurJauge(cfg, hippo, k) {
  const t = Math.max(0, Math.min(1, Number(k) || 0)), m = cfg.personnages.milieuFesses;
  const a = lin(hippo.corps), b = lin(hippo.fessesMilieu), c = lin(cfg.pets.rougeFesses);
  const [x, y, f] = t <= m ? [a, b, t / m] : [b, c, (t - m) / (1 - m)];
  return '#' + [0, 1, 2].map((i) => Math.round(Math.max(0, Math.min(1, versSrgb(x[i] + (y[i] - x[i]) * f))) * 255).toString(16).padStart(2, '0')).join('');
}

// Diagnostic du transport en mots (SPEC.md §46) : petit bloc toujours visible sur le téléphone et sur la télé.
export const MOTS = {
  serveur: { connexion: 'connexion…', 'connecté': 'connecté', 'coupé': 'coupé (reconnexion…)', injoignable: 'injoignable' },
  salle: { recherche: 'recherche…', 'trouvée': 'trouvée', introuvable: 'introuvable' },
  chemin: { direct: 'direct (même réseau)', internet: 'direct (par internet)', relais: 'relais TURN (plus lent)', websocket: 'relais WebSocket (plus lent)', canal: 'essai (même navigateur)' },
  relais: { connexion: 'connexion…', 'connecté': 'prêt', recherche: 'recherche de la télé…', 'trouvée': 'télé trouvée', injoignable: 'injoignable', 'coupé': 'coupé (reconnexion…)' },
};
/** d = diagnostic de transport.js → lignes de texte. tele : version de la télé ; code : code de la salle. */
export function lignesDiag(d, { tele = false, code = '' } = {}) {
  if (!d) return [];
  const c = d.candidats || {}, h = c.host || 0, s = c.srflx || 0, r = c.relay || 0;
  const adresses = `adresses : ${h} locale${h > 1 ? 's' : ''}, ${s} internet, ${r} relais`;
  const l = [];
  // Relais WebSocket (§47) : état et serveurs joints.
  const relais = d.relais ? `Relais : ${MOTS.relais[d.relais] || d.relais}${d.relaisTotal ? ` (${d.relaisServeurs || 0}/${d.relaisTotal} serveurs)` : ''}` : '';
  if (tele) {
    l.push(`Serveur PeerJS : ${MOTS.serveur[d.serveur] || d.serveur}${code ? ` · salle ${code}` : ''}`);
    if (relais) l.push(relais);
    l.push(`En connexion : ${d.essais || 0} téléphone${d.essais > 1 ? 's' : ''}${d.ice ? ` · ICE : ${d.ice}` : ''}`);
    if (d.chemin) l.push(`Dernier téléphone : ${MOTS.chemin[d.chemin] || d.chemin}`);
    if (h + s + r) l.push(`Télé : ${adresses}`);
  } else {
    l.push(`Salle ${code} : ${MOTS.salle[d.salle] || '—'} · serveur PeerJS : ${MOTS.serveur[d.serveur] || d.serveur}`);
    if (!d.seul) l.push(`ICE : ${d.ice || '—'} · ${adresses}`);
    if (relais) l.push(relais);
    if (d.chemin) l.push(`Chemin : ${MOTS.chemin[d.chemin] || d.chemin}`);
  }
  if (d.force) l.push('Relais TURN imposé (essai)');
  if (d.seul) l.push('Relais WebSocket imposé (essai)');
  if (d.erreur) l.push(`${tele ? 'Dernière erreur' : 'Erreur'} : ${d.erreur}`);
  return l;
}

// Mesures du retard (?tv=1&debug=1, SPEC.md §50) en mots : un bloc par téléphone.
const CANAUX = { rapide: 'rapide (non ordonné)', fiable: 'fiable seulement (retard si le Wi-Fi perd des paquets)', websocket: 'relais WebSocket (fiable)', essai: 'essai' };
const enMs = (v) => (v == null ? '…' : `${Math.round(v)} ms`);
const enPc = (v) => `${Math.round(v * 1000) / 10} %`.replace('.', ',');
const nb = (v) => (v == null ? '…' : String(Math.round(v)));
/** liste = mesures() de la salle ; images = jeu.images() (temps entre deux images) ; fps = images/s. → lignes de texte. */
export function lignesMesures(liste, images, fps, secondes = 10) {
  const l = [`Manettes : mesures des ${secondes} dernières secondes`];
  if (images && images.n) l.push(`Télé : image ${enMs(images.dernier)} · moy ${nb(images.moy)} · pire ${nb(images.max)}${fps ? ` · ${Math.round(fps)} images/s` : ''}`);
  for (const m of liste) {
    if (!m.connecte) { l.push(`${m.qui} : déconnecté`); continue; }
    l.push(`${m.qui} : ${MOTS.chemin[m.chemin] || m.chemin || 'chemin …'}${m.ice ? ` · ICE ${m.ice}` : ''} · canal ${CANAUX[m.canal] || m.canal || '…'}`);
    const r = m.rtt, a = m.age, w = m.attente, e = m.ecart;
    l.push(`   Aller-retour ${r ? `${enMs(r.dernier)} · moy ${nb(r.moy)} · pire ${nb(r.max)} · variation ± ${enMs(r.ecart)}` : '…'}${m.pingsPerdus != null ? ` · pings perdus ${enPc(m.pingsPerdus)}` : ''}`);
    l.push(`   Âge au pas de physique ${a ? `${enMs(a.dernier)} · moy ${nb(a.moy)} · pire ${nb(a.max)}` : '…'}${w ? ` (dans la télé : moy ${nb(w.moy)}, pire ${nb(w.max)})` : ''}`);
    l.push(`   Plus grand écart entre messages ${e ? enMs(e.max) : '… (aucun geste)'}${m.pertes != null ? ` · perdus ${enPc(m.pertes)}` : ''}`);
  }
  return l;
}

/**
 * La salle côté télé. Rappels : surChange() (liste des joueurs changée), surAnnonce(texte) (message à afficher sur la
 * télé), surDiag(d) (diagnostic du transport, SPEC.md §46), lireJauge(i, o) (remplit o.k, o.b pour le joueur i pendant
 * la partie).
 * → { ouvrir() → Promise<code>, code, etat, places(), lancer() → { hippos, noms } | null, finPartie(), commandes(i),
 *     noms(), fermer(), stats(), diag(), mesures() }
 * commandes(i) est lu par la physique au début de CHAQUE pas : l'état le plus récent reçu, et un appui court (appui et
 * relâchement arrivés entre deux pas) y compte pour un pas de pet.
 */
export function creerSalleTele(cfg, { surChange = () => {}, surAnnonce = () => {}, surDiag = () => {}, lireJauge = null, maintenant = () => performance.now() } = {}) {
  const M = cfg.manettes, H = cfg.personnages.hippos, MAX = Math.min(M.max, H.length, cfg.joueurs.max);
  // Une place : { id, a, nom, lien, vu, parti, cmd: { x, pete }, tcmd, rttMoy, pingN, pingT, joueur, k, b, … } ; état de la
  // manette (§50) : seq (dernier numéro appliqué), appuis (reçus) / appuisLus (comptés par la physique), tEmis (horloge du
  // téléphone), tRecu, geste, sortie (ce que lit la physique) ; mesures : mes (fenêtres glissantes).
  // id = null : place libérée pendant une partie (son hippo reste sur le radeau ; un nouveau téléphone peut la prendre).
  const places = [];
  const F = (M.mesures && M.mesures.fenetre ? M.mesures.fenetre : 10) * 1000; // fenêtre des mesures (ms)
  const NB = new Float64Array(6); // nombres d'un message d'état (lus sans rien créer)
  const liens = new Map(); // lien → { place, seau, t, t0 }
  const parJoueur = [];    // numéro du joueur dans la partie → place
  const ZERO = Object.freeze({ x: 0, pete: false });
  const J = { k: 0, b: false };
  const stats = { recus: 0, ignores: 0, trop: 0, refus: 0, anciens: 0, etats: 0 };
  let salle = null, etat = 'attente', minuteur = 0, nPing = 0, dernierPing = -Infinity, ferme = false, erreurDite = false, dernierDiag = null;

  const qui = (p) => p.nom || `Hippo ${H[p.a].libelle.toLowerCase()}`;
  const envoyerA = (lien, m) => { if (salle && lien && !ferme) salle.envoyer(lien, JSON.stringify(m)); };
  const envoyerVite = (lien, m) => { if (salle && lien && !ferme) (salle.envoyerVite ? salle.envoyerVite(lien, JSON.stringify(m)) : salle.envoyer(lien, JSON.stringify(m))); };
  const libres = () => H.map((_, a) => a).filter((a) => !places.some((p) => p.a === a));
  const annoncerLibres = () => { const l = libres(); for (const p of places) if (p.lien) envoyerA(p.lien, { t: 'libres', libres: l }); };
  const etatDe = (p) => (etat === 'jeu' ? (p.joueur >= 0 ? 'jeu' : 'spectateur') : 'attente');
  const lacher = (p) => { p.cmd.x = 0; p.cmd.pete = false; };

  function attacher(p, lien, L, t) {
    L.place = p; p.lien = lien; p.vu = t; p.parti = null; lacher(p); p.k = -1; p.pingN = -1;
    // Nouvelle liaison : les numéros repartent ; ses mesures aussi.
    p.seq = -1; p.seqVu = -1; p.appuis = -1; p.appuisLus = -1; p.geste = 0; p.tEtat = 0;
    for (const k in p.mes) p.mes[k].vider();
  }
  function detacher(lien) { const L = liens.get(lien); liens.delete(lien); return L && L.place && L.place.lien === lien ? L.place : null; }

  function nouvellePlace(m, nom) {
    if (etat === 'jeu') { // une place libérée pendant la partie : on reprend son hippo, à sa place sur le radeau
      const libre = places.find((q) => q.id === null);
      if (libre) { libre.id = m.id; libre.nom = nom; return libre; }
    }
    const l = libres();
    if (places.length >= MAX || !l.length) return null;
    const veut = Number(m.a);
    const p = { id: m.id, a: l.includes(veut) ? veut : l[0], nom, lien: null, vu: 0, parti: null, cmd: { x: 0, pete: false }, tcmd: 0,
      rttMoy: null, pingN: -1, pingT: 0, joueur: -1, k: -1, b: false,
      seq: -1, seqVu: -1, appuis: -1, appuisLus: -1, tEmis: 0, tRecu: 0, tEtat: 0, geste: 0, sortie: { x: 0, pete: false },
      // brut : -(arrivée − heure du téléphone) de chaque état ; court : -(aller-retour) : leur « pire » = le plus petit.
      mes: { rtt: new Fenetre(F), pings: new Fenetre(F), age: new Fenetre(F), attente: new Fenetre(F), ecart: new Fenetre(F), manques: new Fenetre(F),
        brut: new Fenetre(F), court: new Fenetre(F) } };
    places.push(p);
    return p;
  }

  function salut(lien, L, m, t) {
    if (m.v !== VERSION) { stats.refus++; envoyerA(lien, { t: 'refus', raison: 'version' }); detacher(lien); lien.fermer(); return; }
    if (!identiteValide(m.id)) { detacher(lien); lien.fermer(); return; }
    const nom = nettoyerNom(m.nom, M.nomMax);
    let p = places.find((q) => q.id === m.id), revient = false;
    if (p) { // même identité : il retrouve sa place (son hippo, son nom), même pendant la partie
      if (p.lien && p.lien !== lien) { const ancien = p.lien; detacher(ancien); ancien.fermer(); } // ancienne liaison restée ouverte
      revient = p.parti != null;
      if (typeof m.nom === 'string') p.nom = nom;
    } else {
      p = nouvellePlace(m, nom);
      if (!p) { stats.refus++; envoyerA(lien, { t: 'refus', raison: 'plein' }); detacher(lien); setTimeout(() => lien.fermer(), 300); return; }
      if (etat === 'jeu') surAnnonce(p.joueur >= 0 ? `${qui(p)} prend la place libre.` : `${qui(p)} jouera à la prochaine partie.`);
    }
    attacher(p, lien, L, t);
    if (revient) surAnnonce(`${qui(p)} est de retour.`);
    envoyerA(lien, { t: 'bienvenue', a: p.a, nom: p.nom, libres: libres(), etat: etatDe(p) });
    annoncerLibres();
    surChange();
  }

  function choix(p, m) {
    if (etat === 'jeu' && p.joueur >= 0) return; // pendant la partie, son hippo est sur le radeau : on ne le change pas
    const a = Number(m.a);
    if (Number.isInteger(a) && a >= 0 && a < H.length && a !== p.a && !places.some((q) => q !== p && q.a === a)) p.a = a;
    if (typeof m.nom === 'string') p.nom = nettoyerNom(m.nom, M.nomMax);
    envoyerA(p.lien, { t: 'choix', a: p.a, nom: p.nom });
    annoncerLibres();
    surChange();
  }

  /** Téléphone parti sans prévenir : son hippo reste et arrête de péter ; M.retour s pour revenir à la même place. */
  function deconnecter(p, t) {
    p.lien = null; p.parti = t; lacher(p);
    surAnnonce(`${qui(p)} : téléphone déconnecté. ${M.retour} s pour revenir à sa place.`);
    surChange();
  }
  /** Place libérée : retirée de la salle d'attente ; pendant la partie, le hippo reste sur le radeau, sans manette. */
  function liberer(p, texte) {
    const nom = qui(p);
    if (etat === 'jeu' && p.joueur >= 0) { p.id = null; p.nom = ''; p.lien = null; p.parti = null; lacher(p); } else places.splice(places.indexOf(p), 1);
    surAnnonce(texte || `La place de ${nom} est libérée.`);
    annoncerLibres();
    surChange();
  }

  function message(lien, texte) {
    const L = liens.get(lien);
    if (!L) return;
    const t = maintenant();
    // Débit borné (M.debitMax messages/s par téléphone) : au-delà, ignoré.
    L.seau = Math.min(M.debitMax, L.seau + ((t - L.t) / 1000) * M.debitMax); L.t = t;
    if (L.seau < 1) { stats.trop++; return; }
    L.seau -= 1;
    // État de la manette (le plus fréquent) : lu à la main, sans JSON ni objet créé.
    if (typeof texte === 'string' && texte.charCodeAt(0) === 99) {
      const p = L.place;
      if (!p || !lireEtat(texte, NB)) { stats.ignores++; return; }
      stats.recus++; p.vu = t;
      etatManette(p, t);
      return;
    }
    const m = lireMessage(texte, M.tailleMax);
    if (!m) { stats.ignores++; return; }
    stats.recus++;
    const p = L.place;
    if (!p) { if (m.t === 'salut') salut(lien, L, m, t); else stats.ignores++; return; }
    p.vu = t;
    if (m.t === 'choix') choix(p, m);
    else if (m.t === 'pong') {
      if (m.n === p.pingN && p.pingN > 0) {
        const r = t - p.pingT;
        p.mes.rtt.ajouter(r, t); p.mes.pings.ajouter(0, t); p.mes.court.ajouter(-r, t);
        p.rttMoy = p.mes.rtt.resume(t, R).moy; p.pingN = -1;
      }
    } else if (m.t === 'quitte') { detacher(lien); liberer(p, `${qui(p)} a quitté la partie.`); lien.fermer(); }
    else if (m.t !== 'la') stats.ignores++;
  }
  /** Message d'état (nombres dans NB) : appliqué s'il est plus récent que le dernier reçu, sinon ignoré. */
  function etatManette(p, t) {
    const seq = NB[0], x = NB[1], b = NB[2], appuis = NB[3], temps = NB[4], geste = NB[5];
    if (!Number.isInteger(seq) || seq < 0 || !Number.isInteger(appuis) || appuis < 0 || !(b === 0 || b === 1) || !(geste === 0 || geste === 1) || !Number.isFinite(x)) { stats.ignores++; return; }
    if (seq <= p.seq) { stats.anciens++; return; } // plus ancien (arrivé en retard), ou le même par l'autre canal
    stats.etats++;
    if (p.seq >= 0) {
      p.mes.manques.ajouter(Math.min(1000, seq - p.seq - 1), t); // numéros sautés : perdus en route (ou encore en route)
      if (geste && p.geste) p.mes.ecart.ajouter(t - p.tEtat, t);  // écart entre deux messages pendant un geste
    }
    p.seq = seq; p.geste = geste; p.tEtat = t;
    p.cmd.x = Math.max(-1, Math.min(1, x)); p.cmd.pete = b === 1; p.tcmd = t; p.tRecu = t; p.tEmis = temps;
    if (Number.isFinite(temps)) p.mes.brut.ajouter(temps - t, t);
    if (p.appuis < 0) { p.appuis = appuis; p.appuisLus = appuis - b; } // premier état de cette liaison
    else if (appuis > p.appuis) p.appuis = appuis;
  }
  const R = {}; // résumé de travail (pas d'objet créé à chaque pong)

  function tic() {
    const t = maintenant();
    for (const [lien, L] of liens) if (!L.place && t - L.t0 > M.silence * 1000) { liens.delete(lien); lien.fermer(); } // jamais dit bonjour
    for (const p of places.slice()) {
      if (p.lien && t - p.vu > M.silence * 1000) { const l = p.lien; detacher(l); deconnecter(p, t); l.fermer(); } // plus aucune nouvelle
      else if (!p.lien && p.id && p.parti != null && t - p.parti > M.retour * 1000) liberer(p);
      // Plus de commandes pendant un appui (téléphone figé) : relâché, jamais de pet bloqué.
      if (p.lien && (p.cmd.pete || p.cmd.x) && t - p.tcmd > M.perimees * 1000) lacher(p);
    }
    if (t - dernierPing >= M.ping * 1000) { // délai aller-retour, par le canal rapide (celui des commandes)
      dernierPing = t;
      for (const p of places) {
        if (!p.lien) continue;
        if (p.pingN > 0) p.mes.pings.ajouter(1, t); // le précédent n'a jamais eu de réponse : perdu
        p.pingN = ++nPing; p.pingT = t;
        envoyerVite(p.lien, { t: 'ping', n: p.pingN, r: p.rttMoy == null ? null : Math.round(p.rttMoy) });
      }
    }
    if (etat === 'jeu' && lireJauge) { // la jauge de chaque joueur (couleur du bouton), seulement quand elle change
      for (const p of places) {
        if (!p.lien || p.joueur < 0) continue;
        lireJauge(p.joueur, J);
        const k = Math.round(J.k / M.jaugePas) * M.jaugePas;
        if (k !== p.k || !!J.b !== p.b) { p.k = k; p.b = !!J.b; envoyerA(p.lien, { t: 'j', k: +k.toFixed(3), b: p.b ? 1 : 0 }); }
      }
    }
  }

  return {
    /** Ouvre la salle (transport) → code. */
    async ouvrir() {
      salle = await creerSalle(cfg, {
        surArrivee: (lien) => { if (ferme) { lien.fermer(); return; } const t = maintenant(); liens.set(lien, { place: null, seau: M.debitMax, t, t0: t }); },
        surMessage: message,
        surDepart: (lien) => { const p = detacher(lien); if (p) deconnecter(p, maintenant()); },
        surDiag: (d) => { dernierDiag = d; if (!ferme) surDiag(d); },
        surErreur: (e) => {
          if (erreurDite || !e || !/network|server|socket/.test(String(e.type))) return;
          erreurDite = true;
          surAnnonce('Liaison au serveur perdue : les téléphones déjà connectés continuent, les autres ne peuvent pas venir pour l\'instant.');
        },
      });
      if (ferme) { salle.fermer(); throw new Error('fermée'); }
      minuteur = setInterval(tic, 1000 / M.jauge);
      return salle.code;
    },
    get code() { return salle ? salle.code : ''; },
    get etat() { return etat; },
    /** Les places, pour l'affichage (salle d'attente, ?debug=1). restant = s pour revenir (déconnecté). */
    places() {
      const t = maintenant();
      return places.map((p) => ({ a: p.a, nom: p.nom, qui: qui(p), connecte: !!p.lien, libre: !p.id, joueur: p.joueur,
        restant: p.parti != null ? Math.max(0, Math.ceil(M.retour - (t - p.parti) / 1000)) : null, rtt: p.rttMoy == null ? null : Math.round(p.rttMoy) }));
    },
    /** La partie commence avec les places présentes (connectées, ou parties depuis moins de M.retour s). */
    lancer() {
      const jouent = places.filter((p) => p.id);
      if (!jouent.length) return null;
      etat = 'jeu'; parJoueur.length = 0;
      jouent.forEach((p, i) => { p.joueur = i; parJoueur[i] = p; p.k = -1; p.appuisLus = p.appuis; });
      for (const p of places) if (p.lien) envoyerA(p.lien, { t: 'etat', e: etatDe(p), a: p.a });
      surChange();
      return { hippos: jouent.map((p) => p.a), noms: this.noms() };
    },
    /** Retour à la salle d'attente (partie quittée) : les places libérées disparaissent, les spectateurs deviennent joueurs. */
    finPartie() {
      etat = 'attente'; parJoueur.length = 0;
      for (const p of places.slice()) { if (!p.id) places.splice(places.indexOf(p), 1); else { p.joueur = -1; lacher(p); } }
      for (const p of places) if (p.lien) envoyerA(p.lien, { t: 'etat', e: 'attente', a: p.a });
      annoncerLibres();
      surChange();
    },
    /**
     * Commandes du téléphone du joueur i, lues par la physique au début de CHAQUE pas : le même objet à chaque appel (rien
     * n'est créé), relâché s'il est parti. Un appui que la physique n'a pas encore vu (appui et relâchement arrivés entre
     * deux pas : « coup de pouce ») compte pour ce pas. Mesure l'âge de chaque nouvel état au moment où il est pris.
     */
    commandes(i) {
      const p = parJoueur[i];
      if (!p || !p.lien) return ZERO;
      const o = p.sortie;
      o.x = p.cmd.x; o.pete = p.cmd.pete;
      if (p.appuis > p.appuisLus) { p.appuisLus = p.appuis; o.pete = true; }
      if (p.seq !== p.seqVu) {
        p.seqVu = p.seq;
        const t = maintenant();
        p.mes.attente.ajouter(t - p.tRecu, t);                       // arrivé dans la télé → pris par la physique
        // Parti du téléphone → pris par la physique, sans horloge commune : le retard de cet état sur le plus rapide des 10
        // dernières s (arrivée − heure du téléphone, le plus petit), plus le trajet du plus rapide (moitié du plus court
        // aller-retour). Jamais négatif ; il manque seulement la part du trajet que même le plus rapide fait plus lentement.
        const vite = -p.mes.brut.pire(t), court = -p.mes.court.pire(t);
        if (vite < Infinity) p.mes.age.ajouter(t - p.tEmis - vite + (court < Infinity ? court / 2 : 0), t);
      }
      return o;
    },
    /** Mesures de chaque téléphone (?tv=1&debug=1, SPEC.md §50) : relues deux fois par seconde, hors de la boucle de jeu. */
    mesures() {
      const t = maintenant(), r = (f) => { const o = f.resume(t); return o.n ? o : null; };
      return places.filter((p) => p.id).map((p) => {
        const man = p.mes.manques.resume(t), pi = p.mes.pings.resume(t);
        return { qui: qui(p), connecte: !!p.lien, joueur: p.joueur, ...(p.lien && salle && salle.info ? salle.info(p.lien) : { chemin: '', ice: '', canal: '' }),
          rtt: r(p.mes.rtt), age: r(p.mes.age), attente: r(p.mes.attente), ecart: r(p.mes.ecart),
          pertes: man.n ? man.somme / (man.n + man.somme) : null, pingsPerdus: pi.n ? pi.moy : null };
      });
    },
    /** Noms au-dessus des hippos pendant la partie (« Joueur n » sans nom). */
    noms: () => parJoueur.map((p, i) => (p && p.nom) || cfg.interface.pseudos[i]),
    stats: () => ({ ...stats }),
    /** Dernier diagnostic du transport (serveur, téléphones en cours de connexion, état ICE, chemin, erreur). */
    diag: () => dernierDiag,
    fermer() {
      if (ferme) return;
      for (const p of places) if (p.lien) envoyerA(p.lien, { t: 'adieu' });
      ferme = true; clearInterval(minuteur);
      if (salle) setTimeout(() => salle.fermer(), 150); // le temps que l'adieu parte
    },
  };
}
