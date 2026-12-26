// Slither.io : dessin de la nappe de pique-nique, des condiments, des saucisses souples (Canvas 2D) et des têtes
// personnalisées (SVG de js/perso.js posés sans couture sur l'avant de chaque saucisse, toujours à l'endroit).
// - Télé (toute la nappe 240 × 135) : vue d'ensemble, têtes légèrement agrandies pour rester lisibles.
// - Téléphone / Local : caméra qui suit sa saucisse sur la nappe toroïdale (traversée des bords sans aucune coupure),
//   champ de vision qui s'élargit en douceur quand la saucisse grandit, mini-carte en haut à droite.
//   const a = creerArene(boite); a.draw(w, info, dt); a.reagir(k, 'joie'); a.exploser(x, y, c); a.destroy();
import { REGLAGES, rayonDe, couleurHex, wrapX, wrapY, diffX, diffY } from './slither-core.js';
import { creerPerso, clePerso, chargerPieces } from './perso.js';
import { setText } from './ui.js';
import { lireVariante } from './nappe.js';
import { effetPorte } from './effets.js';
import { ratioDessin } from './online/tele-qualite.js';
import { aplatir, etiquette } from './aplat.js';

const INK = '#1c1528';
// Couleurs de la nappe : voir js/nappe.js (classique, nuit, Noël, Halloween ; relues une fois par seconde).

const calme = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Étoile à 4 branches de rayon r centrée en (x, y) (effet « Traînée d'étoiles »). */
function etoile4(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i - Math.PI / 2, d = i % 2 ? r * 0.38 : r;
    if (i) ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); else ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
}

/** Retire habits et collier : la saucisse garde toute sa tête personnalisée (cheveux, chapeau, yeux, barbe, bouche, oreilles). */
export function sansHabits(p, couleur) {
  const out = p && typeof p === 'object' ? { ...p } : {};
  delete out.habits;
  delete out.cou;
  if (couleur) out.couleur = couleur;
  return out;
}

/** Cache le corps et les pieds du SVG de creerPerso : il ne reste que les yeux et les accessoires de tête. */
function isolerTete(svg) {
  svg.setAttribute('overflow', 'visible');
  const coul = svg.querySelector('.perso-couleur');
  if (coul && coul.parentNode) {
    const corpsG = coul.parentNode;
    corpsG.style.display = 'none';
    // Les deux pieds sont juste avant le groupe corps dans creerPerso (pieds, corps, gDerriere, yeux…).
    let p = corpsG.previousElementSibling;
    while (p) { p.style.display = 'none'; p = p.previousElementSibling; }
  }
}

/** `fixe` : { w, h, dpr } = toile cachée filmée pour la télé (js/online/diffusion.js) : têtes et prénoms dessinés dans la toile. */
export function creerArene(boite, { fixe = null } = {}) {
  chargerPieces();
  const cv = document.createElement('canvas');
  cv.className = 'sl-cv';
  const calque = document.createElement('div');
  calque.className = 'sl-tetes';
  boite.classList.add('sl-arene');
  boite.append(cv, calque);
  const ctx = cv.getContext('2d');

  let largeur = 0, hauteur = 0, dpr = 1, besoinTaille = true, images = 0, lite = false, liteTaille = false;
  const cam = { x: REGLAGES.W / 2, y: REGLAGES.H / 2, sc: 10, suit: -1, pret: false, viv: false };
  const tetes = new Map(); // k -> { box, wrap, perso, nom, cle, texte, coul, vivant, ang, tilt, lookT, vis, wCss, nomTop, nomFs, z, op }
  const eclats = []; // particules d'explosion { x, y, vx, vy, t, r, c }
  let pat = null, patPasPx = 0;
  let effetsVus = []; // saucisses dessinées avec un effet cosmétique à la dernière image : { k, effet } (tests)
  let nappe = lireVariante().nappe;   // variante courante de la nappe (classique, nuit, Noël, Halloween)
  boite.style.background = nappe.fond;
  /** La variante a changé (minuit passé, autre thème) : le motif vichy en cache est refait. */
  function majNappe() {
    const n = lireVariante().nappe;
    if (n !== nappe) { nappe = n; pat = null; boite.style.background = n.fond; }
  }

  const finesse = () => (fixe ? fixe.dpr : ratioDessin(lite));
  function taille() {
    const r = fixe ? { width: fixe.w, height: fixe.h } : cv.getBoundingClientRect();
    dpr = finesse();   // mode allégé : pixels normaux (4 fois moins à peindre) ; télé : réglage automatique
    liteTaille = lite;
    largeur = Math.max(1, Math.round(r.width));
    hauteur = Math.max(1, Math.round(r.height));
    cv.width = Math.round(largeur * dpr);
    cv.height = Math.round(hauteur * dpr);
    besoinTaille = false;
  }

  function teteDe(k, p) {
    let o = tetes.get(k);
    const perso = sansHabits(p.perso, p.couleur);
    const cle = clePerso(perso);
    if (!o) {
      const box = document.createElement('div'); box.className = 'sl-h';
      const wrap = document.createElement('div'); wrap.className = 'sl-h-svg';
      const nom = document.createElement('div'); nom.className = 'sl-nom';
      const fig = creerPerso({ perso, saut: false, toucher: false, vivant: !lite && !fixe && !calme(), repos: true });
      isolerTete(fig.el);
      wrap.append(fig.el);
      box.append(wrap, nom);
      calque.append(box);
      o = { box, wrap, perso: fig, nom, cle, texte: '', coul: '', vivant: null, ang: 0, tilt: 0, lookT: 0, vis: true, wCss: '', nomTop: '', nomFs: '', z: '', op: '' };
      tetes.set(k, o);
    } else if (o.cle !== cle) {
      o.cle = cle;
      o.perso.habiller(perso);
    }
    const texte = (p.bot ? '🤖 ' : '') + (p.nom || '?');
    if (texte !== o.texte) { o.texte = texte; setText(o.nom, texte); }
    const c = couleurHex(p.couleur);
    if (c !== o.coul) { o.coul = c; o.nom.style.background = c; }
    o.box.classList.toggle('moi', !!p.moi);
    return o;
  }

  // ---------------- Nappe de pique-nique (motif vichy mis en cache : 1 seul dessin par image) ----------------
  function motifNappe(pasPx) {
    const p = Math.max(8, Math.round(pasPx));
    if (pat && Math.abs(p - patPasPx) < 1) return pat;
    patPasPx = p;
    const tile = document.createElement('canvas');
    tile.width = p * 2; tile.height = p * 2;
    const g = tile.getContext('2d');
    g.fillStyle = nappe.fond; g.fillRect(0, 0, p * 2, p * 2);
    g.fillStyle = nappe.bande;
    g.fillRect(0, 0, p, p * 2);
    g.fillRect(0, 0, p * 2, p);
    g.fillStyle = nappe.croix;
    g.fillRect(0, 0, p, p);
    pat = ctx.createPattern(tile, 'repeat');
    return pat;
  }

  function dessinerNappe(w, sc, ox, oy, suivre) {
    const S = sc * dpr;
    const pas = 4; // taille d'un carreau en unités du monde
    const p = motifNappe(pas * S);
    const scale = (pas * S) / patPasPx;
    if (p && p.setTransform && typeof DOMMatrix !== 'undefined') {
      const m = new DOMMatrix();
      m.translateSelf(-ox * S, -oy * S);
      m.scaleSelf(scale, scale);
      p.setTransform(m);
      ctx.fillStyle = p;
      ctx.fillRect(0, 0, cv.width, cv.height);
    } else {
      ctx.fillStyle = nappe.fond;
      ctx.fillRect(0, 0, cv.width, cv.height);
    }

    // En mode télé, cadre extérieur plus doux autour de la nappe 16:9 si l'écran a un autre ratio.
    if (!suivre) {
      const x0 = -ox * S, y0 = -oy * S, ww = w.W * S, hh = w.H * S;
      ctx.fillStyle = nappe.fond;
      if (x0 > 0) { ctx.fillRect(0, 0, x0, cv.height); ctx.fillRect(x0 + ww, 0, cv.width - (x0 + ww), cv.height); }
      if (y0 > 0) { ctx.fillRect(0, 0, cv.width, y0); ctx.fillRect(0, y0 + hh, cv.width, cv.height - (y0 + hh)); }
    }

    // Couture discrète aux limites de boucle (x = 0, y = 0) pour sentir les bords sans mur.
    ctx.save();
    ctx.strokeStyle = nappe.fil;
    ctx.lineWidth = Math.max(2, S * 0.22);
    ctx.setLineDash([Math.max(8, S * 1.1), Math.max(6, S * 0.8)]);
    if (suivre) {
      const bx = (cam.x + diffX(cam.x, 0, w.W) - ox) * S;
      const by = (cam.y + diffY(cam.y, 0, w.H) - oy) * S;
      if (bx > -10 && bx < cv.width + 10) { ctx.beginPath(); ctx.moveTo(bx, 0); ctx.lineTo(bx, cv.height); ctx.stroke(); }
      if (by > -10 && by < cv.height + 10) { ctx.beginPath(); ctx.moveTo(0, by); ctx.lineTo(cv.width, by); ctx.stroke(); }
    } else {
      ctx.strokeRect(-ox * S, -oy * S, w.W * S, w.H * S);
    }
    ctx.restore();
  }

  // ---------------- Condiments & festins ----------------
  function dessinerNourriture(w, sc, ox, oy, suivre) {
    const S = sc * dpr;
    const t = w.t || 0;
    const lw = Math.max(1.2, S * 0.09);
    const vw = largeur / sc, vh = hauteur / sc;
    const minR = suivre ? 2.5 * dpr : 2.2 * dpr;

    for (let i = 0; i < w.f.length; i++) {
      const f = w.f[i];
      let wx = f.x, wy = f.y;
      if (suivre) {
        const dx = diffX(cam.x, f.x, w.W), dy = diffY(cam.y, f.y, w.H);
        if (Math.abs(dx) > vw * 0.56 || Math.abs(dy) > vh * 0.56) continue;
        wx = cam.x + dx; wy = cam.y + dy;
      }
      const sx = (wx - ox) * S, sy = (wy - oy) * S;
      const pulse = !lite && f.k >= 7 ? 1 + 0.1 * Math.sin(t * 6 + f.id) : 1;
      const r = Math.max(minR, f.r * S * pulse);

      if (f.k === 7) {
        // Festin d'une saucisse éliminée : bille lumineuse colorée avec halo.
        const col = couleurHex(f.c);
        if (!lite) {
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.25;
          ctx.beginPath(); ctx.arc(sx, sy, r * 1.55, 0, Math.PI * 2); ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.55)';
        ctx.beginPath(); ctx.arc(sx - r * 0.3, sy - r * 0.3, r * 0.3, 0, Math.PI * 2); ctx.fill();
      } else if (f.k === 8) {
        // Miette de boost.
        ctx.fillStyle = couleurHex(f.c); ctx.strokeStyle = INK; ctx.lineWidth = lw * 0.85;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (f.k === 3 && r > 4) {
        // Mini-frite dorée.
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate((f.id * 1.3) % Math.PI);
        ctx.fillStyle = '#ffcb47'; ctx.strokeStyle = INK; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.roundRect(-r * 1.25, -r * 0.42, r * 2.5, r * 0.84, r * 0.32);
        ctx.fill(); ctx.stroke();
        ctx.restore();
      } else if (f.k === 5 && r > 4) {
        // Morceau de fromage.
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate((f.id * 0.9) % (Math.PI * 2));
        ctx.fillStyle = '#ffd54f'; ctx.strokeStyle = INK; ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(0, -r * 1.05); ctx.lineTo(r * 1.05, r * 0.85); ctx.lineTo(-r * 1.05, r * 0.85);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#e09e1a';
        ctx.beginPath(); ctx.arc(-r * 0.15, r * 0.25, r * 0.22, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (f.k === 4) {
        // Tomate cerise.
        ctx.fillStyle = '#ff3b47'; ctx.strokeStyle = INK; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (r > 3.5) {
          ctx.fillStyle = '#38b549';
          ctx.beginPath(); ctx.arc(sx, sy - r * 0.82, r * 0.35, 0, Math.PI * 2); ctx.fill();
        }
      } else if (f.k === 6) {
        // Olive verte à piment rouge.
        ctx.fillStyle = '#6db33f'; ctx.strokeStyle = INK; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.ellipse(sx, sy, r * 1.08, r * 0.82, (f.id % 5) * 0.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (r > 3.5) {
          ctx.fillStyle = '#e53935';
          ctx.beginPath(); ctx.arc(sx, sy, r * 0.3, 0, Math.PI * 2); ctx.fill();
        }
      } else {
        // Gouttes de sauces : 0 ketchup, 1 moutarde, 2 mayo.
        const col = f.k === 0 ? '#e63338' : f.k === 1 ? '#f5b800' : '#fffdf6';
        ctx.fillStyle = col; ctx.strokeStyle = INK; ctx.lineWidth = lw;
        ctx.beginPath(); ctx.arc(sx, sy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        if (r > 3.5) {
          ctx.fillStyle = f.k === 2 ? 'rgba(210,190,160,.4)' : 'rgba(255,255,255,.5)';
          ctx.beginPath(); ctx.arc(sx - r * 0.28, sy - r * 0.28, r * 0.26, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  /** Gourmandises dorées fuyardes qui brillent et laissent un petit sillage quand elles fuient. */
  function dessinerProies(w, sc, ox, oy, suivre) {
    const proies = w.proies;
    if (!proies || !proies.length) return;
    const S = sc * dpr;
    const t = w.t || 0;
    const vw = largeur / sc, vh = hauteur / sc;
    const lw = Math.max(1.2, S * 0.1);
    for (let i = 0; i < proies.length; i++) {
      const pr = proies[i];
      let wx = pr.x, wy = pr.y;
      if (suivre) {
        const dx = diffX(cam.x, pr.x, w.W), dy = diffY(cam.y, pr.y, w.H);
        if (Math.abs(dx) > vw * 0.58 || Math.abs(dy) > vh * 0.58) continue;
        wx = cam.x + dx; wy = cam.y + dy;
      }
      const sx = (wx - ox) * S, sy = (wy - oy) * S;
      const pulse = !lite ? 1 + 0.14 * Math.sin(t * 8 + pr.id) : 1;
      const r = Math.max(suivre ? 4.5 * dpr : 3.5 * dpr, (pr.r || 0.66) * S * pulse);
      ctx.save();
      ctx.translate(sx, sy);
      if (pr.fuit && !lite) {
        ctx.save();
        ctx.rotate(pr.ang || 0);
        ctx.strokeStyle = 'rgba(255, 226, 92, 0.72)';
        ctx.lineCap = 'round';
        ctx.lineWidth = Math.max(1.4, r * 0.24);
        for (const dy of [-0.55, 0, 0.55]) {
          ctx.beginPath();
          ctx.moveTo(-r * 1.15, r * dy);
          ctx.lineTo(-r * (1.95 + 0.35 * Math.sin(t * 18 + dy * 4)), r * dy);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (!lite) {
        ctx.fillStyle = pr.fuit ? 'rgba(255, 232, 92, 0.42)' : 'rgba(255, 210, 64, 0.28)';
        ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2); ctx.fill();
      }
      ctx.rotate(t * (pr.fuit ? 3.5 : 1.4) + pr.id);
      ctx.fillStyle = '#ffe14d';
      ctx.strokeStyle = INK;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = (k * Math.PI) / 5;
        const rad = k % 2 === 0 ? r * 1.12 : r * 0.58;
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff9d6';
      ctx.beginPath(); ctx.arc(-r * 0.18, -r * 0.18, r * 0.28, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  // ---------------- Corps de saucisse + petits pieds qui gigotent ----------------
  /** Découpe une liste de points en segments continus (en mode télé) ou la déroule sans coupure (en mode suivi). */
  function segmentsDe(w, pts, suivre) {
    if (!pts || !pts.length) return [];
    if (suivre) {
      const run = [];
      let ux = cam.x + diffX(cam.x, pts[0][0], w.W);
      let uy = cam.y + diffY(cam.y, pts[0][1], w.H);
      run.push([ux, uy]);
      for (let i = 1; i < pts.length; i++) {
        ux += diffX(pts[i - 1][0], pts[i][0], w.W);
        uy += diffY(pts[i - 1][1], pts[i][1], w.H);
        run.push([ux, uy]);
      }
      return [run];
    }
    // Mode télé (carte entière) : coupe la courbe à chaque traversée de bord.
    const runs = [];
    let cur = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const dx = Math.abs(pts[i][0] - pts[i - 1][0]), dy = Math.abs(pts[i][1] - pts[i - 1][1]);
      if (dx > w.W * 0.35 || dy > w.H * 0.35) {
        runs.push(cur);
        cur = [pts[i]];
      } else {
        cur.push(pts[i]);
      }
    }
    runs.push(cur);
    return runs;
  }

  function tracerChemin(run, ox, oy, S) {
    // Tracé de la queue vers la tête pour que l'avant passe toujours devant l'arrière.
    const n = run.length;
    ctx.beginPath();
    const x0 = (run[n - 1][0] - ox) * S, y0 = (run[n - 1][1] - oy) * S;
    ctx.moveTo(x0, y0);
    if (n === 1) { ctx.lineTo(x0 + 0.01, y0); return; }
    if (n === 2) { ctx.lineTo((run[0][0] - ox) * S, (run[0][1] - oy) * S); return; }
    let prevX = x0, prevY = y0;
    for (let i = n - 2; i > 0; i--) {
      const cx = (run[i][0] - ox) * S, cy = (run[i][1] - oy) * S;
      if (Math.hypot(cx - prevX, cy - prevY) < 0.8) continue;
      const nx = (run[i - 1][0] - ox) * S, ny = (run[i - 1][1] - oy) * S;
      const mx = (cx + nx) * 0.5, my = (cy + ny) * 0.5;
      ctx.quadraticCurveTo(cx, cy, mx, my);
      prevX = mx; prevY = my;
    }
    ctx.lineTo((run[0][0] - ox) * S, (run[0][1] - oy) * S);
  }

  /** Deux petits pieds noirs qui gigotent tout au bout de la queue (tangente lissée sur ≥ 0,45 u : zéro tremblement). */
  function dessinerPieds(run, rPx, t, boost, k, ox, oy, S) {
    if (run.length < 2) return;
    const n = run.length;
    const end = run[n - 1];
    let ref = run[n - 2];
    for (let i = n - 2; i >= 0; i--) {
      ref = run[i];
      if (Math.hypot(end[0] - ref[0], end[1] - ref[1]) >= 0.45) break;
    }
    const tx = (end[0] - ox) * S, ty = (end[1] - oy) * S;
    const px = (ref[0] - ox) * S, py = (ref[1] - oy) * S;
    // Direction vers l'arrière de la queue.
    const ang = Math.atan2(ty - py, tx - px);
    const freq = boost ? 22 : 11;
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(ang);
    ctx.fillStyle = '#0e0c14';
    for (const side of [-1, 1]) {
      const kick = Math.sin(t * freq + k * 1.7 + (side > 0 ? Math.PI : 0));
      const lx = rPx * (0.82 + 0.28 * kick);
      const ly = side * rPx * 0.46;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(side * (0.28 + 0.25 * kick));
      // Petite jambe + pied arrondi noir.
      ctx.beginPath();
      ctx.ellipse(rPx * 0.22, 0, rPx * 0.34, rPx * 0.19, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function dessinerSaucisse(w, e, colHex, sc, ox, oy, suivre, effet = '') {
    if (!e.vivant || !e.pts || !e.pts.length) return;
    const S = sc * dpr;
    const r = rayonDe(e.taille);
    const rPx = Math.max(suivre ? 5 * dpr : 4.2 * dpr, r * S);
    const contour = Math.max(2 * dpr, rPx * 0.24);
    const runs = segmentsDe(w, e.pts, suivre);

    // En mode suivi, saute les saucisses entièrement hors écran.
    if (suivre) {
      const m = rPx * 4;
      let vis = false;
      for (const p of runs[0]) {
        const sx = (p[0] - ox) * S, sy = (p[1] - oy) * S;
        if (sx >= -m && sx <= cv.width + m && sy >= -m && sy <= cv.height + m) { vis = true; break; }
      }
      if (!vis) return;
    }

    if (effet) effetsVus.push({ k: e.k, effet, anime: effet === 'or' || !lite }); // anime : la partie animée est dessinée (coupée en mode allégé)
    ctx.save();
    if (e.inv > 0) ctx.globalAlpha = 0.55 + 0.35 * Math.sin((w.t || 0) * 18);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Petits pieds à la toute fin de la queue (dernier segment).
    dessinerPieds(runs[runs.length - 1], rPx, w.t || 0, e.boost, e.k, ox, oy, S);

    for (const run of runs) {
      const t = w.t || 0;
      const pulse = e.boost ? 0.5 + 0.5 * Math.sin(t * 14 + e.k) : 0;
      // 1. Halo de boost pulsant.
      if (e.boost && !lite) {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 224, 96, ${(0.38 + 0.28 * pulse).toFixed(2)})`;
        ctx.lineWidth = rPx * 2 + contour * (3.2 + 1.2 * pulse);
        tracerChemin(run, ox, oy, S);
        ctx.stroke();
        ctx.restore();
      }
      // 2. Ombre douce sous la saucisse.
      if (!lite) {
        ctx.save();
        ctx.translate(0, rPx * 0.28);
        ctx.strokeStyle = 'rgba(38, 17, 79, 0.16)';
        ctx.lineWidth = rPx * 2 + contour * 1.8;
        tracerChemin(run, ox, oy, S);
        ctx.stroke();
        ctx.restore();
      }
      // 2b. Effet « Contour doré » (lot 3.5) : un liseré doré autour du contour (léger : gardé en mode allégé).
      if (effet === 'or') {
        const liseré = Math.max(2.6 * dpr, rPx * 0.3);
        ctx.save();
        ctx.strokeStyle = '#a8690f';
        ctx.lineWidth = rPx * 2 + contour * 2 + liseré + 2 * dpr;
        tracerChemin(run, ox, oy, S);
        ctx.stroke();
        ctx.strokeStyle = '#ffd24a';
        ctx.lineWidth = rPx * 2 + contour * 2 + liseré;
        tracerChemin(run, ox, oy, S);
        ctx.stroke();
        ctx.restore();
      }
      // 3. Gros contour noir épais (signature visuelle du perso saucisse).
      ctx.strokeStyle = nappe.contour;
      ctx.lineWidth = rPx * 2 + contour * 2;
      tracerChemin(run, ox, oy, S);
      ctx.stroke();

      // 4. Corps coloré continu.
      ctx.strokeStyle = colHex;
      ctx.lineWidth = rPx * 2;
      tracerChemin(run, ox, oy, S);
      ctx.stroke();

      // 4b. Onde lumineuse qui parcourt la saucisse pendant le boost.
      if (e.boost && !lite) {
        ctx.save();
        const pasOnde = Math.max(16 * dpr, rPx * 2.6);
        ctx.setLineDash([pasOnde * 0.42, pasOnde * 0.58]);
        ctx.lineDashOffset = t * pasOnde * 4.2;
        ctx.strokeStyle = `rgba(255, 248, 195, ${(0.46 + 0.28 * pulse).toFixed(2)})`;
        ctx.lineWidth = rPx * 1.38;
        tracerChemin(run, ox, oy, S);
        ctx.stroke();
        ctx.restore();
      }

      // 4c. Effet « Onde arc-en-ciel » (lot 3.5) : trois ondes de teintes différentes qui se suivent le long du corps ;
      // la teinte tourne (fixe en animations réduites). Coupé en mode allégé.
      if (effet === 'arc' && !lite) {
        const pasOnde = Math.max(22 * dpr, rPx * 3);
        const fige = calme();
        for (let n = 0; n < 3; n++) {
          ctx.save();
          ctx.setLineDash([pasOnde / 3, (pasOnde * 2) / 3]);
          ctx.lineDashOffset = (fige ? 0 : t * pasOnde * 1.4) - (n * pasOnde) / 3;
          ctx.strokeStyle = `hsla(${Math.round(n * 120 + (fige ? 20 : (t * 70) % 360)) % 360}, 92%, 58%, 0.62)`;
          ctx.lineWidth = rPx * 1.35;
          tracerChemin(run, ox, oy, S);
          ctx.stroke();
          ctx.restore();
        }
      }

      // 5. Reflet brillant cartoon le long du dos.
      if (rPx > 5) {
        ctx.save();
        ctx.translate(-rPx * 0.14, -rPx * 0.2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = rPx * 0.52;
        tracerChemin(run, ox, oy, S);
        ctx.stroke();
        ctx.restore();
      }

      // 6. Effet « Traînée d'étoiles » (lot 3.5) : des étoiles qui scintillent sur la queue (leur place ne dépend que du
      // corps : aucun état gardé). Coupé en mode allégé, immobile en animations réduites.
      if (effet === 'etoiles' && !lite && run.length > 4 && rPx > 3) {
        const n = run.length, debut = Math.floor(n * 0.4), pasE = Math.max(2, Math.floor(n / 14));
        const fige = calme();
        ctx.save();
        ctx.fillStyle = '#fff3a6';
        ctx.strokeStyle = 'rgba(14, 12, 20, 0.55)';
        ctx.lineWidth = Math.max(1, rPx * 0.07);
        for (let i = debut; i < n; i += pasE) {
          const p = run[i];
          const tw = fige ? 1 : 0.55 + 0.45 * Math.sin(t * 6 + i * 1.9 + e.k);
          const r = rPx * (0.72 - 0.3 * ((i - debut) / Math.max(1, n - debut))) * tw;
          etoile4(ctx, (p[0] - ox) * S, (p[1] - oy) * S, r);
          ctx.fill(); ctx.stroke();
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // ---------------- Têtes personnalisées par-dessus (sans recalcul de mise en page inutile) ----------------
  function placerTetes(w, info, sc, ox, oy, suivre, dt) {
    const vus = new Set();
    const smoothTilt = 1 - Math.exp(-10 * dt);
    for (const e of w.e) {
      const p = info.persos[e.k];
      if (!p) continue;
      vus.add(e.k);
      const o = teteDe(e.k, p);
      o.vivant = e.vivant;
      o.px = null;
      if (!e.vivant || !e.pts || !e.pts.length) {
        if (o.vis) { o.vis = false; o.box.style.display = 'none'; }
        continue;
      }
      const wx = suivre ? cam.x + diffX(cam.x, e.pts[0][0], w.W) : e.pts[0][0];
      const wy = suivre ? cam.y + diffY(cam.y, e.pts[0][1], w.H) : e.pts[0][1];
      const px = (wx - ox) * sc, py = (wy - oy) * sc;

      // Hors écran (téléphone) : caché pour économiser le rendu SVG.
      if (suivre && (px < -110 || px > largeur + 110 || py < -110 || py > hauteur + 110)) {
        if (o.vis) { o.vis = false; o.box.style.display = 'none'; }
        continue;
      }
      if (!o.vis) { o.vis = true; o.box.style.display = ''; }

      const r = rayonDe(e.taille);
      const rCss = Math.max(suivre ? 5 : 4.2, r * sc);
      // En mode télé, garde la tête assez grande pour voir les chapeaux et les prénoms.
      const rTete = suivre ? rCss : Math.max(rCss, 9.5);
      const wSvg = Math.round(rTete * 2.46); // arrondi entier : évite de relancer la mise en page à chaque image
      const hSvg = Math.round(wSvg * (188 / 74));

      // Léger penchant lissé dans les virages, tête toujours à l'endroit !
      let da = e.ang - o.ang;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      o.ang = e.ang;
      const cibleTilt = Math.max(-14, Math.min(14, Math.cos(e.ang) * 5.5 + (dt > 0 ? Math.max(-9, Math.min(9, (da / dt) * 2)) : 0)));
      o.tilt += (cibleTilt - o.tilt) * smoothTilt;

      o.box.style.transform = `translate3d(${px.toFixed(2)}px,${py.toFixed(2)}px,0)`;
      o.wrap.style.transform = `translate(-52.7%, -18.1%) rotate(${o.tilt.toFixed(1)}deg)`;

      if (fixe) {
        o.px = px; o.py = py; o.lw = wSvg; o.lh = hSvg; o.rt = rTete; o.t = e.taille; o.nomBrut = p.nom || '?';
        o.pale = e.inv > 0 ? 0.55 + 0.35 * Math.sin((w.t || 0) * 18) : 1;
        continue;
      }
      const z = String(Math.round(e.taille));
      if (z !== o.z) { o.z = z; o.box.style.zIndex = z; }
      const op = e.inv > 0 ? (0.55 + 0.35 * Math.sin((w.t || 0) * 18)).toFixed(2) : '1';
      if (op !== o.op) { o.op = op; o.box.style.opacity = op; }
      const wKey = `${wSvg}x${hSvg}`;
      if (wKey !== o.wCss) {
        o.wCss = wKey;
        o.wrap.style.width = `${wSvg}px`;
        o.wrap.style.height = `${hSvg}px`;
        const nt = `${Math.round(rTete * 1.15 + 2)}px`;
        if (nt !== o.nomTop) { o.nomTop = nt; o.nom.style.top = nt; }
        const fs = `${Math.round(Math.max(10, Math.min(16, rTete * 0.72)))}px`;
        if (fs !== o.nomFs) { o.nomFs = fs; o.nom.style.fontSize = fs; }
      }

      // Les yeux regardent dans la direction où va la saucisse (actualisé ~12 fois/s pour la perf).
      o.lookT -= dt;
      if (o.lookT <= 0) {
        o.lookT = 0.08;
        o.perso.regarder(Math.cos(e.ang), Math.sin(e.ang));
      }
    }
    for (const [k, o] of tetes) if (!vus.has(k)) { o.perso.destroy(); o.box.remove(); tetes.delete(k); }
    if (fixe) dessinerTetes();
  }
  /** Têtes et prénoms dans la toile (vidéo pour la télé), les grosses par-dessus les petites. */
  function dessinerTetes() {
    const liste = [...tetes.values()].filter((o) => o.px != null).sort((a, b) => a.t - b.t);
    for (const o of liste) {
      if (!o.aplat) o.aplat = aplatir(o.perso.el);
      ctx.setTransform(dpr, 0, 0, dpr, o.px * dpr, o.py * dpr);
      ctx.globalAlpha = o.pale;
      ctx.save(); ctx.rotate((o.tilt * Math.PI) / 180);
      o.aplat.poser(ctx, -0.527 * o.lw, -0.181 * o.lh, o.lw, o.lh);
      ctx.restore();
      etiquette(ctx, o.nomBrut, 0, Math.round(o.rt * 1.15 + 2), Math.round(Math.max(10, Math.min(16, o.rt * 0.72))), o.coul);
      ctx.globalAlpha = 1;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ---------------- Particules d'explosion ----------------
  function exploser(x, y, couleur) {
    if (lite) return;
    const c = couleurHex(couleur);
    for (let i = 0; i < 18 && eclats.length < 180; i++) {
      const a = Math.random() * Math.PI * 2, v = 4 + Math.random() * 11;
      eclats.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, r: 0.35 + Math.random() * 0.45, c });
    }
  }

  function dessinerEclats(w, sc, ox, oy, suivre, dt) {
    const S = sc * dpr;
    for (let i = eclats.length - 1; i >= 0; i--) {
      const p = eclats[i];
      p.t += dt;
      if (p.t > 0.65) { eclats.splice(i, 1); continue; }
      p.x = wrapX(p.x + p.vx * dt, w.W);
      p.y = wrapY(p.y + p.vy * dt, w.H);
      p.vx *= 0.94; p.vy *= 0.94;
      const wx = suivre ? cam.x + diffX(cam.x, p.x, w.W) : p.x;
      const wy = suivre ? cam.y + diffY(cam.y, p.y, w.H) : p.y;
      ctx.globalAlpha = 1 - p.t / 0.65;
      ctx.fillStyle = p.c; ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1, S * 0.07);
      ctx.beginPath(); ctx.arc((wx - ox) * S, (wy - oy) * S, Math.max(2, p.r * S * (1 - p.t * 0.6)), 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ---------------- Image ----------------
  function draw(w, info, dt = 0.016) {
    if (!w || !w.e) return;
    lite = !!info.lite;
    majNappe();
    effetsVus = [];
    if (lite !== liteTaille || finesse() !== dpr || (fixe && (fixe.w !== largeur || fixe.h !== hauteur))) besoinTaille = true;
    if (besoinTaille || !largeur) taille();

    const cible = info.suivre != null && info.suivre >= 0 ? w.e.find((e) => e.k === info.suivre) : null;
    const suivre = info.suivre != null && info.suivre >= 0;
    let sc, ox, oy;
    if (suivre) {
      sc = Math.min(largeur, hauteur) / (info.vue || 18);
      if (cible && cible.vivant && cible.pts && cible.pts.length) {
        const tx = cible.pts[0][0], ty = cible.pts[0][1];
        const saut = cam.pret && cam.suit === info.suivre && !cam.viv;
        if (!cam.pret || cam.suit !== info.suivre || (!saut && dist2Cam(cam.x, cam.y, tx, ty, w.W, w.H) < 25)) {
          // Caméra verrouillée exactement sur la tête : zéro battement entre la saucisse et la nappe.
          cam.x = tx; cam.y = ty; cam.pret = true; cam.suit = info.suivre; cam.viv = true;
        } else {
          // Glisse en douceur vers le nouveau point après une réapparition.
          const f = 1 - Math.exp(-10 * dt);
          cam.x = wrapX(cam.x + diffX(cam.x, tx, w.W) * f, w.W);
          cam.y = wrapY(cam.y + diffY(cam.y, ty, w.H) * f, w.H);
          if (dist2Cam(cam.x, cam.y, tx, ty, w.W, w.H) < 0.04) cam.viv = true;
        }
      } else {
        cam.viv = false;
      }
      cam.sc = sc;
      // `info.cadre` = [x, y] : où se trouve la tête suivie à l'écran (0…1, milieu par défaut ; menu : en haut à gauche).
      const fx = info.cadre ? info.cadre[0] : 0.5, fy = info.cadre ? info.cadre[1] : 0.5;
      ox = cam.x - (largeur * fx) / sc;
      oy = cam.y - (hauteur * fy) / sc;
    } else {
      sc = Math.min(largeur / w.W, hauteur / w.H);
      ox = -(largeur / sc - w.W) / 2;
      oy = -(hauteur / sc - w.H) / 2;
      cam.pret = false; cam.suit = -1; cam.viv = false; cam.sc = sc; cam.x = w.W / 2; cam.y = w.H / 2;
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    dessinerNappe(w, sc, ox, oy, suivre);
    dessinerNourriture(w, sc, ox, oy, suivre);
    dessinerProies(w, sc, ox, oy, suivre);

    // Dessine des plus petites aux plus grosses saucisses (les géantes passent devant).
    const ordre = w.e.slice().sort((a, b) => a.taille - b.taille);
    for (const e of ordre) {
      const p = info.persos[e.k];
      dessinerSaucisse(w, e, couleurHex(p ? p.couleur : e.couleur), sc, ox, oy, suivre, p && !e.bot ? effetPorte(p.perso, 'slither') : '');
    }
    dessinerEclats(w, sc, ox, oy, suivre, dt);
    placerTetes(w, info, sc, ox, oy, suivre, dt);
    images++;
  }
  function dist2Cam(ax, ay, bx, by, W, H) { const dx = diffX(ax, bx, W), dy = diffY(ay, by, H); return dx * dx + dy * dy; }

  /** Mini-carte (téléphone) : toute l'énorme nappe, les saucisses en traits fins, sa position en gros point. */
  function mini(c, w, info) {
    if (!w || !w.e || !c.isConnected) return;
    majNappe();
    const g = c.getContext('2d');
    const mw = c.width, mh = c.height;
    g.fillStyle = nappe.fond;
    g.fillRect(0, 0, mw, mh);
    // Quelques lignes vichy très légères.
    g.fillStyle = nappe.bande;
    for (let x = 0; x < mw; x += 20) g.fillRect(x, 0, 10, mh);
    const sx = mw / w.W, sy = mh / w.H;
    // Festins majeurs et gourmandises fuyardes.
    g.fillStyle = 'rgba(255, 160, 40, 0.7)';
    for (let i = 0; i < w.f.length; i++) {
      if (w.f[i].k === 7) g.fillRect(w.f[i].x * sx - 1, w.f[i].y * sy - 1, 2, 2);
    }
    if (w.proies) {
      g.fillStyle = '#ffe14d';
      for (let i = 0; i < w.proies.length; i++) {
        g.beginPath();
        g.arc(w.proies[i].x * sx, w.proies[i].y * sy, 2, 0, Math.PI * 2);
        g.fill();
      }
    }
    // Saucisses.
    for (const e of w.e) {
      if (!e.vivant || !e.pts || !e.pts.length) continue;
      const p = info.persos[e.k];
      const moi = e.k === info.suivre;
      g.fillStyle = couleurHex(p ? p.couleur : e.couleur);
      const step = Math.max(1, Math.floor(e.pts.length / 10));
      for (let i = 0; i < e.pts.length; i += step) {
        g.beginPath();
        g.arc(e.pts[i][0] * sx, e.pts[i][1] * sy, moi ? 2.2 : 1.3, 0, Math.PI * 2);
        g.fill();
      }
      if (moi) {
        g.strokeStyle = '#fff'; g.lineWidth = 1.8;
        g.beginPath(); g.arc(e.pts[0][0] * sx, e.pts[0][1] * sy, 3.6, 0, Math.PI * 2);
        g.fill(); g.stroke();
      }
    }
  }

  return {
    cv,
    draw,
    mini,
    exploser,
    reagir(k, quoi) {
      const o = tetes.get(k);
      if (!o || !o.vivant) return;
      if (quoi === 'joie') o.perso.sauter();
    },
    resize() { besoinTaille = true; },
    etat() { return { images, tetes: tetes.size, suit: cam.suit, sc: cam.sc, effets: effetsVus.slice(), nappe: nappe.contour }; },
    destroy() {
      for (const o of tetes.values()) o.perso.destroy();
      tetes.clear();
      cv.remove();
      calque.remove();
    },
  };
}
