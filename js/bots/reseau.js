// Page de test avec des bots (#/bots) : un faux réseau entre chaque bot et l'hôte, qui imite le Wi-Fi ou la 4G.
// C'est une SIMULATION (délais tirés au hasard), pas une mesure d'un vrai réseau. Sans DOM : testé seul.
import { assembleur } from '../online/frag.js';

/** Délai d'un sens (ms) : min à max, plus un « accroc » de temps en temps. `relais` = l'hôte le traite comme le relais. */
export const RESEAUX = {
  wifi: { nom: 'Wi-Fi', min: 8, max: 30, accroc: 0.005, plus: [60, 150], relais: false },
  '4g': { nom: '4G', min: 45, max: 100, accroc: 0.03, plus: [150, 500], relais: false },
  faible: { nom: '4G faible', min: 150, max: 260, accroc: 0.08, plus: [300, 900], relais: true },
};

export function delai(reseau, hasard = Math.random) {
  const r = RESEAUX[reseau] || RESEAUX.wifi;
  let d = r.min + hasard() * (r.max - r.min);
  if (hasard() < r.accroc) d += r.plus[0] + hasard() * (r.plus[1] - r.plus[0]);
  return Math.round(d);
}

/** File d'un sens : les messages arrivent retardés, dans l'ordre d'envoi (comme une liaison fiable). */
function file(profil, livrer, horloge) {
  let prevu = 0;
  const minuteurs = new Set();
  return {
    envoyer(msg) {
      const copie = JSON.parse(JSON.stringify(msg)); // copié comme par un vrai réseau
      const t = horloge.maintenant();
      prevu = Math.max(prevu, t + delai(profil()));
      const m = horloge.apres(() => { minuteurs.delete(m); livrer(copie); }, prevu - t);
      minuteurs.add(m);
    },
    fermer() { for (const m of minuteurs) horloge.annuler(m); minuteurs.clear(); },
  };
}

const HORLOGE = { maintenant: () => Date.now(), apres: (f, ms) => setTimeout(f, ms), annuler: (m) => clearTimeout(m) };

/**
 * Lien entre un bot et l'hôte. `coteHote` imite une connexion PeerJS (Host.attach) ; le bot envoie par `envoyer`
 * et reçoit par `recevoir(msg)`. `profil()` donne le réseau du moment (il peut changer en cours de route).
 */
export function lienBot(profil, recevoir, horloge = HORLOGE) {
  const ecoute = {};
  const colle = assembleur();
  const versBot = file(profil, (m) => {
    if (m && m.t === 'frag') { m = colle.ajouter(m); if (!m) return; }
    recevoir(m);
  }, horloge);
  const versHote = file(profil, (m) => { if (coteHote.open && ecoute.data) ecoute.data(m); }, horloge);
  const coteHote = {
    open: true,
    get relay() { return !!(RESEAUX[profil()] || {}).relais; },
    on(ev, fn) { ecoute[ev] = fn; },
    send(msg) { if (coteHote.open) versBot.envoyer(msg); },
    close() { if (!coteHote.open) return; coteHote.open = false; versBot.fermer(); versHote.fermer(); if (ecoute.close) ecoute.close(); },
  };
  return { coteHote, envoyer: (m) => { if (coteHote.open) versHote.envoyer(m); } };
}
