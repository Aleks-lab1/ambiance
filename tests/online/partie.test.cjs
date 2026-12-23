// Dans la partie, au style de l'accueil (js/partie.js, `.jn`) : Quiz et autres jeux de rapidité, Undercover. Sur un petit téléphone
// (320 × 568) : rien ne dépasse, tout se lit, le bouton du chef est en vue ; l'enveloppe du mot secret, le vote sur la rangée de
// suspects, les éléments gardés d'une mise à jour à l'autre ; à la télé, la rangée tient dans l'écran et ne dit aucun secret.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115];
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; if (H.G.action(H.room, H.s, p, x, H.api)) H.push(); }, [pid, a]);
const S = (t) => t.get(() => window.__h.s);
/** Une seule vue, à la taille d'un petit téléphone. */
async function seul(t, voir = 'A') {
  await t.page.setViewportSize({ width: 320, height: 568 });
  await t.page.evaluate((v) => {
    const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1';
    for (const e of wrap.children) e.style.cssText = e.id === 'v-' + v ? '' : 'position:absolute;left:-9999px;width:390px';
  }, voir);
  await W(500);
}
const lisible = async (t, nom) => { const d = await t.page.evaluate(defauts, ['#v-A .jn', MENTHE]); check(!d.length, `${nom} : tout se lit, rien ne dépasse à 320 px`, d); };
const enVue = (t, sel) => t.page.locator(sel).first().evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight + 1 && document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('button') === e; });

const sansErreur = async (t, nom) => { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); };

/** Loup-garou sans parler : A loup, B voyante, C docteur, D chasseur, E villageois. */
async function loup() {
  const t = await mp('/js/online/equipes.js', 'loupOnline', { silent: true, wolves: 'auto', voyante: true, docteur: true, chasseur: true, debate: 180 }, 5);
  await t.page.evaluate(() => { const s = window.__h.s; ['loup', 'voyante', 'docteur', 'chasseur', 'villageois'].forEach((r, i) => { s.role['ABCDE'[i]] = r; }); window.__h.push(); });
  await seul(t);
  const A = t.at('A');
  check(!/Chaque nuit, avec les autres loups/.test(await A.innerHTML()), 'Loup-garou : carte face cachée, le rôle n\'est pas dans la page');
  check(await A.locator('.vil.nuit').count() === 1 && await A.locator('.sus-j [data-dort]').count() >= 0, 'la nuit tombe sur le village');
  await lisible(t, 'Loup-garou, la nuit');
  await A.locator('.role').click(); await W(400);
  check(/Loup-garou/.test(await A.locator('.role').innerText()), 'on la touche : elle se retourne');
  await lisible(t, 'carte de rôle');
  const vises = await A.locator('.sus-j').evaluateAll((l) => l.every((e) => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return [0.08, 0.5, 0.92].every((x) => document.elementFromPoint(r.left + r.width * x, r.top + r.height / 2)?.closest('.sus-j') === e); }));
  check(vises, 'toucher quelqu\'un ne vise jamais son voisin');
  await A.locator('.sus-j[data-pid="E"]').click(); await W(150);
  check((await S(t)).night.wolf.A === 'E' && await A.locator('.sus-j.vise[data-pid="E"]').count() === 1, 'le loup touche sa victime dans le village');
  await t.page.evaluate(() => { for (const e of document.querySelectorAll('#v-A .sus-j')) e.dataset.garde = '1'; });
  await act(t, 'B', { type: 'see', pid: 'C' }); await act(t, 'C', { type: 'save', pid: 'C' }); await W(600);
  check(await A.locator('.vil:not(.nuit)').count() === 1 && await A.locator('.sus-j.mort[data-pid="E"]').isDisabled() && await A.locator('.sus-j[data-garde]').count() === 5, 'au matin : le jour, la victime est une tombe, les personnages sont gardés');
  check(await A.locator('.role.ouverte').count() === 0, 'la carte de rôle se recache à chaque étape');
  await A.locator('.sus-j[data-pid="B"]').click(); await W(150);
  check((await S(t)).votes.A === 'B' && /1 voix/.test(await A.locator('.sus-j[data-pid="B"]').innerText()), 'on vote en touchant quelqu\'un');
  await lisible(t, 'Loup-garou, le jour');
  for (const p of ['B', 'C', 'D']) await act(t, p, { type: 'vote', pid: 'A' });
  await W(900);
  check(/Le village a gagné/.test(await t.txt('A')) && await A.locator('.sus-tampon:not(:empty)').count() === 5 && await A.locator('.sus-j.mort').count() === 0, 'fin : tout le monde se relève, son rôle tamponné');
  await lisible(t, 'Loup-garou, la fin');
  await sansErreur(t, 'Loup-garou');
}

async function loupMeneur() {
  const t = await mp('/js/online/equipes.js', 'loupOnline', { wolves: 'auto', voyante: true, docteur: true, chasseur: true }, 5);
  await seul(t);
  const A = t.at('A'), s = await S(t), p = s.players[0];
  check(await A.locator('.sus-dessous:not(:empty)').count() === 4 && await t.at(p).locator('.sus-dessous:not(:empty)').count() === 0, 'meneur : il voit les rôles, pas les joueurs');
  await lisible(t, 'meneur');
  await A.locator(`.sus-j[data-pid="${p}"]`).click(); await W(150);
  check((await S(t)).alive[p] === false && await t.at(s.players[1]).locator(`.sus-j.mort[data-pid="${p}"]`).count() === 1, 'il touche quelqu\'un : éliminé chez tout le monde');
  await A.locator(`.sus-j[data-pid="${p}"]`).click(); await W(150);
  check((await S(t)).alive[p] === true, 'il touche la tombe : de retour');
  for (let i = 0; i < 4; i++) await A.getByRole('button', { name: /Étape suivante/ }).click();
  await W(300);
  check(await A.locator('.vil:not(.nuit)').count() === 1 && /Le village se réveille/.test(await t.txt('A')), 'le script avance, le jour se lève');
  await A.getByRole('button', { name: /révéler tous les rôles/ }).click(); await W(400);
  check(await t.at(p).locator('.sus-tampon:not(:empty)').count() === 4, 'fin : tous les rôles');
  await sansErreur(t, 'meneur');
}

/** Le Bon Mot : la bombe est au-dessus de celui qui joue et saute chez le suivant. */
async function bombe() {
  const t = await mp('/js/online/bonmot.js', 'default', { len: 1, pos: 'start', time: 15 }, 4);
  await seul(t);
  const jeu = () => t.page.waitForFunction(() => window.__h.s.phase === 'play', null, { timeout: 15000 });
  const ecart = () => t.page.evaluate(() => { const c = document.querySelector('#v-A .bm-life.cur').getBoundingClientRect(), b = document.querySelector('#v-A .bm-vol').getBoundingClientRect(); return Math.abs(c.left + c.width / 2 - b.left); });
  await jeu(); await W(700);
  check(await ecart() < 2, 'Bon Mot : la bombe est chez celui qui joue', await ecart());
  await lisible(t, 'Bon Mot');
  const avant = await t.at('A').locator('.bm-life.cur').getAttribute('data-pid');
  const s = await S(t), mot = await t.get(async () => { const x = window.__h.s; return (await (await import('/js/bonmot-core.js')).loadDico()).examples(x.letters, x.pos, new Set(), 1)[0]; });
  await act(t, s.order[s.turn % 4], { type: 'word', v: mot }); await W(900);
  check(await t.at('A').locator('.bm-life.cur').getAttribute('data-pid') !== avant && await ecart() < 2, 'mot trouvé : elle saute chez le suivant', await ecart());
  await jeu();
  await t.page.evaluate(() => { window.__h.s.deadline = Date.now() - 1; }); await W(500);
  check(await t.at('A').locator('.bm-heart.broken').count() === 1 && await t.at('A').locator('.bm-boom').count() === 1, 'BOUM : un cœur se brise');
  await lisible(t, 'Bon Mot, BOUM');
  await sansErreur(t, 'Bon Mot');
}

async function loupLocal() {
  const o = await open('#/loup', { viewport: { width: 320, height: 568 } }), page = o.page;
  await page.evaluate(() => localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob', 'Chloé', 'David', 'Emma', 'Farid'])));
  await page.reload(); await page.locator('.ap-pied .btn').click();
  const lis = async (nom) => { const d = await page.evaluate(defauts, ['.jn', CORAIL]); check(!d.length, `${nom} : tout se lit, rien ne dépasse`, d); };
  for (let i = 0; i < 6; i++) { await page.locator('.role').click(); await W(350); if (!i) await lis('Loup-garou, un seul téléphone'); await page.getByRole('button', { name: /Cacher et passer/ }).click(); }
  await page.getByRole('button', { name: /Je suis le meneur/ }).click(); await W(300);
  await lis('meneur, la nuit');
  await page.getByRole('button', { name: 'Voir les rôles' }).click();
  check(await page.locator('.sus-dessous:not(:empty)').count() === 6, '« Voir les rôles » : sous chaque prénom');
  const suivant = () => page.getByRole('button', { name: /Suivant/ }).click(), touche = (n) => page.locator('.sus-j:not(:disabled)').nth(n).click();
  await suivant(); await touche(0); await suivant(); await touche(3); await suivant(); await touche(0); await suivant(); await W(500);
  let txt = await page.locator('.jn').innerText();
  check(await page.locator('.vil').count() === 1 && /réveille|Chasseur|gagné/i.test(txt), 'une nuit entière en touchant le village', txt.slice(0, 200));
  if (/réveille/.test(txt)) check(await page.locator('.vil:not(.nuit) .perso[data-dort]').count() === 0, 'au matin, plus personne ne dort');
  check(!o.errors.length, 'Loup-garou, un seul téléphone : aucune erreur', o.errors);
  await o.browser.close();
}

async function teles() {
  const tv = await tvSim();
  for (const n of [5, 6]) {
    await tv.load('/js/online/equipes.js', 'loupOnline', { silent: n === 5, wolves: 'auto', voyante: true, docteur: true, chasseur: true }, n); await W(700);
    check(await tv.page.locator('.tv.neuf .vil.nuit').count() === 1 && await tv.fits() && !/Voyante|Docteur|Chasseur|Villageois/.test(await tv.page.locator('.vil .sus').innerText()), 'télé, Loup-garou : le village la nuit, aucun rôle', await tv.txt());
  }
  await tv.load('/js/online/bonmot.js', 'default', { len: 3, pos: 'start' }, 6);
  await tv.page.waitForFunction(() => window.__tv.s.phase === 'play', null, { timeout: 15000 });
  const c = await tv.get(() => window.__tv.s.order[window.__tv.s.turn % 6]);
  await tv.act(c, { type: 'typing', v: 'extraordinaire' }); await W(700);
  check(await tv.fits() && await tv.page.evaluate(() => { const k = document.querySelector('.bm-card').getBoundingClientRect(); return ['.bm-kicker', '.bm-letters', '.bm-word', '.bm-sub'].every((q) => { const r = document.querySelector(q).getBoundingClientRect(); return r.top >= k.top - 1 && r.bottom <= k.bottom + 1; }); }), 'télé, Bon Mot : lettres et mot dans la carte');
  check(!tv.errors.length && !(await tv.state()).log.length, 'télés : aucune erreur', [tv.errors, (await tv.state()).log]);
  await tv.browser.close();
}

run(async () => {
  console.log('Jeux de rapidité');
  for (const [mod, rep] of [['raceQuiz', 0], ['raceVf', 0], ['raceEmoji', 'x'], ['raceAnag', 'x'], ['raceEstim', 12], ['raceCalc', 'x']]) {
    const t = await mp('/js/online/race.js', mod, { count: 3, time: 40 }, 4);
    await seul(t);
    await lisible(t, mod + ', la question');
    check(await enVue(t, '#v-A .host-dock .btn'), `${mod} : le bouton du chef est en vue`);
    await act(t, 'A', { type: 'answer', v: rep }); await act(t, 'B', { type: 'answer', v: rep }); await W(400);
    if (mod === 'raceQuiz') {
      check(await t.at('A').locator('.jn-rang .jn-tete').count() === 4 && await t.at('A').locator('.jn-rang .jn-tete.fait').count() === 2, 'Quiz : les têtes de ceux qui ont répondu se relèvent');
      await t.page.evaluate(() => { document.querySelector('#v-A .quiz-opts').dataset.garde = '1'; document.querySelector('#v-A .jn-rang .jn-tete').dataset.garde = '1'; });
      await act(t, 'C', { type: 'answer', v: 1 });
      check(await t.at('A').locator('.quiz-opts[data-garde], .jn-tete[data-garde]').count() === 2, 'Quiz : un autre répond, réponses et têtes restent les mêmes');
      const k = await t.at('A').locator('.jn-jauge i').evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
      check(k > 0.8 && k < 1, 'Quiz : la barre du temps se vide', k);
    }
    await act(t, 'A', { type: 'next' }); await W(700);
    await lisible(t, mod + ', la réponse');
    if (mod === 'raceQuiz') {
      const s = await S(t), bon = s.list[0].ans.i === 0;
      check(new RegExp(bon ? 'Bien joué ! \\+\\d+' : 'Raté…').test(await t.txt('A')) && /Pas de réponse/.test(await t.txt('D')), 'Quiz : mon résultat en grand', await t.txt('A'));
      check(await t.at('A').locator('.quiz-opt.good').count() === 1 && await t.at('A').locator('.quiz-opt.bad').count() === (bon ? 0 : 1), 'Quiz : la bonne réponse en vert, la mienne en rouge si ratée');
      await t.page.evaluate(() => { document.querySelector('#v-A .answer-reveal').dataset.garde = '1'; window.__h.push(); });
      check(await t.at('A').locator('.answer-reveal[data-garde]').count() === 1, 'Quiz : la réponse ne se rejoue pas à chaque mise à jour');
    }
    check(!t.errors.length && !(await t.state()).log.length, `${mod} : aucune erreur`, [t.errors, (await t.state()).log]);
    await t.browser.close();
  }

  console.log('Undercover');
  let t = await mp('/js/online/imposteur.js', 'default', {}, 5);
  await seul(t);
  let s = await S(t);
  check(!(await t.txt('A')).includes(s.words.A) && !(await t.at('A').innerHTML()).includes(s.words.A), 'enveloppe fermée : le mot n\'est pas dans la page');
  check(await t.at('A').locator('.sus-j').evaluateAll((l) => l.map((e) => e.dataset.pid).join()) === s.order.join(), 'tout le monde contre le mur, dans l\'ordre de parole');
  check(await enVue(t, '#v-A .host-dock .btn'), '« Passer au vote » en vue');
  await lisible(t, 'mot secret');
  await t.at('A').locator('.env').click(); await W(600);
  check((await t.at('A').locator('.reveal-word').innerText()) === s.words.A, 'on la touche : la carte sort avec mon mot');
  await t.page.evaluate(() => window.__h.push());
  check(await t.at('A').locator('.env.ouverte .reveal-word').count() === 1, 'une mise à jour ne la referme pas');
  await t.at('A').locator('.env').click(); await W(500);
  check(!(await t.at('A').innerHTML()).includes(s.words.A), 'on la retouche : le mot n\'est plus dans la page');
  await act(t, 'A', { type: 'tovote' }); await W(300);
  await t.page.evaluate(() => { for (const e of document.querySelectorAll('#v-A .sus-j')) e.dataset.garde = '1'; });
  check(await t.at('A').locator('.sus-j[data-pid="A"]').isDisabled(), 'on ne peut pas voter pour soi');
  await t.at('A').locator('.sus-j[data-pid="C"]').click(); await W(300);
  s = await S(t);
  check(s.votes.A === 'C' && await t.at('A').locator('.sus-j.vise[data-pid="C"][aria-pressed="true"]').count() === 1, 'toucher un suspect = voter');
  check(await t.at('A').locator('.sus-j[data-garde]').count() === 5, 'les personnages sont gardés');
  await lisible(t, 'vote');
  for (const p of ['B', 'D', 'E']) await act(t, p, { type: 'vote', target: 'C' });
  await act(t, 'C', { type: 'vote', target: 'A' }); await W(900);
  s = await S(t);
  const imp = Object.keys(s.roles).find((p) => s.roles[p] === 'imp');
  check(s.phase === 'reveal' && await t.at('A').locator('.sus-j.sorti[data-pid="C"]').count() === 1 && (await t.at('A').locator(`.sus-j[data-pid="${imp}"] .sus-tampon`).innerText()) === 'Imposteur', 'révélation : l\'accusé s\'avance, l\'imposteur est tamponné');
  check((await t.txt('B')).includes(s.pair.civ) && (await t.txt('B')).includes(s.pair.imp) && await enVue(t, '#v-A .host-dock .btn'), 'les deux mots, et « Manche suivante » en vue');
  await lisible(t, 'révélation');
  check(!t.errors.length && !(await t.state()).log.length, 'Undercover : aucune erreur', [t.errors, (await t.state()).log]);
  await t.browser.close();

  console.log('Undercover à la télé');
  const tv = await tvSim();
  for (const n of [3, 6]) for (const silent of [false, true]) {
    await tv.load('/js/online/imposteur.js', 'default', { silent, tours: 1 }, n); await W(600);
    const e = () => tv.get(() => window.__tv.s);
    const x = await e();
    const secret = async () => { const h = await tv.page.locator('.tv').innerHTML(); return [x.pair.civ, x.pair.imp].filter((m) => new RegExp(`(^|[^\\p{L}])${m}([^\\p{L}]|$)`, 'u').test(h)); };
    check(await tv.page.locator('.tv.neuf .sus-j').count() === n && await tv.fits() && !(await secret()).length, `${n} joueurs${silent ? ', sans parler' : ''} : la rangée tient dans l'écran, aucun mot secret`, [await tv.fits(), await secret()]);
    if (silent) for (let i = 0; i < n; i++) { const c = (await e()).cur; await tv.act(c, { type: 'clue', t: 'indice ' + i }); }
    else await tv.act('A', { type: 'tovote' });
    await tv.act('B', { type: 'vote', target: 'A' }); await W(800); // la grande phrase a fini de sauter
    check(/1\/\d ont voté/.test(await tv.txt()) && !(await tv.page.locator('.sus-j.vise').count()) && !(await secret()).length && await tv.fits(), 'vote : on voit qui a voté, pas pour qui', [await tv.txt(), await tv.page.locator('.sus-j.vise').count(), await secret(), await tv.fits()]);
    await tv.act('A', { type: 'resolve' }); await W(900);
    check((await tv.txt()).includes(x.pair.civ) && await tv.page.locator('.sus-tampon:not(:empty)').count() >= 1 && await tv.fits(), 'révélation : tampon et les deux mots');
  }
  check(!tv.errors.length && !(await tv.state()).log.length, 'télé : aucune erreur', [tv.errors, (await tv.state()).log]);
  await tv.browser.close();

  await Promise.all([loup(), loupMeneur(), bombe(), loupLocal(), teles()]);

  console.log('Sur un seul téléphone');
  const o = await open('#/quiz', { viewport: { width: 320, height: 568 } }), page = o.page;
  await page.evaluate(() => localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob', 'Chloé'])));
  await page.reload(); await page.locator('.ap-pied .btn').click(); await W(500);
  const lis = async (nom) => { const d = await page.evaluate(defauts, ['.jn', CORAIL]); check(!d.length, `${nom} : tout se lit, rien ne dépasse`, d); };
  await lis('Quiz');
  await page.locator('.quiz-opt').first().click(); await W(500);
  await lis('Quiz, la réponse');
  check(await page.locator('.host-dock .btn-primary').evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight + 1), '« Question suivante » en vue');
  await page.goto('http://app.test/#/imposteur'); await page.locator('.ap-pied .btn').click(); await page.waitForSelector('.env');
  for (let i = 0; i < 3; i++) {
    check(!(await page.getByRole('button', { name: /Cacher et passer/ }).count()), 'pas de « Cacher et passer » avant d\'avoir ouvert l\'enveloppe');
    await page.locator('.env').click(); await W(450);
    if (!i) await lis('Undercover, le mot');
    await page.getByRole('button', { name: /Cacher et passer/ }).click(); await W(150);
  }
  check(/commence/.test(await page.locator('.jn').innerText()), 'tout le monde a vu son mot');
  await page.getByRole('button', { name: /Révéler/ }).click(); await page.locator('.modal .btn-primary').click(); await W(600);
  check(/L'imposteur était/.test(await page.locator('.jn').innerText()) && await page.locator('.jn-mots b').count() === 2, 'révélation : l\'imposteur et les deux mots');
  await lis('Undercover, révélation');
  check(!o.errors.length, 'aucune erreur', o.errors);
  await o.browser.close();
});
