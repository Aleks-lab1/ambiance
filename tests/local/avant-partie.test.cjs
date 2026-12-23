// Écran d'avant-partie (avantPartie de js/common.js) de tous les jeux et fenêtres : la feuille blanche. Pour chaque jeu : le nom,
// l'image, le bouton pour jouer en vue sans défiler, rien qui dépasse sur un petit écran, et tous les textes lisibles (contraste).
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

/** Textes peu lisibles (contraste sous 4,5) et éléments qui dépassent, dans l'élément `sel`. */
function defauts(sel) {
  const racine = document.querySelector(sel);
  if (!racine) return ['absent : ' + sel];
  const lire = (c) => { const m = c.match(/[\d.]+/g) || [0, 0, 0, 0]; return [+m[0], +m[1], +m[2], m[3] === undefined ? 1 : +m[3]]; };
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const poser = (d, f) => [0, 1, 2].map((i) => d[i] * d[3] + f[i] * (1 - d[3]));
  const res = [];
  for (const e of racine.querySelectorAll('*')) {
    const r = e.getBoundingClientRect();
    if (!r.width || !e.checkVisibility() || e.closest('.nv-vit, .theme-sw, .sw-mini, svg, .die')) continue;
    if (r.right > innerWidth + 1 || r.left < -1) res.push('dépasse : ' + (e.className || e.tagName));
    const txt = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim()).map((n) => n.textContent.trim()).join(' ');
    if (!txt) continue;
    const pile = [];
    let image = false;
    for (let p = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.backgroundImage !== 'none' && !p.matches('.ap-pied, .modal-actions, .ap')) image = true; pile.push(lire(s.backgroundColor)); if (p === racine) break; }
    if (image) continue;
    const fond = pile.reverse().reduce((f, c) => poser(c, f), [255, 255, 255]);
    const enc = poser(lire(getComputedStyle(e).color), fond);
    const [a, b] = [lum(fond), lum(enc)].sort((x, y) => y - x);
    const c = (a + 0.05) / (b + 0.05);
    if (c < 4.5) res.push(`peu lisible (${c.toFixed(1)}) : ${txt.slice(0, 40)}`);
  }
  return [...new Set(res)];
}

run(async () => {
  const { browser, page, errors } = await open('', { viewport: { width: 320, height: 568 }, reducedMotion: 'reduce' });
  const ids = await page.evaluate(async () => (await import('/js/games/index.js')).GAMES.map((g) => g.id));
  const MENUS = ['diep', 'slither']; // leur propre menu plein écran
  const rates = [];
  for (const id of ids.filter((i) => !MENUS.includes(i))) {
    await page.goto('http://app.test/#/' + id);
    await page.waitForFunction((i) => location.hash === '#/' + i && document.querySelector('.ap h1')?.textContent && document.title.startsWith(document.querySelector('.ap h1').textContent), id, { timeout: 8000 }).catch(() => rates.push(id + ' : pas de feuille'));
    await W(60);
    const d = await page.evaluate(defauts, '.ap-feuille');
    const e = await page.evaluate(() => {
      const b = document.querySelector('.ap-pied .btn'), r = b && b.getBoundingClientRect();
      return { h1: document.querySelectorAll('h1').length, info: document.querySelectorAll('.ap-nom .rules-info-btn').length, img: !!document.querySelector('.ap-tete .nv-vit img'),
        vu: !b || (r.top >= 0 && r.bottom <= innerHeight + 1), un: b ? 1 : document.querySelectorAll('.online-banner .btn, .ap-feuille .btn-primary').length, large: document.documentElement.scrollWidth <= innerWidth };
    });
    if (e.h1 !== 1 || e.info !== 1 || !e.img || !e.vu || !e.un || !e.large) d.push(JSON.stringify(e));
    if (d.length) rates.push(id + ' : ' + d.join(' ; '));
  }
  check(!rates.length, `les ${ids.length - 2} écrans d'avant-partie : nom, image, « Info », bouton pour jouer en vue, rien ne dépasse à 320 px, textes lisibles`, rates);

  // Changer un réglage ne refait pas la page : même feuille, même image, pas de retour en haut.
  await page.goto('http://app.test/#/bouteille'); await W(700);
  await page.evaluate(() => { document.querySelector('.ap').dataset.garde = '1'; });
  await page.locator('.ap-pied .btn').click(); await W(300); // aucun joueur : la fenêtre des prénoms
  check(await page.locator('.modal h2').innerText().then((t) => /Les joueurs/.test(t)) && await page.locator('.ap[data-garde="1"]').count() === 1, 'La bouteille : il manque des joueurs, la fenêtre s\'ouvre par-dessus la feuille');
  for (const n of ['Léa', 'Sam']) { await page.locator('.modal .input').fill(n); await page.keyboard.press('Enter'); }
  check(!(await page.evaluate(defauts, '.modal')).length, 'fenêtre des joueurs lisible', await page.evaluate(defauts, '.modal'));
  await page.locator('.modal .btn', { hasText: 'Terminé' }).click(); await W(400);
  check(await page.locator('.ap').count() === 0 && await page.locator('.bt-ring').count() === 1, 'la partie commence : la feuille laisse la place au jeu');
  await page.locator('.topbar [aria-label="Retour"]').click(); await W(300);
  check(await page.locator('.ap h1').count() === 1, 'retour du jeu : la feuille revient');

  // Fenêtres : les réglages en ligne de tous les jeux.
  const fen = [];
  const modes = await page.evaluate(async () => (await import('/js/online/games.js')).ONLINE_GAMES.filter((g) => g.settingsForm).map((g) => g.id));
  for (const id of modes) {
    await page.evaluate(async (i) => {
      const u = await import('/js/ui.js'), g = (await import('/js/online/games.js')).ONLINE_GAMES.find((x) => x.id === i);
      u.modal({ title: g.name, content: u.h('div', { class: 'col' }, g.settingsForm({ ...g.defaults }, () => {})), actions: [{ label: 'Fermer', value: 0 }, { label: '▶ Lancer', value: 1, primary: true }] });
    }, id);
    const d = await page.evaluate(defauts, '.modal');
    const vu = await page.evaluate(() => [...document.querySelectorAll('.modal-actions .btn')].every((b) => b.getBoundingClientRect().bottom <= innerHeight));
    if (d.length || !vu) fen.push(`${id} : ${d.join(' ; ')} ${vu ? '' : 'boutons hors écran'}`);
    await page.keyboard.press('Escape');
  }
  check(!fen.length, `réglages en ligne de ${modes.length} jeux : lisibles, rien ne dépasse, boutons toujours en vue`, fen);

  // Une question seule, puis beaucoup de choix (« Retirer qui ? ») : l'un sous l'autre.
  await page.evaluate(async () => { const u = await import('/js/ui.js'); u.modal({ title: 'Retirer qui ?', actions: Array.from({ length: 12 }, (_, i) => ({ label: 'Joueur ' + i, value: i })) }); });
  check(await page.evaluate(() => { const b = [...document.querySelectorAll('.modal-actions .btn')].map((x) => x.getBoundingClientRect()); return b.every((r, i) => r.width > 200 && (!i || r.top >= b[i - 1].bottom)); }), 'une fenêtre avec beaucoup de choix les range l\'un sous l\'autre');
  await page.keyboard.press('Escape');

  // Ordinateur : l'image à gauche, les réglages à droite ; rien à faire défiler pour un jeu simple.
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('http://app.test/#/undercover'); await page.goto('http://app.test/#/morpion'); await W(700);
  const pc = await page.evaluate(() => { const t = document.querySelector('.ap-tete').getBoundingClientRect(), f = document.querySelector('.ap-feuille').getBoundingClientRect(); return { cote: t.right <= f.left + 1 && t.height === innerHeight, bas: document.querySelector('.ap-pied .btn').getBoundingClientRect().bottom <= innerHeight }; });
  check(pc.cote && pc.bas, 'ordinateur : image à gauche sur toute la hauteur, réglages à droite, « Jouer » en vue', pc);
  await shot(page, 'avant-partie-pc');
  check(!errors.length, 'aucune erreur', errors);
  await browser.close();
});
