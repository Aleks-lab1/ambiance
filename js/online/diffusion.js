// Image d'un jeu en temps réel dessinée par le téléphone de l'hôte et envoyée à la télé comme une vidéo.
// Pour une télé branchée sur un salon Online (TV Mode → code) : une vieille télé dessine mal (12 images par seconde sur une LG de
// 2020), mais elle sait lire une vidéo. Le téléphone, qui fait déjà tourner la partie, dessine donc AUSSI l'écran de la télé sur une
// toile cachée (`module.video(taille)`), à 30 images par seconde ; la télé n'a plus qu'à montrer la vidéo, avec ses textes par-dessus.
//
// Liaison WebRTC à part (vidéo seule, téléphone → télé) : les petits messages pour l'ouvrir ({ t: 'ecran', … }) passent par la
// connexion normale du salon, directe ou relais. Jamais par un serveur TURN (une vidéo coûterait trop) : il faut donc en général le
// même Wi-Fi. La télé dessine elle-même tant que la vidéo n'est pas là, et recommence toute seule si elle s'arrête.
//
//   télé → hôte : oui { id, w, h } (taille de sa zone de jeu) · taille { w, h } · rep { sdp } · ice { c } · moins · non
//   hôte → télé : offre { sdp } · ice { c } · non { raison }
import { CONFIG } from '../config.js';

/** Chiffres à retoucher après de vrais essais. Durées en ms. */
export const VIDEO = {
  images: 30, largeur: 1280, hauteur: 720, petite: 540, debit: 6e6, depart: 2500, // depart : kbit/s des premières secondes (sinon c'est flou)
  attente: 12000, essais: 3, pause: 15000, fenetre: 2000, morte: 5, lente: 20, inutile: 13, telLent: 26,
};

if (typeof window !== 'undefined' && window.__diffusionEssai && typeof window.__diffusionEssai === 'object') Object.assign(VIDEO, window.__diffusionEssai); // tests

/** Résolution de la toile du téléphone : la mise en page de la télé (w × h, px CSS), au plus 1280 × 720 (ou × 540) points. */
export function tailleVideo(w, h, petite = false) {
  const W = Math.max(160, Math.min(4096, Math.round(Number(w) || 0))), H = Math.max(120, Math.min(4096, Math.round(Number(h) || 0)));
  const max = petite ? VIDEO.petite : VIDEO.hauteur;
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
    try { s.pc.close(); } catch (e) { /* */ }
    for (const p of s.flux.getTracks()) p.stop();
    if (s.rendu.destroy) s.rendu.destroy();
    s.rendu.cv.remove();
  }

  function reglerTaille(s) { Object.assign(s.taille, tailleVideo(s.w, s.h, s.petite)); }
  function moins(s) {
    if (s.petite) return false;
    s.petite = true; reglerTaille(s);
    return true;
  }

  async function ouvrir(conn, m) {
    if (ses && ses.conn !== conn && ses.conn.open !== false) { refuser(conn, m.id, 'occupe'); return; }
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
    if (ses !== s || !hote.gs || ts - s.dernier < 1000 / VIDEO.images - 4) return;
    const dt = s.dernier ? Math.min(0.05, (ts - s.dernier) / 1000) : 0.033;
    s.dernier = ts;
    try { if (s.rendu.image(hote.room, hote.gs, dt)) s.images++; } catch (e) { console.error(e); fermer('jeu'); }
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
      if (m.k === 'oui') { ouvrir(conn, m); return; }
      const s = ses;
      if (!s || s.conn !== conn || s.id !== m.id) return;
      if (m.k === 'rep' && typeof m.sdp === 'string') repondre(s, m.sdp);
      else if (m.k === 'ice' && m.c) { if (s.repondu) s.pc.addIceCandidate(m.c).catch(() => {}); else if (s.glace.length < 60) s.glace.push(m.c); }
      else if (m.k === 'taille') { s.w = m.w; s.h = m.h; reglerTaille(s); }
      else if (m.k === 'moins') moins(s);
      else if (m.k === 'non') fermer();
    },
    /** Une télé s'en va. */
    partie(conn) { if (ses && ses.conn === conn) fermer(); },
    etat: () => (ses ? { images: ses.images, petite: ses.petite, w: ses.rendu.cv.width, h: ses.rendu.cv.height, liaison: ses.pc.connectionState } : null),
    destroy() { fermer(); },
  };
}

// =====================================================================
// TÉLÉ
// =====================================================================
const RAISONS = { occupe: 'une autre télé la reçoit déjà', jeu: 'pas pour ce jeu', navigateur: 'le téléphone ne sait pas l\'envoyer', liaison: 'la télé et le téléphone ne se joignent pas', telephone: 'le téléphone n\'y arrive pas', rien: 'pas de réponse', lente: 'la télé la lit trop lentement', tele: 'cette télé ne sait pas la recevoir' };

/**
 * `envoyer(m)` : vers l'hôte ; `boite` : zone du jeu ; `apres` : élément après lequel poser la vidéo (sous les textes) ;
 * `enJeu()` : une image est attendue en ce moment ; `surVideo(oui)` : la vidéo est là, le jeu peut cesser (ou doit reprendre) son dessin.
 */
export function creerRecepteur({ envoyer, boite, apres, enJeu, surVideo }) {
  let voulu = false, etape = 'repos', id = '', pc = null, video = null, glaceEnAttente = [], pose = false;
  let essais = 0, prochain = 0, debut = 0, raison = '', petite = false, demandee = null;
  let vues = 0, tVues = 0, lentes = 0, mortes = 0, ips = 0, dernierT = -1, decodees = 0, bonne = 0;

  function fermer() {
    if (pc) { pc.ontrack = pc.onicecandidate = null; try { pc.close(); } catch (e) { /* */ } }
    if (video) { video.srcObject = null; video.remove(); }
    pc = null; video = null; pose = false; glaceEnAttente = []; ips = 0;
    surVideo(false);
  }
  function echec(pourquoi, fini = false) {
    if (id) envoyer({ t: 'ecran', k: 'non', id });
    fermer();
    id = ''; etape = 'repos'; raison = pourquoi; essais = fini ? VIDEO.essais : essais + 1; prochain = performance.now() + VIDEO.pause;
  }
  const mesure = () => ({ w: Math.round(boite.clientWidth), h: Math.round(boite.clientHeight) });

  function demander() {
    const t = mesure();
    if (!t.w || !t.h) return;
    if (!possible()) { raison = 'tele'; essais = VIDEO.essais; return; }
    id = Math.random().toString(36).slice(2, 12); etape = 'attente'; debut = performance.now(); petite = false; demandee = t; raison = '';
    envoyer({ t: 'ecran', k: 'oui', id, ...t });
  }

  async function recevoirOffre(sdp) {
    const moi = id;
    const p = pc = new RTCPeerConnection(glace());
    p.onicecandidate = (e) => { if (pc === p && e.candidate) envoyer({ t: 'ecran', k: 'ice', id: moi, c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    p.ontrack = (e) => {
      if (pc !== p || video) return;
      video = document.createElement('video');
      video.className = 'tv-video';
      video.muted = true; video.autoplay = true; video.playsInline = true;
      video.setAttribute('playsinline', '');
      video.srcObject = (e.streams && e.streams[0]) || new MediaStream([e.track]);
      video.style.visibility = 'hidden';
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

  /** Images lues jusqu'ici. Les vieux navigateurs ne le disent pas tous au même endroit. */
  function compter() {
    const q = video.getVideoPlaybackQuality ? video.getVideoPlaybackQuality().totalVideoFrames : 0;
    const p = pc;
    if (p && p.getStats) p.getStats().then((r) => { if (pc === p) r.forEach((s) => { if (s.framesDecoded > decodees) decodees = s.framesDecoded; }); }).catch(() => {});
    return Math.max(q || 0, video.webkitDecodedFrameCount || 0, decodees);
  }

  function tic() {
    if (!voulu) return;
    const t = performance.now();
    if (etape === 'repos') { if (essais < VIDEO.essais && t >= prochain && enJeu()) demander(); return; }
    const n = mesure();
    if (n.w && n.h && demandee && (Math.abs(n.w - demandee.w) > 4 || Math.abs(n.h - demandee.h) > 4)) { demandee = n; envoyer({ t: 'ecran', k: 'taille', id, ...n }); }
    if (!pose) {
      if (video && video.videoWidth > 0 && compter() > 2) {
        pose = true; etape = 'video'; bonne = t; tVues = 0;
        video.style.visibility = '';
        surVideo(true);
      } else if (t - debut > VIDEO.attente) { if (enJeu()) echec(video || pc ? 'liaison' : 'rien'); else debut = t; }
      return;
    }
    const total = compter();
    if (!enJeu()) { tVues = 0; lentes = mortes = 0; return; }
    if (!tVues) { tVues = t; vues = total; dernierT = video.currentTime; return; }
    if (t - tVues < VIDEO.fenetre) return;
    ips = Math.round(((total - vues) * 1000) / (t - tVues));
    const avance = video.currentTime > dernierT + 0.2; // lecture en route, même si le navigateur ne compte pas les images
    tVues = t; vues = total; dernierT = video.currentTime;
    if (!total && avance) { lentes = mortes = 0; return; }
    mortes = ips < VIDEO.morte || !video.videoWidth ? mortes + 1 : 0;
    lentes = ips < (petite ? VIDEO.inutile : VIDEO.lente) ? lentes + 1 : 0;
    if (mortes >= 2) { echec('liaison'); return; }
    if (lentes >= 3) { lentes = 0; if (petite) { echec('lente', true); return; } petite = true; envoyer({ t: 'ecran', k: 'moins', id }); }
    if (t - bonne > 30000) essais = 0;
  }
  const minuteur = setInterval(tic, 250);

  return {
    /** À partir de maintenant, on demande la vidéo dès qu'une partie est en cours. */
    vouloir() { voulu = true; tic(); },
    get voulu() { return voulu; },
    message(m) {
      if (!id || m.id !== id) return;
      if (m.k === 'offre' && typeof m.sdp === 'string' && !pc) recevoirOffre(m.sdp);
      else if (m.k === 'ice' && m.c) { if (pc && pc._pret) pc.addIceCandidate(m.c).catch(() => {}); else if (glaceEnAttente.length < 60) glaceEnAttente.push(m.c); }
      else if (m.k === 'non') { id = ''; echec(RAISONS[m.raison] ? m.raison : 'rien', m.raison === 'telephone' || m.raison === 'navigateur' || m.raison === 'jeu' || m.raison === 'occupe'); }
    },
    etat: () => ({ etape: voulu ? etape : '', video: pose, ips, petite, largeur: video ? video.videoWidth : 0, hauteur: video ? video.videoHeight : 0, raison: raison ? RAISONS[raison] || raison : '' }),
    destroy() { clearInterval(minuteur); if (id) envoyer({ t: 'ecran', k: 'non', id }); voulu = false; id = ''; fermer(); },
  };
}
