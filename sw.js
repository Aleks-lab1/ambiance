// Service worker d'Ambiance — fichier généré par scripts/gen-sw.mjs, ne pas modifier à la main.
const VERSION = '86b5b18b87';
const CACHE = 'ambiance-' + VERSION;
// Images des jeux : cache à part, qui ne change que si une image change (pas retéléchargées à chaque mise à jour).
const IMG_CACHE = 'ambiance-img-877104524e';
// Moteur 3D et sons du radeau : rempli seulement quand on ouvre le jeu 3D, gardé tant que ces fichiers ne changent pas.
const LIB_CACHE = 'ambiance-3d-6f15fc42f9';
// Fichiers de l'appli et empreinte de leur contenu (SHA-256, 16 caractères).
const ASSETS = {
  "./": "158d6a03a7a107fa",
  "./css/jeux.css": "9da20a902d62a0f7",
  "./css/radeau.css": "9ff8bdfc62d6ded8",
  "./css/style.css": "e0d7e3516f9e86d8",
  "./css/tele.css": "7c9018503ab13e86",
  "./fonts/OFL.txt": "9bbd4f5f107895d5",
  "./fonts/fredoka-600.woff2": "b62f2898de150f01",
  "./fonts/fredoka-700.woff2": "ee61b48acab42fcf",
  "./icons/apple-touch-icon.png": "bc826cd067a802ba",
  "./icons/icon-192.png": "52be103ddd92c0c2",
  "./icons/icon-512.png": "b13b40e086258d9f",
  "./icons/icon-maskable-512.png": "087a4a21649112ad",
  "./icons/icon.svg": "cc8e85ccc698f341",
  "./index.html": "158d6a03a7a107fa",
  "./js/app.js": "fef26f9761ef63c2",
  "./js/balade.js": "73f3f89cc11bcf6b",
  "./js/bonmot-core.js": "84d6a873785fd56d",
  "./js/canvas.js": "1f2250f9b192dca1",
  "./js/common.js": "4275e6929e28256e",
  "./js/config.js": "fcb0ef8f5fb2c6c0",
  "./js/conquete-art.js": "1123512d43db3cb1",
  "./js/conquete-core.js": "c0a0d57ca86b35a6",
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
  "./js/data/dico.js": "5fa5c2e5c13818a8",
  "./js/data/dix.js": "d36cfa249806ba83",
  "./js/data/emojis.js": "9b0c29835a03b58a",
  "./js/data/estimations.js": "f95f3e7d52335a90",
  "./js/data/etsi.js": "748c3151e63f1b02",
  "./js/data/front.js": "f4f9a099bacb83ff",
  "./js/data/gages.js": "a0976e88b0e47cf5",
  "./js/data/histoire.js": "e508552e3e9b14c2",
  "./js/data/imposteur.js": "fcda36987c919c8a",
  "./js/data/jamais.js": "26cf9f85df908474",
  "./js/data/levels.js": "573bb81ae04a9e39",
  "./js/data/mime.js": "fc3b5e97d392e55a",
  "./js/data/mots.js": "42b7b818fefb23ba",
  "./js/data/motsinterdits.js": "53643db3c4cac9fe",
  "./js/data/nioui.js": "2d31ed08035e3035",
  "./js/data/opinions.js": "0f7f679843001a7c",
  "./js/data/ordre.js": "a8321a3185e8e027",
  "./js/data/paranoia.js": "f5cec0189aeb9937",
  "./js/data/patate.js": "1a644336fc194a98",
  "./js/data/petitbac.js": "45a00838de13cb65",
  "./js/data/punchlines.js": "3911a1fd57f15855",
  "./js/data/qui.js": "67aeae1e88a014fc",
  "./js/data/quiaecrit.js": "2cea227d1866250d",
  "./js/data/quiz.js": "f1022146ef3a1e93",
  "./js/data/telephone.js": "7e25e1b91d59ec0d",
  "./js/data/tupreferes.js": "085276de87814e2c",
  "./js/data/unisson.js": "1decb35f59f015c5",
  "./js/data/vraifaux.js": "ed4f9d581e3464fb",
  "./js/diep-art.js": "996604a149e83420",
  "./js/diep-core.js": "bd3709ef66f63c6a",
  "./js/diep-tanks.js": "3dde191a7862e8f8",
  "./js/favorites.js": "294e843fa87726ee",
  "./js/finder.js": "06d9b87f28a7d796",
  "./js/foule-art.js": "e253704783f03cbc",
  "./js/foule-core.js": "a0ac540331e7f168",
  "./js/games/action.js": "69a12e104a50ab8b",
  "./js/games/bonmot.js": "5681f6165a5220ce",
  "./js/games/bouteille.js": "604a066ad90c62f0",
  "./js/games/cartes.js": "71c7d5ccef798013",
  "./js/games/chapeau.js": "89835b1eb67c145c",
  "./js/games/cinq.js": "fb2323eda63a8b4a",
  "./js/games/couleurs.js": "7d1415034279b90b",
  "./js/games/debats.js": "800a776e41c2374e",
  "./js/games/dessin.js": "007efa567e653a01",
  "./js/games/diep.js": "4032e34171d22675",
  "./js/games/doigt.js": "52bdfb54891649d4",
  "./js/games/duel.js": "6dc7cb67251b9b27",
  "./js/games/enligne.js": "0988e04a15473055",
  "./js/games/front.js": "3df035a1b6f36dca",
  "./js/games/histoire.js": "4de4d8f4599c9aaa",
  "./js/games/imposteur.js": "7de9a41e59d384df",
  "./js/games/index.js": "aff9bf0cdfabfb58",
  "./js/games/loup.js": "f1ec6686a67d0a6c",
  "./js/games/morpion.js": "be92ce983b52fcc4",
  "./js/games/motmystere.js": "534b72e052467292",
  "./js/games/nioui.js": "273162492eb0f41d",
  "./js/games/outils.js": "d131dfcb7fb33147",
  "./js/games/paquet.js": "74e3d103f48ea9f9",
  "./js/games/paranoia.js": "88907c14d0a6004e",
  "./js/games/patate.js": "d5f10197fc1aa722",
  "./js/games/pendu.js": "459b1c4623849101",
  "./js/games/petitbac.js": "877770762c01f3c8",
  "./js/games/plateau.js": "98b3387215fcdba1",
  "./js/games/race.js": "372a9fa4be2d5ba5",
  "./js/games/roi.js": "522e80a6602559ba",
  "./js/games/roue.js": "bfff5464abb6cf0c",
  "./js/games/sequence.js": "c1bdc47a0c46e6d6",
  "./js/games/slither.js": "945ec076dae3e3b9",
  "./js/games/soiree.js": "f349b95ecf84745e",
  "./js/games/teamwords.js": "59e95740cac048aa",
  "./js/icons-data.js": "e2e974dd654e4d8a",
  "./js/icons-emoji.js": "551433b5a48baf15",
  "./js/icons.js": "cd5ec31949496b9d",
  "./js/local.js": "1341886884ee8a09",
  "./js/modes-art.js": "7fb795feccbc3584",
  "./js/morpion-vue.js": "bc21ed2b8438a52e",
  "./js/online/aide.js": "60640c9d67423973",
  "./js/online/alerte.js": "cac5db43e8b8099a",
  "./js/online/bonmot.js": "47fd3fb5e5652bab",
  "./js/online/cartes.js": "1636a2c7bbbc61d1",
  "./js/online/catalogue.js": "2bc2e459fec94d94",
  "./js/online/conquete.js": "1c1de157fd35fa63",
  "./js/online/course.js": "8e9da46d0a16c507",
  "./js/online/dessin.js": "4c312c7c2cffed13",
  "./js/online/diep.js": "568aacfb7acadb6d",
  "./js/online/equipes.js": "adc470f3e69b5745",
  "./js/online/foule.js": "55a2618ff633a7db",
  "./js/online/games.js": "29215c4594bb962f",
  "./js/online/hasard.js": "54df68a0a931d46a",
  "./js/online/imposteur.js": "a651f60777e4dc67",
  "./js/online/kit.js": "b9aae02a0507ae18",
  "./js/online/live.js": "2b3c5b611bd0b950",
  "./js/online/loupmuet.js": "142572877c1e1597",
  "./js/online/manette.js": "ca086b94a5622539",
  "./js/online/menteur.js": "cf1284e47151cf07",
  "./js/online/mort.js": "83115950ba508f5e",
  "./js/online/mots.js": "c57950f1c9fa74a5",
  "./js/online/oral.js": "c609f5e0f5619475",
  "./js/online/paquet.js": "ea8bbd5adf46b3cc",
  "./js/online/plateau.js": "76eb8d64cfee8721",
  "./js/online/raccourcis.js": "e5419edfbee9c40e",
  "./js/online/race.js": "1fb17043ad43a797",
  "./js/online/radeaux.js": "7b8a83a76e82f019",
  "./js/online/relay.js": "a3c4d0cab5f9f189",
  "./js/online/room.js": "d65845f057a03299",
  "./js/online/save.js": "9895c36e88684304",
  "./js/online/slither.js": "8bb91686797a9444",
  "./js/online/soiree.js": "409408d44cc42854",
  "./js/online/souris.js": "96e9ad5a53abbe3c",
  "./js/online/telephone.js": "e6b65841117932de",
  "./js/online/titres.js": "2087975fe8894d33",
  "./js/online/tour.js": "351b603b86d45d8c",
  "./js/online/tv.js": "1e3f67732d3329f8",
  "./js/online/unisson.js": "d052c95a0ae9d30e",
  "./js/online/vote.js": "087e1a934c7a145c",
  "./js/online/write.js": "7d181cc875637f6c",
  "./js/perso-choix.js": "b942176a544d741b",
  "./js/perso-data.js": "366c7e3b377aac23",
  "./js/perso-ecran.js": "949cb251cb5186cf",
  "./js/perso-pieces.js": "8a040e7b50be26d4",
  "./js/perso-place.js": "2d05a87465164c49",
  "./js/perso.js": "1ebf31e90aef253e",
  "./js/plateau-core.js": "3d62acbc16cf9d18",
  "./js/players.js": "296022148221adf1",
  "./js/podium.js": "562fbc8b8fb8fa06",
  "./js/race-core.js": "06b47d8c6d866b99",
  "./js/radeau/audio.js": "21c0b15741ea6aec",
  "./js/radeau/chemin.js": "17ef7082f15adc24",
  "./js/radeau/config.js": "b806c3ec55d96f04",
  "./js/radeau/diagnostic.js": "af66e5dfeeb68760",
  "./js/radeau/ecume.js": "2b7ba2ec250c2ac4",
  "./js/radeau/fenetre.js": "6169690ca51f330f",
  "./js/radeau/groupes.js": "c03acc4ca23fd1ce",
  "./js/radeau/hippos.js": "a84568c04bb5535c",
  "./js/radeau/hud.js": "d4ba0c640454cc9c",
  "./js/radeau/jeu.js": "eb34c1f27082feb1",
  "./js/radeau/joueurs.js": "d0843cc1c530164a",
  "./js/radeau/manette.js": "6b6800546b1bc9c8",
  "./js/radeau/manettes.js": "f2bd35fb1edd3b13",
  "./js/radeau/menus.js": "646c69c16ba34cd4",
  "./js/radeau/morceaux.js": "22f918a9ede48902",
  "./js/radeau/niveaux.js": "9065fd685b156654",
  "./js/radeau/obstacles.js": "129e566fa8736b25",
  "./js/radeau/page.js": "401d7e9394a80bf8",
  "./js/radeau/parcours.js": "0b999602ec9506ae",
  "./js/radeau/physique.js": "3b39013f11088c90",
  "./js/radeau/radeau.js": "2702becab4471b8c",
  "./js/radeau/rendu.js": "c7df104049602f6f",
  "./js/radeau/transport.js": "878ec3322a1b9f65",
  "./js/radeau/ui.js": "f4a8407368080620",
  "./js/radeaux-art.js": "ce598e32d1b487ef",
  "./js/radeaux-core.js": "9bf67a82dabc2f8c",
  "./js/rangees.js": "92555398ee5ba357",
  "./js/secousse.js": "47fb8bf7a214b127",
  "./js/sfx.js": "d27250b16342fe29",
  "./js/silent.js": "d978cd1bafa6259d",
  "./js/slither-art.js": "d2a9ed55dd300231",
  "./js/slither-core.js": "95fd322686d56072",
  "./js/slither-menu.js": "bf969fb95946cfdf",
  "./js/sortable.js": "799fb7cf7b60bb01",
  "./js/stats-ecran.js": "9258e9a97dec058d",
  "./js/stats-io.js": "abff882a66a76695",
  "./js/store.js": "7af365c3fb43a866",
  "./js/themes.js": "81cac4d708be287a",
  "./js/titres-core.js": "d938308201c1151a",
  "./js/turn.js": "e47446dc01167fb4",
  "./js/ui.js": "75c8a2c48ffb408c",
  "./manifest.webmanifest": "9a2ae0c61061dc76",
  "./vendor/peerjs.min.js": "ad5d8870d1e38991",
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
  "./img/jeux/dico.webp",
  "./img/jeux/diep.webp",
  "./img/jeux/dix.webp",
  "./img/jeux/doigt.webp",
  "./img/jeux/duel.webp",
  "./img/jeux/emojis.webp",
  "./img/jeux/estimations.webp",
  "./img/jeux/etsi.webp",
  "./img/jeux/foule.webp",
  "./img/jeux/front.webp",
  "./img/jeux/histoire.webp",
  "./img/jeux/imposteur.webp",
  "./img/jeux/jamais.webp",
  "./img/jeux/loup.webp",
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
  "./img/jeux/paranoia.webp",
  "./img/jeux/patate.webp",
  "./img/jeux/pendu.webp",
  "./img/jeux/petitbac.webp",
  "./img/jeux/plusmoins.webp",
  "./img/jeux/punchlines.webp",
  "./img/jeux/qui.webp",
  "./img/jeux/quiaecrit.webp",
  "./img/jeux/quisuisje.webp",
  "./img/jeux/quiz.webp",
  "./img/jeux/radeaux.webp",
  "./img/jeux/roi.webp",
  "./img/jeux/roue.webp",
  "./img/jeux/sequence.webp",
  "./img/jeux/slither.webp",
  "./img/jeux/telephone.webp",
  "./img/jeux/tupreferes.webp",
  "./img/jeux/unisson.webp",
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

// Fichiers de l'appli : ceux qui n'ont pas changé depuis la version installée sont recopiés de l'ancien cache,
// les autres sont téléchargés. L'empreinte d'un fichier téléchargé est vérifiée : s'il ne correspond pas à
// cette version (site en cours de publication), il est gardé quand même mais pas noté, donc retéléchargé
// à la prochaine mise à jour.
async function installApp() {
  const cache = await caches.open(CACHE);
  const anciens = new Map(); // url → { h, c } : empreinte notée et cache où se trouve le fichier
  for (const k of await caches.keys()) {
    if (!k.startsWith('ambiance-') || k === CACHE || k.startsWith('ambiance-img-') || k.startsWith('ambiance-3d-')) continue;
    const c = await caches.open(k);
    const liste = await c.match(EMPREINTES).then((r) => r && r.json()).catch(() => null);
    if (liste) for (const [u, h] of Object.entries(liste)) if (h) anciens.set(u, { h, c });
  }
  const notes = {};
  await Promise.all(Object.entries(ASSETS).map(async ([u, h]) => {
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
  }));
  await cache.put(EMPREINTES, new Response(JSON.stringify(notes), { headers: { 'Content-Type': 'application/json' } }));
}

self.addEventListener('install', (event) => {
  // Puis on s'active tout de suite.
  event.waitUntil(Promise.all([
    installApp(),
    caches.open(IMG_CACHE).then(async (cache) => {
      const have = new Set((await cache.keys()).map((r) => r.url));
      await cache.addAll(IMAGES.filter((u) => !have.has(new URL(u, self.location.href).href)).map(fresh));
    }),
  ]).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ambiance-') && k !== CACHE && k !== IMG_CACHE && k !== LIB_CACHE).map((k) => caches.delete(k))))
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
  const store = url.pathname.includes('/vendor/3d/') || url.pathname.includes('/assets/sons/') ? LIB_CACHE : CACHE;
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(store).then((c) => c.put(req, copy)); }
      return res;
    })),
  );
});
