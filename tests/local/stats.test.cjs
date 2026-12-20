// « Mes statistiques » (Réglages, plan jeux .io lot 2.6) : la ligne dans les Réglages, la fenêtre (un bloc par jeu, « Pas encore de
// partie », chiffres et barres des causes de mort), « Effacer », retour aux Réglages, Échap, 320 px sans défilement de côté.
const { open, shot } = require('../lib/pw-helper.cjs');
const { check, wait: W, run } = require('../lib/check.cjs');

run(async () => {
  const { browser, page, errors } = await open('');
  await W(600);
  const ouvrir = async () => {
    await page.locator('.icon-btn[aria-label="Réglages"]').click(); await W(300);
    await page.locator('.modal .btn', { hasText: 'Mes statistiques' }).click(); await W(500);
  };

  // ---- Rien de joué : trois blocs « Pas encore de partie » ----
  await ouvrir();
  check(await page.locator('.modal h2').innerText().then((t) => /Mes statistiques/.test(t)), 'la ligne des Réglages ouvre la fenêtre « Mes statistiques »');
  check(await page.locator('.stats-jeu').count() === 3 && await page.locator('.stats-vide').count() === 3, 'trois blocs (un par jeu), chacun « Pas encore de partie »');
  const noms = await page.locator('.stats-jeu h3').allInnerTexts();
  check(/Slither\.io/.test(noms[0]) && /Paper\.io/.test(noms[1]) && /Diep\.io/.test(noms[2]), 'les trois jeux sont nommés comme dans le catalogue', noms);
  check(/jamais envoyées/.test(await page.locator('.modal').innerText()), 'la fenêtre dit que les chiffres restent dans le téléphone');
  await shot(page, 'stats-vide');
  await page.keyboard.press('Escape'); await W(400);
  check(await page.locator('.modal h2', { hasText: 'Réglages' }).count() === 1, 'Échap referme les statistiques et on retrouve les Réglages');
  await page.locator('.modal .btn', { hasText: 'Fermer' }).click(); await W(300);

  // ---- Des parties jouées ----
  await page.evaluate(async () => {
    const S = await import('/js/stats-io.js');
    S.noterMort('slither', { cle: 'a:1', cause: 'tete', vie: 40, mesure: 120 });
    S.noterMort('slither', { cle: 'a:2', cause: 'tete', vie: 80, mesure: 260 });
    S.noterMort('slither', { cle: 'a:3', cause: 'boost', vie: 120, mesure: 340 });
    S.noterMort('slither', { cle: 'a:4', cause: 'corps', vie: 60, mesure: 100 });
    S.noterPartie('slither', { cle: 'a', place: 1, mesure: 1230 });
    S.noterPartie('slither', { cle: 'b', place: 2, mesure: 500 });
    S.noterMort('conquete', { cle: 'c:1', cause: 'coupe', vie: 25, mesure: 8.4 });
    S.noterPartie('diep', { cle: 'd', place: 1, mesure: 31, mode: 'ffa' });
    S.noterPartie('diep', { cle: 'e', place: 3, mesure: 20, mode: 'domination' });
    S.noterMort('diep', { cle: 'd:1', cause: 'char', vie: 95, mesure: 18 });
  });
  await ouvrir();
  const sl = page.locator('.stats-jeu[data-jeu="slither"]');
  const txtSl = await sl.innerText();
  check(await sl.locator('.stats-vide').count() === 0 && /Parties terminées\s*2/.test(txtSl) && /Victoires\s*1/.test(txtSl) && /Vies terminées\s*4/.test(txtSl), 'Slither.io : parties, victoires et vies terminées', txtSl);
  check(/Durée de vie moyenne\s*1 min 15 s/.test(txtSl) && /Plus longue vie\s*2 min 00 s/.test(txtSl), 'Slither.io : durée de vie moyenne et plus longue', txtSl);
  check(/Taille moyenne\s*205 cm/.test(txtSl) || /Taille moyenne\s*2,05 m/.test(txtSl), 'Slither.io : taille moyenne (205 cm = 2,05 m)', txtSl);
  check(/Record\s*12,3 m/.test(txtSl), 'Slither.io : record de taille', txtSl);
  const causes = await sl.locator('.stats-cause').evaluateAll((els) => els.map((e) => [e.dataset.cause, e.innerText.replace(/\s+/g, ' ')]));
  check(causes.length === 3 && causes[0][0] === 'tete' && /50 %/.test(causes[0][1]) && /Avalé en tête-à-tête/.test(causes[0][1]) && causes.map((c) => c[0]).join() === 'tete,boost,corps', 'causes triées de la plus fréquente, avec leur part (2 sur 4 = 50 %)', causes);
  const largeurs = await sl.locator('.stats-barre i').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  check(largeurs.length === 3 && largeurs[0] > largeurs[1] && largeurs[1] >= largeurs[2], 'les barres suivent les parts', largeurs);
  const cq = await page.locator('.stats-jeu[data-jeu="conquete"]').innerText();
  check(/Terrain moyen au plus haut\s*8,4 %/.test(cq) && /Traînée coupée\s*100 %/.test(cq.replace(/\n/g, ' ')), 'Paper.io : terrain moyen et cause', cq);
  const dp = await page.locator('.stats-jeu[data-jeu="diep"]').innerText();
  check(/Modes joués\s*FFA ×1 · Domination ×1/.test(dp) && /Niveau moyen avant d'être détruit\s*Niv\. 18/.test(dp) && /Détruit par un char/.test(dp), 'Diep.io : modes joués, niveau moyen et cause', dp);
  check(await page.evaluate(() => { const m = document.querySelector('.modal'); return m.scrollWidth <= m.clientWidth + 1; }), 'pas de défilement de côté (390 px)');
  await shot(page, 'stats-pleine');

  // ---- Effacer (avec confirmation) ----
  await page.locator('.stats-effacer').click(); await W(300);
  await page.locator('.modal .btn', { hasText: 'Garder' }).click(); await W(300);
  check(await page.locator('.stats-vide').count() === 0, '« Garder » : rien n\'est effacé');
  await page.locator('.stats-effacer').click(); await W(300);
  await page.locator('.modal .btn', { hasText: 'Effacer' }).last().click(); await W(300);
  check(await page.locator('.stats-vide').count() === 3 && await page.evaluate(() => ['slither', 'conquete', 'diep'].every((j) => { const v = localStorage.getItem('ambiance:stats:' + j); return !v || v === 'null'; })),
    '« Effacer » : les trois jeux repassent à « Pas encore de partie » et le stockage est vidé');

  // ---- 320 px ----
  await page.setViewportSize({ width: 320, height: 640 }); await W(300);
  await page.evaluate(async () => { const S = await import('/js/stats-io.js'); S.noterMort('diep', { cle: 'z:1', cause: 'polygone', vie: 75, mesure: 12 }); S.noterPartie('diep', { cle: 'z', place: 1, mesure: 30, mode: 'mothership' }); });
  await page.keyboard.press('Escape'); await W(300);
  await page.locator('.modal .btn', { hasText: 'Fermer' }).click().catch(() => {}); await W(200);
  await page.locator('.icon-btn[aria-label="Réglages"]').click(); await W(300);
  await page.locator('.modal .btn', { hasText: 'Mes statistiques' }).click(); await W(500);
  check(await page.evaluate(() => { const m = document.querySelector('.modal'); return m.scrollWidth <= m.clientWidth + 1; }), '320 px : pas de défilement de côté');
  await shot(page, 'stats-320');
  check(!errors.length, 'aucune erreur JS', errors);
  await browser.close();
});
