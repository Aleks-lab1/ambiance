// Jeu du radeau : les sons (SPEC.md §24, §25). Tous les réglages (volume, hauteur, durées, variation) sont dans le bloc
// `sons` de config.js.
// - Pets : les fichiers audio de l'utilisateur (assets/sons/, crédits dans assets/sons/CREDITS.md), chargés dès l'ouverture
//   de la page (prechargerSons) pour qu'aucun pet n'ait de retard. Lus plus ou moins vite selon le hippo (= sa hauteur).
// - Éclatement du radeau : fichier de l'utilisateur (config sons.eclatement.fichier) ; tant qu'il n'y en a pas, aucun son.
// - Plouf, choc contre un mur et musique : fabriqués ici avec WebAudio (aucun fichier).
// - Le son ne démarre qu'après le premier appui de l'utilisateur (règle des navigateurs mobiles) : debloquerSon() est
//   appelé pendant un appui (« 1 joueur »…, bouton muet, toucher ou touche du clavier) ; avant, aucun contexte audio.
//   Les fichiers sont décodés sans contexte audio (OfflineAudioContext) : rien ne sonne avant l'appui.
// - Bouton muet (barre du haut) = le réglage « Sons » de l'appli (settings.sound). Page cachée : le son se met en pause.
// - Anti-saturation : tout passe par un limiteur puis un écrêtage doux (jamais au-delà de 0,98) ; le volume des pets
//   baisse un peu quand plusieurs joueurs pètent en même temps.
// - Le même moteur marche hors ligne (OfflineAudioContext) : les tests « écoutent » le résultat (pic, hauteur des pets).
import { settings, saveSettings } from '../store.js';

// ---------- Contexte audio (un seul pour le jeu, gardé d'une partie à l'autre) ----------
let contexte = null, debloque = false;

/** À appeler PENDANT un appui de l'utilisateur : crée ou réveille le contexte audio. */
export function debloquerSon() {
  if (!contexte) {
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return null;
    try { contexte = new C({ latencyHint: 'interactive' }); } catch { return null; }
  }
  if (contexte.state === 'suspended' && !document.hidden) contexte.resume().catch(() => {});
  if (!debloque) {
    debloque = true;
    // iOS : un son vide joué pendant l'appui finit d'ouvrir la sortie audio.
    try { const s = contexte.createBufferSource(); s.buffer = contexte.createBuffer(1, 1, 22050); s.connect(contexte.destination); s.start(0); } catch { /* */ }
  }
  return contexte;
}

/** Son coupé ? (réglage « Sons » de l'appli) */
export const sonCoupe = () => !settings.sound;
const ecouteurs = new Set();
/** Bouton muet : coupe ou remet le son (gardé dans les réglages de l'appli). */
export function couperSon(coupe) {
  settings.sound = !coupe; saveSettings();
  ecouteurs.forEach((f) => f(coupe));
}

// ---------- Fichiers des pets (chargés une fois, gardés d'une partie à l'autre) ----------
const DOSSIER = new URL('../../assets/sons/', import.meta.url);
/** Sons chargés : court (liste), maintenu, bloque = { buffer, boucle?: [début, fin] } ; pret quand tout est là. */
const charges = { pret: false, erreur: null, court: [], maintenu: null, bloque: null, eclatement: null, octets: 0, ms: 0 };
let chargement = null;

// Un fichier décodé → une copie mono, sans silence au début ni à la fin.
function nettoyer(buf) {
  const n = buf.length, sr = buf.sampleRate, nc = buf.numberOfChannels, m = new Float32Array(n);
  for (let k = 0; k < nc; k++) { const d = buf.getChannelData(k); for (let i = 0; i < n; i++) m[i] += d[i] / nc; }
  let pic = 0; for (let i = 0; i < n; i++) pic = Math.max(pic, Math.abs(m[i]));
  if (!pic) return { m, sr };
  const seuil = pic * 0.03; // « silence » = moins de 3 % du son le plus fort
  let a = 0, b = n - 1;
  while (a < n && Math.abs(m[a]) < seuil) a++;
  while (b > a && Math.abs(m[b]) < seuil) b--;
  a = Math.max(0, a - Math.round(sr * 0.002)); b = Math.min(n - 1, b + Math.round(sr * 0.01));
  return { m: m.slice(a, b + 1), sr };
}
// Tous les fichiers au même niveau : le passage le plus fort (moyenne sur 50 ms) vaut NIVEAU. Les volumes de config.js
// se comparent donc d'un son à l'autre (un fichier enregistré plus fort ne sonne pas plus fort).
const NIVEAU = 0.25;
function niveler(m, sr) {
  const w = Math.max(1, Math.round(sr * 0.05)); let max = 0;
  for (let i = 0; i + w <= m.length; i += Math.round(w / 2)) { let e = 0; for (let k = i; k < i + w; k++) e += m[k] * m[k]; max = Math.max(max, Math.sqrt(e / w)); }
  if (!max) { let e = 0; for (const x of m) e += x * x; max = Math.sqrt(e / Math.max(1, m.length)); }
  const g = max ? NIVEAU / max : 1;
  for (let i = 0; i < m.length; i++) m[i] *= g;
  return m;
}
const tampon = (c, m, sr) => { const b = c.createBuffer(1, m.length, sr); b.copyToChannel(m, 0); return b; };

// Pet long : boucle propre. Le niveau est égalisé dans la boucle (le fichier monte en volume : sans ça, chaque répétition
// ferait un « creux »), puis la fin de la boucle se fond dans ce qui précède son début (fondu à puissance constante) :
// en sautant de la fin au début, la lecture continue sans coupure ni clic. Le fichier s'arrête à la fin de la boucle.
function preparerBoucle(c, { m, sr }, [d, f], fondu) {
  const A = Math.round(d * sr), F = Math.round(fondu * sr);
  const B = Math.min(Math.round(f * sr), m.length);
  if (A - F < 0 || B - A < 2 * F) throw new Error('boucle du pet long mal placée (config.sons.pets.maintenu.boucle)');
  // Niveau égalisé : droite ajustée sur le volume (moyenne sur 50 ms) de la boucle, puis gain inverse.
  const w = Math.round(sr * 0.05), pts = [];
  for (let i = A - F; i + w <= B; i += w) { let e = 0; for (let k = i; k < i + w; k++) e += m[k] * m[k]; pts.push([i + w / 2, Math.sqrt(e / w)]); }
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length, my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const pente = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  const niveau = (i) => Math.max(my * 0.3, my + pente * (i - mx));
  const debut = niveau(A - F), y = m.slice(0, B);
  for (let i = A - F; i < B; i++) y[i] *= debut / niveau(i);
  // Fondu : y[B-F+k] = y[B-F+k]·cos + y[A-F+k]·sin (k de 0 à F) ; à B, la lecture repart à A, juste après A-F+F.
  const fin = y.slice(B - F, B);
  for (let k = 0; k < F; k++) {
    const x = (k + 0.5) / F, a = Math.cos(x * Math.PI / 2), b = Math.sin(x * Math.PI / 2);
    y[B - F + k] = fin[k] * a + y[A - F + k] * b;
  }
  return { buffer: tampon(c, niveler(y, sr), sr), boucle: [A / sr, B / sr] };
}

async function decoder(c, nom) {
  const r = await fetch(new URL(nom, DOSSIER));
  if (!r.ok) throw new Error(`son introuvable : assets/sons/${nom} (${r.status})`);
  const octets = await r.arrayBuffer();
  charges.octets += octets.byteLength;
  // Ancien Safari : decodeAudioData sans promesse (fonctions de rappel).
  return new Promise((ok, ko) => { const p = c.decodeAudioData(octets, ok, ko); if (p && p.then) p.then(ok, ko); });
}

/**
 * Charge et prépare les pets (à l'ouverture de la page, avant tout appui) : aucun son n'est joué ici.
 * Renvoie une promesse (la même à chaque appel) ; charges.pret quand tout est prêt.
 */
export function prechargerSons(cfg) {
  if (chargement) return chargement;
  const P = cfg.sons.pets, t0 = performance.now();
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!C) { charges.erreur = 'WebAudio absent'; return (chargement = Promise.resolve(charges)); }
  const c = new C(1, 1, 44100);
  charges.octets = 0; charges.erreur = null;
  // Éclatement : seulement si l'utilisateur a mis son fichier (config sons.eclatement.fichier), chargé en même temps que
  // les pets ; un fichier absent ou illisible ne gêne pas les pets (aucun son d'éclatement, c'est tout).
  const E = cfg.sons.eclatement;
  const eclat = E && E.fichier && !charges.eclatement
    ? decoder(c, E.fichier).catch((e) => { console.warn('Son d\'éclatement :', String(e && e.message || e)); return null; }) : null;
  chargement = (async () => {
    try {
      const [court, long, bloque] = await Promise.all([
        Promise.all(P.court.fichiers.map((f) => decoder(c, f))),
        decoder(c, P.maintenu.fichier),
        decoder(c, P.bloque.fichier),
      ]);
      const pret = (b) => { const n = nettoyer(b); return { buffer: tampon(c, niveler(n.m, n.sr), n.sr) }; };
      charges.court = court.map(pret);
      charges.maintenu = preparerBoucle(c, nettoyer(long), P.maintenu.boucle, P.maintenu.fondu);
      charges.bloque = pret(bloque);
      const e = eclat && await eclat;
      if (e) charges.eclatement = pret(e);
      charges.pret = true;
    } catch (e) {
      charges.erreur = String(e && e.message || e);
      chargement = null; // on pourra réessayer (réseau revenu)
      console.warn('Sons du radeau :', charges.erreur);
    }
    charges.ms = Math.round(performance.now() - t0);
    return charges;
  })();
  return chargement;
}
/** Pour les tests : état du chargement des fichiers. */
export const sonsCharges = () => ({ pret: charges.pret, erreur: charges.erreur, octets: charges.octets, ms: charges.ms,
  courts: charges.court.map((s) => +s.buffer.duration.toFixed(3)),
  maintenu: charges.maintenu && { duree: +charges.maintenu.buffer.duration.toFixed(3), boucle: charges.maintenu.boucle.map((x) => +x.toFixed(3)) },
  bloque: charges.bloque && +charges.bloque.buffer.duration.toFixed(3),
  eclatement: charges.eclatement && +charges.eclatement.buffer.duration.toFixed(3) });

// ---------- Outils ----------
const midi = (n) => 440 * 2 ** ((n - 69) / 12);
const vari = (v) => 1 + (Math.random() * 2 - 1) * v; // ±v au hasard
const tampons = new WeakMap(); // bruits calculés une seule fois par contexte

function bruits(c) {
  if (tampons.has(c)) return tampons.get(c);
  const sr = c.sampleRate;
  // Bruit blanc (2 s, rejoué en boucle à partir d'un point au hasard).
  const blanc = c.createBuffer(1, sr * 2, sr), b = blanc.getChannelData(0);
  for (let i = 0; i < b.length; i++) b[i] = Math.random() * 2 - 1;
  const o = { blanc };
  tampons.set(c, o);
  return o;
}

/**
 * Le moteur : tous les sons du jeu, programmés dans le contexte `c` (en direct ou hors ligne).
 * Chaque son prend un instant `t` (secondes du contexte) : maintenant par défaut.
 */
export function creerMoteur(c, cfg, { lite = false, horsLigne = false, compte = {}, hippoDe = (i) => i } = {}) {
  const S = cfg.sons, P = S.pets, B = bruits(c);
  const coupe = () => !horsLigne && sonCoupe();
  const maintenant = () => c.currentTime;
  const tous = new Set(); // sources en cours (pour tout couper en quittant)
  const lance = (src, t, fin) => { src.start(t); if (fin != null) src.stop(fin); tous.add(src); src.onended = () => { tous.delete(src); try { src.disconnect(); } catch { /* */ } }; return src; };
  const gain = (v, vers) => { const g = c.createGain(); g.gain.value = v; if (vers) g.connect(vers); return g; };
  const filtre = (type, f, q = 0.7) => { const n = c.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; };
  const osc = (type, f) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; return o; };
  const bruit = (t, fin) => { const s = c.createBufferSource(); s.buffer = B.blanc; s.loop = true; s.start(t, Math.random() * 1.9); if (fin != null) s.stop(fin); tous.add(s); s.onended = () => { tous.delete(s); try { s.disconnect(); } catch { /* */ } }; return s; };

  // ---------- Sortie : général → limiteur → écrêtage doux → haut-parleurs ----------
  const general = gain(coupe() ? 0 : S.volume);
  const lim = c.createDynamicsCompressor();
  lim.threshold.value = S.limiteur.seuil; lim.knee.value = 0; lim.ratio.value = S.limiteur.ratio; lim.attack.value = 0.002; lim.release.value = 0.2;
  // Écrêtage doux : identique sous 0,7, puis s'arrondit sans jamais dépasser 0,98 (entrée lue de -2 à 2).
  const ecrete = c.createWaveShaper(), N = 2049, courbe = new Float32Array(N);
  for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 4 - 2, ax = Math.abs(x); courbe[i] = Math.sign(x) * (ax < 0.7 ? ax : 0.7 + 0.28 * Math.tanh((ax - 0.7) / 0.28)); }
  ecrete.curve = courbe;
  const avant = gain(0.5); // la courbe lit l'entrée de -2 à 2 : on divise par 2 avant
  general.connect(lim).connect(avant).connect(ecrete).connect(c.destination);
  const busPets = gain(P.volume, general), busEffets = gain(1, general), busMusique = gain(0, general);

  // ---------- Pets : les fichiers de l'utilisateur (assets/sons/), lus à la hauteur de chaque hippo ----------
  const voix = new Map(); // joueur → pet en cours
  /**
   * Vitesse de lecture du hippo du joueur i (= sa hauteur : gris le plus grave, bleu le plus aigu). hippoDe(i) = numéro du
   * hippo choisi par le joueur i (écran de choix de l'animal ; par défaut J1 vert, J2 bleu, J3 gris, J4 orange).
   */
  const hauteurDe = (i) => { const h = cfg.personnages.hippos; return P.hippos[(h[hippoDe(i) % h.length] || {}).nom] || 1; };
  // Plusieurs pets en même temps : chacun un peu moins fort (1/√n), le limiteur fait le reste.
  const volumePets = (t) => busPets.gain.setTargetAtTime(P.volume / Math.sqrt(Math.max(1, voix.size)), t, 0.04);
  /** Lit un fichier chargé à l'instant t (vitesse = hauteur ; boucle = pet long qui se répète). */
  function lire(son, t, vitesse, volume, boucle = false) {
    const g = gain(volume, busPets), src = c.createBufferSource();
    src.buffer = son.buffer; src.playbackRate.value = vitesse;
    if (boucle) { src.loop = true; src.loopStart = son.boucle[0]; src.loopEnd = son.boucle[1]; }
    src.connect(g);
    src.start(t);
    tous.add(src);
    src.onended = () => { tous.delete(src); try { src.disconnect(); g.disconnect(); } catch { /* */ } };
    return { src, g };
  }
  // Pet long : vitesse de lecture à l'instant t (de plus en plus aigu tant qu'on tient, comme avant).
  const vitesseA = (v, t) => v.r0 * (1 + P.maintenu.monte * Math.min(1, Math.max(0, t - v.t0) / P.maintenu.duree));
  // On arrête une montée là où elle en est (cancelScheduledValues seul effacerait toute la montée encore en cours), puis
  // on repart de la valeur à cet instant : sans ce point, la rampe suivante partirait du dernier point passé (fondu de 4 s).
  const garde = (p, valeur, t) => { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(t); else p.cancelScheduledValues(t); p.setValueAtTime(valeur, t); };

  /**
   * Bouton appuyé : un des pets courts au hasard, tout de suite (aucun retard). S'il est encore tenu après
   * `maintenu.seuil`, le pet long prend le relais (le court s'efface), se répète sans coupure et monte en hauteur.
   * Les fichiers pas encore chargés : rien ne sonne (jamais de pet en retard). (choix : numéro du pet court, pour les tests.)
   */
  function debutPet(i, t = maintenant(), choix) {
    finPet(i, t);
    if (coupe() || !charges.pret) return;
    const C = P.court, M = P.maintenu, h = hauteurDe(i), v = { t0: t, ts: t + M.seuil, court: null, long: null };
    if (charges.court.length) {
      const k = (choix != null ? choix : Math.floor(Math.random() * charges.court.length));
      v.court = lire(charges.court[k % charges.court.length], t, h * vari(C.variation), C.volume);
      // Relais vers le pet long (annulé si le bouton est lâché avant `seuil`).
      v.court.g.gain.setValueAtTime(C.volume, v.ts);
      v.court.g.gain.linearRampToValueAtTime(0, v.ts + M.relais);
    }
    // Pet long programmé dès l'appui pour démarrer pile à `seuil` ; annulé si le bouton est lâché avant (appui bref).
    v.r0 = h * vari(M.variation);
    const l = lire(charges.maintenu, v.ts, vitesseA(v, v.ts), 0, true), fin = t + M.duree;
    l.g.gain.setValueAtTime(0, v.ts);
    l.g.gain.linearRampToValueAtTime(M.volume, v.ts + M.attaque);
    l.src.playbackRate.setValueAtTime(vitesseA(v, v.ts), v.ts);
    if (fin > v.ts) l.src.playbackRate.linearRampToValueAtTime(vitesseA(v, fin), fin);
    v.long = l;
    voix.set(i, v);
    volumePets(t);
    compte.pouf = (compte.pouf || 0) + 1;
  }

  /** Bouton lâché (ou fesses entièrement rouges) : le pet long s'arrête en fondu ; un pet court finit tranquillement. */
  function finPet(i, t = maintenant()) {
    const v = voix.get(i);
    if (!v) return;
    voix.delete(i);
    const M = P.maintenu, l = v.long;
    if (t < v.ts) { // appui bref : le pet long ne démarre pas, le pet court va jusqu'au bout
      if (v.court) v.court.g.gain.cancelScheduledValues(t);
      l.g.gain.cancelScheduledValues(t);
      l.src.stop(v.ts);
    } else {
      const k = Math.min(1, (t - v.ts) / M.attaque);
      garde(l.g.gain, M.volume * k, t);
      l.g.gain.linearRampToValueAtTime(0, t + M.fin);
      garde(l.src.playbackRate, vitesseA(v, t), t);
      l.src.stop(t + M.fin + 0.03);
    }
    volumePets(t);
  }

  /** Fesses rouges et bloquées : le « pfff », joué une fois. */
  function pfff(i, t = maintenant()) {
    if (coupe() || !charges.pret) return;
    lire(charges.bloque, t, hauteurDe(i) * vari(P.bloque.variation), P.bloque.volume);
    compte.pfff = (compte.pfff || 0) + 1;
  }

  // ---------- Plouf et choc ----------
  /** Le radeau tombe dans l'eau. force : 0…1 (vitesse de chute). */
  function plouf(force = 1, t = maintenant()) {
    if (coupe()) return;
    const F = S.plouf, v = F.volume * (0.4 + 0.6 * force) * vari(F.variation), fin = t + F.duree;
    // Le gros « ploc » : un souffle d'eau qui descend.
    const env = gain(0, busEffets);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(v, t + 0.01);
    env.gain.setTargetAtTime(0, t + 0.03, F.duree / 4);
    const bp = filtre('bandpass', 1200, 0.8); bp.connect(env);
    bp.frequency.setValueAtTime(1300 * vari(F.variation), t);
    bp.frequency.exponentialRampToValueAtTime(280, t + F.duree * 0.6);
    bruit(t, fin + 0.1).connect(bp);
    // Le « bloup » grave.
    const g = gain(0, busEffets), o = osc('sine', 220);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.7, t + 0.012); g.gain.setTargetAtTime(0, t + 0.04, 0.08);
    o.frequency.setValueAtTime(220 * vari(F.variation), t); o.frequency.exponentialRampToValueAtTime(65, t + 0.3);
    o.connect(g); lance(o, t, t + 0.6);
    // Les gouttes qui retombent : petites bulles qui montent vite.
    for (let k = 0; k < F.gouttes; k++) {
      const tg = t + 0.1 + Math.random() * (F.duree * 0.7), fg = 700 + Math.random() * 800;
      const gg = gain(0, busEffets), og = osc('sine', fg);
      gg.gain.setValueAtTime(0, tg); gg.gain.linearRampToValueAtTime(v * 0.16, tg + 0.004); gg.gain.setTargetAtTime(0, tg + 0.01, 0.02);
      og.frequency.setValueAtTime(fg, tg); og.frequency.exponentialRampToValueAtTime(fg * 2.2, tg + 0.05);
      og.connect(gg); lance(og, tg, tg + 0.12);
    }
    compte.plouf = (compte.plouf || 0) + 1;
  }

  /** Choc léger contre un mur : le boudin gonflé cogne, « bom » grave et mou. force : 0…1. */
  function choc(force = 1, t = maintenant()) {
    if (coupe()) return;
    const K = S.choc, v = K.volume * (0.35 + 0.65 * force), d = K.duree;
    const g = gain(0, busEffets), o = osc('sine', 150);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.004); g.gain.setTargetAtTime(0, t + 0.01, d / 3);
    o.frequency.setValueAtTime(150 * vari(0.08), t); o.frequency.exponentialRampToValueAtTime(80, t + d);
    o.connect(g); lance(o, t, t + d * 2.5);
    // Le caoutchouc.
    const g2 = gain(0, busEffets), o2 = osc('triangle', 400);
    g2.gain.setValueAtTime(0, t); g2.gain.linearRampToValueAtTime(v * 0.22, t + 0.003); g2.gain.setTargetAtTime(0, t + 0.006, d / 6);
    o2.frequency.setValueAtTime(400 * vari(0.08), t); o2.frequency.exponentialRampToValueAtTime(230, t + d * 0.6);
    o2.connect(g2); lance(o2, t, t + d * 1.5);
    // Un peu de souffle étouffé.
    const g3 = gain(0, busEffets);
    g3.gain.setValueAtTime(0, t); g3.gain.linearRampToValueAtTime(v * 0.3, t + 0.003); g3.gain.setTargetAtTime(0, t + 0.005, 0.02);
    bruit(t, t + 0.15).connect(filtre('lowpass', 600)).connect(g3);
    compte.choc = (compte.choc || 0) + 1;
  }

  /** Le radeau éclate sur des piques : le fichier de l'utilisateur (config sons.eclatement), s'il y en a un ; sinon rien. */
  function eclatement(t = maintenant()) {
    if (coupe() || !charges.eclatement) return;
    const g = gain(S.eclatement.volume, busEffets), src = c.createBufferSource();
    src.buffer = charges.eclatement.buffer;
    src.connect(g);
    lance(src, t);
    compte.eclatement = (compte.eclatement || 0) + 1;
  }

  // ---------- Musique d'ambiance « chill » ----------
  // Accords doux (nappe), basse ronde, petites notes de piano électrique avec un écho, percussions légères.
  // Programmée en avance par petits morceaux (planifier), jamais tout d'un coup.
  const Mu = S.musique, temps = 60 / Mu.tempo, croche = temps / 2;
  busMusique.gain.value = 0;
  const nappe = gain(Mu.nappe), fNappe = filtre('lowpass', 900); nappe.connect(fNappe).connect(busMusique);
  const basse = gain(Mu.basse, busMusique), perc = gain(Mu.percussions, busMusique);
  const notes = gain(Mu.notes, busMusique), echo = c.createDelay(2), retour = gain(0.32), fEcho = filtre('lowpass', 1800);
  echo.delayTime.value = croche * 3;
  notes.connect(echo); echo.connect(fEcho).connect(retour).connect(echo); fEcho.connect(gain(0.45, busMusique));
  let pas = 0, tPas = 0, joue = false, enPause = false, note = 2;
  const accordDe = (k) => Mu.accords[Math.floor(k / (8 * Mu.mesuresParAccord)) % Mu.accords.length];
  const compter = () => { compte.notes = (compte.notes || 0) + 1; };

  function nappeAccord(acc, t, d) {
    for (const n of acc) {
      const g = gain(0, nappe), f = midi(n);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.1, t + 1.2);
      g.gain.setValueAtTime(0.1, t + d); g.gain.linearRampToValueAtTime(0, t + d + 1.5);
      for (const det of lite ? [0] : [-8, 8]) { const o = osc('triangle', f); o.detune.value = det; o.connect(g); lance(o, t, t + d + 1.6); }
    }
    compter();
  }
  function noteBasse(n, t, d) {
    const g = gain(0, basse), o = osc('sine', midi(n));
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.02); g.gain.setTargetAtTime(0, t + d * 0.7, 0.12);
    o.connect(g); lance(o, t, t + d + 0.6); compter();
  }
  function touche(n, t, force) {
    // Piano électrique : une note ronde avec une petite cloche au début (modulation de fréquence qui s'efface).
    const f = midi(n), g = gain(0, notes), o = osc('sine', f), m = osc('sine', f), mg = gain(0);
    mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.05, t + 0.5);
    m.connect(mg).connect(o.frequency);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.28 * force, t + 0.006); g.gain.setTargetAtTime(0, t + 0.02, 0.45);
    o.connect(g); lance(o, t, t + 2); lance(m, t, t + 2); compter();
  }
  function grosse(t) {
    const g = gain(0, perc), o = osc('sine', 110);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.004); g.gain.setTargetAtTime(0, t + 0.02, 0.07);
    o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    o.connect(g); lance(o, t, t + 0.4); compter();
  }
  function caisse(t) {
    const g = gain(0, perc);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.003); g.gain.setTargetAtTime(0, t + 0.01, 0.035);
    bruit(t, t + 0.25).connect(filtre('bandpass', 1700, 1)).connect(g); compter();
  }
  function shaker(t, fort) {
    const g = gain(0, perc);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(fort ? 0.14 : 0.08, t + 0.004); g.gain.setTargetAtTime(0, t + 0.01, 0.015);
    bruit(t, t + 0.12).connect(filtre('highpass', 6000)).connect(g);
  }
  function jouerPas(k, t) {
    const dansMesure = k % 8, acc = accordDe(k);
    if (k % (8 * Mu.mesuresParAccord) === 0) nappeAccord(acc, t, 8 * Mu.mesuresParAccord * croche);
    if (dansMesure === 0) noteBasse(acc[0] - 12, t, temps * 1.5);
    if (dansMesure === 5) noteBasse(acc[0] - 5, t, temps * 0.8);
    if (dansMesure === 0 || dansMesure === 5) grosse(t);
    if (dansMesure === 2 || dansMesure === 6) caisse(t);
    if (!lite) shaker(t, dansMesure % 2 === 0);
    // Petites notes : au hasard parmi les notes de l'accord (une octave plus haut), en avançant pas à pas.
    if (Math.random() < Mu.densite * (k % 2 === 0 ? 1 : 0.55)) {
      const gamme = [...acc.map((n) => n + 12), acc[0] + 14, ...acc.map((n) => n + 24)].sort((a, b) => a - b);
      note = Math.max(0, Math.min(gamme.length - 1, note + Math.round((Math.random() * 2 - 1) * 2)));
      touche(gamme[note], t, 0.7 + Math.random() * 0.3);
    }
  }
  const musique = {
    demarrer(t = maintenant()) {
      joue = true; pas = 0; tPas = t + 0.1;
      busMusique.gain.cancelScheduledValues(t);
      busMusique.gain.setValueAtTime(0, t); busMusique.gain.linearRampToValueAtTime(Mu.volume, t + 2.5);
    },
    /** Programme les notes jusqu'à `jusqua` (secondes du contexte). Son coupé : le temps avance sans rien jouer. */
    planifier(jusqua = maintenant() + 1) {
      if (!joue) return;
      const muet = coupe();
      if (tPas < maintenant()) { const n = Math.ceil((maintenant() - tPas) / croche); pas += n; tPas += n * croche; } // en retard (page en pause)
      while (tPas < jusqua) {
        if (!muet) jouerPas(pas, tPas + (pas % 2 ? Mu.swing * temps : 0));
        pas++; tPas += croche;
      }
    },
    arreter(t = maintenant()) { joue = false; enPause = false; busMusique.gain.cancelScheduledValues(t); busMusique.gain.setTargetAtTime(0, t, 0.15); },
    /** Pause du jeu : la musique s'efface vite et ne programme plus rien ; elle reprend là où elle en était (même accord). */
    pause(t = maintenant()) {
      if (!joue) return;
      joue = false; enPause = true;
      busMusique.gain.cancelScheduledValues(t); busMusique.gain.setValueAtTime(busMusique.gain.value, t); busMusique.gain.setTargetAtTime(0, t, 0.08);
    },
    reprendre(t = maintenant()) {
      if (!enPause) return;
      joue = true; enPause = false; tPas = t + 0.1;
      busMusique.gain.cancelScheduledValues(t); busMusique.gain.setValueAtTime(busMusique.gain.value, t); busMusique.gain.linearRampToValueAtTime(Mu.volume, t + 0.6);
    },
    get joue() { return joue; },
  };

  return {
    debutPet, finPet, pfff, plouf, choc, eclatement, musique, hauteurDe,
    /** Arrête tous les pets en cours (nouvelle partie), en fondu. */
    arreterPets(t = maintenant()) { for (const i of [...voix.keys()]) finPet(i, t); },
    /** Nombre de pets en cours (ou : le joueur i pète-t-il ?). */
    voix: (i) => (i == null ? voix.size : voix.has(i)),
    /** Pour les tests : vitesse de lecture (= hauteur) du pet long de chaque joueur qui pète. */
    vitesses: () => Object.fromEntries([...voix].map(([i, v]) => [i, +v.long.src.playbackRate.value.toFixed(3)])),
    /** Son coupé ou remis (bouton muet) : en fondu très court. */
    muet(m, t = maintenant()) { general.gain.cancelScheduledValues(t); general.gain.setTargetAtTime(m ? 0 : S.volume, t, 0.03); },
    liberer() {
      const t = maintenant();
      musique.arreter(t);
      for (const i of [...voix.keys()]) finPet(i, t);
      general.gain.setTargetAtTime(0, t, 0.05);
      setTimeout(() => { for (const s of tous) { try { s.stop(); } catch { /* */ } } try { general.disconnect(); } catch { /* */ } }, 400);
    },
  };
}

/**
 * Les sons d'une partie : suit l'état des joueurs à chaque pas de physique et joue les sons au bon moment.
 * Le moteur n'est créé qu'une fois le son débloqué par un appui (sinon rien ne sonne, sans erreur).
 * musique : false = pas de musique (téléphones de La course des radeaux en ligne : seule la télé, s'il y en a une, la joue).
 */
export function creerSons(cfg, { lite = false, musique = true } = {}) {
  let m = null, minuteur = 0, fini = false, carte = null, enPause = false; // carte[i] = hippo choisi par le joueur i
  const compte = { pouf: 0, maintenu: 0, pfff: 0, plouf: 0, choc: 0, eclatement: 0, notes: 0 };
  const avant = []; // par joueur : { appui, pete, bloque } au pas précédent
  prechargerSons(cfg); // déjà fait à l'ouverture de la page ; réessaie si le réseau manquait
  function pret() {
    if (m || fini) return m;
    if (!contexte || contexte.state === 'closed') return null;
    m = creerMoteur(contexte, cfg, { lite, compte, hippoDe: (i) => (carte && carte[i] != null ? carte[i] : i) });
    if (!musique) return m;
    m.musique.demarrer();
    if (enPause) m.musique.pause(); else m.musique.planifier();
    minuteur = setInterval(() => { if (contexte.state === 'running') m.musique.planifier(contexte.currentTime + 1); }, 200);
    return m;
  }
  // Premier appui (ou retour après une coupure du navigateur) : on débloque le son.
  const appui = () => { if (!fini) { debloquerSon(); pret(); } };
  document.addEventListener('pointerdown', appui, true);
  document.addEventListener('keydown', appui, true);
  // Page cachée : le son se met en pause (et reprend au retour).
  const vue = () => { if (!contexte || !debloque) return; if (document.hidden) contexte.suspend().catch(() => {}); else contexte.resume().catch(() => {}); };
  document.addEventListener('visibilitychange', vue);
  const surMuet = (coupe) => { if (m) m.muet(coupe); };
  ecouteurs.add(surMuet);
  pret();

  return {
    /**
     * À chaque pas de physique : joueurs (état du jeu : pete, bloque) et commandes (bouton appuyé ou non).
     * Début d'un pet → pet court tout de suite, puis pet long en boucle si on tient (de plus en plus aigu) ;
     * relâché → il s'arrête en fondu ; fesses entièrement rouges → le pet s'arrête et « pfff », une fois par blocage.
     */
    joueurs(liste, commandes) {
      const mo = pret();
      liste.forEach((j, i) => {
        const a = avant[i] || (avant[i] = { appui: false, pete: false, bloque: false, t0: 0, long: false });
        const appuye = !!(commandes[i] && commandes[i].pete);
        if (mo) {
          const t = contexte.currentTime;
          if (j.pete && !a.pete) { mo.debutPet(i, t); a.t0 = t; a.long = false; }
          if (!j.pete && a.pete) mo.finPet(i, t);
          if (j.pete && !a.long && t - a.t0 > cfg.sons.pets.maintenu.seuil && mo.voix(i)) { a.long = true; compte.maintenu++; }
          if (j.bloque && !a.bloque && (a.pete || appuye)) mo.pfff(i, t);
        }
        a.appui = appuye; a.pete = j.pete; a.bloque = j.bloque;
      });
    },
    /**
     * Nouvelle partie : hippos[i] = numéro du hippo du joueur i (sa hauteur de pet suit son hippo). Les pets en cours
     * s'arrêtent.
     */
    remettre(hippos) {
      carte = hippos ? hippos.slice() : null; avant.length = 0;
      if (m && contexte) m.arreterPets(contexte.currentTime);
    },
    /** Pause du jeu (oui) ou reprise : la musique s'arrête et reprend ; les pets en cours se sont déjà arrêtés (jeu.js). */
    pause(oui) {
      enPause = !!oui;
      if (m && contexte) { if (oui) m.musique.pause(contexte.currentTime); else m.musique.reprendre(contexte.currentTime); }
    },
    plouf(force) { const mo = pret(); if (mo) mo.plouf(force); },
    choc(force) { const mo = pret(); if (mo) mo.choc(force); },
    eclatement() { const mo = pret(); if (mo) mo.eclatement(); },
    /** Pour les tests : état du son et nombre de sons joués. */
    etat: () => ({ contexte: contexte ? contexte.state : 'aucun', coupe: sonCoupe(), pret: !!m, voix: m ? m.voix() : 0, musique: m ? m.musique.joue : false,
      fichiers: sonsCharges(), vitesses: m ? m.vitesses() : {},
      hauteurs: m ? cfg.personnages.hippos.map((_, i) => m.hauteurDe(i)) : [], compte: { ...compte } }),
    liberer() {
      fini = true; clearInterval(minuteur);
      document.removeEventListener('pointerdown', appui, true);
      document.removeEventListener('keydown', appui, true);
      document.removeEventListener('visibilitychange', vue);
      ecouteurs.delete(surMuet);
      if (m) m.liberer();
    },
  };
}

/**
 * Hors ligne (tests) : programme un scénario dans un OfflineAudioContext et renvoie le son obtenu (Float32Array, mono).
 * scenario(moteur) appelle debutPet(i, t), finPet(i, t), pfff(i, t), plouf(f, t), choc(f, t), musique… (ignore le muet).
 */
export async function ecouterHorsLigne(cfg, scenario, { duree = 3, frequence = 44100, lite = false } = {}) {
  await prechargerSons(cfg);
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const c = new C(1, Math.ceil(duree * frequence), frequence);
  const m = creerMoteur(c, cfg, { horsLigne: true, lite });
  scenario(m);
  const rendu = await c.startRendering();
  return rendu.getChannelData(0);
}
