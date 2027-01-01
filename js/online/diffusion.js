// Image d'un jeu en temps réel dessinée par le téléphone de l'hôte et envoyée à la télé comme une vidéo.
// Pour une télé branchée sur un salon Online (TV Mode → code) : une vieille télé dessine mal (12 images par seconde sur une LG de
// 2020), mais elle sait lire une vidéo. Le téléphone, qui fait déjà tourner la partie, dessine donc AUSSI l'écran de la télé sur une
// toile cachée (`module.video(taille)`), à 30 images par seconde ; la télé n'a plus qu'à montrer la vidéo, avec ses textes par-dessus.
//
// Liaison WebRTC à part (vidéo seule, téléphone → télé) : les petits messages pour l'ouvrir ({ t: 'ecran', … }) passent par la
// connexion normale du salon, directe ou relais. Jamais par un serveur TURN (une vidéo coûterait trop) : il faut donc en général le
// même Wi-Fi. La télé dessine elle-même tant que la vidéo n'est pas là, et recommence toute seule si elle s'arrête.
//
// Deux façons d'envoyer l'image. La télé essaie la première, puis la seconde, et se souvient de celle qui a marché :
//   - 'video'  : une vraie vidéo WebRTC ;
//   - 'images' : des images JPEG, une par une, sur un canal ajouté à la liaison directe du salon (donc là où le salon passe déjà, ça
//     passe aussi) : pour une télé dont le navigateur ne lit pas la vidéo WebRTC, ou qui n'arrive pas à ouvrir la 2e liaison.
//
//   télé → hôte : oui { id, w, h, mode, canal } (taille de sa zone de jeu) · taille { w, h } · rep { sdp } · ice { c } · moins · plus · non
//   hôte → télé : offre { sdp } · ice { c } · non { raison }
//   canal d'images : morceaux [n° d'image (4 octets), n° du morceau (2), nombre de morceaux (2), JPEG…] ; la télé rend [n° vu (4)].
import { CONFIG } from '../config.js';
import { cheminReel } from './turn.js';

/** Chiffres à retoucher après de vrais essais. Durées en ms. */
export const VIDEO = {
  images: 30, largeur: 1280, hauteur: 720, petite: 540, debit: 6e6, depart: 2500, // depart : kbit/s des premières secondes (sinon c'est flou)
  attente: 9000, essais: 4, pause: 15000, fenetre: 2000, morte: 5, lente: 20, inutile: 13, telLent: 26,
  // Images une par une : lignes (départ, moins, plus), qualité JPEG, taille d'un morceau, octets en attente et images pas encore vues au plus.
  lignes: 540, mini: 432, maxi: 720, qualite: 0.72, morceau: 15000, tampon: 60000, avance: 4, attenteImages: 6000, mode: '',
};

if (typeof window !== 'undefined' && window.__diffusionEssai && typeof window.__diffusionEssai === 'object') Object.assign(VIDEO, window.__diffusionEssai); // tests

/** Résolution de la toile du téléphone : la mise en page de la télé (w × h, px CSS), au plus 1280 × 720 (ou × 540) points. */
export function tailleVideo(w, h, petite = false) { // petite : vrai, ou un nombre de lignes
  const W = Math.max(160, Math.min(4096, Math.round(Number(w) || 0))), H = Math.max(120, Math.min(4096, Math.round(Number(h) || 0)));
  const max = typeof petite === 'number' ? petite : petite ? VIDEO.petite : VIDEO.hauteur;
  return { w: W, h: H, dpr: Math.min(2, (max * VIDEO.largeur / VIDEO.hauteur) / W, max / H) };
}

/** Chrome d'avant 2019 (télés) refuse toute la description à cause de cette ligne, que les téléphones récents écrivent d'office. */
export const nettoyerSdp = (sdp) => String(sdp).split(/\r?\n/).filter((l) => l.trim() !== 'a=extmap-allow-mixed').join('\r\n');

/** Débit de départ, écrit dans la réponse de la télé (Chrome le lit là) : l'image est nette tout de suite. */
export function debitDepart(sdp, kbits = VIDEO.depart) {
  const lignes = String(sdp).split(/\r?\n/), out = [];
  for (const l of lignes) {
    out.push(l);
    const m = /^a=rtpmap:(\d+) (VP8|H264)\/90000/i.exec(l);
    if (!m) continue;
    const i = lignes.findIndex((x) => x.startsWith(`a=fmtp:${m[1]} `));
    if (i < 0) out.push(`a=fmtp:${m[1]} x-google-start-bitrate=${kbits}`);
  }
  return out.map((l) => (/^a=fmtp:\d+ .*packetization-mode/.test(l) ? `${l};x-google-start-bitrate=${kbits}` : l)).join('\r\n');
}

/** Une image JPEG coupée en morceaux numérotés, prêts à partir. */
export function couper(n, octets, taille = VIDEO.morceau) {
  const a = new Uint8Array(octets), total = Math.max(1, Math.ceil(a.length / taille)), out = [];
  for (let i = 0; i < total; i++) {
    const part = a.subarray(i * taille, (i + 1) * taille), m = new Uint8Array(8 + part.length), v = new DataView(m.buffer);
    v.setUint32(0, n); v.setUint16(4, i); v.setUint16(6, total);
    m.set(part, 8);
    out.push(m.buffer);
  }
  return out;
}
/** Remet les morceaux ensemble : `recevoir(buffer)` → { n, parts } quand une image est complète, sinon null. Une image en retard est oubliée. */
export function recoller() {
  const enCours = new Map();
  let derniere = 0;
  return (buf) => {
    if (!buf || !(buf.byteLength > 8)) return null;
    const v = new DataView(buf), n = v.getUint32(0), i = v.getUint16(4), total = v.getUint16(6);
    if (n <= derniere || !total || total > 400 || i >= total) return null;
    let e = enCours.get(n);
    if (!e) {
      enCours.set(n, e = { parts: new Array(total), reste: total });
      if (enCours.size > 6) enCours.delete(Math.min(...enCours.keys()));
    }
    if (e.parts.length !== total || e.parts[i]) return null;
    e.parts[i] = new Uint8Array(buf, 8);
    if (--e.reste) return null;
    derniere = n;
    for (const k of [...enCours.keys()]) if (k <= n) enCours.delete(k);
    return { n, parts: e.parts };
  };
}

/** Met une toile en JPEG, dans un Worker si possible : `encoder(toile, qualité)` → promesse d'un ArrayBuffer. */
function creerEncodeur() {
  let w = null, n = 0;
  const attend = new Map();
  const tousRates = (e) => { for (const p of attend.values()) p[1](e); attend.clear(); };
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && OffscreenCanvas.prototype.convertToBlob && typeof createImageBitmap !== 'undefined') {
    try {
      w = new Worker(new URL('./encodeur.js', import.meta.url));
      w.onmessage = (e) => { const p = attend.get(e.data.n); attend.delete(e.data.n); if (!p) return; if (e.data.a) p[0](e.data.a); else { w = null; p[1](new Error(e.data.e)); } };
      w.onerror = () => { w = null; tousRates(new Error('travailleur')); };
    } catch (e) { w = null; }
  }
  const simple = (cv, q) => new Promise((ok, non) => cv.toBlob((b) => (b ? new Response(b).arrayBuffer().then(ok, non) : non(new Error('image'))), 'image/jpeg', q));
  return {
    encoder(cv, q) {
      if (!w) return simple(cv, q);
      return createImageBitmap(cv).then((b) => new Promise((ok, non) => { if (!w) { non(new Error('travailleur')); return; } attend.set(++n, [ok, non]); w.postMessage({ n, b, q }, [b]); }));
    },
    destroy() { if (w) w.terminate(); w = null; tousRates(new Error('fini')); },
  };
}

const glace = () => ({ iceServers: CONFIG.iceServers || [] });
const possible = () => typeof RTCPeerConnection !== 'undefined';

// =====================================================================
// TÉLÉPHONE DE L'HÔTE
// =====================================================================
/** `hote` : l'hôte du salon (room.js) ; `envoyer(conn, m)`. Une seule télé à la fois (les autres dessinent elles-mêmes). */
export function creerEmetteur(hote, envoyer) {
  let ses = null, raf = 0;

  function refuser(conn, id, raison) { envoyer(conn, { t: 'ecran', k: 'non', id, raison }); }
  function fermer(raison = '') {
    const s = ses;
    ses = null;
    cancelAnimationFrame(raf); raf = 0;
    if (!s) return;
    if (raison) refuser(s.conn, s.id, raison);
    if (s.pc) try { s.pc.close(); } catch (e) { /* */ }
    if (s.canal) try { s.canal.close(); } catch (e) { /* */ }
    if (s.encodeur) s.encodeur.destroy();
    if (s.flux) for (const p of s.flux.getTracks()) p.stop();
    if (s.rendu.destroy) s.rendu.destroy();
    s.rendu.cv.remove();
  }

  function reglerTaille(s) { Object.assign(s.taille, tailleVideo(s.w, s.h, s.petite)); }
  function moins(s) {
    if (s.canal) { // images une par une : trois tailles
      const l = s.petite > VIDEO.lignes ? VIDEO.lignes : VIDEO.mini;
      if (l >= s.petite) return false;
      s.petite = l; reglerTaille(s);
      return true;
    }
    if (s.petite) return false;
    s.petite = true; reglerTaille(s);
    return true;
  }

  /** La même télé, revenue par une autre liaison (relais puis direct) ? */
  const meme = (a, b) => a === b || (!!a._pid && a._pid === b._pid);

  /** Images une par une, sur un canal de plus dans la liaison directe du salon. */
  async function ouvrirImages(demande, m) {
    const conn = (hote.tvs && hote.tvs.get(demande._pid)) || demande;
    const pc = conn.relay ? null : conn.peerConnection;
    if (!pc || !pc.createDataChannel) { refuser(conn, m.id, 'relais'); return; }
    if (await cheminReel(conn) === 'turn') { refuser(conn, m.id, 'internet'); return; } // tout passerait par un serveur payant
    fermer();
    const mod = hote.mod;
    if (!mod || !mod.video || !hote.gs) { refuser(conn, m.id, 'jeu'); return; }
    const s = { conn, id: m.id, mod, w: m.w, h: m.h, petite: VIDEO.lignes, taille: {}, dernier: 0, avant: 0, images: 0, n: 0, t0: 0, lentes: 0, envoyee: 0, vue: 0, tVue: 0, rates: 0 };
    try {
      s.canal = pc.createDataChannel('ecran', { negotiated: true, id: m.canal, ordered: false, maxPacketLifeTime: 150 });
    } catch (e) { console.warn('canal d\'images impossible', e); refuser(conn, m.id, 'navigateur'); return; }
    s.canal.binaryType = 'arraybuffer';
    s.canal.onmessage = (e) => { if (e.data && e.data.byteLength === 4) { s.vue = Math.max(s.vue, new DataView(e.data).getUint32(0)); s.tVue = performance.now(); } };
    s.canal.onclose = () => { if (ses === s) fermer('liaison'); };
    reglerTaille(s);
    s.encodeur = creerEncodeur();
    s.rendu = mod.video(s.taille);
    s.rendu.cv.className = 'toile-video';
    s.rendu.cv.setAttribute('aria-hidden', 'true');
    document.body.append(s.rendu.cv);
    ses = s;
    raf = requestAnimationFrame(boucle);
  }
  /** La télé suit-elle ? Sinon cette image est sautée : mieux vaut une image de moins qu'une image en retard. */
  const pret = (s, ts) => !s.encode && s.canal.readyState === 'open' && s.canal.bufferedAmount < VIDEO.tampon && (s.envoyee - s.vue < VIDEO.avance || ts - Math.max(s.tVue, s.tEnvoi || 0) > 300);
  async function envoyerImage(s) {
    s.encode = true;
    try {
      const a = await s.encodeur.encoder(s.rendu.cv, VIDEO.qualite);
      if (ses !== s || s.canal.readyState !== 'open') return;
      s.tEnvoi = performance.now();
      for (const p of couper(++s.envoyee, a)) s.canal.send(p);
      s.rates = 0;
    } catch (e) { if (ses === s && ++s.rates > 20) { console.warn('images vers la télé impossibles', e); fermer('navigateur'); } } finally { s.encode = false; }
  }

  async function ouvrir(conn, m) {
    if (ses && !meme(ses.conn, conn) && ses.conn.open !== false) { refuser(conn, m.id, 'occupe'); return; }
    if (m.mode === 'images') { await ouvrirImages(conn, m); return; }
    fermer();
    const mod = hote.mod;
    if (!mod || !mod.video || !hote.gs) { refuser(conn, m.id, 'jeu'); return; }
    if (!possible() || !HTMLCanvasElement.prototype.captureStream) { refuser(conn, m.id, 'navigateur'); return; }
    const s = { conn, id: m.id, mod, w: m.w, h: m.h, petite: document.documentElement.classList.contains('lite'), taille: {}, dernier: 0, avant: 0, images: 0, n: 0, t0: 0, lentes: 0, glace: [] };
    reglerTaille(s);
    s.rendu = mod.video(s.taille);
    // Dans la page mais invisible : certains navigateurs ne filment pas une toile qui n'y est pas.
    s.rendu.cv.className = 'toile-video';
    s.rendu.cv.setAttribute('aria-hidden', 'true');
    document.body.append(s.rendu.cv);
    s.flux = s.rendu.cv.captureStream();
    const piste = s.flux.getVideoTracks()[0];
    try { piste.contentHint = 'motion'; } catch (e) { /* */ }
    const pc = s.pc = new RTCPeerConnection(glace());
    ses = s;
    pc.onicecandidate = (e) => { if (ses === s && e.candidate) envoyer(conn, { t: 'ecran', k: 'ice', id: s.id, c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    pc.onconnectionstatechange = () => { if (ses === s && pc.connectionState === 'failed') fermer('liaison'); };
    raf = requestAnimationFrame(boucle);
    try {
      const tr = pc.addTransceiver(piste, { direction: 'sendonly', streams: [s.flux] });
      // VP8 d'abord : toutes les télés savent le lire. Pas de VP9 ni d'AV1, trop lourds pour elles.
      try {
        const c = RTCRtpSender.getCapabilities('video').codecs;
        const de = (re) => c.filter((x) => re.test(x.mimeType));
        tr.setCodecPreferences([...de(/\/VP8$/i), ...de(/\/H264$/i), ...de(/\/rtx$/i)]);
      } catch (e) { /* ordre du navigateur */ }
      const offre = await pc.createOffer();
      await pc.setLocalDescription(offre);
      if (ses !== s) return;
      s.sender = tr.sender;
      envoyer(conn, { t: 'ecran', k: 'offre', id: s.id, sdp: nettoyerSdp(offre.sdp) });
    } catch (e) { console.warn('vidéo vers la télé impossible', e); if (ses === s) fermer('navigateur'); }
  }

  async function repondre(s, sdp) {
    try {
      try { await s.pc.setRemoteDescription({ type: 'answer', sdp: debitDepart(sdp) }); } catch (e) { await s.pc.setRemoteDescription({ type: 'answer', sdp }); }
      s.repondu = true;
      for (const c of s.glace.splice(0)) s.pc.addIceCandidate(c).catch(() => {});
      const p = s.sender.getParameters();
      if (p.encodings && p.encodings[0]) {
        p.encodings[0].maxBitrate = VIDEO.debit; p.encodings[0].maxFramerate = VIDEO.images;
        p.degradationPreference = 'maintain-framerate'; // fluide d'abord : l'image perd des points avant de perdre des images
        s.sender.setParameters(p).catch(() => {});
      }
    } catch (e) { console.warn('réponse de la télé refusée', e); if (ses === s) fermer('liaison'); }
  }

  function boucle(ts) {
    if (!ses) { raf = 0; return; }
    raf = requestAnimationFrame(boucle);
    const s = ses;
    if (hote.dead || hote.mod !== s.mod) { fermer(); return; }
    surveiller(s, ts);
    if (ses !== s || !hote.gs || ts - s.dernier < 1000 / VIDEO.images - 4 || (s.canal && !pret(s, ts))) return;
    const dt = s.dernier ? Math.min(0.05, (ts - s.dernier) / 1000) : 0.033;
    s.dernier = ts;
    try { if (s.rendu.image(hote.room, hote.gs, dt)) { s.images++; if (s.canal) envoyerImage(s); } } catch (e) { console.error(e); fermer('jeu'); }
  }

  /** Le téléphone peine à tout faire ? Image plus petite, puis il rend le dessin à la télé : la partie passe d'abord. */
  function surveiller(s, ts) {
    if (navigator.webdriver && !window.__diffusionEssai) return;
    if (s.avant && ts - s.avant > 1000) { s.t0 = 0; s.lentes = 0; } // page cachée : on recommence
    s.avant = ts;
    if (!s.t0) { s.t0 = ts + 2000; s.n = 0; return; }
    if (ts < s.t0) return;
    s.n++;
    if (ts - s.t0 < VIDEO.fenetre) return;
    const ips = (s.n * 1000) / (ts - s.t0);
    s.t0 = ts; s.n = 0;
    s.lentes = ips < VIDEO.telLent ? s.lentes + 1 : 0;
    if (s.lentes < 3) return;
    s.lentes = 0;
    if (!moins(s)) fermer('telephone');
  }

  return {
    message(conn, m) {
      if (typeof m.id !== 'string' || m.id.length > 40) return;
      if (m.k === 'oui') { ouvrir(conn, m).catch((e) => console.error(e)); return; }
      const s = ses;
      if (!s || !meme(s.conn, conn) || s.id !== m.id) return;
      if (m.k === 'rep' && typeof m.sdp === 'string') repondre(s, m.sdp);
      else if (m.k === 'ice' && m.c) { if (s.repondu) s.pc.addIceCandidate(m.c).catch(() => {}); else if (s.glace.length < 60) s.glace.push(m.c); }
      else if (m.k === 'taille') { s.w = m.w; s.h = m.h; reglerTaille(s); }
      else if (m.k === 'moins') moins(s);
      else if (m.k === 'plus' && s.canal) { s.petite = VIDEO.maxi; reglerTaille(s); }
      else if (m.k === 'non') fermer();
    },
    /** Une télé s'en va. */
    partie(conn) { if (ses && meme(ses.conn, conn)) fermer(); },
    etat: () => (ses ? { images: ses.images, mode: ses.canal ? 'images' : 'video', petite: ses.petite, w: ses.rendu.cv.width, h: ses.rendu.cv.height, liaison: ses.canal ? ses.canal.readyState : ses.pc.connectionState } : null),
    destroy() { fermer(); },
  };
}

// =====================================================================
// TÉLÉ
// =====================================================================
const RAISONS = {
  occupe: 'une autre télé la reçoit déjà', jeu: 'pas pour ce jeu', navigateur: 'le téléphone ne sait pas l\'envoyer', liaison: 'rien n\'arrive',
  telephone: 'le téléphone n\'y arrive pas', rien: 'le téléphone ne répond pas (recharge Ambiance dessus)', lente: 'la télé la lit trop lentement',
  tele: 'cette télé ne sait pas la recevoir', relais: 'pas de liaison directe', internet: 'la télé et le téléphone ne sont pas sur le même Wi-Fi',
};
const FINALES = ['jeu', 'occupe', 'telephone']; // l'autre façon n'y changerait rien
const MEMOIRE = 'ambiance:image-tele', MEMOIRE_MS = 7 * 864e5; // la façon qui a marché sur cette télé
function lireMode() {
  if (VIDEO.mode) return VIDEO.mode;
  try { const m = JSON.parse(localStorage.getItem(MEMOIRE) || 'null'); return m && m.mode === 'images' && Date.now() - m.t < MEMOIRE_MS ? 'images' : 'video'; } catch (e) { return 'video'; }
}
function noterMode(mode) { try { if (mode) localStorage.setItem(MEMOIRE, JSON.stringify({ mode, t: Date.now() })); else localStorage.removeItem(MEMOIRE); } catch (e) { /* */ } }
let canaux = 0; // un numéro de canal ne resservant jamais dans la même liaison

/**
 * `envoyer(m)` : vers l'hôte ; `lien()` : la RTCPeerConnection du salon (null par le relais) ; `boite` : zone du jeu ; `apres` : élément après
 * lequel poser l'image (sous les textes) ; `enJeu()` : une image est attendue en ce moment ; `surVideo(oui)` : l'image est là, le jeu peut
 * cesser (ou doit reprendre) son dessin ; `surLecteur(oui)` : la télé va lire une vidéo (beaucoup n'en lisent qu'une à la fois : l'anti-veille cède la place).
 */
export function creerRecepteur({ envoyer, lien = () => null, boite, apres, enJeu, surVideo, surLecteur = () => {} }) {
  let voulu = false, mode = lireMode(), etape = 'repos', id = '', pc = null, glaceEnAttente = [], pose = false;
  let ecran = null; // ce qui montre l'image : <video> ou <canvas>
  let canal = null, recues = 0, decode = false, enAttente = null, contexte = null;
  let essais = 0, prochain = 0, debut = 0, petite = false, demandee = null, offre = false;
  let vues = 0, tVues = 0, lentes = 0, mortes = 0, fluides = 0, ips = 0, dernierT = -1, decodees = 0, bonne = 0, plus = 0;
  const notes = {}; // mode → pourquoi il n'a pas marché

  function fermer() {
    if (pc) { pc.ontrack = pc.onicecandidate = null; try { pc.close(); } catch (e) { /* */ } }
    if (canal) { canal.onmessage = null; try { canal.close(); } catch (e) { /* */ } }
    if (ecran) { if (ecran.srcObject) ecran.srcObject = null; ecran.remove(); }
    pc = canal = ecran = contexte = enAttente = null; pose = offre = decode = false; glaceEnAttente = []; ips = recues = 0;
    surLecteur(false);
    surVideo(false);
  }
  function echec(pourquoi) {
    if (id) envoyer({ t: 'ecran', k: 'non', id });
    const marchait = pose;
    fermer();
    notes[mode] = pourquoi;
    id = ''; etape = 'repos'; essais = FINALES.includes(pourquoi) ? VIDEO.essais : essais + 1;
    prochain = performance.now() + VIDEO.pause;
    if (marchait && pourquoi === 'liaison') return; // elle marchait : on redemande la même
    if (mode === 'images') { if (pourquoi === 'tele' || pourquoi === 'lente') noterMode(''); }
    else prochain = performance.now() + 300; // la vidéo ne passe pas : les images, tout de suite
    if (!VIDEO.mode) mode = mode === 'video' ? 'images' : 'video';
  }
  const mesure = () => ({ w: Math.round(boite.clientWidth), h: Math.round(boite.clientHeight) });

  function demander() {
    const t = mesure();
    if (!t.w || !t.h) return;
    id = Math.random().toString(36).slice(2, 12); etape = 'attente'; debut = performance.now(); petite = false; plus = 0; demandee = t;
    if (mode === 'images') { demanderImages(t); return; }
    if (!possible()) { id = ''; echec('tele'); return; }
    envoyer({ t: 'ecran', k: 'oui', id, mode, ...t });
  }

  // ---------- Images une par une ----------
  function demanderImages(t) {
    const p = lien();
    if (!p || !p.createDataChannel) { id = ''; echec('relais'); return; }
    if (typeof createImageBitmap === 'undefined') { id = ''; echec('tele'); return; }
    const num = 300 + (canaux++ % 300);
    let c;
    try { c = canal = p.createDataChannel('ecran', { negotiated: true, id: num, ordered: false, maxRetransmits: 0 }); } catch (e) { console.warn('canal d\'images refusé', e); id = ''; echec('tele'); return; }
    c.binaryType = 'arraybuffer';
    const remettre = recoller();
    c.onmessage = (e) => { if (canal !== c) return; const im = remettre(e.data); if (!im) return; enAttente = im; decoder(c); };
    envoyer({ t: 'ecran', k: 'oui', id, mode, canal: num, ...t });
  }
  /** Une image à la fois ; si d'autres arrivent pendant ce temps, seule la plus récente compte. */
  function decoder(c) {
    if (decode || !enAttente || canal !== c) return;
    const im = enAttente;
    enAttente = null; decode = true;
    createImageBitmap(new Blob(im.parts, { type: 'image/jpeg' })).then((b) => {
      if (canal !== c) { b.close(); return; }
      montrer(b);
      recues++;
      const vu = new ArrayBuffer(4);
      new DataView(vu).setUint32(0, im.n);
      if (c.readyState === 'open') c.send(vu);
    }).catch(() => {}).then(() => { if (canal === c) { decode = false; decoder(c); } });
  }
  function montrer(b) {
    if (!ecran) {
      ecran = document.createElement('canvas');
      ecran.className = 'tv-video';
      contexte = ecran.getContext('bitmaprenderer', { alpha: false });
      if (!contexte || !contexte.transferFromImageBitmap) { ecran = document.createElement('canvas'); ecran.className = 'tv-video'; contexte = ecran.getContext('2d', { alpha: false }); }
      ecran.style.visibility = 'hidden';
      apres.after(ecran);
    }
    if (ecran.width !== b.width || ecran.height !== b.height) { ecran.width = b.width; ecran.height = b.height; }
    if (contexte.transferFromImageBitmap) contexte.transferFromImageBitmap(b); else { contexte.drawImage(b, 0, 0); b.close(); }
  }

  // ---------- Vidéo WebRTC ----------
  async function recevoirOffre(sdp) {
    const moi = id;
    offre = true;
    surLecteur(true);
    const p = pc = new RTCPeerConnection(glace());
    p.onicecandidate = (e) => { if (pc === p && e.candidate) envoyer({ t: 'ecran', k: 'ice', id: moi, c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    p.ontrack = (e) => {
      if (pc !== p || ecran) return;
      const video = ecran = document.createElement('video');
      video.className = 'tv-video';
      video.muted = true; video.autoplay = true; video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.srcObject = (e.streams && e.streams[0]) || new MediaStream([e.track]);
      // Minuscule en attendant la première image, mais pas cachée : certaines télés ne lisent pas une vidéo invisible.
      video.style.width = video.style.height = '2px';
      apres.after(video);
      const j = video.play();
      if (j && j.catch) j.catch(() => {});
      vues = tVues = lentes = mortes = decodees = 0; dernierT = -1;
    };
    try {
      await p.setRemoteDescription({ type: 'offer', sdp: nettoyerSdp(sdp) });
      const rep = await p.createAnswer();
      await p.setLocalDescription(rep);
      if (pc !== p) return;
      envoyer({ t: 'ecran', k: 'rep', id: moi, sdp: rep.sdp });
      for (const c of glaceEnAttente.splice(0)) p.addIceCandidate(c).catch(() => {});
      p._pret = true;
    } catch (e) { console.warn('vidéo du téléphone refusée', e); if (pc === p) echec('tele'); }
  }

  const largeur = () => (!ecran ? 0 : canal ? ecran.width : ecran.videoWidth);
  /** Images montrées jusqu'ici. Les vieux navigateurs ne le disent pas tous au même endroit. */
  function compter() {
    if (canal) return recues;
    if (!ecran) return 0;
    const q = ecran.getVideoPlaybackQuality ? ecran.getVideoPlaybackQuality().totalVideoFrames : 0;
    const p = pc;
    if (p && p.getStats) p.getStats().then((r) => { if (pc === p) r.forEach((s) => { if (s.framesDecoded > decodees) decodees = s.framesDecoded; }); }).catch(() => {});
    return Math.max(q || 0, ecran.webkitDecodedFrameCount || 0, decodees);
  }

  function tic() {
    if (!voulu) return;
    const t = performance.now();
    if (etape === 'repos') { if (essais < VIDEO.essais && t >= prochain && enJeu()) demander(); return; }
    const n = mesure();
    if (n.w && n.h && demandee && (Math.abs(n.w - demandee.w) > 4 || Math.abs(n.h - demandee.h) > 4)) { demandee = n; envoyer({ t: 'ecran', k: 'taille', id, ...n }); }
    if (!pose) {
      if (largeur() > 0 && (compter() > 2 || (!canal && ecran.currentTime > 0.5))) { // 2e cas : la lecture avance, même si ce navigateur ne compte pas les images
        pose = true; etape = 'video'; bonne = t; tVues = 0;
        ecran.style.visibility = ecran.style.width = ecran.style.height = '';
        if (canal) noterMode('images');
        surVideo(true);
      } else if (t - debut > (mode === 'images' ? VIDEO.attenteImages : VIDEO.attente)) { if (enJeu()) echec(ecran || pc || (canal && canal.readyState !== 'open') ? 'liaison' : 'rien'); else debut = t; }
      return;
    }
    const total = compter();
    if (!enJeu()) { tVues = 0; lentes = mortes = fluides = 0; return; }
    if (!tVues) { tVues = t; vues = total; dernierT = canal ? 0 : ecran.currentTime; return; }
    if (t - tVues < VIDEO.fenetre) return;
    ips = Math.round(((total - vues) * 1000) / (t - tVues));
    const avance = !canal && ecran.currentTime > dernierT + 0.2; // lecture en route, même si le navigateur ne compte pas les images
    tVues = t; vues = total; dernierT = canal ? 0 : ecran.currentTime;
    if (!total && avance) { lentes = mortes = 0; return; }
    mortes = ips < VIDEO.morte || !largeur() ? mortes + 1 : 0;
    lentes = ips < (petite ? VIDEO.inutile : VIDEO.lente) ? lentes + 1 : 0;
    fluides = ips >= VIDEO.images - 3 ? fluides + 1 : 0;
    if (mortes >= 2) { echec('liaison'); return; }
    if (lentes >= 3) {
      lentes = 0;
      if (plus === 1) plus = 2; // trop grande pour cette télé : on revient à la taille d'avant, sans réessayer
      else if (petite) { echec('lente'); return; } else petite = true;
      envoyer({ t: 'ecran', k: 'moins', id });
    } else if (canal && !plus && !petite && fluides >= 4) { plus = 1; fluides = 0; envoyer({ t: 'ecran', k: 'plus', id }); } // tout va bien : plus net
    if (t - bonne > 30000) essais = 0;
  }
  const minuteur = setInterval(tic, 250);

  const nom = (m) => (m === 'video' ? 'vidéo' : 'images');
  /** Où on en est, en clair, pour le diagnostic. */
  function suivi() {
    const out = ['video', 'images'].filter((m) => notes[m] && !(etape !== 'repos' && m === mode)).map((m) => `${nom(m)} : ${RAISONS[notes[m]] || notes[m]}`);
    if (etape === 'attente') out.push(`${nom(mode)} : ${mode === 'images' ? (canal && canal.readyState === 'open' ? (recues ? 'arrivent' : 'canal ouvert, rien reçu') : 'demandées') : !offre ? 'demandée' : `réponse reçue, liaison ${pc ? pc.iceConnectionState : ''}${ecran ? ', lecture' : ''}`}…`);
    return out.join(' ; ') || 'demandée…';
  }
  return {
    /** À partir de maintenant, on demande l'image dès qu'une partie est en cours. */
    vouloir() { voulu = true; tic(); },
    get voulu() { return voulu; },
    message(m) {
      if (!id || m.id !== id) return;
      if (m.k === 'offre' && typeof m.sdp === 'string' && !pc && mode === 'video') recevoirOffre(m.sdp);
      else if (m.k === 'ice' && m.c) { if (pc && pc._pret) pc.addIceCandidate(m.c).catch(() => {}); else if (glaceEnAttente.length < 60) glaceEnAttente.push(m.c); }
      else if (m.k === 'non') { id = ''; echec(RAISONS[m.raison] ? m.raison : 'rien'); }
    },
    etat: () => ({ etape: voulu ? etape : '', mode, video: pose, ips, petite, largeur: largeur(), hauteur: !ecran ? 0 : canal ? ecran.height : ecran.videoHeight, suivi: suivi(), notes: { ...notes }, essais }),
    destroy() { clearInterval(minuteur); if (id) envoyer({ t: 'ecran', k: 'non', id }); voulu = false; id = ''; fermer(); },
  };
}
