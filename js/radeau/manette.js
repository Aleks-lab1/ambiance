// Jeu du radeau : la page manette du téléphone (#/manette?salle=CODE, SPEC.md §45). Le téléphone n'est qu'une manette :
// un joystick (gauche / droite = glisser autour du radeau) et un gros bouton « Péter » (maintenu = pet continu). Il
// n'envoie que ses commandes ; la télé fait tourner tout le jeu (physique, 3D, sons). Aucun son ici.
// Écrans : code de la salle (s'il n'est pas dans l'adresse) → connexion → choix de l'animal (parmi les libres) et nom
// facultatif → manette pendant la partie. Première connexion : « Connexion à la télé… » pendant config.manettes.connexion
// s au plus, puis écran d'échec avec la cause (code introuvable, télé qui ne répond pas, réseau trop restrictif, pas
// d'internet), un conseil, « Réessayer » et « Nouvelle connexion » (efface l'identité gardée). « Liaison perdue » SEULEMENT
// après une vraie liaison (la télé nous a accueillis) : reconnexion toute seule, avec la même identité (même place pendant
// config.manettes.retour s). Petit diagnostic toujours visible en bas (SPEC.md §46).
// Style (SPEC.md §48) : celui du jeu sur téléphone (joystick pêche à boule blanche, bouton vert « Péter » avec son icône,
// police Fredoka) sur le fond de l'appli ; le bouton « Péter » rougit avec la jauge (couleurJauge : le calcul des fesses).
// Joystick flottant : il apparaît sous le pouce dans la moitié gauche et le suit ; la boule reste dans le cercle et revient
// au milieu en douceur ; dessiné à chaque image (requestAnimationFrame, transformations seulement).
import { h, setText, keepAwake, confirmBox } from '../ui.js';
import { buzz } from '../sfx.js';
import { get, set } from '../store.js';
import { CONFIG } from './config.js';
import { rejoindre, lireCode } from './transport.js';
import { VERSION, nettoyerNom, couleurJauge, lireMessage, nouvelleIdentite, identiteValide, lignesDiag, texteEtat } from './manettes.js';

const M = CONFIG.manettes, H = CONFIG.personnages.hippos, C = CONFIG.couleurs.manette;
const CLE_ID = 'radeau:manette:id';

/** Identité du téléphone (tirée au hasard, rien de personnel) : gardée dans l'onglet, pour retrouver sa place après une coupure ou un rechargement. */
function identite() {
  let id = null;
  try { id = sessionStorage.getItem(CLE_ID); } catch { /* */ }
  if (!identiteValide(id)) { id = nouvelleIdentite(); try { sessionStorage.setItem(CLE_ID, id); } catch { /* */ } }
  return id;
}

// Tête d'un hippo pour le choix de l'animal (SVG, repère 100 × 100), d'après ses couleurs et ses traits de config.js
// (oreilles, yeux, museau, dents, bouche ; les mêmes que le hippo 3D de joueurs.js), vue de face. Le téléphone n'a pas de 3D.
function teteHippo(hp, n) {
  const hx = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => '#' + hx(a).map((x, i) => Math.round(x + (hx(b)[i] - x) * t).toString(16).padStart(2, '0')).join('');
  const K = CONFIG.couleurs, c = hp.corps, clair = mix(c, '#ffffff', 0.28), fonce = mix(c, '#000000', 0.28), sombre = mix(c, '#000000', 0.5);
  const blanc = K.yeux.blanc, pupille = K.yeux.pupille, id = 'mnth' + n;
  const oreille = (x) => (hp.oreilles === 'pointues'
    ? `<path d="M${x - 10} 30 L${x - 2} 6 L${x + 9} 27 Z" fill="${c}" stroke="${fonce}" stroke-width="2.5" stroke-linejoin="round"/><path d="M${x - 5} 26 L${x - 2} 14 L${x + 4} 25 Z" fill="${fonce}"/>`
    : `<ellipse cx="${x}" cy="20" rx="${hp.oreilles === 'petites' ? 6.5 : 9}" ry="${hp.oreilles === 'petites' ? 6.5 : 9.5}" fill="${c}" stroke="${fonce}" stroke-width="2.5"/><ellipse cx="${x}" cy="21" rx="${hp.oreilles === 'petites' ? 3 : 4.5}" ry="${hp.oreilles === 'petites' ? 3 : 5}" fill="${fonce}"/>`);
  const yeux = { petits: [13, 6, 9, 4], enormes: [12, 11, 12, 6], cote: [21, 7, 11, 3.6] }[hp.yeux] || [13, 6, 9, 4]; // écart, rayon, hauteur (depuis 40), pupille
  const oeil = (s) => `<circle cx="${50 + s * yeux[0]}" cy="${40 - yeux[2] / 3}" r="${yeux[1]}" fill="${blanc}" stroke="${sombre}" stroke-width="1.6"/><circle cx="${50 + s * yeux[0] + s * 0.6}" cy="${40 - yeux[2] / 3 + 0.6}" r="${yeux[3]}" fill="${pupille}"/>`;
  const sourcil = (s) => (hp.sourcils ? `<path d="M${50 + s * (yeux[0] - 7)} ${29 - yeux[1] / 2} L${50 + s * (yeux[0] + 6)} ${27 - yeux[1] / 2}" stroke="${sombre}" stroke-width="3" stroke-linecap="round"/>` : '');
  const L = hp.museau === 'long' ? 1.12 : 1, W = hp.museau === 'carre' ? 1.06 : hp.museau === 'rond' ? 0.96 : 0.92;
  const museau = hp.museau === 'rond'
    ? `<ellipse cx="50" cy="68" rx="${33 * W}" ry="23" fill="url(#${id})" stroke="${fonce}" stroke-width="2.5"/>`
    : `<rect x="${50 - 33 * W}" y="${48}" width="${66 * W}" height="${40 * L}" rx="${hp.museau === 'carre' ? 15 : 19}" fill="url(#${id})" stroke="${fonce}" stroke-width="2.5"/>`;
  const nez = hp.nez || fonce, narine = hp.nez ? mix(hp.nez, '#000000', 0.38) : sombre, bas = 48 + 40 * L;
  const narines = [-1, 1].map((s) => `<ellipse cx="${50 + s * 11}" cy="${59}" rx="4.4" ry="3.2" fill="${narine}"/>`).join('');
  const bout = hp.nez ? `<ellipse cx="50" cy="59" rx="${22 * W}" ry="8" fill="${nez}" opacity=".9"/>` : '';
  const yB = bas - 14, grandes = hp.dents === 'grandes', dw = grandes ? 7 : 5, dh = grandes ? 8 : 5.5, ecart = grandes ? 9 : 7;
  const bouche = hp.bouche === 'ouverte'
    ? `<path d="M${36} ${yB - 3} Q50 ${yB + 13} ${64} ${yB - 3} Z" fill="${K.bouche}" stroke="${sombre}" stroke-width="2" stroke-linejoin="round"/>`
    : `<path d="M${34} ${yB} Q50 ${yB + 6} ${66} ${yB}" fill="none" stroke="${sombre}" stroke-width="2.5" stroke-linecap="round"/>`;
  const dents = [-1, 1].map((s) => `<rect x="${50 + s * ecart - dw / 2}" y="${yB + (hp.bouche === 'ouverte' ? -2.5 : 1.5)}" width="${dw}" height="${dh}" rx="1.5" fill="${blanc}"/>`).join('');
  return `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${clair}"/><stop offset=".55" stop-color="${c}"/><stop offset="1" stop-color="${fonce}"/></linearGradient></defs>`
    + oreille(29) + oreille(71)
    + `<ellipse cx="50" cy="42" rx="${30 * (hp.large || 1)}" ry="25" fill="url(#${id})" stroke="${fonce}" stroke-width="2.5"/>`
    + museau + bout + narines + bouche + dents + oeil(-1) + oeil(1) + sourcil(-1) + sourcil(1) + '</svg>';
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
  const vars = {};
  for (const [k, v] of Object.entries(C)) {
    if (typeof v === 'string') vars['--mnt-' + k] = v;
    else for (const [k2, v2] of Object.entries(v)) vars[`--mnt-${k}-${k2}`] = v2;
  }
  const root = h('div', { class: 'mnt', style: vars });
  document.documentElement.classList.add('mnt-page');
  ctx.root.classList.add('mnt-screen');
  ctx.root.append(root);
  const sansGeste = (e) => e.preventDefault();
  for (const t of ['gesturestart', 'gesturechange', 'dblclick', 'contextmenu', 'selectstart']) root.addEventListener(t, (e) => { if (!/INPUT/.test(e.target.tagName)) sansGeste(e); });
  // Pas de zoom (Chrome) : le zoom est coupé dans la balise viewport tant que la manette est ouverte (remise en partant).
  const vp = document.querySelector('meta[name="viewport"]'), vpAvant = vp ? vp.getAttribute('content') : null;
  if (vp && !/user-scalable/.test(vpAvant)) vp.setAttribute('content', vpAvant + ', maximum-scale=1, user-scalable=no');

  const quitter = h('button', { class: 'mnt-quitter', 'aria-label': 'Quitter la manette', onclick: async () => {
    if (ecran === 'jeu' && !(await confirmBox('Quitter la manette ? Ton hippo restera sur le radeau sans pilote.', { ok: 'Quitter', cancel: 'Rester' }))) return;
    partir(true); ctx.exit();
  } }, '✕');
  const corps = h('div', { class: 'mnt-corps' });
  const rttEl = h('span', { class: 'mnt-rtt', hidden: !debug });
  const diagEl = h('div', { class: 'mnt-diag', 'aria-hidden': 'true' }); // diagnostic de la liaison, toujours visible (petit)
  // Téléphone à la verticale pendant la partie : « Tourne le téléphone » (affiché par le CSS en portrait).
  const tourne = h('div', { class: 'mnt-tourne' }, h('span', { class: 'mnt-tourne-ic' }, '📱'), h('b', null, 'Tourne le téléphone'));
  root.append(corps, quitter, rttEl, diagEl, tourne);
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
  const pastille = (emoji, cls = '') => h('div', { class: 'mnt-pastille ' + cls, 'aria-hidden': 'true' }, emoji); // grosse icône ronde en tête d'écran
  const attente = () => h('div', { class: 'mnt-attente', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));       // trois points qui sautent
  const tuiles = (c) => h('div', { class: 'mnt-tuiles', 'aria-label': `Salle ${c}` }, ...[...c].map((l) => h('span', null, l)));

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
    montrer('code', pastille('🎮'), titre('Manette du radeau'), texte('Tape le code affiché sur la télé :'),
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
      montrer('connexion', attente(), titre('Connexion à la télé…'), h('div', { class: 'mnt-salle' }, h('span', null, 'Salle'), tuiles(code)),
        bouton('Nouvelle connexion', nouvelleConnexion, 'mnt-petit'));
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
    const icone = { introuvable: '🔍', serveur: '🌐', injoignable: '📺', reseau: '📡' }[type] || '⚠️';
    montrer('echec', pastille(icone, 'mnt-alerte'), titre(titreForce || t), texte(cause), h('p', { class: 'mnt-texte mnt-conseil' }, conseil),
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
      montrer('reconnexion', pastille('🔄', 'mnt-roue'), titre('Liaison perdue'), texte('Reconnexion à la télé…'), texte(`Ta place est gardée ${M.retour} s.`),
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
    else if (m.t === 'ping') { // réponse par le canal rapide, avec notre horloge (la télé en tire l'âge des commandes)
      if (lien) lien.envoyerVite(JSON.stringify({ t: 'pong', n: m.n }));
      rtt = m.r; if (debug) setText(rttEl, rtt == null ? '… ms' : `${rtt} ms`);
    }
    else if (m.t === 'refus') {
      partir(false); clearTimeout(minuteurAccueil);
      if (m.raison === 'version') montrer('refus', pastille('🔄', 'mnt-alerte'), titre('Page à mettre à jour'), texte('La télé a une autre version du jeu. Recharge cette page.'), bouton('Recharger', () => location.reload(), 'mnt-principal'));
      else montrer('refus', pastille('🔒', 'mnt-alerte'), titre('La salle est pleine'), texte(`Il y a déjà ${M.max} joueurs.`), bouton('Réessayer', () => connecter(), 'mnt-principal'));
    } else if (m.t === 'adieu') {
      partir(false); etabli = false;
      montrer('ferme', pastille('👋'), titre('La télé a fermé la salle'), texte('Merci d\'avoir joué !'), bouton('Rejoindre une autre salle', () => ecranCode(), 'mnt-principal'));
    }
  }
  function montrerEtat(e) {
    etat = e;
    if (e === 'jeu') ecranManette();
    else if (e === 'spectateur') { relacherTout(); montrer('spectateur', pastille('⏳'), titre('Partie en cours'), texte('Tu joueras à la prochaine partie.'), carteMoi()); }
    else ecranChoix();
  }

  // ---------- Choix de l'animal et du nom (salle d'attente) ----------
  let boutonsAnimal = [], champNom = null, minuteurNom = 0;
  // Le joueur, en petit : pastille de la couleur de son hippo + son nom (ou « Hippo orange » sans nom).
  const carteMoi = () => h('div', { class: 'mnt-moi', style: { '--mnt-hippo': a >= 0 ? H[a].corps : C.panneau } }, h('i'),
    h('b', null, nom || (a >= 0 ? `Hippo ${H[a].libelle.toLowerCase()}` : '')));
  function ecranChoix() {
    relacherTout();
    boutonsAnimal = H.map((hp, i) => {
      const tete = h('span', { class: 'mnt-tete', 'aria-hidden': 'true' });
      tete.innerHTML = teteHippo(hp, i); // dessin fait ici, à partir des couleurs de config.js (aucun texte venu du réseau)
      return h('button', { class: 'mnt-animal', style: { '--mnt-hippo': hp.corps }, onclick: () => { if (i !== a && libres.includes(i)) envoyer({ t: 'choix', a: i }); } },
        tete, h('b', null, hp.libelle), h('span', { class: 'mnt-pris' }, '🔒 pris'));
    });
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
  // Joystick (moitié gauche) : il apparaît là où le pouce se pose et le suit quand il sort du cercle ; la boule reste dans
  // le cercle ; seule la part horizontale compte (gauche / droite = glisser), avec une petite zone morte au milieu.
  // Bouton « Péter » (toute la moitié droite) : maintenu = pet continu ; vert au repos, il rougit avec la jauge (fesses).
  // État complet envoyé à la télé (SPEC.md §50) : joystick, bouton, numéro croissant (seq), nombre d'appuis (appuis).
  const cmd = { x: 0, p: 0 };
  let seq = 0, appuis = 0, finTraine = 0;
  let doigtStick = null, doigtPet = null, clavierX = 0, clavierP = false, dernierEnvoi = -Infinity, envoiPrevu = 0, vu = '';
  let zoneStick = null, base = null, bouleStick = null, zonePet = null, pet = null, nomEl = null, repete = 0, vibre = 0;
  // Joystick, en px dans sa zone : centre du cercle (cx, cy), boule par rapport au centre (bx, by), diamètre D, course R.
  const js = { cx: 0, cy: 0, bx: 0, by: 0, D: 0, R: 0, zl: 0, zt: 0, zw: 0, zh: 0, image: 0, retour: 0, t0: 0, rx: 0, ry: 0, pose: false };
  function ecranManette() {
    bouleStick = h('i', { class: 'mnt-boule' });
    base = h('div', { class: 'mnt-base' }, bouleStick, h('span', { class: 'mnt-aide' }, '←  glisse  →'));
    zoneStick = h('div', { class: 'mnt-stick', role: 'application', 'aria-label': 'Joystick : glisser à gauche ou à droite' }, base);
    pet = h('div', { class: 'mnt-pet' }, h('span', { class: 'mnt-pet-ic' }, '💨'), h('b', null, 'Péter'));
    zonePet = h('div', { class: 'mnt-cote-pet', role: 'button', 'aria-label': 'Péter (maintenir)' }, pet);
    nomEl = h('div', { class: 'mnt-entete' });
    js.pose = false;
    montrer('jeu', h('div', { class: 'mnt-manette' }, zoneStick, zonePet), nomEl);
    zoneStick.addEventListener('pointerdown', stickDown);
    zoneStick.addEventListener('pointermove', stickMove);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zoneStick.addEventListener(t, stickUp);
    zonePet.addEventListener('pointerdown', petDown);
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) zonePet.addEventListener(t, petUp);
    majManette(); majBouton(); poser();
  }
  function majManette() {
    if (ecran !== 'jeu' || !nomEl) return;
    nomEl.replaceChildren(carteMoi());
    majBouton();
  }
  // Couleurs du bouton : celles du bouton du jeu (vert) mélangées à la couleur de la jauge, d'autant plus que la jauge monte.
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const melange = (a, b, t) => '#' + hex(a).map((x, i) => Math.round(x + (hex(b)[i] - x) * t).toString(16).padStart(2, '0')).join('');
  function majBouton() {
    if (ecran !== 'jeu' || !pet || a < 0) return;
    const j = couleurJauge(CONFIG, H[a], k);
    if (j === vu) return;
    vu = j;
    const P = C.pet, t = Math.max(0, Math.min(1, k));
    // Teintes tirées de la jauge comme celles du vert : plus claire en haut, plus foncée en bas, tranche bien plus foncée.
    const J = { clair: melange(j, '#ffffff', 0.5), milieu: j, fonce: melange(j, '#000000', 0.18), tranche: melange(j, '#000000', 0.42) };
    const milieu = melange(P.milieu, J.milieu, t), [r, g, b] = hex(milieu);
    const clairTexte = (0.299 * r + 0.587 * g + 0.114 * b) / 255 < 0.55; // fond foncé (rouge) : texte blanc
    pet.style.setProperty('--mnt-jauge', j);
    pet.style.setProperty('--mnt-p1', melange(P.clair, J.clair, t));
    pet.style.setProperty('--mnt-p2', milieu);
    pet.style.setProperty('--mnt-p3', melange(P.fonce, J.fonce, t));
    pet.style.setProperty('--mnt-p4', melange(P.tranche, J.tranche, t));
    pet.style.setProperty('--mnt-pt', clairTexte ? C.texte : P.texte);
    pet.classList.toggle('fonce', clairTexte);
  }
  /** Mesure la zone et le joystick (une fois par appui, et quand l'écran tourne). */
  function mesurer() {
    const r = zoneStick.getBoundingClientRect();
    js.zl = r.left; js.zt = r.top; js.zw = r.width; js.zh = r.height;
    js.D = base.offsetWidth; js.R = Math.max(16, (js.D - bouleStick.offsetWidth) / 2);
  }
  function borner() { // le cercle reste entier dans sa zone
    const m = js.D / 2 + 6;
    js.cx = Math.max(m, Math.min(js.zw - m, js.cx)); js.cy = Math.max(m, Math.min(js.zh - m, js.cy));
  }
  /** Joystick au repos (au milieu de la moitié gauche, un peu bas), boule au centre. */
  function poser() {
    if (!zoneStick) return;
    arreterRetour(); mesurer();
    js.cx = js.zw / 2; js.cy = js.zh * 0.56; js.bx = js.by = 0; borner();
    js.pose = true; dessiner();
  }
  function dessiner() {
    js.image = 0;
    base.style.transform = `translate3d(${js.cx - js.D / 2}px, ${js.cy - js.D / 2}px, 0)`;
    bouleStick.style.transform = `translate3d(${js.bx}px, ${js.by}px, 0)`;
  }
  const demanderImage = () => { if (!js.image) js.image = requestAnimationFrame(dessiner); };
  function stickDown(e) {
    if (doigtStick != null) return;
    e.preventDefault(); premierAppui();
    doigtStick = e.pointerId;
    try { zoneStick.setPointerCapture(e.pointerId); } catch { /* */ }
    arreterRetour(); mesurer();
    js.cx = e.clientX - js.zl; js.cy = e.clientY - js.zt; borner(); // il apparaît sous le pouce
    zoneStick.classList.add('actif');
    suivre(e.clientX, e.clientY);
  }
  function suivre(X, Y) {
    let vx = X - js.zl - js.cx, vy = Y - js.zt - js.cy, d = Math.hypot(vx, vy);
    if (d > js.R) { // le pouce sort du cercle : le cercle le suit
      const f = (d - js.R) / d;
      js.cx += vx * f; js.cy += vy * f; borner();
      vx = X - js.zl - js.cx; vy = Y - js.zt - js.cy; d = Math.hypot(vx, vy);
      if (d > js.R) { vx *= js.R / d; vy *= js.R / d; d = js.R; } // bord de l'écran : la boule s'arrête au bord du cercle
    }
    js.bx = vx; js.by = vy; demanderImage();
    const m = d / js.R, z = M.stick.zoneMorte;
    const x = m <= z ? 0 : (vx / d) * Math.min(1, (m - z) / (1 - z));
    changer(Math.round(x * 20) / 20, null);
  }
  function stickMove(e) {
    if (e.pointerId !== doigtStick) return;
    e.preventDefault();
    suivre(e.clientX, e.clientY);
  }
  function stickUp(e) {
    if (e.pointerId !== doigtStick) return;
    doigtStick = null; zoneStick.classList.remove('actif');
    changer(0, null); // le jeu s'arrête tout de suite ; la boule revient en douceur
    lancerRetour();
  }
  function lancerRetour() {
    arreterRetour();
    if (!bouleStick) return;
    js.rx = js.bx; js.ry = js.by; js.t0 = performance.now();
    js.retour = requestAnimationFrame(pasRetour);
  }
  function pasRetour(t) {
    const u = Math.min(1, Math.max(0, (t - js.t0) / M.stick.retour)), f = (1 - u) ** 3; // rapide puis doux
    js.bx = js.rx * f; js.by = js.ry * f; dessiner();
    js.retour = u < 1 ? requestAnimationFrame(pasRetour) : 0;
  }
  function arreterRetour() { if (js.retour) cancelAnimationFrame(js.retour); js.retour = 0; }
  function petDown(e) {
    if (doigtPet != null) return;
    e.preventDefault();
    doigtPet = e.pointerId;
    changer(null, 1); // la commande part d'abord
    try { zonePet.setPointerCapture(e.pointerId); } catch { /* */ }
    premierAppui();
  }
  function petUp(e) { if (e.pointerId !== doigtPet) return; doigtPet = null; changer(null, clavierP ? 1 : 0); }
  // Clavier (essais sur ordinateur) : flèches ou A / D, Espace ou Entrée.
  function touche(e) {
    if (ecran !== 'jeu' || e.repeat && (e.code === 'Space' || e.code === 'Enter')) { if (ecran === 'jeu') e.preventDefault(); return; }
    const bas = e.type === 'keydown', g = e.code === 'ArrowLeft' || e.code === 'KeyA' || e.code === 'KeyQ', d = e.code === 'ArrowRight' || e.code === 'KeyD';
    if (g || d) { e.preventDefault(); clavierX = bas ? (g ? -1 : 1) : 0; changer(doigtStick != null ? null : clavierX, null); }
    else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); clavierP = bas; changer(null, bas || doigtPet != null ? 1 : 0); }
  }
  // Envois (SPEC.md §50) : chaque message porte l'état complet. Pendant un geste (doigt sur le joystick ou sur « Péter »,
  // touche tenue, commande active) et M.traine ms après, au moins M.envois fois/s par le canal rapide, plus à chaque
  // changement (au plus M.envoiMax fois/s). Appui, relâchement, début et fin de glisse : TOUT DE SUITE, par le canal
  // rapide ET par le canal fiable (ils arrivent toujours ; la télé garde le plus récent). Par le relais WebSocket (déjà
  // fiable, serveurs publics) : M.relais.envois fois/s.
  const geste = () => doigtStick != null || doigtPet != null || !!clavierX || clavierP || !!cmd.x || !!cmd.p;
  const cadence = () => (lien && lien.relais ? M.relais.envois : M.envois);
  /** Nouvelle commande : l'état part tout de suite. */
  function changer(x, p) {
    const nx = x == null ? cmd.x : x, np = p == null ? cmd.p : p;
    if (nx === cmd.x && np === cmd.p) { majRepete(); return; }
    const bord = np !== cmd.p || (nx === 0) !== (cmd.x === 0); // appui, relâchement, début ou fin de glisse
    if (np && !cmd.p) appuis++;
    cmd.x = nx; cmd.p = np;
    if (bord) envoyerEtat(true);
    else {
      const t = performance.now(), mini = 1000 / (lien && lien.relais ? M.relais.envois : M.envoiMax);
      if (t - dernierEnvoi >= mini) envoyerEtat(false);
      else if (!envoiPrevu) envoiPrevu = setTimeout(() => envoyerEtat(false), mini - (t - dernierEnvoi));
    }
    majRepete();
    // L'affichage et la vibration après l'envoi (rien ne passe avant la commande).
    if (pet) pet.classList.toggle('appui', np === 1);
    if (np !== (vibre ? 1 : 0)) vibrer(np === 1);
  }
  /** Envoie l'état complet (fiable = aussi par le canal fiable). */
  function envoyerEtat(fiable) {
    clearTimeout(envoiPrevu); envoiPrevu = 0;
    if (!lien) return;
    dernierEnvoi = performance.now();
    const t = texteEtat(++seq, cmd.x, cmd.p, appuis, dernierEnvoi, geste() ? 1 : 0);
    if (lien.envoyerVite(t) && fiable) lien.envoyer(t); // sans canal rapide, envoyerVite est déjà passé par le fiable
  }
  /** Envois réguliers pendant un geste, et M.traine ms après. */
  function majRepete() {
    const t = performance.now();
    if (geste()) finTraine = Infinity; else if (finTraine === Infinity) finTraine = t + M.traine;
    if (!repete && t < finTraine) repete = setInterval(tictac, 1000 / cadence());
  }
  function tictac() {
    const t = performance.now();
    if (!geste() && finTraine === Infinity) finTraine = t + M.traine;
    if (!geste() && t >= finTraine) { clearInterval(repete); repete = 0; return; }
    if (t - dernierEnvoi >= 1000 / cadence() - 2) envoyerEtat(false);
  }
  /** Vibration courte et répétée pendant le pet (pas quand les fesses sont bloquées : il n'y a pas de pet). */
  function vibrer(oui) {
    clearInterval(vibre); vibre = 0;
    if (!oui) return;
    const v = () => { if (!bloque) buzz(M.vibration.duree); };
    v(); vibre = setInterval(v, M.vibration.tous);
  }
  function relacherTout() {
    const doigt = doigtStick != null;
    doigtStick = null; doigtPet = null; clavierX = 0; clavierP = false;
    vibrer(false); clearInterval(repete); repete = 0; finTraine = 0;
    if (pet) pet.classList.remove('appui');
    if (zoneStick) zoneStick.classList.remove('actif');
    if (doigt) lancerRetour();
    if (cmd.x || cmd.p) { cmd.x = 0; cmd.p = 0; envoyerEtat(true); }
  }
  // L'écran tourne ou change de taille (plein écran, barres du navigateur) : à la verticale, tout est relâché (« Tourne le
  // téléphone » couvre la manette) ; sinon le joystick est remesuré (remis au repos s'il n'est pas tenu), rien n'est relâché.
  const portrait = window.matchMedia ? window.matchMedia('(orientation: portrait)') : { matches: false };
  function retourne() {
    if (ecran !== 'jeu' || !zoneStick) return;
    if (portrait.matches) { relacherTout(); return; }
    if (doigtStick == null) requestAnimationFrame(poser); else { mesurer(); borner(); demanderImage(); }
  }
  window.addEventListener('resize', retourne);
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
    window.removeEventListener('resize', retourne);
    arreterRetour(); if (js.image) cancelAnimationFrame(js.image);
    if (vp && vpAvant != null) vp.setAttribute('content', vpAvant);
    document.removeEventListener('keydown', touche);
    document.removeEventListener('keyup', touche);
    document.documentElement.classList.remove('mnt-page');
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  };
}
