// Téléphone dessiné : idées de phrases à faire dessiner (bouton « Une idée »), rangées par thèmes.
// Le chef choisit le thème au lancement (ou « Tout mélanger »). Phrases courtes, faciles à dessiner, pas de nom
// de personnage d'un film ou d'une marque (contes et fables : oui, ils appartiennent à tout le monde).
export const THEMES = [
  {
    id: 'animaux', name: 'Animaux', emoji: '🐾', ideas: [
      'Un chat qui fait du ski', 'Une vache qui fait du skateboard', 'Un ours qui fait un selfie', 'Un éléphant caché derrière un arbre',
      'Une girafe qui porte une cravate', 'Un canard qui joue de la guitare', 'Un singe qui vole des lunettes', 'Un mouton qui compte des humains pour dormir',
      'Un hérisson qui fait un câlin à un ballon', 'Une poule qui pond un œuf en or', 'Un chien qui fait la vaisselle', 'Un koala accro à son téléphone',
      'Une baleine dans un aquarium trop petit', 'Un coq qui sonne le réveil', 'Un pigeon qui vole une frite', 'Un crocodile qui se brosse les dents',
      'Un gorille en tutu', 'Un chat qui joue de la batterie', 'Une tortue avec un jetpack', 'Un poulpe qui fait le ménage',
      'Un hamster dans une fusée', 'Un mouton qui tricote un pull', 'Un panda qui fait du karaoké', 'Un chameau dans un ascenseur',
      'Un perroquet au tribunal', 'Un serpent qui fait du hula hoop', 'Un cochon qui fait de la plongée', 'Un escargot qui gagne une course',
      'Une fourmi qui porte un éléphant', 'Un lion chez le coiffeur', 'Une souris qui fait peur à un éléphant', 'Un hibou qui lit le journal',
      'Un flamant rose qui tombe de son unique patte', 'Un kangourou qui range ses courses dans sa poche', 'Une araignée sur une balançoire', 'Un paresseux qui court un marathon',
      'Un zèbre qui repeint ses rayures', 'Un castor qui construit une maison', 'Une méduse en boîte de nuit', 'Un chien qui promène son maître',
      'Un ver de terre qui fait un nœud', 'Une vache qui saute à la corde',
    ],
  },
  {
    id: 'metiers', name: 'Métiers', emoji: '👷', ideas: [
      'Un pompier qui sauve un chat dans un arbre', 'Un prof qui s\'endort pendant son cours', 'Un plombier dans une machine à laver', 'Un pompier qui a peur du feu',
      'Un magicien qui rate son tour', 'Un DJ qui mixe avec des crêpes', 'Un astronaute qui promène son chien', 'Un dentiste qui a peur des dents',
      'Un facteur poursuivi par un chien', 'Un cuisinier qui fait sauter une crêpe au plafond', 'Un policier qui fait traverser des canards', 'Une coiffeuse qui rate une coupe',
      'Un chirurgien qui opère un nounours', 'Un pilote d\'avion qui a le vertige', 'Un boulanger qui fait une baguette géante', 'Un jardinier qui taille une haie en forme de dinosaure',
      'Un vétérinaire qui soigne le cou d\'une girafe', 'Un photographe qui prend un lion en photo', 'Un peintre qui repeint la tour Eiffel', 'Une maîtresse devant une classe de singes',
      'Un caissier débordé au supermarché', 'Un livreur à vélo sous la pluie', 'Un laveur de vitres en haut d\'un gratte-ciel', 'Un mécanicien qui répare une fusée',
      'Un serveur qui fait tomber son plateau', 'Un chauffeur de bus perdu dans le désert', 'Un apiculteur couvert d\'abeilles', 'Un pêcheur qui attrape une botte',
      'Un médecin qui ausculte un robot', 'Un archéologue qui trouve un os de dinosaure', 'Un détective avec une loupe géante', 'Un musicien dans le métro',
      'Un clown qui travaille dans un bureau', 'Un chef d\'orchestre qui dirige des poules', 'Une hôtesse de l\'air dans un avion en papier', 'Un bûcheron qui coupe un brocoli géant',
      'Un fermier qui fait un câlin à son tracteur', 'Un maître-nageur qui sauve un canard en plastique', 'Un présentateur météo emporté par le vent', 'Un pharmacien sous une montagne de boîtes',
    ],
  },
  {
    id: 'table', name: 'À table', emoji: '🍕', ideas: [
      'Une banane qui conduit une voiture', 'Une pizza qui fait du yoga', 'Un hamburger qui pleure', 'Un gâteau d\'anniversaire qui explose',
      'Un gâteau qui fuit des enfants', 'Une citrouille qui fait du karaoké', 'Un œuf qui saute en parachute', 'Une carotte qui joue à cache-cache dans la soupe',
      'Un plat de spaghettis qui attaque une ville', 'Une tomate qui rougit de honte', 'Un croissant qui fait de la musculation', 'Une baguette utilisée comme épée',
      'Une piscine remplie de chocolat', 'Un oignon qui fait pleurer tout le monde', 'Un brocoli déguisé en arbre', 'Une glace qui fond dans le désert',
      'Un sushi qui fait du surf', 'Un cornichon qui se marie avec une olive', 'Une raclette sur la plage', 'Un poulet rôti qui s\'enfuit du four',
      'Un ananas avec des lunettes de soleil', 'Une crêpe qui sert de couverture', 'Un sandwich plus grand qu\'une maison', 'Un champignon qui sert de parapluie',
      'Des petits pois qui dorment dans leur cosse', 'Un chou-fleur qui se coiffe', 'Une pastèque qui joue au bowling', 'Des frites qui font la queue au cinéma',
      'Une saucisse qui fait la sieste dans son pain', 'Un fromage qui pue tellement que les mouches tombent', 'Un bonbon qui se cache des dents', 'Une soupe qui fait des vagues',
      'Un donut qui sert de bouée', 'Une pomme avec un ver qui lit un livre', 'Un yaourt qui fait de la trottinette', 'Un citron qui fait la grimace',
      'Une tarte à la crème lancée sur un prof', 'Un muffin qui fait un discours', 'Une frite qui prend un bain de ketchup', 'Une fondue au fromage qui déborde',
    ],
  },
  {
    id: 'sport', name: 'Sport', emoji: '⚽', ideas: [
      'Un footballeur qui marque contre son camp', 'Un éléphant qui fait du patin à glace', 'Une girafe qui joue au basket', 'Un ours qui fait de la boxe',
      'Un poisson qui fait du vélo', 'Un pingouin qui fait du surf', 'Une grand-mère qui fait du skate', 'Un gardien de but qui dort dans sa cage',
      'Un sumo sur une trottinette', 'Un plongeur qui fait un gros plat', 'Un cycliste sur un vélo minuscule', 'Un match de tennis avec une pastèque',
      'Un marathon de tortues', 'Un skieur qui déclenche une avalanche', 'Une équipe de foot de poules', 'Un haltérophile qui soulève une voiture',
      'Un arbitre qui siffle un oiseau', 'Un nageur couvert de bouées', 'Un golfeur qui envoie sa balle dans la soupe', 'Un saut à la perche par-dessus un immeuble',
      'Un pingouin gardien de but', 'Une course en sac de pommes de terre', 'Un catcheur qui fait un câlin à son adversaire', 'Un basketteur minuscule qui veut marquer',
      'Un rugbyman qui court avec un œuf', 'Un karatéka qui casse une planche avec la tête', 'Un surfeur sur une vague géante', 'Un patineur qui rate sa figure',
      'Un cheval qui saute par-dessus son cavalier', 'Des quilles de bowling qui s\'enfuient', 'Un match de ping-pong entre deux robots', 'Une coupe géante qui écrase le gagnant',
      'Un tir à la corde contre un éléphant', 'Un plongeur qui saute dans un verre d\'eau', 'Une pom-pom girl dans la tempête', 'Un alpiniste au sommet d\'un gâteau',
      'Un boxeur avec des gants géants', 'Un prof de yoga qui s\'est fait un nœud', 'Un parachutiste accroché à un arbre', 'Un coureur qui court plus vite que son ombre',
    ],
  },
  {
    id: 'vacances', name: 'Vacances', emoji: '🏖️', ideas: [
      'Un pingouin en vacances à la plage', 'Un yéti qui prend un coup de soleil', 'Un sapin de Noël en maillot de bain', 'Une momie qui se fait bronzer',
      'Un château de sable attaqué par un crabe', 'Une valise trop pleine qui explose', 'Un touriste qui retient la tour de Pise', 'Une tente emportée par le vent',
      'Un bonhomme de neige qui fond au soleil', 'Un parasol qui s\'envole', 'Une famille entassée dans une toute petite voiture', 'Un crabe qui pince un orteil',
      'Un avion qui transporte des vaches', 'Une bouée canard trop grande', 'Un selfie devant un volcan qui explose', 'Un touriste perdu avec sa carte à l\'envers',
      'Un feu de camp sous la pluie', 'Un chameau qui porte une valise', 'Un pique-nique envahi par les fourmis', 'Un hamac qui se casse',
      'Une glace qui tombe dans le sable', 'Un surfeur sur une planche à repasser', 'Un avion qui part sans son pilote', 'Un hôtel construit dans un arbre',
      'Une carte postale qui parle', 'Un plongeur qui rencontre une sirène', 'Un pédalo en forme de cygne qui s\'envole', 'Un vacancier avec un coup de soleil en forme de lunettes',
      'Du ski nautique tiré par un dauphin', 'Une montgolfière au-dessus des nuages', 'Un tuba beaucoup trop long', 'Une piscine dans un avion',
      'Un randonneur avec un sac à dos énorme', 'Une serviette de plage volée par une mouette', 'Une cabane sur une île minuscule', 'Un vacancier enterré dans le sable',
      'Un douanier qui ouvre une valise pleine de chats', 'Un camping-car garé sur une falaise', 'Un téléski tiré par des chèvres', 'Des tongs qui partent toutes seules à la mer',
    ],
  },
  {
    id: 'magie', name: 'Monstres et magie', emoji: '🐉', ideas: [
      'Une licorne qui mange un kebab', 'Un fantôme qui a peur du noir', 'Un vampire chez le dentiste', 'Une sorcière qui passe l\'aspirateur',
      'Un zombie qui fait ses courses', 'Un dragon qui fait griller des chamallows', 'Un squelette qui boit un café', 'Une sirène dans le métro',
      'Un extraterrestre qui découvre la raclette', 'Un fantôme qui fait la lessive', 'Une sorcière qui rate sa potion', 'Un zombie qui fait du yoga',
      'Une licorne coincée dans un arc-en-ciel', 'Un dragon qui éteint des bougies d\'anniversaire', 'Un extraterrestre qui passe le permis', 'Un robot amoureux d\'un grille-pain',
      'Un loup-garou chez le toiletteur', 'Un génie qui sort d\'une bouteille de ketchup', 'Un sorcier qui transforme son prof en grenouille', 'Une fée qui a perdu sa baguette',
      'Un monstre sous le lit qui a peur des enfants', 'Un cyclope chez l\'opticien', 'Un fantôme qui joue à cache-cache', 'Un dragon enrhumé',
      'Une momie qui se déroule', 'Un elfe qui fait ses devoirs', 'Un troll sous un pont avec un parapluie', 'Un balai de sorcière en panne',
      'Un yéti qui fait un bonhomme de neige', 'Un monstre du lac qui fait coucou', 'Un vampire qui bronze à la plage', 'Une soucoupe volante qui enlève une vache',
      'Un ogre au régime', 'Un robot qui fait la cuisine', 'Une gargouille qui crache de l\'eau sur les passants', 'Un dragon qui garde un trésor de chaussettes',
      'Un fantôme coincé dans un mur', 'Un lapin qui sort d\'un chapeau trop petit', 'Un zombie qui perd son bras au bowling', 'Une sorcière qui fait du vélo sur son balai',
    ],
  },
  {
    id: 'contes', name: 'Contes et films', emoji: '🎬', ideas: [
      'Le Petit Chaperon rouge qui mange le loup', 'Cendrillon qui perd sa basket', 'Le grand méchant loup qui souffle sur une maison de paille', 'Pinocchio dont le nez pousse jusqu\'à la Lune',
      'Blanche-Neige qui refuse la pomme', 'Guillaume Tell qui rate la pomme', 'Un cowboy sur une tortue géante', 'Un pirate qui a le mal de mer',
      'Un super-héros coincé dans un ascenseur', 'Un super-héros qui fait sécher sa cape', 'Une princesse qui sauve le prince', 'Un chevalier sur une trottinette',
      'Un prince transformé en grenouille', 'Une princesse dont les cheveux servent de toboggan', 'Le Père Noël coincé dans la cheminée', 'Un film d\'horreur avec un nounours',
      'Un duel de cowboys avec des pistolets à eau', 'Une course-poursuite en caddie', 'Un espion caché dans une poubelle', 'Un naufragé sur une île avec un ballon pour ami',
      'Un monstre géant qui attaque une ville en carton', 'Une sirène qui veut des jambes', 'Le lièvre et la tortue sur la ligne d\'arrivée', 'Le corbeau qui fait tomber son fromage',
      'La cigale qui donne un concert', 'Le chat botté qui essaie des chaussures', 'Un tapis volant en panne', 'La Belle au bois dormant qui ronfle',
      'Le Titanic dans une baignoire', 'Un vaisseau spatial qui atterrit dans un champ de vaches', 'Un pirate dont le perroquet parle trop', 'Boucle d\'or dans le lit des ours',
      'Un tapis rouge pour un escargot', 'Un acteur qui oublie son texte', 'Un chevalier qui combat un moustique', 'Un roi qui fait la vaisselle',
      'Hansel et Gretel qui mangent une maison en bonbons', 'Un trésor de pirate rempli de chaussettes sales', 'Une citrouille qui se transforme en carrosse', 'Un shérif qui arrête une vache',
    ],
  },
  {
    id: 'absurde', name: 'Absurde', emoji: '🌀', ideas: [
      'Un dinosaure à un mariage', 'Un requin dans une baignoire', 'Une grand-mère qui fait du breakdance', 'Un poisson qui vole au-dessus de Paris',
      'Une fusée qui atterrit dans une piscine', 'Un ninja qui fait la queue à la boulangerie', 'Un homme qui promène un poisson rouge en laisse', 'Un bébé qui conduit un tracteur',
      'Un clown triste sous la pluie', 'Un clown dans un sous-marin', 'Une vache sur la Lune', 'Un DJ dans une ferme',
      'Un ninja qui fait de la danse classique', 'Un lapin qui fait un discours', 'Un nuage qui pleut sur une seule personne', 'Une voiture garée sur le toit d\'un immeuble',
      'Un parapluie qui pleut à l\'intérieur', 'Un arbre qui pousse dans une voiture', 'Une chaussette qui s\'échappe de la machine à laver', 'Un téléphone qui tombe dans les toilettes',
      'Un lit qui vole au-dessus de la ville', 'La tour Eiffel qui s\'assoit pour se reposer', 'Une baignoire qui dévale une pente', 'Un escalier qui ne mène nulle part',
      'Un réveil qui s\'enfuit en courant', 'Un frigo qui fait du camping', 'Une poubelle qui recrache tout', 'Un canapé qui nage dans la mer',
      'Un bébé qui garde ses parents', 'Un ascenseur qui monte jusqu\'au ciel', 'Un aspirateur qui aspire un éléphant', 'Une maison posée sur une tortue',
      'Une télé qui regarde un humain', 'Un pot de fleurs qui fait du parapente', 'Une ampoule qui a une idée', 'Un tracteur au défilé de mode',
      'Un mur qui a des oreilles', 'Un poisson rouge qui promène son bocal', 'Une chaise qui refuse qu\'on s\'assoie', 'Un bonhomme de neige dans un sauna',
    ],
  },
];

const ALL = THEMES.flatMap((t) => t.ideas);
export default ALL;

/** Idées d'un thème (« all » ou inconnu = toutes). */
export const ideasOf = (theme) => {
  const t = THEMES.find((x) => x.id === theme);
  return t ? t.ideas : ALL;
};
