// Page cachée #/bots : un vrai salon rempli de bots, pour essayer chaque jeu seul. On y choisit le nombre de bots, leur
// réseau (Wi-Fi ou 4G, simulé) et si cet appareil joue ou fait la télé. Pendant le salon, un bouton 🤖 ouvre le panneau :
// réseau de chaque bot, ajouter / retirer, liste des jeux à lancer (cochés une fois essayés).
import { h, topbar, seg } from '../ui.js';
import { RESEAUX } from './reseau.js';
import { creerBot } from './bot.js';
import { brancherSalon } from '../online/room.js';
import { loadGames } from '../online/catalogue.js';

const MAX_BOTS = 12;
const CLE = 'ambiance:bots';
const lire = () => { try { return JSON.parse(localStorage.getItem(CLE)) || {}; } catch { return {}; } };
const garder = (o) => { try { localStorage.setItem(CLE, JSON.stringify({ ...lire(), ...o })); } catch { /* */ } };
const choixReseau = () => Object.entries(RESEAUX).map(([value, r]) => ({ value, label: r.nom }));

export function start(ctx) {
  const memo = lire();
  let nb = memo.nb || 4;
  let reseau = RESEAUX[memo.reseau] ? memo.reseau : 'wifi';
  let role = memo.role === 'tele' ? 'tele' : 'joueur';
  loadGames().catch(() => {});

  const lancer = () => {
    garder({ nb, reseau, role });
    brancherSalon((hote) => installer(hote, nb, reseau));
    ctx.open('online', role === 'tele' ? { tv: true, lancer: true } : { create: true });
  };

  ctx.root.append(
    topbar(ctx, { title: 'Essayer avec des bots', emoji: '🤖' }),
    h('div', { class: 'col' },
      h('div', { class: 'panel col' },
        h('label', { class: 'field' }, 'Cet appareil', seg([{ value: 'joueur', label: 'Je joue' }, { value: 'tele', label: 'C\'est la télé' }], role, (v) => { role = v; })),
        h('label', { class: 'field' }, 'Nombre de bots', seg([1, 2, 3, 4, 5, 7].map((n) => ({ value: n, label: String(n) })), nb, (v) => { nb = v; })),
        h('label', { class: 'field' }, 'Réseau des bots', seg(choixReseau(), reseau, (v) => { reseau = v; })),
        h('p', { class: 'muted small' }, 'Le réseau est simulé : il retarde les messages des bots comme le ferait un Wi-Fi ou une 4G. Ton écran, lui, n\'est pas ralenti. Tu pourras changer le réseau de chaque bot dans le salon.')),
      h('button', { class: 'btn btn-primary btn-big btn-block', onclick: lancer }, '▶ Créer le salon de test')));
}

/** Les bots rejoignent le salon qui vient d'être créé ; le bouton 🤖 reste jusqu'à sa fermeture. */
function installer(hote, nb, reseau) {
  hote.sansSauvegarde = true; // les bots ne survivent pas à un rechargement : rien à reprendre
  const bots = [];
  window.__bots = { hote, bots }; // pour les tests et la console
  const ajouter = (r = reseau) => { if (bots.length < MAX_BOTS) bots.push(creerBot(hote, r)); };
  // Un par un : ils arrivent dans le salon comme de vrais joueurs.
  for (let i = 0; i < nb; i++) setTimeout(() => { if (!hote.dead) { ajouter(); dessiner(); } }, 500 + i * 350);

  let jeux = [];
  const essais = new Set(lire().essais || []);
  const liste = h('div', { class: 'bots-jeux' });
  const rangs = h('div', { class: 'col bots-rangs' });
  const fiche = h('div', { class: 'bots-fiche', hidden: true, role: 'dialog', 'aria-label': 'Bots' });
  const bouton = h('button', { class: 'bots-bouton', 'aria-label': 'Panneau des bots', onclick: () => { fiche.hidden = !fiche.hidden; dessiner(); } });

  function lancer(mod) {
    essais.add(mod.id);
    garder({ essais: [...essais] });
    fiche.hidden = true;
    // Seul l'appareil hôte décide ici : pas besoin d'être le chef (utile quand cet écran est la télé).
    if (hote.room.game) { hote.room.game = null; hote.gs = null; hote.mod = null; hote.broadcast(); }
    setTimeout(() => { if (!hote.dead) hote.startGame(mod.id, { ...mod.defaults }); }, 250);
  }

  function dessiner() {
    bouton.replaceChildren(h('span', null, `🤖 ${bots.length}`));
    if (fiche.hidden) return;
    rangs.replaceChildren(...bots.map((b) => h('div', { class: 'row bots-rang' },
      h('b', { class: 'grow' }, b.nom),
      seg(choixReseau(), b.reseau, (v) => { b.reseau = v; }),
      h('button', { class: 'icon-btn', 'aria-label': `Retirer ${b.nom}`, onclick: () => { b.partir(); bots.splice(bots.indexOf(b), 1); dessiner(); } }, '−'))));
    liste.replaceChildren(...jeux.filter((m) => hote.tvHost || !m.tvOnly).map((m) =>
      h('button', { class: 'bots-jeu' + (essais.has(m.id) ? ' fait' : ''), 'data-jeu': m.id, onclick: () => lancer(m) },
        h('span', null, `${m.emoji} ${m.name}`), essais.has(m.id) ? h('span', null, '✓') : null)));
  }

  fiche.append(
    h('div', { class: 'row' }, h('h2', { class: 'grow' }, '🤖 Bots'), h('button', { class: 'icon-btn', 'aria-label': 'Fermer', onclick: () => { fiche.hidden = true; } }, '✕')),
    rangs,
    h('button', { class: 'btn btn-soft btn-block', onclick: () => { ajouter(); dessiner(); } }, '➕ Ajouter un bot'),
    h('button', { class: 'btn btn-soft btn-block', onclick: () => { if (hote.room.game) { hote.room.game = null; hote.gs = null; hote.mod = null; hote.broadcast(); } fiche.hidden = true; } }, '🎮 Retour au salon'),
    h('h3', null, 'Lancer un jeu'),
    liste);
  document.body.append(bouton, fiche);
  loadGames().then((c) => { jeux = c.ONLINE_GAMES; dessiner(); }).catch(() => {});
  dessiner();

  const veille = setInterval(() => {
    if (!hote.dead) return;
    clearInterval(veille);
    for (const b of bots) b.partir();
    bouton.remove(); fiche.remove();
  }, 500);
}
