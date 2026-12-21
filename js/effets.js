// Effets cosmétiques de Slither.io et de La conquête (plan d'amélioration des jeux .io, lot 3.5) : un liseré doré, une traînée
// d'étoiles, un territoire à pois… débloqués par les records gardés dans le téléphone (js/stats-io.js, lot 2.6).
// PUR DESSIN : aucun effet sur les règles, l'état du monde ni le réseau de jeu. L'effet choisi est un réglage du personnage
// (`perso.effets = { slither?: 'or', conquete?: 'pois' }`, js/perso.js) : il voyage donc avec lui (salon, télé, autres
// téléphones) et les dessins de js/slither-art.js et js/conquete-art.js le lisent. Les robots n'en ont pas.
//
// Déblocage : vérifié DANS le téléphone, d'après ses statistiques (un téléphone modifié pourrait montrer un effet non gagné :
// c'est seulement du dessin). **Un effet débloqué le reste**, même si on efface les statistiques (clé `effets:debloques`).
// Les seuils sont PROVISOIRES : à retoucher après quelques vraies parties.
import { get, set } from './store.js';
import { lireStats } from './stats-io.js';

/**
 * Les effets de chaque jeu, dans l'ordre d'affichage. `stat` = champ des statistiques (stats-io : `mesureMax`, `vieMax` en
 * secondes, `victoires`…), `seuil` = valeur à atteindre, `unite` = texte du chiffre, `condition` = ce qu'il faut faire.
 */
export const EFFETS = {
  slither: {
    nom: 'Slither.io',
    effets: [
      { id: 'or', nom: 'Contour doré', texte: 'Un liseré doré autour de ta saucisse.', stat: 'mesureMax', seuil: 300, unite: 'cm', condition: 'Atteins 3 m de long' },
      { id: 'etoiles', nom: 'Traînée d\'étoiles', texte: 'Des étoiles qui scintillent sur ta queue.', stat: 'vieMax', seuil: 60, unite: 's', condition: 'Survis 1 minute d\'affilée' },
      { id: 'arc', nom: 'Onde arc-en-ciel', texte: 'Une onde de couleurs qui parcourt ta saucisse.', stat: 'mesureMax', seuil: 600, unite: 'cm', condition: 'Atteins 6 m de long' },
    ],
  },
  conquete: {
    nom: 'Paper.io',
    effets: [
      { id: 'pois', nom: 'Territoire à pois', texte: 'Des petits pois clairs sur tes cases.', stat: 'mesureMax', seuil: 10, unite: '%', condition: 'Prends 10 % de la carte' },
      { id: 'etoile', nom: 'Territoire étoilé', texte: 'Une petite étoile sur chacune de tes cases.', stat: 'mesureMax', seuil: 25, unite: '%', condition: 'Prends 25 % de la carte' },
      { id: 'aura', nom: 'Aura brillante', texte: 'Un halo qui pulse autour de ton personnage.', stat: 'victoires', seuil: 1, unite: 'victoire', condition: 'Gagne une partie' },
    ],
  },
};

export const JEUX_EFFETS = Object.keys(EFFETS);
export const CLE_DEBLOQUES = 'effets:debloques';

/** Les effets d'un jeu (liste, vide si le jeu est inconnu). */
export const effetsDe = (jeu) => (Object.prototype.hasOwnProperty.call(EFFETS, jeu) ? EFFETS[jeu].effets : []);
/** La définition d'un effet, ou null. */
export const effetDef = (jeu, id) => effetsDe(jeu).find((e) => e.id === id) || null;

/**
 * Effets reçus d'ailleurs (autre joueur, partie enregistrée, ancienne version) : seulement des ids connus, un par jeu, sinon
 * rien. Toujours un objet neuf, ou null quand il n'y a aucun effet.
 */
export function nettoyerEffets(brut) {
  if (!brut || typeof brut !== 'object' || Array.isArray(brut)) return null;
  const out = {};
  for (const jeu of JEUX_EFFETS) {
    if (!Object.prototype.hasOwnProperty.call(brut, jeu)) continue;
    const id = brut[jeu];
    if (typeof id === 'string' && effetDef(jeu, id)) out[jeu] = id;
  }
  return Object.keys(out).length ? out : null;
}

/** Effets débloqués gardés dans le téléphone : { slither: [ids], conquete: [ids] } (ids connus, sans doublon). */
export function lireDebloques() {
  const brut = get(CLE_DEBLOQUES, null);
  const out = {};
  for (const jeu of JEUX_EFFETS) {
    const l = brut && typeof brut === 'object' && Array.isArray(brut[jeu]) ? brut[jeu] : [];
    out[jeu] = effetsDe(jeu).map((e) => e.id).filter((id) => l.includes(id));
  }
  return out;
}

/** Valeur actuelle de la statistique d'un effet pour des statistiques données. */
export const valeurDe = (def, stats) => (stats && Number.isFinite(stats[def.stat]) ? stats[def.stat] : 0);
/** Cet effet est-il gagné d'après ces statistiques ? */
export const gagne = (def, stats) => valeurDe(def, stats) >= def.seuil;
/** Avancée vers le déblocage : { valeur, seuil, unite, ratio (0 à 1) }. */
export function progres(def, stats) {
  const v = valeurDe(def, stats);
  return { valeur: v, seuil: def.seuil, unite: def.unite, ratio: Math.max(0, Math.min(1, v / def.seuil)) };
}

/** Texte de l'avancée : « 180 / 300 cm », « 0 / 1 victoire ». Le chiffre est arrondi, jamais au-delà du seuil. */
export function texteProgres(def, stats) {
  const p = progres(def, stats);
  const v = Math.min(p.seuil, Math.floor(p.valeur));
  const u = p.unite === 'victoire' && p.seuil > 1 ? 'victoires' : p.unite;
  return `${v} / ${p.seuil}${u === '%' ? ' %' : ' ' + u}`;
}

/** Cet effet est-il utilisable sur CET appareil ? (déjà débloqué, ou gagné d'après les statistiques en cours) */
export function estDebloque(jeu, id, stats, gardes = lireDebloques()) {
  const def = effetDef(jeu, id);
  if (!def) return false;
  return (gardes[jeu] || []).includes(id) || gagne(def, stats || lireStats(jeu));
}

/**
 * Débloque ce que les statistiques de CET appareil permettent (tous les jeux, ou un seul) et le garde. Renvoie les effets
 * NOUVEAUX : [{ jeu, id, nom, jeuNom }] (rien si tout était déjà là).
 */
export function majDeblocages(jeu = null) {
  const gardes = lireDebloques();
  const nouveaux = [];
  for (const j of jeu ? [jeu] : JEUX_EFFETS) {
    if (!EFFETS[j]) continue;
    const stats = lireStats(j);
    for (const def of effetsDe(j)) {
      if (gardes[j].includes(def.id) || !gagne(def, stats)) continue;
      gardes[j].push(def.id);
      nouveaux.push({ jeu: j, id: def.id, nom: def.nom, jeuNom: EFFETS[j].nom });
    }
  }
  if (nouveaux.length) set(CLE_DEBLOQUES, gardes);
  return nouveaux;
}

/** Texte du toast quand des effets viennent d'être débloqués (liste de `majDeblocages`), ou ''. */
export function texteNouveaux(nouveaux) {
  if (!nouveaux || !nouveaux.length) return '';
  const noms = nouveaux.map((n) => n.nom).join(', ');
  return `Nouvel effet débloqué : ${noms} (Ton personnage → Effets)`;
}

/** Id de l'effet d'un jeu porté par ce personnage (réglages reçus, déjà nettoyés ou non), '' si aucun. */
export function effetPorte(perso, jeu) {
  const e = nettoyerEffets(perso && perso.effets);
  return (e && e[jeu]) || '';
}
