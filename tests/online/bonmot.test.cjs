// Le Bon Mot en ligne (js/online/bonmot.js) avec des joueurs simulés : mot écrit dans le grand cadre et vu en
// direct par les autres, « Au début » / « À la fin » / « N'importe où », mot refusé (−3 s), tampon, bombe qui
// explose, cœur qui se brise, temps qui raccourcit, difficulté, « Mélangé », thèmes, mots en chaîne, podium de fin.
const { mp } = require('../lib/mp.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const S = (t) => t.get(() => { const s = window.__h.s; return { phase: s.phase, letters: s.letters, pos: s.pos, theme: s.theme, cur: s.phase === 'end' ? null : s.order[s.turn % s.order.length], lives: s.lives, turnMs: s.turnMs, level: s.level, deadline: s.deadline, words: s.words, turnsDone: s.turnsDone }; });
async function phase(t, ph, ms = 15000) {
  for (let i = 0; i < ms / 100; i++) { const s = await S(t); if (s.phase === ph) return s; await W(100); }
  return S(t);
}
// Un mot qui convient (dictionnaire ou thème), sans les lettres imposées pour « au début » et « à la fin ».
const answer = (t) => t.get(async () => {
  const s = window.__h.s;
  const core = await import('/js/bonmot-core.js');
  let ex;
  if (s.theme) ex = core.makeThemes((await import('/js/data/bonmot-themes.js')).default).examples(s.theme, s.letters, s.pos, s.used, 1)[0];
  else ex = (await core.loadDico()).examples(s.letters, s.pos, s.used, 1)[0];
  const n = core.normWord(ex);
  return { word: ex, typed: s.pos === 'start' ? n.slice(s.letters.length) : s.pos === 'end' ? n.slice(0, -s.letters.length) : n };
});
const typeIn = async (t, pid, text) => { await t.at(pid).locator('.bm-input').click({ force: true }); await t.at(pid).locator('.bm-input').pressSequentially(text, { delay: 25 }); };
const boom = (t) => t.page.evaluate(() => { window.__h.s.deadline = Date.now() - 1; });
const clean = async (t, name) => { const s = await t.state(); check(!s.log.length && !t.errors.length, `${name} : aucune erreur`, [s.log, t.errors]); };

run(async () => {
  console.log('Au début : on écrit à la suite des tuiles');
  let t = await mp('/js/online/bonmot.js', 'default', { len: 2, pos: 'start', time: 10, lives: 2 }, 3);
  let s = await phase(t, 'play');
  const p1 = s.cur, others = ['A', 'B', 'C'].filter((p) => p !== p1);
  check(await t.at(p1).locator('.bm-card.typing').count() === 1 && await t.at(others[0]).locator('.bm-card.typing').count() === 0, 'seul le joueur dont c\'est le tour écrit');
  check(await t.at(others[0]).locator('.bm-word .bm-t').count() === 2, 'les 2 lettres imposées en tuiles de bois chez tout le monde');
  check(await t.page.locator('.bm-level').count() === 0 && !/Trop ez|C chaud là|C trop là/.test(await t.txt(p1)), 'pas d\'étiquette de difficulté');
  check(s.turnMs === (10 + [0, 0, 2, 4][s.level]) * 1000, 'tirage dur : temps en plus (sans étiquette)', s);
  await typeIn(t, p1, 'xq');
  await W(300);
  check(await t.at(others[1]).locator('.bm-word .bm-c').count() === 2, 'les autres voient chaque lettre arriver en direct dans le cadre');
  const before = (await S(t)).deadline;
  await t.at(p1).locator('.bm-input').press('Enter');
  await W(300);
  check(/pas dans le dictionnaire/.test(await t.txt(p1)) && (await S(t)).deadline <= before - 2900, 'mot inconnu refusé, mèche raccourcie de 3 s');
  await t.at(p1).locator('.bm-input').press('Backspace'); await t.at(p1).locator('.bm-input').press('Backspace');
  let a = await answer(t);
  await t.at(p1).locator('.bm-input').pressSequentially(a.typed, { delay: 20 });
  await t.at(p1).locator('.bm-input').press('Enter');
  await W(300);
  check((await S(t)).words[p1] === 1 && await t.at(others[0]).locator('.bm-stamp').count() === 1, `« ${a.word} » validé : tampon chez les autres`);
  check((await S(t)).phase === 'count' && await t.at(others[0]).locator('.bm-gapbar').count() === 1, 'petit temps avant le joueur suivant');
  s = await phase(t, 'play');
  const p2 = s.cur;
  check(p2 !== p1, 'au tour du joueur suivant');
  await boom(t);
  await W(500);
  s = await S(t);
  check(s.lives[p2] === 1 && await t.at(p1).locator('.bm-boom').count() === 1, 'temps écoulé : BOUM, une vie de moins');
  check(await t.at(p1).locator('.bm-heart.broken').count() === 1, 'le cœur se brise dans la barre des vies');
  // Temps qui raccourcit : après un tour de table complet, une seconde de moins (plus le bonus de difficulté).
  const times = [];
  for (let k = 0; k < 4; k++) {
    s = await phase(t, 'play');
    times.push(s.turnMs - [0, 0, 2, 4][s.level] * 1000);
    a = await answer(t);
    await typeIn(t, s.cur, a.typed);
    await t.at(s.cur).locator('.bm-input').press('Enter');
    await W(200);
  }
  check(times[0] === 10000 && times[times.length - 1] === 9000, 'le temps raccourcit d\'une seconde par tour de table', times);
  // Fin : plus qu'une vie pour tout le monde.
  await t.page.evaluate(() => { const s = window.__h.s; for (const p of s.order) s.lives[p] = 1; });
  for (let k = 0; k < 3; k++) { s = await phase(t, 'play'); if (s.phase === 'end') break; await boom(t); await W(300); }
  s = await phase(t, 'end', 8000);
  check(s.phase === 'end', 'dernier en vie : fin de la partie');
  await W(600);
  check(await t.at('A').locator('.podium').count() === 1 && /dernier en vie gagne/i.test(await t.txt('B')), 'podium à la fin');
  await W(300);
  check(await t.at('A').locator('.podium .pod-perso svg.perso').count() >= 2, 'podium : les personnages des joueurs sur les marches');
  await clean(t, 'Au début'); await t.browser.close();

  console.log('À la fin : on écrit devant les tuiles');
  t = await mp('/js/online/bonmot.js', 'default', { len: 2, pos: 'end', time: 15 }, 2);
  s = await phase(t, 'play');
  check(!/[sxz]$/.test(s.letters), 'pas de fin trop facile (s, x, z)', s.letters);
  await typeIn(t, s.cur, 'pa');
  await W(200);
  const order = await t.at(s.cur === 'A' ? 'B' : 'A').locator('.bm-word > *').evaluateAll((els) => els.map((e) => e.className.split(' ')[0]));
  check(order[0] === 'bm-typed' && order[order.length - 1] === 'bm-t', 'les lettres tapées s\'écrivent devant les tuiles', order);
  await t.at(s.cur).locator('.bm-input').fill('');
  a = await answer(t);
  await typeIn(t, s.cur, a.typed);
  await t.at(s.cur).locator('.bm-input').press('Enter');
  await W(300);
  check((await S(t)).words[s.cur] === 1, `« ${a.word} » validé (finit par ${s.letters})`);
  await clean(t, 'À la fin'); await t.browser.close();

  console.log('N\'importe où : on écrit tout le mot');
  t = await mp('/js/online/bonmot.js', 'default', { len: 2, pos: 'in', time: 15 }, 2);
  s = await phase(t, 'play');
  check(await t.at('A').locator('.bm-kicker .bm-t').count() === 2, 'les lettres à placer restent affichées en haut');
  a = await answer(t);
  await typeIn(t, s.cur, a.typed);
  await W(200);
  const spect = s.cur === 'A' ? 'B' : 'A';
  check(await t.at(spect).locator('.bm-word .bm-t').count() === 2 && await t.at(spect).locator('.bm-word .bm-c').count() === a.typed.length - 2, 'les lettres imposées deviennent des tuiles dans le mot');
  await t.at(s.cur).locator('.bm-input').press('Enter');
  await W(300);
  check((await S(t)).words[s.cur] === 1, `« ${a.word} » validé (contient ${s.letters})`);
  await clean(t, 'N\'importe où'); await t.browser.close();

  console.log('Mélangé : la place des lettres change à chaque tour');
  t = await mp('/js/online/bonmot.js', 'default', { len: 1, pos: 'mix', time: 15 }, 2);
  const KICK = { start: 'commence par', end: 'finit par', in: 'contient' };
  const NEXT = { start: 'au début', end: 'à la fin', in: 'n\'importe où' };
  const places = [];
  for (let k = 0; k < 4; k++) {
    s = await phase(t, 'count');
    check(new RegExp('Prochain mot : les lettres ' + NEXT[s.pos]).test(await t.txt('A')), `avant le tour : « Prochain mot : les lettres ${NEXT[s.pos]} »`);
    s = await phase(t, 'play');
    places.push(s.pos);
    check((await t.at('A').locator('.bm-kicker').innerText()).toLowerCase().includes(KICK[s.pos]), `tour ${k + 1} : « Un mot qui ${KICK[s.pos]} ${s.letters.toUpperCase()} »`);
    a = await answer(t);
    await typeIn(t, s.cur, a.typed);
    await t.at(s.cur).locator('.bm-input').press('Enter');
    await W(300);
    check((await S(t)).words[s.cur] >= 1, `« ${a.word} » validé (${KICK[s.pos]} ${s.letters})`);
  }
  check(new Set(places.slice(0, 3)).size === 3, 'les 3 places reviennent : au début, à la fin, n\'importe où', places);
  check(places[3] !== places[2], 'jamais deux fois la même place de suite (même entre deux séries)', places);
  await clean(t, 'Mélangé'); await t.browser.close();

  console.log('Thème : un thème différent à chaque tour');
  t = await mp('/js/online/bonmot.js', 'default', { theme: 'all', len: 1, time: 15, pos: 'start' }, 2);
  const seen = new Set();
  for (let k = 0; k < 3; k++) {
    s = await phase(t, 'play');
    seen.add(s.theme);
    const un = await t.get(() => window.__h.G.view(window.__h.room, window.__h.s, 'A').theme.un);
    check((await t.at('A').locator('.bm-kicker').innerText()).toLowerCase().startsWith(un.toLowerCase()), `thème affiché : « ${un} qui commence par ${s.letters.toUpperCase()} »`);
    if (k === 0) {
      await typeIn(t, s.cur, 'zzzzz');
      await t.at(s.cur).locator('.bm-input').press('Enter');
      await W(250);
      check(/n'est pas dans la liste/.test(await t.txt(s.cur)), 'mot hors du thème refusé');
      await t.at(s.cur).locator('.bm-input').fill('');
    }
    a = await answer(t);
    await typeIn(t, s.cur, a.typed);
    await t.at(s.cur).locator('.bm-input').press('Enter');
    await W(250);
    check((await S(t)).words[s.cur] >= 1, `« ${a.word} » accepté dans le thème ${s.theme}`);
  }
  check(seen.size >= 2, 'le thème change d\'un tour à l\'autre', [...seen]);
  await clean(t, 'Thème'); await t.browser.close();

  console.log('Mots en chaîne');
  t = await mp('/js/online/bonmot.js', 'default', { mode: 'chaine', chain: 1, time: 15 }, 2);
  s = await phase(t, 'pick');
  await t.at(s.cur).locator('.bm-pick button', { hasText: /^P$/ }).click();
  s = await phase(t, 'play');
  check(s.letters === 'p', 'le premier joueur choisit la lettre de départ');
  await typeIn(t, s.cur, 'oulet');
  await t.at(s.cur).locator('.bm-input').press('Enter');
  await W(300);
  check((await S(t)).letters === 't' && /commence par/.test(await t.txt('A')), 'poulet → le mot suivant commence par T');
  await clean(t, 'Chaîne'); await t.browser.close();

  console.log('Seul');
  t = await mp('/js/online/bonmot.js', 'default', { len: 1, time: 10, lives: 1 }, 1);
  s = await phase(t, 'play');
  a = await answer(t);
  await typeIn(t, 'A', a.typed);
  await t.at('A').locator('.bm-input').press('Enter');
  s = await phase(t, 'play');
  await boom(t);
  s = await phase(t, 'end', 6000);
  await W(400);
  check(s.phase === 'end' && /Tu as trouvé 1 mot/.test(await t.txt('A')), 'seul : la partie s\'arrête à la dernière vie, avec le nombre de mots');
  await clean(t, 'Seul'); await t.browser.close();
});
