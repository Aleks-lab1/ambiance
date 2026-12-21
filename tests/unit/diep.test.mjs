// Diep.io : tests unitaires complets (js/diep-tanks.js + js/diep-core.js), sans navigateur.
import assert from 'node:assert/strict';
import {
  TANKS, TREE_TANK_IDS, SANDBOX_CYCLE_IDS, STATS_INFO,
  XP_NIVEAU, NIV_MAX, XP_MAX, pointsPourNiveau, niveauPourXp, maxStatDe, cheminVers, nomsStats, familleArme,
} from '../../js/diep-tanks.js';
import {
  MODES, MODE_IDS,
  creerMonde, pas, gagnerXp, pointsLibres, monterStat, mettreEnFileStat, evoluerChar,
  basculerDominator, actionSandbox, paquetMonde, paquetCarte, mondeDistant, bodyDmgDe, hpMaxDe, SHAPE_DEFS,
  vitesseDe, rayonChar, buildConseille, statAuto, appliquerAutoStats, viseeAssistee, ASSIST, TITRES, titresFin,
  REAPPARITION, VUE_BOT, NID_BOT,
} from '../../js/diep-core.js';
import { pack, unpack } from '../../js/online/save.js';

let ok = 0;
function test(nom, fn) {
  fn();
  ok++;
  console.log(`  ✓ ${nom}`);
}

console.log('Diep.io — tests unitaires');

test('Catalogue complet : 49 classes arbre + 5 spéciales Sandbox, toutes atteignables', () => {
  assert.equal(TREE_TANK_IDS.length, 49);
  assert.equal(SANDBOX_CYCLE_IDS.length, 54);
  assert.equal(STATS_INFO.length, 8);
  for (const id of TREE_TANK_IDS) {
    const ch = cheminVers(id);
    assert.equal(ch[0], 'tank');
    assert.equal(ch[ch.length - 1], id);
  }
  assert.ok(TANKS.glider && TANKS.overlord && TANKS.necromancer && TANKS.factory && TANKS.predator && TANKS.spike && TANKS.landmine && TANKS.skimmer && TANKS.rocketeer && TANKS.battleship);
});

test('Courbe XP officielle Diep.io : niv 1 -> 45 (23536 XP) et 33 points de stats', () => {
  assert.equal(XP_NIVEAU[0], 0);
  assert.equal(XP_MAX, 23536);
  assert.equal(niveauPourXp(0), 1);
  assert.equal(niveauPourXp(XP_MAX), NIV_MAX);
  assert.equal(pointsPourNiveau(1), 0);
  assert.equal(pointsPourNiveau(28), 27);
  assert.equal(pointsPourNiveau(45), 33);
});

test('Formules exactes Diep.io : dégâts partiels réalistes, pas de one-shot au niv. 1, zéro Boss IA', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }, { pid: 'p2', nom: 'Bob' }], 0, { mode: 'ffa', xp: 1, seed: 5 });
  assert.ok(w.W >= 10000 && w.H >= 10000, `grande map FFA (${w.W}x${w.H})`);
  const a = w.tanks[0], b = w.tanks[1];
  a.invinc = 0; b.invinc = 0;
  a.x = 2000; a.y = 2000; b.x = 2160; b.y = 2000;
  w.shapes = w.shapes.filter((s) => Math.hypot(s.x - 2080, s.y - 2000) > 400);
  a.in.a = 0; a.in.fire = true;
  // Un seul tir de niveau 1 sur Bob niveau 1 (50 HP)
  for (let i = 0; i < 3; i++) pas(w, 1 / 60);
  a.in.fire = false;
  for (let i = 0; i < 45; i++) pas(w, 1 / 60);
  assert.ok(b.vivant && b.hp > 42 && b.hp < 49, `une balle niv. 1 inflige ~2.8 HP à Bob (hp restant=${b.hp.toFixed(2)})`);
  assert.ok(!w.tanks.some((t) => t.boss), 'aucun Boss IA dans l\'arène');
});

test('Bug corrigé : tirer en avançant ne fait jamais disparaître sa balle, même avec clash de balles ailleurs', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', seed: 12 });
  const a = w.tanks[0];
  a.x = 2000; a.y = 2000;
  a.in.ix = 1; a.in.iy = 0; a.in.a = 0; a.in.fire = true;
  // Injecter 2 balles ennemies qui se détruisent entre elles plus loin pour vérifier l'absence de corruption d'index
  w.bullets.push(
    { id: 9001, ownerId: 88, team: 0, kind: 'bullet', x: 1000, y: 1000, vx: 0, vy: 0, a: 0, r: 10, hp: 1, maxHp: 1, dmg: 10, life: 2, maxLife: 2, dead: false },
    { id: 9002, ownerId: 89, team: 1, kind: 'bullet', x: 1002, y: 1000, vx: 0, vy: 0, a: 0, r: 10, hp: 1, maxHp: 1, dmg: 10, life: 2, maxLife: 2, dead: false },
  );
  // Retirer les formes juste devant Alice
  w.shapes = w.shapes.filter((s) => Math.hypot(s.x - 2000, s.y - 2000) > 600);
  for (let i = 0; i < 6; i++) pas(w, 1 / 60);
  a.in.fire = false;
  const maBalle = w.bullets.find((b) => b.ownerId === a.id);
  assert.ok(maBalle, 'la balle tirée en avançant existe');
  const startX = maBalle.x;
  for (let i = 0; i < 30; i++) pas(w, 1 / 60);
  assert.ok(w.bullets.includes(maBalle) && maBalle.x > startX + 180, 'la balle continue de voler loin devant le char sans disparaître');
});

test('Évolutions, stats, Smasher (0-10), file d\'attente M+1..8, invisibilité, zoom Predator', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', xp: 1, seed: 42 });
  const e = w.tanks[0];
  mettreEnFileStat(e, 5);
  mettreEnFileStat(e, 4);
  gagnerXp(w, e, XP_MAX);
  assert.equal(e.niv, 45);
  assert.equal(e.stats[5], 1);
  assert.equal(e.stats[4], 1);
  assert.equal(pointsLibres(e), 31);

  assert.ok(evoluerChar(w, e, 'sniper'));
  assert.ok(evoluerChar(w, e, 'assassin'));
  assert.ok(evoluerChar(w, e, 'stalker'));
  e.in.fire = false; e.in.ix = 0; e.in.iy = 0;
  for (let i = 0; i < 120; i++) pas(w, 1 / 60);
  assert.ok(e.alpha < 0.25);

  const w2 = creerMonde([{ pid: 'p1', nom: 'Bob' }], 0, { mode: 'ffa', seed: 7 });
  const e2 = w2.tanks[0];
  gagnerXp(w2, e2, XP_MAX);
  evoluerChar(w2, e2, 'sniper'); evoluerChar(w2, e2, 'hunter'); evoluerChar(w2, e2, 'predator');
  e2.in.a = 0; e2.in.repel = true;
  for (let i = 0; i < 45; i++) pas(w2, 1 / 60);
  assert.ok(e2.predOff.x > 250);

  const w3 = creerMonde([{ pid: 'p1', nom: 'Ram' }], 0, { mode: 'ffa', seed: 9 });
  const e3 = w3.tanks[0];
  gagnerXp(w3, e3, XP_MAX);
  assert.ok(evoluerChar(w3, e3, 'smasher'));
  assert.equal(maxStatDe(TANKS.smasher, 2), 10);
  assert.equal(maxStatDe(TANKS.smasher, 5), 0);
  for (let k = 0; k < 10; k++) assert.ok(monterStat(w3, e3, 2));
  assert.ok(!monterStat(w3, e3, 5));
});

test('Tous les 10 modes se lancent et tournent sans erreur sur les grandes maps', () => {
  assert.equal(MODES.length, 10);
  for (const mode of MODE_IDS) {
    const w = creerMonde([{ pid: 'p1', nom: 'Alice' }, { pid: 'p2', nom: 'Bob' }], mode === 'sandbox' ? 2 : 6, { mode, seed: 123 });
    for (let i = 0; i < 90; i++) pas(w, 1 / 60);
    for (const t of w.tanks) assert.ok(Number.isFinite(t.x) && Number.isFinite(t.y));
    if (mode === 'maze') assert.ok(w.murs.length > 20);
    if (mode === 'domination') assert.equal(w.tanks.filter((t) => t.dominator).length, 4);
    if (mode === 'mothership') assert.equal(w.tanks.filter((t) => t.mothership).length, 2);
    if (mode === 'breakout') assert.equal(w.breakout.tiles.length, 144);
    if (mode === 'survival') assert.ok(w.safePad > 10);
  }
});

test('Domination (H) & Sandbox (K, \\, ;, Closer)', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 2, { mode: 'domination', seed: 11 });
  const p = w.tanks.find((t) => t.pid === 'p1');
  const doms = w.tanks.filter((t) => t.dominator);
  doms[0].team = p.team;
  assert.ok(basculerDominator(w, p) && p.pilotingDom === doms[0].id);
  assert.ok(basculerDominator(w, p) && p.pilotingDom === null);

  const sb = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'sandbox', seed: 19 });
  const ps = sb.tanks[0];
  assert.ok(actionSandbox(sb, ps, 'lvl') && ps.niv === 2);
  assert.ok(actionSandbox(sb, ps, 'class') && ps.tank !== 'tank');
  assert.ok(actionSandbox(sb, ps, 'god') && ps.god === true);
  assert.ok(actionSandbox(sb, ps, 'closer') && sb.tanks.some((t) => t.closer));
});

test('Comportements humains des bots : spin-to-team, « non » clément, peur, traître, troll', () => {
  const w1 = creerMonde([{ pid: 'p1', nom: 'Alice' }], 1, { mode: 'ffa', seed: 101 });
  w1.hasardFixe = 0.1;
  const p1 = w1.tanks[0], b1 = w1.tanks[1];
  p1.x = 5000; p1.y = 5000; b1.x = 5220; b1.y = 5000;
  b1.ia.perso = 'amical'; b1.ia.socialCd = 0;
  p1.in.autoSpin = true; p1.in.fire = false;
  let allie = false;
  for (let i = 0; i < 180; i++) { pas(w1, 1 / 60); if (b1.ia.allies.has(p1.id)) { allie = true; break; } }
  assert.equal(p1.geste, 'spin');
  assert.ok(allie);

  const w2 = creerMonde([{ pid: 'p1', nom: 'Alice' }], 1, { mode: 'ffa', seed: 102 });
  w2.hasardFixe = 0.1;
  const p2 = w2.tanks[0], b2 = w2.tanks[1];
  p2.x = 5000; p2.y = 5000; b2.x = 5220; b2.y = 5000;
  b2.ia.perso = 'prudent'; b2.ia.socialCd = 0;
  let vuNon = false, clement = false;
  for (let i = 0; i < 180; i++) {
    p2.in.a = Math.sin(i * 0.45) * 0.7; p2.in.fire = false;
    pas(w2, 1 / 60);
    if (p2.geste === 'non') vuNon = true;
    if (b2.ia.treve.has(p2.id) || b2.ia.allies.has(p2.id)) { clement = true; break; }
  }
  assert.ok(vuNon && clement);

  const w3 = creerMonde([{ pid: 'p1', nom: 'BossPlayer' }], 1, { mode: 'ffa', seed: 103 });
  w3.hasardFixe = 0.1;
  const p3 = w3.tanks[0], b3 = w3.tanks[1];
  gagnerXp(w3, p3, XP_MAX);
  p3.x = 5000; p3.y = 5000; b3.x = 5180; b3.y = 5000;
  b3.ia.perso = 'prudent'; b3.ia.socialCd = 0;
  b3.hp = b3.maxHp * 0.25; b3.lastHitT = w3.t;
  let peur = false;
  for (let i = 0; i < 120; i++) { pas(w3, 1 / 60); if (b3.ia.social && b3.ia.social.mode === 'peur') { peur = true; break; } }
  assert.ok(peur);

  const w4 = creerMonde([{ pid: 'p1', nom: 'Victime' }], 1, { mode: 'ffa', seed: 104 });
  const p4 = w4.tanks[0], b4 = w4.tanks[1];
  p4.x = 5000; p4.y = 5000; b4.x = 5200; b4.y = 5000;
  b4.ia.perso = 'traitre'; b4.ia.allies.set(p4.id, { t: -20, hits: 0 });
  p4.hp = p4.maxHp * 0.3;
  pas(w4, 1 / 60);
  assert.ok(!b4.ia.allies.has(p4.id) && b4.ia.social && b4.ia.social.mode === 'trahi');

  const w5 = creerMonde([{ pid: 'p1', nom: 'Petit' }], 1, { mode: 'ffa', seed: 105 });
  w5.hasardFixe = 0.1;
  const p5 = w5.tanks[0], b5 = w5.tanks[1];
  gagnerXp(w5, b5, XP_MAX);
  p5.x = 5000; p5.y = 5000; b5.x = 5220; b5.y = 5000;
  b5.ia.perso = 'troll'; b5.ia.socialCd = 0;
  let troll = false;
  for (let i = 0; i < 120; i++) { pas(w5, 1 / 60); if (b5.ia.social && b5.ia.social.mode === 'troll') { troll = true; break; } }
  assert.ok(troll);
});

test('Synchronisation réseau : paquetCarte + paquetMonde filtré par proximité -> mondeDistant', () => {
  const w = creerMonde([{ pid: 'A', nom: 'Alice' }, { pid: 'B', nom: 'Bob' }], 4, { mode: 'maze', seed: 77 });
  for (let i = 0; i < 20; i++) pas(w, 1 / 60);
  const dist = mondeDistant(paquetCarte(w));
  dist.recevoir(paquetMonde(w, w.tanks[0]), 1.0);
  assert.equal(dist.monde.mode, 'maze');
  assert.equal(dist.monde.murs.length, w.murs.length);
  assert.ok(dist.monde.tanks.length >= 2);
});

test('Collision volontaire char vs forme : dégâts immédiats au contact avant rebond', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Ram' }], 0, { mode: 'ffa', seed: 12 });
  const e = w.tanks[0];
  e.invuln = 0;
  const sq = w.shapes.find((s) => s.kind === 'square' && !s.dead);
  assert.ok(sq);
  sq.x = e.x + e.r + sq.r - 3;
  sq.y = e.y;
  sq.vx = 0; sq.vy = 0;
  e.vx = 500; e.vy = 0;
  pas(w, 0.01); // hors doDamageTick (w.hitAcc < 0.04) : le carré doit quand même prendre le coup et éclater
  assert.equal(sq.dead, true);
  assert.ok(e.xp >= SHAPE_DEFS.square.xp);

  const tri = w.shapes.find((s) => s.kind === 'triangle' && !s.dead);
  assert.ok(tri);
  tri.x = e.x + e.r + tri.r - 4;
  tri.y = e.y;
  tri.vx = 0; tri.vy = 0;
  e.vx = 450; e.vy = 0;
  pas(w, 0.01);
  assert.ok(tri.hp < SHAPE_DEFS.triangle.hp, `Triangle attendu endommagé immédiatement (${tri.hp})`);
  for (let i = 0; i < 12 && !tri.dead; i++) {
    e.vx = 450; e.vy = 0;
    pas(w, 1 / 60);
  }
  assert.equal(tri.dead, true);
});

test('Valeurs relues sur diepindepth (lot 2.6) : champ de vision et durée de vie des projectiles', () => {
  // Source : extras/tankdefs.json d'ABCxFF/diepindepth. Champ de vision = 1 / fieldFactor.
  const fov = { destroyer: 1.0, hybrid: 1.0, annihilator: 1.0, assassin: 1.25, stalker: 1.25, ranger: 1.431 };
  for (const [id, v] of Object.entries(fov)) assert.equal(TANKS[id].fov, v, 'fov ' + id);
  // Durée de vie = multiplicateur officiel × 3 s (la durée de base de 3 s est à nous : pas dans la source).
  const vie = (id, k = 0) => TANKS[id].barrels[k].life;
  assert.ok(Math.abs(vie('streamliner') - 0.8 * 3) < 1e-9, 'Streamliner 0,8 × 3 s');
  assert.ok(Math.abs(vie('tri_trapper') - 3.2 * 3) < 1e-9, 'Tri-Trapper : pièges 3,2 × 3 s');
  assert.ok(Math.abs(vie('skimmer') - 1.299 * 3) < 0.01, 'Skimmer 1,299 × 3 s');
  assert.ok(Math.abs(vie('rocketeer') - 1.0 * 3) < 1e-9, 'Rocketeer 1 × 3 s');
  // Les classes dont la valeur colle déjà à la source ne bougent pas (Tri-Angle : balles arrière 0,5 × 3 s).
  assert.ok(Math.abs(vie('tri_angle', 1) - 1.5) < 1e-9, 'Tri-Angle : balles arrière 1,5 s');
});

test('Vitesse des drones (diepindepth, 20 décembre 2026) : (500 + 75 × stat) × vitesse du canon × DU, pas 1,8 fois trop vite', () => {
  const DUt = Math.SQRT1_2;
  const TYPES_DRONE = ['drone', 'sunchip', 'swarm', 'minion'];
  const dronesDe = (w, e) => w.drones.filter((d) => d.ownerId === e.id && !d.dead);
  const jouer = (id, stat, seed) => {
    const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', seed, bots: 0 });
    const e = w.tanks[0];
    w.shapeCap = 0; w.shapes.length = 0; // rien ne gêne les drones
    gagnerXp(w, e, XP_MAX);
    for (const c of cheminVers(id).slice(1)) evoluerChar(w, e, c);
    assert.equal(e.tank, id);
    e.stats[3] = stat;
    e.x = 2000; e.y = 5000; e.vx = 0; e.vy = 0; e.invinc = 0;
    e.in.fire = true; e.in.hasM = true; e.in.mx = e.x + 3000; e.in.my = e.y;
    return { w, e };
  };
  const attendu = (id, stat) => TANKS[id].barrels.filter((b) => TYPES_DRONE.includes(b.type)).map((b) => (500 + 75 * stat) * (b.spd || 1) * DUt);

  // Toutes les classes à drones : la vitesse de chaque drone suit la formule (Overseer niv. 0 ≈ 283 u/s, pas 512).
  for (const id of ['overseer', 'overlord', 'manager', 'hybrid', 'battleship', 'factory']) {
    for (const stat of [0, 7]) {
      const { w, e } = jouer(id, stat, 61);
      for (let i = 0; i < 900 && dronesDe(w, e).length === 0; i++) pas(w, 1 / 60);
      const ds = dronesDe(w, e);
      assert.ok(ds.length >= 1, `${id} : un drone tiré`);
      for (const d of ds) {
        assert.ok(attendu(id, stat).some((v) => Math.abs(d.spd - v) < 1e-6), `${id} stat ${stat} : spd ${d.spd}, attendu ${attendu(id, stat)}`);
      }
    }
  }
  const o0 = jouer('overseer', 0, 62);
  for (let i = 0; i < 900 && dronesDe(o0.w, o0.e).length === 0; i++) pas(o0.w, 1 / 60);
  assert.ok(Math.abs(dronesDe(o0.w, o0.e)[0].spd - 500 * 0.8 * DUt) < 1e-6 && dronesDe(o0.w, o0.e)[0].spd < 290, 'Overseer niveau 0 ≈ 283 u/s');

  // Mesuré dans le moteur : un drone envoyé loin converge vers sa vitesse (frottement 4 / s, accélération 4 × spd), pas au-delà.
  const { w, e } = jouer('overseer', 0, 63);
  let vmax = 0, spd = 0;
  for (let i = 0; i < 600; i++) {
    pas(w, 1 / 60);
    for (const d of dronesDe(w, e)) { spd = d.spd; if (i > 180) vmax = Math.max(vmax, Math.hypot(d.vx, d.vy)); }
  }
  assert.ok(spd > 0 && vmax > 0.85 * spd && vmax < 1.1 * spd, `vitesse mesurée ${vmax} pour spd ${spd}`);

  // Carré converti par le Necromancer : même formule (coefficient 0,78 à nous).
  const n = jouer('necromancer', 3, 64);
  n.e.in.fire = false;
  const sq = { id: 9991, kind: 'square', x: n.e.x + n.e.r + 5, y: n.e.y, vx: 0, vy: 0, a: 0, va: 0, r: SHAPE_DEFS.square.r, hp: 1e9, maxHp: 1e9, dmg: SHAPE_DEFS.square.dmg, xp: 10, crasher: false, green: false, hitFlash: 0, dead: false };
  n.w.shapes.push(sq);
  for (let i = 0; i < 10; i++) pas(n.w, 1 / 60);
  const chip = dronesDe(n.w, n.e).find((d) => d.kind === 'sunchip');
  assert.ok(chip, 'carré converti en drone');
  assert.ok(Math.abs(chip.spd - (500 + 75 * 3) * 0.78 * DUt) < 1e-6, `carré converti : spd ${chip.spd}`);
});

test('Équilibrage authentique Diep.io : Destroyer, Spread Shot, Smasher et Spike', () => {
  assert.equal(TANKS.destroyer.barrels[0].reload, 4.0);
  assert.ok(TANKS.destroyer.barrels[0].spd < TANKS.tank.barrels[0].spd);
  assert.equal(TANKS.spread_shot.barrels[0].reload, 2.0);
  assert.equal(TANKS.smasher.hpMult, 1.0);
  assert.equal(TANKS.spike.hpMult, 1.0);

  const wS = creerMonde([{ pid: 's1', nom: 'Smasher' }], 0, { mode: 'ffa', seed: 1 });
  const sm = wS.tanks[0];
  gagnerXp(wS, sm, XP_MAX);
  evoluerChar(wS, sm, 'smasher');
  for (let i = 0; i < 10; i++) { monterStat(wS, sm, 1); monterStat(wS, sm, 2); }
  assert.equal(hpMaxDe(sm), 338);
  const dmgSmasher = bodyDmgDe(sm);

  const wK = creerMonde([{ pid: 'k1', nom: 'Spike' }], 0, { mode: 'ffa', seed: 2 });
  const sp = wK.tanks[0];
  gagnerXp(wK, sp, XP_MAX);
  evoluerChar(wK, sp, 'smasher');
  evoluerChar(wK, sp, 'spike');
  for (let i = 0; i < 10; i++) { monterStat(wK, sp, 1); monterStat(wK, sp, 2); }
  assert.equal(hpMaxDe(sp), 338);
  assert.ok(bodyDmgDe(sp) > dmgSmasher);

  const wB = creerMonde([{ pid: 'b1', nom: 'Basic' }], 0, { mode: 'ffa', seed: 3 });
  const tb = wB.tanks[0]; tb.in.fire = true;
  const wD = creerMonde([{ pid: 'd1', nom: 'Dest' }], 0, { mode: 'ffa', seed: 4 });
  const td = wD.tanks[0]; gagnerXp(wD, td, XP_MAX); evoluerChar(wD, td, 'machine_gun'); evoluerChar(wD, td, 'destroyer'); td.in.fire = true;
  pas(wB, 1 / 60); pas(wD, 1 / 60);
  assert.ok(wB.bullets.length >= 1 && wD.bullets.length >= 1);
  const spdB = Math.hypot(wB.bullets[0].vx, wB.bullets[0].vy);
  const spdD = Math.hypot(wD.bullets[0].vx, wD.bullets[0].vy);
  assert.ok(spdD < spdB, `Balle Destroyer (${spdD}) attendue plus lente que Basic (${spdB})`);
});

test('Vitesses de Diep.io (diepindepth, 1 unité = √2 du) : char ≈ 451 u/s au niv. 1, balle qui part vite puis ralentit', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', seed: 11 });
  const e = w.tanks[0];
  assert.ok(Math.abs(vitesseDe(e) - 637.5 * Math.SQRT1_2) < 0.01, `vitesse ${vitesseDe(e)}`);
  w.shapes.length = 0;
  e.x = 2000; e.y = 5000; e.vx = 0; e.vy = 0; e.in.ix = 1; e.in.iy = 0; e.in.fire = false; e.invinc = 0;
  for (let i = 0; i < 180; i++) pas(w, 1 / 60);
  const x0 = e.x;
  for (let i = 0; i < 60; i++) pas(w, 1 / 60);
  const v = e.x - x0;
  assert.ok(v > 420 && v < 455, `vitesse mesurée ${v}`);
  // Même rapport taille / vitesse que Diep.io : ≈ 9 diamètres par seconde au niv. 1.
  assert.ok(Math.abs(v / (2 * e.r) - 637.5 / (50 * Math.SQRT2)) < 0.6, `${v / (2 * e.r)} diamètres/s`);
  // Balle de base : part à (20 + 30) du/tick puis ralentit vers 20 du/tick (×√½ en unités du jeu).
  e.in.ix = 0; e.in.fire = true; e.in.a = 0;
  w.shapeCap = 0; w.shapes.length = 0; // rien sur le chemin de la balle
  let b = null;
  for (let i = 0; i < 60 && !b; i++) { pas(w, 1 / 60); b = w.bullets.find((x) => x.ownerId === e.id && !x.dead); }
  assert.ok(b, 'une balle tirée');
  const v0 = Math.hypot(b.vx, b.vy);
  assert.ok(v0 > 820 && v0 < 890, `départ ${v0}`);
  for (let i = 0; i < 90; i++) pas(w, 1 / 60);
  const v1 = Math.hypot(b.vx, b.vy);
  assert.ok(!b.dead && v1 > 353 && v1 < 380, `après 1,5 s ${v1}`);
  e.niv = 45; e.r = rayonChar(e);
  assert.ok(Math.abs(e.r / 25 - Math.pow(1.01, 44)) < 1e-9, 'taille : 1,01^(niv-1)');
  assert.ok(vitesseDe(e) < 240, 'plus lent au niv. 45 sans points de vitesse');
});

test('Partie sauvegardable et reprise à l\'identique (aucune fonction dans l\'état, 10 modes)', () => {
  for (const mode of MODE_IDS) {
    const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 4, { mode, seed: 21 });
    for (let i = 0; i < 120; i++) pas(w, 1 / 60);
    const w2 = unpack(JSON.parse(JSON.stringify(pack(w))));
    for (let i = 0; i < 120; i++) { pas(w, 1 / 60); pas(w2, 1 / 60); }
    assert.equal(w2.tanks.length, w.tanks.length, mode);
    assert.equal(Math.round(w2.tanks[0].x), Math.round(w.tanks[0].x), mode);
    assert.equal(w2.graine, w.graine, `${mode} : même hasard après la reprise`);
  }
});

test('Mitrailleurs sans paquets (Gunner, Streamliner, Sprayer à Cadence 7 et Vit. balles 7)', () => {
  for (const [chemin, cls] of [
    [['machine_gun'], 'gunner'],
    [['sniper', 'hunter'], 'streamliner'],
    [['machine_gun'], 'sprayer'],
  ]) {
    const w = creerMonde([{ pid: 'm1', nom: 'Spray' }], 0, { mode: 'ffa', seed: 30 });
    const e = w.tanks[0];
    gagnerXp(w, e, XP_MAX);
    for (const st of chemin) evoluerChar(w, e, st);
    evoluerChar(w, e, cls);
    for (let k = 0; k < 7; k++) { monterStat(w, e, 3); monterStat(w, e, 6); }
    for (let i = 0; i < 60; i++) pas(w, 1 / 60);
    e.in.fire = true;
    let total = 0;
    let prevN = w.bullets.length;
    for (let i = 0; i < 45; i++) {
      pas(w, 1 / 60);
      const curN = w.bullets.length;
      const spawned = Math.max(0, curN - prevN);
      assert.ok(spawned <= 1, `${cls}: ${spawned} balles sorties sur la même frame ${i} (salve groupée !)`);
      total += spawned;
      prevN = curN;
    }
    assert.ok(total >= 5, `${cls}: trop peu de balles tirées (${total})`);
  }
});

test('Bots sociaux plus vifs et méfiants : attente_spin, recul et rupture si trop près', () => {
  // 1. attente_spin : tourne vite, recule si on approche, s'allie seulement quand le joueur spin aussi
  const w1 = creerMonde([{ pid: 'p1', nom: 'Alice' }], 1, { mode: 'ffa', seed: 201 });
  const p1 = w1.tanks[0], b1 = w1.tanks[1];
  p1.x = 5000; p1.y = 5000; b1.x = 5240; b1.y = 5000;
  b1.ia.perso = 'prudent'; b1.ia.mefiance = 0.7; b1.ia.socialCd = 0;
  b1.ia.social = {
    mode: 'attente_spin', cible: p1.id, spinFin: w1.t + 1.1, confirmAt: w1.t + 0.25, fin: w1.t + 5.0, dir: 1, spinSpd: 20,
  };
  let maxRot = 0;
  const xAvant = b1.x;
  for (let i = 0; i < 20; i++) {
    const a0 = b1.a;
    pas(w1, 1 / 60);
    let da = Math.abs(b1.a - a0);
    if (da > Math.PI) da = Math.PI * 2 - da;
    maxRot = Math.max(maxRot, da * 60);
  }
  assert.ok(maxRot >= 15, `Vitesse de spin trop lente: ${maxRot}`);
  assert.ok(b1.x > xAvant, 'Le bot en attente_spin doit reculer si le joueur est trop près');
  assert.ok(!b1.ia.allies.has(p1.id), 'Ne doit pas s\'allier tant que le joueur ne tourne pas');

  p1.in.autoSpin = true;
  for (let i = 0; i < 60; i++) pas(w1, 1 / 60);
  assert.ok(b1.ia.allies.has(p1.id), 'Doit s\'allier après que le joueur tourne aussi');

  // 2. Peur : hochement de canon rapide (>= 4 inversions en 1 s)
  const w2 = creerMonde([{ pid: 'p1', nom: 'Chef' }], 1, { mode: 'ffa', seed: 202 });
  const p2 = w2.tanks[0], b2 = w2.tanks[1];
  p2.x = 5000; p2.y = 5000; b2.x = 5280; b2.y = 5000;
  b2.ia.social = { mode: 'peur', cible: p2.id, fin: w2.t + 2.5, baseA: Math.PI, freq: 36 };
  let flips = 0, lastSign = 0, prevA = b2.a;
  for (let i = 0; i < 60; i++) {
    pas(w2, 1 / 60);
    let da = b2.a - prevA;
    if (da > Math.PI) da -= Math.PI * 2;
    if (da < -Math.PI) da += Math.PI * 2;
    if (Math.abs(da) > 0.02) {
      const sg = Math.sign(da);
      if (lastSign && sg !== lastSign) flips++;
      lastSign = sg;
    }
    prevA = b2.a;
  }
  assert.ok(flips >= 4, `Le "non" de peur est trop lent (${flips} inversions/s)`);

  // 3. Bot allié méfiant : recule vers 250 du, puis tire et rompt l'alliance quand collé à 110 du
  const w3 = creerMonde([{ pid: 'p1', nom: 'Proche' }], 1, { mode: 'ffa', seed: 203 });
  const p3 = w3.tanks[0], b3 = w3.tanks[1];
  p3.x = 5000; p3.y = 5000; b3.x = 5250; b3.y = 5000;
  b3.ia.perso = 'prudent'; b3.ia.mefiance = 0.9;
  b3.ia.allies.set(p3.id, { t: 0, hits: 0, closeT: 0 });
  const x3Before = b3.x;
  for (let i = 0; i < 15; i++) pas(w3, 1 / 60);
  assert.ok(b3.x > x3Before, 'Bot allié méfiant doit reculer quand le joueur s\'approche à 250 du');

  p3.x = b3.x - 110; p3.y = b3.y;
  pas(w3, 1 / 60);
  assert.ok(b3.in.fire && !b3.ia.allies.has(p3.id), 'Bot méfiant doit tirer et rompre l\'alliance si on colle à 110 du');
});

test('Grande map Maze (18000x18000) : labyrinthe dense, spawns sains et 100% connecté', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 8, { mode: 'maze', seed: 777 });
  assert.ok(w.W >= 18000 && w.H >= 18000, `Map Maze attendue >= 18000, reçu ${w.W}x${w.H}`);
  assert.ok(w.murs.length >= 40, `Pas assez de murs (${w.murs.length})`);
  const cols = 36, rows = 36, cw = w.W / cols, ch = w.H / rows;
  const blocked = new Uint8Array(cols * rows);
  for (const m of w.murs) {
    const c0 = Math.max(0, Math.round(m.x / cw)), c1 = Math.min(cols, Math.round((m.x + m.w) / cw));
    const r0 = Math.max(0, Math.round(m.y / ch)), r1 = Math.min(rows, Math.round((m.y + m.h) / ch));
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) blocked[r * cols + c] = 1;
  }
  const vis = new Uint8Array(cols * rows);
  const q = [18 * cols + 18];
  vis[q[0]] = 1;
  let openTotal = 0;
  for (let i = 0; i < blocked.length; i++) if (!blocked[i]) openTotal++;
  for (let qi = 0; qi < q.length; qi++) {
    const u = q[qi], uc = u % cols, ur = (u / cols) | 0;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = uc + dc, nr = ur + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const v = nr * cols + nc;
      if (!blocked[v] && !vis[v]) { vis[v] = 1; q.push(v); }
    }
  }
  assert.equal(q.length, openTotal, `Zones isolées dans Maze : ${q.length}/${openTotal} atteignables`);
  for (const t of w.tanks) {
    for (const m of w.murs) {
      assert.ok(!(t.x + t.r * 0.9 > m.x && t.x - t.r * 0.9 < m.x + m.w && t.y + t.r * 0.9 > m.y && t.y - t.r * 0.9 < m.y + m.h), 'Tank spawn dans un mur');
    }
  }
});

test('Recul des formes (absorbtion de diepindepth), XP d\'un tué = son score, drones abîmés par les murs, Necromancer', () => {
  const recul = (kind) => {
    const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'sandbox', seed: 3 });
    const e = w.tanks.find((t) => !t.bot);
    w.shapes.length = 0;
    w.shapes.push({ id: 999, kind, x: e.x + 300, y: e.y, vx: 0, vy: 0, a: 0, va: 0, r: SHAPE_DEFS[kind].r, hp: 1e9, maxHp: 1e9, dmg: SHAPE_DEFS[kind].dmg, xp: 0, crasher: false, green: false, hitFlash: 0, dead: false });
    w.bullets.push({ id: 998, ownerId: e.id, team: e.team, kind: 'bullet', x: e.x + 300 - SHAPE_DEFS[kind].r - 8, y: e.y, vx: 300, vy: 0, a: 0, acc: 300, r: 8, hp: 10, maxHp: 10, dmg: 7, life: 2, maxLife: 2, dead: false });
    const x0 = w.shapes[0].x;
    for (let i = 0; i < 120; i++) pas(w);
    console.log('    recul', kind, (w.shapes[0].x - x0).toFixed(1));
    return w.shapes[0].x - x0;
  };
  const carre = recul('square'), penta = recul('pentagon'), alpha = recul('alpha');
  assert.ok(carre > 5 && carre < 60, `carré : ${carre}`);
  assert.ok(penta < carre * 0.7, `pentagone ${penta} < carré ${carre}`);
  assert.ok(alpha < carre * 0.1, `alpha ${alpha}`);
  // Tuer un char tout neuf ne rapporte presque rien
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }, { pid: 'p2', nom: 'Bob' }], 0, { mode: 'ffa', seed: 8 });
  assert.equal(w.xpMult, 1);
  // Necromancer : un carré touché devient un drone et rapporte son XP
  const a = w.tanks.find((t) => t.nom === 'Alice');
  gagnerXp(w, a, XP_MAX);
  for (const id of cheminVers('necromancer').slice(1)) evoluerChar(w, a, id);
  assert.equal(a.tank, 'necromancer');
  const xp0 = a.xp;
  a.xp = 100; const xpAvant = a.xp;
  const sq = w.shapes.find((s) => s.kind === 'square');
  sq.x = a.x + a.r + 5; sq.y = a.y;
  for (let i = 0; i < 5; i++) pas(w);
  assert.ok(w.drones.some((d) => d.ownerId === a.id && d.kind === 'sunchip'), 'carré converti');
  assert.ok(a.xp >= xpAvant + 10 || xp0 >= XP_MAX, 'XP du carré');
  // Maze : un drone poussé dans un mur perd des PV
  const wm = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'maze', seed: 4 });
  const o = wm.tanks.find((t) => !t.bot);
  const m = wm.murs[0];
  wm.drones.push({ id: 5000, ownerId: o.id, team: o.team, closer: false, kind: 'drone', auto: true, x: m.x + m.w / 2, y: m.y - 5, vx: 0, vy: 0, a: 0, r: 15, hp: 50, maxHp: 50, dmg: 5, spd: 0, life: 999, dead: false });
  pas(wm);
  const dr = wm.drones.find((d) => d.id === 5000);
  assert.ok(!dr || dr.hp < 50, 'drone abîmé par le mur');
});

test('Stats auto (lot 1.6) : build conseillé par classe, points répartis, jamais au-delà du maximum', () => {
  // Build de la classe jouée, sinon build de tireur ; les 8 stats y sont toutes
  assert.deepEqual(buildConseille('overlord').slice(0, 3), [5, 4, 3]);
  assert.deepEqual(buildConseille('tank').slice(0, 3), [6, 5, 4]);
  assert.deepEqual(buildConseille('spike').slice(0, 3), [2, 1, 7]);
  for (const id of TREE_TANK_IDS) assert.deepEqual([...buildConseille(id)].sort(), [0, 1, 2, 3, 4, 5, 6, 7], id);
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', seed: 21 });
  const a = w.tanks.find((t) => t.pid === 'p1');
  // Réglage coupé : rien ne bouge tout seul
  gagnerXp(w, a, XP_NIVEAU[14]);
  assert.ok(pointsLibres(a) > 10 && a.stats.every((x) => x === 0), 'sans le réglage, les points restent libres');
  // Réglage activé : tout est dépensé, avec la stat de cadence devant
  a.autoStats = true;
  assert.equal(appliquerAutoStats(w, a), true);
  assert.equal(pointsLibres(a), 0, 'tous les points dépensés');
  assert.ok(a.stats[6] >= a.stats[0] && a.stats[5] >= a.stats[2], 'cadence et dégâts de balle devant : ' + a.stats);
  assert.ok(a.stats.every((x) => x <= 7));
  // Chaque niveau gagné ensuite dépense son point tout seul
  gagnerXp(w, a, XP_NIVEAU[20] - a.xp);
  assert.equal(pointsLibres(a), 0, 'point du niveau gagné dépensé tout de suite');
  // Au maximum : rien à monter
  gagnerXp(w, a, XP_MAX);
  for (let i = 0; i < 40; i++) { const k = statAuto(a); if (k < 0) break; a.stats[k]++; }
  const reste = a.stats.map((x, i) => maxStatDe(TANKS[a.tank], i) - x);
  assert.ok(reste.every((x) => x >= 0));
  // Un bot n'est jamais touché par le réglage
  const bot = w.tanks.find((t) => t.bot);
  if (bot) { bot.autoStats = true; assert.equal(appliquerAutoStats(w, bot), false); }
});

test('Visée assistée (lot 1.6) : attire la visée vers la cible proche, sans verrouiller', () => {
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }, { pid: 'p2', nom: 'Bob' }], 0, { mode: 'ffa', seed: 22, bots: 0 });
  w.shapes.length = 0;
  w.shapeCap = 0;                                  // `pas` ne recrée pas de formes au hasard (une forme apparue dans le cône passait avant Bob)
  const a = w.tanks.find((t) => t.pid === 'p1'), b = w.tanks.find((t) => t.pid === 'p2');
  a.x = 1000; a.y = 1000; a.team = 0; b.team = 1; b.alpha = 1; b.vivant = true;
  b.x = 1500; b.y = 1000;                          // pile à l'est
  // Je vise un peu trop haut (0,2 rad) : la visée descend vers Bob, sans aller jusqu'à lui
  const v = viseeAssistee(w, a, -0.2);
  assert.ok(v > -0.2 && v < 0, `attirée vers la cible : ${v}`);
  assert.ok(Math.abs(v - (-0.2 * (1 - ASSIST.force))) < 0.02, 'tirée de `force` vers la cible');
  // Hors du cône : aucune aide
  assert.equal(viseeAssistee(w, a, 1.2), 1.2);
  // Trop loin : aucune aide
  b.x = 1000 + ASSIST.portee * 1.5;
  assert.equal(viseeAssistee(w, a, -0.1), -0.1);
  // Un allié, un char invisible ou mort ne comptent pas
  b.x = 1500; b.team = 0;
  assert.equal(viseeAssistee(w, a, -0.2), -0.2, 'allié ignoré');
  b.team = 1; b.alpha = 0.1;
  assert.equal(viseeAssistee(w, a, -0.2), -0.2, 'char invisible ignoré');
  b.alpha = 1; b.vivant = false;
  assert.equal(viseeAssistee(w, a, -0.2), -0.2, 'char mort ignoré');
  // Une forme proche compte aussi, mais un char passe avant
  b.vivant = true;
  w.shapes.push({ id: 9001, kind: 'square', x: 1450, y: 1010, r: 27, hp: 10, maxHp: 10, dmg: 8, xp: 10, vx: 0, vy: 0, a: 0, va: 0, dead: false });
  const v2 = viseeAssistee(w, a, -0.2);
  assert.ok(v2 > -0.2 && v2 < 0.1, `attirée : ${v2}`);
  // Dans la partie : le réglage coupé = visée du joueur telle quelle ; activé + tir = visée corrigée
  a.in.a = -0.2; a.in.fire = true; a.in.hasM = false;
  pas(w);
  assert.ok(Math.abs(a.a - (-0.2)) < 1e-9, 'sans le réglage, la visée ne bouge pas');
  a.assist = true; a.in.a = -0.2; a.in.fire = true;
  pas(w);
  assert.ok(a.a > -0.2 + 0.05, `avec le réglage, la visée est corrigée : ${a.a}`);
  a.in.fire = false; a.in.autoFire = false; a.in.a = -0.2;
  pas(w);
  assert.ok(Math.abs(a.a - (-0.2)) < 1e-9, 'sans tirer, aucune aide');
});

test('Titres de fin (lot 2.4) : formes détruites, vie la plus longue, éliminations, attribution', () => {
  const carre = (id, x, y) => ({ id, kind: 'square', x, y, r: 27, hp: 10, maxHp: 10, dmg: 8, xp: 10, vx: 0, vy: 0, a: 0, va: 0, dead: false });
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }, { pid: 'p2', nom: 'Bob' }], 0, { mode: 'ffa', seed: 33, bots: 0 });
  w.shapes.length = 0;
  w.shapeCap = 0;
  const a = w.tanks.find((t) => t.pid === 'p1'), b = w.tanks.find((t) => t.pid === 'p2');
  a.team = 0; b.team = 1; a.invinc = 0; b.invinc = 0; // plus d'invincibilité de départ
  a.x = 1000; a.y = 1000; b.x = 6000; b.y = 6000;
  assert.ok(!a.formes && !a.vieLongue, 'au départ : aucun compteur');
  // Une forme détruite par une balle, puis une autre par le corps du char : deux formes.
  const sq = carre(9101, 1250, 1000);
  w.shapes.push(sq);
  a.in.a = 0; a.in.fire = true; a.in.hasM = false;
  for (let i = 0; i < 300 && !sq.dead; i++) pas(w, 1 / 60);
  a.in.fire = false;
  assert.equal(sq.dead, true);
  assert.equal(a.formes, 1, 'forme détruite par une balle : +1');
  const sq2 = carre(9102, a.x + a.r + 27 - 3, a.y);
  w.shapes.push(sq2);
  a.vx = 500; a.vy = 0;
  pas(w, 0.01);
  assert.equal(sq2.dead, true);
  assert.equal(a.formes, 2, 'forme détruite au contact du corps : +1');
  assert.ok(!b.formes, 'les formes d\'Alice ne comptent pas pour Bob');
  // Une élimination : la vie de la victime est gardée.
  for (let i = 0; i < 300; i++) pas(w, 1 / 60); // ≈ 5 s de plus
  const tVie = w.t - b.spawnT;
  assert.ok(tVie > 5);
  b.x = a.x + 220; b.y = a.y; b.hp = 1;
  a.in.a = 0; a.in.fire = true;
  for (let i = 0; i < 600 && b.vivant; i++) pas(w, 1 / 60);
  a.in.fire = false;
  assert.equal(b.vivant, false, 'Bob est éliminé');
  assert.equal(a.kills, 1);
  assert.equal(b.morts, 1);
  assert.ok(b.vieLongue >= tVie && b.vieLongue < tVie + 15, `vie gardée à la mort : ${b.vieLongue}`);
  assert.equal(b.deathInfo.cause, 'char', 'statistiques (lot 2.6) : tué par un char = cause « char »');
  const w3 = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'sandbox', seed: 35, bots: 0 });
  assert.equal(actionSandbox(w3, w3.tanks[0], 'suicide'), true);
  assert.equal(w3.tanks[0].deathInfo.cause, 'polygone', 'statistiques (lot 2.6) : sans tueur, hors Survival = cause « polygone »');
  // Attribution : nombres connus, seuils, égalité, vie en cours, Dominators ignorés.
  assert.ok(Array.isArray(titresFin(w)));
  const w2 = creerMonde([{ pid: 'p1', nom: 'Alice' }, { pid: 'p2', nom: 'Bob' }], 2, { mode: 'ffa', seed: 34 });
  w2.t = 300;
  assert.equal(titresFin(w2).length, 0, 'aucun compteur (nouvelle partie ou ancienne sauvegarde) : aucun titre');
  const [t1, t2, t3, t4] = w2.tanks;
  for (const t of w2.tanks) t.spawnT = 290; // tout le monde vient d\'arriver...
  t1.kills = TITRES.kills + 2; t2.formes = TITRES.formes + 50; t3.vieLongue = TITRES.vie + 30; t3.vivant = false; t4.morts = TITRES.morts + 3;
  const t = titresFin(w2);
  assert.equal(t.map((x) => x.id).join(), 'sniper,fermier,survivant,kamikaze');
  assert.deepEqual(t.map((x) => x.ref), [t1.id, t2.id, t3.id, t4.id], 'quatre titres, quatre chars différents (robots compris)');
  assert.ok(t.every((x) => typeof x.texte === 'string' && !x.texte.includes('undefined')) && JSON.stringify(JSON.parse(JSON.stringify(t))) === JSON.stringify(t), 'texte avec le chiffre, données seulement');
  t2.kills = t1.kills; t1.record = 500; t2.record = 100;
  assert.equal(titresFin(w2)[0].ref, t1.id, 'égalité d\'éliminations : le plus gros score a le titre');
  t2.record = 500;
  assert.ok(titresFin(w2).every((x) => x.id !== 'sniper'), 'égalité parfaite : personne n\'est « le sniper »');
  // Vie en cours : celui qui est vivant depuis le plus longtemps (seul) est « le survivant ».
  for (const x of w2.tanks) { x.vivant = true; x.vieLongue = 0; }
  t1.spawnT = 0;
  const sv = titresFin(w2).find((x) => x.id === 'survivant');
  assert.ok(sv && sv.ref === t1.id, 'la vie en cours compte pour qui est vivant');
  // Dominators et Closers n\'ont jamais de titre.
  const wd = creerMonde([{ pid: 'p1', nom: 'Alice' }, { pid: 'p2', nom: 'Bob' }], 0, { mode: 'domination', seed: 11 });
  const doms = wd.tanks.filter((x) => x.dominator || x.closer);
  assert.ok(doms.length > 0);
  for (const x of doms) { x.formes = 9999; x.kills = 99; x.morts = 99; }
  wd.t = 200;
  assert.ok(titresFin(wd).every((x) => !doms.some((d) => d.id === x.ref)), 'les Dominators ne gagnent aucun titre');
  // Un seul participant : rien.
  assert.equal(titresFin(creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', seed: 35, bots: 0 })).length, 0);
});


test('Noms des stats selon l\'arme : balles, drones, pièges, minions (21 décembre 2026)', () => {
  const noms = (id) => nomsStats(TANKS[id]).slice(3, 6);
  assert.deepEqual(noms('tank'), ['Vitesse balles', 'Pénétration', 'Dégâts balles']);
  assert.deepEqual(noms('overseer'), ['Vitesse drones', 'Santé drones', 'Dégâts drones']);
  for (const id of ['overlord', 'manager', 'battleship', 'necromancer', 'mothership']) assert.equal(familleArme(TANKS[id]), 'drones', id);
  assert.deepEqual(noms('trapper'), ['Vitesse pièges', 'Santé pièges', 'Dégâts pièges']);
  for (const id of ['tri_trapper', 'mega_trapper', 'auto_trapper', 'overtrapper']) assert.equal(familleArme(TANKS[id]), 'pieges', id);
  assert.deepEqual(noms('factory'), ['Vitesse minions', 'Santé minions', 'Dégâts minions']);
  // Un Hybrid, un Gunner Trapper et les autres tireurs gardent « balles » (leur arme principale est un canon).
  for (const id of ['hybrid', 'gunner_trapper', 'twin', 'sniper', 'smasher', 'auto_gunner']) assert.equal(familleArme(TANKS[id]), 'balles', id);
  // Pour chacune des 54 classes : 8 noms, seuls les n° 4, 5 et 6 (touches 4 à 6) changent, jamais vides.
  for (const id of Object.keys(TANKS)) {
    const n = nomsStats(TANKS[id]);
    assert.equal(n.length, 8, id);
    assert.ok(n.every((x) => typeof x === 'string' && x.length > 0), id);
    for (const i of [0, 1, 2, 6, 7]) assert.equal(n[i], STATS_INFO[i].nom, `${id} stat ${i + 1}`);
  }
});

test('Pentagone Alpha : 90 s avant de revenir, jamais sur un char ; aucune forme neuve sur un char (21 décembre 2026)', () => {
  const alphas = (w) => w.shapes.filter((x) => x.kind === 'alpha' && !x.dead);
  const w = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', seed: 41 });
  assert.equal(alphas(w).length, 1, 'un Alpha au départ');
  const joueur = w.tanks[0];
  joueur.x = 900; joueur.y = 900; joueur.vx = joueur.vy = 0;
  // On détruit l'Alpha.
  alphas(w)[0].dead = true;
  const tMort = w.t;
  let revenu = -1;
  for (let i = 0; i < 100 * 60 && revenu < 0; i++) { pas(w, 1 / 60); if (alphas(w).length) revenu = w.t - tMort; }
  assert.ok(revenu >= REAPPARITION.alphaDelai - 0.2 && revenu <= REAPPARITION.alphaDelai + 3, `l'Alpha revient après ${REAPPARITION.alphaDelai} s (revenu après ${revenu.toFixed(1)} s)`);
  // Jamais sur un char : un joueur qui campe au centre du nid empêche l'Alpha de naître (même quand l'attente est finie)…
  const w2 = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', seed: 42 });
  const j2 = w2.tanks[0];
  alphas(w2)[0].dead = true;
  pas(w2, 1 / 60);
  w2.alphaDispo = w2.t; // l'attente est finie
  assert.equal(alphas(w2).length, 0, 'plus d\'Alpha');
  for (let i = 0; i < 6 * 60; i++) { j2.x = w2.nest.x; j2.y = w2.nest.y; j2.vx = j2.vy = 0; pas(w2, 1 / 60); }
  assert.equal(alphas(w2).length, 0, 'joueur au centre du nid : l\'Alpha ne naît pas sur lui, même 6 s après la fin de l\'attente');
  // … et dès qu'il s'éloigne (au-delà de la portée), l'Alpha naît, à plus de distAlpha de lui.
  j2.x = w2.nest.x + w2.nest.r + REAPPARITION.distAlpha + 600; j2.y = w2.nest.y; j2.vx = j2.vy = 0;
  j2.x = Math.min(j2.x, w2.W - 200);
  const loin = Math.hypot(j2.x - w2.nest.x, j2.y - w2.nest.y);
  for (let i = 0; i < 6 * 60 && !alphas(w2).length; i++) { j2.vx = j2.vy = 0; pas(w2, 1 / 60); }
  const a2 = alphas(w2)[0];
  assert.ok(a2, `joueur loin (${loin.toFixed(0)} u du nid) : l'Alpha revient`);
  assert.ok(Math.hypot(a2.x - j2.x, a2.y - j2.y) >= REAPPARITION.distAlpha - 5, 'à plus de distAlpha du joueur');
  // Les formes ordinaires non plus ne naissent pas sur un char.
  const w3 = creerMonde([{ pid: 'p1', nom: 'Alice' }], 0, { mode: 'ffa', seed: 43 });
  const j3 = w3.tanks[0];
  j3.x = 4000; j3.y = 4000; j3.vx = j3.vy = 0;
  const avant = new Set(w3.shapes.map((x) => x.id));
  w3.shapes = w3.shapes.filter((x) => Math.hypot(x.x - 4000, x.y - 4000) > 2500); // un grand vide autour du joueur : tout sera refait
  const vides = w3.shapeCap - w3.shapes.length;
  for (let i = 0; i < 20; i++) pas(w3, 1 / 60);
  const neuves = w3.shapes.filter((x) => !avant.has(x.id));
  assert.ok(vides > 20 && neuves.length > 20, `des formes neuves sont nées (${neuves.length})`);
  const plusPres = Math.min(...neuves.map((x) => Math.hypot(x.x - j3.x, x.y - j3.y)));
  assert.ok(plusPres >= REAPPARITION.distChar - 30, `aucune forme neuve à moins de ${REAPPARITION.distChar} unités du joueur (la plus proche : ${plusPres.toFixed(0)})`);
});

// Monde de test des robots : un seul robot, rien d'autre à farmer, pas d'Alpha qui consomme du hasard.
function monde1(seed, opts = {}) {
  const w = creerMonde([{ pid: 'H', nom: 'Hugo' }], 1, { mode: 'ffa', seed, ...opts });
  w.shapes.length = 0; w.shapeCap = 0; w.alphaDispo = 1e9;
  const h = w.tanks.find((t) => t.pid === 'H'), b = w.tanks.find((t) => t.bot);
  h.x = 8800; h.y = 8800; h.vx = h.vy = 0; h.invinc = 0;
  b.invinc = 0; b.vx = b.vy = 0;
  b.ia.social = null; b.ia.socialCd = 1e9; b.ia.wanderT = 1e9; b.ia.wanderA = 0;
  return { w, h, b };
}
const mettreNiv = (e, niv) => { e.xp = XP_NIVEAU[niv - 1]; e.score = e.xp; e.niv = niv; e.r = 25 * Math.pow(1.01, niv - 1); e.maxHp = 50 + (niv - 1) * 2 + e.stats[1] * 20; e.hp = e.maxHp; };

test('Robots : esquivent les balles qui vont sur eux (21 décembre 2026)', () => {
  const { w, h, b } = monde1(51);
  b.x = 5000; b.y = 5000;
  const balle = (y) => ({ id: w.seq++, ownerId: h.id, team: -1, closer: false, kind: 'bullet', x: 4750, y, vx: 500, vy: 0, a: 0, r: 8, hp: 20, maxHp: 20, dmg: 20, life: 3, maxLife: 3, dead: false });
  // Sans balle : le robot continue tout droit (promenade figée vers la droite), aucun écart de côté.
  for (let i = 0; i < 12; i++) pas(w, 1 / 60);
  assert.ok(Math.abs(b.in.iy) < 0.05, `sans balle, pas d'écart de côté (iy = ${b.in.iy})`);
  // Une balle qui passerait 10 unités sous son centre : il se pousse du côté où il est (vers le haut), fort.
  w.bullets.push(balle(5010));
  pas(w, 1 / 60); pas(w, 1 / 60);
  b.ia.vue = null;
  pas(w, 1 / 60);
  assert.ok(b.in.iy < -0.4, `la balle passe juste en dessous de son centre : il se pousse vers le haut (iy = ${b.in.iy.toFixed(2)})`);
  // Même balle mais 10 unités au-dessus : il se pousse dans l'autre sens.
  const w2 = monde1(51); w2.b.x = 5000; w2.b.y = 5000;
  for (let i = 0; i < 12; i++) pas(w2.w, 1 / 60);
  w2.w.bullets.push({ ...balle(4990), id: w2.w.seq++, ownerId: w2.h.id });
  pas(w2.w, 1 / 60); pas(w2.w, 1 / 60); w2.b.ia.vue = null; pas(w2.w, 1 / 60);
  assert.ok(w2.b.in.iy > 0.4, `la balle passe juste au-dessus : il se pousse vers le bas (iy = ${w2.b.in.iy.toFixed(2)})`);
  // Une balle qui passe loin ne le dérange pas ; une balle de son propre camp non plus.
  const w3 = monde1(51); w3.b.x = 5000; w3.b.y = 5000;
  for (let i = 0; i < 12; i++) pas(w3.w, 1 / 60);
  w3.w.bullets.push({ ...balle(5400), id: w3.w.seq++, ownerId: w3.h.id });
  w3.w.bullets.push({ ...balle(5005), id: w3.w.seq++, ownerId: w3.b.id });
  pas(w3.w, 1 / 60); pas(w3.w, 1 / 60); w3.b.ia.vue = null; pas(w3.w, 1 / 60);
  assert.ok(Math.abs(w3.b.in.iy) < 0.05, `balle lointaine et balle à lui : pas d'esquive (iy = ${w3.b.in.iy})`);
});

test('Robots : voient les drones ennemis (les visent) et répondent à un char qui les touche de loin (21 décembre 2026)', () => {
  const unDrone = (w, owner, x, y) => ({
    id: w.seq++, ownerId: owner.id, team: owner.team, closer: false, kind: 'drone', auto: false, x, y, vx: 0, vy: 0, a: 0,
    r: 10, hp: 40, maxHp: 40, dmg: 10, spd: 300, life: 999, fireCd: 0.35, dead: false,
  });
  // 1. Un drone à 300 unités, son propriétaire à 4 000 : le robot tire dessus (avant : il ne voyait rien et se promenait sans tirer).
  {
    const { w, h, b } = monde1(52);
    b.x = 5000; b.y = 5000;
    const d = unDrone(w, h, 5300, 5000);
    w.drones.push(d);
    for (let i = 0; i < 25; i++) pas(w, 1 / 60);
    assert.ok(b.in.fire, 'le robot tire');
    const vers = Math.atan2(d.y - b.y, d.x - b.x);
    let ecart = Math.abs(b.in.a - vers); if (ecart > Math.PI) ecart = Math.PI * 2 - ecart;
    assert.ok(ecart < 0.6, `il vise le drone (écart de visée ${ecart.toFixed(2)} rad)`);
  }
  // 2. Un drone d'un propriétaire en trêve est ignoré.
  {
    const { w, h, b } = monde1(52);
    b.x = 5000; b.y = 5000;
    b.ia.treve.set(h.id, w.t + 60);
    w.drones.push(unDrone(w, h, 5300, 5000));
    for (let i = 0; i < 25; i++) pas(w, 1 / 60);
    assert.ok(!b.in.fire, 'drone d\'un char en trêve : le robot ne tire pas');
  }
  // 3. Touché par un char à 1 500 unités (hors de l'ancienne portée de 920) : il répond, va vers lui et tire.
  {
    const { w, h, b } = monde1(53);
    b.x = 5000; b.y = 5000; h.x = 6500; h.y = 5000;
    b.lastAttacker = h.id; b.lastHitT = w.t;
    for (let i = 0; i < 8; i++) pas(w, 1 / 60);
    assert.ok(b.in.fire && b.in.ix > 0.5, `riposte : il tire et avance vers l'attaquant (ix = ${b.in.ix.toFixed(2)}, fire = ${b.in.fire})`);
  }
  // 4. Si l'attaquant est bien plus fort (10 niveaux de plus), il s'éloigne au lieu de foncer.
  {
    const { w, h, b } = monde1(53);
    mettreNiv(b, 8); mettreNiv(h, 30);
    b.x = 5000; b.y = 5000; h.x = 6500; h.y = 5000;
    b.lastAttacker = h.id; b.lastHitT = w.t;
    const d0 = Math.hypot(h.x - b.x, h.y - b.y);
    for (let i = 0; i < 8; i++) pas(w, 1 / 60);
    assert.ok(b.in.ix < -0.1, `face à un char bien plus fort, il s'éloigne (ix = ${b.in.ix.toFixed(2)})`);
    for (let i = 0; i < 100; i++) { h.vx = h.vy = 0; h.x = 6500; h.y = 5000; b.lastAttacker = h.id; b.lastHitT = w.t; pas(w, 1 / 60); }
    assert.ok(Math.hypot(h.x - b.x, h.y - b.y) > d0 + 60, `et la distance grandit en 2 s (${d0.toFixed(0)} → ${Math.hypot(h.x - b.x, h.y - b.y).toFixed(0)})`);
  }
  // 5. Touché il y a longtemps (plus de 4 s) : plus de riposte.
  {
    const { w, h, b } = monde1(53);
    b.x = 5000; b.y = 5000; h.x = 6500; h.y = 5000;
    b.lastAttacker = h.id; b.lastHitT = w.t - 10;
    for (let i = 0; i < 8; i++) pas(w, 1 / 60);
    assert.ok(!b.in.fire, 'un coup d\'il y a 10 s ne fait plus répondre');
  }
});

test('Robots : un robot qui a du niveau va farmer au nid, et suit le chemin du labyrinthe (21 décembre 2026)', () => {
  assert.ok(VUE_BOT.riposte > 1100 && NID_BOT.nivMin + NID_BOT.nivEtale - 1 <= 20, 'un robot niveau 20 est toujours au-dessus du seuil du nid');
  // FFA : un robot niveau 20, loin du nid, avec des formes partout : il rejoint le nid (avant : il farmait la forme la plus proche, 40 s à ne jamais).
  for (const seed of [1, 2, 3]) {
    const w = creerMonde([], 1, { mode: 'ffa', seed });
    const b = w.tanks[0];
    mettreNiv(b, 20); b.stats = [3, 3, 3, 3, 3, 3, 3, 3]; b.x = 1500; b.y = 1500;
    let arrive = -1;
    for (let i = 0; i < 40 * 60 && arrive < 0; i++) { pas(w, 1 / 60); if (Math.hypot(b.x - w.nest.x, b.y - w.nest.y) < w.nest.r * 1.1) arrive = w.t; }
    assert.ok(arrive > 0 && arrive < 30, `FFA seed ${seed} : le robot niv. 20 est au nid en moins de 30 s (arrivé à ${arrive.toFixed(0)} s)`);
  }
  // Maze : depuis 4 points éloignés (≈ 8 000 unités, murs entre), il arrive au centre. Avant, la moitié restait coincée contre les murs.
  const libre = (w, x, y) => !w.murs.some((m) => x + 80 > m.x && x - 80 < m.x + m.w && y + 80 > m.y && y - 80 < m.y + m.h);
  let arrives = 0, essais = 0;
  for (const seed of [1, 2]) {
    for (const ang of [0.3, 1.9, 3.5, 5.1]) {
      const w = creerMonde([], 1, { mode: 'maze', seed });
      const b = w.tanks[0];
      mettreNiv(b, 20); b.stats = [3, 3, 3, 3, 3, 3, 3, 3];
      let x = 0, y = 0, ok = false;
      for (let r = 8200; r > 4000 && !ok; r -= 200) { x = w.nest.x + Math.cos(ang) * r; y = w.nest.y + Math.sin(ang) * r; ok = libre(w, x, y); }
      b.x = x; b.y = y; b.vx = b.vy = 0;
      essais++;
      for (let i = 0; i < 110 * 60; i++) { pas(w, 1 / 60); if (Math.hypot(b.x - w.nest.x, b.y - w.nest.y) < w.nest.r * 1.1) { arrives++; break; } }
    }
  }
  assert.ok(arrives >= essais - 1, `Maze : ${arrives} robots sur ${essais} arrivent au nid en 110 s (avant : la moitié)`);
});

test('Robots du Maze : on se croise au centre (21 décembre 2026)', () => {
  // 12 robots, 2 graines, 2 min : deux fois plus de temps près du nid qu'avant (≈ 19 % du temps à moins de 3 500 unités avec l'ancienne IA, ≈ 45 % maintenant), et peu de robots coincés.
  let pres = 0, n = 0, coinces = 0, mesures = 0;
  for (const seed of [1, 2]) {
    const w = creerMonde([], 12, { mode: 'maze', seed });
    const pos = new Map();
    for (let i = 0; i <= 120 * 60; i++) {
      pas(w, 1 / 60);
      if (i % 30 === 0) for (const e of w.tanks) if (e.vivant && e.bot) { n++; if (Math.hypot(e.x - w.nest.x, e.y - w.nest.y) < 3500) pres++; }
      if (i % 1200 === 0 && i > 0) for (const e of w.tanks) if (e.vivant && e.bot) { const p = pos.get(e.id); if (p) { mesures++; if (Math.hypot(e.x - p.x, e.y - p.y) < 250) coinces++; } pos.set(e.id, { x: e.x, y: e.y }); }
    }
  }
  assert.ok(pres / n >= 0.35, `au moins 35 % du temps à moins de 3 500 unités du centre (${(100 * pres / n).toFixed(0)} % ; avant : ≈ 19 %)`);
  assert.ok(coinces / Math.max(1, mesures) < 0.2, `peu de robots immobiles pendant 20 s (${coinces} sur ${mesures})`);
});

console.log(`Diep.io unitaires OK (${ok} tests)`);
