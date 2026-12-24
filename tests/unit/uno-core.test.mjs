// Tests unitaires de la logique UNO (js/uno-core.js) : paquet officiel de 108 cartes,
// règles de pose, cumul +2/+4, recyclage de la pioche, points officiels, tri et IA.
import { createRequire } from 'node:module';
import {
  COULEURS, creerPaquet, pointsCarte, pointsManche, trierMain,
  nomCarte, peutJouer, piocherCartes, meilleureCouleur, choisirCoupBot,
  estChiffre, peutEnchainer, peutCrierUno,
} from '../../js/uno-core.js';
const { check, done } = createRequire(import.meta.url)('../lib/check.cjs');

// 1. Paquet officiel de 108 cartes (et 216 pour 2 paquets)
const deck = creerPaquet(1);
check(deck.length === 108, 'paquet officiel : 108 cartes', deck.length);
const parVal = (v) => deck.filter((c) => c.v === v).length;
check(parVal('0') === 4 && parVal('5') === 8 && parVal('skip') === 8 && parVal('rev') === 8 && parVal('+2') === 8 && parVal('wild') === 4 && parVal('+4') === 4,
  'composition exacte du paquet UNO (4×0, 8×chiffres/spéciales, 4×Joker, 4×+4)');
check(new Set(deck.map((c) => c.id)).size === 108, 'identifiants uniques pour chaque carte');
check(creerPaquet(2).length === 216, 'double paquet : 216 cartes');

// 2. Règles de pose (peutJouer)
const topR5 = { id: 1, c: 'r', v: '5' };
check(peutJouer({ id: 2, c: 'r', v: '9' }, topR5, 'r'), 'même couleur jouable');
check(peutJouer({ id: 3, c: 'b', v: '5' }, topR5, 'r'), 'même valeur jouable');
check(peutJouer({ id: 4, c: 'w', v: 'wild' }, topR5, 'r'), 'Joker toujours jouable');
check(peutJouer({ id: 5, c: 'w', v: '+4' }, topR5, 'r'), '+4 toujours jouable');
check(!peutJouer({ id: 6, c: 'b', v: '9' }, topR5, 'r'), 'couleur et valeur différentes refusées');

// Après un Joker ayant choisi Vert
const topWild = { id: 10, c: 'w', v: 'wild' };
check(peutJouer({ id: 11, c: 'g', v: '3' }, topWild, 'g') && !peutJouer({ id: 12, c: 'r', v: '3' }, topWild, 'g'),
  'après un Joker, seule la couleur choisie (ou un autre Joker) passe');

// Cumul +2 / +4
const topP2 = { id: 20, c: 'y', v: '+2' };
const topP4 = { id: 21, c: 'w', v: '+4' };
check(peutJouer({ id: 22, c: 'b', v: '+2' }, topP2, 'y', 2, true), 'cumul : +2 sur +2 autorisé');
check(peutJouer({ id: 23, c: 'w', v: '+4' }, topP2, 'y', 2, true), 'cumul : +4 sur +2 autorisé');
check(!peutJouer({ id: 24, c: 'y', v: '7' }, topP2, 'y', 2, true), 'cumul : carte normale refusée sur pile +2');
check(!peutJouer({ id: 25, c: 'b', v: '+2' }, topP4, 'r', 4, true), 'cumul : +2 refusé sur pile +4');
check(peutJouer({ id: 26, c: 'w', v: '+4' }, topP4, 'r', 4, true), 'cumul : +4 sur +4 autorisé');
check(!peutJouer({ id: 22, c: 'b', v: '+2' }, topP2, 'y', 2, false), 'sans cumul : impossible de répondre à une pile +2');

// Restriction drawnId (après pioche d'1 carte jouable)
check(peutJouer({ id: 77, c: 'r', v: '2' }, topR5, 'r', 0, true, 77), 'drawnId : la carte piochée est jouable');
check(!peutJouer({ id: 78, c: 'r', v: '3' }, topR5, 'r', 0, true, 77), 'drawnId : une autre carte de la main est bloquée');

// 3. Recyclage automatique de la pioche
const petitDeck = [{ id: 1, c: 'r', v: '1' }];
const defausse = [{ id: 2, c: 'b', v: '2' }, { id: 3, c: 'g', v: '3' }, { id: 4, c: 'y', v: '4' }];
const prises = piocherCartes(petitDeck, defausse, 3);
check(prises.length === 3 && defausse.length === 1 && defausse[0].id === 4,
  'recyclage : pioche vide remélangée depuis la défausse en gardant le sommet');

// 4. Points officiels & tri
check(pointsCarte({ c: 'r', v: '7' }) === 7 && pointsCarte({ c: 'b', v: 'skip' }) === 20 && pointsCarte({ c: 'w', v: '+4' }) === 50,
  'barème officiel UNO (0-9 = valeur, spéciales = 20, Joker/+4 = 50)');
const pts = pointsManche({
  A: [],
  B: [{ c: 'r', v: '9' }, { c: 'b', v: '+2' }],
  C: [{ c: 'w', v: '+4' }],
}, 'A');
check(pts === 79, 'points de manche = somme des mains adverses (9 + 20 + 50 = 79)', pts);

const tri = trierMain([{ id: 1, c: 'w', v: '+4' }, { id: 2, c: 'g', v: '9' }, { id: 3, c: 'r', v: '2' }, { id: 4, c: 'r', v: '0' }]);
check(tri.map((c) => c.id).join(',') === '4,3,2,1', 'tri par couleur puis valeur');
check(nomCarte({ c: 'r', v: 'skip' }) === 'Passer Rouge' && nomCarte({ c: 'w', v: '+4' }, 'b') === '+4 (Bleu)', 'libellés français des cartes');

// 5. IA bot
check(meilleureCouleur([{ c: 'b', v: '3' }, { c: 'b', v: '8' }, { c: 'r', v: '1' }]) === 'b', 'meilleureCouleur choisit la couleur majoritaire');
const coupUno = choisirCoupBot({
  hand: [{ id: 1, c: 'r', v: '4' }, { id: 2, c: 'g', v: '8' }],
  top: topR5, color: 'r', pendingDraw: 0, cumul: true, drawnId: 0, level: 'malin', unoCalled: false,
}, () => 0.5);
check(coupUno.type === 'uno', 'bot crie UNO avant de poser son avant-dernière carte', coupUno);

const coupWild = choisirCoupBot({
  hand: [{ id: 1, c: 'w', v: 'wild' }, { id: 2, c: 'g', v: '8' }],
  top: topR5, color: 'r', pendingDraw: 0, cumul: true, drawnId: 0, level: 'malin', unoCalled: true,
}, () => 0.5);
check(coupWild.type === 'play' && coupWild.id === 1 && COULEURS.includes(coupWild.color) && coupWild.color === 'g',
  'bot joue un Joker et choisit sa meilleure couleur', coupWild);

const coupPioche = choisirCoupBot({
  hand: [{ id: 1, c: 'b', v: '9' }],
  top: topR5, color: 'r', pendingDraw: 0, cumul: true, drawnId: 0, level: 'malin', unoCalled: false,
});
check(coupPioche.type === 'draw', 'bot pioche quand aucune carte n\'est jouable');

// 6. Enchaînement même chiffre (option `memeChiffre`)
check(estChiffre({ c: 'r', v: '0' }) && estChiffre({ c: 'b', v: '9' }) && !estChiffre({ c: 'r', v: '+2' }) && !estChiffre({ c: 'w', v: 'wild' }),
  'estChiffre reconnaît uniquement les chiffres 0 à 9');
const mainPair = [{ id: 1, c: 'r', v: '7' }, { id: 2, c: 'b', v: '7' }, { id: 3, c: 'g', v: '3' }];
check(!peutEnchainer(mainPair, mainPair[0], false) && peutEnchainer(mainPair, mainPair[0], true),
  'peutEnchainer respecte l\'option memeChiffre');
check(!peutEnchainer(mainPair, mainPair[2], true),
  'peutEnchainer refuse un chiffre unique');
check(!peutEnchainer([{ id: 1, c: 'r', v: 'skip' }, { id: 2, c: 'b', v: 'skip' }], { id: 1, c: 'r', v: 'skip' }, true),
  'peutEnchainer refuse les cartes spéciales');
check(!peutCrierUno(mainPair, false) && peutCrierUno(mainPair, true),
  'peutCrierUno autorise UNO avant un enchaînement qui laisse 1 carte');
check(!peutCrierUno([{ id: 1, c: 'r', v: '7' }, { id: 2, c: 'b', v: '7' }, { id: 3, c: 'g', v: '3' }, { id: 4, c: 'y', v: '4' }], true),
  'peutCrierUno refuse UNO si l\'enchaînement laisse plus d\'1 carte');

const botChainUno = choisirCoupBot({
  hand: [{ id: 1, c: 'r', v: '5' }, { id: 2, c: 'g', v: '5' }, { id: 3, c: 'g', v: '9' }],
  top: topR5, color: 'r', pendingDraw: 0, cumul: true, drawnId: 0, level: 'malin', unoCalled: false, memeChiffre: true,
}, () => 0.5);
check(botChainUno.type === 'uno', 'bot crie UNO avant d\'enchaîner un double qui lui laisse 1 carte', botChainUno);

const botChain = choisirCoupBot({
  hand: [{ id: 1, c: 'r', v: '5' }, { id: 2, c: 'g', v: '5' }, { id: 3, c: 'g', v: '9' }],
  top: topR5, color: 'r', pendingDraw: 0, cumul: true, drawnId: 0, level: 'malin', unoCalled: true, memeChiffre: true,
}, () => 0.5);
check(botChain.type === 'play' && Array.isArray(botChain.ids) && botChain.ids.join(',') === '1,2',
  'bot enchaîne les cartes du même chiffre en terminant par la couleur majoritaire restante', botChain);

const botChainTri = choisirCoupBot({
  hand: [{ id: 1, c: 'r', v: '5' }, { id: 2, c: 'b', v: '5' }, { id: 3, c: 'g', v: '5' }, { id: 4, c: 'b', v: '2' }, { id: 5, c: 'b', v: '8' }],
  top: topR5, color: 'r', pendingDraw: 0, cumul: true, drawnId: 0, level: 'malin', unoCalled: false, memeChiffre: true,
}, () => 0.5);
check(botChainTri.type === 'play' && botChainTri.ids.length === 3 && botChainTri.ids[2] === 2,
  'bot enchaîne un triple 5 en terminant sur Bleu (couleur restante majoritaire)', botChainTri);

done();
