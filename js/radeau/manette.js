// Jeu du radeau : la page manette du téléphone (#/manette?salle=CODE, SPEC.md §45). Le téléphone n'est qu'une manette :
// un joystick (gauche / droite = glisser autour du radeau) et un gros bouton « Péter » (maintenu = pet continu). Il
// n'envoie que ses commandes ; la télé fait tourner tout le jeu (physique, 3D, sons). Aucun son ici.
// Écrans : code de la salle (s'il n'est pas dans l'adresse) → connexion → choix de l'animal (parmi les libres) et nom
// facultatif → manette pendant la partie. Première connexion : « Connexion à la télé… » pendant config.manettes.connexion
// s au plus, puis écran d'échec avec la cause (code introuvable, télé qui ne répond pas, réseau trop restrictif, pas
// d'internet), un conseil, « Réessayer » et « Nouvelle connexion » (efface l'identité gardée). « Liaison perdue » SEULEMENT
// après une vraie liaison (la télé nous a accueillis) : reconnexion toute seule, avec la même identité (même place pendant
// config.manettes.retour s). Petit diagnostic toujours visible en bas (SPEC.md §46). Le bouton « Péter » prend la couleur
// de la jauge (couleurJauge : le calcul des fesses).
import { h, setText, keepAwake, confirmBox } from '../ui.js';
import { buzz } from '../sfx.js';
import { get, set } from '../store.js';
import { CONFIG } from './config.js';
import { rejoindre, lireCode } from './transport.js';
import { VERSION, nettoyerNom, couleurJauge, lireMessage, nouvelleIdentite, identiteValide, lignesDiag } from './manettes.js';

const M = CONFIG.manettes, H = CONFIG.personnages.hippos, C = CONFIG.couleurs.manette;
const CLE_ID = 'radeau:manette:id';

/** Identité du téléphone (tirée au hasard, rien de personnel) : gardée dans l'onglet, pour retrouver sa place après une coupure ou un rechargement. */
function identite() {
  let id = null;
  try { id = sessionStorage.getItem(CLE_ID); } catch { /* */ }
  if (!identiteValide(id)) { id = nouvelleIdentite(); try { sessionStorage.setItem(CLE_ID, id); } catch { /* */ } }
  return id;
}

export function start(ctx) {
  const debug = !!(ctx.opts && ctx.opts.debug);
  let moi = identite();
  let code = lireCode(CONFIG, ctx.opts && ctx.opts.salle), lien = null, fini = false, ecran = '', etat = 'attente';
  let a = -1, nom = nettoyerNom(get('radeau:nom', ''), M.nomMax), libres = [], k = 0, bloque = false, rtt = null;
  let derniereNouvelle = 0, essaiDepuis = 0, minuteurEssai = 0, essaiN = 0, enCours = false;
  // etabli : une vraie liaison existe ou a existé (la télé nous a accueillis) depuis la dernière connexion demandée.
  // Seulement alors, une coupure affiche « Liaison perdue » ; avant, un échec dit sa cause (ecranEchec).
  let etabli = false, minuteurAccueil = 0, derniereErreur = '', diag = null;

  // ---------- La page : plein écran, sans zoom ni défilement ----------
  const root = h('div', { class: 'mnt', style: { '--mnt-fond': C.fond, '--mnt-texte': C.texte, '--mnt-panneau': C.panneau, '--mnt-zone': C.zone, '--mnt-stick': C.stick, '--mnt-accent': C.accent } });
  document.documentElement.classList.add('mnt-page');
  ctx.root.classList.add('mnt-screen');
  ctx.root.append(root);
  const sansGeste = (e) => e.preventDefault();
  for (const t of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu']) root.addEventListener(t, sansGeste);

  const quitter = h('button', { class: 'mnt-quitter', 'aria-label': 'Quitter la manette', onclick: async () => {
    if (ecran === 'jeu' && !(await confirmBox('Quitter la manette ? Ton hippo restera sur le radeau sans pilote.', { ok: 'Quitter', cancel: 'Rester' }))) return;
    partir(true); ctx.exit();
  } }, '✕');
  const corps = h('div', { class: 'mnt-corps' });
  const rttEl = h('span', { class: 'mnt-rtt', hidden: !debug });
  const diagEl = h('div', { class: 'mnt-diag', 'aria-hidden': 'true' }); // diagnostic de la liaison, toujours visible (petit)
  root.append(corps, quitter, rttEl, diagEl);
  let diagVu = '';
  function majDiag(d) {
    if (d !== undefined) diag = d;
    const lignes = lignesDiag(diag, { code });
    const t = lignes.join('\n');
    if (t !== diagVu) { diagVu = t; diagEl.replaceChildren(...lignes.map((x) => h('div', null, x))); }
  }

  function montrer(nomEcran, ...enfants) { ecran = nomEcran; root.dataset.ecran = nomEcran; delete root.dataset.cause; corps.replaceChildren(...enfants); }
  const titre = (t) => h('h1', { class: 'mnt-titre' }, t);
  const texte = (t) => h('p', { class: 'mnt-texte' }, t);
  const bouton = (t, f, cls = '') => h('button', { class: 'mnt-bouton ' + cls, onclick: f }, t);

  // ---------- Code de la salle ----------
  function ecranCode(erreur = '') {
    arreterEssais(); clearTimeout(minuteurAccueil); essaiN++; enCours = false; etabli = false; // une tentative encore en route est oubliée
    const champ = h('input', { class: 'mnt-code', type: 'text', inputmode: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
      maxlength: String(M.longueurCode), 'aria-label': 'Code de la salle', placeholder: '····', value: code || '' });
    const err = h('p', { class: 'mnt-erreur', role: 'alert' }, erreur);
    const go = () => {
      const c = lireCode(CONFIG, champ.value);
      if (!c) { setText(err, `Le code a ${M.longueurCode} lettres (celles affichées sur la télé).`); champ.focus(); return; }
      code = c; connecter();
    };
    champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    montrer('code', titre('Manette du radeau'), texte('Tape le code affiché sur la télé :'),
      h('div', { class: 'mnt-ligne' }, champ, bouton('Rejoindre', go, 'mnt-principal')), err);
    setTimeout(() => champ.focus(), 50);
  }

  // ---------- Connexion (et reconnexion avec la même identité) ----------
  // Une tentative = rejoindre() (≤ M.connexion s, transport.js) puis l'accueil de la télé (bienvenue), dans le même délai.
  function connecter(reprise = false) {
    if (fini) return;
    clearTimeout(minuteurAccueil);
    if (!reprise) {
      arreterEssais(); etabli = false;
      montrer('connexion', titre('Connexion à la télé…'), texte(`Salle ${code}`), bouton('Nouvelle connexion', nouvelleConnexion, 'mnt-petit'));
    }
    const n = ++essaiN, t0 = performance.now();
    let ouvert = null;
    enCours = true;
    majDiag(null);
    rejoindre(CONFIG, code, {
      surDiag: (d) => { if (n === essaiN) majDiag(d); },
      surMessage: (t) => { if (ouvert && ouvert === lien) recevoir(t); },
      surFermeture: () => {
        if (!ouvert || lien !== ouvert) return;
        lien = null;
        if (etabli) perdu(); else rate(n, { type: 'injoignable' }); // fermée avant l'accueil de la télé
      },
    }).then((l) => {
      if (n === essaiN) enCours = false;
      if (fini || n !== essaiN) { l.fermer(); return; }
      ouvert = l; lien = l; derniereNouvelle = performance.now();
      envoyer({ t: 'salut', v: VERSION, id: moi, nom, a: a >= 0 ? a : 0 });
      // La télé doit nous accueillir (bienvenue) dans ce qui reste du délai.
      minuteurAccueil = setTimeout(() => {
        if (fini || n !== essaiN || lien !== l || accueilli === n) return;
        lien = null; l.fermer();
        rate(n, { type: 'injoignable' });
      }, Math.max(1500, M.connexion * 1000 - (performance.now() - t0)));
    }).catch((e) => {
      if (n === essaiN) enCours = false;
      if (fini || n !== essaiN) return;
      rate(n, e);
    });
  }
  let accueilli = 0; // numéro de la tentative que la télé a accueillie
  /** Tentative ratée : pendant la reconnexion, la boucle réessaie ; sinon, écran d'échec avec la cause. */
  function rate(n, e) {
    if (fini || n !== essaiN) return;
    const type = (e && e.type) || 'echec';
    derniereErreur = type;
    if (type === 'introuvable') { arreterEssais(); ecranEchec(type); return; } // salle fermée ou code faux : inutile d'insister
    if (etabli) { perdu(); return; }   // vraie liaison perdue : la boucle de reconnexion continue
    ecranEchec(type);
  }
  // Ce qui bloque, en clair, et quoi faire.
  const ECHECS = {
    introuvable: () => ['Code introuvable', `Aucune télé n'a ouvert la salle ${code}.`,
      'Vérifie le code affiché sur la télé, ou scanne à nouveau le QR code. La salle reste ouverte tant que la télé affiche l\'écran « Jouer avec des téléphones ».'],
    serveur: () => ['Pas d\'accès à internet', 'Le serveur de connexion ne répond pas.',
      'Vérifie que le téléphone a internet (Wi-Fi ou 4G), puis réessaie.'],
    injoignable: () => ['La télé ne répond pas', `La salle ${code} n'a pas répondu à temps.`,
      'Vérifie que la télé affiche toujours l\'écran « Jouer avec des téléphones » avec ce code (et n\'est pas en veille). Sinon, rouvre la salle sur la télé et scanne le nouveau QR code.'],
    reseau: () => ['Réseau trop restrictif', 'La télé a été trouvée, mais aucun chemin réseau ne passe entre le téléphone et la télé.',
      'Essaie un autre réseau : le même Wi-Fi que la télé (pas un Wi-Fi « invité »), ou la 4G. Les Wi-Fi d\'invités, d\'hôtels ou d\'entreprises bloquent souvent ces connexions.'],
    echec: () => ['Connexion impossible', 'La liaison avec la télé n\'a pas pu s\'ouvrir.', 'Réessaie dans un instant.'],
  };
  function ecranEchec(type, titreForce = '') {
    arreterEssais(); clearTimeout(minuteurAccueil); relacherTout();
    const [t, cause, conseil] = (ECHECS[type] || ECHECS.echec)();
    montrer('echec', titre(titreForce || t), texte(cause), h('p', { class: 'mnt-texte mnt-conseil' }, conseil),
      h('div', { class: 'mnt-ligne' }, bouton('Réessayer', () => connecter(), 'mnt-principal'), bouton('Nouvelle connexion', nouvelleConnexion), bouton('Changer de code', () => ecranCode())));
    root.dataset.cause = type;
  }
  /** « Nouvelle connexion » : oublie l'identité gardée dans cet onglet (et l'animal), puis se connecte comme la première fois. */
  function nouvelleConnexion() {
    partir(true);
    try { sessionStorage.removeItem(CLE_ID); } catch { /* */ }
    moi = identite(); a = -1; libres = [];
    connecter();
  }
  /** Vraie liaison perdue : on réessaie tout seul, régulièrement, avec la même identité. */
  function perdu() {
    if (fini) return;
    relacherTout();
    if (!essaiDepuis) essaiDepuis = performance.now();
    const restant = M.reessai.pendant - (performance.now() - essaiDepuis) / 1000;
    if (restant <= 0) { ecranEchec(derniereErreur || 'injoignable', 'Pas de liaison avec la télé'); return; }
    if (ecran !== 'reconnexion') {
      montrer('reconnexion', titre('Liaison perdue'), texte('Reconnexion à la télé…'), texte(`Ta place est gardée ${M.retour} s.`),
        bouton('Nouvelle connexion', nouvelleConnexion, 'mnt-petit'));
    }
    clearTimeout(minuteurEssai);
    minuteurEssai = setTimeout(() => { if (!lien && !fini) { if (!enCours) connecter(true); perdu(); } }, M.reessai.tous * 1000); // une tentative à la fois
  }
  function arreterEssais() { clearTimeout(minuteurEssai); essaiDepuis = 0; }
  function envoyer(m) { if (lien) lien.envoyer(JSON.stringify(m)); }
  function partir(prevenir) {
    arreterEssais();
    if (lien) { if (prevenir) envoyer({ t: 'quitte' }); const l = lien; lien = null; setTimeout(() => l.fermer(), 100); }
  }

  function recevoir(texteRecu) {
    const m = lireMessage(texteRecu, 2000);
    if (!m) return;
    derniereNouvelle = performance.now();
    if (m.t === 'bienvenue') {
      arreterEssais(); clearTimeout(minuteurAccueil);
      etabli = true; accueilli = essaiN; derniereErreur = '';
      a = m.a; libres = Array.isArray(m.libres) ? m.libres : []; if (typeof m.nom === 'string') nom = m.nom;
      montrerEtat(m.etat);
    } else if (m.t === 'libres') { libres = Array.isArray(m.libres) ? m.libres : []; majChoix(); }
    else if (m.t === 'choix') { a = m.a; if (typeof m.nom === 'string') nom = m.nom; majChoix(); majManette(); }
    else if (m.t === 'etat') { if (Number.isInteger(m.a)) a = m.a; montrerEtat(m.e); }
    else if (m.t === 'j') { k = Math.max(0, Math.min(1, Number(m.k) || 0)); bloque = m.b === 1; majBouton(); }
    else if (m.t === 'ping') { envoyer({ t: 'pong', n: m.n }); rtt = m.r; if (debug) setText(rttEl, rtt == null ? '… ms' : `${rtt} ms`); }
    else if (m.t === 'refus') {
      partir(false); clearTimeout(minuteurAccueil);
      if (m.raison === 'version') montrer('refus', titre('Page à mettre à jour'), texte('La télé a une autre version du jeu. Recharge cette page.'), bouton('Recharger', () => location.reload(), 'mnt-principal'));
      else montrer('refus', titre('La salle est pleine'), texte(`Il y a déjà ${M.max} joueurs.`), bouton('Réessayer', () => connecter(), 'mnt-principal'));
    } else if (m.t === 'adieu') {
      partir(false); etabli = false;
      montrer('ferme', titre('La télé a fermé la salle'), texte('Merci d\'avoir joué !'), bouton('Rejoindre une autre salle', () => ecranCode(), 'mnt-principal'));
    }
  }
  function montrerEtat(e) {
    etat = e;
    if (e === 'jeu') ecranManette();
    else if (e === 'spectateur') { relacherTout(); montrer('spectateur', titre('Partie en cours'), texte('Tu joueras à la prochaine partie.'), carteMoi()); }
    else ecranChoix();
  }

  // ---------- Choix de l'animal et du nom (salle d'attente) ----------
  let boutonsAnimal = [], champNom = null, minuteurNom = 0;
  const carteMoi = () => h('div', { class: 'mnt-moi', style: { '--mnt-hippo': a >= 0 ? H[a].corps : C.accent } }, h('i'), h('b', null, a >= 0 ? `Hippo ${H[a].libelle.toLowerCase()}` : ''), nom ? h('span', null, nom) : null);
  function ecranChoix() {
    relacherTout();
    boutonsAnimal = H.map((hp, i) => h('button', { class: 'mnt-animal', style: { '--mnt-hippo': hp.corps }, onclick: () => { if (i !== a && libres.includes(i)) envoyer({ t: 'choix', a: i }); } },
      h('i'), h('b', null, hp.libelle), h('span', { class: 'mnt-pris' }, 'pris')));
    champNom = h('input', { class: 'mnt-nom', type: 'text', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done',
      maxlength: String(M.nomMax), placeholder: 'Ton nom (facultatif)', 'aria-label': 'Ton nom (facultatif)', value: nom });
    const envoyerNom = () => {
      clearTimeout(minuteurNom);
      const n = nettoyerNom(champNom.value, M.nomMax);
      set('radeau:nom', n); // proposé la prochaine fois (dans ce téléphone seulement)
      if (n !== nom) { nom = n; envoyer({ t: 'choix', nom: n }); }
    };
    champNom.addEventListener('input', () => { clearTimeout(minuteurNom); minuteurNom = setTimeout(envoyerNom, 500); });
    champNom.addEventListener('change', envoyerNom);
    champNom.addEventListener('keydown', (e) => { if (e.key === 'Enter') { envoyerNom(); champNom.blur(); } });
    montrer('choix', titre('Choisis ton hippo'), h('div', { class: 'mnt-animaux' }, ...boutonsAnimal), champNom,
      texte('La partie commence quand la télé la lance (OK sur la télécommande).'));
    majChoix();
  }
  function majChoix() {
    if (ecran !== 'choix') return;
    boutonsAnimal.forEach((b, i) => {
      const mien = i === a, pris = !mien && !libres.includes(i);
      b.classList.toggle('mien', mien); b.classList.toggle('pris', pris);
      b.setAttribute('aria-pressed', mien ? 'true' : 'false'); b.disabled = pris;
    });
    if (champNom && document.activeElement !== champNom && champNom.value !== nom) champNom.value = nom;
  }

  // ---------- La manette ----------
  // Joystick : il se place sous le doigt (moitié gauche) ; seule la course horizontale compte (gauche / droite = glisser).
  // Bouton « Péter » (moitié droite) : maintenu = pet continu ; sa couleur = la jauge (fesses), envoyée par la télé.
  const cmd = { x: 0, p: 0 };
  let doigtStick = null, x0 = 0, doigtPet = null, clavierX = 0, clavierP = false, dernierEnvoi = -Infinity, envoiPrevu = 0, vu = '';
  let zoneStick = null, base = null, bouleStick = null, pet = null, nomEl = null, repete = 0, vibre = 0;
  function ecranManette() {
    bouleStick = h('i', { class: 'mnt-boule' });
    base = h('div', { class: 'mnt-base' }, bouleStick);
    zoneStick = h('div', { class: 'mnt-stick', 'aria-label': 'Joystick : glisser à gauche ou à droite' }, base, h('span', { class: 'mnt-aide' }, '←  glisser  →'));
    pet = h('button', { class: 'mnt-pet', 'aria-label': 'Péter' }, h('span', null, 'Péter'));
    nomEl = h('div', { class: 'mnt-entete' });
    montrer('jeu', h('div', { class: 'mnt-manette' }, zoneStick, pet), nomEl);
    zoneStick.addEventListener('pointerdown', stickDown);
    zoneStick.addEventListener('pointermove', stickMove);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zoneStick.addEventListener(t, stickUp);
    pet.addEventListener('pointerdown', petDown);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pet.addEventListener(t, petUp);
    majManette(); majBouton(); poserBase(null);
  }
  function majManette() {
    if (ecran !== 'jeu' || !nomEl) return;
    nomEl.replaceChildren(carteMoi());
    majBouton();
  }
  function majBouton() {
    if (ecran !== 'jeu' || !pet || a < 0) return;
    const c = couleurJauge(CONFIG, H[a], k);
    if (c !== vu) { vu = c; pet.style.setProperty('--mnt-jauge', c); }
  }
  function poserBase(e) {
    const r = zoneStick.getBoundingClientRect();
    const x = e ? e.clientX - r.left : r.width / 2, y = e ? e.clientY - r.top : r.height / 2;
    base.style.transform = `translate(${x}px, ${y}px)`;
    bouleStick.style.transform = 'translate(-50%, -50%)';
  }
  const course = () => Math.max(30, M.course * window.innerWidth);
  function stickDown(e) {
    if (doigtStick != null) return;
    e.preventDefault(); premierAppui();
    doigtStick = e.pointerId; x0 = e.clientX;
    try { zoneStick.setPointerCapture(e.pointerId); } catch { /* */ }
    zoneStick.classList.add('actif'); poserBase(e); stickMove(e);
  }
  function stickMove(e) {
    if (e.pointerId !== doigtStick) return;
    e.preventDefault();
    const c = course(), dx = Math.max(-c, Math.min(c, e.clientX - x0));
    bouleStick.style.transform = `translate(calc(-50% + ${dx}px), -50%)`;
    changer(Math.round((dx / c) * 20) / 20, null);
  }
  function stickUp(e) {
    if (e.pointerId !== doigtStick) return;
    doigtStick = null; zoneStick.classList.remove('actif'); poserBase(null);
    changer(0, null);
  }
  function petDown(e) {
    if (doigtPet != null) return;
    e.preventDefault(); premierAppui();
    doigtPet = e.pointerId;
    try { pet.setPointerCapture(e.pointerId); } catch { /* */ }
    changer(null, 1);
  }
  function petUp(e) { if (e.pointerId !== doigtPet) return; doigtPet = null; changer(null, clavierP ? 1 : 0); }
  // Clavier (essais sur ordinateur) : flèches ou A / D, Espace ou Entrée.
  function touche(e) {
    if (ecran !== 'jeu' || e.repeat && (e.code === 'Space' || e.code === 'Enter')) { if (ecran === 'jeu') e.preventDefault(); return; }
    const bas = e.type === 'keydown', g = e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyQ', d = e.code === 'ArrowRight' || e.code === 'KeyD';
    if (g || d) { e.preventDefault(); clavierX = bas ? (g ? -1 : 1) : 0; changer(doigtStick != null ? null : clavierX, null); }
    else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); clavierP = bas; changer(null, bas || doigtPet != null ? 1 : 0); }
  }
  /** Nouvelle commande : envoyée tout de suite (au plus M.envoiMax fois par seconde), puis ~M.envois fois par seconde tant qu'elle est active. */
  function changer(x, p) {
    const nx = x == null ? cmd.x : x, np = p == null ? cmd.p : p;
    if (nx === cmd.x && np === cmd.p) return;
    cmd.x = nx; cmd.p = np;
    if (pet) pet.classList.toggle('appui', np === 1);
    if (np !== (vibre ? 1 : 0)) vibrer(np === 1);
    const t = performance.now(), mini = 1000 / M.envoiMax;
    if (t - dernierEnvoi >= mini) envoyerCommande();
    else if (!envoiPrevu) envoiPrevu = setTimeout(envoyerCommande, mini - (t - dernierEnvoi));
    clearInterval(repete);
    repete = cmd.x || cmd.p ? setInterval(() => { if (performance.now() - dernierEnvoi >= 1000 / M.envois - 4) envoyerCommande(); }, 1000 / M.envois) : 0;
  }
  function envoyerCommande() {
    clearTimeout(envoiPrevu); envoiPrevu = 0;
    dernierEnvoi = performance.now();
    envoyer({ t: 'c', x: cmd.x, p: cmd.p });
  }
  /** Vibration courte et répétée pendant le pet (pas quand les fesses sont bloquées : il n'y a pas de pet). */
  function vibrer(oui) {
    clearInterval(vibre); vibre = 0;
    if (!oui) return;
    const v = () => { if (!bloque) buzz(M.vibration.duree); };
    v(); vibre = setInterval(v, M.vibration.tous);
  }
  function relacherTout() {
    doigtStick = null; doigtPet = null; clavierX = 0; clavierP = false;
    vibrer(false); clearInterval(repete); repete = 0;
    if (cmd.x || cmd.p) { cmd.x = 0; cmd.p = 0; envoyerCommande(); }
  }
  /** Premier appui sur la manette : plein écran et paysage quand le navigateur le permet, écran gardé allumé. */
  let pleinEcranDemande = false;
  function premierAppui() {
    keepAwake(true);
    if (pleinEcranDemande) return;
    pleinEcranDemande = true;
    const d = document.documentElement;
    if (d.requestFullscreen && !document.fullscreenElement) {
      d.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
    }
  }

  // ---------- Présence, silence de la télé, page cachée ----------
  const presence = setInterval(() => {
    if (!lien) return;
    envoyer({ t: 'la' });
    if (etabli && performance.now() - derniereNouvelle > M.silence * 1000) { const l = lien; lien = null; try { l.fermer(); } catch { /* */ } perdu(); } // télé muette
  }, M.presence * 1000);
  const cachee = () => { if (document.visibilityState !== 'visible') relacherTout(); else if (lien && etabli && performance.now() - derniereNouvelle > M.silence * 1000) { const l = lien; lien = null; try { l.fermer(); } catch { /* */ } perdu(); } };
  document.addEventListener('visibilitychange', cachee);
  window.addEventListener('blur', relacherTout);
  document.addEventListener('keydown', touche);
  document.addEventListener('keyup', touche);
  // Le premier toucher (n'importe où) garde l'écran allumé (certains navigateurs le demandent pendant un appui).
  root.addEventListener('pointerdown', () => keepAwake(true), { once: true });

  if (code) connecter(); else ecranCode();

  return () => {
    fini = true;
    relacherTout(); partir(true);
    clearInterval(presence); clearTimeout(minuteurNom); clearTimeout(minuteurAccueil);
    document.removeEventListener('visibilitychange', cachee);
    window.removeEventListener('blur', relacherTout);
    document.removeEventListener('keydown', touche);
    document.removeEventListener('keyup', touche);
    document.documentElement.classList.remove('mnt-page');
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  };
}
