// Réflexes et Couleurs pièges (js/vite-vue.js), Pour ou contre (js/debat-vue.js), Chwazi et la Boîte à outils (js/hasard-vue.js) au
// style de l'accueil : à 320 × 568 tout se lit et tient ; secrets, éléments gardés d'une mise à jour à l'autre ; la télé ; un seul téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115], LI = '/js/online/live.js', TO = '/js/online/tour.js', HA = '/js/online/hasard.js';
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; const ok = H.G.action(H.room, H.s, p, x, H.api); if (ok) H.push(); return ok; }, [pid, a]);
const etat = (t, fn, k = '__h') => t.page.evaluate(([f, q]) => { const H = window[q]; new Function('H', f)(H); H.push(); }, [fn, k]);
const vue = (t, pid) => t.page.evaluate((p) => { const H = window.__h; return JSON.parse(JSON.stringify(H.G.view(H.room, H.s, p))); }, pid);
const scores = (t) => t.get(() => window.__h.room.players.map((p) => p.score)).then((x) => x.join());
const tient = (page) => page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
// Couleurs pièges : les mots mal colorés sont le jeu. Un personnage ou sa tête peut dépasser de son cadre.
const lire = (d) => d.filter((x) => !/jn-tete|jn-perso|dépasse : (I|B)\b|(ROUGE|BLEU|VERT|JAUNE|VIOLET|ORANGE)/.test(x));
async function jeu(mod, ex, st = {}) {
  const t = await mp(mod, ex, st, 4);
  await t.page.setViewportSize({ width: 320, height: 568 });
  // Comme dans le salon : la barre du haut prend 62 px.
  await t.page.evaluate(() => { const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1;padding-top:62px'; for (const e of wrap.children) e.style.cssText = e.id === 'v-A' ? '' : 'position:absolute;left:-9999px;width:390px'; });
  await W(300);
  return { t, A: t.at('A'), B: t.at('B'), async lisible(nom) {
    await W(600);
    const d = lire(await t.page.evaluate(defauts, ['#v-A .jn', MENTHE])); check(!d.length, `${nom} : tout se lit à 320 px`, d);
    const o = await tient(t.page); check(o[0] <= 1 && o[1] <= 0, `${nom} : rien à faire défiler`, o);
  }, async fin(nom) { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); } };
}

async function reflexes() {
  const { t, A, lisible, fin } = await jeu(LI, 'reflexesOnline', { rounds: 3 });
  await etat(t, 'H.s.goAt=Date.now()+60000;H.s.round=2'); await W(300); check(await A.locator('.rfx-feu[data-e=attends]').count() === 1, 'Réflexes : on attend le vert'); await lisible('Réflexes, attente');
  await A.locator('.rfx-feu').evaluate((e) => { e.dataset.garde = '1'; });
  await act(t, 'B', { type: 'tap', at: 1 }); await W(150);
  check(await A.locator('[data-garde]').count() === 1 && await A.locator('.jn-rang .fait').count() === 1, 'Réflexes : le feu reste quand un autre touche');
  const tv = await t.page.evaluate(async () => { const H = window.__h, { TV_PID } = await import('/js/online/kit.js'); return H.G.view(H.room, H.s, TV_PID).goAt; }); check(tv === 0, 'Réflexes : la télé ne sait pas quand le vert arrive');
  await etat(t, 'H.s.taps={};H.s.round=3;H.s.goAt=Date.now()+700'); await W(1100); check(await A.locator('.rfx-feu[data-e=vert]').count() === 1, 'Réflexes : le feu passe au vert tout seul');
  await A.locator('.rfx-feu').dispatchEvent('pointerdown'); await A.locator('.rfx-feu').dispatchEvent('pointerdown'); await W(200); check(/^\d+ ms$/.test(await A.locator('.rfx-dit b').innerText()), 'Réflexes : mon temps s\'affiche'); await lisible('Réflexes, touché');
  await act(t, 'B', { type: 'tap', at: 1 }); await etat(t, 'H.s.taps.C={rt:5};H.s.taps.D={rt:3000}'); await etat(t, 'H.s.goAt=0;H.G.tick(H.room,H.s,H.api);H.s.until=Date.now()+60000'); await W(300);
  check(JSON.stringify(await A.locator('.arr-pts').allInnerTexts()) === '["+3","+2","+1","−1"]' && /Chloé dégaine/.test(await A.innerText()) && await scores(t) === '2,-1,3,1', 'Réflexes : du plus rapide au faux départ', await A.locator('.arr-pts').allInnerTexts()); await lisible('Réflexes, résultats');
  await etat(t, 'H.s.until=0'); await W(500); check(await A.locator('.podium').count() === 1, 'Réflexes : podium'); await fin('Réflexes');
}

async function couleurs() {
  const { t, A, lisible, fin } = await jeu(LI, 'couleursOnline', { rounds: 1, time: 20 });
  await lisible('Couleurs pièges, exemple'); check(/^[123]$/.test(await A.locator('.cpg-trois').innerText()), 'Couleurs pièges : compte à rebours');
  await W(3200); check(await A.locator('.cpg-touche').count() === 4, 'Couleurs pièges : quatre touches'); await lisible('Couleurs pièges, en jeu');
  const toucher = (bon) => A.locator('.cpg').evaluate((e, ok) => { const c = e.querySelector('.cpg-mot').style.color, b = [...e.querySelectorAll('.cpg-touche')].find((x) => (getComputedStyle(x).backgroundColor === c) === ok); b.dispatchEvent(new Event('pointerdown', { cancelable: true })); }, bon);
  for (let i = 0; i < 5; i++) await toucher(true);
  check(/^6 points/.test(await A.locator('.pt-dit').innerText()) && /doublés/.test(await A.innerText()), 'Couleurs pièges : la cinquième bonne de suite compte double', await A.locator('.pt-dit').innerText());
  await A.locator('.cpg').evaluate((e) => { e.dataset.garde = '1'; }); await act(t, 'C', { type: 'score', n: 3 }); await W(100); check(await A.locator('[data-garde]').count() === 1, 'Couleurs pièges : ma manche continue quand un autre envoie');
  await toucher(false); await toucher(true); check(/^5 points/.test(await A.locator('.pt-dit').innerText()), 'Couleurs pièges : raté = un point de moins et une pause'); await W(700);
  check((await vue(t, 'B')).scores === null, 'Couleurs pièges : les scores restent cachés');
  await etat(t, 'H.s.st.level="piege";H.s.round=0.5;H.s.endAt=Date.now()+2500;H.s.scores={}'); await W(200); check(await A.locator('.cpg-touches.six .cpg-touche span').count() === 6, 'Couleurs pièges : niveau Piège, six touches avec un mot'); await lisible('Couleurs pièges, Piège');
  await etat(t, 'H.room.players.push({pid:"E",name:"Emma",score:0,on:true});H.s.round=0.7;H.s.phase="play";H.s.endAt=Date.now()+1200;H.s.scores={}'); await t.page.waitForSelector('#v-A .cpg-fin'); await lisible('Couleurs pièges, attente');
  await etat(t, 'H.room.players.pop();H.s.round=1;H.s.phase="result";H.s.scores={A:14,B:9,C:22,D:3}'); await W(300); check(/Chloé gagne la manche/.test(await A.innerText()) && /David a le plus petit score/.test(await A.innerText()), 'Couleurs pièges : résultats'); await lisible('Couleurs pièges, résultats');
  await A.getByRole('button', { name: 'Classement final' }).click(); await W(300); check(await A.locator('.podium').count() === 1, 'Couleurs pièges : podium'); await fin('Couleurs pièges');
}

async function debats() {
  const { t, A, B, lisible, fin } = await jeu(TO, 'debatsOnline', { rounds: 5 });
  const SUJET = 'H.s.topic="Il faut interdire les réveils le lundi matin, même pour les pompiers ?";';
  await etat(t, `H.s.round=2;${SUJET}H.s.pour="A";H.s.contre="C"`); await lisible('Pour ou contre, je parle');
  check(await A.locator('.dbt-c.parle[data-c="0"] .dbt-bulle').isVisible() && await B.getByRole('button', { name: 'J\'ai fini' }).count() === 0, 'Pour ou contre : celui qui parle est mis en avant, lui seul peut finir');
  await A.locator('.dbt-c').first().evaluate((e) => { e.dataset.garde = '1'; }); await A.getByRole('button', { name: 'J\'ai fini' }).click(); await W(200); check(await A.locator('.dbt-c.parle[data-c="1"]').count() === 1 && await A.locator('[data-garde]').count() === 1, 'Pour ou contre : au tour du Contre');
  await act(t, 'C', { type: 'done' }); await W(200); check(await A.locator('.dbt-c:not(:disabled)').count() === 0 && await B.locator('.dbt-c:not(:disabled)').count() === 2, 'Pour ou contre : les orateurs ne votent pas');
  await act(t, 'B', { type: 'vote', v: 1 }); await W(150); const v = await vue(t, 'A'); check(v.votes === null && v.mine === null && await A.locator('.jn-rang .fait').count() === 1 && !(await A.locator('.dbt-voix b').count()), 'Pour ou contre : on voit qui a voté, pas pour qui');
  await act(t, 'D', { type: 'vote', v: 1 }); await W(300); check(await A.locator('.dbt-c.gagne[data-c="1"] .dbt-gens .jn-tete').count() === 2 && await scores(t) === '0,0,1,0' && /Tu prends/.test(await A.innerText()), 'Pour ou contre : le gagnant et ses voix'); await lisible('Pour ou contre, résultat');
  await A.getByRole('button', { name: 'Débat suivant' }).click(); await etat(t, `${SUJET}H.s.round=9;H.s.pour="B";H.s.contre="C";H.s.phase="vote"`); await lisible('Pour ou contre, voter');
  await A.locator('.dbt-c').first().click(); await W(200); check((await vue(t, 'A')).mine === 0 && await A.locator('.dbt-c.mien[aria-pressed=true]').count() === 1, 'Pour ou contre : toucher un camp = voter'); await lisible('Pour ou contre, voté'); await fin('Pour ou contre');
}

async function chwazi() {
  const { t, A, lisible, fin } = await jeu(HA, 'doigtOnline', { mode: 'one' });
  await act(t, 'B', { type: 'hold', on: true }); await lisible('Chwazi, attente');
  await A.locator('.hold-pad').dispatchEvent('pointerdown', { pointerId: 1 }); await W(150); await A.locator('.hold-pad').evaluate((e) => { e.dataset.garde = '1'; });
  check((await vue(t, 'A')).hold.length === 2 && /2 doigts sur 4/.test(await A.innerText()), 'Chwazi : mon doigt compte'); await lisible('Chwazi, doigt posé');
  for (const p of ['C', 'D']) await act(t, p, { type: 'hold', on: true }); await W(400); check(await A.locator('.hold-pad.compte[data-garde]').count() === 1 && /^[123]$/.test(await A.locator('.hold-pad b').innerText()), 'Chwazi : compte à rebours sous le doigt');
  await W(2300); check(/Qui commence/.test(await A.innerText()) && !(await A.locator('.sus-j.sorti').count()), 'Chwazi : suspense, le gagnant n\'est pas encore montré');
  await t.page.waitForSelector('#v-A .sus-j.sorti'); const w = (await vue(t, 'A')).res.winner; check(await A.locator('.sus-j.sorti').getAttribute('data-pid') === w, 'Chwazi : la lumière s\'arrête sur celui que l\'hôte a tiré'); await lisible('Chwazi, gagnant');
  await A.getByRole('button', { name: 'Recommencer' }).click(); await W(200); check(await A.locator('.hold-pad:not(.on)').count() === 1, 'Chwazi : on recommence');
  await etat(t, 'H.s.st.mode="order"'); await A.getByRole('button', { name: 'Tirer au sort sans attendre' }).click(); await W(300); const o = (await vue(t, 'A')).res.order; check(JSON.stringify(await A.locator('.sus-j').evaluateAll((l) => l.map((e) => e.dataset.pid))) === JSON.stringify(o) && await A.locator('.sus-num').last().innerText() === '4', 'Chwazi : l\'ordre de jeu'); await lisible('Chwazi, ordre');
  await act(t, 'A', { type: 'again' }); await etat(t, 'H.s.st.mode="teams"'); await act(t, 'A', { type: 'draw' }); await W(200); check(await A.locator('.grp-e').count() === 2 && await A.locator('.grp-j').count() === 4 && await A.locator('.grp-e.moi').count() === 1, 'Chwazi : deux équipes'); await lisible('Chwazi, équipes'); await fin('Chwazi');
}

async function outils() {
  const { t, A, B, lisible, fin } = await jeu(HA, 'outilsOnline');
  await A.getByRole('button', { name: 'Lancer les dés' }).click(); await W(900); const d = (await vue(t, 'A')).dice.vals; check((await A.locator('.otl-total').innerText()) === `Total ${d[0] + d[1]}` && /par Alice/.test(await B.innerText()), 'Outils : les dés et leur total'); await lisible('Outils, dés');
  await A.locator('.die').first().evaluate((e) => { e.dataset.garde = '1'; }); await etat(t, 'H.room.players[1].score=0'); check(await A.locator('.die[data-garde]').count() === 1, 'Outils : les dés ne sont pas relancés par une mise à jour');
  await A.getByRole('button', { name: 'Plus' }).click(); await W(100); check(await A.locator('.die').count() === 3, 'Outils : un dé de plus');
  await A.getByRole('radio', { name: 'Pièce' }).click(); await W(100); check(await B.locator('.otl[data-outil=piece]').count() === 1 && await B.getByRole('radio').count() === 0, 'Outils : le chef choisit pour tous');
  for (const res of ['PILE', 'FACE', 'FACE', 'PILE']) await etat(t, `H.s.coin={res:"${res}",by:"B",k:H.s.coin.k+1,until:Date.now()}`);
  await W(1300); check(/Pile ! Lancée par Bob/.test(await A.innerText()) && await A.locator('.otl-piece').evaluate((e) => Number(/rotateX\((\d+)/.exec(e.style.transform)[1]) % 360) === 180, 'Outils : la pièce montre le bon côté'); await lisible('Outils, pièce');
  await A.getByRole('radio', { name: 'Équipes' }).click(); await A.getByRole('button', { name: 'Former les équipes' }).click(); await W(200); check(await A.locator('.grp-j').count() === 4, 'Outils : équipes'); await lisible('Outils, équipes');
  await A.getByRole('radio', { name: 'Chrono' }).click(); await A.getByRole('radio', { name: '30 s' }).click(); await A.getByRole('button', { name: 'Démarrer' }).click(); await W(1300); check(/0:2[89]/.test(await A.locator('.otl-heure').innerText()), 'Outils : le chrono tourne'); await lisible('Outils, chrono');
  await etat(t, 'H.s.chrono.end=0'); await W(500); check(/Temps écoulé/.test(await A.innerText()) && await A.getByRole('button', { name: 'Démarrer' }).count() === 1, 'Outils : temps écoulé');
  await A.getByRole('radio', { name: 'Points' }).click(); await W(100); await A.locator('.otl-l').nth(1).evaluate((e) => { e.dataset.garde = '1'; }); await A.getByRole('button', { name: 'Plus' }).nth(1).click(); await W(100);
  check(await scores(t) === '0,1,0,0' && await A.locator('.otl-l.tete[data-garde]').count() === 1 && await B.locator('.otl-pm').count() === 0, 'Outils : les points'); await lisible('Outils, points');
  await A.getByRole('button', { name: 'Remettre à zéro' }).click(); check(await scores(t) === '0,0,0,0', 'Outils : points à zéro'); await fin('Outils');
}

async function tele() {
  const t = await tvSim(); const tout = async (nom, sel) => { await W(900); const f = await t.fits(); check(f === true && await t.page.locator(sel).count() > 0, `Télé, ${nom} : tout tient`, f); };
  const S = (k) => t.get((x) => window.__tv.s[x], k);
  await t.load(LI, 'reflexesOnline', {}, 6); await etat(t, 'H.s.goAt=Date.now()+60000', '__tv'); await tout('Réflexes', '.sus-j'); for (const p of 'ABCDEF') await t.act(p, { type: 'tap', at: 1 }); await tout('Réflexes résultats', '.arr-l');
  await t.load(LI, 'couleursOnline', { time: 30 }, 6); await tout('Couleurs pièges exemple', '.cpg-ex'); await W(2800); await tout('Couleurs pièges', '.sus-j'); await etat(t, 'H.s.scores={A:4,B:9};H.s.phase="result"', '__tv'); await tout('Couleurs pièges résultats', '.arr-l');
  await t.load(TO, 'debatsOnline', {}, 6); await etat(t, 'H.s.round=2;H.s.topic="Il faut interdire les réveils le lundi matin, même pour les pompiers ?";H.s.pour="A";H.s.contre="C"', '__tv'); await tout('Pour ou contre', '.dbt-c.parle'); await etat(t, 'H.s.phase="vote"', '__tv'); await t.act('B', { type: 'vote', v: 1 }); await tout('Pour ou contre vote', '.jn-rang .fait'); check(await t.page.locator('.dbt-voix b').count() === 0, 'Télé, Pour ou contre : pas de voix avant la fin'); for (const p of 'DEF') await t.act(p, { type: 'vote', v: 1 }); await tout('Pour ou contre résultat', '.dbt-c.gagne');
  await t.load(HA, 'doigtOnline', { mode: 'one' }, 6); await t.act('B', { type: 'hold', on: true }); await tout('Chwazi', '.sus-j.sorti'); await t.act('A', { type: 'draw' }); await t.page.waitForSelector('.tirage .sus-j.sorti'); check(await t.page.locator('.tirage .sus-j.sorti').getAttribute('data-pid') === (await S('res')).winner, 'Télé, Chwazi : le même gagnant'); await tout('Chwazi gagnant', '.tirage');
  await t.load(HA, 'outilsOnline', {}, 6); await t.act('B', { type: 'roll' }); await tout('Outils dés', '.die'); for (const [tab, a, sel] of [['piece', { type: 'flip' }, '.otl-piece'], ['equipes', { type: 'teams' }, '.grp-e'], ['chrono', { type: 'chrono', op: 'start' }, '.otl-heure'], ['scores', { type: 'score', pid: 'B', d: 1 }, '.otl-l.tete']]) { await t.act('A', { type: 'tab', tab }); await t.act('A', a); await tout(`Outils ${tab}`, sel); }
  check(!t.errors.length && !(await t.state()).log.length, 'Télé : aucune erreur', [t.errors, (await t.state()).log]); await t.browser.close();
}

async function local() {
  const { browser, page, errors } = await open('#/debats', { deviceScaleFactor: 1, viewport: { width: 320, height: 568 } });
  const lisible = async (nom) => { await W(500); const d = lire(await page.evaluate(defauts, ['.jn', CORAIL])); check(!d.length, `${nom} : tout se lit à 320 px`, d); const o = await tient(page); check(o[0] <= 1 && o[1] <= 0, `${nom} : rien à faire défiler`, o); };
  await page.evaluate(() => localStorage.setItem('ambiance:players', '["Alice","Bob","Chloé"]')); await page.reload(); await W(900);
  const dock = page.locator('.host-dock .btn-primary');
  await page.locator('.ap-pied .btn').first().click(); await lisible('Un téléphone, Pour ou contre'); await dock.click(); check(await page.locator('.dbt-c.parle').count() === 1, 'Un téléphone, Pour ou contre : le Pour parle'); await dock.click(); await dock.click(); await page.locator('.dbt-c').nth(1).click(); await W(200); check(await page.locator('.dbt-c.gagne[data-c="1"]').count() === 1, 'Un téléphone, Pour ou contre : on touche le gagnant'); await lisible('Un téléphone, débat gagné');
  await page.goto('http://app.test/#/couleurs'); await W(700); await page.getByText('20 s', { exact: true }).click(); await page.locator('.ap-pied .btn').first().click(); await lisible('Un téléphone, Couleurs pièges'); await dock.click(); await W(2900); check(await page.locator('.cpg-touche').count() === 4, 'Un téléphone, Couleurs pièges : la manche part'); await page.getByRole('button', { name: 'Retour' }).first().click(); await W(300);
  await page.goto('http://app.test/#/doigt'); await W(700); await page.locator('.ap-pied .btn').first().click(); await W(300); for (const [x, y] of [[90, 220], [230, 300], [120, 440]]) await page.mouse.click(x, y); await W(200); check(await page.locator('.finger .jn-tete').count() === 3, 'Un téléphone, Chwazi : un personnage par doigt'); await page.waitForSelector('.finger.winner', { state: 'attached', timeout: 15000 }); check(await page.locator('.finger.loser').count() === 2, 'Un téléphone, Chwazi : un seul gagnant'); await page.getByRole('button', { name: 'Recommencer' }).click(); check(await page.locator('.finger').count() === 0, 'Un téléphone, Chwazi : on recommence'); await page.getByRole('button', { name: 'Fermer' }).click();
  await page.goto('http://app.test/#/duel'); await W(700); await page.locator('.ap-pied .btn').first().click(); await page.waitForSelector('.duel-half[data-e=attends]'); await page.locator('.duel-half').first().dispatchEvent('pointerdown'); await W(200); check(await page.locator('.duel-half[data-e=gagne] .duel-name b').innerText() === '1', 'Un téléphone, Réflexes : faux départ, point en face'); await page.locator('.duel-close').click();
  await page.goto('http://app.test/#/outils'); await W(700); await page.getByRole('radio', { name: 'Points' }).click(); await page.getByRole('button', { name: 'Reprendre les joueurs' }).click(); await page.getByRole('button', { name: 'Plus' }).nth(2).click(); check(/Chloé/.test(await page.locator('.otl-l.tete').innerText()), 'Un téléphone, Outils : les points'); await page.reload(); await W(900); check(/Chloé/.test(await page.locator('.otl-l.tete').innerText()), 'Un téléphone, Outils : les points sont gardés');
  const d = lire(await page.evaluate(defauts, ['.otl', [255, 255, 255]])); check(!d.length, 'Un téléphone, Outils : tout se lit', d);
  const e = errors.filter((x) => !/WebSocket/.test(String(x))); check(!e.length, 'Un téléphone : aucune erreur', e); await browser.close();
}
run(async () => { await Promise.all([reflexes(), couleurs(), debats(), chwazi(), outils(), tele(), local()]); });
