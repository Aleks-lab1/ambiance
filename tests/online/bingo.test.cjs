// Bingo de soirée en ligne (js/online/bingo.js) avec 3 joueurs simulés : la grille reste la même d'une mise à jour
// à l'autre (les cases cochées par les autres ne la recréent pas), la case touchée se coche tout de suite, une ligne
// complète s'allume et s'annonce chez tout le monde.
const { mp } = require('../lib/mp.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');
const clean = async (t, name) => { const s = await t.state(); check(!s.log.length && !t.errors.length, `${name} : aucune erreur`, [s.log, t.errors]); };

run(async () => {
  console.log('Bingo');
  const t = await mp('/js/online/bingo.js', 'default', {});
  const cell = (pid, pos) => t.at(pid).locator('.bingo-cell').nth(pos);
  await t.page.evaluate(() => { document.querySelector('#v-B .bingo-grid').dataset.mark = '1'; });
  await cell('C', 0).click(); await cell('C', 1).click(); await W(150);
  check(await t.page.evaluate(() => document.querySelector('#v-B .bingo-grid').dataset.mark === '1'), 'Bingo : C coche des cases, la grille de B n\'est pas recréée');
  // B coche la 1re ligne (cases 0 à 4, la case du milieu est libre : pas dans cette ligne).
  for (const pos of [0, 1, 2, 3]) await cell('B', pos).click();
  check(await t.page.evaluate(() => [...document.querySelectorAll('#v-B .bingo-cell')].slice(0, 4).every((c) => c.classList.contains('on'))), 'Bingo : les cases touchées sont cochées');
  await cell('B', 4).click(); await W(200);
  check(await t.page.evaluate(() => [...document.querySelectorAll('#v-B .bingo-cell')].slice(0, 5).every((c) => c.classList.contains('hl'))), 'Bingo : la ligne complète s\'allume');
  check(/BINGO ! Bob/.test(await t.txt('A')), 'Bingo : la ligne de Bob est annoncée chez les autres', await t.txt('A'));
  await cell('B', 4).click(); await W(150);
  check(await t.page.evaluate(() => { const c = document.querySelectorAll('#v-B .bingo-cell')[4]; return !c.classList.contains('on') && !c.classList.contains('hl'); }), 'Bingo : décocher une case éteint la ligne');
  check(await t.page.evaluate(() => document.querySelector('#v-B .bingo-grid').dataset.mark === '1'), 'Bingo : toujours la même grille chez B');
  await t.at('A').getByRole('button', { name: /Nouvelles grilles/ }).click(); await W(150);
  check(await t.page.evaluate(() => !document.querySelector('#v-B .bingo-grid').dataset.mark && !document.querySelectorAll('#v-B .bingo-cell.on:not(.free)').length), 'Bingo : nouvelles grilles = grille refaite, rien de coché');
  await clean(t, 'Bingo'); await t.browser.close();
});
