# Serveur TURN d'Ambiance : mode d'emploi

> **État (21 décembre 2026) : en place.** Le Worker `ambiance-turn` a été créé dans ton compte Cloudflare (avec un jeton d'API que tu as
> fabriqué et donné par la carte sécurisée) et son adresse est dans `CONFIG.turnUrl` (`js/config.js`). Le reste de ce fichier décrit
> comment le refaire à la main (autre compte, autre Worker) et comment tout vérifier. **Pense à supprimer le jeton d'API** chez
> Cloudflare (Mon profil → Jetons d'API) : il ne sert plus. Le Worker et la clé TURN, eux, restent.

## À quoi ça sert
En ligne, les téléphones essaient d'abord de se parler **directement** (WebRTC). Sur un réseau mobile « strict » (4G / 5G
de certains opérateurs, Wi-Fi d'entreprise…), ça échoue souvent : le téléphone retombe sur le **relais** (un serveur public),
plus lent (≈ 190 ms + le délai du serveur, contre ≈ 110-130 ms en direct), ce qui se sent dans La conquête, La course des
radeaux et Diep.io (point orange sur le ⋯ de la manette). Un serveur **TURN** est le secours de la liaison directe : la
liaison reste une vraie liaison WebRTC (canal rapide, flux à 20 images/s), seulement acheminée par un serveur de Cloudflare.

**Ce n'est pas une garantie de moins de retard** : ça ne change rien pour les téléphones déjà en direct (point vert).
Il aide seulement ceux qui passent aujourd'hui par le relais. Retard attendu avec TURN : celui du direct + quelques dizaines
de millisecondes (estimation, jamais mesurée en vrai).

## Comment ça marche
Le site est statique (GitHub Pages) : une clé TURN ne peut pas être écrite dans la page, tout le monde la verrait. Un petit
**Worker** Cloudflare (`worker.js`, à côté de ce fichier) garde la clé en secret, demande à Cloudflare des identifiants
valables 24 h et les donne à l'appli (`js/online/turn.js`), qui les passe à PeerJS. Rien n'est demandé tant que
`CONFIG.turnUrl` (`js/config.js`) est vide : **sans réglage, l'appli est exactement comme avant**.

L'appli ne fait jamais attendre pour ça : demande en fond (2,5 s au plus), mémorisée dans le téléphone, et si le Worker ne
répond pas ou plante, on garde les serveurs STUN d'avant, sans message d'erreur.

## Ce que ça coûte (à vérifier sur ta page de facturation Cloudflare)
- Tarif de Cloudflare Realtime TURN : **0,05 $ par Go** envoyé par Cloudflare vers les téléphones (le trafic entrant n'est pas compté).
- Les pages de tarifs parlent de **1 000 Go gratuits par mois**, partagés avec le SFU. La page TURN dit seulement « gratuit avec le
  SFU, sinon 0,05 $/Go » : **je n'ai pas pu confirmer que le quota gratuit vaut pour TURN seul**.
- La page produit dit « sans carte bancaire » ; **non vérifié** : Cloudflare peut en demander une à l'inscription ou à l'activation de TURN.
- Estimation (pas une mesure) : ≈ 10 Ko/s par joueur dont la liaison passe par TURN, soit ≈ 55 Mo par heure et par joueur,
  ≈ 0,3 centime de l'heure ; 1 000 heures-joueur par mois ≈ 2,75 $. Seuls les téléphones qui ont VRAIMENT besoin de TURN en consomment.
- Le Worker lui-même (offre gratuite des Workers : 100 000 requêtes par jour) ne coûte rien à cette échelle.

## Mise en place (une fois, ≈ 15 minutes)
Les noms des menus de Cloudflare changent de temps en temps : si un nom ne correspond pas, cherche le mot-clé.

1. **Compte** : crée un compte sur <https://dash.cloudflare.com/sign-up> (gratuit).
2. **Clé TURN** : dans le tableau de bord, menu **Realtime** (ou « Media » → « Realtime »), onglet **TURN Server** → **Create**.
   Donne-lui un nom (« ambiance »). Cloudflare affiche un **Key ID** et un **API token** : le token n'est montré **qu'une seule
   fois**, note-le (gestionnaire de mots de passe), ne l'envoie à personne.
3. **Worker** : **Workers & Pages** → **Create** → **Create Worker** (modèle « Hello World ») → nom `ambiance-turn` → **Deploy**,
   puis **Edit code** : remplace tout le code par le contenu de `docs/turn/worker.js` → **Deploy**.
4. **Réglages du Worker** : ton Worker → **Settings** → **Variables and Secrets** → **Add** :
   - `TURN_KEY_ID` : type **Text**, valeur = le Key ID ;
   - `TURN_KEY_API_TOKEN` : type **Secret**, valeur = l'API token.
   Puis **Deploy**. (Facultatif : `ORIGINES`, Text, sites autorisés séparés par des virgules ; par défaut `https://ambiance.cheff.ch`.)
5. **Essai** (dans un terminal ; mets l'adresse de ton Worker, visible en haut de sa page, de la forme
   `https://ambiance-turn.<ton-compte>.workers.dev`) :
   ```bash
   curl -s -H "Origin: https://ambiance.cheff.ch" https://ambiance-turn.<ton-compte>.workers.dev/
   ```
   On doit voir du JSON avec `iceServers` (une adresse `turn:…`, un `username`, un `credential`) et `ttl`. Sans l'en-tête
   `Origin`, le Worker répond « origine refusée » : c'est voulu.
6. **Brancher l'appli** : donne à Claude **uniquement l'adresse publique du Worker** (jamais l'API token). Il l'écrit dans
   `CONFIG.turnUrl` de `js/config.js`, régénère le service worker (`node scripts/gen-sw.mjs`) et publie.

## Vérifier en vrai
Deux téléphones, l'un sur le Wi-Fi, l'autre en 4G / 5G (partage de connexion éteint) : crée un salon sur l'un, rejoins avec l'autre,
lance La conquête. Ouvre le menu ⋯ du salon :
- **« direct (via TURN) »** (chez l'hôte) ou **« directe, acheminée par un serveur TURN »** (chez le joueur) : TURN sert, c'est ce qu'on voulait ;
- **« direct »** : le téléphone n'avait pas besoin de TURN ;
- **« relais »** alors que TURN est branché : TURN n'a pas été atteint (4G qui bloque aussi TURN, Worker mal réglé, quota…). Dis-le-moi avec le
  détail du menu : on regardera.

## Sécurité et limites
- Les identifiants sont **publics par nature** : n'importe qui qui ouvre le site peut les obtenir (ils durent 24 h). Le Worker
  vérifie l'en-tête `Origin` (seul `https://ambiance.cheff.ch` est accepté), mais un programme peut mentir sur l'`Origin` : ce n'est
  pas un vrai verrou. Le risque, c'est que quelqu'un use ton quota TURN. À surveiller : l'usage dans le tableau de bord Cloudflare
  (ajoute une alerte de facturation). Si ça dérape : supprime la clé TURN et crée-en une autre (change les 2 variables du Worker).
- La clé TURN et son token ne sont **jamais** dans le dépôt ni dans la page : seulement dans les secrets du Worker.
- Pour tout couper : vide `turnUrl` dans `js/config.js` (l'appli redevient exactement comme avant), ou supprime le Worker.

## Ce qui est testé (et ce qui ne l'est pas)
Testé (sans Cloudflare ni TURN réel) : `tests/unit/turn.test.mjs` (demande en fond, cache, pause après échec, délai, nettoyage de la
réponse), `tests/unit/turn-worker.test.mjs` (le Worker, avec un faux Cloudflare), `tests/relay/turn.test.cjs` (vraie liaison
PeerJS / WebRTC entre onglets : les identifiants arrivent dans la configuration de l'hôte et du joueur ; Worker lent, en panne ou
injoignable = rien n'est retardé ; menu ⋯ « via TURN » avec des statistiques simulées).
**Non testé** : une vraie liaison par un vrai serveur TURN (le bac à sable n'a ni UDP ni accès à Cloudflare), l'API de Cloudflare
elle-même (le Worker essaie `generate-ice-servers` puis `generate` parce que la doc et les exemples ne s'accordent pas), le
quota gratuit, l'effet réel sur le retard.
