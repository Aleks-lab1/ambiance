// Écrans télé des jeux (télé 1280 × 720, tests/lib/tv-sim.cjs) : pour chacun des jeux qui ont un écran télé
// (sauf les 11 premiers, testés par relay/tele.test.cjs et online/tele-secrets.test.cjs), on joue quelques
// coups et on vérifie ce qu'affiche la télé : question, carte, plateau, résultats, rien qui dépasse de
// l'écran, aucune erreur. Avec SHOTS=1 : une capture par étape dans tests/out/tv-*.png.
const { tvSim } = require('../lib/tv-sim.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));
const S = (t, k) => t.get((key) => window.__tv.s[key], k); // valeur de l'état de l'hôte

// [module, export, réglages, joueurs, scénario(t, see)] ; see(étape, regex attendue) vérifie l'écran.
const GAMES = [
  ['/js/online/vote.js', 'voteTP', {}, 4, async (t, see) => {
    await see('vote', /Tu préfères/i, '.camp');
    for (const [p, v] of [['A', 0], ['B', 1], ['C', 0], ['D', 0]]) await t.act(p, { type: 'vote', v });
    await see('résultats', /75 %/);
  }],
  ['/js/online/vote.js', 'voteDix', {}, 3, async (t, see) => {
    for (const [p, v] of [['A', 8], ['B', 4], ['C', 6]]) await t.act(p, { type: 'vote', v });
    await see('note moyenne', /Note moyenne 6,0 \/ 10/);
  }],
  ['/js/online/vote.js', 'voteQui', {}, 4, async (t, see) => {
    for (const [p, v] of [['A', 'B'], ['B', 'C'], ['C', 'B'], ['D', 'B']]) await t.act(p, { type: 'vote', v });
    await see('désigné', /Bob boit 3/, '.sus-j.sorti[data-pid="B"]');
  }],
  ['/js/online/vote.js', 'voteOp', {}, 3, async (t, see) => { await see('vote', /D'accord/); }],
  ['/js/online/vote.js', 'voteJamais', {}, 3, async (t, see) => {
    for (const [p, v] of [['A', 0], ['B', 1], ['C', 0]]) await t.act(p, { type: 'vote', v });
    await see('résultats', /2 coupables/, '.camp[data-c="0"] .camp-j[data-pid="C"]');
  }],
  ['/js/online/cartes.js', 'actionOnline', {}, 3, async (t, see) => {
    await see('choix', /Au tour d.*Action.*Vérité/);
    const w = await S(t, 'who');
    await t.act(w, { type: 'choose', kind: 'verite' });
    await see('carte', /Vérité/i, '.df-carte');
    await t.act(w, { type: 'done', ok: true });
    await see('fait', /\+1 point/);
  }],
  ['/js/online/cartes.js', 'etsiOnline', {}, 3, async (t, see) => { await see('carte', /Et si/i, '.df-carte'); }],
  ['/js/online/cartes.js', 'capOnline', {}, 3, async (t, see) => {
    await t.act(await S(t, 'who'), { type: 'done', ok: false });
    await see('refus', /n'est pas cap.*Gage/);
  }],
  ['/js/online/hasard.js', 'bouteilleOnline', {}, 5, async (t, see) => {
    await see('anneau', /Qui la bouteille va-t-elle désigner/, '.bt-ring .bt-bottle');
    await t.act(await S(t, 'spinner'), { type: 'spin' });
    await W(3900);
    await see('défi', /C'est .+ !.*Refuser/s, '.bt-name.hit');
  }],
  ['/js/online/hasard.js', 'roueOnline', {}, 3, async (t, see) => {
    await t.act(await S(t, 'who'), { type: 'spin' });
    await W(4600);
    await see('gage', /Ensuite/, '.wheel-wrap .ro-disque svg');
  }],
  ['/js/online/hasard.js', 'doigtOnline', { mode: 'order' }, 3, async (t, see) => {
    await t.act('A', { type: 'hold', on: true });
    await see('doigts', /1 doigt sur 3/);
    await t.act('B', { type: 'hold', on: true }); await t.act('C', { type: 'hold', on: true });
    await W(2600);
    await see('ordre', /L'ordre de jeu/, '.tirage .sus-num:not(:empty)');
  }],
  ['/js/online/hasard.js', 'outilsOnline', {}, 3, async (t, see) => {
    await t.act('B', { type: 'roll' });
    await see('dés', /Lancés par Bob/, '.otl-des .die');
    await t.act('A', { type: 'tab', tab: 'chrono' });
    await see('chrono', /1:00/, '.otl-heure');
  }],
  ['/js/online/paquet.js', 'roiOnline', {}, 3, async (t, see) => {
    await t.act(await S(t, 'who'), { type: 'draw' });
    await see('carte', /Carte d/, '.ct-roi .flip3 .pc');
  }],
  ['/js/online/paquet.js', 'plusmoinsOnline', {}, 2, async (t, see) => {
    await see('cartes', /plus haute ou plus basse/, '.ct-pm .pc.back');
    await t.act(await S(t, 'who'), { type: 'guess', up: true });
    await see('carte suivante', /Bien vu|Raté|Égalité/, '.flip3');
  }],
  ['/js/online/paquet.js', 'busOnline', {}, 2, async (t, see) => {
    await see('bus', /Rouge ou noir/, '.ct-bus .ct-fen.ici');
    await t.act(await S(t, 'who'), { type: 'answer', choice: 'rouge' });
    await see('1re carte', /Plus ou moins que|Raté/);
  }],
  ['/js/online/plateau.js', 'memoryOnline', { pairs: 8 }, 2, async (t, see) => {
    const cur = await S(t, 'cur');
    await t.act(cur, { type: 'flip', i: 0 });
    await see('plateau', /Encore une carte/, '.tv-mem .mc.up');
  }],
  ['/js/online/plateau.js', 'yamsOnline', {}, 3, async (t, see) => {
    await t.act(await S(t, 'cur'), { type: 'roll' });
    await see('dés', /Lancer 1\/3/, '.ys-piste .die');
  }],
  ['/js/online/menteur.js', 'default', {}, 3, async (t, see) => {
    await see('dés cachés', /Aucune annonce/, '.tv .prd-dos');
    await t.act(await S(t, 'turn'), { type: 'bid', q: 9, f: 6 });
    await see('annonce', /annonce/, '.tv .prd-n .die');
    await t.act(await S(t, 'turn'), { type: 'call' }); await W(5200);
    await see('compte', /perd un dé/, '.tv .prd-j.perd');
  }],
  ['/js/online/plateau.js', 'batailleOnline', {}, 3, async (t, see) => {
    await see('placement', /Place sa flotte/);
    await t.act('A', { type: 'ready' }); await t.act('B', { type: 'ready' });
    const s = await t.get(() => ({ turn: window.__tv.s.turn, duo: window.__tv.s.duo }));
    await t.act(s.duo[s.turn], { type: 'fire', i: 0 });
    await see('tir', /Vise|Rejoue/, '.tv .bn-cell:is(.miss, .hit)');
    check(await t.page.locator('.tv .bn-bateau').count() === 0, 'Bataille navale : les bateaux restent cachés à la télé');
  }],
  ['/js/online/mots.js', 'morpionOnline', { game: 'quatre' }, 3, async (t, see) => {
    const s = await t.get(() => ({ turn: window.__tv.s.turn, duo: window.__tv.s.duo }));
    await t.act(s.duo[s.turn], { type: 'play', i: 3 });
    await W(1200);
    await see('4 en ligne', /Alice/, '.mo .c4-disc');
  }],
  ['/js/online/mots.js', 'penduOnline', {}, 3, async (t, see) => {
    await W(2500);
    await t.act(await S(t, 'cur'), { type: 'letter', k: 'E' });
    await see('mot à trous', /Mot 1 sur 3/, '.pd-dessin svg');
  }],
  ['/js/online/mots.js', 'motmystereOnline', {}, 3, async (t, see) => {
    await W(2500);
    await t.act('B', { type: 'guess', w: 'pomme' });
    await see('course', /Bob/, '.mm-mini i.absent');
  }],
  ['/js/online/mots.js', 'petitbacOnline', {}, 3, async (t, see) => {
    await see('lettre', /Manche 1\/3/, '.tv-letter');
    const s = await t.get(() => ({ cats: window.__tv.s.cats, L: window.__tv.s.letter }));
    for (const p of ['A', 'B']) await t.act(p, { type: 'save', list: s.cats.map((c, i) => s.L + 'aa' + i) });
    await t.act('A', { type: 'stop' });
    await see('tableau', /STOP d'Alice/, '.tv-pb .ans');
  }],
  ['/js/online/tour.js', 'debatsOnline', {}, 4, async (t, see) => {
    await see('pour', /défend le Pour/, '.dbt-c.parle');
  }],
  ['/js/online/tour.js', 'cinqOnline', {}, 3, async (t, see) => {
    await t.act(await S(t, 'player'), { type: 'go' });
    await see('chrono', /Cite 3/i, '.c5s.court');
  }],
  ['/js/online/tour.js', 'deuxOnline', {}, 3, async (t, see) => {
    const p = await S(t, 'teller');
    await t.act(p, { type: 'submit', items: ['Une vérité', 'Un mensonge', 'Une autre vérité'], lie: 1 });
    await see('anecdotes', /Un mensonge/, '.dv-a');
  }],
  ['/js/online/soiree.js', 'curseurOnline', {}, 3, async (t, see) => {
    await t.act(await S(t, 'giver'), { type: 'clue', v: 'soupe' });
    await see('indice', /« soupe »/, '.wl .wl-boite');
  }],
  ['/js/online/soiree.js', 'danssateteOnline', {}, 3, async (t, see) => {
    await see('thème', /Dans la tête d/i, '.tet-vrac span');
  }],
  ['/js/online/soiree.js', 'quisuisjeOnline', {}, 3, async (t, see) => { await see('papiers', /pose une question/, '.qsj.grand .qsj-mot.secret'); }],
  ['/js/online/soiree.js', 'ordreOnline', {}, 2, async (t, see) => {
    const sol = await S(t, 'sol');
    await t.act('A', { type: 'order', o: sol }); await t.act('B', { type: 'order', o: sol.slice().reverse() });
    await see('frise', /La bonne réponse/, '.fr-tele.fini .fr-carte');
  }],
  ['/js/online/soiree.js', 'chifoumiOnline', {}, 3, async (t, see) => {
    for (const [p, c] of [['A', 'pierre'], ['B', 'feuille'], ['C', 'ciseaux']]) await t.act(p, { type: 'pick', c });
    await W(1900);
    await see('mains', /\+1/, '.ch-j.montre');
  }],
  ['/js/online/equipes.js', 'eqMI', {}, 4, async (t, see) => {
    const gv = await t.get(() => { const s = window.__tv.s; const tm = s.teams[s.team]; return tm[s.giverIdx[s.team] % tm.length]; });
    await t.act(gv, { type: 'start' }); await t.act(gv, { type: 'ok' });
    await see('équipes', /devinez/, '.tv-eqt.cur');
    const w = await t.get(() => window.__tv.s.word[0]);
    check(!(await t.txt()).includes(w), 'Mots interdits : le mot n\'est pas affiché à la télé', w);
  }],
  ['/js/online/equipes.js', 'chapeauOnline', {}, 4, async (t, see) => { await see('chapeau', /Manche 1\/3/, '.tv-eqt'); }],
  ['/js/online/unisson.js', 'default', {}, 3, async (t, see) => {
    for (const [p, x] of [['A', 'Chat'], ['B', 'chats'], ['C', 'Chien']]) await t.act(p, { type: 'answer', v: x });
    await see('groupes', /Chat/, '.tr-enclos.devant');
  }],
  ['/js/online/bonmot.js', 'default', { pos: 'start' }, 3, async (t, see) => { // lettres au début (par défaut « Mélangé » : place tirée au hasard)
    await W(7000);
    const cur = await t.get(() => window.__tv.s.order[window.__tv.s.turn % window.__tv.s.order.length]);
    // Le mot s'écrit en direct dans le champ, sous la tuile de bois de la lettre imposée.
    await t.act(cur, { type: 'typing', v: 'onjou' });
    await see('saisie en direct', /o n j o u/, '.tv-bm-card .bm-word .bm-c');
    check(await t.get(() => document.querySelector('.tv-bm .bm-bomb').getBoundingClientRect().width > 80), 'bonmot : la bombe est bien visible à la télé');
    await t.act(cur, { type: 'word', v: (await t.get(() => window.__tv.s.letters)) + 'xqzw' });
    await see('mot refusé', /pas dans le dictionnaire/, '.tv-bm .bm-msg');
    const ex = await t.get(async () => { const s = window.__tv.s; const d = await (await import('/js/bonmot-core.js')).loadDico(); return d.examples(s.letters, s.pos, new Set(), 1)[0]; });
    await t.act(cur, { type: 'word', v: ex });
    await see('mot validé', /validé|lettres !/i, '.tv-bm .bm-stamp');
  }],
  ['/js/online/bonmot.js', 'default', { theme: 'animaux', pos: 'end', len: 1 }, 3, async (t, see) => {
    await W(7000);
    await see('thème', /Un animal qui finit par/i, '.tv-bm-card .bm-letters .bm-t');
  }],
  ['/js/online/oral.js', 'frontOnline', {}, 3, async (t, see) => {
    await t.act(await S(t, 'guesser'), { type: 'start' });
    await see('devine', /devine/);
    const w = await S(t, 'word');
    check(!(await t.txt()).includes(w), 'Sur le front : le mot n\'est pas affiché à la télé', w);
  }],
  ['/js/online/oral.js', 'niouiOnline', {}, 3, async (t, see) => {
    await t.act(await S(t, 'victim'), { type: 'start' });
    await see('question', /demande à/i, '.nn-bulle');
  }],
  ['/js/online/live.js', 'patateOnline', {}, 3, async (t, see) => {
    await see('bombe', /a la bombe/, '.ptt.grand .bm-bomb[data-state=live]');
  }],
  ['/js/online/live.js', 'reflexesOnline', {}, 3, async (t, see) => {
    await see('attente', /Les yeux sur ton téléphone/, '.vv-tv .sus-j');
    for (const p of ['A', 'B', 'C']) await t.act(p, { type: 'tap', at: 1 });
    await see('temps', /trop tôt/, '.arr-l');
  }],
  ['/js/online/live.js', 'couleursOnline', {}, 3, async (t, see) => { await see('exemple', /Touche la couleur de l'encre/, '.cpg-ex .cpg-touche'); }],
  ['/js/online/live.js', 'sequenceOnline', {}, 2, async (t, see) => {
    await W(3600);
    await see('suite', /Regardez bien/, '.sm-tv .seq-pad');
  }],
  // Téléphone dessiné : la manche en cours (défi en grand), puis la révélation étape par étape (dessin retracé),
  // les réactions qui s'envolent, la fin. Partie complète sur les téléphones dans online/telephone.test.cjs.
  ['/js/online/telephone.js', 'default', { defis: 'toujours' }, 3, async (t, see) => {
    await see('écrire', /Manche 1 \/ 3.*Chacun écrit une phrase/, '.tel-tv-play .sus-j');
    const order = await S(t, 'order');
    for (const p of order) await t.act(p, { type: 'submit', round: 0, content: 'Un chat qui fait du ski' });
    await see('dessin + défi', /Tout le monde dessine.*Défi/i, '.tel-tv-defi .tel-defi.big');
    check(!(await t.txt()).includes('Un chat qui fait du ski'), 'Téléphone dessiné : les phrases ne sont pas affichées pendant la partie');
    const log = [{ k: 's', id: 1, c: '#e53935', w: 12, p: [80, 80, 300, 420, 520, 120, 720, 500] }, { k: 'h', t: 'e', x1: 300, y1: 200, x2: 500, y2: 400, c: '#1e63d6', w: 9, fl: 1 }];
    for (const p of order) await t.act(p, { type: 'submit', round: 1, content: log });
    for (const p of order) await t.act(p, { type: 'submit', round: 2, content: 'Un chat en luge' });
    await see('révélation', /Chaîne de .*a écrit/, '.tel-tv-rev .tel-tv-box.cur .tel-text.big');
    await t.act('A', { type: 'step' });
    await W(4600);
    await see('dessin retracé', /a écrit.*a dessiné/, '.tel-tv-box.prev .tel-text');
    const ink = await t.get(() => { const c = document.querySelector('.tel-tv-box.cur canvas.board'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 16) if (d[i] < 235 || d[i + 2] < 235) n++; return n; });
    check(ink > 1000, 'Téléphone dessiné : le dessin est retracé en grand à la télé', ink);
    await t.act('B', { type: 'react', r: 'feu' }); await t.act('C', { type: 'react', r: 'rire' });
    await W(200);
    check(await t.page.locator('.tel-fly.tv .tel-r').count() === 2 && /Bob/.test(await t.page.locator('.tel-fly.tv').innerText()), 'Téléphone dessiné : les réactions s\'envolent à la télé');
    await t.shot('telephone-reactions');
    await t.act('A', { type: 'step' });
    await see('devinette', /a dessiné.*a cru voir/, '.tel-tv-dots i.now');
    for (let k = 0; k < 10 && (await S(t, 'phase')) !== 'end'; k++) await t.act('A', { type: 'step' });
    await see('fin', /Toutes les chaînes sont révélées/, '.tel-tv-end:not(.hidden)');
  }],
  // Dans la foule (TV Mode seulement, temps réel) : la place et la foule ; partie complète dans online/foule.test.cjs.
  ['/js/online/foule.js', 'fouleOnline', { rounds: 1 }, 3, async (t, see) => {
    await see('compte à rebours', /Manche 1 \/ 1/);
    await W(3000);
    await see('partez', /Les passants ne poussent jamais/);
  }],
  // Quiz Royal : partie complète dans online/royal.test.cjs.
  ['/js/online/royal.js', 'royalOnline', {}, 5, async (t, see) => {
    await see('annonce', /Une erreur et tu tombes/, '.qr-j');
    await t.act('A', { type: 'next' });
    await see('question', /Question 1/, '.tv-opt');
  }],
  // La Fusée : partie complète dans online/fusee.test.cjs.
  ['/js/online/fusee.js', 'fuseeOnline', {}, 5, async (t, see) => {
    await see('annonce', /Tout le monde à bord/, '.fu-fusee');
    await t.act('A', { type: 'next' });
    await see('choix', /Étage 1\/8/, '.qr-j');
  }],
  // UNO : partie complète dans online/uno.test.cjs.
  ['/js/online/uno.js', 'unoOnline', {}, 4, async (t, see) => {
    await see('table', /Manche 1/, '.uno-tv-defausse .uno-svg');
    const cur = await S(t, 'cur');
    await t.act(cur, { type: 'draw' });
    await see('pioche', /pioche/, '.uno-tv-j');
  }],
  // La course des radeaux (TV Mode ou en ligne, temps réel) : équipes, puis la course ; partie complète dans online/radeaux.test.cjs.
  ['/js/online/radeaux.js', 'radeauxOnline', {}, 3, async (t, see) => {
    await see('équipes', /Le chef forme les équipes/, '.rdx-tv-team');
    await t.act('A', { type: 'go' });
    await W(4000);
    await see('course', /\d:\d\d/, '.rdx-tv:not(.hidden) canvas.rdx-cv'); // chrono de la course
    check(await t.page.locator('.rdx-tv-eq.hidden').count() === 1, 'radeaux (course) : les équipes laissent la place aux colonnes');
  }],
  // La conquête (TV Mode ou en ligne, temps réel) : toute la carte et le classement ; partie complète dans online/conquete.test.cjs.
  ['/js/online/conquete.js', 'conqueteOnline', { bots: 2 }, 3, async (t, see) => {
    await see('compte à rebours', /Le premier à 40 % de la carte gagne/, '.cq-tv-carte canvas');
    await W(3800);
    await see('partez', /\d:\d\d/, '.cq-tv-liste li');
  }],
  // La Grande Course (TV Mode seulement, temps réel) : un couloir par joueur ; partie complète dans online/course.test.cjs.
  ['/js/online/course.js', 'courseOnline', { rounds: 1 }, 3, async (t, see) => {
    await see('compte à rebours', /Manche 1 \/ 1/);
    await W(3200);
    await see('partez', /Tapez, tapez, tapez/);
  }],
  // Un seul joueur à la télé : la question, sa réponse, le résultat.
  ['/js/online/race.js', 'raceQuiz', { count: 2 }, 1, async (t, see) => {
    await see('seul', /./, '.tv-card');
    await t.act('A', { type: 'answer', v: 0 });
    // Pas see() : la bonne réponse grossit et, à droite, mord de 6 px sur la marge (sans rien couper), selon la question tirée.
    await W(700);
    check(await t.page.locator('.tv-res').count() === 1, 'race-quiz (seul résultat) : la télé montre le résultat du seul joueur', await t.txt());
  }],
  // La majorité : question longue, et rien ne sort des cartes ni ne passe par-dessus autre chose (fits() ne le voit pas).
  ['/js/online/majorite.js', 'default', {}, 4, async (t, see) => {
    await t.get(() => { window.__tv.s.q = { a: 'Avoir ton vendredi de congé (semaine de 4 jours)', b: 'Un petit succès de ton vivant puis être oublié(e)', pctA: 63, src: 'Sondage' }; window.__tv.push(); });
    const propre = () => t.get(() => {
      const r = (e) => e.getBoundingClientRect();
      const dedans = [...document.querySelectorAll('.mj-opt')].every((c) => [...c.querySelectorAll('.mj-opt-txt, .mj-voters')]
        .every((k) => r(k).top >= r(c).top && r(k).bottom <= r(c).bottom));
      const blocs = [...document.querySelectorAll('.mj-tv > *')].filter((e) => e.offsetHeight);
      return dedans && blocs.every((e, i) => !i || r(e).top >= r(blocs[i - 1]).bottom - 2);
    });
    await see('vote', /Tu préfères/, '.mj-opt.a');
    check(await propre(), 'majorite (vote) : rien ne se chevauche');
    for (const [p, v] of [['A', 0], ['B', 1], ['C', 0], ['D', 0]]) await t.act(p, { type: 'vote', v });
    await W(1200);
    await see('résultats', /Majorité.*63 %.*37 %/, '.mj-opt.winner .mj-voter');
    check(await propre(), 'majorite (résultats) : rien ne sort des cartes ni ne se chevauche');
  }],
];

run(async () => {
  const t = await tvSim();
  let n = 0;
  for (const [path, exp, st, players, scenario] of GAMES) {
    await t.load(path, exp, st, players);
    const id = await t.get(() => window.__tv.G.id);
    const see = async (step, re, sel) => {
      await W(700);
      const txt = await t.txt();
      const okSel = !sel || await t.page.locator(sel).count() > 0;
      check(re.test(txt) && okSel, `${id} (${step}) : la télé affiche ${re}${sel ? ' + ' + sel : ''}`, txt.slice(0, 220));
      check(await t.fits(), `${id} (${step}) : tout tient dans l'écran`);
      await t.shot(`${id}-${step.replace(/\W+/g, '-')}`);
    };
    try { await scenario(t, see); } catch (e) { check(false, `${id} : scénario`, e.message); }
    const { log } = await t.state();
    check(!log.length, `${id} : aucune erreur du jeu`, log);
    n++;
  }
  check(n === GAMES.length, `${n} écrans télé joués`);
  check(!t.errors.length, 'aucune erreur JS', t.errors);
  await t.browser.close();
});
