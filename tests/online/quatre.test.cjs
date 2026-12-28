// Wavelength et Timeline (js/cadran-vue.js), Chifoumi et Simon (js/mains-vue.js) au style de l'accueil : à 320 × 568, tout se lit et tient ;
// secrets gardés jusqu'à la révélation, éléments gardés d'une mise à jour à l'autre ; la télé ; un seul téléphone.
const { mp } = require('../lib/mp.cjs');
const { tvSim } = require('../lib/tv-sim.cjs');
const { open } = require('../lib/pw-helper.cjs');
const { defauts } = require('../lib/lisible.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

const MENTHE = [47, 212, 182], CORAIL = [255, 138, 115], SO = '/js/online/soiree.js', LI = '/js/online/live.js';
const act = (t, pid, a) => t.page.evaluate(([p, x]) => { const H = window.__h; const ok = H.G.action(H.room, H.s, p, x, H.api); if (ok) H.push(); return ok; }, [pid, a]);
const etat = (t, fn, k = '__h') => t.page.evaluate(([f, q]) => { const H = window[q]; new Function('H', f)(H); H.push(); }, [fn, k]);
const vue = (t, pid, k = '__h') => t.page.evaluate(([p, q]) => { const H = window[q]; return JSON.parse(JSON.stringify(H.G.view(H.room, H.s, p))); }, [pid, k]);
const tient = (page) => page.evaluate(() => [document.documentElement.scrollHeight - innerHeight, document.documentElement.scrollWidth - innerWidth]);
const lire = (d) => d.filter((x) => !/pt-|jn-tete|wl-j|dépasse : [IB]$/.test(x)); // (la tablée défile de côté ; les têtes sont posées sur le cadran)
const FRISE = 'H.s.items=[["Construction du château de Versailles (installation de la cour)",1682],["Titanic",1912],["Construction de la pyramide de Khéops",-2560],["La France championne du monde de football pour la 2e fois",2018]];H.s.sol=[2,0,1,3];H.s.gid="x";H.s.deadline=Date.now()+60000';
async function jeu(mod, ex, st = {}) {
  const t = await mp(mod, ex, st, 4);
  await t.page.setViewportSize({ width: 320, height: 568 });
  // Comme dans le salon : la barre du haut prend 62 px.
  await t.page.evaluate(() => { const wrap = document.querySelector('#app > div'); wrap.style.cssText = 'display:flex;flex-direction:column;flex:1;padding-top:62px'; for (const e of wrap.children) e.style.cssText = e.id === 'v-A' ? '' : 'position:absolute;left:-9999px;width:390px'; });
  await W(400);
  return { t, A: t.at('A'), B: t.at('B'), async lisible(nom) {
    const d = lire(await t.page.evaluate(defauts, ['#v-A .jn', MENTHE])); check(!d.length, `${nom} : tout se lit à 320 px`, d);
    const o = await tient(t.page); check(o[0] <= 1 && o[1] <= 0, `${nom} : rien à faire défiler`, o);
  }, async fin(nom) { check(!t.errors.length && !(await t.state()).log.length, `${nom} : aucune erreur`, [t.errors, (await t.state()).log]); await t.browser.close(); } };
}
/** Tourner l'aiguille au doigt, vers un point du cadran (fractions de sa largeur et de sa hauteur). */
async function tourner(page, boite, x, y) {
  const b = await boite.boundingBox();
  await page.mouse.move(b.x + b.width / 2, b.y + 24); await page.mouse.down(); await page.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 5 }); await page.mouse.up(); await W(150);
}

async function wavelength() {
  const { t, A, B, lisible, fin } = await jeu(SO, 'curseurOnline', { rounds: 2 });
  await etat(t, 'H.s.giver="A";H.s.target=70;H.s.pair=["Facile à apprendre","Animal de compagnie parfait"]'); await W(900);
  await lisible('Wavelength, trouver un indice');
  check(await A.locator('.wl').evaluate((e) => e.classList.contains('ouvert')) && !(await B.locator('.wl').evaluate((e) => e.classList.contains('ouvert'))) && (await vue(t, 'B')).target == null, 'Wavelength : la cible est vue seulement par celui qui donne l\'indice');
  await etat(t, 'H.s.giver="B"'); await act(t, 'B', { type: 'clue', v: 'Un poisson rouge' }); await W(900); await lisible('Wavelength, tourner l\'aiguille');
  const range = A.locator('.wl-range'); await range.evaluate((e) => { e.dataset.garde = '1'; });
  await tourner(t.page, A.locator('.wl-boite'), 0.8, 0.4); const v1 = +(await range.inputValue());
  check(v1 > 62 && v1 < 90, 'Wavelength : l\'aiguille suit le doigt', v1);
  await act(t, 'C', { type: 'guess', v: 12 }); await W(150); check(+(await range.inputValue()) === v1 && await range.getAttribute('data-garde') === '1', 'Wavelength : un autre pose la sienne, la mienne ne bouge pas');
  check(!('12' in (await vue(t, 'A'))) && (await vue(t, 'A')).guesses == null && (await vue(t, 'A')).poses.join() === 'C', 'Wavelength : on voit qui a posé, pas où');
  await range.fill('68'); await A.getByRole('button', { name: 'Poser mon aiguille' }).click(); await W(200); await lisible('Wavelength, aiguille posée');
  await act(t, 'D', { type: 'guess', v: 60 }); await W(200); check(await A.locator('.wl-j').count() === 0 && await A.locator('.pt-gain:not(:empty)').count() === 0, 'Wavelength : le volet s\'ouvre d\'abord, sans les points'); await W(1700);
  check(await A.locator('.wl-j').count() === 3 && await A.locator('.wl-j.moi em').innerText() === '+4' && await B.locator('.wl.ouvert').count() === 1, 'Wavelength : puis chacun est posé sur son aiguille avec ses points'); await lisible('Wavelength, le résultat');
  await A.getByRole('button', { name: 'Tour suivant' }).click(); await W(300); check(await A.locator('.wl.ouvert').count() === 0 || (await t.get(() => window.__h.s.giver)) === 'A', 'Wavelength : le volet se referme au tour suivant'); await fin('Wavelength');
}

async function timeline() {
  const { t, A, lisible, fin } = await jeu(SO, 'ordreOnline', { rounds: 2 });
  await etat(t, FRISE); await W(400); await lisible('Timeline, classer');
  await A.locator('.sort-item').first().evaluate((e) => { e.dataset.garde = '1'; });
  await act(t, 'B', { type: 'order', o: [2, 0, 1, 3] }); await act(t, 'C', { type: 'order', o: [2, 1, 0, 3] }); await W(200);
  check(await A.locator('.sort-item[data-garde]').count() === 1 && await A.locator('.pt-j.fait').count() === 2 && (await vue(t, 'A')).answers == null, 'Timeline : on voit qui a fini, pas sa réponse');
  check((await t.get(() => window.__h.room.players.map((p) => p.score))).join() === '0,0,0,0', 'Timeline : les points attendent la révélation');
  await A.getByRole('button', { name: 'Valider' }).click(); await W(200); await lisible('Timeline, envoyé');
  await A.getByRole('button', { name: 'Révéler maintenant' }).click(); await W(2000);
  check((await t.get(() => window.__h.room.players.map((p) => p.score))).join() === '1,7,2,0' && /2560 av\. J\.-C\./.test(await A.locator('.sort-item').first().innerText()) && /sans-faute : Bob/.test(await A.locator('.pt-dit').innerText()), 'Timeline : les cartes vont à leur place, les dates et les points tombent'); await lisible('Timeline, la réponse');
  await fin('Timeline');
}

async function chifoumi() {
  const { t, A, lisible, fin } = await jeu(SO, 'chifoumiOnline', { rounds: 1 });
  await etat(t, 'H.s.deadline=Date.now()+40000'); await lisible('Chifoumi, choisir');
  await A.locator('.ch-choix').nth(1).click(); await W(150); await A.locator('.ch-choix').nth(0).click(); await act(t, 'B', { type: 'pick', c: 'ciseaux' }); await W(200);
  check(await t.get(() => window.__h.s.picks.A) === 'pierre' && await A.locator('.ch-choix[aria-pressed=true]').count() === 1 && await A.locator('.ch-j.pret').count() === 2 && !/ciseaux/.test(JSON.stringify(await vue(t, 'A'))), 'Chifoumi : on peut changer d\'avis ; on voit qui a choisi, jamais quoi');
  await A.locator('.ch-j').first().evaluate((e) => { e.dataset.garde = '1'; });
  await act(t, 'C', { type: 'pick', c: 'feuille' }); await act(t, 'D', { type: 'pick', c: 'pierre' }); await W(250);
  check(/Chi|Fou|Mi/.test(await A.locator('.pt-dit').innerText()) && await A.locator('.ch-j.montre').count() === 0, 'Chifoumi : « Chi… Fou… Mi ! » d\'abord'); await W(1300);
  check(await A.locator('.ch-j.montre').count() === 4 && /Tu bats Bob/.test(await A.locator('.pt-dit').innerText()) && await A.locator('.ch-j[data-garde]').count() === 1, 'Chifoumi : puis les mains, et ce que ça donne pour moi'); await lisible('Chifoumi, le résultat');
  await fin('Chifoumi');
}

async function simon() {
  const { t, A, lisible, fin } = await jeu(LI, 'sequenceOnline');
  await etat(t, 'H.s.seq=[0,1];H.s.deadline=Date.now()+60000;H.s.showEnd=0'); await W(600); await A.locator('.sm').evaluate((e) => { e.dataset.garde = '1'; });
  await etat(t, 'H.s.round=5;H.s.seq=[2,1,3];H.s.showEnd=0;H.s.deadline=Date.now()+60000'); for (let i = 0; i < 30 && await A.locator('.sm').getAttribute('data-etat') !== 'pret'; i++) await W(200);
  await lisible('Simon, à moi'); const pad = A.locator('.seq-pad');
  await pad.nth(2).dispatchEvent('pointerdown'); await pad.nth(1).dispatchEvent('pointerdown'); await W(100); check(await A.locator('.seq-count').innerText() === '2/3', 'Simon : le milieu compte les couleurs justes', await A.locator('.seq-count').innerText());
  await act(t, 'B', { type: 'answer', seq: [2, 1, 3] }); await act(t, 'D', { type: 'answer', seq: [2, 1, 3] }); await W(150); check(await A.locator('.pt-j.fait').count() === 2 && await A.locator('.seq-count').innerText() === '2/3', 'Simon : les autres ont fini, je continue où j\'en étais');
  await pad.nth(0).dispatchEvent('pointerdown'); await act(t, 'C', { type: 'answer', seq: [2, 1, 3] }); await W(500);
  check(/C'est fini pour toi/.test(await A.innerText()) && await A.locator('.sm[data-garde]').count() === 1 && await A.locator('.pt-j.sorti').count() === 1, 'Simon : une erreur, c\'est fini pour moi ; le disque est toujours le même'); await lisible('Simon, raté');
  await fin('Simon');
}

async function tele() {
  const t = await tvSim(); const tout = async (nom) => { const o = await t.fits(); check(o === true || (o && o.ok), `Télé, ${nom} : tout tient dans l'écran`, o); };
  await t.load(SO, 'curseurOnline', { rounds: 2 }, 6); await etat(t, 'H.s.giver="B";H.s.target=70', '__tv'); await t.act('B', { type: 'clue', v: 'Un poisson rouge' }); await W(400);
  check((await vue(t, '__tv', '__tv')).target == null && await t.page.locator('.tv .wl.ouvert').count() === 0 && /Un poisson rouge/.test(await t.txt()), 'Télé, Wavelength : l\'indice en grand, la cible cachée'); await tout('Wavelength');
  for (const [p, v] of [['A', 68], ['C', 72], ['D', 30], ['E', 85], ['F', 0]]) await t.act(p, { type: 'guess', v }); await W(2200); check(await t.page.locator('.tv .wl-j').count() === 5, 'Télé, Wavelength : cinq têtes sur le cadran'); await tout('Wavelength, le résultat');
  await t.load(SO, 'ordreOnline', { rounds: 2 }, 6); await etat(t, FRISE, '__tv'); await t.act('B', { type: 'order', o: [2, 0, 1, 3] }); await W(400);
  check(!/1912/.test(await t.txt()) && await t.page.locator('.tv .pt-j.fait').count() === 1, 'Télé, Timeline : pas de date avant la fin'); await tout('Timeline');
  await t.act('A', { type: 'next' }); await W(1500); check(/2560 av\. J\.-C\.[\s\S]*1682[\s\S]*1912[\s\S]*2018/.test((await t.page.locator('.tv .fr-carte').evaluateAll((l) => l.sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x).map((e) => e.innerText))).join(' ')), 'Télé, Timeline : la frise se remet dans l\'ordre'); await tout('Timeline, la réponse');
  await t.load(SO, 'chifoumiOnline', { rounds: 2 }, 6); await t.act('A', { type: 'pick', c: 'pierre' }); await W(300); check(await t.page.locator('.tv .ch-j.pret').count() === 1 && !/pierre/.test(JSON.stringify(await vue(t, '__tv', '__tv'))), 'Télé, Chifoumi : qui a choisi, pas quoi'); await tout('Chifoumi');
  await etat(t, 'H.s.deadline=0', '__tv'); await W(2000); check(await t.page.locator('.tv .ch-j.montre').count() === 6, 'Télé, Chifoumi : toutes les mains'); await tout('Chifoumi, le résultat');
  await t.load(LI, 'sequenceOnline', {}, 6); await W(600); check(await t.page.locator('.tv .seq-pad').count() === 4 && await t.page.locator('.tv .sus-j').count() === 6, 'Télé, Simon : le disque et tout le monde'); await tout('Simon');
  check(!t.errors.length && !(await t.state()).log.length, 'Télé : aucune erreur', [t.errors, (await t.state()).log]); await t.browser.close();
}

async function local() {
  const { browser, page, errors } = await open('#/curseur', { deviceScaleFactor: 1, viewport: { width: 320, height: 568 } });
  const ok = async (nom) => { const d = lire(await page.evaluate(defauts, ['.jn', CORAIL])), o = await tient(page); check(!d.length && o[0] <= 1 && o[1] <= 0, `Un seul téléphone, ${nom} : tout se lit et tient à 320 px`, [d, o]); };
  const go = async (id) => { await page.goto('http://app.test/#/' + id); await page.locator('.ap-pied .btn').first().click(); await W(500); }, B = (name) => page.getByRole('button', { name }).click();
  await go('curseur'); await B('Voir la cible'); await W(900); check(await page.locator('.wl.ouvert').count() === 1, 'Un seul téléphone, Wavelength : la cible se montre'); await ok('Wavelength');
  await B(/cacher/); await W(300); check(await page.locator('.wl.ouvert').count() === 0, 'Un seul téléphone, Wavelength : elle se cache'); await tourner(page, page.locator('.wl-boite'), 0.2, 0.4); check(+(await page.locator('.wl-range').inputValue()) < 40, 'Un seul téléphone, Wavelength : le groupe tourne l\'aiguille'); await B('Ouvrir le volet'); await W(1600); check(await page.locator('.wl-j').count() === 1, 'Un seul téléphone, Wavelength : les points'); await ok('Wavelength, le résultat');
  await go('ordre'); await ok('Timeline'); await B('Vérifier'); await W(1600); await ok('Timeline, les dates');
  await go('chifoumi'); await ok('Chifoumi'); await page.locator('.ch-choix').first().click(); await W(1500); check(await page.locator('.ch-j.montre').count() === 2, 'Un seul téléphone, Chifoumi : les deux mains'); await ok('Chifoumi, le résultat');
  await go('sequence'); await ok('Simon'); await B('Je suis prêt'); await W(400); await ok('Simon, compte à rebours');
  const e = errors.filter((x) => !/WebSocket/.test(String(x))); check(!e.length, 'Un seul téléphone : aucune erreur', e); await browser.close();
}

run(async () => { await Promise.all([wavelength(), timeline(), chifoumi(), simon(), tele(), local()]); });
