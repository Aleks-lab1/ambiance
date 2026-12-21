# Prédiction du joueur : étude et état (21 décembre 2026)

Demande de l'utilisateur : « à 3 sur Paper.io et La course des radeaux en ligne, ça laggait énormément ». Les causes mesurées sont dans
`CLAUDE.md` (« Lag des jeux en temps réel »). Ce document garde l'étude de la **prédiction du joueur** : afficher tout de suite son propre
personnage (ou radeau), puis le recaler quand l'hôte répond.

## Ce que la prédiction change, et ne change pas

- **Change** : ce que CE téléphone dessine de MON personnage. Il répond tout de suite à mon pouce au lieu d'attendre l'aller-retour réseau
  et le retard du lissage du flux.
- **Ne change pas** : la partie. L'hôte garde la vérité et applique toujours mes commandes après le trajet aller (≈ 25 ms en direct, ≈ 170 ms
  par le relais) : l'hôte garde un petit avantage. Les autres joueurs restent dessinés avec leur retard (≈ 0,1 s en direct, 0,3 s par le relais).
- **Quand l'hôte contredit** (mort, éclatement, poussée) : léger recalage, ou mort vue un peu après avoir dépassé le point fatal.

## La conquête : FAIT (21 décembre 2026)

Code : `deplacer` et `predicteur` de `js/conquete-core.js`, branchés dans `js/online/conquete.js`. Détail et pièges : `CLAUDE.md`, « La conquête »,
bullet « Prédiction du joueur ». Mesure : `node tests/outils/prediction.mjs` (vrai moteur, faux réseau, joueur simulé ; **pas** un vrai réseau).

Écart entre le personnage dessiné et ce que le joueur a demandé (unités ; 1 case = 1,73 u ; vitesse à fond 7 u/s ; joueur qui tourne le pouce
en continu, 3 robots autour) :

| Réseau simulé | Sans prédiction | Avec prédiction | Recalage en cours (95 %) |
|---|---|---|---|
| direct très bon (≈ 25 ms par sens) | 0,98 u (≈ 140 ms) | 0,06 u (≈ 8 ms) | 0,10 u |
| direct sur mobile (≈ 55 ms par sens) | 1,36 u (≈ 195 ms) | 0,15 u (≈ 22 ms) | 0,16 u |
| relais (≈ 170 ms par sens) | 3,58 u (≈ 510 ms) | 0,67 u (≈ 95 ms) | 0,37 u |
| relais chargé (flux 1/7 s) | 3,92 u (≈ 560 ms) | 0,82 u (≈ 116 ms) | 0,35 u |

Joueur qui change de direction d'un coup (plus dur à suivre : le freinage des envois compte) : 0,88 → 0,15 u (direct très bon), 1,30 → 0,45 u
(direct mobile), 2,98 → 1,16 u (relais). Dans tous les cas, **aucun saut brusque**.

Ce qui reste : l'irrégularité du réseau (les commandes arrivent chez l'hôte à des instants irréguliers : c'est la vraie partie qui en dépend,
aucun téléphone ne peut la cacher), et la traînée / le territoire qui viennent toujours de l'hôte (le personnage court devant sa traînée).

**À confirmer en vrai** : le ressenti sur de vrais téléphones et réseaux, les seuils `PREDICTION` (`lissage` 0,12 s, `saut` 4 u, `silence` 1 s).

## La course des radeaux : FAIT (21 décembre 2026)

Code : `predicteurRadeau` de `js/radeaux-core.js` (physique `pasRadeau` **telle quelle**), accusé `a: { q, d }` ajouté par l'hôte à chaque `rdx-w`
(`envoyerFlux` de `js/online/radeaux.js`), branchement dans `mount` (`mondeIci`, `envoyer`, `onMessage`, `update`). Détail et pièges : `CLAUDE.md`,
« La course des radeaux », bullet « Prédiction du joueur ». Mesure : `node tests/outils/prediction-radeaux.mjs` (vrai `pasRadeau`, vrai lecteur, vrai
prédicteur, faux réseau ; **pas** un vrai réseau).

Écart du radeau dessiné à ce que le joueur a demandé (médiane, en mètres ; 14 parties de 12 à 14 s, début du parcours, le joueur glisse par à-coups et
pète par périodes) :

| Réseau simulé | Seul : sans → avec | À 2 : sans → avec |
|---|---|---|
| direct très bon (≈ 25 ms par sens) | 0,39 → 0,00 m | 0,33 → 0,10 m |
| direct sur mobile (≈ 55 ms par sens) | 0,79 → 0,13 m | 0,64 → 0,29 m |
| relais (≈ 170 ms par sens) | 2,10 → 0,36 m | 1,45 → 0,60 m |
| relais chargé (flux 1/7 s) | 1,64 → 0,40 m | 1,53 → 0,69 m |

**À deux, le gain est moindre** : ce que fait le coéquipier pendant le trajet est inconnu de ce téléphone (rejeu avec le coéquipier figé tel que l'hôte
le dit). Mesure de la **prévision** (le radeau dessiné comparé à l'état que l'hôte aura vraiment au temps du monde annoncé) : écart moyen de 4 à 9 cm,
p95 de 11 à 30 cm, recalage en cours p95 ≤ 0,16 m, **aucun saut brusque** : le téléphone devine bien ce que l'hôte fera de ses commandes.

**Obstacles qui bougent** : dessinés avant au temps retardé du lecteur (−107 à −480 ms par rapport à l'hôte), maintenant au temps où les commandes
agiront (+53 à +206 ms : temps de l'hôte + trajet aller) ; ce qu'on voit est ce que l'hôte évaluera. Le rejeu coûte 3 à 7 µs par pas (Node).

**Piège de mesure** : un monde « oracle » (commandes sans délai) diverge de l'hôte de façon chaotique après un rebond ou une collision (queue p95 de
2 à 5 m sans rapport avec la prédiction) : juger sur la médiane et sur la prévision.

**À confirmer en vrai** : le ressenti sur de vrais téléphones et réseaux, les seuils `PREDICTION_RADEAU` (`lissage` 0,1 s, `saut` 3 m, `silence` 1 s),
l'éclatement vu avec un vrai retard (le radeau s'arrête juste avant la pique en attendant l'hôte, ≈ un aller-retour).
