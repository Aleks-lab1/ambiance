// La conquête (TV Mode et Online) : jeu de territoire sur une carte d'hexagones (règles : docs/conquete/SPEC.md).
// Chacun joue avec son personnage. Hors de sa zone, il laisse une traînée (cases teintées) ; revenu chez lui, la boucle
// se ferme et tout ce qu'elle entoure devient à lui. Un autre qui marche sur sa traînée le fait perdre (sa propre
// traînée est sans danger) : il revient 3 s plus tard sur une petite zone neuve. Le premier à 40 % de la carte gagne
// (réglable), avec une limite de temps si le chef en met une ; des bots si on en veut.
// Jeu en temps réel (comme La course des radeaux) : l'appareil hôte fait tourner la partie (frame, js/conquete-core.js).
// - TV Mode (room.tvHost) : la télé est l'hôte et dessine toute la carte ; les téléphones ne sont que des manettes.
// - Online : le téléphone de l'hôte fait tourner la partie ; chaque téléphone dessine la carte autour de son personnage
//   (derrière la manette). Positions par le flux (canal rapide : 20 / s en direct, 10 / s par le relais) ; cases
//   changées par messages sûrs (sendTo), numérotées : un trou = le téléphone redemande toute la carte (`sync`). Une télé
//   branchée sur un salon Online reçoit la même chose.
import { h, setText, seg } from '../ui.js';
import { sfx, buzz } from '../sfx.js';
import { secouer, motifVibration } from '../secousse.js';
import { aideDebut } from './aide.js';
import { ecranMort, dureeTxt } from './mort.js';
import { alerteDanger } from './alerte.js';
import { surveillerImages } from './leger.js';
import { podium } from '../podium.js';
import { cartesTitres } from './titres.js';
import { noterMort, noterPartie } from '../stats-io.js';
import { annoncerEffets } from './effets-annonce.js';
import { activePids, addScore, oups, playerOf, predictionActive, TV_PID, tvSay } from './kit.js';
import { modeDe, monde } from '../partie.js';
import { REGLAGES, BUTS, TEMPS, BOTS_MAX, creerMonde, champVue, casesDe, VUE, ajouterPerso, pas, part, classement, changements, carteEntiere,
  positions, carteDistante, predicteur, couleurHex, rejouerMaintenant, menace, NIVEAUX, NIVEAU_DEFAUT, chef, titresFin } from '../conquete-core.js';
import { creerCarte } from '../conquete-art.js';
import { nettoyerPerso } from '../perso.js';
import { manette } from './manette.js';

const READY = 3.2;  // compte à rebours (3, 2, 1, Partez !)
const FIN = 2.6;    // le gagnant est annoncé, puis podium
const PAS = REGLAGES.pas;
const FLUX = { direct: 1 / 20, relais: 1 / 10 };
// Bots : quelques pièces pour les reconnaître (les ids existent dans js/perso-choix.js ; une pièce inconnue serait retirée).
const BOTS_PERSO = [{ tete: ['moto'] }, { tete: ['cornes'], yeux: ['colere'] }, { oreilles: ['ecouteurs'] }, { tete: ['casquette'] },
  { tete: ['heaume'] }, { yeux: ['ronds'], tete: ['aureole'] }];

const nameOf = (room, pid) => (room.players.find((p) => p.pid === pid) || {}).name || '?';
const say = (s, text) => { s.say = { n: (s.say ? s.say.n : 0) + 1, text }; };
const tell = (s, pid, text, tone = '') => { if (!pid) return; s.mseq = (s.mseq || 0) + 1; s.msg[pid] = { n: s.mseq, text, tone }; };
const ordinal = (n) => (n === 1 ? '1er' : `${n}e`);
const pctTxt = (p) => `${p < 10 ? p.toFixed(1).replace('.', ',') : Math.round(p)} %`;
const entiteDe = (s, pid) => (s.world ? s.world.e.find((e) => e.pid === pid) : null);
/** Le leader (celui qui a la lueur), d'après les parts de la vue : même calcul sur la télé et sur les téléphones. */
const leaderDe = (v) => chef(v.persos.map((p) => (p.pct || 0) / 100));

function persosDe(room) {
  return activePids(room).map((pid) => {
    const p = playerOf(room, pid);
    return { pid, nom: p.name, couleur: nettoyerPerso(p.perso).couleur };
  });
}

function finir(room, s) {
  const w = s.world;
  const cl = classement(w);
  s.results = cl.map((e, i) => ({ k: e.k, place: i + 1, pct: Math.round(part(w, e) * 1000) / 10, morts: e.morts }));
  s.titres = titresFin(w); // résumé de fin avec titres (plan jeux .io, lot 2.4)
  // Points du salon : 3, 2, 1 aux joueurs classés 1er, 2e, 3e (les bots ne marquent rien).
  if (w.e.length > 1) cl.slice(0, 3).forEach((e, i) => { if (e.pid && e.cnt > 0) addScore(room, e.pid, 3 - i); });
  s.phase = 'end';
}

/** Positions (flux) et cases changées (messages sûrs) vers les autres appareils. */
function envoyer(room, s, api) {
  if (!api || !api.flux) return;
  const w = s.world, f = s.flux;
  const teles = api.teles ? api.teles() : [];
  const dest = (room.tvHost ? teles : teles.concat(activePids(room))).filter((pid) => !api.distant || api.distant(pid));
  if (!dest.length) return;
  let nbRelais = 0;
  for (const pid of dest) if (api.rapide && !api.rapide(pid)) nbRelais++;
  const pasRelais = nbRelais >= 2 ? 1 / 7 : FLUX.relais;
  const d = w.t - f.d >= FLUX.direct - 1e-6, r = w.t - f.r >= pasRelais - 1e-6;
  if (!d && !r) return;
  if (d) f.d = w.t;
  if (r) f.r = w.t;
  let pos = null, plein = null;
  for (const pid of dest) {
    const rapide = api.rapide ? api.rapide(pid) : true;
    if (!(rapide ? d : r)) continue;
    const vu = s.envoye[pid];
    let deltaRelais = null;
    if (vu !== w.jv && api.sendTo) {
      const ch = vu == null || vu < 0 ? null : changements(w, vu);
      if (ch == null) {
        if (!plein) plein = carteEntiere(w);
        api.sendTo(pid, { t: 'cq-g', gid: s.gid, W: w.W, H: w.H, b: w.jv, full: plein });
        s.envoye[pid] = w.jv;
      } else if (!rapide && ch.length <= 2000) {
        // Sur le relais MQTT, sendTo et flux passent par la même connexion : on regroupe le delta dans cq-w (1 paquet au lieu de 2).
        deltaRelais = { a: vu, b: w.jv, d: ch };
      } else {
        api.sendTo(pid, { t: 'cq-g', gid: s.gid, a: vu, b: w.jv, d: ch });
        s.envoye[pid] = w.jv;
      }
    }
    if (!pos) pos = { t: Math.round(w.t * 1000) / 1000, v: w.jv, e: positions(w) };
    f.q++;
    const pkt = deltaRelais ? { t: 'cq-w', gid: s.gid, q: f.q, m: pos, g: deltaRelais } : { t: 'cq-w', gid: s.gid, q: f.q, m: pos };
    // Accusé de réception pour la prédiction de son téléphone (prediction du joueur) : la dernière commande reçue de lui et
    // depuis combien de temps du monde l'hôte la tient. Rien pour une télé (pas de commande) ni sans commande reçue.
    const inp = s.input[pid];
    if (inp && inp.q != null) pkt.a = { q: inp.q, d: Math.round(Math.max(0, w.t - inp.at) * 1000) / 1000 };
    if (api.flux(pid, pkt) !== false && deltaRelais) s.envoye[pid] = w.jv;
  }
}

const NIVEAU_LIB = { normal: 'Normal', difficile: 'Difficile', expert: 'Expert' };

export const conqueteOnline = {
  id: 'conquete', name: 'Paper.io', short: 'Prends le plus de terrain : ferme des boucles, coupe la traînée des autres !', emoji: '🗺️',
  // tele : pensé pour la télé (groupe « Spécial télé » dans le salon du TV Mode), mais jouable aussi en ligne sans télé.
  minPlayers: 1, tele: true, neuf: true,
  defaults: { but: 40, temps: 0, bots: 0, niveau: NIVEAU_DEFAUT },
  settingsForm: (st, set) => h('div', { class: 'col' },
    h('label', { class: 'field' }, 'Pour gagner : la part de la carte', seg(BUTS.map((n) => ({ value: n, label: `${n} %` })), st.but, (v) => set({ but: v }))),
    h('label', { class: 'field' }, 'Limite de temps', seg(TEMPS.map((n) => ({ value: n, label: n ? `${n} min` : 'Aucune' })), st.temps, (v) => set({ temps: v }))),
    h('label', { class: 'field' }, 'Bots (personnages de l\'ordinateur)', seg(Array.from({ length: BOTS_MAX + 1 }, (_, n) => ({ value: n, label: n ? String(n) : 'Aucun' })), st.bots, (v) => set({ bots: v }))),
    h('label', { class: 'field' }, 'Niveau des bots', seg(NIVEAUX.map((n) => ({ value: n, label: NIVEAU_LIB[n] })), NIVEAUX.includes(st.niveau) ? st.niveau : NIVEAU_DEFAUT, (v) => set({ niveau: v })))),

  init(room, st) {
    const opts = { but: BUTS.includes(st.but) ? st.but : 40, temps: TEMPS.includes(st.temps) ? st.temps : 0, niveau: NIVEAUX.includes(st.niveau) ? st.niveau : NIVEAU_DEFAUT };
    const bots = Math.max(0, Math.min(BOTS_MAX, Math.floor(Number(st.bots) || 0)));
    const w = creerMonde(persosDe(room), bots, opts);
    w.goAt = null;
    return { gid: Math.random().toString(36).slice(2, 8), st: { ...st }, phase: 'ready', until: READY, world: w, input: {}, mseq: 0, msg: {},
      evLu: w.evn, evs: [], envoye: {}, flux: { d: -1e9, r: -1e9, q: 0 }, results: null, gagnant: -1 };
  },

  action(room, s, pid, a) {
    if (!a || typeof a !== 'object' || !s.world) return false;
    if (a.type === 'c') {
      const e = entiteDe(s, pid);
      if (!e) return false;
      const x = Math.max(-1, Math.min(1, Number(a.x) || 0)), y = Math.max(-1, Math.min(1, Number(a.y) || 0));
      // q : numéro d'envoi (canal rapide : les messages peuvent arriver dans le désordre).
      const q = Number(a.q), avant = s.input[pid];
      if (Number.isFinite(q) && avant && avant.q != null && q <= avant.q && q > avant.q - 1e7) return false;
      s.input[pid] = { x, y, at: s.world.t, q: Number.isFinite(q) ? q : null };
      return false;
    }
    if (a.type === 'sync') { s.envoye[pid] = -1; return false; }
    if (a.type === 'respawn') { if (s.phase === 'jeu') rejouerMaintenant(s.world, entiteDe(s, pid)); return false; }
    return false;
  },

  frame(room, s, dt, api) {
    const w = s.world;
    if (!w || s.phase === 'end') return false;
    let change = false;
    const go = s.phase === 'jeu';
    const vide = { x: 0, y: 0 }, c = { x: 0, y: 0 };
    const cmd = (e) => {
      const k = e.pid && s.input[e.pid];
      if (!k || w.t - k.at > REGLAGES.stale) return vide;
      c.x = k.x; c.y = k.y;
      return c;
    };
    w.acc += dt;
    let n = 0;
    while (w.acc >= PAS && n < 5) { w.acc -= PAS; n++; pas(w, PAS, cmd, go); }
    if (n >= 5) w.acc = 0;
    // Événements : messages aux joueurs, réactions (vue).
    for (const ev of w.ev) {
      if (ev.n <= s.evLu) continue;
      s.evLu = ev.n;
      if (ev.k === 'perdu') {
        const e = w.e[ev.e], par = ev.par >= 0 ? w.e[ev.par] : null;
        const qui = par ? (par.pid ? nameOf(room, par.pid) : par.nom) : '';
        if (e.pid) {
          tell(s, e.pid, ev.comment === 'entoure' ? `💥 ${qui} t'a encerclé !` : ev.comment === 'terrain' ? `💥 ${qui} a pris tout ton terrain !` : `💥 ${qui} a coupé ta traînée !`, 'bad');
          oups(room, e.pid);
        }
        if (par && par.pid) tell(s, par.pid, ev.comment === 'coupe' ? `✂️ Tu as coupé ${e.pid ? nameOf(room, e.pid) : e.nom} !` : `🎯 ${e.pid ? nameOf(room, e.pid) : e.nom} est éliminé !`, 'good');
        s.evs.push({ n: ev.n, k: 'perdu', e: ev.e, par: ev.par });
        change = true;
      } else if (ev.k === 'prise') {
        if (ev.gain >= 12) { s.evs.push({ n: ev.n, k: 'prise', e: ev.e, gain: ev.gain }); if (w.e[ev.e].pid && ev.gain >= 25) tell(s, w.e[ev.e].pid, `🎉 +${ev.gain} cases !`, 'good'); }
        change = true;
      } else if (ev.k === 'retour' && go) { s.evs.push({ n: ev.n, k: 'retour', e: ev.e }); change = true; }
    }
    if (s.evs.length > 12) s.evs.splice(0, s.evs.length - 12);
    envoyer(room, s, api);
    if (s.phase === 'ready' && w.t >= s.until) { s.phase = 'jeu'; w.goAt = w.t; say(s, 'Partez !'); return true; }
    if (s.phase === 'jeu') {
      const but = w.but / 100;
      const gagnant = w.e.find((e) => part(w, e) >= but);
      const tempsFini = (w.temps > 0 && w.t - w.goAt >= w.temps * 60) || w.t - w.goAt >= REGLAGES.max;
      if (gagnant || tempsFini) {
        const g = gagnant || classement(w)[0];
        s.gagnant = g.k;
        s.phase = 'fin'; s.until = w.t + FIN; s.input = {};
        say(s, gagnant ? `🏆 ${g.pid ? nameOf(room, g.pid) : g.nom} conquiert ${w.but} % de la carte !` : `⏱️ Temps écoulé ! ${g.pid ? nameOf(room, g.pid) : g.nom} a le plus de terrain.`);
        return true;
      }
    }
    if (s.phase === 'fin' && w.t >= s.until) { finir(room, s); return true; }
    return change;
  },

  // Partie reprise (js/online/save.js) : les commandes en cours sont oubliées (leur numéro d'envoi `q` vient de l'horloge
  // du téléphone et serait décalé par shiftTimes), et chacun reçoit de nouveau toute la carte.
  restore(room, s) { s.input = {}; s.envoye = {}; },

  onJoin(room, s, pid) {
    if (!s.world || s.phase === 'end') return;
    const e = entiteDe(s, pid);
    if (e) { e.absent = false; return; }
    const p = playerOf(room, pid);
    if (p) ajouterPerso(s.world, { pid, nom: p.name, couleur: nettoyerPerso(p.perso).couleur });
    s.envoye[pid] = -1;
  },
  onLeave(room, s, pid) {
    // Son personnage s'arrête et reste là ; s'il perd, il ne revient pas tant que le joueur n'est pas revenu.
    const e = entiteDe(s, pid);
    if (e) e.absent = true;
    delete s.input[pid];
    delete s.envoye[pid];
  },

  view(room, s, pid) {
    const w = s.world;
    const persos = w.e.map((e) => {
      const p = e.pid ? playerOf(room, e.pid) : null;
      return { k: e.k, pid: e.pid, nom: p ? p.name : e.nom, bot: e.bot, couleur: e.couleur, pct: Math.round(part(w, e) * 1000) / 10,
        perso: e.bot ? BOTS_PERSO[e.k % BOTS_PERSO.length] : p && p.perso ? p.perso : null, vivant: e.vivant, morts: e.morts };
    });
    const v = { gid: s.gid, tele: !!room.tvHost, phase: s.phase, persos, but: w.but, temps: w.temps, say: s.say || null, evs: s.evs.slice(),
      reste: s.phase === 'ready' || s.phase === 'fin' ? Math.max(0, s.until - w.t) : 0,
      chrono: w.goAt != null ? Math.max(0, w.t - w.goAt) : 0, gagnant: s.gagnant, W: w.W, H: w.H };
    if (s.results) v.results = s.results;
    if (s.titres) v.titres = s.titres;
    if (pid === TV_PID) {
      // La télé du TV Mode est l'hôte : elle lit le monde directement (sans copie). Une télé branchée sur un salon
      // Online reçoit la carte comme les téléphones (flux + cases changées), pas le monde dans la vue.
      if (room.tvHost) v.world = w;
      return v;
    }
    const e = entiteDe(s, pid);
    v.me = e ? e.k : -1;
    v.msg = s.msg[pid] || null;
    // Écran de mort : bilan de la vie qui vient de finir (seulement pendant les secondes avant le retour).
    v.mort = e && !e.vivant && e.bilan && s.phase === 'jeu'
      ? { id: e.morts, par: e.bilan.par, comment: e.bilan.comment, pct: Math.round(e.bilan.maxCases / (w.W * w.H) * 1000) / 10, duree: e.bilan.duree,
          prises: e.bilan.prises, retour: Math.max(0, e.mort - w.t) } : null;
    return v;
  },
  tv(room, s) { return this.view(room, s, TV_PID); },

  // ---------- Téléphone ----------
  // La manette : un joystick sur tout l'écran (il apparaît sous le pouce), debout ou couché. En ligne (sans télé), la
  // carte autour de son personnage est dessinée derrière, avec une mini-carte et le classement.
  mount(root, g) {
    const tete = h('span', { class: 'cq-tete', 'aria-hidden': 'true' });
    const who = h('b');
    const status = h('small');
    const chip = h('div', { class: 'mt-chip' }, tete, h('span', { class: 'mt-chip-t' }, who, status));
    const carteBox = h('div', { class: 'cq-vue' });
    const miniCv = h('canvas', { class: 'cq-mini', width: 150, height: 100, 'aria-hidden': 'true' });
    const top = h('ol', { class: 'cq-top' });
    const fond = h('div', { class: 'cq-fond' }, carteBox, h('div', { class: 'cq-coin' }, miniCv, top));
    const m = manette(g, {
      deuxD: true, bouton: null, libre: true, fond, raccourcis: true,
      aideStick: 'Joystick : pose le pouce n\'importe où et glisse-le pour avancer (ou flèches du clavier)',
      peutJouer: () => !!view && view.me >= 0 && view.phase === 'jeu',
      onXY: (vx, vy) => { x = vx; y = vy; envoyer(); },
    });
    m.el.classList.add('cq-manette');
    const aide = aideDebut(m.el, 'conquete', {
      tactile: [['👆', 'Pose le pouce n\'importe où et glisse pour avancer'], ['🔁', 'Sors de ta zone, fais une boucle et reviens : tout ce que tu entoures devient à toi'],
        ['✂️', 'Si quelqu\'un marche sur ta traînée, tu perds : reviens vite chez toi']],
      clavier: [['💻', 'Flèches ou ZQSD pour avancer'], ['🔁', 'Sors de ta zone, fais une boucle et reviens : tout ce que tu entoures devient à toi'],
        ['✂️', 'Si quelqu\'un marche sur ta traînée, tu perds : reviens vite chez toi'], ['⚙️', 'Échap menu · F plein écran · M son']],
    });
    const mort = ecranMort(m.el, { onRejouer: () => g.send({ type: 'respawn' }) });
    const alerte = alerteDanger(m.el);
    /** Ce que dit l'écran de mort : qui, comment, et les chiffres de la vie qui vient de finir. */
    function infoMort(v) {
      const d = v.mort;
      if (!d) return null;
      const t = d.par >= 0 ? v.persos[d.par] : null, qui = t ? t.nom : '';
      const phrase = !t ? 'Tu as perdu ton terrain' : d.comment === 'entoure' ? `${qui} t'a encerclé`
        : d.comment === 'terrain' ? `${qui} a pris tout ton terrain` : `${qui} a coupé ta traînée`;
      return { id: d.id, tueur: t ? { nom: t.nom, perso: t.perso, couleur: t.couleur } : null, phrase, retour: d.retour,
        stats: [[pctTxt(d.pct), 'terrain max'], [dureeTxt(d.duree), 'en vie'], [d.prises, d.prises > 1 ? 'boucles fermées' : 'boucle fermée']] };
    }
    m.infos.append(chip);
    const endBox = h('div', { class: 'col hidden' });
    const spect = h('p', { class: 'status-line hidden' }, '👀 La partie est pleine : tu joueras à la prochaine.');
    const jn = monde('online', spect, endBox);
    root.append(m.el, jn);

    let view = null, lastMsg = 0, ended = false, teteCle = '', figTete = null, lastSay = 0, evVu = 0, titresUi = null;
    let x = 0, y = 0, sentAt = 0, sendT = null, lastSent = '', q = Date.now();
    const predire = predicteur();   // prédiction du joueur (js/conquete-core.js) : voir mondeIci()
    let moiAff = null;              // pour les tests : où mon personnage est dessiné, et où le flux lissé le mettait
    const envoyer = (vite = false) => {
      const cle = `${x},${y}`;
      if (cle === lastSent && !vite) return;
      const t = performance.now();
      const ecart = g.rapide && g.rapide() ? 30 : 90;
      if (!vite && t - sentAt < ecart) { if (!sendT) sendT = setTimeout(() => { sendT = null; envoyer(true); }, ecart - (t - sentAt)); return; }
      clearTimeout(sendT); sendT = null;
      sentAt = t; lastSent = cle;
      q = Math.max(q + 1, Date.now());
      predire.commande(x, y, q, performance.now() / 1000);
      (g.vite || g.send)({ type: 'c', x, y, q });
    };
    // Tant qu'on tient le joystick, on le redit chaque seconde (l'hôte arrête un personnage sans nouvelles).
    const keep = setInterval(() => { if (x || y) envoyer(true); }, 1000);

    // ---- La carte sur le téléphone (en ligne, sans télé) ----
    const carte = creerCarte(carteBox);
    const distante = carteDistante();
    let raf = 0, lastTs = 0, lastSec = null, parti = false, gidVu = null, syncAt = 0, retard = 0, miniAt = 0, alerteAt = 0, detruit = false;
    const enLigne = () => !!view && !view.tele && view.phase !== 'end';
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => carte.resize()) : null;
    if (ro) ro.observe(carteBox);
    let deadline = 0; // compte à rebours (horloge du téléphone)
    function mondeIci() {
      const loc = g.partieLocale ? g.partieLocale() : null;
      if (loc && loc.gid === view.gid && loc.world) return loc.world;
      const maintenant = performance.now() / 1000, w = distante.monde(maintenant);
      // Prédiction du joueur : MON personnage est dessiné là où il est déjà d'après mes commandes, pas là où l'hôte l'avait
      // au moment du dernier paquet ; les autres restent comme avant (lissés, un peu en retard).
      moiAff = null;
      if (w && view.me >= 0 && view.phase === 'jeu' && predictionActive()) {
        predire.avancer(maintenant);
        const p = predire.position();
        if (p) {
          const e = w.e.find((o) => o.k === view.me);
          if (e && e.vivant) { moiAff = { x: p.x, y: p.y, ref: { x: e.x, y: e.y } }; e.x = p.x; e.y = p.y; e.mv = p.mv > 0 ? 1 : 0; e.sens = p.sens; }
        }
      }
      return w;
    }
    const info = { persos: [], suivre: -1, lite: false, vue: VUE.min };
    const lent = surveillerImages();   // sous 30 images/s : mode allégé tout seul (lot 3.3)
    let vueBut = VUE.min;
    const demanderCarte = () => { const t = performance.now(); if (t - syncAt > 1500) { syncAt = t; g.send({ type: 'sync' }); } };
    const boucle = (ts) => {
      raf = requestAnimationFrame(boucle);
      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;
      compteARebours();
      if (!enLigne()) return;
      const w = mondeIci();
      if (!w || !w.own) return;
      lent.image();
      info.lite = document.documentElement.classList.contains('lite');
      info.suivre = view.me;
      if (ts - miniAt > 300) { miniAt = ts; carte.mini(miniCv, w, info); vueBut = view.me >= 0 ? champVue(casesDe(w, view.me)) : VUE.min; }
      // Le champ de vision suit la taille de sa zone, en douceur (il rétrécit aussi après avoir perdu).
      info.vue += (vueBut - info.vue) * Math.min(1, dt * 1.6);
      if (Math.abs(vueBut - info.vue) < 0.02) info.vue = vueBut;   // arrivé : la carte est alors repeinte à la finesse exacte de l'écran
      if (carteBox.isConnected) carte.draw(w, info, dt);
      if (ts - alerteAt > 220) {   // danger : un personnage près de ma traînée
        alerteAt = ts;
        const moiW = view.me >= 0 && view.phase === 'jeu' ? w.e.find((e) => e.k === view.me) : null;
        alerte.maj(moiW && moiW.vivant ? menace(w, view.me) : null, { de: moiW ? { x: moiW.x, y: moiW.y } : null, vue: info.vue });
      }
    };
    raf = requestAnimationFrame(boucle);
    /** Pour les tests : ce que dessine le téléphone. */
    carteBox.__conquete = () => {
      const c = distante.pret ? distante.monde(performance.now() / 1000) : null;
      return { local: !!(g.partieLocale && g.partieLocale()), distante: distante.etat(), carte: carte.etat(), copie: c ? c.own.join('') + '|' + c.tr.join('') : null, vue: info.vue, vueBut, prediction: predire.etat(), moi: moiAff ? { x: moiAff.x, y: moiAff.y, ref: moiAff.ref } : null };
    };

    function compteARebours() {
      if (!view || view.phase !== 'ready') return;
      const s = Math.ceil(deadline - performance.now() / 1000);
      if (s >= 1 && s <= 3 && s !== lastSec) { lastSec = s; m.message(String(s), 'num'); sfx.tick(); }
    }

    function peindreTete(p) {
      const cle = JSON.stringify(p.perso || null) + p.couleur;
      if (cle === teteCle) return;
      teteCle = cle;
      import('../perso.js').then(({ creerPerso }) => {
        if (detruit || cle !== teteCle) return;
        if (figTete) figTete.destroy();
        figTete = creerPerso({ perso: { ...(p.perso || {}), couleur: p.couleur }, tete: true, saut: false, toucher: false, vivant: false });
        tete.replaceChildren(figTete.el);
      });
    }

    function peindreTop(v) {
      const tri = v.persos.slice().sort((a, b) => b.pct - a.pct);
      const lignes = tri.slice(0, 3);
      const moi = tri.findIndex((p) => p.k === v.me);
      if (moi >= 3) lignes.push(tri[moi]);
      top.replaceChildren(...lignes.map((p) => h('li', { class: p.k === v.me ? 'moi' : '', style: { '--c': couleurHex(p.couleur) } },
        h('span', { class: 'cq-rang' }, String(tri.indexOf(p) + 1)), h('span', { class: 'cq-n' }, p.k === v.me ? 'Toi' : p.nom), h('b', null, pctTxt(p.pct)))));
    }

    function fin(v) {
      const moiRes = v.me >= 0 ? v.results.find((r) => r.k === v.me) : null;
      if (moiRes && noterPartie('conquete', { cle: v.gid, place: v.results.length > 1 ? moiRes.place : 0, mesure: moiRes.pct })) annoncerEffets('conquete');
      const liste = v.results.map((r) => {
        const p = v.persos.find((x2) => x2.k === r.k) || {};
        return { name: (p.bot ? '🤖 ' : '') + (p.nom || '?'), score: r.pct, label: pctTxt(r.pct), rank: r.place, me: r.k === v.me, perso: p.perso ? { ...p.perso, couleur: p.couleur } : { couleur: p.couleur } };
      });
      if (titresUi) titresUi.destroy();
      titresUi = cartesTitres(v.titres, (ref) => { const p = v.persos.find((x2) => x2.k === ref); return p ? { nom: p.nom, bot: p.bot, moi: p.k === v.me, perso: p.perso, couleur: p.couleur } : null; });
      return [
        h('div', { class: 'center' }, h('div', { class: 'hero-emo' }, '🗺️'), h('h2', null, 'Fin de la conquête !')),
        podium(liste),
        titresUi ? titresUi.el : null,
        h('p', { class: 'muted small center' }, 'Part de la carte de chacun à la fin.'),
        g.hostBar(),
      ];
    }

    return {
      update(r, v) {
        jn.dataset.m = modeDe(r);
        void r;
        if (v.gid !== gidVu) { gidVu = v.gid; distante.vider(); predire.vider(); lastSec = null; parti = false; evVu = 0; lastSay = 0; }
        const avant = view;
        view = v;
        info.persos = [];
        const lead = leaderDe(v);
        for (const p of v.persos) info.persos[p.k] = { nom: p.nom, perso: p.perso, couleur: p.couleur, bot: p.bot, moi: p.k === v.me, chef: p.k === lead };
        const joue = v.me >= 0 && v.phase !== 'end';
        predire.actif(!v.tele && v.me >= 0 && v.phase === 'jeu' && predictionActive(), performance.now() / 1000);
        m.montrer(joue);
        m.el.classList.toggle('cq-en-ligne', !v.tele);
        spect.classList.toggle('hidden', v.me >= 0 || v.phase === 'end');
        endBox.classList.toggle('hidden', v.phase !== 'end');
        m.maj();
        if (v.phase === 'end') {
          if (!ended) { ended = true; endBox.replaceChildren(...fin(v)); }
          return;
        }
        ended = false;
        if (v.phase === 'ready' && (!avant || avant.phase !== 'ready' || avant.gid !== v.gid)) deadline = performance.now() / 1000 + v.reste;
        const moi = v.persos.find((p) => p.k === v.me);
        if (moi) {
          peindreTete(moi);
          m.el.style.setProperty('--mt-eq', couleurHex(moi.couleur));
          const rang = v.persos.filter((p) => p.pct > moi.pct).length + 1;
          setText(who, `${pctTxt(moi.pct)} · ${ordinal(rang)}`);
          setText(status, `But : ${v.but} %` + (v.temps ? ` · ${v.temps} min` : ''));
        }
        const dMort = v.phase === 'jeu' ? infoMort(v) : null;
        // Statistiques de CET appareil (lot 2.6) : la vie qui vient de finir, comptée une fois.
        if (dMort && v.me >= 0 && noterMort('conquete', { cle: v.gid + ':' + v.mort.id, cause: v.mort.comment, vie: v.mort.duree, mesure: v.mort.pct })) annoncerEffets('conquete');
        if (dMort) aide.cacher(); else if (v.me >= 0 && v.phase === 'jeu') aide.montrer();
        mort.maj(dMort);
        m.etat(v.phase === 'jeu' ? '' : 'attente');
        peindreTop(v);
        m.centre(v.phase === 'ready' ? (v.tele ? '🗺️ Regarde la télé : tu es le personnage avec ton prénom !' : '🗺️ Sors de ta zone, fais une boucle et reviens chez toi pour prendre du terrain !') : null);
        if (v.say && v.say.n !== lastSay) {
          const premier = !lastSay; lastSay = v.say.n;
          if (!premier || v.phase !== 'ready') {
            if (v.say.text === 'Partez !') { if (!parti) { parti = true; m.message('Partez !', 'good'); buzz(60); sfx.go(); } }
            else if (v.say.text) m.message(v.say.text, 'good');
          }
        }
        // Réactions des personnages : événements nouveaux (ceux d'avant l'arrivée de l'écran sont ignorés).
        if (!evVu) evVu = (v.evs || []).reduce((a, e) => Math.max(a, e.n), 0) || 1;
        for (const ev of v.evs || []) {
          if (ev.n <= evVu) continue;
          evVu = ev.n;
          if (ev.k === 'prise') { carte.reagir(ev.e, 'joie'); if (ev.e === v.me && ev.gain >= 25) buzz(motifVibration(0.3)); }
          else if (ev.k === 'perdu') {
            carte.reagir(ev.par, 'joie');
            if (ev.e === v.me) { secouer(carteBox, 0.9); buzz(motifVibration(0.9)); }
            else if (ev.par === v.me) { secouer(carteBox, 0.5); buzz(motifVibration(0.5)); }
          }
        }
        if (v.msg && v.msg.n !== lastMsg) {
          const first = !lastMsg; lastMsg = v.msg.n;
          if (!first || v.phase === 'jeu') { if (!(dMort && v.msg.tone === 'bad')) m.message(v.msg.text, v.msg.tone); if (v.msg.tone === 'good') sfx.ok(); else if (v.msg.tone === 'bad') sfx.bad(); }
        }
      },
      onMessage(msg) {
        if (!msg || !view || msg.gid !== view.gid) return;
        if (g.partieLocale && g.partieLocale()) return; // l'hôte lit sa partie directement
        if (msg.t === 'cq-g') { if (distante.recevoir(msg) === 'sync') demanderCarte(); return; }
        if (msg.t === 'cq-w' && msg.m) {
          if (msg.g && distante.recevoir(msg.g) === 'sync') demanderCarte();
          distante.positions(msg.m, performance.now() / 1000);
          if (view.me >= 0) predire.recevoir({ m: msg.m, k: view.me, a: msg.a, W: view.W, H: view.H }, performance.now() / 1000);
          // Des cases changées n'arrivent pas : on redemande toute la carte.
          if (msg.m.v > distante.version) { if (!retard) retard = performance.now(); else if (performance.now() - retard > 1500) { retard = 0; demanderCarte(); } }
          else retard = 0;
        }
      },
      destroy() {
        detruit = true;
        clearInterval(keep); clearTimeout(sendT); cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        if (figTete) figTete.destroy();
        if (titresUi) titresUi.destroy();
        carte.destroy();
        lent.destroy();
        aide.destroy();
        mort.destroy();
        alerte.destroy();
        m.destroy();
        if (x || y) g.send({ type: 'c', x: 0, y: 0, q: Math.max(q + 1, Date.now()) });
      },
    };
  },

  // ---------- Image de la télé, dessinée par le téléphone de l'hôte et envoyée en vidéo (diffusion.js) ----------
  video(taille) {
    const dessin = creerCarte(document.createElement('div'), { fixe: taille });
    const info = { persos: [], suivre: -1, lite: false };
    let lu = -1e9, gid = '';
    return {
      cv: dessin.cv,
      image: (room, s, dt) => {
        if (!s.world || s.phase === 'end') return false;
        const t = performance.now();
        if (t - lu > 500 || gid !== s.gid) {
          lu = t; gid = s.gid;
          const v = this.view(room, s, TV_PID);
          const lead = leaderDe(v);
          info.persos = [];
          for (const p of v.persos) info.persos[p.k] = { nom: p.nom, perso: p.perso, couleur: p.couleur, bot: p.bot, chef: p.k === lead };
        }
        info.lite = document.documentElement.classList.contains('lite');
        dessin.draw(s.world, info, dt);
        return true;
      },
      destroy: () => dessin.destroy(),
    };
  },

  // ---------- Télé : toute la carte, le classement à droite ----------
  tvMount(root) {
    const carteBox = h('div', { class: 'cq-tv-carte' });
    const big = tvSay();
    const sayBox = h('div', { class: 'foule-say hidden' }, big.el);
    const titre = h('div', { class: 'cq-tv-titre' });
    const liste = h('ol', { class: 'cq-tv-liste' });
    const chrono = h('div', { class: 'cq-tv-chrono' });
    const cote = h('div', { class: 'cq-tv-cote' }, h('h2', null, '🗺️ Paper.io'), titre, liste, chrono);
    const jeu = h('div', { class: 'cq-tv-jeu' }, carteBox, sayBox);
    const finEl = h('div', { class: 'tv-end hidden' });
    const main = h('div', { class: 'tv-fill cq-tv-root' }, h('div', { class: 'cq-tv' }, jeu, cote), finEl);
    root.append(main);
    const carte = creerCarte(carteBox);
    const distante = carteDistante();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => carte.resize()) : null;
    if (ro) ro.observe(carteBox);
    let v = null, raf = 0, last = 0, lastSay = 0, sayT = null, fini = false, gidVu = null, evVu = 0, lastSec = null, deadline = 0, listeCle = '', chronoTxt = '', titresUi = null;
    const info = { persos: [], suivre: -1, lite: false };
    const lignes = new Map();
    let enVideo = false; // le téléphone de l'hôte envoie l'image : la télé ne dessine plus

    const shout = (text, keep = false) => {
      clearTimeout(sayT);
      sayBox.classList.toggle('hidden', !text);
      sayBox.classList.toggle('num', /^\d$/.test(text));
      if (text) big.set(text);
      if (text && !keep) sayT = setTimeout(() => sayBox.classList.add('hidden'), 2600);
    };

    function peindreListe() {
      const tri = v.persos.slice().sort((a, b) => b.pct - a.pct);
      const cle = tri.map((p) => p.k).join(',');
      if (cle !== listeCle) {
        listeCle = cle;
        liste.replaceChildren(...tri.map((p) => {
          let l = lignes.get(p.k);
          if (!l) {
            const barre = h('i');
            const pct = h('b');
            l = { el: h('li', null, h('span', { class: 'cq-tv-nom' }), pct, h('span', { class: 'cq-tv-barre' }, barre)), barre, pct, txt: '' };
            lignes.set(p.k, l);
          }
          return l.el;
        }));
      }
      for (const p of tri) {
        const l = lignes.get(p.k);
        l.el.style.setProperty('--c', couleurHex(p.couleur));
        l.el.classList.toggle('mort', !p.vivant);
        const nom = (p.bot ? '🤖 ' : '') + p.nom;
        if (l.nom !== nom) { l.nom = nom; setText(l.el.firstChild, nom); }
        const t = pctTxt(p.pct);
        if (t !== l.txt) { l.txt = t; setText(l.pct, t); }
        l.barre.style.width = `${Math.min(100, (p.pct / v.but) * 100)}%`;
      }
    }

    const loop = (ts) => {
      raf = requestAnimationFrame(loop);
      const dt = last ? Math.min(0.05, (ts - last) / 1000) : 0.016;
      last = ts;
      if (!v || v.phase === 'end') return;
      if (v.phase === 'ready') {
        const n = Math.ceil(deadline - performance.now() / 1000);
        if (n !== lastSec && n > 0 && n <= 3) { lastSec = n; shout(String(n), true); sfx.tick(); }
      }
      const w = v.world || distante.monde(performance.now() / 1000);
      if (!w || !w.own) return;
      info.lite = document.documentElement.classList.contains('lite');
      if (!enVideo && carteBox.isConnected) carte.draw(w, info, dt);
      if (v.world && v.phase === 'jeu') {
        const t = Math.max(0, w.t - (w.goAt || 0));
        const txt = w.temps ? `⏱️ ${tempsTxt(Math.max(0, w.temps * 60 - t))}` : `⏱️ ${tempsTxt(t)}`;
        if (txt !== chronoTxt) { chronoTxt = txt; setText(chrono, txt); chrono.classList.toggle('low', !!w.temps && w.temps * 60 - t <= 15); }
      }
    };
    raf = requestAnimationFrame(loop);
    carteBox.__conquete = () => ({ distante: distante.etat(), carte: carte.etat() });

    return {
      video: { boite: carteBox, apres: carteBox.lastElementChild, enJeu: () => !!v && v.phase !== 'end', montrer(oui) { enVideo = oui; carteBox.classList.toggle('en-video', oui); } },
      update(room, nv) {
        void room;
        if (nv.gid !== gidVu) { gidVu = nv.gid; distante.vider(); evVu = 0; lastSec = null; }
        const avant = v;
        v = nv;
        info.persos = [];
        const lead = leaderDe(v);
        for (const p of v.persos) info.persos[p.k] = { nom: p.nom, perso: p.perso, couleur: p.couleur, bot: p.bot, chef: p.k === lead };
        main.firstChild.classList.toggle('hidden', v.phase === 'end');
        finEl.classList.toggle('hidden', v.phase !== 'end');
        if (v.phase === 'end') {
          if (!fini) {
            fini = true;
            const l = v.results.map((r) => {
              const p = v.persos.find((x) => x.k === r.k) || {};
              return { name: (p.bot ? '🤖 ' : '') + (p.nom || '?'), score: r.pct, label: pctTxt(r.pct), rank: r.place, perso: p.perso ? { ...p.perso, couleur: p.couleur } : { couleur: p.couleur } };
            });
            if (titresUi) titresUi.destroy();
            titresUi = cartesTitres(v.titres, (ref) => { const p = v.persos.find((x) => x.k === ref); return p ? { nom: p.nom, bot: p.bot, perso: p.perso, couleur: p.couleur } : null; });
            finEl.replaceChildren(h('h1', null, '🗺️ Fin de la conquête !'), h('div', { class: 'tv-end-corps' }, h('div', { class: 'tv-podium' }, podium(l)), titresUi ? titresUi.el : null));
          }
          return;
        }
        fini = false;
        if (v.phase === 'ready' && (!avant || avant.phase !== 'ready' || avant.gid !== v.gid)) deadline = performance.now() / 1000 + v.reste;
        setText(titre, `Le premier à ${v.but} % de la carte gagne` + (v.temps ? ` · ${v.temps} min` : ''));
        if (!v.world) { const t = v.temps ? `⏱️ ${tempsTxt(Math.max(0, v.temps * 60 - v.chrono))}` : `⏱️ ${tempsTxt(v.chrono)}`; if (v.phase === 'jeu' && t !== chronoTxt) { chronoTxt = t; setText(chrono, t); } }
        peindreListe();
        if (v.say && v.say.n !== lastSay) {
          lastSay = v.say.n;
          if (v.say.text) { shout(v.say.text, false); if (v.say.text === 'Partez !') sfx.go(); else if (v.phase === 'fin') sfx.ok(); }
        }
        if (!evVu) evVu = (v.evs || []).reduce((a, e) => Math.max(a, e.n), 0) || 1;
        for (const ev of v.evs || []) {
          if (ev.n <= evVu) continue;
          evVu = ev.n;
          if (ev.k === 'prise') { carte.reagir(ev.e, 'joie'); sfx.pop(); }
          else if (ev.k === 'perdu') { carte.reagir(ev.par, 'joie'); sfx.bad(); secouer(carteBox, 0.25); }
        }
      },
      onMessage(msg) {
        if (!msg || !v || msg.gid !== v.gid || v.world) return;
        if (msg.t === 'cq-g') distante.recevoir(msg);
        else if (msg.t === 'cq-w' && msg.m) { if (msg.g) distante.recevoir(msg.g); distante.positions(msg.m, performance.now() / 1000); }
      },
      destroy() { cancelAnimationFrame(raf); clearTimeout(sayT); if (ro) ro.disconnect(); if (titresUi) titresUi.destroy(); carte.destroy(); },
    };
  },
};

function tempsTxt(s) { s = Math.floor(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }
