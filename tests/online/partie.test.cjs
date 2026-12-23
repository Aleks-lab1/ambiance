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

/** Pictionary : la feuille, les cases du mot, les joueurs et leurs propositions. */
const TRAIT = [{ k: 's', id: 1, c: '#e53935', w: 14, p: [200, 400] }, { k: 'a', id: 1, p: [260, 200, 420, 120, 600, 220] }];
async function pictionary() {
  for (const role of ['dessine', 'devine']) {
    const t = await mp('/js/online/dessin.js', 'default', { hints: false }, 4);
    if (role === 'devine') await t.page.evaluate(() => { const s = window.__h.s; s.drawer = 'B'; window.__h.push(); });
    await seul(t);
    const A = t.at('A'), d = role === 'dessine' ? 'A' : 'B', devin = role === 'dessine' ? 'B' : 'C';
    await lisible(t, `Pictionary, ${role} : le choix du mot`);
    check(await A.locator('.choices .btn').count() === (role === 'dessine' ? 3 : 0), 'seul celui qui dessine voit les 3 mots');
    if (role === 'dessine') await A.locator('.choices .btn').first().click(); else await act(t, d, { type: 'choose', i: 0 });
    await t.page.evaluate(() => { window.__h.s.word = 'chat-huant'; window.__h.push(); });
    await act(t, d, { type: 'op', op: TRAIT[0] }); await act(t, d, { type: 'op', op: TRAIT[1] });
    await W(300);
    if (role === 'devine') {
      check(await A.locator('.pi-cases-mot i').count() === 10 && await A.locator('.pi-cases-mot i.signe').count() === 1 && !(await A.innerHTML()).includes('huant'), 'une case par lettre, le mot n\'est pas dans la page');
      check(await enVue(t, '#v-A .chat-form .btn'), 'la réponse est sous la feuille, en vue');
    } else check(await A.locator('.tools').isVisible() && !(await A.locator('.chat-form').isVisible()), 'il a ses crayons');
    await act(t, devin, { type: 'guess', text: 'un hibou' }); await W(150);
    await t.page.evaluate(() => { for (const e of document.querySelectorAll('#v-A .pi-bulles .m, #v-A .pi-j')) e.dataset.garde = '1'; });
    const n = await A.locator('.pi-bulles [data-garde]').count();
    await act(t, 'D', { type: 'guess', text: 'chat huant' }); await act(t, 'D', { type: 'guess', text: 'Chat-huant' }); await W(400);
    check(await A.locator('.pi-bulles [data-garde]').count() === n && await A.locator('.pi-j[data-garde]').count() === 4, 'bulles et joueurs gardés d\'une mise à jour à l\'autre');
    check(await A.locator('.pi-j.ok[data-pid="D"]').count() === 1, 'celui qui a trouvé passe au vert');
    await lisible(t, `Pictionary, ${role}`);
    await t.page.evaluate(() => { window.__h.s.deadline = 0; }); await W(700);
    check(/Chat-huant/i.test(await A.locator('.pi-mot-la').innerText()) && /David a trouvé/.test(await A.locator('.word-banner').innerText()), 'à la fin du tour : le mot sur la feuille, qui a trouvé');
    await lisible(t, 'Pictionary, le mot');
    await sansErreur(t, 'Pictionary');
  }
}

/** Téléphone dessiné : écrire, dessiner, attendre, deviner, la chaîne, la fin. */
async function telephone() {
  const t = await mp('/js/online/telephone.js', 'default', { defis: 'toujours' }, 3);
  await seul(t);
  const A = t.at('A'), tous = async (r, c) => { for (const p of ['B', 'C', 'A']) await act(t, p, { type: 'submit', round: r, content: c }); await W(400); };
  await lisible(t, 'Téléphone, écrire');
  check(await enVue(t, '#v-A .host-dock .btn-primary'), '« Envoyer » en vue');
  await A.locator('input.input').fill('Un chat'); await A.getByRole('button', { name: 'Envoyer', exact: true }).click(); await W(1300);
  check(await A.locator('.tel-env.got').count() === 1 && await A.locator('.tel-chip .jn-tete').count() === 3, 'la phrase part dans l\'enveloppe, on voit qui a fini');
  await lisible(t, 'Téléphone, l\'attente');
  await tous(0, 'Un chat qui fait du ski sur une très grande montagne');
  await lisible(t, 'Téléphone, dessiner');
  await tous(1, [{ k: 's', id: 1, c: '#e53935', w: 14, p: [200, 400, 260, 200, 420, 120] }]); await W(1500);
  await lisible(t, 'Téléphone, deviner');
  await tous(2, 'Une anticonstitutionnellement grande saucisse');
  await act(t, 'A', { type: 'step' }); await W(1500);
  check(await A.locator('.tel-step.droite').count() === 1 && await enVue(t, '#v-A .tel-foot .btn-primary'), 'la chaîne se raconte à gauche puis à droite, le bouton du chef en vue');
  check(await A.locator('.tel-step').last().evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.top < document.querySelector('#v-A .tel-foot').getBoundingClientRect().top; }), 'la nouvelle étape n\'est pas cachée par les boutons');
  await act(t, 'A', { type: 'step' }); await W(1800);
  await lisible(t, 'Téléphone, la chaîne');
  for (let i = 0; i < 7; i++) await act(t, 'A', { type: 'step' });
  await W(600);
  await A.getByRole('button', { name: 'Voir les étapes' }).first().click(); await W(300);
  await lisible(t, 'Téléphone, la fin');
  await sansErreur(t, 'Téléphone dessiné');
}

async function dessinsTele() {
  const tv = await tvSim(), s = () => tv.get(() => window.__tv.s);
  const cadre = () => tv.page.evaluate(() => ['.tv-draw .board-wrap', '.pi-tv-cote', '.tel-tv-play .sus', '.tel-tv-end > :first-child'].every((q) => { const e = document.querySelector(q); if (!e || !e.checkVisibility()) return true; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; }));
  for (const n of [3, 6]) {
    await tv.load('/js/online/dessin.js', 'default', { hints: false }, n); await W(400);
    const d = (await s()).drawer, autres = 'ABCDEF'.slice(0, n).split('').filter((p) => p !== d);
    check(await tv.fits() && await cadre(), `Pictionary, télé, ${n} joueurs : tout tient`);
    await tv.act(d, { type: 'choose', i: 0 }); await tv.get(() => { window.__tv.s.word = 'chat-huant'; }); for (const op of TRAIT) await tv.act(d, { type: 'op', op });
    for (const p of autres) await tv.act(p, { type: 'guess', text: 'une réponse assez longue pour prendre deux lignes ' + p });
    await W(400);
    check(await tv.fits() && await cadre() && await tv.page.locator('.pi-cases-mot i').count() > 1 && !(await tv.page.locator('.tv').innerHTML()).includes('huant'), 'les propositions en bulles, le mot reste caché', [await tv.fits(), await cadre()]);
    await tv.act(autres[0], { type: 'guess', text: (await s()).word }); await tv.get(() => { window.__tv.s.deadline = 0; }); await W(700);
    check(await tv.page.locator('.pi-mot-la').isVisible() && await tv.fits(), 'le mot sur la feuille');
    await tv.load('/js/online/telephone.js', 'default', { defis: 'toujours' }, n); await W(400);
    await tv.act('A', { type: 'submit', round: 0, content: 'Un chat' }); await W(600);
    check(await tv.page.locator('.tel-tv-play .sus-j').count() === n && await tv.page.locator('.sus-tampon:not(:empty)').count() === 1 && !(await tv.page.locator('.tv-side').first().isVisible()) && await tv.fits() && await cadre(), `Téléphone dessiné, télé, ${n} joueurs : tout le monde debout, « Fini ! », pas de classement`);
    const { order, R } = await s();
    for (let r = 0; r < R; r++) for (const p of order) await tv.act(p, { type: 'submit', round: r, content: r % 2 ? [{ k: 's', id: 1, c: '#e53935', w: 14, p: [200, 400, 260, 200] }] : 'Un hippopotame qui mange une glace' });
    await tv.act('A', { type: 'step' }); await W(1500);
    check(await tv.fits(), 'une étape de la chaîne tient');
    for (let i = 0; i < R * n; i++) await tv.act('A', { type: 'step' });
    await W(500);
    check(await tv.fits() && await cadre() && await tv.page.locator('.tel-tv-end').evaluate((e) => e.scrollHeight <= e.clientHeight + 1), 'la fin : toutes les chaînes tiennent');
  }
  check(!tv.errors.length && !(await tv.state()).log.length, 'dessins à la télé : aucune erreur', [tv.errors, (await tv.state()).log]);
  await tv.browser.close();
}

async function dessinLocal() {
  const o = await open('#/dessin', { viewport: { width: 320, height: 568 } }), page = o.page;
  await page.evaluate(() => localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob', 'Chloé'])));
  await page.reload(); await page.locator('.ap-pied .btn').click(); await page.waitForSelector('.jn');
  const lis = async (nom) => { const d = await page.evaluate(defauts, ['.jn', CORAIL]); check(!d.length, `Pictionary, un seul téléphone, ${nom} : tout se lit`, d); };
  await lis('passe le téléphone');
  await page.getByRole('button', { name: 'Voir mes mots' }).click(); await lis('les mots');
  const mot = await page.locator('.pi-grands .btn').first().innerText();
  await page.locator('.pi-grands .btn').first().click(); await W(300);
  check(!(await page.locator('.jn').innerText()).includes(mot), 'le mot est caché pendant qu\'on dessine'); await lis('dessiner');
  const b = await page.locator('canvas.board').boundingBox();
  await page.mouse.move(b.x + 50, b.y + 50); await page.mouse.down(); await page.mouse.move(b.x + 150, b.y + 90, { steps: 4 }); await page.mouse.up();
  await page.getByRole('button', { name: 'Trouvé !' }).click(); await page.locator('.modal .plist-sel button', { hasText: 'Bob' }).click(); await W(500);
  check(/Bob et Alice gagnent 1 point/.test(await page.locator('.jn').innerText()) && await page.locator('.pi-image').count() === 1, 'le dessin, le mot et les points'); await lis('le résultat');
  await page.getByRole('button', { name: /Suivant/ }).click(); await W(200);
  check(/Bob/.test(await page.locator('.jn-passe h2').innerText()), 'au suivant');
  check(!o.errors.length, 'aucune erreur', o.errors);
  await o.browser.close();
}

/** Taboo, Mime express, Time's Up! : chaque rôle (celui qui fait deviner, son équipe, les adversaires). */
async function equipes(ex, nom, opts = {}) {
  await Promise.all(['giver', 'mate', 'opp'].map(async (role) => {
    const t = await mp('/js/online/equipes.js', ex, opts, 5), A = t.at('A');
    await t.page.evaluate((r) => { const s = window.__h.s; s.teams = r === 'giver' ? [['A', 'B', 'E'], ['C', 'D']] : r === 'mate' ? [['B', 'A', 'E'], ['C', 'D']] : [['B', 'C', 'E'], ['A', 'D']]; window.__h.push(); }, role);
    await seul(t);
    const g = role === 'giver' ? 'A' : 'B', ch = ex === 'chapeauOnline', titre = `${nom}, ${role}`;
    await lisible(t, `${titre}, avant le tour`);
    check(await enVue(t, '#v-A .host-dock .btn-primary') && await A.locator('.eq-p').count() === 5, `${titre} : les deux équipes, « C'est parti » en vue`);
    await A.getByRole('button', { name: /C'est parti/ }).click(); await W(500);
    await t.page.evaluate((c) => { const s = window.__h.s; s.word = c ? 'Le Capitaine Crochet' : Array.isArray(s.word) ? ['Tremblement de terre', 'Secousse', 'Catastrophe', 'Magnitude', 'Bâtiment', 'Séisme'] : 'Se battre avec un parapluie au vent'; s.results.push({ label: 'x', r: 'pass' }); window.__h.push(); }, ch);
    await W(700);
    const mot = ch ? 'Capitaine' : ex === 'eqMI' ? 'Tremblement' : 'parapluie', html = await A.innerHTML();
    check(html.includes(mot) === (role !== 'mate'), `${titre} : ${role === 'mate' ? 'le mot n\'est pas dans la page' : 'il voit la carte'}`);
    await lisible(t, `${titre}, pendant le tour`);
    const defile = await t.page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    if (role !== 'mate' && (role === 'giver' || ex === 'eqMI')) check(await enVue(t, '#v-A .host-dock .btn') && (opts.silent || defile <= 1), `${titre} : boutons en vue, rien à faire défiler`, defile);
    if (opts.silent && role !== 'opp') check(await enVue(t, '#v-A .chat-form .btn'), `${titre} : le champ est en vue`);
    await t.page.evaluate(() => { for (const e of document.querySelectorAll('#v-A .eq-e, #v-A .eq-debout, #v-A .jn-temps, #v-A .chat-form')) e.dataset.garde = '1'; });
    const n = await A.locator('[data-garde]').count(), avant = (await S(t)).score[0];
    if (role === 'giver') await A.locator('.host-dock .eq-oui').click(); else await act(t, g, { type: 'ok' });
    await W(120);
    check((await S(t)).score[0] === avant + 1 && await A.locator('[data-garde]').count() === n && await A.locator('.eq-e .sc').first().innerText() === String(avant + 1), `${titre} : +1, le reste de l'écran ne bouge pas`);
    if (role === 'mate' && !opts.silent) check(/Trouvé/.test(await A.locator('.eq-coup').innerText()) && !(await A.innerHTML()).includes(mot), `${titre} : « Trouvé ! » tamponné, sans le mot`);
    if (role !== 'mate') { await W(900); check(await A.locator('.carte-mot').count() === 1, `${titre} : l'ancienne carte est partie`); }
    if (role === 'opp' && ex === 'eqMI') {
      await A.locator('.host-dock .eq-non').click(); await W(120);
      check((await S(t)).score[0] === avant && /Interdit/.test(await A.locator('.carte-mot.part').innerText()), 'mot interdit : −1, la carte est tamponnée');
    }
    await t.page.evaluate(() => { window.__h.s.deadline = 0; }); await W(700);
    check(await A.locator('.eq-mot').count() >= 3 && await enVue(t, '#v-A .host-dock .btn-primary'), `${titre} : la liste des cartes du tour`);
    await lisible(t, `${titre}, fin du tour`);
    await t.page.evaluate(() => { const s = window.__h.s; s.phase = 'end'; s.score = [4, 1]; window.__h.push(); }); await W(400);
    check(/L'équipe rouge gagne/.test(await t.txt('A')) && await A.locator('.eq-fin .jn-perso').count() === 3, `${titre} : l'équipe gagnante debout`);
    await sansErreur(t, titre);
  }));
}

async function equipesTele() {
  const tv = await tvSim(), s = () => tv.get(() => window.__tv.s);
  const cadre = () => tv.page.evaluate(() => [...document.querySelectorAll('.tv-eqt .eq-p, .eq-tv-milieu > *, .eq-debout, .chap, .eq-mot')].every((e) => { if (!e.checkVisibility()) return true; const r = e.getBoundingClientRect(), z = document.querySelector('.eq-tv').getBoundingClientRect(); return r.top >= z.top - 2 && r.bottom <= z.bottom + 2 && r.left >= z.left - 2 && r.right <= z.right + 2; }));
  for (const [ex, opts, n] of [['eqMI', {}, 4], ['eqMI', { silent: true }, 6], ['chapeauOnline', {}, 6], ['eqMime', {}, 4]]) {
    const nom = `${ex}, télé, ${n} joueurs${opts.silent ? ', sans parler' : ''}`;
    await tv.load('/js/online/equipes.js', ex, opts, n); await W(400);
    const g = (await s()).teams[0][0];
    check(await tv.fits() && await cadre() && await tv.page.locator('.tv-eqt .eq-p').count() === n && !(await tv.page.locator('.tv-side').first().isVisible()), `${nom} : une équipe de chaque côté, pas de classement`);
    await tv.act(g, { type: 'start' }); await tv.act(g, { type: 'ok' });
    for (let i = 0; i < 7; i++) await tv.act(g, { type: 'clue', t: 'un indice plutôt long pour remplir ' + i });
    await W(400);
    const w = (await s()).word, mot = Array.isArray(w) ? w[0] : w;
    check(await tv.fits() && await cadre() && !(await tv.page.locator('.tv').innerHTML()).includes(mot) && /Trouvé/.test(await tv.page.locator('.eq-coup').innerText()), `${nom} : pendant le tour, jamais le mot`);
    for (let i = 0; i < 13; i++) await tv.act(g, { type: i % 3 ? 'ok' : 'pass' });
    await tv.get(() => { window.__tv.s.deadline = 0; }); await W(700);
    check(await tv.fits() && await cadre() && await tv.page.locator('.eq-mot').count() === 15, `${nom} : les 15 cartes du tour tiennent`);
  }
  check(!tv.errors.length && !(await tv.state()).log.length, 'équipes à la télé : aucune erreur', [tv.errors, (await tv.state()).log]);
  await tv.browser.close();
}

async function equipesLocal(id) {
  const o = await open('#/' + id, { viewport: { width: 320, height: 568 } }), page = o.page, ch = id === 'chapeau';
  await page.evaluate(() => localStorage.setItem('ambiance:teams', JSON.stringify([{ name: 'Les Licornes', members: ['Alice', 'Bob'] }, { name: 'Les Pirates', members: ['Chloé', 'David'] }])));
  await page.reload(); await page.locator('.ap-pied .btn').click(); await page.waitForSelector('.jn');
  const lis = async (nom) => { const d = await page.evaluate(defauts, ['.jn', CORAIL]); check(!d.length, `${id}, un seul téléphone, ${nom} : tout se lit`, d); };
  const bouton = (nom) => page.locator('.host-dock').getByRole('button', { name: nom });
  if (ch) { await lis('la manche'); await bouton('Commencer la manche').click(); }
  check(/Alice/.test(await page.locator('.eq-tour h2').innerText()), 'à qui passer le téléphone'); await lis('passe le téléphone');
  await bouton('C\'est parti !').click(); await page.waitForSelector('.carte-mot'); await W(400); await lis('la carte');
  const reste = async () => +(await page.locator('.chap b').innerText()), n = ch ? await reste() : 0;
  await bouton('Trouvé').click(); await bouton('Passer').click(); await bouton('Trouvé').click(); await W(100);
  if (ch) check(await reste() === n - 2, 'la carte passée retourne dans le chapeau'); else { await bouton('Interdit').click(); await W(100); }
  check(await page.locator('.eq-e .sc').innerText() === (ch ? '2' : '1'), 'les points');
  await page.getByRole('button', { name: 'Pause' }).click(); await W(400);
  const t0 = await page.locator('.timer-num').innerText(); await W(1300);
  check(await page.locator('.timer-num').innerText() === t0 && await page.locator('.host-dock').evaluate((e) => e.inert), 'en pause : le temps et les boutons sont arrêtés');
  await page.evaluate(() => { const v = Date.now; Date.now = () => v() + 70000; const p = performance.now.bind(performance); performance.now = () => p() + 70000; });
  await page.getByRole('button', { name: 'Reprendre' }).click(); await W(300);
  await page.evaluate(() => { const v = Date.now; Date.now = () => v() + 70000; const p = performance.now.bind(performance); performance.now = () => p() + 70000; });
  await page.locator('.eq-liste').waitFor({ timeout: 8000 }); await lis('la correction');
  const avant = await bouton(/Valider/).innerText();
  await page.locator('.eq-mot[data-r=ok]').first().click();
  check(await bouton(/Valider/).innerText() !== avant, 'toucher une carte corrige les points');
  await bouton(/Valider/).click(); await W(200); await lis('les scores');
  await bouton('Continuer').click();
  check(/Chloé/.test(await page.locator('.eq-tour h2').innerText()), 'à l\'autre équipe');
  check(!o.errors.length, 'aucune erreur', o.errors);
  await o.browser.close();
}

/** Le Bon Mot : la bombe est au-dessus de celui qui joue et saute chez le suivant. */
/** Jeux de vote : on touche son camp, une note ou quelqu'un ; au résultat, chacun est dans son camp. */
const VOTES = { voteTP: [0, 1, 0, 0, 1], voteOp: [1, 0, 0, 1, 1], voteJamais: [0, 0, 1, 1, 0], voteDix: [8, 4, 6, 8, 8], voteQui: ['B', 'C', 'B', 'B', 'C'] };
async function votes(ex) {
  const t = await mp('/js/online/vote.js', ex, {}, 5), A = t.at('A'), v = VOTES[ex], duel = !['voteDix', 'voteQui'].includes(ex);
  await seul(t); await lisible(t, `${ex}, le vote`);
  const cible = duel ? '.camp[data-c="' + v[0] + '"]' : ex === 'voteDix' ? '.vt-n:nth-child(9)' : '.sus-j[data-pid="B"]';
  check(await enVue(t, '#v-A ' + cible), `${ex} : le bouton se touche`);
  await t.page.evaluate((c) => { document.querySelector('#v-A ' + c).dataset.garde = '1'; }, cible);
  await A.locator(cible).click(); await W(700);
  check((await S(t)).votes.A === v[0] && await A.locator(cible).getAttribute('aria-pressed') === 'true', `${ex} : mon vote part et se voit`);
  if (duel) check(await A.locator(`${cible} .camp-j[data-pid="A"]`).count() === 1, `${ex} : mon personnage va dans mon camp`);
  await act(t, 'B', { type: 'vote', v: v[1] }); await W(200);
  check(await A.locator(cible + '[data-garde]').count() === 1 && /2\/5 ont voté/.test(await t.txt('A')) && !(await A.locator('.camp-j[data-pid="B"]').count()), `${ex} : le vote d'un autre ne refait rien et reste secret`);
  await lisible(t, `${ex}, après mon vote`);
  for (const [i, p] of ['C', 'D', 'E'].entries()) await act(t, p, { type: 'vote', v: v[i + 2] });
  await W(1300); await lisible(t, `${ex}, le résultat`);
  if (duel) {
    const ok = await A.locator('.camp').evaluateAll((l, vv) => l.every((c, i) => [...c.querySelectorAll('.camp-j')].map((e) => e.dataset.pid).join('') === 'ABCDE'.split('').filter((p, k) => vv[k] === i).join('')), v);
    check(ok && await A.locator('.camp-j [data-dort]').count() >= 0 && await A.locator('.camp .sus-tampon:not(:empty)').count() === 1, `${ex} : chacun est dans son camp, un seul camp tamponné`);
  } else if (ex === 'voteDix') check(await A.locator('.regle-gens > span:nth-child(9) .regle-j').count() === 3 && /6,8/.test(await A.locator('.vt-moy').innerText()), 'dix : chacun sur sa note, la moyenne');
  else check(/3 voix/.test(await A.locator('.sus-j.sorti[data-pid="B"]').innerText()) && /désigné par Bob, Emma/.test(await A.locator('.vt-par').innerText()), 'qui : les voix et qui a désigné qui');
  check(await enVue(t, '#v-A .host-dock .btn-primary') && !(await A.locator('.jn-rang').isVisible()), `${ex} : « Question suivante » en vue`);
  await A.locator('.host-dock .btn-primary').click(); await W(500);
  check((await S(t)).n === 2 && !(await A.locator('.camp-j, .regle, .sus-j.sorti, .vt-dit').count()) && !(await A.locator('.on, .vise').count()) && await A.locator('.jn-rang').isVisible(), `${ex} : question suivante, tout repart à zéro`);
  await sansErreur(t, ex);
}

async function votesTele() {
  const tv = await tvSim();
  const cadre = () => tv.page.evaluate(() => { const z = document.querySelector('.vt-tv').getBoundingClientRect(); return [...document.querySelectorAll('.camp-j, .camp-t, .regle-j, .vt-scene .sus-nom, .vt-dit, .vt-moy')].every((e) => { const r = e.getBoundingClientRect(), p = (e.closest('.camp, .regle, .sus') || document.querySelector('.vt-tv')).getBoundingClientRect(); return r.top >= p.top - 2 && r.bottom <= p.bottom + 2 && r.bottom <= z.bottom + 2 && r.right <= innerWidth; }); });
  for (const n of [4, 6]) for (const ex of Object.keys(VOTES)) {
    await tv.load('/js/online/vote.js', ex, {}, n); await W(300);
    await tv.act('A', { type: 'vote', v: VOTES[ex][0] }); await W(900);
    check(await tv.fits() && await cadre() && !(await tv.page.locator('.camp-j, .regle-j, .sus-j.vise').count()) && !(await tv.page.locator('.tv-main > .tv-side').isVisible()), `${ex}, télé, ${n} joueurs : on ne voit pas qui vote quoi`);
    for (const p of 'BCDEF'.slice(0, n - 1)) await tv.act(p, { type: 'vote', v: VOTES[ex][0] });
    await W(1500);
    check(await tv.fits() && await cadre(), `${ex}, télé, ${n} joueurs : même tous du même côté, tout tient`);
  }
  // Les textes les plus longs.
  for (const [ex, q] of [['voteTP', ['Faire un très long voyage avec un bandeau sur les yeux sans savoir qui est assis à côté de toi (personne de la pièce comprise)', 'Regarder les autres partir sans avoir le droit de bouger']], ['voteDix', 'est littéralement un pigeon… mais un pigeon voyageur qui t\'apporte des croissants chaque matin'], ['voteQui', 'coucher avec un(e) inconnu(e) rencontré(e) le soir même']]) {
    await tv.load('/js/online/vote.js', ex, {}, 6); await tv.get((it) => { window.__tv.s.q = { ...window.__tv.s.q, it }; window.__tv.s.n++; }, q);
    for (const [i, p] of [...'ABCDEF'].entries()) await tv.act(p, { type: 'vote', v: VOTES[ex][i % 5] });
    await W(1500); check(await tv.fits() && await cadre(), `${ex}, télé : le texte le plus long tient`);
  }
  check(!tv.errors.length && !(await tv.state()).log.length, 'votes à la télé : aucune erreur', [tv.errors, (await tv.state()).log]);
  await tv.browser.close();
}

async function cartesLocal() {
  const o = await open('#/tupreferes', { viewport: { width: 320, height: 568 } }), page = o.page;
  await page.evaluate(() => localStorage.setItem('ambiance:players', JSON.stringify(['Alice', 'Bob'])));
  for (const id of ['tupreferes', 'jamais', 'dix', 'qui', 'opinions', 'etsi', 'cap', 'unisson', 'deuxverites']) {
    await page.goto('http://app.test/#/' + id); await page.reload(); await page.locator('.ap-pied .btn').first().click(); await W(600);
    const d = await page.evaluate(defauts, ['.jn', CORAIL]); check(!d.length, `${id}, un seul téléphone : tout se lit`, d);
    const chevauche = () => page.evaluate(() => { const l = [...document.querySelectorAll('.card-stack .qcard:last-child > *')].map((e) => e.getBoundingClientRect()); return l.some((a, i) => l.some((b, j) => j > i && a.bottom > b.top + 3 && b.bottom > a.top + 3)); });
    check(!(await chevauche()), `${id} : rien ne se chevauche sur la carte`);
    const c1 = await page.locator('.card-stack .qcard').innerText();
    await page.locator('.card-stack .qcard').click({ position: { x: 20, y: 200 } }); await W(600);
    check(await page.locator('.card-stack .qcard').count() === 1 && await page.locator('.card-stack .qcard').innerText() !== c1 && !(await chevauche()), `${id} : on touche la carte, la suivante arrive`);
  }
  check(!o.errors.length, 'cartes : aucune erreur', o.errors);
  await o.browser.close();
}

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
  await Promise.all([pictionary(), telephone(), dessinsTele(), dessinLocal()]);
  await Promise.all([equipes('eqMI', 'Taboo'), equipesTele(), equipesLocal('motsinterdits')]);
  await Promise.all([equipes('chapeauOnline', 'Time\'s Up'), equipesLocal('chapeau')]);
  await equipes('eqMI', 'Taboo sans parler', { silent: true });
  await equipes('eqMime', 'Mime');
  await Promise.all([votes('voteTP'), votes('voteDix'), votesTele(), cartesLocal()]);
  await Promise.all([votes('voteOp'), votes('voteJamais'), votes('voteQui')]);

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
