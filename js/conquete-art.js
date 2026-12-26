// La conquête : dessin de la carte (hexagones sur un canvas) et des personnages des joueurs (SVG de js/perso.js posés
// par-dessus, à leur place à chaque image).
// - Télé (toute la carte) : la carte est gardée dans un canvas à part (cache) ; seules les cases changées (journal du
//   monde : w.jr depuis la version déjà dessinée) y sont repeintes, puis le cache est recopié à chaque image.
// - Téléphone, PC (la carte autour de son personnage) : la caméra suit le personnage ; la carte est peinte en carreaux
//   (creerTuiles), seulement là où on regarde, à la finesse exacte de l'écran quelle que soit la taille de la carte.
// Le monde dessiné a la forme du monde de l'hôte (js/conquete-core.js) : W, H, own, tr, jv, jb, jr, e (k, x, y, vivant,
// mv, sens). Les couleurs, prénoms et personnages viennent de la vue (info.persos[k] = { nom, perso, couleur, bot }).
//   const c = creerCarte(boite); c.draw(w, info, dt); c.reagir(k, 'joie'); c.destroy();
import { R3, centreX, centreY, largeurMonde, hauteurMonde, couleurHex } from './conquete-core.js';
import { creerPerso, clePerso } from './perso.js';
import { setText } from './ui.js';
import { lireVariante } from './nappe.js';
import { effetPorte } from './effets.js';
import { ratioDessin } from './online/tele-qualite.js';
import { aplatir, etiquette } from './aplat.js';
import { creerTuiles } from './radeaux-cache.js';

// Couleurs de la carte d'origine (claires). La variante dessinée (nuit, Noël, Halloween) vient de js/nappe.js.
export const COULEURS = {
  dehors: '#cdd7ef',   // autour de la carte
  joint: '#dbe1f0',    // entre les hexagones
  vide: '#f6f8fd',     // case à personne
  vide2: '#eef2fa',    // case à personne (une sur trois, un peu plus foncée : la carte a du relief)
};
const NOIR = '#26114f';
// Sommets d'un hexagone « pointe en haut » de rayon 1.
const HX = [], HY = [];
for (let i = 0; i < 6; i++) { const a = Math.PI / 180 * (60 * i - 30); HX.push(Math.cos(a)); HY.push(Math.sin(a)); }
function hexa(ctx, x, y, r) {
  ctx.moveTo(x + HX[0] * r, y + HY[0] * r);
  for (let i = 1; i < 6; i++) ctx.lineTo(x + HX[i] * r, y + HY[i] * r);
  ctx.closePath();
}
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const melange = (a, b, t) => { const A = rgb(a), B = rgb(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`; };
const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** `fixe` : { w, h, dpr } = toile cachée filmée pour la télé (js/online/diffusion.js) : personnages et prénoms dessinés dans la toile. */
export function creerCarte(boite, { fixe = null } = {}) {
  const cv = document.createElement('canvas');
  cv.className = 'cq-cv';
  const calque = document.createElement('div');
  calque.className = 'cq-persos';
  boite.classList.add('cq-carte');
  boite.append(cv, calque);
  const ctx = cv.getContext('2d');
  let cache = null, cctx = null, cacheSc = 0, cacheW = null, vuJv = -1, vuPlein = -1, vuOwn = null, cacheCols = '';
  let largeur = 0, hauteur = 0, dpr = 1, besoinTaille = true, images = 0, lite = false, liteTaille = false, visible = false, cqT = '', cqF = '';
  // Téléphone / PC : la carte autour du personnage, en carreaux peints à la VRAIE finesse de l'écran (jamais une petite image de
  // toute la carte agrandie : plus il y avait de joueurs, plus la carte était grande et plus c'était flou).
  let mondeT = null, fin = 0, finAvant = 0, stable = 0; // fin : pixels par unité des carreaux ; finAvant : ceux de l'écran à l'image d'avant
  const tuiles = creerTuiles((g, x0, y0, x1, y1) => {
    const w = mondeT;
    g.fillStyle = C.dehors; g.fillRect(x0, y0, x1 - x0, y1 - y0);
    g.fillStyle = C.joint; g.fillRect(0, 0, largeurMonde(w.W), hauteurMonde(w.H));
    for (let r = Math.max(0, Math.floor((y0 - 2) / 1.5)); r < w.H && centreY(r) - 1 <= y1; r++) {
      for (let c = Math.max(0, Math.floor(x0 / R3) - 1); c < w.W && centreX(c, r) - 1 <= x1; c++) peindre(g, w, r * w.W + c, centreX(c, r), centreY(r), 1, fin);
    }
  });
  const cam = { x: 0, y: 0, sc: 0, suit: -1, pret: false };
  const persos = new Map(); // k → { box, svg, perso, nom, cle, vivant, x, y, mv, sens, coul }
  const flashs = []; // cases prises à l'instant : elles s'éclairent { i, t }
  const eclats = []; // petits hexagones quand un personnage perd { x, y, vx, vy, t, c }
  const teinte = new Map(); // couleurs mélangées (case + traînée)
  let couleurs = []; // k → #rrggbb
  let effets = []; // k → id de son effet cosmétique de La conquête (« pois », « etoile », « aura »), '' sinon (lot 3.5)
  let C = lireVariante().carte; // couleurs de la carte : variante courante (classique, nuit, Noël, Halloween)
  boite.style.background = C.dehors;

  function couleurDe(k) { return couleurs[k] || '#888888'; }
  function trace(a, b) { // couleur d'une case de traînée : la case teintée de la couleur de la traînée
    const cle = a + b;
    let c = teinte.get(cle);
    if (!c) { c = melange(a, b, 0.42); teinte.set(cle, c); }
    return c;
  }
  function vide(i, W) { const r = (i / W) | 0, c = i - r * W; return (c + 2 * r) % 3 === 0 ? C.vide2 : C.vide; }

  /** Peint une case (centre x, y, rayon r ; px = ce rayon en pixels, si le canvas est à une autre échelle). */
  function peindre(g, w, i, x, y, r, px = r) {
    const o = w.own[i], t = w.tr[i];
    const fond = o ? couleurDe(o - 1) : vide(i, w.W);
    g.fillStyle = t ? trace(fond, couleurDe(t - 1)) : fond;
    g.beginPath(); hexa(g, x, y, r * 0.93); g.fill();
    if (o && !t) { g.fillStyle = 'rgba(255,255,255,.16)'; g.beginPath(); hexa(g, x - r * 0.08, y - r * 0.1, r * 0.55); g.fill(); }
    // Effets de territoire (lot 3.5) : un petit motif clair sur chaque case du joueur, dessiné dans le cache de la carte
    // (immobile, repeint seulement avec la case). Pas sur de toutes petites cases : on ne le verrait pas.
    if (o && !t && px >= 4) {
      const ef = effets[o - 1];
      if (ef === 'pois') { g.fillStyle = 'rgba(255,255,255,.42)'; g.beginPath(); g.arc(x, y, r * 0.2, 0, Math.PI * 2); g.fill(); }
      else if (ef === 'etoile') {
        g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath();
        for (let n = 0; n < 8; n++) {
          const a = (Math.PI / 4) * n - Math.PI / 2, d = n % 2 ? r * 0.15 : r * 0.38;
          if (n) g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
        }
        g.closePath(); g.fill();
      }
    }
    if (t) { g.strokeStyle = couleurDe(t - 1); g.lineWidth = Math.max(r / px, r * 0.1); g.beginPath(); hexa(g, x, y, r * 0.74); g.stroke(); }
  }

  const finesse = () => (fixe ? fixe.dpr : ratioDessin(lite));
  function taille() {
    const r = fixe ? { width: fixe.w, height: fixe.h } : cv.getBoundingClientRect();
    dpr = finesse();   // mode allégé : pixels normaux (4 fois moins à peindre) ; télé : réglage automatique
    liteTaille = lite;
    visible = r.width >= 1 && r.height >= 1;
    largeur = Math.max(1, Math.round(r.width)); hauteur = Math.max(1, Math.round(r.height));
    const cw = Math.round(largeur * dpr), ch = Math.round(hauteur * dpr);
    if (cv.width !== cw) cv.width = cw;
    if (cv.height !== ch) cv.height = ch;
    besoinTaille = false; cacheSc = 0;
  }

  /** Toute la carte dans le cache, à l'échelle sc (px du canvas par unité). */
  function refaireCache(w, sc) {
    const Wm = largeurMonde(w.W), Hm = hauteurMonde(w.H);
    if (!cache) { cache = document.createElement('canvas'); cctx = cache.getContext('2d'); }
    cache.width = Math.max(1, Math.ceil(Wm * sc)); cache.height = Math.max(1, Math.ceil(Hm * sc));
    cctx.fillStyle = C.joint; cctx.fillRect(0, 0, cache.width, cache.height);
    for (let i = 0; i < w.own.length; i++) { const r = (i / w.W) | 0; peindre(cctx, w, i, centreX(i - r * w.W, r) * sc, centreY(r) * sc, sc); }
    cacheSc = sc; cacheW = w;
  }
  function repeindreCache(w, i) {
    const r = (i / w.W) | 0;
    if (mondeT) {
      const X = centreX(i - r * w.W, r), Y = centreY(r);
      tuiles.retoucher(X - 1, Y - 1.02, X + 1, Y + 1.02, (g) => { g.fillStyle = C.joint; g.beginPath(); hexa(g, X, Y, 1.02); g.fill(); peindre(g, w, i, X, Y, 1, fin); });
      return;
    }
    const x = centreX(i - r * w.W, r) * cacheSc, y = centreY(r) * cacheSc;
    cctx.fillStyle = C.joint; cctx.beginPath(); hexa(cctx, x, y, cacheSc * 1.02); cctx.fill();
    peindre(cctx, w, i, x, y, cacheSc);
  }

  /** Cases changées depuis la dernière image : cache repeint, cases prises qui s'éclairent. */
  function changements(w) {
    const N = w.W * w.H;
    const plein = w.plein || 0;
    if (!vuOwn || vuOwn.length !== N || w !== cacheW || plein !== vuPlein || w.jb > vuJv || vuJv > w.jv) {
      vuOwn = Uint8Array.from(w.own); vuJv = w.jv; vuPlein = plein;
      cacheSc = 0;
      return;
    }
    const vus = new Set();
    for (let n = (vuJv - w.jb) * 3; n < w.jr.length; n += 3) vus.add(w.jr[n]);
    for (const i of vus) {
      const o = w.own[i];
      if (o && o !== vuOwn[i] && !w.tr[i] && !lite && flashs.length < 600) flashs.push({ i, t: 0 });
      vuOwn[i] = o;
      if (cacheSc) repeindreCache(w, i);
    }
    vuJv = w.jv;
  }

  // ---------- Personnages ----------
  function persoDe(k, p) {
    let o = persos.get(k);
    const perso = { ...(p.perso || {}), couleur: p.couleur };
    const cle = clePerso(perso);
    if (!o) {
      const box = document.createElement('div'); box.className = 'cq-p';
      const corps = document.createElement('div'); corps.className = 'cq-corps';
      const nom = document.createElement('div'); nom.className = 'cq-nom';
      const fig = creerPerso({ perso, vivant: !lite && !fixe && !calme(), toucher: false, ombre: true, images: 30 });
      corps.append(fig.el); box.append(corps, nom); calque.append(box);
      o = { box, corps, perso: fig, nom, cle, texte: '', vivant: null, x: 0, y: 0, mv: -1, sens: 0, coul: '' };
      persos.set(k, o);
    } else if (o.cle !== cle) { o.cle = cle; o.perso.habiller(perso); }
    const texte = (p.chef ? '👑 ' : '') + (p.bot ? '🤖 ' : '') + (p.nom || '?');
    if (texte !== o.texte) { o.texte = texte; setText(o.nom, texte); }
    const c = couleurHex(p.couleur);
    if (c !== o.coul) { o.coul = c; o.nom.style.background = c; }
    o.box.classList.toggle('moi', !!p.moi);
    o.box.classList.toggle('chef', !!p.chef);   // le leader a une lueur (voir `chef` de conquete-core.js)
    // Effet « Aura brillante » (lot 3.5) : un halo dans sa couleur, posé par la feuille de style (`.cq-p[data-effet]`).
    const ef = p.bot ? '' : effetPorte(p.perso, 'conquete');
    const aura = ef === 'aura' ? 'aura' : '';
    if ((o.box.dataset.effet || '') !== aura) { if (aura) o.box.dataset.effet = aura; else delete o.box.dataset.effet; }
    if (aura && o.aura !== c) { o.aura = c; o.box.style.setProperty('--cq-aura', c); }
    return o;
  }

  function placerPersos(w, info, ox, oy, sc, dt) {
    const vus = new Set();
    for (const e of w.e) {
      const p = info.persos[e.k];
      if (!p) continue;
      vus.add(e.k);
      const o = persoDe(e.k, p);
      if (o.vivant !== e.vivant) {
        if (o.vivant && !e.vivant && !lite) for (let n = 0; n < 14; n++) {
          const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 5;
          eclats.push({ x: o.x, y: o.y - 0.8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 3, t: 0, c: couleurDe(e.k) });
        }
        if (!o.vivant && e.vivant && o.vivant !== null) o.perso.sauter();
        o.vivant = e.vivant;
        o.box.classList.toggle('mort', !e.vivant);
      }
      // Il regarde là où il va ; il marche quand il avance.
      const dx = e.x - o.x, dy = e.y - o.y;
      if (e.vivant && dt > 0 && Math.hypot(dx, dy) > 0.002) o.perso.regarder(Math.max(-1, Math.min(1, dx / (dt * 7))), Math.max(-1, Math.min(1, dy / (dt * 7))));
      const mv = e.vivant && e.mv ? 1 : 0;
      if (mv !== o.mv || e.sens !== o.sens) {
        if (!mv && o.mv === 1) o.perso.regarder(null); // arrêté : il regarde de nouveau autour de lui
        o.mv = mv; o.sens = e.sens; if (!lite) o.perso.marcher(mv ? 3.4 : 0, e.sens);
      }
      o.x = e.x; o.y = e.y;
      const px = (e.x - ox) * sc, py = (e.y + 0.45 - oy) * sc;
      if (fixe) { o.px = px; o.py = py; o.infos = p; continue; }
      o.box.style.transform = `translate3d(${px.toFixed(1)}px,${py.toFixed(1)}px,0)`;
      o.box.style.zIndex = String(Math.round(e.y * 10));
    }
    for (const [k, o] of persos) if (!vus.has(k)) { o.perso.destroy(); o.box.remove(); persos.delete(k); }
    if (fixe) dessinerPersos();
  }
  /** Personnages et prénoms dans la toile (vidéo pour la télé), ceux de devant par-dessus. */
  function dessinerPersos() {
    const liste = [...persos.values()].filter((o) => o.vivant && o.infos).sort((a, b) => a.y - b.y);
    const h = (parseFloat(cqT) * 218) / 186, l = (h * 74) / 218;
    for (const o of liste) {
      if (!o.aplat) o.aplat = aplatir(o.perso.el);
      ctx.setTransform(dpr, 0, 0, dpr, o.px * dpr, o.py * dpr);
      const halo = o.infos.chef ? '255,201,40' : o.box.dataset.effet ? '255,255,255' : '';
      if (halo) {
        const r = l * 2.4, d = ctx.createRadialGradient(0, -h * 0.48, 0, 0, -h * 0.48, r);
        d.addColorStop(0, `rgba(${halo},.9)`); d.addColorStop(0.75, `rgba(${halo},.5)`); d.addColorStop(1, `rgba(${halo},0)`);
        ctx.fillStyle = d; ctx.beginPath(); ctx.arc(0, -h * 0.48, r, 0, Math.PI * 2); ctx.fill();
      }
      o.aplat.poser(ctx, -l / 2, -h, l, h);
      etiquette(ctx, o.infos.nom || '?', 0, 2, parseFloat(cqF), o.coul, !!o.infos.chef);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------- Image ----------
  function draw(w, info, dt = 0.016) {
    if (!w || !w.own) return;
    lite = !!info.lite;
    const carteC = lireVariante().carte;
    if (carteC !== C) { C = carteC; cacheSc = 0; boite.style.background = C.dehors; }   // autre nappe (minuit passé, autre thème) : cache de la carte refait
    couleurs = info.persos.map((p) => (p ? couleurHex(p.couleur) : '#888888'));
    effets = info.persos.map((p) => (p && !p.bot ? effetPorte(p.perso, 'conquete') : ''));
    if (lite !== liteTaille || finesse() !== dpr || (fixe && (fixe.w !== largeur || fixe.h !== hauteur))) besoinTaille = true;   // le mode allégé change la résolution : canvas et cache de la carte refaits
    if (besoinTaille || !largeur || !visible) taille();   // la taille n'est lue qu'au premier dessin, quand elle change (ResizeObserver) ou tant que la boîte est cachée
    if (!visible) return;                     // boîte cachée ou sans taille : rien à dessiner (et aucune lecture à chaque image)
    const Wm = largeurMonde(w.W), Hm = hauteurMonde(w.H);
    const suivre = info.suivre != null && info.suivre >= 0 ? w.e.find((e) => e.k === info.suivre) : null;
    let sc, ox, oy;
    if (suivre) {
      // Caméra qui suit son personnage : `vue` unités dans le plus petit côté de l'écran.
      sc = Math.min(largeur, hauteur) / (info.vue || 16);
      const vw = largeur / sc, vh = hauteur / sc;
      const marge = 1.5;
      const cx = Wm + 2 * marge <= vw ? Wm / 2 : Math.max(vw / 2 - marge, Math.min(Wm + marge - vw / 2, suivre.x));
      const cy = Hm + 2 * marge <= vh ? Hm / 2 : Math.max(vh / 2 - marge, Math.min(Hm + marge - vh / 2, suivre.y));
      if (!cam.pret || cam.suit !== info.suivre) { cam.x = cx; cam.y = cy; cam.pret = true; cam.suit = info.suivre; }
      else { const f = Math.min(1, dt * 9); cam.x += (cx - cam.x) * f; cam.y += (cy - cam.y) * f; }
      cam.sc = sc;
      ox = cam.x - vw / 2; oy = cam.y - vh / 2;
    } else {
      sc = Math.min(largeur / (Wm + 0.6), hauteur / (Hm + 0.6));
      ox = -(largeur / sc - Wm) / 2; oy = -(hauteur / sc - Hm) / 2;
      cam.pret = false; cam.suit = -1; cam.sc = sc; cam.x = Wm / 2; cam.y = Hm / 2;
    }
    const colsKey = couleurs.join(',') + '|' + effets.join(',');   // couleurs ET motifs de territoire : un changement refait le cache
    if (colsKey !== cacheCols) { cacheCols = colsKey; cacheSc = 0; }
    if (!!suivre !== !!mondeT) cacheSc = 0;   // on passe de toute la carte à son personnage (ou l'inverse)
    changements(w);
    const S = sc * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = C.dehors; ctx.fillRect(0, 0, cv.width, cv.height);
    // Carte gardée hors écran (seules les cases modifiées dans w.jr y sont repeintes) : toute la carte à la télé, des carreaux
    // autour du personnage ailleurs. Toujours à la finesse de l'écran : rien n'est agrandi.
    if (!suivre) {
      if (mondeT) { mondeT = null; tuiles.vider(); }
      if (!cacheSc || Math.abs(cacheSc - S) > 0.01) refaireCache(w, S);
      ctx.drawImage(cache, Math.round(-ox * S), Math.round(-oy * S));
    } else {
      if (cache) { cache.width = cache.height = 1; cache = null; }
      if (!cacheSc) { mondeT = w; cacheW = w; tuiles.refaire(); }
      // Pendant que le champ de vision change, les carreaux servent encore un peu (6 % d'écart au plus) ; dès qu'il est
      // stable, ils sont repeints à la finesse exacte.
      stable = Math.abs(S - finAvant) < 1e-6 ? stable + 1 : 0; finAvant = S;
      if (!fin || Math.abs(S / fin - 1) > 0.06 || (S !== fin && stable >= 4)) { fin = S; tuiles.echelle(S); }
      cacheSc = fin;
      tuiles.limite((Math.ceil(cv.width / 512) + 2) * (Math.ceil(cv.height / 512) + 2));
      ctx.setTransform(S, 0, 0, S, Math.round(-ox * S), Math.round(-oy * S));
      tuiles.poser(ctx, ox + largeur / sc / 2, oy + hauteur / sc / 2, 1, 0, largeur / sc / 2, hauteur / sc / 2, 2);
      tuiles.fin();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    // Cases prises à l'instant : elles s'éclairent puis reprennent leur couleur.
    if (flashs.length) {
      for (let n = flashs.length - 1; n >= 0; n--) {
        const f = flashs[n]; f.t += dt;
        if (f.t > 0.45) { flashs.splice(n, 1); continue; }
        const r = (f.i / w.W) | 0;
        ctx.fillStyle = `rgba(255,255,255,${(0.75 * (1 - f.t / 0.45)).toFixed(3)})`;
        ctx.beginPath(); hexa(ctx, (centreX(f.i - r * w.W, r) - ox) * S, (centreY(r) - oy) * S, S * 0.93 * (0.8 + f.t * 0.5)); ctx.fill();
      }
    }
    // Petits hexagones qui volent quand un personnage perd.
    for (let n = eclats.length - 1; n >= 0; n--) {
      const p = eclats[n]; p.t += dt;
      if (p.t > 0.7) { eclats.splice(n, 1); continue; }
      p.vy += 12 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
      ctx.globalAlpha = 1 - p.t / 0.7;
      ctx.fillStyle = p.c; ctx.strokeStyle = NOIR; ctx.lineWidth = Math.max(1, S * 0.05);
      ctx.beginPath(); hexa(ctx, (p.x - ox) * S, (p.y - oy) * S, S * 0.32); ctx.fill(); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // Personnage plus grand qu'une case : sur la carte entière (télé), les cases sont petites, il reste bien visible.
    const nextT = `${Math.max(22, sc * 1.95, Math.min(34, sc * 2.8)).toFixed(1)}px`;
    const nextF = `${Math.max(11, Math.min(18, sc * 0.62)).toFixed(1)}px`;
    if (nextT !== cqT) { cqT = nextT; calque.style.setProperty('--cq-t', cqT); }
    if (nextF !== cqF) { cqF = nextF; calque.style.setProperty('--cq-f', cqF); }
    placerPersos(w, info, ox, oy, sc, dt);
    images++;
  }

  /** Mini-carte (téléphone) : une case = un point de couleur, les personnages, le cadre de la vue. */
  let miniImg = null;
  function mini(c, w, info) {
    if (!w || !w.own || !c.isConnected) return;
    const g = c.getContext('2d');
    const W = w.W, H = w.H;
    if (!miniImg || miniImg.width !== W || miniImg.height !== H) miniImg = g.createImageData(W, H);
    const d = miniImg.data, cols = couleurs.map(rgb), vide = rgb(C.vide), joint = rgb(C.miniJoint);
    for (let i = 0; i < W * H; i++) {
      const o = w.own[i], t = w.tr[i];
      const v = t ? cols[t - 1] || joint : o ? cols[o - 1] || joint : vide;
      d[i * 4] = v[0]; d[i * 4 + 1] = v[1]; d[i * 4 + 2] = v[2]; d[i * 4 + 3] = t ? 170 : 255;
    }
    const tmp = mini.tmp || (mini.tmp = document.createElement('canvas'));
    if (tmp.width !== W) tmp.width = W;
    if (tmp.height !== H) tmp.height = H;
    tmp.getContext('2d').putImageData(miniImg, 0, 0);
    g.imageSmoothingEnabled = false;
    g.clearRect(0, 0, c.width, c.height);
    g.drawImage(tmp, 0, 0, c.width, c.height);
    const sx = c.width / largeurMonde(W), sy = c.height / hauteurMonde(H);
    for (const e of w.e) {
      if (!e.vivant) continue;
      const moi = e.k === info.suivre, pi = info.persos[e.k];
      if (pi && pi.chef) {   // le leader : un anneau d'or autour de son point
        g.strokeStyle = NOIR; g.lineWidth = 4.5; g.beginPath(); g.arc(e.x * sx, e.y * sy, moi ? 6.5 : 5.2, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = '#ffc928'; g.lineWidth = 2.4; g.beginPath(); g.arc(e.x * sx, e.y * sy, moi ? 6.5 : 5.2, 0, Math.PI * 2); g.stroke();
      }
      g.fillStyle = moi ? '#fff' : NOIR; g.strokeStyle = moi ? NOIR : '#fff'; g.lineWidth = 1.5;
      g.beginPath(); g.arc(e.x * sx, e.y * sy, moi ? 4 : 2.6, 0, Math.PI * 2); g.fill(); g.stroke();
    }
  }

  return {
    el: boite, cv,
    draw, mini,
    resize() { besoinTaille = true; },
    /** Réaction d'un personnage : 'joie' (il saute) ou 'triste' (il fait la tête). */
    reagir(k, quoi) { const o = persos.get(k); if (!o) return; if (quoi === 'joie') o.perso.sauter(); else if (quoi === 'triste') o.perso.triste(); },
    /** Pour les tests : ce qui est dessiné. */
    etat: () => ({ images, sc: cam.sc, suit: cam.suit, cam: { x: cam.x, y: cam.y }, cache: !!cacheSc, finesse: { carte: cacheSc, ecran: cam.sc * dpr, tuiles: tuiles.etat() }, version: vuJv, persos: persos.size,
      vivants: [...persos.values()].filter((o) => o.vivant).length, flashs: flashs.length, largeur, hauteur,
      effets: effets.slice(), auras: [...persos.values()].filter((o) => o.box.dataset.effet === 'aura').length, carte: C.vide }),
    destroy() { for (const o of persos.values()) o.perso.destroy(); persos.clear(); calque.remove(); cv.remove(); },
  };
}
