// Logique pure du jeu UNO (sans DOM) : paquet officiel de 108 cartes, règles complètes,
// cumul +2/+4 optionnel, pioche 1 carte ou jusqu'à jouer, UNO / Contre-UNO, points officiels et IA.

export const COULEURS = ['r', 'y', 'g', 'b'];
export const NOM_COULEUR = { r: 'Rouge', y: 'Jaune', g: 'Vert', b: 'Bleu' };
export const HEX_COULEUR = { r: '#D72600', y: '#ECC400', g: '#379711', b: '#0956BF', w: '#18181D' };
export const VALEURS_ORDRE = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'rev', '+2', 'wild', '+4'];

/** Mélange Fisher-Yates (renvoie une nouvelle copie). */
export function melanger(arr, rng = Math.random) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Crée un paquet UNO officiel de 108 cartes (ou 216 si `paquets === 2` pour > 7 joueurs). */
export function creerPaquet(paquets = 1, rng = Math.random) {
  const deck = [];
  let id = 1;
  for (let d = 0; d < paquets; d++) {
    for (const c of COULEURS) {
      deck.push({ id: id++, c, v: '0' });
      for (let copy = 0; copy < 2; copy++) {
        for (let n = 1; n <= 9; n++) deck.push({ id: id++, c, v: String(n) });
        deck.push({ id: id++, c, v: 'skip' });
        deck.push({ id: id++, c, v: 'rev' });
        deck.push({ id: id++, c, v: '+2' });
      }
    }
    for (let k = 0; k < 4; k++) {
      deck.push({ id: id++, c: 'w', v: 'wild' });
      deck.push({ id: id++, c: 'w', v: '+4' });
    }
  }
  return melanger(deck, rng);
}

/** Valeur en points officiels UNO d'une carte restante en main. */
export function pointsCarte(card) {
  if (!card) return 0;
  if (card.v === 'wild' || card.v === '+4') return 50;
  if (card.v === 'skip' || card.v === 'rev' || card.v === '+2') return 20;
  return Number(card.v) || 0;
}

/** Somme des points des cartes restantes dans les mains adverses. */
export function pointsManche(hands, winnerPid) {
  let total = 0;
  for (const [pid, list] of Object.entries(hands)) {
    if (pid === winnerPid) continue;
    for (const c of list) total += pointsCarte(c);
  }
  return total;
}

/** Trie une main par couleur puis par valeur pour une lecture immédiate. */
export function trierMain(hand) {
  const ci = (c) => (c === 'w' ? 4 : COULEURS.indexOf(c));
  return hand.slice().sort((a, b) => {
    const dc = ci(a.c) - ci(b.c);
    if (dc !== 0) return dc;
    const dv = VALEURS_ORDRE.indexOf(a.v) - VALEURS_ORDRE.indexOf(b.v);
    return dv !== 0 ? dv : a.id - b.id;
  });
}

/** Libellé lisible d'une carte en français. */
export function nomCarte(card, couleurChoisie = null) {
  if (!card) return '';
  if (card.v === 'wild') return couleurChoisie ? `Joker (${NOM_COULEUR[couleurChoisie]})` : 'Joker';
  if (card.v === '+4') return couleurChoisie ? `+4 (${NOM_COULEUR[couleurChoisie]})` : 'Super Joker +4';
  const col = NOM_COULEUR[card.c] || '';
  if (card.v === 'skip') return `Passer ${col}`;
  if (card.v === 'rev') return `Inversion ${col}`;
  if (card.v === '+2') return `+2 ${col}`;
  return `${card.v} ${col}`;
}

/**
 * Indique si `card` est jouable sur `top` (carte au sommet de la défausse),
 * compte tenu de `activeColor`, d'une éventuelle pénalité en cours `pendingDraw`,
 * de la règle `cumul`, et d'un éventuel `drawnId` (après pioche d'1 carte).
 */
export function peutJouer(card, top, activeColor, pendingDraw = 0, cumul = true, drawnId = 0) {
  if (!card || !top) return false;
  if (drawnId && card.id !== drawnId) return false;
  if (pendingDraw > 0) {
    if (!cumul) return false;
    if (top.v === '+2') return card.v === '+2' || card.v === '+4';
    if (top.v === '+4') return card.v === '+4';
    return false;
  }
  if (card.c === 'w') return true;
  if (card.c === activeColor) return true;
  if (card.v === top.v) return true;
  return false;
}

/** Pioche `n` cartes depuis `deck` en recyclant `discard` (sauf le sommet) si nécessaire. */
export function piocherCartes(deck, discard, n, rng = Math.random) {
  const prises = [];
  for (let i = 0; i < n; i++) {
    if (!deck.length) {
      if (discard.length <= 1) break;
      const top = discard.pop();
      const recycles = melanger(discard, rng);
      discard.length = 0;
      discard.push(top);
      deck.push(...recycles);
    }
    if (deck.length) prises.push(deck.pop());
  }
  return prises;
}

/** Couleur la plus présente dans une main (pour l'IA quand elle joue un Joker / +4). */
export function meilleureCouleur(hand, rng = Math.random) {
  const compte = { r: 0, y: 0, g: 0, b: 0 };
  for (const c of hand) if (c.c !== 'w') compte[c.c] += 1 + (pointsCarte(c) >= 20 ? 0.25 : 0);
  let max = -1, best = [];
  for (const col of COULEURS) {
    if (compte[col] > max) { max = compte[col]; best = [col]; }
    else if (compte[col] === max) best.push(col);
  }
  return best[Math.floor(rng() * best.length)] || 'r';
}

/**
 * Choisit le prochain coup d'un bot UNO :
 * - `{ type: 'uno' }` si besoin de crier UNO avant de poser son avant-dernière carte
 * - `{ type: 'play', id, color? }` si une carte jouable existe
 * - `{ type: 'pass' }` si le bot a pioché et décide de passer (en pratique il joue si possible)
 * - `{ type: 'draw' }` sinon
 */
export function choisirCoupBot({ hand, top, color, pendingDraw, cumul, drawnId, nextCount = 7, level = 'malin', unoCalled = false }, rng = Math.random) {
  const jouables = hand.filter((c) => peutJouer(c, top, color, pendingDraw, cumul, drawnId));
  if (!jouables.length) return drawnId ? { type: 'pass' } : { type: 'draw' };

  // Avant de jouer l'avant-dernière carte, crier UNO (en mode « cool », oublie 25 % du temps ; en « malin », 8 %).
  if (hand.length === 2 && !unoCalled) {
    const oubli = level === 'cool' ? 0.25 : 0.08;
    if (rng() >= oubli) return { type: 'uno' };
  }

  let choix;
  if (level === 'cool') {
    choix = jouables[Math.floor(rng() * jouables.length)];
  } else {
    // Stratégie maligne :
    // 1. Si le joueur suivant a <= 2 cartes, privilégier +4, +2, Passer, Inversion.
    // 2. Sinon, garder les Wild/+4 en réserve et jouer la carte colorée de plus haute valeur (ou de la couleur majoritaire).
    const menace = nextCount <= 2;
    const compteCol = { r: 0, y: 0, g: 0, b: 0 };
    for (const c of hand) if (c.c !== 'w') compteCol[c.c]++;
    const score = (c) => {
      let sc = pointsCarte(c);
      if (c.c === 'w') {
        sc = menace && c.v === '+4' ? 95 : (hand.length <= 2 ? 60 : -15);
      } else {
        sc += compteCol[c.c] * 3;
        if (menace && (c.v === '+2' || c.v === 'skip' || c.v === 'rev')) sc += 50;
      }
      return sc + rng() * 2;
    };
    choix = jouables.slice().sort((a, b) => score(b) - score(a))[0];
  }

  if (choix.c === 'w') {
    const reste = hand.filter((c) => c.id !== choix.id);
    return { type: 'play', id: choix.id, color: meilleureCouleur(reste, rng) };
  }
  return { type: 'play', id: choix.id };
}
