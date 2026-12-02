// Jeu du radeau : les sons (SPEC.md §24). Tous fabriqués ici avec WebAudio : aucun fichier, rien du vrai jeu.
// Tous les réglages (hauteur, durée, volume, variation) sont dans le bloc `sons` de config.js.
// - Le son ne démarre qu'après le premier appui de l'utilisateur (règle des navigateurs mobiles) : debloquerSon() est
//   appelé pendant un appui (« 1 joueur »…, bouton muet, toucher ou touche du clavier) ; avant, aucun contexte audio.
// - Bouton muet (barre du haut) = le réglage « Sons » de l'appli (settings.sound).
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
  // Tremblement lent et irrégulier (de -1 à 1), pour le « brrr » des pets : une valeur au hasard tous les 1/30 s, lissée.
  const trem = c.createBuffer(1, sr * 2, sr), d = trem.getChannelData(0), seg = Math.round(sr / 30);
  let a = 0, z = Math.random() * 2 - 1;
  for (let i = 0; i < d.length; i++) {
    if (i % seg === 0) { a = z; z = i + seg >= d.length ? d[0] : Math.random() * 2 - 1; }
    const k = (i % seg) / seg; d[i] = a + (z - a) * (0.5 - 0.5 * Math.cos(Math.PI * k));
  }
  const o = { blanc, trem };
  tampons.set(c, o);
  return o;
}

/**
 * Le moteur : tous les sons du jeu, programmés dans le contexte `c` (en direct ou hors ligne).
 * Chaque son prend un instant `t` (secondes du contexte) : maintenant par défaut.
 */
export function creerMoteur(c, cfg, { lite = false, horsLigne = false, compte = {} } = {}) {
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

  // ---------- Pets ----------
  const voix = new Map(); // joueur → voix en cours
  const hauteurDe = (i) => { const h = cfg.personnages.hippos; return P.hauteur * (P.hippos[(h[i % h.length] || {}).nom] || 1); };
  // Plusieurs pets en même temps : chacun un peu moins fort (1/√n), le limiteur fait le reste.
  const volumePets = (t) => busPets.gain.setTargetAtTime(P.volume / Math.sqrt(Math.max(1, voix.size)), t, 0.04);
  /** Hauteur (Hz) d'une voix à l'instant t : « pouf » qui monte vite à sa hauteur, puis plus aigu tant qu'on tient. */
  function hauteurA(v, t) {
    const K = P.court, M = P.maintenu, a = Math.max(0, t - v.t0), monteeVite = K.duree * 0.55;
    if (a < monteeVite) return v.f * K.depart * (1 / K.depart) ** (a / monteeVite);
    return v.f * (1 + M.monte * Math.min(1, (a - monteeVite) / (M.duree - monteeVite)));
  }

  /** Début d'un pet du joueur i (bouton appuyé) : « pouf » grave et un peu humide, qui continue tant qu'on tient. */
  function debutPet(i, t = maintenant()) {
    finPet(i, t);
    if (coupe()) return;
    const K = P.court, M = P.maintenu, f = hauteurDe(i) * vari(P.variation);
    // Enveloppe : coup d'attaque (le « pouf »), puis même volume tant que le bouton est tenu.
    const env = gain(0, busPets);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(K.coup, t + K.attaque);
    env.gain.setTargetAtTime(1, t + K.attaque, K.duree / 3);
    // Le « brrr » : le son tremble en volume et un peu en hauteur, de façon irrégulière.
    const grain = gain(1 - M.profondeur / 2, env);
    const trem = c.createBufferSource(); trem.buffer = B.trem; trem.loop = true; trem.playbackRate.value = (M.grain / 30) * vari(0.15);
    trem.connect(gain(M.profondeur / 2, grain.gain));
    const tremH = gain(M.tremble * 1200); trem.connect(tremH); // en cents
    // La vibration : dent de scie + son grave une octave en dessous, filtrés (son rond, sans aigus).
    const lp = filtre('lowpass', M.filtre, M.resonance); lp.connect(grain);
    lp.frequency.setValueAtTime(M.filtre * 1.8, t);
    lp.frequency.exponentialRampToValueAtTime(M.filtre, t + K.duree);
    const scie = osc('sawtooth', f), sous = osc('square', f / 2);
    scie.connect(lp); sous.connect(gain(M.sous, lp));
    tremH.connect(scie.detune); tremH.connect(sous.detune);
    const freqs = [[scie.frequency, 1], [sous.frequency, 0.5]];
    for (const [p, m] of freqs) {
      p.setValueAtTime(f * K.depart * m, t);
      p.exponentialRampToValueAtTime(f * m, t + K.duree * 0.55);
      p.linearRampToValueAtTime(f * (1 + M.monte) * m, t + M.duree);
    }
    // L'humide : un souffle de bruit, fort dans le « pouf », plus discret ensuite.
    const hum = gain(0); hum.connect(filtre('bandpass', 900, 0.8)).connect(grain);
    hum.gain.setValueAtTime(0, t);
    hum.gain.linearRampToValueAtTime(K.humide, t + K.attaque);
    hum.gain.setTargetAtTime(K.humide * 0.3, t + K.attaque, K.duree / 2);
    const souffle = bruit(t); souffle.connect(hum);
    lance(trem, t); lance(scie, t); lance(sous, t);
    voix.set(i, { t0: t, f, env, freqs, sources: [trem, scie, sous, souffle], long: false });
    volumePets(t);
    compte.pouf = (compte.pouf || 0) + 1;
  }

  /** Fin du pet du joueur i (bouton lâché ou gaz épuisé) : il s'éteint vite en baissant un peu. */
  function finPet(i, t = maintenant()) {
    const v = voix.get(i);
    if (!v) return;
    voix.delete(i);
    const K = P.court, F = P.fin, tf = Math.max(t, v.t0 + K.duree); // un appui très bref fait quand même tout son « pouf »
    const h = hauteurA(v, tf);
    // On arrête la montée là où elle en est (cancelScheduledValues seul effacerait toute la montée encore en cours).
    const garde = (p, valeur) => { if (p.cancelAndHoldAtTime) p.cancelAndHoldAtTime(tf); else { p.cancelScheduledValues(tf); p.setValueAtTime(valeur, tf); } };
    for (const [p, m] of v.freqs) {
      garde(p, h * m);
      p.exponentialRampToValueAtTime(h * m * (1 - F.chute), tf + F.duree);
    }
    const a = tf - v.t0 - K.attaque, niveau = a <= 0 ? K.coup : 1 + (K.coup - 1) * Math.exp(-a / (K.duree / 3));
    garde(v.env.gain, niveau);
    v.env.gain.setTargetAtTime(0, tf, F.duree / 4);
    for (const s of v.sources) s.stop(tf + F.duree * 1.6 + 0.02);
    volumePets(tf);
  }

  /** Fesses rouges et bloquées : petit « pfff » qui s'éteint (de l'air, presque plus de vibration). */
  function pfff(i, t = maintenant()) {
    if (coupe()) return;
    const K = P.bloque, f = hauteurDe(i) * vari(P.variation), fin = t + K.duree;
    const env = gain(0, busPets);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(K.volume, t + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, fin);
    const lp = filtre('lowpass', K.filtre[0], 1.2); lp.connect(env);
    lp.frequency.setValueAtTime(K.filtre[0], t);
    lp.frequency.exponentialRampToValueAtTime(K.filtre[1], fin);
    bruit(t, fin + 0.05).connect(lp);
    // Un reste de vibration, très bas, qui retombe.
    const o = osc('triangle', f); o.connect(gain(0.18, lp));
    o.frequency.setValueAtTime(f * 0.9, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.55, fin);
    lance(o, t, fin + 0.05);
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
  let pas = 0, tPas = 0, joue = false, note = 2;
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
    arreter(t = maintenant()) { joue = false; busMusique.gain.cancelScheduledValues(t); busMusique.gain.setTargetAtTime(0, t, 0.15); },
  };

  return {
    debutPet, finPet, pfff, plouf, choc, musique, hauteurDe,
    voix: () => voix.size,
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
 */
export function creerSons(cfg, { lite = false } = {}) {
  let m = null, minuteur = 0, fini = false;
  const compte = { pouf: 0, maintenu: 0, pfff: 0, plouf: 0, choc: 0, notes: 0 };
  const avant = []; // par joueur : { appui, pete, bloque } au pas précédent
  function pret() {
    if (m || fini) return m;
    if (!contexte || contexte.state === 'closed') return null;
    m = creerMoteur(contexte, cfg, { lite, compte });
    m.musique.demarrer();
    m.musique.planifier();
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
     * Début d'un pet → « pouf » qui continue tant qu'on tient (de plus en plus aigu) ; relâché → il s'éteint ;
     * fesses entièrement rouges → le pet s'arrête et « pfff » ; nouvel appui pendant le blocage → « pfff ».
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
          if (j.pete && !a.long && t - a.t0 > cfg.sons.pets.court.duree * 2) { a.long = true; compte.maintenu++; }
          if (j.bloque && (!a.bloque ? a.pete || appuye : appuye && !a.appui)) mo.pfff(i, t);
        }
        a.appui = appuye; a.pete = j.pete; a.bloque = j.bloque;
      });
    },
    plouf(force) { const mo = pret(); if (mo) mo.plouf(force); },
    choc(force) { const mo = pret(); if (mo) mo.choc(force); },
    /** Pour les tests : état du son et nombre de sons joués. */
    etat: () => ({ contexte: contexte ? contexte.state : 'aucun', coupe: sonCoupe(), pret: !!m, voix: m ? m.voix() : 0,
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
  const C = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  const c = new C(1, Math.ceil(duree * frequence), frequence);
  const m = creerMoteur(c, cfg, { horsLigne: true, lite });
  scenario(m);
  const rendu = await c.startRendering();
  return rendu.getChannelData(0);
}
