// Patate chaude (js/patate-vue.js), 3 en 5 secondes (js/oral-vue.js), Dans sa tête et Qui suis-je ? (js/tete-vue.js) au style de
// l'accueil : à 320 × 568, tout se lit et tient ; secrets gardés, éléments gardés d'une mise à jour à l'autre ; la télé ; un seul téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { sortByDrag, shownOrder } = require('../lib/sort.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115], LI = '/js/online/live.js', TO = '/js/online/tour.js', SO = '/js/online/soiree.js';
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; const ok = H.G.action(H.room, H.s, p, x, H.api); if (ok) H.push(); return ok; }, [pid, a]);
const etat = (t, fn, k = '__h') => t.page.evaluate(([f, q]) => { const H = window[q]; new Function('H', f)(H); H.push(); }, [fn, k]);
const vue = (t, pid) => t.page.evaluate((p) => { const H = window.__h; return JSON.parse(JSON.stringify(H.G.view(H.room, H.s, p))); }, pid);
const scores = (t) => t.get(() => window.__h.room.players.map((p) => p.score)).then((x) => x.join());
const tient = (page) => page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
const lire = (d) => d.filter((x) => !/jn-tete|dépasse : (I|B|pt-)/.test(x));
async function jeu(mod, ex, st = {}) {
  const t = await mp(mod, ex, st, 4);
  await t.page.setViewportSize({ width: 320, height: 568 });
  // Comme dans le salon : la barre du haut prend 62 px.
  await t.page.evaluate(() => { const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1;padding-top:62px'; for (const e of wrap.children) e.style.cssText = e.id === 'v-A' ? '' : 'position:absolute;left:-9999px;width:390px'; });
  await W(400);
  return { t, A: t.at('A'), B: t.at('B'), async lisible(nom) {
    await W(500);
    const d = lire(await t.page.evaluate(defauts, ['#v-A .jn', MENTHE])); check(!d.length, `${nom} : tout se lit à 320 px`, d);
    const o = await tient(t.page); check(o[0] <= 1 && o[1] <= 0, `${nom} : rien à faire défiler`, o);
  }, async fin(nom) { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); } };
}

async function patate() {
  const { t, A, lisible, fin } = await jeu(LI, 'patateOnline', { rounds: 1, dur: 'long' });
  await etat(t, 'H.s.end+=60000;H.s.holder="B";H.s.order=["A","B","C","D"]'); await lisible('Patate chaude, la bombe chez un autre');
  check(await A.locator('.host-dock .btn').count() === 0 && !(await act(t, 'A', { type: 'pass' })), 'Patate chaude : sans la bombe, rien à passer');
  await A.locator('.ptt-j[data-pid=C]').evaluate((e) => { e.dataset.garde = '1'; });
  const x = () => A.locator('.bm-bomb').evaluate((e) => Math.round(e.getBoundingClientRect().left)); const x1 = await x();
  await etat(t, 'H.s.holder="A"'); await W(900); check(Math.abs((await x()) - x1) > 20, 'Patate chaude : la bombe saute chez moi'); await lisible('Patate chaude, la bombe chez moi');
  await A.locator('.ptt-j[data-pid=C]').click(); await W(150); check((await vue(t, 'A')).holder === 'C' && await A.locator('[data-garde]').count() === 1, 'Patate chaude : toucher un joueur lui lance la bombe');
  await act(t, 'C', { type: 'pass', to: 'A' }); await W(100); await A.getByRole('button', { name: 'Passer à Bob' }).click(); await W(150); check((await vue(t, 'A')).holder === 'B' && (await vue(t, 'A')).passes === 3, 'Patate chaude : le gros bouton passe au suivant');
  await etat(t, 'H.s.end=0'); await W(500); check(await A.locator('.ptt-boum').count() === 1 && /Bob prend/.test(await A.innerText()) && await scores(t) === '1,0,1,1', 'Patate chaude : BOUM, un point pour les autres'); await lisible('Patate chaude, BOUM');
  await A.getByRole('button', { name: 'Classement final' }).click(); await W(300); check(await A.locator('.podium').count() === 1, 'Patate chaude : podium à la fin'); await fin('Patate chaude');
}

async function cinq() {
  const { t, A, B, lisible, fin } = await jeu(TO, 'cinqOnline', { rounds: 5 });
  await etat(t, 'H.s.player="A";H.s.prompt="choses qu\'on trouve dans une salle de bain"'); await lisible('3 en 5 s, prêt');
  check(await B.locator('.c5s').isDisabled() && !(await act(t, 'B', { type: 'go' })), '3 en 5 s : seul le joueur lance le chrono');
  await A.locator('.c5s').click({ force: true }); await W(1200); check(/^[345]$/.test(await A.locator('.c5s b').innerText()) && await A.locator('.c5s.court').count() === 1, '3 en 5 s : toucher le chrono le lance'); await lisible('3 en 5 s, chrono');
  await etat(t, 'H.s.until=0'); await W(500); check(await A.getByRole('button', { name: 'Réussi' }).count() === 0 && await B.getByRole('button', { name: 'Réussi' }).count() === 1, '3 en 5 s : les autres jugent, pas le joueur');
  await B.getByRole('button', { name: 'Raté' }).dispatchEvent('click'); await W(150); check((await vue(t, 'A')).votes === null && await A.locator('.jn-rang .fait').count() === 1, '3 en 5 s : on voit qui a jugé, pas ce qu\'il a dit'); await lisible('3 en 5 s, on juge le joueur');
  await act(t, 'C', { type: 'judge', ok: true }); await act(t, 'D', { type: 'judge', ok: true }); await W(200);
  check(await A.locator('.c5s-camp.oui .jn-tete').count() === 2 && await scores(t) === '1,0,0,0' && /Bien joué/.test(await A.innerText()), '3 en 5 s : réussi, les avis sont montrés'); await lisible('3 en 5 s, résultat');
  await A.getByRole('button', { name: 'Joueur suivant' }).click(); await etat(t, 'H.s.player="B";H.s.phase="judge"'); await lisible('3 en 5 s, juger');
  await act(t, 'A', { type: 'judge', ok: false }); await act(t, 'C', { type: 'judge', ok: false }); await etat(t, 'H.room.players[3].on=false;H.G.onLeave(H.room,H.s,"D",H.api)'); await W(200); check((await vue(t, 'A')).phase === 'result', '3 en 5 s : le dernier juge s\'en va, la partie continue'); await fin('3 en 5 s');
}

async function tete() {
  const { t, A, lisible, fin } = await jeu(SO, 'danssateteOnline', { rounds: 4 });
  await etat(t, 'H.s.judge="B";H.s.round=2;H.s.theme="Les pires choses à entendre";H.s.items=["« Il faut qu\'on parle »","« Votre vol est annulé »","« Tu as grossi ? »","« C\'est la dernière fois »","« Rappelle-moi »"]'); await lisible('Dans sa tête, classer');
  await A.locator('.sort-item').first().evaluate((e) => { e.dataset.garde = '1'; });
  check(JSON.stringify(await sortByDrag(t.page, A, [1, 0, 2, 3, 4])) === '[1,0,2,3,4]', 'Dans sa tête : on classe en glissant dans la bulle');
  await act(t, 'C', { type: 'rank', o: [1, 0, 2, 4, 3] }); await W(150); check(await A.locator('[data-garde]').count() === 1 && JSON.stringify(await shownOrder(A)) === '[1,0,2,3,4]' && await A.locator('.pt-j.fait').count() === 1, 'Dans sa tête : la liste reste quand un autre valide');
  await A.getByRole('button', { name: 'Valider' }).click(); await act(t, 'B', { type: 'rank', o: [0, 1, 2, 3, 4] }); await W(200);
  check((await vue(t, 'A')).ranks === null && (await vue(t, 'A')).judgeRank === null, 'Dans sa tête : les classements restent secrets'); await lisible('Dans sa tête, envoyé');
  await A.getByRole('button', { name: 'Révéler maintenant' }).click(); await W(1900);
  check(JSON.stringify(await shownOrder(A)) === '[0,1,2,3,4]' && await A.locator('.sort-item.good').count() === 3 && await A.locator('.sort-item').nth(2).locator('.tet-gens .jn-tete').count() === 2, 'Dans sa tête : les cartes glissent, les têtes de ceux qui avaient juste');
  check(await scores(t) === '3,1,1,0' && /3 sur 5/.test(await A.innerText()), 'Dans sa tête : les points'); await lisible('Dans sa tête, révélation');
  await A.getByRole('button', { name: 'Tour suivant' }).click(); await W(200); check(await A.locator('.sort-wrap:not(.locked)').count() === 1, 'Dans sa tête : tour suivant'); await fin('Dans sa tête');
}

const QUI = 'H.s.order=["B","A","C","D"];H.s.asker="B";H.s.who={A:"Napoléon",B:"Zinédine Zidane",C:"Beyoncé",D:"La Belle au bois dormant"};';
async function quisuisje() {
  const { t, A, lisible, fin } = await jeu(SO, 'quisuisjeOnline');
  await etat(t, QUI); await lisible('Qui suis-je, un autre demande');
  check(!(await A.innerHTML()).includes('Napoléon') && (await A.innerText()).includes('Beyoncé') && (await vue(t, 'A')).ids.A === null, 'Qui suis-je : mon papier est secret, je lis celui des autres');
  const tv = await t.page.evaluate(async () => { const H = window.__h, { TV_PID } = await import('/js/online/kit.js'); return JSON.stringify(H.G.view(H.room, H.s, TV_PID)); }); check(!/Beyoncé|Napoléon|Zidane/.test(tv), 'Qui suis-je : la télé ne sait rien', tv);
  await A.locator('.qsj-guess input').fill('Zorro'); await etat(t, 'H.room.players[2].score=0'); await W(100); check(await A.locator('.qsj-guess input').inputValue() === 'Zorro', 'Qui suis-je : ce que je tape reste');
  await A.getByRole('button', { name: 'Deviner' }).click(); await W(150); check(/« Zorro » : non !/.test(await A.innerText()), 'Qui suis-je : raté'); await A.getByRole('button', { name: 'Au suivant' }).click(); await lisible('Qui suis-je, à moi');
  check(await A.locator('.qsj-j.moi.actif').count() === 1, 'Qui suis-je : mon tour');
  await etat(t, 'H.room.players.push({pid:"E",name:"Emma",score:0,on:true});H.G.onJoin(H.room,H.s,"E",H.api)'); check(!!(await t.get(() => window.__h.s.who.E)) && await A.locator('.qsj-j').count() === 5, 'Qui suis-je : un nouveau venu reçoit son papier'); await etat(t, 'H.room.players.pop();H.s.order.pop();delete H.s.who.E');
  await A.locator('.qsj-guess input').fill('napoleon'); await A.getByRole('button', { name: 'Deviner' }).click(); await W(200); check(await A.locator('.qsj-j.trouve').count() === 1 && /Bien trouvé/.test(await A.innerText()) && !(await A.locator('.qsj-guess').isVisible()), 'Qui suis-je : trouvé'); await lisible('Qui suis-je, trouvé');
  for (const p of ['B', 'C', 'D']) await act(t, p, { type: 'giveup' }); await W(300); check(await A.locator('.podium').count() === 1 && await A.locator('.qsj-j').count() === 4, 'Qui suis-je : podium et tous les papiers'); await fin('Qui suis-je');
}
async function sansParler() {
  const { t, A, B, lisible, fin } = await jeu(SO, 'quisuisjeOnline', { silent: true });
  await etat(t, QUI); await act(t, 'B', { type: 'ask', v: 'Est-ce que je suis quelqu\'un de connu dans le monde entier ?' }); await lisible('Qui suis-je sans parler, répondre');
  await A.getByRole('button', { name: 'Oui', exact: true }).click(); await W(150); check(await A.locator('.qsj-yn [aria-pressed=true]').count() === 1 && /1 oui/.test(await B.innerText()), 'Qui suis-je sans parler : ma réponse');
  await etat(t, 'H.s.q=null;H.s.asker="A";H.s.hist.A=[{n:90,t:"Suis-je une femme ?",verdict:"oui"},{n:91,t:"Suis-je en vie ?",verdict:"non"}]'); await lisible('Qui suis-je sans parler, demander'); check(/Ce que tu sais/.test(await A.innerText()), 'Qui suis-je sans parler : mes réponses gardées');
  await A.locator('.qsj-ask input').fill('Est-ce que je chante ?'); await A.getByRole('button', { name: 'Poser' }).click(); await act(t, 'C', { type: 'answer', v: 'non' }); await lisible('Qui suis-je sans parler, ma question'); await fin('Qui suis-je sans parler');
}

async function tele() {
  const t = await tvSim(); const tout = async (nom, sel) => { const f = await t.fits(); check(f === true && await t.page.locator(sel).count() > 0, `Télé, ${nom} : tout tient`, f); };
  const S = (k) => t.get((x) => window.__tv.s[x], k);
  await t.load(LI, 'patateOnline', { dur: 'long' }, 6); await W(700); await tout('Patate chaude', '.ptt.grand .bm-bomb[data-state=live]'); await etat(t, 'H.s.round++;H.s.theme={kicker:"Cite…",text:"Une chose qu\'on trouve dans un sac à main"}', '__tv'); await W(600); await tout('Patate chaude, long thème', '.ptt-carte'); check(await t.page.locator('.ptt-carte .big').evaluate((e) => e.scrollWidth <= e.clientWidth), 'Télé, Patate chaude : le long thème reste dans sa carte'); await etat(t, 'H.s.end=0', '__tv'); await W(800); await tout('Patate chaude BOUM', '.ptt-boum');
  await t.load(TO, 'cinqOnline', {}, 6); await etat(t, 'H.s.round++;H.s.prompt="choses qu\'on trouve dans une salle de bain"', '__tv'); await W(600); await tout('3 en 5 s', '.c5s'); const P = await S('player'); await t.act(P, { type: 'go' }); await W(500); await tout('3 en 5 s chrono', '.c5s.court'); await etat(t, 'H.s.until=0', '__tv'); await W(500); await tout('3 en 5 s juger', '.c5s-jury');
  for (const p of ['A', 'B', 'C', 'D', 'E', 'F'].filter((x) => x !== P)) await t.act(p, { type: 'judge', ok: true }); await W(1300); await tout('3 en 5 s résultat', '.c5s-camp.oui .jn-tete');
  await t.load(SO, 'danssateteOnline', {}, 6); await W(700); await tout('Dans sa tête', '.tet-vrac span'); const J = await S('judge'); await t.act(J, { type: 'rank', o: [4, 3, 2, 1, 0] }); await W(200); check(await t.page.locator('.tet .sort-item').count() === 0, 'Télé, Dans sa tête : rien avant la révélation');
  for (const p of ['A', 'B', 'C', 'D', 'E', 'F'].filter((x) => x !== J)) await t.act(p, { type: 'rank', o: [4, 3, 2, 0, 1] }); await W(900); await tout('Dans sa tête révélation', '.tet-gens .jn-tete');
  await t.load(SO, 'quisuisjeOnline', {}, 6); await W(600); await tout('Qui suis-je', '.qsj-mot.secret'); const who = await S('who'); const txt = await t.txt(); check(!Object.values(who).some((w) => txt.includes(w)), 'Télé, Qui suis-je : aucune identité'); await t.act('C', { type: 'guess', v: who.C }); await W(1500); check((await t.txt()).includes(who.C), 'Télé, Qui suis-je : trouvé, on la voit'); await tout('Qui suis-je trouvé', '.qsj-j.trouve');
  await t.load(SO, 'quisuisjeOnline', { silent: true }, 6); await t.act(await S('asker'), { type: 'ask', v: 'Est-ce que je suis quelqu\'un de connu dans le monde entier ?' }); await W(600); await tout('Qui suis-je sans parler', '.qsj-dit .qsj-q');
  check(!t.errors.length, 'Télé : aucune erreur', t.errors); await t.browser.close();
}

async function local() {
  const { browser, page, errors } = await open('#/patate', { deviceScaleFactor: 1, viewport: { width: 320, height: 568 } });
  const lisible = async (nom) => { await W(500); const d = lire(await page.evaluate(defauts, ['.jn', CORAIL])); check(!d.length, `${nom} : tout se lit à 320 px`, d); const o = await tient(page); check(o[0] <= 1 && o[1] <= 0, `${nom} : rien à faire défiler`, o); };
  await W(500); await page.getByText('Courte', { exact: true }).click(); await page.locator('.ap-pied .btn').first().click(); await lisible('Un téléphone, Patate chaude');
  await page.waitForSelector('.ptt-boum', { state: 'attached', timeout: 30000 }); await lisible('Un téléphone, BOUM'); await page.getByRole('button', { name: 'Nouvelle manche' }).click(); check(await page.locator('.bm-bomb[data-state=live]').count() === 1 && !(await page.locator('.ptt-boum').count()), 'Un téléphone, Patate chaude : nouvelle manche');
  await page.goto('http://app.test/#/cinq'); await W(600); await page.locator('.ap-pied .btn').first().click(); await lisible('Un téléphone, 3 en 5 s');
  const q = await page.locator('.qcard .big').innerText(); await page.getByRole('button', { name: 'Autre consigne' }).click(); check(await page.locator('.qcard .big').innerText() !== q, 'Un téléphone, 3 en 5 s : autre consigne');
  await page.locator('.c5s').click({ force: true }); await W(5400); await lisible('Un téléphone, juger'); await page.getByRole('button', { name: 'Raté' }).click(); await lisible('Un téléphone, raté'); await page.getByRole('button', { name: 'Joueur suivant' }).click(); check(await page.locator('.c5s.pret').count() === 1, 'Un téléphone, 3 en 5 s : au suivant');
  const e = errors.filter((x) => !/WebSocket/.test(String(x))); check(!e.length, 'Un téléphone : aucune erreur', e); await browser.close();
}
run(async () => { await Promise.all([patate(), cinq(), tete(), quisuisje(), sansParler(), tele(), local()]); });
