// Personnages pendant les parties (télé 1280 × 720, tests/lib/tv-sim.cjs) : « à qui le tour » montre le personnage
// du joueur (le même tant que c'est son tour, un nouveau qui arrive quand le tour passe) ; les têtes du classement
// sautent de joie quand le joueur marque, font la tête quand il se trompe (players[].oups de kit.js) et dorment
// quand il est déconnecté ; le personnage du tour réagit avec sa tête. Les erreurs des jeux de rapidité ne se voient
// qu'à la révélation de la réponse. (Ma tête dans la barre du téléphone : relay/tele.test.cjs.)
const { tvSim } = require('../lib/tv-sim.cjs');
const { check, run, wait } = require('../lib/check.cjs');

const NOMS = { A: 'Alice', B: 'Bob', C: 'Chloé' };
const COUL = { A: '#5fce4b', B: '#45b8ff', C: '#ffd02e' }; // vert, ciel, jaune (tv-sim.cjs)

run(async () => {
  const t = await tvSim();
  const S = (k) => t.get((key) => window.__tv.s[key], k);
  // Compteurs de réactions du dessin (data-joie, data-triste, data-dort de creerPerso) d'une tête du classement.
  const tete = (pid) => t.get((nom) => {
    const row = [...document.querySelectorAll('.tv-row')].find((r) => r.querySelector('.nm').textContent === nom);
    const svg = row && row.querySelector('.tv-tete svg.perso');
    return svg ? { joie: +svg.dataset.joie || 0, triste: +svg.dataset.triste || 0, dort: svg.dataset.dort === '1' } : null;
  }, NOMS[pid]);
  const tour = () => t.get(() => {
    const svg = document.querySelector('.tv-turn-perso svg.perso');
    if (!svg) return null;
    window.__tourVu = window.__tourVu || [];
    if (!window.__tourVu.includes(svg)) window.__tourVu.push(svg);
    return { couleur: svg.querySelector('.perso-couleur').getAttribute('fill'), n: window.__tourVu.indexOf(svg),
      pieces: [...svg.querySelectorAll('[data-piece]')].map((g) => g.dataset.piece).filter((x) => x !== 'triste').sort().join(),
      triste: +svg.dataset.triste || 0, joie: +svg.dataset.joie || 0, badge: !!document.querySelector('.tv-turn-perso .e svg, .tv-turn-perso .e') };
  });

  // ---------- 1. Le Pendu : à qui le tour, lettre trouvée, lettre ratée ----------
  await t.load('/js/online/mots.js', 'penduOnline', {}, 3);
  await wait(2500); // dictionnaire
  let cur = await S('cur');
  let tr = await tour();
  check(tr && tr.couleur === COUL[cur], 'à qui le tour : le personnage du joueur, à sa couleur', [cur, tr]);
  check(tr && tr.badge, 'à qui le tour : l\'emoji du jeu en pastille à ses pieds');
  check(await t.fits(), 'tout tient dans l\'écran avec le personnage');
  // Pièces du personnage (tv-sim.cjs : Bob en casquette, Chloé avec des yeux heureux et une moustache, David en gilet
  // avec une chaîne et un cache-œil).
  const PIECES = { A: '', B: 'tete:casquette', C: 'barbe:moustache,yeux:heureux', D: 'habits:gilet,cou:chaine,yeux:pirate' };
  check(tr && tr.pieces === PIECES[cur], 'à qui le tour : le personnage porte ses pièces', [cur, tr && tr.pieces]);
  const teteBob = await t.get(() => [...document.querySelectorAll('.tv-row')].find((r) => r.querySelector('.nm').textContent === 'Bob')?.querySelector('.tv-tete [data-piece="tete:casquette"]') != null);
  check(teteBob, 'classement : la tête de Bob porte sa casquette');
  const target = await S('target');
  const bonne = target.replace(/[^a-z]/g, '')[0].toUpperCase();
  const mauvaise = [...'WXZKJQYVBH'].find((k) => !target.includes(k.toLowerCase()));
  const avant = await tete(cur);
  const n0 = tr.n;
  await t.act(cur, { type: 'letter', k: bonne });
  await wait(400);
  const apres = await tete(cur);
  check(apres.joie === avant.joie + 1 && apres.triste === avant.triste, 'lettre trouvée : sa tête du classement saute de joie', [avant, apres]);
  tr = await tour();
  check(tr && tr.n === n0 && tr.joie >= 1, 'toujours son tour : le même personnage (pas recréé), qui saute aussi', tr);
  check((await S('cur')) === cur, '(il rejoue)');
  await t.act(cur, { type: 'letter', k: mauvaise });
  await wait(400);
  const rate = await tete(cur);
  check(rate.triste === apres.triste + 1 && rate.joie === apres.joie, 'lettre ratée : sa tête fait la tête', rate);
  const suivant = await S('cur');
  tr = await tour();
  check(suivant !== cur && tr && tr.couleur === COUL[suivant] && tr.n !== n0, 'le tour passe : le personnage du joueur suivant arrive', [suivant, tr]);
  const autres = await Promise.all(['A', 'B', 'C'].filter((p) => p !== cur).map(tete));
  check(autres.every((x) => x.joie === 0 && x.triste === 0), 'les autres têtes ne bougent pas', autres);
  await t.shot('reactions-pendu');

  // Joueur déconnecté : sa tête dort, se réveille à son retour.
  const dormeur = ['A', 'B', 'C'].find((p) => p !== suivant);
  await t.get((pid) => { window.__tv.room.players.find((p) => p.pid === pid).on = false; window.__tv.push(); }, dormeur);
  await wait(200);
  check((await tete(dormeur)).dort, 'joueur déconnecté : sa tête dort');
  await t.get((pid) => { window.__tv.room.players.find((p) => p.pid === pid).on = true; window.__tv.push(); }, dormeur);
  await wait(200);
  check(!(await tete(dormeur)).dort, 'de retour : elle se réveille');
  // Têtes au repos : rien ne bouge dans le classement entre deux réactions (mode repos de creerPerso).
  await wait(2500);
  const bouge = await t.get(() => new Promise((res) => {
    let n = 0; const obs = new MutationObserver(() => n++);
    obs.observe(document.querySelector('.tv-board'), { attributes: true, subtree: true });
    setTimeout(() => { obs.disconnect(); res(n); }, 700);
  }));
  check(bouge === 0, 'au repos, les têtes du classement ne bougent pas', bouge);

  // ---------- 2. Quiz : l'erreur ne se voit qu'à la révélation ----------
  await t.load('/js/online/race.js', 'raceQuiz', { count: 3, time: 20 }, 3);
  await wait(600);
  const Q = await t.get(() => window.__tv.s.list[window.__tv.s.i].ans.i);
  await t.act('A', { type: 'answer', v: Q });
  await t.act('B', { type: 'answer', v: (Q + 1) % 4 });
  await wait(400);
  const pendant = await tete('B');
  check(pendant.triste === 0 && pendant.joie === 0, 'Quiz : rien ne trahit une mauvaise réponse avant la révélation', pendant);
  await t.act('C', { type: 'answer', v: (Q + 2) % 4 }); // tout le monde a répondu : révélation
  await wait(500);
  check((await S('phase')) === 'reveal', '(révélation)');
  const [a, b, c] = await Promise.all(['A', 'B', 'C'].map(tete));
  check(a.joie === 1 && a.triste === 0, 'Quiz : bonne réponse → saute de joie', a);
  check(b.triste === 1 && c.triste === 1 && !b.joie && !c.joie, 'Quiz : mauvaise réponse → fait la tête, à la révélation', [b, c]);

  // ---------- 3. Le Bon Mot : BOUM = il fait la tête ----------
  await t.load('/js/online/bonmot.js', 'default', {}, 2);
  let boum = null;
  for (let i = 0; i < 60 && !boum; i++) {
    await wait(250);
    // Dès que c'est à quelqu'un d'écrire, la mèche est coupée : la bombe explose au prochain tour d'horloge.
    boum = await t.get(() => {
      const s = window.__tv.s;
      if (s.phase === 'play' && s.deadline > Date.now()) s.deadline = Date.now() - 1;
      return s.last && s.last.kind === 'fail' ? s.last.pid : null;
    });
  }
  check(!!boum, 'Bon Mot : la bombe explose');
  if (boum) {
    await wait(300);
    const x = await tete(boum);
    check(x.triste >= 1, 'Bon Mot : BOUM → son personnage fait la tête', x);
  }

  const { log } = await t.state();
  check(!log.length, 'aucune erreur des jeux', log);
  check(!t.errors.length, 'aucune erreur JS', t.errors);
  await t.browser.close();
});
