// Mode « Sans parler » : versions écrites d'Undercover, Qui suis-je, Mots interdits, Et si, Confidences,
// Histoire folle et Loup-garou (réglage `silent: true`), avec des joueurs simulés.
const { mp } = require('../lib/mp.cjs');
const { shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');
const clean = async (t, name) => { const s = await t.state(); check(!s.log.length && !t.errors.length, `${name} : aucune erreur`, [s.log, t.errors]); };
const S = (t) => t.get(() => window.__h.s);
const score = async (t, pid) => (await t.get(() => window.__h.room.players)).find((p) => p.pid === pid).score;
const type = async (t, pid, text) => { const f = t.at(pid).locator('form.chat-form'); await f.locator('.input').fill(text); await f.locator('button[type=submit]').click(); await W(120); };

run(async () => {
  console.log('Undercover, sans parler');
  let t = await mp('/js/online/imposteur.js', 'default', { silent: true, tours: 2 }, 4);
  const uw = await t.get(async () => {
    const { usesWord } = await import('/js/online/kit.js');
    return [usesWord('Une belle pomme rouge', ['Pomme']), usesWord('un pommier en fleurs', ['pomme']), usesWord('les vacances à la mer', ['Plage', 'Mer']),
      usesWord('un chat noir', ['château']), usesWord('Le TÉLÉPHONE sonne', ['Téléphone']), usesWord('des chevaux', ['cheval']), usesWord('rien à voir', ['Pizza']),
      usesWord("c'est en or", ['Médaille', 'Or']), usesWord('un ordre', ['Or'])];
  });
  check(uw[0] === 'Pomme' && uw[1] === 'pomme' && uw[2] === 'Mer' && uw[3] === null && uw[4] === 'Téléphone' && uw[5] === 'cheval' && uw[6] === null && uw[7] === 'Or' && uw[8] === null, 'usesWord : mot, famille, accents, mot court (« Or ») ; pas de faux positif', uw);
  let s = await S(t);
  const first = s.cur;
  check(s.phase === 'words' && !!first, 'un joueur commence à écrire', s.cur);
  const others = s.order.filter((p) => p !== first);
  check((await t.at(first).locator('form.chat-form').count()) === 1 && (await t.at(others[0]).locator('form.chat-form').count()) === 0, 'seul le joueur dont c\'est le tour a le champ');
  // Mot secret interdit
  if (s.words[first]) {
    await type(t, first, s.words[first]);
    check((await S(t)).clues.length === 0, 'écrire son mot secret est refusé');
    await t.at(first).locator('form.chat-form .input').fill('');
  }
  // Le champ garde le texte quand l'écran se met à jour
  await t.at(first).locator('form.chat-form .input').fill('bidule');
  await t.get(() => window.__h.push());
  check((await t.at(first).locator('form.chat-form .input').inputValue()) === 'bidule', 'le texte tapé reste après une mise à jour');
  await t.at(first).locator('form.chat-form button[type=submit]').click(); await W(120);
  s = await S(t);
  check(s.clues.length === 1 && s.clues[0].t === 'bidule' && s.cur !== first, 'indice envoyé, au suivant');
  check((await t.txt(others[1])).includes('bidule'), 'les autres voient l\'indice');
  for (let i = 0; i < 7; i++) { s = await S(t); if (s.phase !== 'words') break; await type(t, s.cur, 'truc' + i); }
  s = await S(t);
  check(s.phase === 'vote' && s.clues.length === 8, 'après 2 tours : le vote', [s.phase, s.clues.length]);
  check((await t.txt('B')).includes('truc6'), 'les indices restent affichés pendant le vote');
  await shot(t.page, 'silent-imposteur');
  await clean(t, 'Imposteur'); await t.browser.close();

  console.log('Qui suis-je ?, sans parler');
  t = await mp('/js/online/soiree.js', 'quisuisjeOnline', { silent: true }, 3);
  s = await S(t);
  const asker = s.asker, rest = s.order.filter((p) => p !== asker);
  check((await t.at(asker).locator('form.qsj-ask').count()) === 1 && !(await t.at(rest[0]).locator('form.qsj-ask').count()), 'seul celui qui interroge peut poser une question');
  await t.at(asker).locator('form.qsj-ask .input').fill('Suis-je une femme ?'); await t.at(asker).locator('form.qsj-ask button').click(); await W(150);
  check((await t.txt(rest[0])).includes('Suis-je une femme ?') && (await t.at(rest[0]).getByRole('button', { name: /Oui/ }).count()) === 1, 'les autres voient la question et les boutons Oui / Non');
  check(!(await t.at(asker).getByRole('button', { name: /^Oui$/ }).count()), 'pas de bouton de réponse pour celui qui demande');
  await shot(t.page, 'silent-qsj');
  await t.at(rest[0]).getByRole('button', { name: /^Oui$/ }).click(); await t.at(rest[1]).getByRole('button', { name: /^Oui$/ }).click(); await W(150);
  s = await S(t);
  check(!s.q && s.asker === asker && s.hist[asker].length === 1 && s.hist[asker][0].verdict === 'oui', 'majorité de oui : il continue, la question est notée', [s.asker, s.hist]);
  check((await t.txt(asker)).includes('Ce que tu sais') && (await t.txt(asker)).includes('Suis-je une femme'), 'il retrouve ses questions passées');
  await t.at(asker).locator('form.qsj-ask .input').fill('Suis-je vivant ?'); await t.at(asker).locator('form.qsj-ask button').click(); await W(120);
  await t.at(rest[0]).getByRole('button', { name: /^Non$/ }).click(); await t.at(rest[1]).getByRole('button', { name: /^Non$/ }).click(); await W(150);
  s = await S(t);
  check(s.asker !== asker && !s.q, 'majorité de non : au suivant', s.asker);
  const who = s.who;
  for (const p of s.order) { await t.at(p).locator('form.qsj-guess .input').fill(who[p]); await t.at(p).locator('form.qsj-guess button').click(); await W(120); }
  check((await t.state()).phase === 'end', 'fin quand tout le monde a trouvé');
  await clean(t, 'Qui suis-je'); await t.browser.close();

  console.log('Et si… ?, sans parler');
  t = await mp('/js/online/cartes.js', 'etsiOnline', { silent: true }, 3);
  const ans = { A: 'Je mange tout le frigo', B: 'Je pars en Islande', C: 'Je dors' };
  for (const p of ['A', 'B']) { await t.at(p).locator('form.chat-form .input').fill(ans[p]); await t.at(p).locator('form.chat-form button').click(); await W(120); }
  s = await S(t);
  check(s.phase === 'card' && Object.keys(s.ans).length === 2, 'les réponses arrivent, on attend le dernier');
  check(!(await t.txt('C')).includes(ans.A), 'les réponses restent cachées avant la fin');
  await t.at('C').locator('form.chat-form .input').fill(ans.C); await t.at('C').locator('form.chat-form button').click(); await W(150);
  s = await S(t);
  check(s.phase === 'vote', 'tout le monde a répondu : on vote');
  check((await t.txt('C')).includes(ans.A) && !(await t.at('C').locator('.answers-list').innerText()).includes('Alice'), 'les réponses sont anonymes pendant le vote');
  const idxOf = (txt) => s.list.indexOf(Object.keys(ans).find((p) => ans[p] === txt));
  await t.at('A').getByRole('button', { name: ans.B }).click(); await t.at('C').getByRole('button', { name: ans.B }).click(); await t.at('B').getByRole('button', { name: ans.A }).click(); await W(150);
  s = await S(t);
  check(s.phase === 'answers' && await score(t, 'B') === 2 && await score(t, 'A') === 1, 'votes comptés : +1 par vote reçu', [s.phase, s.tally]);
  check((await t.txt('A')).includes('Bob · 2 votes'), 'les noms apparaissent avec les votes');
  check(idxOf(ans.B) >= 0, 'liste cohérente');
  await shot(t.page, 'silent-etsi');
  const who0 = s.who;
  await t.at(who0).getByRole('button', { name: /Joueur suivant/ }).click(); await W(150);
  s = await S(t);
  check(s.phase === 'card' && s.who !== who0 && !Object.keys(s.ans).length, 'carte suivante, réponses remises à zéro');
  await clean(t, 'Et si'); await t.browser.close();

  console.log('Confidences, sans parler');
  t = await mp('/js/online/cartes.js', 'confidencesOnline', { silent: true }, 3);
  s = await S(t);
  const des = s.who;
  await t.at(des).locator('form.chat-form .input').fill('Mon secret'); await t.at(des).locator('form.chat-form button').click(); await W(150);
  check((await t.txt(des)).includes('Ta réponse') && (await S(t)).phase === 'card', 'réponse du joueur désigné enregistrée');
  await t.at(des).getByRole('button', { name: /Voir les réponses/ }).click(); await W(150);
  s = await S(t);
  const other = ['A', 'B', 'C'].find((p) => p !== des);
  check(s.phase === 'answers' && (await t.txt(other)).includes('Mon secret'), 'les réponses s\'affichent chez tout le monde, sans vote');
  await clean(t, 'Confidences'); await t.browser.close();

  console.log('Mots interdits, sans parler');
  t = await mp('/js/online/equipes.js', 'eqMI', { silent: true, time: 60, turns: 1 }, 4);
  s = await S(t);
  const giver = s.teams[0][0], mate = s.teams[0][1], opp = s.teams[1][0];
  await t.at(giver).getByRole('button', { name: /C'est parti/ }).click(); await W(150);
  s = await S(t);
  check(s.deadline - Date.now() > 85000, 'sans parler : 30 s de plus pour écrire');
  const word = s.word;
  check(!(await t.txt(mate)).includes(word[0]) && (await t.txt(opp)).includes(word[0]), 'le coéquipier ne voit pas le mot, l\'adversaire le voit');
  await t.at(giver).locator('form.mi-clue .input').fill('c\'est comme ' + word[1].toLowerCase()); await t.at(giver).locator('form.mi-clue button').click(); await W(120);
  check(!(await S(t)).clues.length, 'indice avec un mot interdit refusé');
  await t.at(giver).locator('form.mi-clue .input').fill('ça commence par ' + word[0][0]); await t.at(giver).locator('form.mi-clue button').click(); await W(120);
  check((await S(t)).clues.length === 1 && (await t.txt(mate)).includes('ça commence par'), 'indice autorisé : le coéquipier le voit');
  await t.at(mate).locator('form.mi-guess .input').fill('zzzz'); await t.at(mate).locator('form.mi-guess button').click(); await W(120);
  check((await t.txt(giver)).includes('zzzz ?'), 'les mauvaises réponses s\'affichent pour aider');
  await t.at(mate).locator('form.mi-guess .input').fill(word[0].toLowerCase()); await t.at(mate).locator('form.mi-guess button').click(); await W(150);
  s = await S(t);
  check(s.score[0] === 1 && s.word[0] !== word[0] && !s.clues.length, 'bonne réponse : +1 et mot suivant', s.score);
  check(!(await t.at(opp).locator('form.chat-form').count()), 'l\'équipe adverse n\'a pas de champ');
  await shot(t.page, 'silent-mi');
  await clean(t, 'Mots interdits'); await t.browser.close();

  console.log('Histoire folle, sans parler');
  t = await mp('/js/online/oral.js', 'histoireOnline', { silent: true, time: 30, rounds: 1 }, 3);
  s = await S(t);
  await t.at(s.who).getByRole('button', { name: /C'est parti/ }).click(); await W(150);
  s = await S(t);
  check(s.deadline - Date.now() > 55000, 'sans parler : temps doublé pour écrire');
  const w1 = s.word, wr1 = s.who;
  await t.at(wr1).locator('form.chat-form .input').fill(`Soudain, un ${w1.toLowerCase()} est apparu.`); await t.at(wr1).locator('form.chat-form button').click(); await W(150);
  s = await S(t);
  check(s.lines.length === 1 && s.lines[0].ok && await score(t, wr1) === 1, 'mot imposé placé : +1');
  check((await t.txt(s.who)).includes('Soudain') && (await t.at(s.who).locator('.story mark').count()) >= 1, 'tout le monde lit la phrase, le mot est surligné', await t.at(s.who).locator('.story mark').allInnerTexts());
  await t.at(s.who).getByRole('button', { name: /À moi/ }).click(); await W(150);
  s = await S(t);
  await t.at(s.who).locator('form.chat-form .input').fill('Et tout le monde a ri.'); await t.at(s.who).locator('form.chat-form button').click(); await W(150);
  s = await S(t);
  check(s.lines.length === 2 && !s.lines[1].ok, 'mot imposé oublié : raté');
  check((await t.txt(s.who)).includes('n\'était pas dans la phrase'), 'message clair quand le mot manque');
  await shot(t.page, 'silent-histoire');
  await clean(t, 'Histoire folle'); await t.browser.close();

  console.log('Loup-garou, sans parler');
  t = await mp('/js/online/equipes.js', 'loupOnline', { silent: true, wolves: 'auto', voyante: true, docteur: true, chasseur: true, debate: 180 }, 5);
  s = await S(t);
  const byRole = (r) => Object.keys(s.role).filter((p) => s.role[p] === r);
  const [wolf] = byRole('loup'), [seer] = byRole('voyante'), [doc] = byRole('docteur'), [hunter] = byRole('chasseur'), [vil] = byRole('villageois');
  check(s.players.length === 5 && s.players.includes('A') && wolf && seer && doc && hunter && vil, 'l\'hôte joue aussi : 5 rôles distribués', s.role);
  check(s.phase === 'night' && (await t.txt(vil)).includes('Le village dort'), 'la nuit : le villageois attend');
  check((await t.txt(wolf)).includes('Choisis la victime') && !(await t.txt(vil)).includes('Choisis la victime'), 'seul le loup choisit une victime');
  await t.at(seer).getByRole('button', { name: new RegExp(`^${await t.get(new Function(`return window.__h.room.players.find((p) => p.pid === '${wolf}').name`))}`) }).click(); await W(120);
  check((await t.txt(seer)).includes('Loup-garou'), 'la voyante découvre le rôle choisi');
  const nameOf = async (p) => t.get(new Function(`return window.__h.room.players.find((x) => x.pid === '${p}').name`));
  await t.at(doc).getByRole('button', { name: new RegExp(`^${await nameOf(doc)}|^Toi`) }).first().click(); await W(120);
  check((await S(t)).phase === 'night', 'on attend que le loup ait choisi');
  await t.at(wolf).getByRole('button', { name: new RegExp('^' + await nameOf(vil)) }).click(); await W(150);
  s = await S(t);
  check(s.phase === 'day' && !s.alive[vil], 'le matin : la victime est morte', [s.phase, s.alive]);
  check((await t.txt(seer)).includes('a été dévoré') && (await t.txt(vil)).includes('Tu as été dévoré'), 'tout le monde est prévenu (« Tu » pour la victime)');
  check(!(await t.at(vil).locator('form.chat-form').count()), 'les morts ne peuvent plus écrire');
  await t.at(seer).locator('form.chat-form .input').fill('C\'est ' + await nameOf(wolf) + ' le loup !'); await t.at(seer).locator('form.chat-form button').click(); await W(150);
  check((await t.txt(doc)).includes('le loup !'), 'les messages du jour s\'affichent chez tout le monde');
  await shot(t.page, 'silent-loup');
  for (const p of [seer, doc, hunter]) { await t.at(p).getByRole('button', { name: new RegExp('^' + await nameOf(wolf)) }).click(); await W(100); }
  check((await S(t)).phase === 'day', 'on attend tous les votes');
  await t.at(wolf).getByRole('button', { name: new RegExp('^' + await nameOf(seer)) }).click(); await W(150);
  s = await S(t);
  check(s.phase === 'end' && s.winner === 'village' && await score(t, seer) === 1 && await score(t, wolf) === 0, 'loup éliminé : le village gagne, +1 aux gagnants', [s.phase, s.winner]);
  check((await t.txt(vil)).includes('Le village a gagné'), 'écran de fin');
  // Le chasseur emporte quelqu'un en mourant
  await t.get(() => { const s = window.__h.s; s.phase = 'night'; s.winner = null; for (const p of s.players) s.alive[p] = true; s.night = { wolf: {}, seer: null, save: null }; s.lastSave = null; s.deadline = Date.now() + 60000; window.__h.push(); });
  await t.at(seer).getByRole('button', { name: new RegExp('^' + await nameOf(vil)) }).click(); await W(80);
  await t.at(doc).getByRole('button', { name: new RegExp('^' + await nameOf(vil)) }).click(); await W(80);
  await t.at(wolf).getByRole('button', { name: new RegExp('^' + await nameOf(hunter)) }).click(); await W(150);
  s = await S(t);
  check(s.phase === 'hunter' && s.hunter === hunter, 'le chasseur meurt : il choisit sa cible');
  await t.at(hunter).getByRole('button', { name: new RegExp('^' + await nameOf(wolf)) }).click(); await W(150);
  s = await S(t);
  check(s.phase === 'end' && s.winner === 'village' && !s.alive[wolf], 'il emporte le loup : le village gagne');
  await clean(t, 'Loup-garou'); await t.browser.close();
});
