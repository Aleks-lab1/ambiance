// UNO (js/online/uno.js, js/games/uno.js) : tests complets en ligne (mp.cjs),
// à la télé (tv-sim.cjs, zéro secret, tout tient en 1280 × 720), en Local (robots + téléphone partagé)
// et lisibilité sur petit téléphone 320 × 568.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open, shot } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182];
const act = (t, pid, a) => t.page.evaluate(([p, x]) => {
  const H = window.__h;
  if (H.G.action(H.room, H.s, p, x, H.api)) H.push();
}, [pid, a]);

run(async () => {
  // 1. En ligne à 4 joueurs : vraies cartes SVG, règles spéciales (Skip, Reverse, cumul +2/+4, Joker, UNO/Contre-UNO, victoire)
  const t = await mp('/js/online/uno.js', 'unoOnline', { goal: 1, cumul: true, pioche: 'une' }, 4);
  await W(250);
  check(await t.at('A').locator('.uno-carte svg').count() === 7 && await t.at('B').locator('.uno-carte svg').count() === 7,
    'en ligne : chaque joueur reçoit 7 vraies cartes UNO en SVG');

  // Injecter un scénario déterministe pour tester chaque règle spéciale
  await t.page.evaluate(() => {
    const H = window.__h, s = H.s;
    s.cur = 'A';
    s.dir = 1;
    s.color = 'r';
    s.pendingDraw = 0;
    s.drawnId = 0;
    s.unoCall = {};
    s.unoVulnerable = null;
    s.discard = [{ id: 900, c: 'r', v: '5' }];
    s.hands = {
      A: [
        { id: 1, c: 'r', v: 'skip' },
        { id: 2, c: 'w', v: 'wild' },
        { id: 3, c: 'b', v: '9' },
      ],
      B: [
        { id: 10, c: 'r', v: '+2' },
        { id: 11, c: 'y', v: '3' },
      ],
      C: [
        { id: 20, c: 'r', v: 'rev' },
        { id: 21, c: 'g', v: '+2' },
        { id: 22, c: 'g', v: '6' },
      ],
      D: [
        { id: 30, c: 'w', v: '+4' },
        { id: 31, c: 'b', v: '4' },
      ],
    };
    H.push();
  });
  await W(200);

  // A joue Passer Rouge → B est sauté, c'est à C !
  await t.at('A').locator('.uno-carte[data-id="1"]').click();
  await W(200);
  check((await t.get(() => window.__h.s.cur)) === 'C', 'Passer : Bob est sauté, le tour passe à Chloé');

  // C joue Inversion Rouge → le sens s'inverse, c'est à B !
  await t.at('C').locator('.uno-carte[data-id="20"]').click();
  await W(200);
  const afterRev = await t.get(() => ({ dir: window.__h.s.dir, cur: window.__h.s.cur }));
  check(afterRev.dir === -1 && afterRev.cur === 'B', 'Inversion : le sens s\'inverse, le tour revient à Bob', afterRev);

  // B a 2 cartes et joue +2 Rouge SANS crier UNO → vulnérable, pile +2, tour à A (sens -1)
  await t.at('B').locator('.uno-carte[data-id="10"]').click();
  await W(200);
  const afterP2 = await t.get(() => ({ cur: window.__h.s.cur, pending: window.__h.s.pendingDraw, vuln: window.__h.s.unoVulnerable }));
  check(afterP2.pending === 2 && afterP2.vuln === 'B' && afterP2.cur === 'A',
    '+2 + oubli UNO : pile +2 active et Bob est vulnérable au Contre-UNO', afterP2);

  // C attrape B avec Contre-UNO ! → B pioche 2 cartes (passe de 1 à 3)
  await t.at('C').locator('.uno-btn-contre').click();
  await W(200);
  const afterContre = await t.get(() => ({ nB: window.__h.s.hands.B.length, vuln: window.__h.s.unoVulnerable }));
  check(afterContre.nB === 3 && afterContre.vuln === null, 'Contre-UNO : Bob pioche 2 cartes de pénalité', afterContre);

  // A ne peut pas cumuler (il a Wild et 9 Bleu) → il clique la pioche et prend 2 cartes, tour à D (sens -1)
  await t.at('A').locator('.uno-pioche').click();
  await W(200);
  const afterDrawP2 = await t.get(() => ({ nA: window.__h.s.hands.A.length, pending: window.__h.s.pendingDraw, cur: window.__h.s.cur }));
  check(afterDrawP2.nA === 4 && afterDrawP2.pending === 0 && afterDrawP2.cur === 'D',
    'encaissement +2 : Alice pioche 2 cartes, pile remise à 0, tour à David', afterDrawP2);

  // D a 2 cartes : il clique UNO ! puis joue +4 en choisissant Bleu → victoire imminente
  await t.at('D').locator('.uno-btn-uno').click();
  await W(150);
  check((await t.get(() => window.__h.s.unoCall.D)) === true, 'bouton UNO ! protège le joueur à 2 cartes');
  await t.at('D').locator('.uno-carte[data-id="30"]').click();
  await W(150);
  check(await t.at('D').locator('.uno-couleurs:not(.hidden) .uno-col-btn').count() === 4,
    'Joker / +4 : ouvre le sélecteur des 4 couleurs');
  await t.at('D').locator('.uno-col-btn.c-b').click();
  await W(200);
  const afterP4 = await t.get(() => ({ color: window.__h.s.color, pending: window.__h.s.pendingDraw, vuln: window.__h.s.unoVulnerable, cur: window.__h.s.cur }));
  check(afterP4.color === 'b' && afterP4.pending === 4 && afterP4.vuln === null && afterP4.cur === 'C',
    '+4 avec UNO crié : couleur Bleu, pile +4, David est protégé', afterP4);

  // C encaisse +4, B pioche (et passe si la carte piochée est jouable), A joue 9 Bleu, puis D pose sa dernière carte → victoire !
  await act(t, 'C', { type: 'draw' });
  await act(t, 'B', { type: 'draw' });
  await act(t, 'B', { type: 'pass' });
  await act(t, 'A', { type: 'play', id: 3 }); // 9 Bleu
  await W(150);
  await t.at('D').locator('.uno-carte[data-id="31"]').click(); // 4 Bleu : dernière carte !
  await W(350);
  const fin = await t.get(() => ({ phase: window.__h.s.phase, scoreD: window.__h.room.players.find((p) => p.pid === 'D').score }));
  check(fin.phase === 'end' && fin.scoreD > 0, 'dernière carte posée : manche gagnée, points UNO crédités, fin de partie', fin);
  check(/remporte la partie|Fin de la partie/.test(await t.txt('A')), 'podium affiché à la fin de la partie');

  // Vérification lisibilité + débordement sur petit téléphone 320 × 568 (partie neuve)
  const t320 = await mp('/js/online/uno.js', 'unoOnline', { goal: 1, cumul: true, pioche: 'une' }, 4);
  await t320.page.setViewportSize({ width: 320, height: 568 });
  await t320.page.evaluate(() => {
    const wrap = document.querySelector('#app > div');
    wrap.style.cssText = 'display:flex;flex-direction:column;flex:1';
    for (const e of wrap.children) e.style.cssText = e.id === 'v-A' ? '' : 'position:absolute;left:-9999px;width:390px';
  });
  await W(450);
  await shot(t320.page, 'uno-online-320');
  const pb = await t320.page.evaluate(defauts, ['#v-A .jn', MENTHE]);
  check(!pb.length, 'téléphone 320 px : tout est lisible et rien ne dépasse', pb);
  check(!t.errors.length && !t320.errors.length, 'en ligne : aucune erreur JS', [t.errors, t320.errors]);
  await t.browser.close();
  await t320.browser.close();

  // Vérifier que lorsque l'option est désactivée, la pose multiple est refusée
  const tOff = await mp('/js/online/uno.js', 'unoOnline', { goal: 1, cumul: true, pioche: 'une', memeChiffre: false }, 2);
  await tOff.page.evaluate(() => {
    const H = window.__h, s = H.s;
    s.cur = 'A'; s.color = 'r'; s.discard = [{ id: 900, c: 'r', v: '7' }];
    s.hands = { A: [{ id: 1, c: 'r', v: '7' }, { id: 2, c: 'b', v: '7' }, { id: 3, c: 'g', v: '2' }], B: [{ id: 10, c: 'y', v: '4' }] };
    H.push();
  });
  const refused = await tOff.page.evaluate(() => window.__h.G.action(window.__h.room, window.__h.s, 'A', { type: 'play', ids: [1, 2] }, window.__h.api));
  check(refused === false, 'option désactivée : enchaîner 2 cartes du même chiffre est refusé');
  await tOff.browser.close();

  // Enchaînement même chiffre activé : sélection multi-cartes, badge d'ordre, UNO avant double, couleur = dernière carte
  const tc = await mp('/js/online/uno.js', 'unoOnline', { goal: 1, cumul: true, pioche: 'une', memeChiffre: true }, 3);
  await tc.page.evaluate(() => {
    const H = window.__h, s = H.s;
    s.cur = 'A'; s.dir = 1; s.color = 'r'; s.pendingDraw = 0; s.drawnId = 0; s.unoCall = {}; s.unoVulnerable = null;
    s.discard = [{ id: 900, c: 'r', v: '3' }];
    s.hands = {
      A: [{ id: 1, c: 'r', v: '7' }, { id: 2, c: 'b', v: '7' }, { id: 3, c: 'g', v: '4' }],
      B: [{ id: 10, c: 'y', v: '9' }, { id: 11, c: 'g', v: '9' }, { id: 12, c: 'r', v: '1' }, { id: 13, c: 'b', v: '2' }],
      C: [{ id: 20, c: 'b', v: '5' }, { id: 21, c: 'y', v: '2' }],
    };
    H.push();
  });
  await W(200);
  await tc.at('A').locator('.uno-carte[data-id="1"]').click(); // 7 Rouge (1)
  await W(150);
  check(await tc.at('A').locator('.uno-carte.sel .uno-sel-badge').innerText() === '1'
    && await tc.at('A').locator('.uno-carte.similaire[data-id="2"]').count() === 1,
  'enchaînement : la 1re carte est sélectionnée (badge 1) et l\'autre 7 est mis en avant');
  await tc.at('A').locator('.uno-carte[data-id="2"]').click(); // 7 Bleu (2)
  await W(150);
  await shot(tc.page, 'uno-chain-select');
  check(await tc.at('A').locator('.uno-btn-poser').innerText() === 'Poser 2× 7 (Bleu)'
    && await tc.at('A').locator('.uno-btn-uno').count() === 1,
  'enchaînement : bouton « Poser 2× 7 (Bleu) » et bouton UNO ! disponibles');
  await tc.at('A').locator('.uno-btn-uno').click();
  await W(150);
  await tc.at('A').locator('.uno-btn-poser').click();
  await W(200);
  const afterChain = await tc.get(() => ({
    nA: window.__h.s.hands.A.length,
    color: window.__h.s.color,
    top: window.__h.s.discard[window.__h.s.discard.length - 1],
    vuln: window.__h.s.unoVulnerable,
    count: window.__h.s.last.count,
    cur: window.__h.s.cur,
  }));
  check(afterChain.nA === 1 && afterChain.color === 'b' && afterChain.top.id === 2 && afterChain.vuln === null && afterChain.count === 2 && afterChain.cur === 'B',
    'enchaînement : 2× 7 posés d\'un coup, couleur finale Bleu, Alice protégée par UNO !', afterChain);
  // Vérifier que les erreurs d'enchaînement (chiffres différents ou +2) sont refusées
  const badChain = await tc.page.evaluate(() => {
    const H = window.__h, s = H.s;
    return H.G.action(H.room, s, 'B', { type: 'play', ids: [10, 12] }, H.api);
  });
  check(badChain === false, 'enchaînement de chiffres différents refusé par l\'hôte');
  check(!tc.errors.length, 'enchaînement en ligne : aucune erreur JS', tc.errors);
  await tc.browser.close();

  // 2. Mode télé (1280 × 720) : table géante, zéro secret, tout tient dans l'écran + splash d'enchaînement
  const tv = await tvSim();
  await tv.load('/js/online/uno.js', 'unoOnline', { goal: 1, cumul: true, pioche: 'une', memeChiffre: true }, 5);
  await W(300);
  await tv.page.evaluate(() => {
    const s = window.__tv.s;
    s.cur = 'A'; s.color = 'r'; s.discard = [{ id: 900, c: 'r', v: '3' }];
    s.hands.A = [{ id: 1, c: 'r', v: '7' }, { id: 2, c: 'g', v: '7' }, { id: 3, c: 'y', v: '2' }];
    window.__tv.G.action(window.__tv.room, s, 'A', { type: 'play', ids: [1, 2] }, window.__tv.api);
    window.__tv.push();
  });
  await W(250);
  await shot(tv.page, 'uno-tv');
  const tvHtml = await tv.page.locator('.uno-tv').innerHTML();
  check(await tv.page.locator('.uno-tv-defausse .uno-svg').count() >= 1 && await tv.page.locator('.uno-tv-j').count() === 5,
    'télé : défausse UNO en SVG et 5 joueurs affichés');
  check(await tv.page.locator('.uno-tv-splash').innerText() === '2× 7 !' && /enchaîne 2× 7/.test(await tv.txt()),
    'télé : affiche le splash « 2× 7 ! » lors d\'un enchaînement même chiffre');
  check(!tvHtml.includes('uno-carte jouable') && (await tv.get(() => window.__tv.G.tv(window.__tv.room, window.__tv.s).hand.length)) === 0,
    'télé : aucune main de joueur envoyée ni affichée');
  check(await tv.fits(), 'télé 1280 × 720 : rien ne dépasse de l\'écran');
  check(!tv.errors.length, 'télé : aucune erreur JS', tv.errors);
  await tv.browser.close();

  // 3. Mode Local : réglage « Enchaîner même chiffre » + contre des robots + mode se passer le téléphone (rideau de confidentialité)
  const loc = await open('#/uno');
  await W(450);
  check(/UNO/.test(await loc.page.locator('.screen').innerText()) && /Enchaîner même chiffre/.test(await loc.page.locator('.screen').innerText()),
    'Local : écran de réglages UNO avec l\'option « Enchaîner même chiffre »');
  await loc.page.getByRole('radiogroup').filter({ hasText: 'Oui' }).last().getByRole('radio', { name: 'Oui', exact: true }).click();
  await W(150);
  await loc.page.locator('.btn-big').last().click();
  await W(400);
  await shot(loc.page, 'uno-local-bots');
  check(await loc.page.evaluate(() => JSON.parse(localStorage.getItem('ambiance:uno')).memeChiffre) === true,
    'Local : l\'option « Enchaîner même chiffre » est mémorisée');
  check(await loc.page.locator('.uno-carte svg').count() === 7 && await loc.page.locator('.uno-adv').count() === 3,
    'Local robots : 7 cartes en main et 3 robots autour de la table');
  // Quitter la partie contre les robots et basculer en mode « Se passer le téléphone »
  await loc.page.getByRole('button', { name: 'Retour' }).click();
  await W(200);
  await loc.page.getByRole('button', { name: 'Quitter' }).click();
  await W(250);
  await loc.page.evaluate(() => localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob'])));
  await loc.page.getByRole('radio', { name: 'Se passer le téléphone', exact: true }).click();
  await W(250);
  await loc.page.locator('.btn-big').last().click();
  await W(300);
  check(await loc.page.locator('.uno-rideau:not(.hidden)').count() === 1 && await loc.page.locator('.uno-main-wrap.hidden').count() === 1,
    'Local téléphone partagé : le rideau cache les cartes avant de confirmer');
  await loc.page.locator('.uno-rideau button').click();
  await W(200);
  check(await loc.page.locator('.uno-rideau.hidden').count() === 1 && await loc.page.locator('.uno-carte').count() === 7,
    'Local téléphone partagé : toucher le rideau dévoile la main');
  check(!loc.errors.length, 'Local : aucune erreur JS', loc.errors);
  await loc.browser.close();
});
