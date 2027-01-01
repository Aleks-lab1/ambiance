// Heads Up! et Ni oui ni non (js/oral-vue.js), Herd Mentality et Deux vérités (js/troupeau-vue.js) au style de l'accueil : à 320 × 568,
// tout se lit et tient ; secrets gardés jusqu'à la révélation, éléments gardés d'une mise à jour à l'autre ; la télé ; un seul téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115], OR = '/js/online/oral.js', UN = '/js/online/unisson.js', TO = '/js/online/tour.js';
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; const ok = H.G.action(H.room, H.s, p, x, H.api); if (ok) H.push(); return ok; }, [pid, a]);
const etat = (t, fn, k = '__h') => t.page.evaluate(([f, q]) => { const H = window[q]; new Function('H', f)(H); H.push(); }, [fn, k]);
const vue = (t, pid) => t.page.evaluate((p) => { const H = window.__h; return JSON.parse(JSON.stringify(H.G.view(H.room, H.s, p))); }, pid);
const tient = (page) => page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
const lire = (d) => d.filter((x) => !/jn-tete|dépasse : (I|B|tr-j)/.test(x));
const HISTOIRES = ['Je parle japonais', 'J\'ai sauté en parachute', 'J\'ai raté mon avion'];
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

async function headsup() {
  const { t, A, B, lisible, fin } = await jeu(OR, 'frontOnline', { rounds: 1 });
  await etat(t, 'H.s.guesser="B"'); await lisible('Heads Up!, avant');
  await A.getByRole('button', { name: 'C\'est parti' }).click(); await etat(t, 'H.s.word="Machine à barbe à papa";H.s.wk++'); await lisible('Heads Up!, faire deviner');
  check((await A.locator('.carte-mot:not(.part)').innerText()).includes('Machine à barbe') && !(await B.innerHTML()).includes('barbe') && (await vue(t, 'B')).word === null, 'Heads Up! : le mot n\'est pas dans la page de celui qui devine');
  check(await A.locator('.or-front').isVisible(), 'Heads Up! : la carte est sur le front du personnage');
  await A.locator('.df-place .jn-perso').evaluate((e) => { e.dataset.garde = '1'; });
  await A.getByRole('button', { name: 'Trouvé !' }).click(); await W(150);
  check(await B.locator('.eq-coup .bon').innerText() === 'Trouvé !' && /1 trouvé/.test(await B.locator('.df-plus').innerText()) && await A.locator('[data-garde]').count() === 1, 'Heads Up! : tampon chez celui qui devine, le personnage reste le même');
  const wk = (await vue(t, 'A')).wk; await act(t, 'C', { type: 'ok', k: wk - 1 }); check((await vue(t, 'A')).found === 1, 'Heads Up! : deux « Trouvé » pour la même carte ne comptent qu\'une fois');
  await B.getByRole('button', { name: 'Passer ce mot' }).dispatchEvent('click'); await etat(t, 'H.s.deadline=0'); await W(500);
  check(await A.locator('.eq-mot').count() === 3 && /Bob a trouvé 1 mot/.test(await A.locator('.df-dit').innerText()), 'Heads Up! : le bilan montre les cartes'); await lisible('Heads Up!, bilan');
  await A.getByRole('button', { name: 'Joueur suivant' }).click(); await etat(t, 'H.s.guesser="A"'); await act(t, 'A', { type: 'start' }); await lisible('Heads Up!, deviner');
  check((await A.locator('.carte-mot:not(.part) .mot-w').innerText()) === '?', 'Heads Up! : à mon tour, la carte est face cachée');
  await etat(t, 'H.s.phase="end"'); await W(300); check(await A.locator('.podium').count() === 1, 'Heads Up! : podium à la fin'); await fin('Heads Up!');
}

async function nioui() {
  const { t, A, B, lisible, fin } = await jeu(OR, 'niouiOnline', { time: 30 });
  await etat(t, 'H.s.victim="B";H.s.asker="A"'); await lisible('Ni oui ni non, avant'); check(await A.locator('.nn-mots span').count() === 6, 'Ni oui ni non : les mots interdits sont montrés avant');
  await A.getByRole('button', { name: 'C\'est parti' }).click(); await lisible('Ni oui ni non, poser les questions');
  const q = (await vue(t, 'A')).q; await A.locator('.nn-bulle').click(); await W(150); const v = await vue(t, 'A');
  check(v.qn === 2 && v.q !== q && await B.locator('.nn-bulle').count() === 1, 'Ni oui ni non : toucher la bulle = question suivante');
  check(await B.getByRole('button', { name: /Buzzer|entendu/ }).count() === 0 && await t.at('C').getByRole('button', { name: 'Oui ou non entendu !' }).count() === 1, 'Ni oui ni non : tous ont le buzzer, sauf celui qui doit tenir');
  await t.at('C').getByRole('button', { name: 'Oui ou non entendu !' }).dispatchEvent('click'); await W(300);
  check(/Bob a craqué/.test(await A.innerText()) && /Buzzé par Chloé/.test(await A.innerText()) && await A.locator('.df-scene[data-etat=non]').count() === 1, 'Ni oui ni non : craqué, et qui a buzzé'); await lisible('Ni oui ni non, craqué');
  await A.getByRole('button', { name: 'Joueur suivant' }).click(); await etat(t, 'H.s.victim="A";H.s.asker="B"'); await act(t, 'A', { type: 'start' }); await lisible('Ni oui ni non, tenir');
  await etat(t, 'H.s.deadline=0'); await W(500); check((await t.get(() => window.__h.room.players[0].score)) === 1 && /Tu as tenu/.test(await A.innerText()), 'Ni oui ni non : tenu, +1 point'); await fin('Ni oui ni non');
}

async function herd() {
  const { t, A, lisible, fin } = await jeu(UN, 'default', { rounds: 2 });
  await etat(t, 'H.s.prompt="Un truc qu\'on emporte à la plage"'); await A.locator('input').fill('Serv');
  await act(t, 'C', { type: 'answer', v: 'La serviette' }); await W(150);
  check(await A.locator('input').inputValue() === 'Serv' && await A.locator('.tr-j.fait').count() === 1 && !/serviette/i.test(JSON.stringify(await vue(t, 'A'))), 'Herd Mentality : on voit qui a répondu, jamais quoi ; ce que je tape reste'); await lisible('Herd Mentality, écrire');
  await A.locator('.tr-j[data-pid=C]').evaluate((e) => { e.dataset.garde = '1'; });
  await A.locator('input').fill('serviettes'); await A.getByRole('button', { name: 'Valider' }).click(); await W(150); check(/Ta réponse : serviettes/.test(await A.innerText()) && !(await A.locator('input').isVisible()), 'Herd Mentality : ma réponse est gardée sous les yeux'); await lisible('Herd Mentality, répondu');
  await act(t, 'B', { type: 'answer', v: 'crème solaire' }); await act(t, 'A', { type: 'next' }); await W(1100);
  check(await A.locator('.tr-enclos.devant .tr-j').count() === 2 && await A.locator('.tr-enclos.seul .tr-j').count() === 1 && await A.locator('.tr-enclos.muet .tr-j').count() === 1 && await A.locator('.devant .tr-j[data-garde]').count() === 1, 'Herd Mentality : chacun rejoint ceux qui ont écrit pareil (le même personnage)');
  check(/\+1 point pour toi/.test(await A.innerText()) && (await t.get(() => window.__h.room.players.map((p) => p.score))).join() === '1,0,1,0', 'Herd Mentality : les points'); await lisible('Herd Mentality, révélation');
  await A.getByRole('button', { name: 'Manche suivante' }).click(); await W(250); check(await A.locator('input').inputValue() === '' && await A.locator('.tr-enclos.tous .tr-j').count() === 4, 'Herd Mentality : manche suivante, tout le monde revient dans le pré');
  await etat(t, 'H.s.phase="end"'); await W(300); check(await A.locator('.podium').count() === 1, 'Herd Mentality : podium à la fin'); await fin('Herd Mentality');
}

async function verites() {
  const { t, A, B, lisible, fin } = await jeu(TO, 'deuxOnline');
  await etat(t, 'H.s.teller="A";H.s.theme="sur ton enfance"'); await lisible('Deux vérités, écrire');
  const ta = A.locator('textarea'); check(await A.getByRole('button', { name: 'Encore 3 anecdotes' }).isDisabled(), 'Deux vérités : pas d\'envoi sans les trois anecdotes');
  for (let i = 0; i < 3; i++) await ta.nth(i).fill(HISTOIRES[i]); await A.locator('.dv-vf').nth(0).click(); await etat(t, 'H.room.players[2].score=0'); await W(100);
  check(await A.locator('.dv-vf[aria-pressed=true]').count() === 1 && await A.locator('.dv-vf').nth(0).innerText() === 'Inventée' && await ta.nth(2).inputValue() === HISTOIRES[2], 'Deux vérités : une seule est inventée ; la saisie reste quand les autres bougent');
  await A.getByRole('button', { name: 'Envoyer' }).click(); await W(300); const s = await t.get(() => window.__h.s);
  check(s.items[s.lie] === HISTOIRES[0] && (await vue(t, 'B')).lie === null && /Ton mensonge/.test(await A.innerText()) && !/Ton mensonge/.test(await B.innerText()), 'Deux vérités : seul celui qui raconte connaît le mensonge'); await lisible('Deux vérités, défendre');
  await etat(t, 'H.s.teller="B"'); await A.locator('.dv-a').nth((s.lie + 1) % 3).click(); await A.locator('.dv-a').nth(s.lie).click(); await W(150);
  check((await t.get(() => window.__h.s.votes.A)) === s.lie && await A.locator('.dv-a[aria-pressed=true]').count() === 1 && await A.locator('.jn-rang .fait').count() === 1, 'Deux vérités : on peut changer de vote'); await lisible('Deux vérités, voter');
  await act(t, 'C', { type: 'vote', v: (s.lie + 1) % 3 }); check((await vue(t, 'A')).votes === null, 'Deux vérités : les votes des autres restent secrets');
  await act(t, 'D', { type: 'vote', v: (s.lie + 1) % 3 }); await W(500); check(await A.locator('.dv-j').count() === 3 && await A.locator('.dv .sus-tampon:not(:empty)').count() === 0 && /Et le mensonge/.test(await A.innerText()), 'Deux vérités : d\'abord les têtes de ceux qui ont voté'); await W(1500);
  check(await A.locator('.dv-a[data-v=faux]').count() === 1 && /Chloé et David/.test(await A.locator('.df-dit').innerText()) && (await t.get(() => window.__h.room.players.map((p) => p.score))).join() === '1,2,0,0', 'Deux vérités : puis les tampons, et qui s\'est fait avoir'); await lisible('Deux vérités, révélation');
  await A.getByRole('button', { name: 'Joueur suivant' }).click(); await W(200); check(await A.locator('.dv-a[data-v=faux]').count() === 0, 'Deux vérités : au suivant'); await fin('Deux vérités');
}

async function tele() {
  const t = await tvSim(); const tout = async (nom, sel) => { const f = await t.fits(); check(f === true && await t.page.locator(sel).count() > 0, `Télé, ${nom} : tout tient`, f); };
  const S = (k) => t.get((x) => window.__tv.s[x], k);
  await t.load(OR, 'frontOnline', {}, 6); await W(1100); await tout('Heads Up! avant', '.or-front'); await t.act(await S('guesser'), { type: 'start' }); const w = await S('word'), autre = (await S('order'))[1];
  check(!(await t.txt()).includes(w), 'Télé, Heads Up! : jamais le mot'); for (let i = 0; i < 18; i++) await t.act(autre, { type: i % 4 ? 'ok' : 'pass', k: await S('wk') });
  await etat(t, 'H.s.deadline=0', '__tv'); await W(700); await tout('Heads Up! bilan (19 cartes)', '.eq-mot');
  await t.load(OR, 'niouiOnline', {}, 6); await t.act(await S('victim'), { type: 'start' }); await etat(t, 'H.s.q="Tu préfères la mer ou la montagne ? Tu es sûr de toi, vraiment ?"', '__tv'); await W(600); await tout('Ni oui ni non', '.nn-bulle'); await t.act(await S('asker'), { type: 'fail' }); await W(600); await tout('Ni oui ni non craqué', '.sus-tampon');
  await t.load(UN, 'default', {}, 6); await t.act('A', { type: 'answer', v: 'plage' }); await W(500); await tout('Herd Mentality écrire', '.tr-j.fait'); for (const [p, x] of [['B', 'Plage'], ['C', 'mer'], ['D', 'glace au chocolat']]) await t.act(p, { type: 'answer', v: x });
  check(!(await t.txt()).includes('glace'), 'Télé, Herd Mentality : aucune réponse avant la révélation'); await etat(t, 'H.s.deadline=0', '__tv'); await W(1700); await tout('Herd Mentality révélation', '.tr-enclos.devant');
  await t.load(TO, 'deuxOnline', {}, 6); await etat(t, 'H.s.theme="sur une rencontre incroyable que tu as faite"', '__tv'); await W(500); await tout('Deux vérités écrire', '.vides'); const T = await S('teller'); await t.act(T, { type: 'submit', items: ['J\'ai failli rater mon avion parce que je dormais debout dans la file d\'attente', 'J\'ai mangé '.padEnd(120, 'du très bon fromage '), HISTOIRES[2]], lie: 1 }); await W(600); await tout('Deux vérités voter', '.dv-a'); check(!/Mensonge !|Ton mensonge/.test(await t.txt()), 'Télé, Deux vérités : rien avant la révélation');
  for (const p of ['A', 'B', 'C', 'D', 'E', 'F'].filter((x) => x !== T)) await t.act(p, { type: 'vote', v: 1 }); await W(2300); await tout('Deux vérités révélation', '.dv-a[data-v=faux]'); check(!t.errors.length, 'Télé : aucune erreur', t.errors); await t.browser.close();
}

async function local() {
  const { browser, page, errors } = await open('#/nioui', { deviceScaleFactor: 1, viewport: { width: 320, height: 568 } });
  const B = (n) => page.getByRole('button', { name: n }).first();
  const lisible = async (nom) => { await W(500); const d = lire(await page.evaluate(defauts, ['.jn', CORAIL])); check(!d.length, `${nom} : tout se lit à 320 px`, d); const o = await tient(page); check(o[0] <= 1 && o[1] <= 0, `${nom} : rien à faire défiler`, o); };
  await W(500); await page.locator('.ap-pied .btn').first().click(); await lisible('Un téléphone, Ni oui ni non'); await B('C\'est parti').click(); await lisible('Un téléphone, les questions');
  const q = await page.locator('.nn-q').innerText(); await B('Question suivante').click(); check(await page.locator('.nn-q').innerText() !== q, 'Un téléphone, Ni oui ni non : question suivante'); await B('Buzzer').click(); await lisible('Un téléphone, craqué'); await B('Joueur suivant').click(); check(await page.locator('.nn-mots').count() === 1, 'Un téléphone, Ni oui ni non : au suivant');
  await page.goto('http://app.test/#/front'); await W(600); await page.locator('.game-pick button').first().click(); await page.waitForFunction(() => /^\d\d$/.test((document.querySelector('.front-play .t') || {}).textContent || ''), null, { timeout: 9000 });
  await page.locator('.zone[aria-label="Trouvé"]').click({ force: true }); await W(900); await page.locator('.zone[aria-label="Passer"]').click({ force: true }); await W(900); await page.locator('.front-play .exit').click(); await W(700);
  check(await page.locator('.eq-mot[data-r=ok]').count() === 1 && await page.locator('.eq-mot[data-r=pass]').count() === 1 && /1 mot trouvé/.test(await page.locator('.jn').innerText()), 'Un téléphone, Heads Up! : le bilan de la partie'); await lisible('Un téléphone, bilan');
  const e = errors.filter((x) => !/WebSocket/.test(String(x))); check(!e.length, 'Un téléphone : aucune erreur', e); await browser.close();
}
run(async () => { await Promise.all([headsup(), nioui(), herd(), verites(), tele(), local()]); });
