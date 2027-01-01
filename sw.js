// Service worker d'Ambiance — fichier généré par scripts/gen-sw.mjs, ne pas modifier à la main.
const VERSION = 'd121e0e5a9';
const CACHE = 'ambiance-' + VERSION;
// Images des jeux : cache à part, qui ne change que si une image change (pas retéléchargées à chaque mise à jour).
const IMG_CACHE = 'ambiance-img-f2cc29c597';
// Moteur 3D et sons du radeau : rempli seulement quand on ouvre le jeu 3D, gardé tant que ces fichiers ne changent pas.
const LIB_CACHE = 'ambiance-3d-6f15fc42f9';
// Grandes images des jeux : enregistrées à mesure qu'on les regarde.
const GRAND_CACHE = 'ambiance-grand-87ecccb784';
// Fichiers de l'appli et empreinte de leur contenu (SHA-256, 16 caractères).
const ASSETS = {
  "./": "a81b65a120425328",
  "./css/jeux.css": "4c22f6fbd8b16c6e",
  "./css/radeau.css": "f2fc859821507783",
  "./css/style.css": "dc34f8eda070774a",
  "./css/tele.css": "71e0c0a5d02cf86e",
  "./fonts/OFL.txt": "9bbd4f5f107895d5",
  "./fonts/fredoka-600.woff2": "b62f2898de150f01",
  "./fonts/fredoka-700.woff2": "ee61b48acab42fcf",
  "./icons/apple-touch-icon.png": "bc826cd067a802ba",
  "./icons/icon-192.png": "52be103ddd92c0c2",
  "./icons/icon-512.png": "b13b40e086258d9f",
  "./icons/icon-maskable-512.png": "087a4a21649112ad",
  "./icons/icon.svg": "cc8e85ccc698f341",
  "./index.html": "a81b65a120425328",
  "./js/accueil-scenes.js": "5781156f75cdecd9",
  "./js/accueil.js": "76367a5b5c858209",
  "./js/aplat.js": "f462c5710f387691",
  "./js/app.js": "6ffbea89ca30cdf9",
  "./js/balade.js": "73f3f89cc11bcf6b",
  "./js/bataille-vue.js": "8b21a0ea7aa50a5a",
  "./js/bombe.js": "3d693d1c4b6d785d",
  "./js/bonmot-core.js": "2f26af3c2a1b3bcc",
  "./js/bots/bot.js": "e17ecd62b1aea813",
  "./js/bots/cerveaux.js": "a652ff6d54fac21c",
  "./js/bots/page.js": "dcbfa3eabd977f4b",
  "./js/bots/reseau.js": "38f8d0f577f8cd66",
  "./js/cadran-vue.js": "3315de953eb78706",
  "./js/cadres.js": "21864cf9b4599689",
  "./js/canvas.js": "1f2250f9b192dca1",
  "./js/carte-jeu.js": "13ab381827807483",
  "./js/cartes-vue.js": "a5e144fcb686a914",
  "./js/common.js": "12fc7f707d14ae72",
  "./js/config.js": "35fe3f2baa2b1200",
  "./js/conquete-art.js": "8a4720e1aecdbc00",
  "./js/conquete-core.js": "65dc9c7fa6ed4f9b",
  "./js/css.js": "4a246cfe212ebe24",
  "./js/data/action.js": "d902c2ef673ac572",
  "./js/data/anagrammes.js": "5c83de79c3496a8a",
  "./js/data/bonmot-themes.js": "19c4afe8357df983",
  "./js/data/cap.js": "12727c4f9d97640b",
  "./js/data/chapeau.js": "ee48f4f8f5510d99",
  "./js/data/cinq.js": "2295f503ff761eb4",
  "./js/data/classement.js": "900c11ef9ef546ec",
  "./js/data/curseur.js": "402b70f4ae593b21",
  "./js/data/debats.js": "1217a7adefd927a8",
  "./js/data/dessin.js": "1ed676f6c5ddbd36",
  "./js/data/deuxverites.js": "f73a1c218fef8a4d",
  "./js/data/dix.js": "d36cfa249806ba83",
  "./js/data/emojis.js": "9b0c29835a03b58a",
  "./js/data/estimations.js": "f95f3e7d52335a90",
  "./js/data/etsi.js": "748c3151e63f1b02",
  "./js/data/front.js": "f4f9a099bacb83ff",
  "./js/data/gages.js": "a0976e88b0e47cf5",
  "./js/data/imposteur.js": "fcda36987c919c8a",
  "./js/data/jamais.js": "26cf9f85df908474",
  "./js/data/levels.js": "573bb81ae04a9e39",
  "./js/data/majorite.js": "2b0d2e72b6c768f6",
  "./js/data/mime.js": "fc3b5e97d392e55a",
  "./js/data/mots.js": "42b7b818fefb23ba",
  "./js/data/motsinterdits.js": "53643db3c4cac9fe",
  "./js/data/nioui.js": "2d31ed08035e3035",
  "./js/data/opinions.js": "0f7f679843001a7c",
  "./js/data/ordre.js": "a8321a3185e8e027",
  "./js/data/patate.js": "1a644336fc194a98",
  "./js/data/petitbac.js": "45a00838de13cb65",
  "./js/data/qui.js": "67aeae1e88a014fc",
  "./js/data/quiz.js": "f1022146ef3a1e93",
  "./js/data/telephone.js": "7e25e1b91d59ec0d",
  "./js/data/tupreferes.js": "205b9844fbe2aa58",
  "./js/data/unisson.js": "1decb35f59f015c5",
  "./js/data/vraifaux.js": "ed4f9d581e3464fb",
  "./js/debat-vue.js": "965201c4427d0269",
  "./js/defi-vue.js": "a9a4c0250916caf2",
  "./js/diep-art.js": "9909ff17229ff77e",
  "./js/diep-core.js": "b239d6417e4cf729",
  "./js/diep-tanks.js": "a8f994143cc09d32",
  "./js/effets-apercu.js": "1c6018e375e0a5fd",
  "./js/effets.js": "653c3e29f1cb0554",
  "./js/equipes-vue.js": "a7dc3ab4c0167142",
  "./js/favorites.js": "294e843fa87726ee",
  "./js/finder.js": "06d9b87f28a7d796",
  "./js/foule-art.js": "69822b783a06bed6",
  "./js/foule-core.js": "a0ac540331e7f168",
  "./js/games/action.js": "4f63667cf8d6723c",
  "./js/games/bonmot.js": "b2b2514e640fea5a",
  "./js/games/bouteille.js": "2b3ed274b9d6da50",
  "./js/games/cartes.js": "61988bdc114aa58c",
  "./js/games/chapeau.js": "5e8bc1787611a97c",
  "./js/games/cinq.js": "19184c388f0cc8fc",
  "./js/games/conquete.js": "617799d939fa4ff4",
  "./js/games/couleurs.js": "072b9b5c62b0f3d8",
  "./js/games/debats.js": "6688f6912e52143d",
  "./js/games/dessin.js": "145b04611e6a04ef",
  "./js/games/diep.js": "4032e34171d22675",
  "./js/games/doigt.js": "6acd5fa022457762",
  "./js/games/duel.js": "8ef24c840d5bad4b",
  "./js/games/enligne.js": "1fa065abf1b80e42",
  "./js/games/front.js": "f428a6ba53eb1e86",
  "./js/games/imposteur.js": "b2a8a02d1e3470d3",
  "./js/games/index.js": "d50ae0d451750fb1",
  "./js/games/loup.js": "1dafb392aef892c5",
  "./js/games/majorite.js": "725e4435a97aad27",
  "./js/games/morpion.js": "b4ae6386f6e7cc69",
  "./js/games/motmystere.js": "e8f5ddf1afea2acb",
  "./js/games/nioui.js": "736deaf38f75f780",
  "./js/games/outils.js": "32c5ae28a6375983",
  "./js/games/paquet.js": "78867b3d06659172",
  "./js/games/patate.js": "61b40ccf5b859995",
  "./js/games/pendu.js": "81fa128f1f055a4b",
  "./js/games/petitbac.js": "2deb2653b73ca404",
  "./js/games/plateau.js": "cdd108c44fbbae72",
  "./js/games/race.js": "4ac741fc01b44e53",
  "./js/games/roi.js": "8102d8c94f008bc2",
  "./js/games/roue.js": "6d194a5c7f808d2c",
  "./js/games/sequence.js": "533952ce08d8fcf8",
  "./js/games/slither.js": "945ec076dae3e3b9",
  "./js/games/soiree.js": "dd8fe92564935666",
  "./js/games/teamwords.js": "65c17bcadabd9fc9",
  "./js/games/uno.js": "376fb89fc1598da1",
  "./js/grille-vue.js": "17f2b06ecac59e66",
  "./js/hasard-vue.js": "a48e90fdde479aa8",
  "./js/icons-data.js": "e2e974dd654e4d8a",
  "./js/icons-emoji.js": "551433b5a48baf15",
  "./js/icons.js": "f24305909c280e65",
  "./js/lettres-vue.js": "07aaccb12f3b09cd",
  "./js/mains-vue.js": "4ad87a52a01ee882",
  "./js/maj.js": "26e40e20281af156",
  "./js/majorite-vue.js": "59ba9a778a03ba5b",
  "./js/morpion-vue.js": "5a6caca03aba253e",
  "./js/nappe.js": "d87397754d1c23c2",
  "./js/online/aide.js": "60640c9d67423973",
  "./js/online/alerte.js": "cac5db43e8b8099a",
  "./js/online/bonmot.js": "eb29f8287ab4a79c",
  "./js/online/cartes.js": "43cbf19add71ada6",
  "./js/online/catalogue.js": "c7dea18ffc01465e",
  "./js/online/conquete.js": "7165b014b9e61557",
  "./js/online/course.js": "6278cc56299721b4",
  "./js/online/dessin.js": "e5d3843304058800",
  "./js/online/diep.js": "9c434066eec02a16",
  "./js/online/diffusion.js": "a1bad9f6faa74173",
  "./js/online/effets-annonce.js": "8b87c76f5edce208",
  "./js/online/encodeur.js": "8e2db041aa7b9e04",
  "./js/online/equipes.js": "ef552144aabe9aa3",
  "./js/online/foule.js": "55a2618ff633a7db",
  "./js/online/frag.js": "5d0f068ac6d293cd",
  "./js/online/fusee.js": "8afe6441136e4d97",
  "./js/online/games.js": "b243c4b07c771d6a",
  "./js/online/hasard.js": "6738da1ad9615896",
  "./js/online/imposteur.js": "1ab9e1d7dd4cf99a",
  "./js/online/kit.js": "42858c99cf2235ce",
  "./js/online/leger.js": "91109fafb56cefc3",
  "./js/online/live.js": "97d6ec9f1eef7cf2",
  "./js/online/loupmuet.js": "153d676b4d1e4dfc",
  "./js/online/majorite.js": "61a1a69ed82a249a",
  "./js/online/manette.js": "34ec9b46ba88d406",
  "./js/online/menteur.js": "4ac650531ff72ed4",
  "./js/online/mort.js": "83115950ba508f5e",
  "./js/online/mots.js": "4cbf7decf60c818e",
  "./js/online/oral.js": "1aaeee3e87544851",
  "./js/online/paquet.js": "0387b27c50bf7cf6",
  "./js/online/ping.js": "91f64614419e2b0c",
  "./js/online/plateau.js": "4011db4c2d3e87a6",
  "./js/online/profil.js": "73da650f53514d46",
  "./js/online/raccourcis.js": "e5419edfbee9c40e",
  "./js/online/race.js": "3c77d08d7d70a640",
  "./js/online/radeaux.js": "3a6f1556503fc0b4",
  "./js/online/relay.js": "97a3779972faf05e",
  "./js/online/room.js": "0ae153c3e0755cda",
  "./js/online/royal.js": "3d2af9aeb5376a94",
  "./js/online/save.js": "04417fc422af76ad",
  "./js/online/slither.js": "146fe844b183ca47",
  "./js/online/soiree.js": "ddca6426dc9a8523",
  "./js/online/souris.js": "96e9ad5a53abbe3c",
  "./js/online/tele-qualite.js": "678a4e9cc48699a3",
  "./js/online/telephone.js": "85d4fe5143ec9980",
  "./js/online/titres.js": "2087975fe8894d33",
  "./js/online/tour.js": "2ecc93105e7ad1a8",
  "./js/online/turn.js": "67db42c6557c5638",
  "./js/online/tv.js": "7db23a53cab20097",
  "./js/online/unisson.js": "e5e54611534287a1",
  "./js/online/uno.js": "f2e104439b05bcbe",
  "./js/online/vote.js": "e7d1502ac327ae59",
  "./js/oral-vue.js": "90b5be39acf0e1a6",
  "./js/partie.js": "a5fa74f22a593e03",
  "./js/patate-vue.js": "9a147e1afb736f9e",
  "./js/perso-choix.js": "b942176a544d741b",
  "./js/perso-data.js": "366c7e3b377aac23",
  "./js/perso-ecran.js": "272074919c147429",
  "./js/perso-pieces.js": "8a040e7b50be26d4",
  "./js/perso-place.js": "2f928f5a3485dee0",
  "./js/perso.js": "8dd6ceb277e51d3d",
  "./js/perudo-vue.js": "95d760f29a1d6d55",
  "./js/plateau-core.js": "8bd44798ad169aba",
  "./js/plateau-vue.js": "f23c67271fc3f1ea",
  "./js/players.js": "296022148221adf1",
  "./js/podium.js": "ed84f276ca30e0b2",
  "./js/race-core.js": "06b47d8c6d866b99",
  "./js/race-vue.js": "8e536532fe037ae8",
  "./js/radeau/audio.js": "3009a2945c8cb3fd",
  "./js/radeau/chemin.js": "30b5fcd94f158ac6",
  "./js/radeau/config.js": "b806c3ec55d96f04",
  "./js/radeau/diagnostic.js": "af66e5dfeeb68760",
  "./js/radeau/ecume.js": "2b7ba2ec250c2ac4",
  "./js/radeau/fenetre.js": "6169690ca51f330f",
  "./js/radeau/groupes.js": "c03acc4ca23fd1ce",
  "./js/radeau/hippos.js": "a84568c04bb5535c",
  "./js/radeau/hud.js": "d4ba0c640454cc9c",
  "./js/radeau/jeu.js": "e9cc667f20ef94e5",
  "./js/radeau/joueurs.js": "d0843cc1c530164a",
  "./js/radeau/manette.js": "6b6800546b1bc9c8",
  "./js/radeau/manettes.js": "f2bd35fb1edd3b13",
  "./js/radeau/menus.js": "646c69c16ba34cd4",
  "./js/radeau/morceaux.js": "0b7b804348930ae9",
  "./js/radeau/niveaux.js": "9065fd685b156654",
  "./js/radeau/obstacles.js": "f44c912d6e961bc3",
  "./js/radeau/page.js": "401d7e9394a80bf8",
  "./js/radeau/parcours.js": "e437e4d93f2d2625",
  "./js/radeau/physique.js": "3b39013f11088c90",
  "./js/radeau/radeau.js": "e3a9f55bb381cea7",
  "./js/radeau/rendu.js": "c7df104049602f6f",
  "./js/radeau/transport.js": "878ec3322a1b9f65",
  "./js/radeau/ui.js": "f4a8407368080620",
  "./js/radeaux-art-fous.js": "e70e91453f80f3a9",
  "./js/radeaux-art.js": "cef47722da580e87",
  "./js/radeaux-cache.js": "b37ed66f763a474f",
  "./js/radeaux-core.js": "d73c42bcdd6e9f63",
  "./js/radeaux-fous.js": "4d737fd6cc2285a8",
  "./js/radeaux-parcours.js": "ca26982bfd068f92",
  "./js/radeaux-traits.js": "921ee3ccaba3df80",
  "./js/rangees.js": "5ac6a2402c052819",
  "./js/secousse.js": "47fb8bf7a214b127",
  "./js/sfx.js": "d27250b16342fe29",
  "./js/silent.js": "c84eaf053f93779a",
  "./js/slither-art.js": "4248f129aaa0438c",
  "./js/slither-core.js": "95fd322686d56072",
  "./js/slither-menu.js": "bf969fb95946cfdf",
  "./js/sortable.js": "7f85ae732643de26",
  "./js/stats-ecran.js": "7098f0042432ee47",
  "./js/stats-io.js": "abff882a66a76695",
  "./js/store.js": "7af365c3fb43a866",
  "./js/tete-vue.js": "684b606a999d2cf5",
  "./js/themes.js": "5e84c8eb8c07f2c5",
  "./js/titres-core.js": "d938308201c1151a",
  "./js/tourne-vue.js": "ba6731145b6c8e07",
  "./js/troupeau-vue.js": "5affb3c6bfab7ceb",
  "./js/turn.js": "52abc678ea57a0fc",
  "./js/ui.js": "cffce73f850fefa0",
  "./js/uno-art.js": "9d16bf77e4ed5e2b",
  "./js/uno-core.js": "9d50477cc1ec8a1a",
  "./js/veille.js": "18221c0165d50dc5",
  "./js/version.js": "86cdca51e0a6adfa",
  "./js/vieux.js": "43a044afec5ac5fd",
  "./js/vite-vue.js": "2be173c278249b2c",
  "./js/vote-vue.js": "4c5210b33a933c8f",
  "./manifest.webmanifest": "ef92cd5a6ab18e7e",
  "./vendor/peerjs.min.js": "9a5184f67e53e128",
  "./vendor/qrcode.js": "18ae399f81182bc9"
};
const IMAGES = [
  "./img/jeux/action.webp",
  "./img/jeux/anagrammes.webp",
  "./img/jeux/bataille.webp",
  "./img/jeux/bonmot.webp",
  "./img/jeux/bouteille.webp",
  "./img/jeux/bus.webp",
  "./img/jeux/calcul.webp",
  "./img/jeux/cap.webp",
  "./img/jeux/chapeau.webp",
  "./img/jeux/chifoumi.webp",
  "./img/jeux/cinq.webp",
  "./img/jeux/conquete.webp",
  "./img/jeux/couleurs.webp",
  "./img/jeux/course.webp",
  "./img/jeux/curseur.webp",
  "./img/jeux/danssatete.webp",
  "./img/jeux/debats.webp",
  "./img/jeux/dessin.webp",
  "./img/jeux/deuxverites.webp",
  "./img/jeux/diep.webp",
  "./img/jeux/dix.webp",
  "./img/jeux/doigt.webp",
  "./img/jeux/duel.webp",
  "./img/jeux/emojis.webp",
  "./img/jeux/estimations.webp",
  "./img/jeux/etsi.webp",
  "./img/jeux/foule.webp",
  "./img/jeux/front.webp",
  "./img/jeux/fusee.webp",
  "./img/jeux/imposteur.webp",
  "./img/jeux/jamais.webp",
  "./img/jeux/loup.webp",
  "./img/jeux/majorite.webp",
  "./img/jeux/memory.webp",
  "./img/jeux/menteur.webp",
  "./img/jeux/mime.webp",
  "./img/jeux/morpion.webp",
  "./img/jeux/motmystere.webp",
  "./img/jeux/motsinterdits.webp",
  "./img/jeux/nioui.webp",
  "./img/jeux/opinions.webp",
  "./img/jeux/ordre.webp",
  "./img/jeux/outils.webp",
  "./img/jeux/patate.webp",
  "./img/jeux/pendu.webp",
  "./img/jeux/petitbac.webp",
  "./img/jeux/plusmoins.webp",
  "./img/jeux/qui.webp",
  "./img/jeux/quisuisje.webp",
  "./img/jeux/quiz.webp",
  "./img/jeux/radeaux.webp",
  "./img/jeux/roi.webp",
  "./img/jeux/roue.webp",
  "./img/jeux/royal.webp",
  "./img/jeux/sequence.webp",
  "./img/jeux/slither.webp",
  "./img/jeux/telephone.webp",
  "./img/jeux/tupreferes.webp",
  "./img/jeux/unisson.webp",
  "./img/jeux/uno.webp",
  "./img/jeux/vraifaux.webp",
  "./img/jeux/yams.webp",
  "./img/ui/main.webp"
];

// Liste des empreintes des fichiers vraiment enregistrés dans un cache de l'appli (rangée dans ce cache même).
const EMPREINTES = './__empreintes__.json';
// cache: 'reload' : on télécharge les fichiers neufs, sans passer par le cache HTTP du navigateur
// (sinon la nouvelle version pouvait embarquer d'anciens fichiers).
const fresh = (u) => new Request(u, { cache: 'reload' });
const hex = (buf) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');

// Quelques fichiers à la fois : tout demander d'un coup (300 fichiers) faisait ramer les télés et les vieux téléphones.
async function parPeu(liste, fn) {
  let i = 0;
  const suite = async () => { while (i < liste.length) await fn(liste[i++]); };
  await Promise.all([suite(), suite(), suite(), suite()]);
}

// Fichiers de l'appli : ceux qui n'ont pas changé depuis la version installée sont recopiés de l'ancien cache,
// les autres sont téléchargés. L'empreinte d'un fichier téléchargé est vérifiée : s'il ne correspond pas à
// cette version (site en cours de publication), il est gardé quand même mais pas noté, donc retéléchargé
// à la prochaine mise à jour.
async function installApp() {
  const cache = await caches.open(CACHE);
  const anciens = new Map(); // url → { h, c } : empreinte notée et cache où se trouve le fichier
  for (const k of await caches.keys()) {
    if (!k.startsWith('ambiance-') || k === CACHE || k.startsWith('ambiance-img-') || k.startsWith('ambiance-3d-') || k.startsWith('ambiance-grand-')) continue;
    const c = await caches.open(k);
    const liste = await c.match(EMPREINTES).then((r) => r && r.json()).catch(() => null);
    if (liste) for (const [u, h] of Object.entries(liste)) if (h) anciens.set(u, { h, c });
  }
  const notes = {};
  await parPeu(Object.entries(ASSETS), async ([u, h]) => {
    const ancien = anciens.get(u);
    if (ancien && ancien.h === h) {
      const res = await ancien.c.match(u);
      if (res) { await cache.put(u, res); notes[u] = h; return; }
    }
    const res = await fetch(fresh(u));
    if (!res.ok) throw new Error('Téléchargement impossible : ' + u + ' (' + res.status + ')');
    const corps = await res.arrayBuffer();
    const vrai = hex(await crypto.subtle.digest('SHA-256', corps)).slice(0, 16);
    await cache.put(u, new Response(corps, { status: res.status, statusText: res.statusText, headers: res.headers }));
    notes[u] = vrai === h ? h : null;
  });
  await cache.put(EMPREINTES, new Response(JSON.stringify(notes), { headers: { 'Content-Type': 'application/json' } }));
}

self.addEventListener('install', (event) => {
  // Puis on s'active tout de suite.
  event.waitUntil(Promise.all([
    installApp(),
    caches.open(IMG_CACHE).then(async (cache) => {
      const have = new Set((await cache.keys()).map((r) => r.url));
      await parPeu(IMAGES.filter((u) => !have.has(new URL(u, self.location.href).href)), (u) => cache.add(fresh(u)));
    }),
  ]).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ambiance-') && k !== CACHE && k !== IMG_CACHE && k !== LIB_CACHE && k !== GRAND_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/assets/veille/')) return; // vidéo : demandée par morceaux (réponse 206, refusée par le cache)
  if (req.mode === 'navigate') {
    // Page : le réseau d'abord (version à jour), le cache si hors ligne… ou si le réseau traîne plus de 3 s
    // (Wi-Fi faible de la télé) : la page déjà enregistrée s'ouvre tout de suite, la mise à jour viendra après.
    event.respondWith((async () => {
      const net = fetch(req, { cache: 'no-cache' });
      const cached = await caches.match('./index.html');
      if (!cached) return net;
      const slow = new Promise((ok) => setTimeout(() => ok(null), 3000));
      return (await Promise.race([net.catch(() => null), slow])) || cached;
    })());
    return;
  }
  const store = url.pathname.includes('/vendor/3d/') || url.pathname.includes('/assets/sons/') ? LIB_CACHE : url.pathname.includes('/img/grand/') ? GRAND_CACHE : CACHE;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(store).then((c) => c.put(req, copy)); }
      return res;
    })),
  );
});
