// Bataille navale (js/bataille-vue.js) et Perudo (js/perudo-vue.js) au style de l'accueil : placer ses bateaux au doigt, tirs qui tombent,
// épaves ; annonces, gobelet, dés retournés et comptés ; à 320 × 568 ; la télé (tout tient, aucun secret) ; contre le téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115], MER = '/js/online/plateau.js', PER = '/js/online/menteur.js';
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; const ok = H.G.action(H.room, H.s, p, x, H.api); if (ok) H.push(); return ok; }, [pid, a]);
const tient = (page) => page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
const lire = (d) => d.filter((x) => !/pt-|jn-tete|dépasse : [IB]$|bn-/.test(x)); // (la tablée défile de côté ; la mer a ses propres dessins)
async function jeu(mod, ex, st = {}) {
  const t = await mp(mod, ex, st, 4);
  await t.page.setViewportSize({ width: 320, height: 568 });
  // Comme dans le salon : la barre du haut prend 62 px.
  await t.page.evaluate(() => { const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1;padding-top:62px'; for (const e of wrap.children) e.style.cssText = e.id === 'v-A' ? '' : 'position:absolute;left:-9999px;width:390px'; });
  await W(500);
  return { t, A: t.at('A'), B: t.at('B'), C: t.at('C'), async lisible(nom) {
    const d = lire(await t.page.evaluate(defauts, ['#v-A .jn', MENTHE])); check(!d.length, `${nom} : tout se lit à 320 px`, d);
    const o = await tient(t.page); check(o[0] <= 1 && o[1] <= 0, `${nom} : rien à faire défiler`, o);
  }, async fin(nom) { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); } };
}
const FLOTTE = [{ len: 4, cells: [0, 1, 2, 3] }, { len: 3, cells: [16, 17, 18] }, { len: 3, cells: [32, 33, 34] }, { len: 2, cells: [48, 49] }, { len: 2, cells: [63, 55] }].map((b) => ({ len: b.len, cells: b.cells.sort((x, y) => x - y) }));

async function bataille() {
  const { t, A, B, C, lisible, fin } = await jeu(MER, 'batailleOnline');
  await t.page.evaluate((f) => { const H = window.__h; H.s.fleets = [JSON.parse(JSON.stringify(f)), JSON.parse(JSON.stringify(f))]; H.push(); }, FLOTTE); await W(300);
  const bateau = (k) => A.locator('.bn-mer.place .bn-bateau').nth(k), cells = (k) => t.page.evaluate((x) => window.__h.s.fleets[0][x].cells, k), boite = (k) => bateau(k).boundingBox();
  await lisible('Bataille, placement');
  check(await A.locator('.bn-mer.place .bn-bateau svg').count() === 5 && await C.locator('.bn-bateau').count() === 0, 'Bataille : ma flotte est dessinée, les autres ne la voient pas');
  const b = await boite(1), u = b.width / 3; // le sous-marin, deux cases à droite et quatre plus bas
  await t.page.mouse.move(b.x + u / 2, b.y + b.height / 2); await t.page.mouse.down(); await t.page.mouse.move(b.x + u, b.y + u, { steps: 3 }); await t.page.mouse.move(b.x + u / 2 + 4 * u, b.y + b.height / 2 + 2 * u, { steps: 4 }); await t.page.mouse.up(); await W(400);
  check((await cells(1)).join() === '36,37,38', 'Bataille : on glisse un bateau où on veut', await cells(1));
  await bateau(3).click(); await W(400); check((await cells(3)).join() === '40,48' || (await cells(3)).join() === '48,56', 'Bataille : on le touche, il tourne', await cells(3));
  const c = await boite(1); await t.page.mouse.move(c.x + u / 2, c.y + c.height / 2); await t.page.mouse.down(); await t.page.mouse.move(c.x - u, c.y + c.height / 2, { steps: 4 }); await t.page.mouse.up(); await W(200);
  check((await cells(1)).join() === '36,37,38' && await bateau(1).evaluate((e) => e.classList.contains('non')), 'Bataille : contre un autre bateau, il revient à sa place');
  check(!(await act(t, 'A', { type: 'bouge', k: 0, r: 0, c: 6, debout: false })) && !(await act(t, 'A', { type: 'bouge', k: 9, r: 0, c: 0 })) && !(await act(t, 'C', { type: 'bouge', k: 0, r: 7, c: 0 })), 'Bataille : un placement impossible est refusé par l\'hôte');
  await A.getByRole('button', { name: 'Prêt !' }).click(); await act(t, 'B', { type: 'ready' }); await W(300);
  check(/À toi de tirer/.test(await A.innerText()) && /Vise/.test(await B.innerText()) && await A.locator('.bn-cell:not([disabled])').count() === 64 && await B.locator('.bn-cell:not([disabled])').count() === 0, 'Bataille : je peux tirer chez Bob, lui attend');
  await lisible('Bataille, à moi de tirer');
  await t.page.evaluate(() => { document.querySelectorAll('#v-A .bn-cell').forEach((e) => { e.dataset.garde = '1'; }); });
  const chezBob = A.locator('.bn-mer.tir .bn-cell');
  await chezBob.nth(0).click(); await W(120); check(await A.locator('.bn-obus').count() === 1 && !/Touché/.test(await A.innerText()), 'Bataille : le tir tombe d\'abord'); await W(500);
  check(/Touché ! Tire encore/.test(await A.innerText()) && await A.locator('.bn-cell.hit svg').count() === 1 && await B.locator('.bn-cell.hit').count() === 1, 'Bataille : puis « Touché ! », je rejoue');
  for (const i of [1, 2, 3]) await act(t, 'A', { type: 'fire', i }); await W(700);
  check(/Coulé/.test(await A.innerText()) && await A.locator('.bn-mer.tir .bn-bateau.epave').count() === 1 && await A.locator('.bn-reste.coule').count() === 1 && await C.locator('.bn-bateau').count() === 1, 'Bataille : coulé, son épave apparaît chez tous et il est barré');
  await chezBob.nth(30).click(); await W(700); check(await t.get(() => window.__h.s.turn) === 1 && /À l'eau/.test(await A.innerText()) && await A.locator('[data-garde]').count() === 128, 'Bataille : à l\'eau, au tour de Bob ; rien n\'est refait');
  await lisible('Bataille, au tour de Bob');
  await act(t, 'B', { type: 'fire', i: 7 }); for (const i of [16, 17, 18, 32, 33, 34, 48, 49, 55, 63]) await act(t, 'A', { type: 'fire', i }); await W(900);
  check(/Gagné/.test(await A.innerText()) && await A.locator('.bn-bateau.epave').count() === 5 && await A.locator('.bn-bateau').count() === 10, 'Bataille : gagné, les deux flottes sont montrées'); await lisible('Bataille, la fin');
  await A.getByRole('button', { name: 'Au suivant !' }).click(); await W(300); check((await t.get(() => window.__h.s.duo)).join() === 'A,C' && await A.locator('.bn-mer.place').count() === 1, 'Bataille : Chloé prend la place de Bob');
  // Un capitaine parti : le premier de la file qui est là le remplace.
  await t.page.evaluate(() => { const H = window.__h; H.room.players[1].on = false; H.room.players[2].on = false; H.G.onLeave(H.room, H.s, 'C', H.api); H.push(); }); await W(200);
  const s = await t.get(() => [window.__h.s.duo.join(), window.__h.s.queue.join()]); check(s[0] === 'A,D', 'Bataille : un capitaine parti est remplacé par quelqu\'un qui est là', s);
  await fin('Bataille');
}

const poser = (t, k, tour = 'A') => t.page.evaluate(([q, x]) => { const H = window[q], s = H.s; s.order = [...s.order].sort(); s.turn = x; const v = [[1, 3, 3, 4, 6], [2, 3, 5, 5, 6], [2, 2, 4, 4, 5], [3, 5, 1, 6, 2]]; s.order.forEach((p, i) => { s.rolls[p] = v[i % 4].slice(0, s.dice[p]); }); H.push(); }, [k, tour]);
async function perudo() {
  const { t, A, B, lisible, fin } = await jeu(PER, 'default', { dice: 5, jokers: true });
  await poser(t, '__h'); await W(1400);
  await lisible('Perudo, première annonce');
  check((await A.locator('.prd-des .prd-de').evaluateAll((l) => l.map((e) => e.dataset.v))).join() === '1,3,3,4,6' && !(await A.locator('.prd-gob').evaluate((e) => e.classList.contains('cache'))), 'Perudo : le gobelet se lève sur mes dés');
  await A.locator('.prd-gob').click(); await W(300); check(await A.locator('.prd-gob').evaluate((e) => e.classList.contains('cache')), 'Perudo : le toucher les cache'); await A.locator('.prd-gob').click();
  check(await A.locator('.prd-f:visible').count() === 5 && !(await B.locator('.prd-choix').isVisible()) && !(await B.locator('.host-dock').isVisible()) && await A.locator('.prd-menteur').count() === 0, 'Perudo : 5 valeurs (les 1 sont des jokers), rien à toucher chez les autres');
  await A.locator('.prd-f[data-f="3"]').click(); await A.getByRole('button', { name: 'Plus' }).click(); check(await A.locator('.prd-des .bon').count() === 3 && /2 ×/.test(await A.locator('.host-dock .btn-primary').innerText()), 'Perudo : mes dés qui comptent sont allumés');
  await A.locator('.host-dock .btn-primary').click(); await W(300);
  check(await t.get(() => window.__h.s.bid.q + 'x' + window.__h.s.bid.f) === '2x3' && /Alice annonce/.test(await B.locator('.prd-annonce').innerText()) && /À Bob/.test(await A.locator('.pt-dit').innerText()), 'Perudo : tout le monde voit l\'annonce');
  await act(t, 'B', { type: 'bid', q: 3, f: 5 }); await act(t, 'C', { type: 'bid', q: 4, f: 5 }); await act(t, 'D', { type: 'bid', q: 8, f: 3 }); await W(400);
  await A.locator('.prd-f[data-f="2"]').click(); const bouton = A.locator('.host-dock .btn-primary');
  check(/9 ×/.test(await bouton.innerText()) && await A.getByRole('button', { name: 'Moins' }).isDisabled() && await A.locator('.prd-menteur').isVisible(), 'Perudo : une valeur plus basse fait monter le nombre, jamais d\'annonce trop basse'); await lisible('Perudo, annoncer ou crier');
  check(!JSON.stringify(await t.get(() => { const H = window.__h; return H.G.view(H.room, H.s, '__tv'); })).includes('rolls'), 'Perudo : les dés des autres ne partent pas avant la fin');
  await A.locator('.prd-menteur').click(); await W(500);
  check(/Menteur/.test(await A.locator('.pt-dit').innerText()) && await A.locator('.prd-table .prd-de').count() === 20 && !(await A.locator('.host-dock').isVisible()), 'Perudo : tous les dés se retournent, le verdict attend'); await W(4500);
  const n = await t.get(() => window.__h.s.result.count); // l'annonce était de 8
  check(n === 6 && await A.locator('.prd-table .prd-de.bon').count() === n && await A.locator('.prd-compte .prd-gros > b').innerText() === String(n) && /Bluff/.test(await A.locator('.prd-compte').innerText()) && /David perd un dé/.test(await A.locator('.pt-dit').innerText()) && await A.locator('.prd-j.perd').getAttribute('data-pid') === 'D', 'Perudo : les bons dés sont comptés un par un, puis le verdict', n);
  await lisible('Perudo, le compte');
  await t.page.evaluate(() => window.__h.push()); await W(200); check(await A.locator('.prd-compte .prd-gros > b').innerText() === String(n), 'Perudo : le compte ne recommence pas à la mise à jour suivante');
  await A.getByRole('button', { name: 'Manche suivante' }).click(); await W(300); check(await t.get(() => window.__h.s.dice.D) === 4 && await B.locator('.pt-j[data-pid=D] .pt-des i').count() === 4, 'Perudo : David a un dé de moins');
  await t.page.evaluate(() => { const H = window.__h, s = H.s; s.dice = { A: 1, B: 1, C: 0, D: 0 }; s.sortis = [{ pid: 'D', m: 2 }, { pid: 'C', m: 1 }]; s.rolls = { A: [4], B: [5], C: [], D: [] }; s.turn = 'B'; s.bid = null; H.push(); });
  await act(t, 'B', { type: 'bid', q: 2, f: 5 }); await act(t, 'A', { type: 'call' }); await W(800); check(await A.locator('.podium').count() === 0, 'Perudo : on compte aussi le dernier « Menteur ! »'); await W(4500);
  check(/Tu as gagné/.test(await A.innerText()) && await A.locator('.podium').count() === 1 && await t.get(() => window.__h.s.sortis.map((x) => x.pid).join('')) === 'BDC', 'Perudo : le podium, du dernier sorti au premier'); await fin('Perudo');
}

async function tele() {
  const t = await tvSim(); const tout = async (nom) => { const o = await t.fits(); check(o === true || (o && o.ok), `Télé, ${nom} : tout tient dans l'écran`, o); };
  await t.load(MER, 'batailleOnline', {}, 6); await t.page.evaluate((f) => { window.__tv.s.fleets = [JSON.parse(JSON.stringify(f)), JSON.parse(JSON.stringify(f))]; }, FLOTTE); await t.act('A', { type: 'ready' }); await t.act('B', { type: 'ready' });
  for (const i of [0, 1, 2, 3, 30]) await t.act('A', { type: 'fire', i }); await W(800);
  check(await t.page.locator('.tv .bn-cell.sunk svg').count() === 4 && await t.page.locator('.tv .bn-cell.miss').count() === 1 && await t.page.locator('.tv .bn-bateau').count() === 1, 'Télé, Bataille : les tirs et l\'épave, aucun bateau encore à flot'); await tout('Bataille');
  await t.load(PER, 'default', { dice: 5, jokers: true }, 6); await poser(t, '__tv'); await t.act('A', { type: 'bid', q: 12, f: 3 }); await W(600);
  check(await t.page.locator('.tv .prd-dos').count() === 30 && await t.page.locator('.tv .prd-table .prd-de').count() === 0 && /À Bob/.test(await t.txt()), 'Télé, Perudo : les dés restent face cachée'); await tout('Perudo');
  await t.act('B', { type: 'call' }); await W(5500); check(/Bluff/.test(await t.txt()) && /Alice perd un dé/.test(await t.txt()) && await t.page.locator('.tv .prd-table .prd-de').count() === 30, 'Télé, Perudo : le verdict'); await tout('Perudo, le compte');
  check(!t.errors.length && !(await t.state()).log.length, 'Télé : aucune erreur', [t.errors, (await t.state()).log]); await t.browser.close();
}

async function local() {
  const { browser, page, errors } = await open('#/bataille', { deviceScaleFactor: 1, viewport: { width: 320, height: 568 } });
  await page.waitForFunction(() => { const b = document.querySelector('.ap-pied .btn'); return b && !b.disabled; }); await page.locator('.ap-pied .btn').first().click(); await W(900);
  const ok = async (nom) => { const d = lire(await page.evaluate(defauts, ['.jn', CORAIL])), o = await tient(page); check(!d.length && o[0] <= 1 && o[1] <= 0, `Contre le téléphone, ${nom} : tout se lit et tient à 320 px`, [d, o]); };
  await ok('placement'); await page.getByRole('button', { name: 'Mélanger' }).click(); await page.getByRole('button', { name: 'Prêt !' }).click(); await W(300); await ok('bataille');
  const tir = page.locator('.bn-mer.tir .bn-cell:not([disabled])'); let n = 0; while (await tir.count() && n < 60) { await tir.nth((n * 7) % await tir.count()).click(); n++; await W(450); } await W(1600);
  check(n > 0 && await page.locator('.bn-mer:first-child .bn-cell:is(.miss, .hit, .sunk)').count() > 0, 'Contre le téléphone : il tire à son tour');
  const e = errors.filter((x) => !/WebSocket/.test(String(x))); check(!e.length, 'Contre le téléphone : aucune erreur', e); await browser.close();
}

run(async () => { await Promise.all([bataille(), perudo(), tele(), local()]); });
