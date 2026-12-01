// Pétarade (TV Mode seulement, js/online/petarade.js + js/petarade-core.js + js/petarade-art.js) :
// 1. la physique (pets, rotation, réservoir, haricots, rochers, coincé, les 3 niveaux faisables avec 2 à 8 hippos) ;
// 2. une vraie partie sur l'écran télé simulé (tests/lib/tv-sim.cjs) : compte à rebours (radeau attaché),
//    pets et visée, arrivée (étoiles, moteur du radeau), niveau trop lent, podium ;
// 3. la manette des téléphones (tests/lib/mp.cjs) : le pet part dès l'appui, pet tenu, joystick, clavier, jauge.
// Avec SHOTS=1 : captures dans tests/out/.
const { tvSim } = require('../lib/tv-sim.cjs');
const { mp } = require('../lib/mp.cjs');
const { check, run } = require('../lib/check.cjs');

const W = (ms) => new Promise((r) => setTimeout(r, ms));

run(async () => {
  const t = await tvSim();

  // ---------- 1. Physique ----------
  const core = await t.get(async () => {
    const C = await import('/js/petarade-core.js');
    const out = {};
    const run = (w, sec, fn) => { for (let k = 0; k < sec * 60; k++) { if (fn) fn(w); C.step(w, 1 / 60); } };
    // Deux hippos (l'un derrière l'autre dans l'axe) pètent vers l'avant : le radeau avance tout droit.
    let w = C.makeWorld(0, 2);
    const x0 = w.r.x, y0 = w.r.y;
    w.hip.forEach((h) => { h.press = 1; });
    run(w, 0.05);
    out.v1 = Math.round(w.r.vx); out.w1 = Math.abs(w.r.w);
    out.pn = w.hip.map((h) => h.pn).join(); out.gas = w.hip[0].gas;
    run(w, 1);
    out.dx = Math.round(w.r.x - x0); out.dy = Math.round(w.r.y - y0);
    // Un seul hippo, au bout du radeau, pète sur le côté : le radeau tourne.
    w = C.makeWorld(0, 2);
    w.hip[0].aim = 8; w.hip[0].aimT = 0;
    run(w, 0.4);
    out.la = Math.round(w.hip[0].la * 100) / 100;
    w.hip[0].press = 1;
    run(w, 0.05);
    out.spin = Math.round(w.r.w * 100) / 100;
    // Petits pets contre long pet : 5 petits pets donnent bien plus d'élan qu'un long pet avec le même gaz.
    w = C.makeWorld(0, 1);
    run(w, 1.2, (x) => { if (x.t - x.hip[0].lp > 0.2) x.hip[0].press = 1; });
    out.puffPush = Math.round(w.hip[0].push);
    const w2 = C.makeWorld(0, 1);
    run(w2, 2.5, (x) => { x.hip[0].hold = 1; x.hip[0].hat = x.t; });
    out.holdPush = Math.round(w2.hip[0].push); out.holdGas = w2.hip[0].gas;
    // Le réservoir se remplit tout seul.
    run(w, 3);
    out.regen = w.hip[0].gas;
    // Réservoir vide : « pfff », rien ne pousse.
    w.hip[0].gas = 0.01; const v0 = w.r.vx; w.hip[0].press = 1; const fz = w.hip[0].fz;
    run(w, 0.05);
    out.fizzle = w.hip[0].fz === fz + 1 && Math.abs(w.r.vx - v0) < 5;
    // Compte à rebours (radeau attaché) : on peut péter, le radeau ne bouge pas.
    w = C.makeWorld(1, 4);
    const r0 = JSON.stringify([w.r.x, w.r.y, w.r.a]);
    w.hip.forEach((h) => { h.press = 1; });
    for (let k = 0; k < 30; k++) C.step(w, 1 / 60, { frozen: true });
    out.frozen = JSON.stringify([w.r.x, w.r.y, w.r.a]) === r0 && w.hip.every((h) => h.pn === 1 && h.gas < 0.95);
    // Haricot : il remplit tous les réservoirs.
    w = C.makeWorld(0, 3);
    const g = C.levelGeo(0), b = g.beans[0];
    w.hip.forEach((h) => { h.gas = 0.1; });
    Object.assign(w.r, { x: b.x - 20, y: b.y });
    w.seg = C.locate(g, b.x, b.y, Math.floor(1100 / 140)).i;
    let ev = [];
    for (let k = 0; k < 5; k++) ev = ev.concat(C.step(w, 1 / 60));
    out.bean = ev.some((e) => e.k === 'bean' && e.i === 0) && w.beans[0] === 1 && w.hip.every((h) => h.gas > 0.99);
    // Rocher : le radeau rebondit.
    w = C.makeWorld(0, 2);
    const rk = g.rocks[0];
    const L = C.locate(g, rk.x, rk.y, 8);
    Object.assign(w.r, { x: rk.x - L.dx * 200, y: rk.y - L.dy * 200, a: Math.atan2(L.dy, L.dx), vx: L.dx * 300, vy: L.dy * 300, w: 0 });
    w.seg = L.i;
    const bn = w.bn;
    run(w, 1);
    out.rock = w.bn > bn && Math.hypot(w.r.x - rk.x, w.r.y - rk.y) > rk.r + 60;
    // Coincé trop longtemps : décoincé un peu plus loin.
    w = C.makeWorld(0, 2);
    const s0 = w.s;
    ev = [];
    for (let k = 0; k < 12 * 60; k++) { w.best = 1e9; ev = ev.concat(C.step(w, 1 / 60)); }
    out.rescue = ev.filter((e) => e.k === 'rescue').length >= 1 && w.rescue >= 1 && w.s > s0 + 100;
    // Les 3 niveaux sont faisables (pilote automatique simple : tous visent le point devant, petits pets).
    const bot = (x) => {
      const gg = C.levelGeo(x.li), r = x.r;
      let best = 0, bv = -1e9;
      for (const o of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]) {
        const p = gg.at(Math.min(gg.len, x.s + 450), o); let clear = 1e9;
        const mg = r.H / 2 + 30;
        const obs = [...gg.rocks.map((k) => [k.x, k.y, k.r + mg]), ...gg.whirls.map((k) => [k.x, k.y, k.r * 0.8 + mg - 30])];
        for (const lg of gg.logs) { const a = C.logAngle(lg, x.t + 0.8); for (const d of [-0.4, 0, 0.4]) obs.push([lg.x + Math.cos(a) * lg.len * d, lg.y + Math.sin(a) * lg.len * d, 30 + mg]); }
        for (const [ox, oy, rr] of obs) for (let f = 0.15; f <= 1; f += 0.15) clear = Math.min(clear, Math.hypot(r.x + (p.x - r.x) * f - ox, r.y + (p.y - r.y) * f - oy) - rr);
        const v = Math.min(clear, 0) - Math.abs(o) * 30;
        if (v > bv) { bv = v; best = o; }
      }
      const p = gg.at(Math.min(gg.len, x.s + 450), best), ang = Math.atan2(p.y - r.y, p.x - r.x);
      let err = ang - r.a; err = Math.atan2(Math.sin(2 * err), Math.cos(2 * err)) / 2;
      const c = Math.cos(r.a), sn = Math.sin(r.a);
      x.hip.forEach((h, i) => {
        const rx = h.sx * c - h.sy * sn, ry = h.sx * sn + h.sy * c, lev = Math.hypot(rx, ry) || 1;
        let bA = ang, bvv = -1e9;
        for (let k = -5; k <= 5; k++) { const a = ang + k * 0.196, fx = Math.cos(a), fy = Math.sin(a); const tq = (rx * fy - ry * fx) / lev; const v = fx * Math.cos(ang) + fy * Math.sin(ang) + 2.2 * err * tq - 0.4 * r.w * tq; if (v > bvv) { bvv = v; bA = a; } }
        h.aim = C.aimIndex(bA); h.aimT = x.t;
        if (h.gas >= C.GAS_PUFF && !h.press && x.t - h.lp > C.PUFF_GAP + i * 0.02) h.press = 1;
      });
    };
    out.levels = [];
    for (const li of [0, 1, 2]) for (const n of [2, 5, 8]) {
      const x = C.makeWorld(li, n);
      while (x.t < 200 && !x.done) { bot(x); C.step(x, 1 / 60); }
      out.levels.push({ li, n, t: Math.round(x.t), done: x.done, par: C.LEVELS[li].par[0], limit: C.LEVELS[li].limit });
    }
    out.aim = [C.aimIndex(0), C.aimIndex(Math.PI / 2), C.aimIndex(-Math.PI / 2), C.aimIndex(Math.PI)].join();
    out.stars = [C.starsFor(0, 30), C.starsFor(0, 70), C.starsFor(0, 120), C.starsFor(0, 30, false)].join();
    return out;
  });
  check(core.pn === '1,1' && core.v1 > 30 && core.w1 < 0.01 && core.gas < 0.85, 'deux pets vers l\'avant : le radeau part tout droit (pas de rotation), le réservoir baisse', core);
  check(core.dx > 50 && Math.abs(core.dy) < 10, `le radeau avance (${core.dx} px en 1 s)`, core);
  check(Math.abs(core.la - 1.57) < 0.05 && core.spin < -0.1, 'l\'hippo se tourne vers sa visée ; un pet sur le côté fait tourner le radeau', core);
  check(core.puffPush > core.holdPush * 2.5 && core.holdGas < 0.05, `petits pets (${core.puffPush}) bien plus efficaces qu'un long pet (${core.holdPush}) avec le même gaz`, core);
  check(core.regen > 0.99 && core.fizzle, 'le réservoir se remplit tout seul ; vide, le pet fait « pfff » sans pousser', core);
  check(core.frozen, 'compte à rebours : les hippos pètent (et vident leur réservoir), le radeau attaché ne bouge pas');
  check(core.bean && core.rock && core.rescue, 'haricot = réservoirs pleins ; rocher = rebond ; radeau coincé = décoincé plus loin', core);
  for (const l of core.levels) check(l.done && l.t < l.limit, `niveau ${l.li + 1} avec ${l.n} hippos : arrivée en ${l.t} s (limite ${l.limit} s)`, l);
  check(core.aim === '0,8,24,16' && core.stars === '3,2,1,0', 'directions de la manette et étoiles', core);

  // ---------- 2. Une partie sur l'écran télé ----------
  await t.load('/js/online/petarade.js', 'petaradeOnline', { levels: 'tout' }, 4);
  const S = (fn, arg) => t.get(fn, arg);
  const see = async (step, re) => {
    const txt = await t.txt();
    check(re.test(txt), `télé (${step}) : ${re}`, txt.slice(0, 220));
    check(await t.fits(), `télé (${step}) : tout tient dans l'écran`);
    await t.shot('petarade-' + step.replace(/\W+/g, '-'));
  };
  await W(500);
  await see('compte à rebours', /Niveau 1 \/ 3 · La balade/);
  const r0 = await S(() => { const w = window.__tv.s.world; return [w.r.x, w.r.y].join(); });
  for (const p of ['A', 'B', 'C', 'D']) await t.act(p, { type: 'f', on: 1 });
  await W(300);
  for (const p of ['A', 'B', 'C', 'D']) await t.act(p, { type: 'f', on: 0 });
  const ready = await S(() => { const T = window.__tv, w = T.s.world; return { pos: [w.r.x, w.r.y].join(), pn: w.hip.map((h) => h.pn).join(), phase: T.s.phase }; });
  check(ready.phase === 'ready' && ready.pos === r0 && ready.pn === '1,1,1,1', 'compte à rebours : les 4 hippos pètent, le radeau attaché ne bouge pas', ready);
  const painted = await S(() => {
    const cv = document.querySelector('.pt-cv');
    const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
    let water = 0, wood = 0;
    for (let i = 0; i < d.length; i += 32) { if (d[i + 2] > 180 && d[i] < 120) water++; if (d[i] > 150 && d[i + 1] > 90 && d[i + 1] < 150 && d[i + 2] < 100) wood++; }
    return { w: cv.width, water, wood };
  });
  check(painted.w > 600 && painted.water > 2000 && painted.wood > 50, 'la rivière et le radeau sont dessinés', painted);
  for (let k = 0; k < 40 && (await t.state()).phase !== 'play'; k++) await W(150);
  await see('c-est-parti', /C'est parti/);
  check((await S(() => window.__tv.s.world.hip.every((h) => h.gas === 1))), 'au départ, tous les réservoirs sont pleins');

  // Alice pète : le radeau avance. Bob vise vers le bas : son hippo se tourne.
  const vx0 = await S(() => window.__tv.s.world.r.vx);
  await t.act('A', { type: 'f', on: 1, d: 0 });
  await W(120);
  await t.act('A', { type: 'f', on: 0 });
  await t.act('B', { type: 'aim', d: 8 });
  await W(500);
  const p1 = await S(() => { const w = window.__tv.s.world; return { vx: w.r.vx, pn: w.hip[0].pn, la: w.hip[1].la + w.r.a, hold: w.hip[0].hold }; });
  check(p1.pn === 2 && p1.vx > vx0 + 10 && !p1.hold, 'Alice appuie : son hippo pète, le radeau accélère', [vx0, p1]);
  check(Math.abs(p1.la - Math.PI / 2) < 0.15, 'Bob vise vers le bas : son hippo se tourne', p1);
  // Pet tenu sans nouvelles du téléphone : il s'arrête tout seul.
  await t.act('C', { type: 'f', on: 1 });
  await W(400);
  const h1 = await S(() => window.__tv.s.world.hip[2].hold);
  await W(1300);
  const h2 = await S(() => window.__tv.s.world.hip[2].hold);
  check(h1 === 1 && h2 === 0, 'pet tenu : il dure tant que le téléphone le redit, puis s\'arrête tout seul', [h1, h2]);
  await see('en route', /Niveau 1 \/ 3.*avant/);

  // Arrivée rapide : 3 étoiles pour chacun, +2 pour le moteur du radeau (Chloé : son long pet a poussé plus que le petit pet d'Alice).
  await S(() => {
    const T = window.__tv, w = T.s.world;
    import('/js/petarade-core.js').then((C) => {
      const g = C.levelGeo(w.li), p = g.at(g.finish - 120, 0);
      Object.assign(w.r, { x: p.x, y: p.y, a: Math.atan2(p.dy, p.dx), vx: p.dx * 250, vy: p.dy * 250, w: 0 });
      w.seg = C.locate(g, p.x, p.y, g.pts.length - 12).i;
    });
  });
  for (let k = 0; k < 30 && (await t.state()).phase !== 'done'; k++) await W(100);
  const d1 = await S(() => { const T = window.__tv; return { res: T.s.res, scores: T.room.players.map((p) => p.score).join() }; });
  check(d1.res && d1.res.finished && d1.res.stars === 3 && d1.res.engine === 'C' && d1.scores === '3,3,5,3', 'arrivée : 3 étoiles (+3 chacun), Chloé moteur du radeau (+2)', d1);
  await W(400);
  await see('arrivée', /Arrivée en 0:\d\d !.*Moteur du radeau : Chloé/);
  check(await t.page.locator('.pt-st.on').count() === 3, 'télé : 3 étoiles allumées');

  // Niveau 2 : trop lent → 0 étoile.
  for (let k = 0; k < 90 && (await S(() => window.__tv.s.k)) < 1; k++) await W(100);
  await W(300);
  await see('niveau 2', /Niveau 2 \/ 3 · Les rapides/);
  for (let k = 0; k < 40 && (await t.state()).phase !== 'play'; k++) await W(150);
  await S(() => { const T = window.__tv; T.s.t0 = T.s.world.t - 219.5; });
  for (let k = 0; k < 30 && (await t.state()).phase !== 'done'; k++) await W(100);
  await W(300);
  const d2 = await S(() => { const T = window.__tv; return { res: T.s.res, scores: T.room.players.map((p) => p.score).join() }; });
  check(d2.res && !d2.res.finished && d2.res.stars === 0 && d2.scores === d1.scores, 'niveau trop lent : « Trop tard », 0 étoile', d2);
  await see('trop tard', /Trop tard/);

  // Niveau 3, puis fin : podium.
  for (let k = 0; k < 90 && (await S(() => window.__tv.s.k)) < 2; k++) await W(100);
  for (let k = 0; k < 40 && (await t.state()).phase !== 'play'; k++) await W(150);
  check(/Les tourbillons/.test(await t.txt()), 'niveau 3 : Les tourbillons');
  await S(() => { const T = window.__tv; T.s.t0 = T.s.world.t - 300; });
  for (let k = 0; k < 120 && (await t.state()).phase !== 'end'; k++) await W(100);
  await W(500);
  await see('podium', /Fin de la partie/);
  const { log } = await t.state();
  check(!log.length, 'aucune erreur du jeu (télé)', log);
  check(!t.errors.length, 'aucune erreur JS (télé)', t.errors);
  await t.browser.close();

  // ---------- 3. La manette des téléphones ----------
  const m = await mp('/js/online/petarade.js', 'petaradeOnline', { levels: '0' }, 3);
  const M = (fn, arg) => m.get(fn, arg);
  await m.page.waitForTimeout(400);
  check(/Niveau 1 \/ 1 · La balade/.test(await m.txt('A')) && /Tu es l'hippo rouge/.test(await m.txt('A')) && /Tu es l'hippo bleu/.test(await m.txt('B')), 'téléphone : niveau et couleur de son hippo');
  check(/essaie ton bouton/.test(await m.txt('C')), 'téléphone : « essaie ton bouton » pendant le compte à rebours');
  // Le pet part dès que le doigt touche le bouton (sans attendre le relâcher).
  const btn = m.at('B').locator('.pt-fart');
  await btn.dispatchEvent('pointerdown', { pointerId: 7 });
  const down = await M(() => { const h = window.__h.s.world.hip[1]; return { hold: h.hold, press: h.press, pn: h.pn }; });
  check(down.hold === 1 && (down.press === 1 || down.pn === 1), 'bouton : l\'appui part tout de suite vers la télé (pet + pet tenu)', down);
  check(await m.at('B').locator('.pt-fart.down').count() === 1 && await m.at('B').locator('.pt-me-cv.puff').count() === 1, 'bouton : il s\'enfonce et l\'hippo du téléphone sursaute tout de suite');
  await W(450);
  const gas = await m.page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#v-B .pt-gas')).getPropertyValue('--gas')));
  check(gas < 0.85, 'jauge de gaz : elle baisse tout de suite sur le téléphone', gas);
  check(await M(() => window.__h.s.world.hip[1].hold) === 1, 'pet tenu : le téléphone le redit (il ne s\'arrête pas)');
  await btn.dispatchEvent('pointerup', { pointerId: 7 });
  check(await M(() => window.__h.s.world.hip[1].hold) === 0, 'bouton lâché : le pet s\'arrête');
  for (let k = 0; k < 40 && (await m.state()).phase !== 'play'; k++) await W(150);
  check(/Vise avec le joystick/.test(await m.txt('A')), 'téléphone : « Vise avec le joystick, pète avec le bouton »');
  // Joystick : on glisse le doigt (souris) depuis le centre de la zone.
  const box = await m.at('A').locator('.pt-stick').boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await m.page.mouse.move(cx, cy); await m.page.mouse.down();
  await m.page.mouse.move(cx + 60, cy + 2, { steps: 4 }); await W(120);
  const a1 = await M(() => window.__h.s.world.hip[0].aim);
  await m.page.mouse.move(cx + 2, cy + 60, { steps: 4 }); await W(120);
  const a2 = await M(() => window.__h.s.world.hip[0].aim);
  await m.page.mouse.move(cx - 50, cy - 50, { steps: 4 }); await W(120);
  const a3 = await M(() => window.__h.s.world.hip[0].aim);
  await m.page.mouse.up(); await W(120);
  const a4 = await M(() => window.__h.s.world.hip[0].aim);
  check(a1 === 0 && a2 === 8 && a3 === 20 && a4 === -1, 'joystick : droite, bas, haut-gauche, puis lâché', [a1, a2, a3, a4]);
  // Clavier : flèche haut = viser vers le haut, Espace = péter.
  await m.page.keyboard.down('ArrowUp'); await W(120);
  const k1 = await M(() => window.__h.s.world.hip.map((h) => h.aim).join());
  await m.page.keyboard.up('ArrowUp');
  const pn0 = await M(() => window.__h.s.world.hip.map((h) => h.pn));
  await m.page.keyboard.down(' '); await W(200);
  const sp = await M(() => window.__h.s.world.hip.map((h) => h.hold).join());
  await m.page.keyboard.up(' '); await W(100);
  const pn1 = await M(() => window.__h.s.world.hip.map((h) => h.pn));
  check(/24/.test(k1) && /1/.test(sp) && pn1.some((x, i) => x > pn0[i]), 'clavier : flèche haut (vise), Espace (pète)', { k1, sp, pn0, pn1 });
  // Arrivée : résultat sur les téléphones, puis fin.
  await M(() => {
    const T = window.__h, w = T.s.world;
    return import('/js/petarade-core.js').then((C) => {
      const g = C.levelGeo(w.li), p = g.at(g.finish - 100, 0);
      Object.assign(w.r, { x: p.x, y: p.y, a: Math.atan2(p.dy, p.dx), vx: p.dx * 250, vy: p.dy * 250, w: 0 });
      w.seg = C.locate(g, p.x, p.y, g.pts.length - 12).i;
    });
  });
  for (let k = 0; k < 30 && (await m.state()).phase !== 'done'; k++) await W(100);
  await W(200);
  check(/Arrivée en 0:\d\d !/.test(await m.txt('C')) && !(await m.at('C').locator('.pt-ctrl:not(.hidden)').count()), 'arrivée : résultat sur les téléphones, plus de manette', await m.txt('C'));
  for (let k = 0; k < 90 && (await m.state()).phase !== 'end'; k++) await W(100);
  await W(300);
  check(/Fin de la partie/.test(await m.txt('A')) && /HOSTBAR/.test(await m.txt('A')), 'fin : classement et boutons du chef');
  const st = await m.state();
  check(!st.log.length, 'aucune erreur du jeu (téléphones)', st.log);
  check(!m.errors.length, 'aucune erreur JS (téléphones)', m.errors);
  await m.browser.close();
});
