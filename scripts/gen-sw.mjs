// Génère sw.js avec la liste de tous les fichiers de l'appli et un numéro de version
// calculé à partir de leur contenu. À relancer après chaque modification :
//   node scripts/gen-sw.mjs
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['scripts', 'sw.js', 'README.md', 'CLAUDE.md', '.git', 'node_modules', 'tests', 'docs', '.github', '.nojekyll', 'netlify.toml', 'vercel.json', 'CNAME', 'CREDITS.md',
  // Pour les moteurs de recherche et les aperçus de liens, pas pour l'appli : '404.html', 'robots.txt', 'sitemap.xml', 'partage'.
  '404.html', 'tele.html', 'robots.txt', 'sitemap.xml', 'partage',
  // Vidéo qui garde la télé allumée (js/veille.js) : lue directement sur le réseau, par morceaux.
  'veille']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir).sort()) {
    if (SKIP.has(name) || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

// La version est aussi écrite dans index.html (balise « ambiance-version ») et dans js/version.js : la page sait ainsi si les fichiers
// gardés par l'appareil sont les siens, et deux téléphones d'un salon s'ils ont la même appli. Elle ne compte pas dans son propre calcul.
const BALISE = /(<meta name="ambiance-version" content=")[^"]*(">)/;
const page = join(root, 'index.html'), fichierVersion = join(root, 'js', 'version.js');
const contenu = (f) => (f === page ? readFileSync(f, 'utf8').replace(BALISE, '$1$2') : readFileSync(f));
if (!BALISE.test(readFileSync(page, 'utf8'))) throw new Error('index.html : balise « ambiance-version » absente');

const ecrireVersion = (v) => {
  writeFileSync(fichierVersion, `// Version de l'appli : fichier généré par scripts/gen-sw.mjs (la même que dans sw.js), ne pas modifier à la main.\nexport const VERSION = '${v}';\n`);
  writeFileSync(page, readFileSync(page, 'utf8').replace(BALISE, `$1${v}$2`));
};
if (!existsSync(fichierVersion)) ecrireVersion('0');

const files = walk(root);
const rel = (f) => './' + relative(root, f).split('\\').join('/');
const digest = (list) => {
  const hash = createHash('sha256');
  for (const f of list) { if (f === fichierVersion) continue; hash.update(relative(root, f)); hash.update(contenu(f)); }
  return hash.digest('hex').slice(0, 10);
};
// Les images (img/) ont leur propre cache, gardé d'une version à l'autre tant qu'elles ne changent pas.
const isGrand = (f) => rel(f).startsWith('./img/grand/');
const isImage = (f) => rel(f).startsWith('./img/') && !isGrand(f);
// Grandes images des jeux (img/grand/, ~4 Mo) : à la demande, gardées dans leur cache tant qu'elles ne changent pas.
// Moteur 3D (Three.js + Rapier, ~3 Mo, vendor/3d/) et sons du radeau (assets/sons/, ~0,5 Mo) : pas téléchargés d'office
// par tout le monde. Ils sont mis dans leur propre cache la première fois qu'on ouvre le jeu 3D, et gardés d'une version à
// l'autre tant qu'ils ne changent pas.
const is3d = (f) => rel(f).startsWith('./vendor/3d/') || rel(f).startsWith('./assets/sons/');
const grandVersion = digest(files.filter(isGrand));
const version = digest(files);
ecrireVersion(version); // avant les empreintes
const imgVersion = digest(files.filter(isImage));
const libVersion = digest(files.filter(is3d));
// Empreinte de chaque fichier (16 premiers caractères du SHA-256 de son contenu, comme le calcule le service worker) :
// à la mise à jour, un fichier dont l'empreinte n'a pas changé est recopié depuis l'ancien cache au lieu d'être
// retéléchargé (le dictionnaire js/data/mots.js fait à lui seul 1,7 Mo).
const empreinte = (f) => createHash('sha256').update(readFileSync(f)).digest('hex').slice(0, 16);
const appFiles = files.filter((f) => !isImage(f) && !isGrand(f) && !is3d(f));
const assets = { './': empreinte(join(root, 'index.html')) };
for (const f of appFiles) assets[rel(f)] = empreinte(f);
const images = files.filter(isImage).map(rel);

const sw = `// Service worker d'Ambiance — fichier généré par scripts/gen-sw.mjs, ne pas modifier à la main.
const VERSION = '${version}';
const CACHE = 'ambiance-' + VERSION;
// Images des jeux : cache à part, qui ne change que si une image change (pas retéléchargées à chaque mise à jour).
const IMG_CACHE = 'ambiance-img-${imgVersion}';
// Moteur 3D et sons du radeau : rempli seulement quand on ouvre le jeu 3D, gardé tant que ces fichiers ne changent pas.
const LIB_CACHE = 'ambiance-3d-${libVersion}';
// Grandes images des jeux : enregistrées à mesure qu'on les regarde.
const GRAND_CACHE = 'ambiance-grand-${grandVersion}';
// Fichiers de l'appli et empreinte de leur contenu (SHA-256, 16 caractères).
const ASSETS = ${JSON.stringify(assets, null, 2)};
const IMAGES = ${JSON.stringify(images, null, 2)};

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
`;
writeFileSync(join(root, 'sw.js'), sw);
console.log(`sw.js généré : version ${version}, ${Object.keys(assets).length} fichiers + ${images.length} images (cache ${imgVersion}), moteur 3D et sons du radeau à la demande (cache ${libVersion}).`);
