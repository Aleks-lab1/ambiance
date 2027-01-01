// Écran télé : la partie en grand sur un ordinateur ou une télé, les téléphones servent de manettes.
// La télé rejoint la partie comme un écran (pas comme un joueur) et ne reçoit que la vue publique
// (Host.viewForTv dans room.js) : jamais le mot secret, le rôle ou la réponse d'un joueur.
// Un jeu peut fournir son propre écran : tv(room, s) chez l'hôte + tvMount(root, g) ici (voir race.js).
// Sinon : écran commun (jeu en cours, « regardez vos téléphones », podium à la fin).
import { h, setText } from '../ui.js';
import { sfx } from '../sfx.js';
import { gameColors } from '../themes.js';
import { vitre, couleursCarte } from '../carte-jeu.js';
import { gameById } from '../games/index.js';
import { onlineGame, jeuLeger, localIdOf, loadGames } from './catalogue.js';
import { tvEnd, reactionTour } from './kit.js';
import { loadCss } from '../css.js';
import { creerPerso, clePerso, chargerPieces } from '../perso.js';
import { creerPlace } from '../perso-place.js';
import { reglerTele, verdict, essaisTele, texteEssais, veilleInutile } from './tele-qualite.js';
import { texteMs } from './ping.js';
import { creerRecepteur } from './diffusion.js';
import { TELE } from '../veille.js';
import { cheminEnClair } from './turn.js';
import { ecranTele, etatVeille, cederLecteur } from '../veille.js';

let diagOuvert = false; // diagnostic affiché : gardé d'une partie à l'autre

/**
 * g : { now(), joinUrl(code), qr(el, url), versHote(m) (télé branchée sur le salon d'un téléphone : message à l'hôte) }.
 * Renvoie { render(room), onDraw(op), onMessage(m), destroy() }.
 */
export function createTvUi(root, g) {
  loadCss('jeux', 'tele'); // déjà chargées par l'ouverture de l'écran Online / TV Mode (js/app.js), sauf dans les tests
  document.body.classList.add('tv-mode');
  ecranTele(true); // la télé ne doit pas se mettre en veille : personne ne touche sa télécommande
  chargerPieces().catch(() => {}); // pièces des personnages : prêtes avant l'arrivée des joueurs
  const title = h('div', { class: 'tv-title' });
  const code = h('div', { class: 'tv-code' });
  const qr = h('div', { class: 'tv-qr', 'aria-hidden': 'true' });
  const fs = h('button', { class: 'icon-btn tv-fs', 'aria-label': 'Plein écran', title: 'Plein écran', onclick: toggleFullscreen }, '⛶');
  const quit = h('button', { class: 'icon-btn tv-fs', 'aria-label': g.host ? 'Fermer la télé' : 'Quitter l\'écran télé', title: 'Quitter', onclick: () => g.leave && g.leave() }, '✕');
  const sideTitle = h('div', { class: 'section-title' });
  const board = h('div', { class: 'tv-board' });
  const stage = h('div', { class: 'tv-stage' });
  const tv = h('div', { class: 'tv' },
    h('header', { class: 'tv-head' },
      h('div', { class: 'logo' }, 'Ambiance'), title,
      h('div', { class: 'tv-join' }, h('div', { class: 'tv-join-txt' }, h('span', null, 'Pour jouer'), code), qr), fs, quit),
    h('div', { class: 'tv-main' }, stage, h('aside', { class: 'tv-side' }, sideTitle, board)));
  root.replaceChildren(tv);

  let room = null;
  let qrFor = null;
  let mode = null;      // 'lobby' | 'generic' | 'special'
  let gameView = null;  // écran spécial monté (tvMount)
  let gameType = null;
  let lobby = null;
  let generic = null;
  const shownScore = {}; // dernier score affiché, pour animer les points gagnés
  const shownOups = {};  // dernier compteur d'erreurs vu (players[].oups) : le personnage fait la tête quand il monte
  let attente = null, detruit = false; // jeux pas encore chargés : messages de la partie gardés
  const pending = [];    // traits de dessin reçus avant le montage de l'écran
  const tetes = new Map(); // pid → { couleur, el, perso } : petite tête du personnage dans le classement

  const nameOf = (pid) => (room && ((o) => (o == null ? void 0 : o.name))(room.players.find((p) => p.pid === pid))) || '?';
  const tvCtx = { now: () => g.now(), nameOf, get room() { return room; }, tv: true };

  // ---------- Netteté et fluidité des jeux en temps réel (js/online/tele-qualite.js), et diagnostic ----------
  let reglage = null, diagT = 0;
  // Télé branchée sur le salon d'un téléphone : c'est lui qui dessine le jeu et envoie l'image en vidéo (js/online/diffusion.js).
  // Demandée tout de suite par une télé reconnue, sinon seulement si cet écran peine (un ordinateur dessine mieux lui-même).
  let recepteur = null, videoT = 0, dernierFlux = 0;
  function demarrerVideo() {
    const z = gameView && gameView.video;
    if (recepteur || !z || !g.versHote) return;
    recepteur = creerRecepteur({
      envoyer: g.versHote, boite: z.boite, apres: z.apres, surVideo: z.montrer, surLecteur: (oui) => cederLecteur(oui || veilleInutile()),
      lien: () => { const c = g.connHote ? g.connHote() : null; return c && !c.relay ? c.peerConnection || null : null; },
      enJeu: () => z.enJeu() && performance.now() - dernierFlux < 1500, // rien ne bouge chez l'hôte (appli quittée) : pas la faute de la vidéo
    });
    let lentes = 0;
    const regarder = () => {
      if (!recepteur || recepteur.voulu || !reglage) return;
      const ips = reglage.etat().ips;
      lentes = z.enJeu() && ips && ips < 40 && !navigator.webdriver ? lentes + 1 : 0;
      if (TELE.test(navigator.userAgent) || window.__diffusionEssai || lentes >= 4) recepteur.vouloir();
    };
    let rame = 0;
    const essayer = () => { // le téléphone n'envoie rien et ça rame : la télé cherche ce qui la ralentit (une fois)
      const e = recepteur && recepteur.etat(), zone = z, r = recepteur;
      rame = e && z.enJeu() && reglage && reglage.etat().ips < 32 && e.etape === 'repos' && e.essais >= 2 ? rame + 1 : 0;
      if (rame < 2) return;
      rame = -1e9;
      essaisTele({
        continuer: () => recepteur === r && z.enJeu() && r.etat().etape === 'repos',
        figer: (oui) => { if (recepteur !== r || r.etat().video) return; z.montrer(oui); if (oui) { z.boite.classList.remove('en-video'); z.apres.style.visibility = ''; } },
        ceder: cederLecteur, verrou: () => etatVeille().verrou, basculer: zone.basculer,
      }).catch((err) => console.error(err));
    };
    regarder();
    videoT = setInterval(() => { regarder(); essayer(); }, 1000);
    tv.__video = () => (recepteur ? recepteur.etat() : null); // tests
  }
  function arreterVideo() { clearInterval(videoT); if (recepteur) { recepteur.destroy(); recepteur = null; } }
  let chemin = '', cheminT = 0;
  const machine = ((ua) => { const c = /Chrome\/(\d+)/.exec(ua), f = /Firefox\/(\d+)/.exec(ua); return `${c ? 'Chrome ' + c[1] : f ? 'Firefox ' + f[1] : 'navigateur inconnu'}${/Web0S|webOS/i.test(ua) ? ', LG' : /Tizen/i.test(ua) ? ', Samsung' : /Android/i.test(ua) ? ', Android' : ''}, ${navigator.hardwareConcurrency || '?'} cœurs`; })(navigator.userAgent);
  const diagLignes = {};
  const diag = h('div', { class: 'tv-diag', role: 'status' });
  const diagBtn = h('button', { class: 'icon-btn tv-fs', 'aria-label': 'Diagnostic de l\'image', title: 'Diagnostic de l\'image (D)', 'aria-pressed': 'false', onclick: () => montrerDiag(!diagOuvert) }, '📊');
  diagBtn.hidden = true;
  tv.querySelector('.tv-head').insertBefore(diagBtn, fs);
  function ligneDiag(cle, texte) {
    const e = diagLignes[cle] || (diagLignes[cle] = h('div', { class: 'tv-diag-' + cle }));
    if (e.textContent !== texte) e.textContent = texte;
    e.hidden = !texte;
    return e;
  }
  function peindreDiag() {
    if (!reglage) return;
    const e = reglage.etat(), eveil = etatVeille(), tel = g.liaisons ? g.liaisons() : null;
    const vd = recepteur && recepteur.voulu ? recepteur.etat() : null, film = !!(vd && vd.video);
    if (g.connHote && performance.now() - cheminT > 3000) { cheminT = performance.now(); cheminEnClair(g.connHote()).then((c) => { chemin = c; }).catch(() => {}); }
    const els = [
      ligneDiag('mot', film ? (!vd.ips ? 'Mesure en cours…' : vd.ips >= 20 ? 'Tout va bien.' : 'L\'image du téléphone arrive mal.') : verdict(e.ips, tel || [])),
      ligneDiag('ips', `${(film ? vd.ips : e.ips) || '…'} images par seconde`),
      ligneDiag('film', !vd ? '' : film ? `Le téléphone dessine le jeu et l'envoie ${vd.mode === 'images' ? 'image par image' : 'en vidéo'}` : `Image du téléphone : ${vd.suivi}`),
      ligneDiag('net', film ? `Image ${vd.largeur} × ${vd.hauteur}` : `Image ${e.largeur} × ${e.hauteur}, effets ${e.effets ? 'complets' : 'réduits'}`),
      ligneDiag('ecran', `Écran annoncé : ${e.ecran} (×${Math.round(e.dpr * 100) / 100})`),
      ligneDiag('essais', film ? '' : texteEssais()),
      ligneDiag('machine', `Télé : ${machine}`),
      ligneDiag('veille', `Anti-veille : vidéo ${eveil.video ? 'en marche' : 'arrêtée'}, verrou ${eveil.verrou ? 'actif' : 'absent'}`),
      ligneDiag('tel', tel ? tel.map((p) => `${p.nom} : ${p.mode}${p.ms ? ' · ' + texteMs(p.ms) : ''}`).join('\n') : `Un téléphone fait tourner la partie${g.modeHote && g.modeHote() ? ` (liaison : ${chemin || g.modeHote()})` : ''}`),
    ];
    if (!diag.childElementCount) diag.append(...els);
  }
  function montrerDiag(oui) {
    diagOuvert = oui;
    diagBtn.setAttribute('aria-pressed', String(oui));
    clearInterval(diagT);
    if (oui && reglage) { peindreDiag(); tv.append(diag); diagT = setInterval(peindreDiag, 1000); } else diag.remove();
  }
  function demarrerReglage() {
    if (reglage) return;
    reglage = reglerTele();
    diagBtn.hidden = false;
    montrerDiag(diagOuvert);
  }
  function arreterReglage() {
    if (!reglage) return;
    reglage.destroy(); reglage = null;
    clearInterval(diagT); diag.remove(); diagBtn.hidden = true;
  }
  const surTouche = (e) => { if (reglage && e.code === 'KeyD' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) montrerDiag(!diagOuvert); };
  document.addEventListener('keydown', surTouche);

  function setMode(m, type = null) {
    if (mode === m && gameType === type) return false;
    arreterVideo();
    if (gameView && gameView.destroy) { try { gameView.destroy(); } catch (e) { console.error(e); } }
    gameView = null; lobby = null; generic = null;
    arreterReglage();
    mode = m; gameType = type;
    stage.replaceChildren();
    stage.className = 'tv-stage tv-' + m;
    tv.classList.toggle('salon', m === 'lobby'); // le salon : couleurs de l'accueil, la pièce prend tout l'écran
    tv.classList.toggle('neuf', m === 'special' && !!(onlineGame(type) || {}).neuf); // jeu refait au style de l'accueil (module.neuf)
    tv.classList.toggle('sans-score', m === 'special' && !!(onlineGame(type) || {}).sansScore);
    return true;
  }

  // ---------- Salon ----------
  // La pièce où se promènent les personnages (js/perso-place.js : mêmes endroits au même moment que sur les téléphones)
  // prend tout l'écran ; le code et le QR code y sont suspendus au plafond, le jeu que chacun demande est au-dessus de sa
  // tête ; en bas, le prochain jeu et les votes. Tout est gardé d'une mise à jour à l'autre.
  const carteDe = (gm) => gameById(localIdOf(gm.id)) || { id: gm.id, emoji: gm.emoji, colors: gm.colors || ['#7c5cff', '#ff4d8d'] };
  const imageDe = (gm) => { const m = carteDe(gm), v = h('span', { class: 'nv-vit', style: couleursCarte(m) }, vitre(m)); v.firstChild.loading = 'eager'; return v; };
  function renderLobby() {
    if (setMode('lobby') || !lobby) {
      const bigQr = h('div', { class: 'tv-bigqr' });
      g.qr(bigQr, g.joinUrl(room.code));
      const bande = creerPlace({ classe: 'tv-bubbles', classeCase: 'tv-bubble', now: g.now });
      lobby = { bande, next: h('div', { class: 'tv-next' }), nextCle: null, votes: h('div', { class: 'tv-votes' }), lignes: new Map() };
      stage.append(
        h('div', { class: 'tv-piece' }, bande.el,
          h('div', { class: 'tv-enseigne' }, bigQr,
            h('div', { class: 'tv-ens-txt' },
              h('p', null, 'Scannez pour jouer'),
              h('div', { class: 'tv-bigcode room-code' }, [...room.code].map((l) => h('span', null, l))),
              h('p', null, 'ou tapez ce code sur ', h('b', null, shortUrl()))))),
        h('div', { class: 'tv-bas' }, lobby.next, lobby.votes));
    }
    tv.dataset.m = room.tvHost ? 'tv' : 'online';
    const pl = room.players;
    const votes = room.votes || {};
    lobby.bande.maj({ balade: room.balade, sauts: room.sauts, joueurs: pl.map((p) => {
      const chefLa = p.pid === room.host;
      const demande = p.on && jeuLeger(chefLa ? room.pick || votes[p.pid] : votes[p.pid]);
      return {
        pid: p.pid, perso: p.perso, off: !p.on,
        cle: p.name + '|' + chefLa,
        libelle: () => [h('span', { class: 'pb-txt' }, (chefLa ? '👑 ' : '') + p.name)],
        bulle: demande ? { cle: demande.id, el: () => h('div', { class: 'pl-bulle-in' }, imageDe(demande)) } : null,
      };
    }) });
    stage.classList.toggle('peuple', pl.length > 0); // l'enseigne laisse de la place dès qu'il y a du monde
    const next = room.pick && jeuLeger(room.pick);
    const chef = pl.find((p) => p.pid === room.host);
    const cle = next ? 'jeu:' + next.id : 'chef:' + (chef ? chef.name : '');
    if (cle !== lobby.nextCle) {
      lobby.nextCle = cle;
      const texte = (petit, grand, sous) => h('span', { class: 'tv-next-txt' }, petit ? h('small', null, petit) : null, h('b', null, grand), sous ? h('small', null, sous) : null);
      lobby.next.replaceChildren(...(next ? [imageDe(next), texte('Prochain jeu', next.name, next.short)]
        : [chef ? texte(null, `👑 ${chef.name} choisit le jeu`, 'Les autres votent sur leur téléphone') : texte(null, 'La pièce attend ses joueurs', 'Le premier joueur arrivé sera le chef : il choisira les jeux.')]));
    }
    // Votes des joueurs, du jeu le plus demandé au moins demandé (les cartes gardent leur élément, le nombre saute).
    const counts = {};
    for (const [pid, gid] of Object.entries(votes)) if (jeuLeger(gid) && pl.some((p) => p.pid === pid && p.on)) counts[gid] = (counts[gid] || 0) + 1;
    const ranked = Object.entries(counts).sort((x, y) => y[1] - x[1]).slice(0, 4);
    for (const gid of lobby.lignes.keys()) if (!ranked.some(([id]) => id === gid)) lobby.lignes.delete(gid);
    const cartes = ranked.map(([gid, n]) => {
      let l = lobby.lignes.get(gid);
      if (!l) {
        const gm = jeuLeger(gid), nb = h('b', { class: 'nb' });
        l = { n: 0, nb, el: h('div', { class: 'tv-vote' }, imageDe(gm), nb, h('span', { class: 'nm' }, gm.name)) };
        lobby.lignes.set(gid, l);
      }
      if (l.n !== n) { l.n = n; l.nb.replaceWith(l.nb = h('b', { class: 'nb', 'aria-label': `${n} vote${n > 1 ? 's' : ''}` }, String(n))); }
      return l.el;
    });
    if (cartes.length !== lobby.votes.children.length || cartes.some((e, i) => lobby.votes.children[i] !== e)) lobby.votes.replaceChildren(...cartes);
  }

  // ---------- Écran commun (jeux sans écran télé spécial) ----------
  function renderGeneric(mod, v) {
    setMode('generic', mod.id);
    if (!generic) { generic = h('div', { class: 'tv-generic' }); stage.append(generic); generic.dataset.k = ''; }
    const ended = !!(v && v.ended);
    const k = mod.id + ':' + ended;
    if (generic.dataset.k === k) return;
    generic.dataset.k = k;
    if (ended) { generic.replaceChildren(...tvEnd(room)); return; }
    generic.replaceChildren(
      h('div', { class: 'tv-hero' }, mod.emoji),
      h('h1', null, mod.name),
      h('p', { class: 'tv-sub' }, mod.short || ''),
      h('p', { class: 'tv-phones' }, '📱 À vous de jouer sur vos téléphones !'));
  }

  // ---------- Classement (à droite) ----------
  function renderBoard() {
    const inGame = !!room.game;
    setText(sideTitle, inGame ? '🏆 Classement' : `👥 ${room.players.length} joueur${room.players.length > 1 ? 's' : ''}`);
    const list = room.players.slice().sort((a, b) => (inGame ? b.score - a.score : 0));
    const reactions = [];
    board.replaceChildren(...list.map((p, i) => {
      const before = shownScore[p.pid];
      const gain = inGame && before != null && p.score > before ? p.score - before : 0;
      shownScore[p.pid] = p.score;
      const o = p.oups || 0, avant = shownOups[p.pid];
      shownOups[p.pid] = o;
      if (gain) reactions.push([p.pid, 'joie']);
      else if (inGame && avant != null && o > avant) reactions.push([p.pid, 'oups']);
      return h('div', { class: 'tv-row' + (p.on ? '' : ' off') },
        h('span', { class: 'rk' }, inGame ? String(i + 1) : (p.pid === room.host ? '👑' : '•')),
        tete(p),
        h('span', { class: 'nm' }, p.name),
        inGame ? h('span', { class: 'sc' }, String(p.score)) : null,
        gain ? h('span', { class: 'gain' }, '+' + gain) : null);
    }));
    // Têtes des joueurs partis : oubliées (un joueur qui revient aura une tête neuve).
    for (const pid of tetes.keys()) if (!room.players.some((p) => p.pid === pid)) { tetes.get(pid).perso.destroy(); tetes.delete(pid); }
    // Réactions (après la mise en place : les têtes sont dans la page) : saute de joie quand il marque, fait la tête
    // quand il se trompe, dort quand il est déconnecté. Le personnage de « à qui le tour » réagit avec lui.
    for (const p of room.players) {
      const t = tetes.get(p.pid);
      if (t.dort !== !p.on) { t.dort = !p.on; t.perso.dormir(!p.on); reactionTour(p.pid, p.on ? 'reveil' : 'dort'); }
    }
    for (const [pid, k] of reactions) {
      const t = tetes.get(pid);
      if (k === 'joie') t.perso.sauter(); else t.perso.triste();
      reactionTour(pid, k);
    }
  }

  // Petite tête du personnage d'un joueur (gardée : rhabillée si sa couleur ou ses pièces changent). Immobile au repos :
  // elle ne bouge que pour réagir (mode repos de creerPerso), rien en mode allégé.
  function tete(p) {
    const habit = clePerso(p.perso);
    let t = tetes.get(p.pid);
    if (!t) {
      const lite = document.documentElement.classList.contains('lite');
      const perso = creerPerso({ perso: p.perso, tete: true, saut: false, toucher: false, vivant: !lite, repos: true });
      t = { habit, perso, dort: false, el: h('span', { class: 'tv-tete', 'aria-hidden': 'true' }, perso.el) };
      tetes.set(p.pid, t);
    } else if (t.habit !== habit) { t.habit = habit; t.perso.habiller(p.perso); }
    return t.el;
  }

  function shortUrl() { return (location.host + location.pathname).replace(/\/(index\.html)?$/, ''); }

  return {
    render(r) {
      room = r;
      code.textContent = r.code;
      if (qrFor !== r.code) { qrFor = r.code; g.qr(qr, g.joinUrl(r.code)); }
      if (!r.tv) {
        // Hôte avec une ancienne version de l'appli : il nous prend pour un joueur.
        setMode('old');
        stage.replaceChildren(h('div', { class: 'tv-generic' }, h('div', { class: 'tv-hero' }, '📺'), h('h1', null, 'Mettez à jour l\'appli de l\'hôte'),
          h('p', { class: 'tv-sub' }, 'Son téléphone a une ancienne version d\'Ambiance, sans écran télé. Il suffit de rouvrir l\'appli.')));
        return;
      }
      const mod = r.game && onlineGame(r.game.type);
      if (r.game && !mod && !attente) {
        // Partie lancée avant que les jeux soient chargés : on garde l'écran en place, et ce qui arrive pour le jeu.
        attente = [];
        loadGames().then(() => { const file = attente || []; attente = null; if (detruit || !room || !room.game) return; this.render(room); for (const m of file) this.onMessage(m); }, () => { attente = null; });
      }
      if (attente && r.game && !mod && mode) return;
      title.replaceChildren(...(mod ? [h('span', null, mod.emoji), ' ', mod.name] : r.players.length ? [`👥 ${r.players.length} joueur${r.players.length > 1 ? 's' : ''}`] : []), !mod && r.silent ? h('span', { class: 'tv-muet' }, '🔕 Sans parler') : '');
      if (!r.game || !mod) renderLobby();
      else if (r.game.special && mod.tvMount) {
        if (setMode('special', mod.id) || !gameView) {
          tv.dataset.m = r.tvHost ? 'tv' : 'online';
          const [c1, c2] = gameColors(mod.id, mod.colors || ['#ff4d8d', '#7c5cff']);
          stage.style.setProperty('--g1', c1); stage.style.setProperty('--g2', c2);
          if (mod.frame) demarrerReglage(); // avant le montage : les dessins lisent leur résolution tout de suite
          gameView = mod.tvMount(stage, tvCtx);
          sfx.go();
          while (pending.length && gameView.onDraw) gameView.onDraw(pending.shift());
          pending.length = 0;
        }
        gameView.update(r, r.game.v);
        demarrerVideo();
      } else renderGeneric(mod, r.game.v);
      renderBoard();
    },
    onDraw(op) {
      if (gameView && gameView.onDraw) gameView.onDraw(op);
      else if (pending.length < 500) pending.push(op);
    },
    /** Message propre au jeu (ex. le flux d'un jeu en temps réel quand la télé n'est pas l'hôte). */
    onMessage(m) {
      if (m && m.t === 'ecran') { if (recepteur) recepteur.message(m); return; }
      dernierFlux = performance.now();
      if (attente) { if (attente.length < 400) attente.push(m); return; }
      if (gameView && gameView.onMessage) gameView.onMessage(m);
    },
    destroy() {
      detruit = true;
      setMode(null);
      document.removeEventListener('keydown', surTouche);
      document.body.classList.remove('tv-mode');
      ecranTele(false);
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    },
  };
}

function toggleFullscreen() {
  try {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  } catch { /* pas de plein écran (iPhone…) */ }
}
