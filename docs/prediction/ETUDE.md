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

## La course des radeaux : PAS FAIT (étude)

Mesures d'une simulation jetable (non gardée dans le dépôt : vrai `pasRadeau`, faux réseau ; radeau seul à bord, puis à 2 avec un coéquipier dont
le téléphone ignore les gestes ; écart de position du radeau à ce que le joueur a demandé, en mètres ; 14 parties de 14 s, parcours du début) :

| Réseau simulé | Seul : sans → avec | À 2 : sans → avec |
|---|---|---|
| direct très bon | 0,43 → 0,07 m | 0,49 → 0,24 m |
| direct sur mobile | 0,76 → 0,20 m | 0,89 → 0,53 m |
| relais | 2,7 → 1,4 m | 2,7 → 1,8 m |

Recalages : ≈ 0,05 à 0,28 m/s de mouvement parasite, aucun saut de plus de 2,5 m. Coût de calcul du rejeu : 3 à 7 µs par pas dans Node
(≈ 80 à 225 pas par seconde simulée) : négligeable.

**Plan** (même méthode que La conquête) :
- Hôte : ajouter à chaque paquet `rdx-w` d'un joueur l'accusé `a: { q, d }` (dernière commande reçue, depuis combien de temps du monde).
- Téléphone : garder les commandes envoyées (`{ x, p, n, q }`), copier SA ligne du paquet (`paquetLigne` donne tout : x, z, a, vx, vz, w, s, idx, cp,
  joueurs [angle, rouge, pète, glisse, bloqué]), rejouer `pasRadeau` (tel quel) de `envoi + d` à maintenant, avec **ses** commandes et ceux des
  coéquipiers figés à leur état du paquet ; recaler en douceur ; recaler d'un coup après un éclatement ou un retour au dernier point.
- **Découverte** : les obstacles qui bougent (rondin, portes…) sont dessinés au temps du monde AFFICHÉ (retard ≈ 0,1 s en direct, 0,5 à 0,7 s par
  le relais, d'après le code : retard du lecteur + trajet de la commande), alors que ce qui te tue est évalué plus tard : tu cales ton passage sur
  une image périmée. Avec la prédiction on dessine les obstacles au temps du monde où la commande agira (`w.t` prédit = temps de l'hôte + trajet
  aller) ; ils sont des fonctions du temps (`formes(o, t, …)`), donc gratuit. Calcul, pas mesure sur vrai réseau.
- Sons et jauge : le pet, les fesses qui rougissent et le hippo suivent l'état prédit : réponse immédiate.
- Pièges prévus : coéquipiers (leurs gestes inconnus : l'écart double), `attend` / `appuis` absents du paquet, événements `boom` / `plouf` /
  `choc` qui viennent de l'hôte (le radeau éclate à sa place chez l'hôte, un peu derrière le radeau prédit), `lecteurMonde` qui rend un objet
  partagé (écrire la ligne prédite dans `W.lanes[k]` à chaque image et `W.t`), `evn` / sons.
- À ne faire que sur demande de l'utilisateur, après avoir essayé La conquête en vrai.
