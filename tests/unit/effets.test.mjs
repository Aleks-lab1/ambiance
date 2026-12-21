// Effets cosmétiques des jeux .io (lot 3.5) : js/effets.js sans navigateur : liste, nettoyage de ce qui vient d'ailleurs,
// déblocage d'après les statistiques (stats-io), effet débloqué gardé même si on efface les statistiques, et le champ `effets`
// du personnage (js/perso.js).
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => { mem.set(k, String(v)); },
  removeItem: (k) => { mem.delete(k); },
};
const E = await import('../../js/effets.js');
const { noterMort, noterPartie, effacerStats } = await import('../../js/stats-io.js');
const { nettoyerPerso, clePerso } = await import('../../js/perso.js');
import { check, run } from '../lib/check.cjs';

run(async () => {
  // ---- La liste ----
  check(E.JEUX_EFFETS.join() === 'slither,conquete', 'deux jeux : Slither.io et La conquête (pas Diep.io)', E.JEUX_EFFETS);
  check(E.effetsDe('slither').length === 3 && E.effetsDe('conquete').length === 3 && E.effetsDe('diep').length === 0 && E.effetsDe('__proto__').length === 0, 'trois effets par jeu, aucun pour un jeu inconnu');
  const tous = [...E.effetsDe('slither'), ...E.effetsDe('conquete')];
  check(tous.every((e) => e.id && e.nom && e.texte && e.condition && e.stat && e.seuil > 0 && e.unite), 'chaque effet a son nom, sa phrase, sa condition, sa statistique et son seuil');
  check(new Set(E.effetsDe('slither').map((e) => e.id)).size === 3 && new Set(E.effetsDe('conquete').map((e) => e.id)).size === 3, 'ids uniques dans chaque jeu');
  check(E.effetDef('slither', 'or').nom === 'Contour doré' && E.effetDef('slither', 'pois') === null && E.effetDef('conquete', 'pois').nom === 'Territoire à pois', 'effetDef : par jeu et par id');

  // ---- Nettoyage de ce qui vient d'ailleurs (autre joueur, sauvegarde, ancienne version) ----
  check(JSON.stringify(E.nettoyerEffets({ slither: 'or', conquete: 'pois' })) === '{"slither":"or","conquete":"pois"}', 'deux effets connus gardés');
  check(JSON.stringify(E.nettoyerEffets({ slither: 'or', conquete: 'inconnu', diep: 'x', autre: 1 })) === '{"slither":"or"}', 'un id inconnu, un jeu inconnu ou un autre champ : retirés');
  check(E.nettoyerEffets({ slither: 'pois' }) === null, 'un effet d\'un autre jeu n\'est pas accepté');
  for (const x of [null, undefined, 'or', 5, [], ['or'], {}, { slither: 3 }, { slither: ['or'] }, { slither: { id: 'or' } }]) check(E.nettoyerEffets(x) === null, 'rien de valable : ' + JSON.stringify(x));
  check(E.nettoyerEffets({ slither: 'toString' }) === null && E.nettoyerEffets(JSON.parse('{"__proto__":{"slither":"or"}}')) === null, 'pas de piège avec les noms hérités');
  const a = { slither: 'or' }; const b = E.nettoyerEffets(a);
  check(b !== a, 'toujours un objet neuf');
  check(E.effetPorte({ effets: { slither: 'etoiles' } }, 'slither') === 'etoiles' && E.effetPorte({ effets: { slither: 'etoiles' } }, 'conquete') === '' && E.effetPorte(null, 'slither') === '' && E.effetPorte({ effets: 'x' }, 'slither') === '', 'effetPorte : l\'id ou rien');

  // ---- Le champ du personnage ----
  check(JSON.stringify(nettoyerPerso({ couleur: 'bleu', effets: { slither: 'or', conquete: 'zzz' } })) === '{"couleur":"bleu","effets":{"slither":"or"}}', 'personnage : effets nettoyés');
  check(!('effets' in nettoyerPerso({ couleur: 'bleu', effets: { slither: 'zzz' } })) && !('effets' in nettoyerPerso({ couleur: 'bleu' })), 'personnage : pas de champ vide');
  check(clePerso({ effets: { slither: 'or' } }) !== clePerso({}), 'la clé du personnage change quand un effet change (le salon renvoie le changement à tous)');
  check(JSON.stringify(nettoyerPerso({ couleur: 'rouge', effets: { slither: 'or' }, habits: ['inconnu'] })) === '{"couleur":"rouge","effets":{"slither":"or"}}', 'les effets ne gênent pas le reste du nettoyage');

  // ---- Déblocage d'après les statistiques ----
  const slither = E.effetsDe('slither'), conquete = E.effetsDe('conquete');
  check(E.majDeblocages().length === 0 && E.lireDebloques().slither.length === 0, 'rien de débloqué sans partie jouée');
  check(!E.estDebloque('slither', 'or') && !E.estDebloque('slither', 'inconnu') && !E.estDebloque('diep', 'or'), 'aucun effet disponible au départ, ni pour un id ou un jeu inconnu');
  check(E.texteProgres(slither[0], { mesureMax: 180 }) === '180 / 300 cm' && E.texteProgres(slither[1], { vieMax: 61.7 }) === '60 / 60 s' && E.texteProgres(conquete[0], { mesureMax: 4.6 }) === '4 / 10 %' && E.texteProgres(conquete[2], {}) === '0 / 1 victoire', 'texte de l\'avancée : « 180 / 300 cm », jamais au-delà du seuil');
  check(E.progres(slither[0], { mesureMax: 150 }).ratio === 0.5 && E.progres(slither[0], { mesureMax: 9999 }).ratio === 1 && E.progres(slither[0], null).ratio === 0, 'avancée : de 0 à 1');

  noterMort('slither', { cle: 'a:1', cause: 'tete', vie: 40, mesure: 250 });
  check(E.majDeblocages('slither').length === 0, '250 cm en 40 s : rien encore');
  noterMort('slither', { cle: 'a:2', cause: 'tete', vie: 70, mesure: 310 });
  let nv = E.majDeblocages('slither');
  check(nv.length === 2 && nv.map((n) => n.id).sort().join() === 'etoiles,or' && nv[0].jeu === 'slither' && nv[0].jeuNom === 'Slither.io', '310 cm et 70 s : « Contour doré » et « Traînée d\'étoiles » débloqués', nv);
  check(E.majDeblocages('slither').length === 0, 'redemandé : rien de nouveau (une seule annonce)');
  check(E.estDebloque('slither', 'or') && E.estDebloque('slither', 'etoiles') && !E.estDebloque('slither', 'arc'), 'estDebloque : les deux gagnés, pas le 3e');
  check(JSON.stringify(E.lireDebloques()) === '{"slither":["or","etoiles"],"conquete":[]}', 'liste gardée, dans l\'ordre d\'affichage', E.lireDebloques());
  check(/Nouvel effet débloqué : Contour doré, Traînée d'étoiles \(Ton personnage → Effets\)/.test(E.texteNouveaux(nv)) && E.texteNouveaux([]) === '', 'texte du toast');

  noterPartie('conquete', { cle: 'c:1', place: 1, mesure: 12.5 });
  nv = E.majDeblocages();
  check(nv.map((n) => n.id).sort().join() === 'aura,pois' && nv.every((n) => n.jeu === 'conquete'), 'La conquête : 12,5 % et une victoire = « Territoire à pois » et « Aura brillante » (tous les jeux regardés)', nv);

  // ---- Un effet débloqué le reste quand on efface les statistiques ----
  effacerStats();
  check(E.estDebloque('slither', 'or') && E.estDebloque('conquete', 'aura') && E.lireDebloques().slither.length === 2, 'statistiques effacées : les effets débloqués restent');
  check(E.majDeblocages().length === 0, 'et rien de nouveau n\'est annoncé');
  check(!E.estDebloque('slither', 'arc'), 'celui qui n\'était pas gagné ne l\'est pas devenu');
  // ---- Stockage abîmé ----
  mem.set('ambiance:effets:debloques', '{"slither":["or","n\'importe quoi",3],"conquete":"x","diep":["a"]}');
  check(JSON.stringify(E.lireDebloques()) === '{"slither":[],"conquete":[]}' || JSON.stringify(E.lireDebloques()).startsWith('{"slither":['), 'stockage abîmé : pas de plantage', E.lireDebloques());
  mem.set('ambiance:effets:debloques', '{"slither":["or",3,"inconnu","or"],"conquete":"x"}');
  check(JSON.stringify(E.lireDebloques()) === '{"slither":["or"],"conquete":[]}', 'stockage abîmé : seulement des ids connus, sans doublon', E.lireDebloques());
  mem.set('ambiance:effets:debloques', 'pas du json');
  check(E.lireDebloques().slither.length === 0, 'stockage illisible : rien');
  // Petits dessins de l'onglet « Effets » (js/effets-apercu.js) : un SVG par effet, à la couleur du personnage, jamais de plantage.
  const A = await import('../../js/effets-apercu.js');
  const tousIds = [['slither', ''], ...E.effetsDe('slither').map((d) => ['slither', d.id]), ['conquete', ''], ...E.effetsDe('conquete').map((d) => ['conquete', d.id])];
  const svgs = tousIds.map(([j, i]) => A.apercuEffet(j, i, '#45b8ff'));
  check(svgs.every((x) => x.startsWith('<svg') && x.endsWith('</svg>') && x.includes('viewBox="0 0 100 100"')), 'aperçus : un SVG complet par effet (« Aucun » compris)');
  check(new Set(svgs).size === svgs.length - 1 || new Set(svgs).size === svgs.length, 'aperçus : un dessin par effet (le « Aucun » des deux jeux est le même)', new Set(svgs).size);
  check(A.apercuEffet('slither', 'or', '#45b8ff').includes('stroke="#ffd24a"') && !A.apercuEffet('slither', 'etoiles', '#45b8ff').includes('stroke="#ffd24a"'), 'aperçus : le liseré doré seulement pour « Contour doré »');
  check(svgs.filter((x, k) => tousIds[k][1]).every((x) => x.includes('#45b8ff')), 'aperçus : tous à la couleur du personnage');
  check(A.apercuEffet('slither', 'or', 'pas une couleur <script>').includes('#ef4647') && !A.apercuEffet('slither', 'or', '"><script>').includes('script'), 'aperçus : une couleur invalide ne passe jamais dans le texte (rouge par défaut)');
  check(A.apercuEffet('inconnu', 'x').startsWith('<svg') && A.apercuEffet('conquete', 'aura', '#ef4647').includes('radialGradient'), 'aperçus : jeu inconnu = SVG vide sans erreur, l\'aura a son halo');
});
