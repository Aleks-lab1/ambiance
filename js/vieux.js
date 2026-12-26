// Navigateurs anciens (télés : LG webOS 5 = Chrome 68, 2020). Script classique chargé AVANT l'appli, écrit
// sans rien de récent (ni ?. ni ??). Sur un navigateur récent, il ne fait rien.
(function () {
  function def(o, name, fn) {
    if (o && !(name in o)) Object.defineProperty(o, name, { configurable: true, writable: true, value: fn });
  }

  // replaceChildren (Chrome 86) : utilisé partout par l'appli.
  [window.Element, window.Document, window.DocumentFragment].forEach(function (C) {
    def(C && C.prototype, 'replaceChildren', function () {
      while (this.lastChild) this.removeChild(this.lastChild);
      if (arguments.length) this.append.apply(this, arguments);
    });
  });
  // flat, flatMap (69), Object.fromEntries (73)
  function flat(a, depth, out) {
    for (var i = 0; i < a.length; i++) {
      if (!(i in a)) continue;
      if (depth > 0 && Array.isArray(a[i])) flat(a[i], depth - 1, out); else out.push(a[i]);
    }
    return out;
  }
  def(Array.prototype, 'flat', function (depth) { return flat(this, depth === undefined ? 1 : depth, []); });
  def(Array.prototype, 'flatMap', function (fn, self) { return flat(this.map(fn, self), 1, []); });
  def(Object, 'fromEntries', function (entries) {
    var o = {};
    Array.from(entries).forEach(function (e) { o[e[0]] = e[1]; });
    return o;
  });
  def(window, 'queueMicrotask', function (fn) { Promise.resolve().then(fn); });
  def(window.Element && window.Element.prototype, 'toggleAttribute', function (name, on) {
    var yes = on === undefined ? !this.hasAttribute(name) : !!on;
    if (yes) this.setAttribute(name, ''); else this.removeAttribute(name);
    return yes;
  });
  // addEventListener(…, { signal }) (90) : sans ça, les écouteurs d'un écran quitté restaient.
  var vuSignal = false;
  try { window.addEventListener('x-essai', null, { get signal() { vuSignal = true; return undefined; } }); } catch (e) { /* */ }
  if (!vuSignal && window.EventTarget) {
    var ajouterEcouteur = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (type, fn, opts) {
      var cible = this || window, signal = opts && opts.signal;
      if (signal) {
        if (signal.aborted) return;
        ajouterEcouteur.call(signal, 'abort', function () { cible.removeEventListener(type, fn, opts); });
      }
      return ajouterEcouteur.call(cible, type, fn, opts);
    };
  }
  // Plein écran sans préfixe (71)
  def(window.Element && Element.prototype, 'requestFullscreen', function () {
    if (this.webkitRequestFullscreen) this.webkitRequestFullscreen();
    return Promise.resolve();
  });
  // inert (102) : au moins les touchers ne passent plus.
  if (window.HTMLElement && !('inert' in HTMLElement.prototype)) {
    Object.defineProperty(HTMLElement.prototype, 'inert', {
      configurable: true,
      get: function () { return this.hasAttribute('inert'); },
      set: function (v) { if (this.hasAttribute('inert') === !!v) return; this.toggleAttribute('inert', !!v); this.style.pointerEvents = v ? 'none' : ''; }
    });
  }
  // canvas roundRect (99)
  var ctx = window.CanvasRenderingContext2D && window.CanvasRenderingContext2D.prototype;
  def(ctx, 'roundRect', function (x, y, w, h, radii) {
    var r = [].concat(radii === undefined ? 0 : radii);
    var tl = r[0], tr = r.length > 1 ? r[1] : tl, br = r.length > 2 ? r[2] : tl, bl = r.length > 3 ? r[3] : tr;
    var k = Math.min(1, Math.abs(w) / Math.max(1e-9, Math.max(tl + tr, bl + br)), Math.abs(h) / Math.max(1e-9, Math.max(tl + bl, tr + br)));
    this.moveTo(x + tl * k, y);
    this.lineTo(x + w - tr * k, y); this.arcTo(x + w, y, x + w, y + tr * k, tr * k);
    this.lineTo(x + w, y + h - br * k); this.arcTo(x + w, y + h, x + w - br * k, y + h, br * k);
    this.lineTo(x + bl * k, y + h); this.arcTo(x, y + h, x, y + h - bl * k, bl * k);
    this.lineTo(x, y + tl * k); this.arcTo(x, y, x + tl * k, y, tl * k);
    this.closePath();
  });
  // Animation.finished (84)
  if (window.Element && Element.prototype.animate && window.Animation && !('finished' in Animation.prototype)) {
    Object.defineProperty(Animation.prototype, 'finished', {
      configurable: true,
      get: function () {
        var a = this;
        if (!a._fin) {
          a._fin = new Promise(function (ok, non) {
            (function voir() {
              if (a.playState === 'finished') ok(a);
              else if (a.playState === 'idle') non(new Error('animation annulée'));
              else requestAnimationFrame(voir);
            })();
          });
        }
        return a._fin;
      }
    });
  }

  // ---------- Styles (avant Chrome 87) ----------
  // Un vieux navigateur jette ce qu'il ne comprend pas : règles avec :is(), tailles en min() / max() / clamp(),
  // aspect-ratio, translate / scale / rotate, et l'espacement (gap) des boîtes flex. On réécrit les feuilles
  // ici, sur l'appareil : rien à refaire quand une feuille change.
  if (!window.CSS || !CSS.supports || CSS.supports('inset', '0')) return;
  document.documentElement.className += ' vieux';

  // Coupe au niveau 0 (hors parenthèses et guillemets).
  function couper(t, sep) {
    var out = [], n = 0, q = '', last = 0;
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'") q = c;
      else if (c === '(') n++;
      else if (c === ')') n--;
      else if (c === sep && n === 0) { out.push(t.slice(last, i)); last = i + 1; }
    }
    out.push(t.slice(last));
    return out;
  }
  function fermeture(t, i) { // i = position de « ( »
    var n = 0;
    for (; i < t.length; i++) { if (t[i] === '(') n++; else if (t[i] === ')' && --n === 0) return i; }
    return t.length;
  }
  // [{ tete, corps }] : « corps » absent pour une règle sans accolades (@import…).
  function regles(css) {
    var out = [], i = 0, debut = 0, q = '';
    for (; i < css.length; i++) {
      var c = css[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'") q = c;
      else if (c === ';') { out.push({ tete: css.slice(debut, i + 1).trim() }); debut = i + 1; }
      else if (c === '{') {
        var n = 1, j = i + 1, qq = '';
        for (; j < css.length && n; j++) {
          var d = css[j];
          if (qq) { if (d === '\\') j++; else if (d === qq) qq = ''; continue; }
          if (d === '"' || d === "'") qq = d; else if (d === '{') n++; else if (d === '}') n--;
        }
        out.push({ tete: css.slice(debut, i).trim(), corps: css.slice(i + 1, j - 1) });
        i = j - 1; debut = j;
      }
    }
    return out;
  }
  // « a:is(.b, .c) d » → « a.b d », « a.c d »
  function deplier(sel) {
    // « :not(a, b) » (88) → « :not(a):not(b) »
    sel = sel.replace(/:not\(([^()]*,[^()]*)\)/g, function (t, liste) { return liste.split(',').map(function (x) { return ':not(' + x.trim() + ')'; }).join(''); });
    var m = /:(is|where)\(/.exec(sel);
    if (!m) return [sel];
    var o = m.index + m[0].length - 1, f = fermeture(sel, o), out = [];
    couper(sel.slice(o + 1, f), ',').forEach(function (choix) {
      var c = choix.trim(), avant = sel.slice(0, m.index), apres = sel.slice(f + 1);
      // un nom de balise passe devant les classes du même élément
      var colle = /[^\s>+~]*$/.exec(avant)[0];
      if (colle && /^[a-z]/i.test(c)) c = c + colle, avant = avant.slice(0, avant.length - colle.length);
      out = out.concat(deplier(avant + c + apres));
    });
    return out;
  }
  function selecteurs(tete) {
    var out = [];
    couper(tete, ',').forEach(function (s) { out = out.concat(deplier(s.trim().replace(/:focus-visible/g, ':focus'))); });
    // « A:has(B) C » (105) → « A.a-has-0 C » ; la classe est posée par la page (voir contenances)
    return out.map(function (s) {
      return s.replace(/([^\s>+~]+):has\(([^()]*(?:\([^()]*\))?[^()]*)\)/g, function (t, hote, contenu) {
        var k = 0;
        while (k < aContient.length && (aContient[k].hote !== hote || aContient[k].contenu !== contenu)) k++;
        if (k === aContient.length) aContient.push({ hote: hote, contenu: contenu.trim() });
        return hote + '.a-has-' + k;
      });
    }).filter(function (s) { return s.indexOf(':has(') < 0; });
  }
  // Valeur en pixels d'un calcul, ou null s'il dépend du parent (%, em…).
  function calcul(e) {
    var W = window.innerWidth, H = window.innerHeight;
    var U = { '': 1, px: 1, vw: W / 100, vh: H / 100, dvh: H / 100, svh: H / 100, dvw: W / 100, vmin: Math.min(W, H) / 100, vmax: Math.max(W, H) / 100, rem: 16 };
    var i = 0, rate = false, unite = false;
    function blanc() { while (/\s/.test(e[i] || '')) i++; }
    function somme() {
      var v = produit();
      for (;;) { blanc(); if (e[i] === '+') { i++; v += produit(); } else if (e[i] === '-') { i++; v -= produit(); } else return v; }
    }
    function produit() {
      var v = terme();
      for (;;) { blanc(); if (e[i] === '*') { i++; v *= terme(); } else if (e[i] === '/') { i++; v /= terme(); } else return v; }
    }
    function terme() {
      blanc();
      if (e[i] === '(') { i++; var v = somme(); blanc(); i++; return v; }
      var fn = /^(calc|min|max|clamp|env|var)\(/.exec(e.slice(i));
      if (fn) {
        var o = i + fn[0].length - 1, f = fermeture(e, o), a = couper(e.slice(o + 1, f), ',');
        i = f + 1;
        if (fn[1] === 'env') return 0;
        if (fn[1] === 'var') {
          if (a[0].trim() === '--vh') { unite = true; return H; }
          rate = true; return 0;
        }
        var vals = a.map(function (x) { var r = calcul(x); if (r === null) rate = true; else if (r.px) unite = true; return r === null ? 0 : r.v; });
        if (fn[1] === 'min') return Math.min.apply(null, vals);
        if (fn[1] === 'max') return Math.max.apply(null, vals);
        if (fn[1] === 'clamp') return Math.max(vals[0], Math.min(vals[1], vals[2]));
        return vals[0];
      }
      var m = /^-?(\d+\.?\d*|\.\d+)(%|[a-z]*)/i.exec(e.slice(i));
      if (!m) { rate = true; i = e.length; return 0; }
      i += m[0].length;
      if (!(m[2] in U)) { rate = true; return 0; }
      if (m[2]) unite = true;
      return parseFloat(m[0]) * U[m[2]];
    }
    var v = somme(); blanc();
    return rate || i < e.length || !isFinite(v) ? null : { v: v, px: unite };
  }
  function ecrire(r) { return Math.round(r.v * 100) / 100 + (r.px ? 'px' : ''); }
  // Remplace chaque min() / max() / clamp() d'une valeur. Si le calcul dépend du parent : on garde l'argument
  // calculable (ou, pour clamp, celui du milieu).
  function sansMinMax(val) {
    var m;
    while ((m = /(^|[^a-z-])(min|max|clamp)\(/i.exec(val))) {
      var d = m.index + m[1].length, o = m.index + m[0].length - 1, f = fermeture(val, o), tout = val.slice(d, f + 1);
      var r = calcul(tout), mis;
      if (r !== null) mis = ecrire(r);
      else {
        var a = couper(val.slice(o + 1, f), ',').map(function (x) { return x.trim(); });
        var bons = a.map(calcul).filter(Boolean);
        if (m[2] === 'clamp') mis = calcul(a[1]) ? ecrire(calcul(a[1])) : sansMinMax(a[1]);
        else if (bons.length) mis = ecrire(bons[0]);
        else mis = sansMinMax(a[0]);
        if (/[-+*\/]\s/.test(mis) && !/^calc\(/.test(mis)) mis = 'calc(' + mis + ')';
      }
      val = val.slice(0, d) + mis + val.slice(f + 1);
    }
    return val;
  }
  var ratios = [], aContient = [];
  var portee = Object.create(null); // classe → 1 (la boîte elle-même) ou 2 (une boîte dedans) : voir porteeClasses
  var MISE_EN_PAGE = /(^|;)\s*(display|gap|row-gap|column-gap|grid-gap|flex-direction|flex-flow|flex-wrap|margin[a-z-]*|position|aspect-ratio)\s*:/;
  function noterPortee(corps, sels) {
    if (!MISE_EN_PAGE.test(corps)) return;
    sels.forEach(function (sel) {
      var fin = /[^\s>+~]*$/.exec(sel)[0], debut = sel.length - fin.length, re = /\.(-?[_a-zA-Z][\w-]*)/g, m;
      while ((m = re.exec(sel))) portee[m[1]] = Math.max(portee[m[1]] || 0, m.index >= debut ? 1 : 2);
    });
  }
  function declarations(corps, sels) {
    var out = [], transforme = [], aTransform = /(^|;)\s*transform\s*:/.test(corps);
    couper(corps, ';').forEach(function (decl) {
      var k = decl.indexOf(':');
      if (k < 0) return;
      var prop = decl.slice(0, k).trim(), val = decl.slice(k + 1).trim(), imp = '';
      if (/!important$/.test(val)) { imp = ' !important'; val = val.replace(/\s*!important$/, ''); }
      if (prop.slice(0, 2) === '--') { out.push(prop + ':' + val + imp); return; }
      val = val.replace(/(\d)(dvh|svh)\b/g, '$1vh').replace(/(\d)dvw\b/g, '$1vw');
      if (prop === 'aspect-ratio') {
        var p = val.replace('auto', '').split('/'), r = parseFloat(p[0]) / (p[1] ? parseFloat(p[1]) : 1);
        if (r > 0 && sels) ratios.push({ sel: sels.join(','), r: r });
        return;
      }
      var cote = /^(margin|padding)-(inline|block)$/.exec(prop);
      if (cote) {
        var deux = couper(sansMinMax(val), ' ').filter(Boolean);
        out.push(cote[1] + (cote[2] === 'inline' ? '-left:' : '-top:') + deux[0] + imp, cote[1] + (cote[2] === 'inline' ? '-right:' : '-bottom:') + (deux[1] || deux[0]) + imp);
        return;
      }
      if (prop === 'translate' || prop === 'scale' || prop === 'rotate') {
        var bouts = couper(val, ' ').filter(Boolean);
        if (val !== 'none') transforme.push(prop + '(' + bouts.join(', ') + ')');
        return;
      }
      if (/(^|[^a-z-])(min|max|clamp)\(/i.test(val)) {
        var m = /^(min|max)\(([\s\S]*)\)$/.exec(val);
        if (m && (prop === 'width' || prop === 'height') && calcul(val) === null) {
          // « width: min(100%, 560px) » = largeur 100 %, au plus 560 px
          var a = couper(m[2], ',').map(function (x) { return sansMinMax(x.trim()); });
          if (a.length === 2) {
            var i0 = /%/.test(a[1]) && !/%/.test(a[0]) ? 1 : 0;
            var fais = function (x) { return /[-+*\/]\s/.test(x) && !/^calc\(/.test(x) ? 'calc(' + x + ')' : x; };
            out.push(prop + ':' + fais(a[i0]) + imp, (m[1] === 'min' ? 'max-' : 'min-') + prop + ':' + fais(a[1 - i0]) + imp);
            return;
          }
        }
        val = sansMinMax(val);
      }
      out.push(prop + ':' + val + imp);
    });
    if (transforme.length && !aTransform) out.push('transform:' + transforme.join(' '));
    return out.join(';');
  }
  function convertir(css) {
    return regles(css.replace(/\/\*[\s\S]*?\*\//g, '')).map(function (r) {
      if (r.corps === undefined) return r.tete;
      if (/^@(media|supports)/.test(r.tete)) return r.tete + '{' + convertir(r.corps) + '}';
      if (/^@(-webkit-)?keyframes/.test(r.tete)) {
        return r.tete + '{' + regles(r.corps).map(function (k) { return k.tete + '{' + declarations(k.corps, null) + '}'; }).join('') + '}';
      }
      if (/^@container/.test(r.tete)) return '';
      if (r.tete[0] === '@') return r.tete + '{' + r.corps + '}';
      var s = selecteurs(r.tete);
      noterPortee(r.corps, s);
      return s.length ? s.join(',') + '{' + declarations(r.corps, s) + '}' : '';
    }).join('\n');
  }

  var feuilles = [];
  function appliquer(f) {
    // les adresses url(…) partent du dossier de la feuille
    var css = f.brut.replace(/url\(\s*(['"]?)(?!data:|#|https?:)([^'")]+)\1\s*\)/g, function (t, q, u) { return 'url("' + new URL(u, f.link.href).href + '")'; });
    tousRatios = ''; enfantsChanges = true;
    f.style.textContent = convertir(css);
  }
  function reprendre(link) {
    if (link.__vieux) return;
    link.__vieux = true;
    fetch(link.href).then(function (r) { return r.ok ? r.text() : Promise.reject(r.status); }).then(function (brut) {
      var f = { link: link, brut: brut, style: document.createElement('style') };
      appliquer(f);
      link.disabled = true;
      feuilles.push(f);
      // même ordre que les <link> (la cascade en dépend), quel que soit celui d'arrivée
      feuilles.sort(function (x, y) { return x.link.compareDocumentPosition(y.link) & 4 ? -1 : 1; });
      feuilles.forEach(function (x) { document.head.appendChild(x.style); });
      plusTard(document.documentElement, true);
    }).catch(function (e) { console.warn('Feuille non adaptée', link.href, e); });
  }

  // ---------- Mise en page : espacements des boîtes flex et aspect-ratio ----------
  // Règle d'or (une télé calcule lentement) : ne regarder que ce qui a changé, et dans chaque passage tout LIRE d'un
  // coup puis tout ÉCRIRE d'un coup. Lire après avoir écrit force le navigateur à recalculer toute la page.
  var SVG = 'http://www.w3.org/2000/svg';
  var aFaire = [], prevu = false, enfantsChanges = true;
  // Ce navigateur sait-il déjà espacer une boîte flex ? (toujours non sur une vraie vieille télé ; oui dans l'imitation des tests)
  var espaceDeja = null;
  function saitEspacer() {
    if (espaceDeja === null && document.body) {
      var b = document.createElement('div');
      b.style.cssText = 'display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden';
      b.appendChild(document.createElement('i')); b.appendChild(document.createElement('i'));
      document.body.appendChild(b);
      espaceDeja = b.scrollHeight === 1;
      document.body.removeChild(b);
    }
    return espaceDeja;
  }
  function plusTard(el, tout) {
    aFaire.push({ el: el, tout: tout });
    if (!prevu) { prevu = true; requestAnimationFrame(ajuster); }
  }
  function px(v) { return parseFloat(v) || 0; }
  // Marges à donner aux enfants d'une boîte flex, ou null si rien ne change (lecture seule).
  function lireEspaces(el, ecrire) {
    var cs = getComputedStyle(el), flex = cs.display === 'flex' || cs.display === 'inline-flex';
    if (!flex && !el.__espace) return;
    var gl = flex ? px(cs.rowGap) : 0, gc = flex ? px(cs.columnGap) : 0;
    if (!gl && !gc && !el.__espace) return;
    var colonne = cs.flexDirection.indexOf('column') === 0, envers = cs.flexDirection.indexOf('reverse') > 0, multi = cs.flexWrap !== 'nowrap';
    var premier = true;
    for (var c = el.firstElementChild; c; c = c.nextElementSibling) {
      var a = null, b = null, s = gl || gc ? getComputedStyle(c) : null;
      if (s && s.display !== 'none' && s.position !== 'absolute' && s.position !== 'fixed') {
        if (multi) { if (gc) a = ['margin-right', gc]; if (gl) b = ['margin-bottom', gl]; }
        else if (!premier && (colonne ? gl : gc)) a = colonne ? [envers ? 'margin-bottom' : 'margin-top', gl] : [envers ? 'margin-right' : 'margin-left', gc];
        premier = false;
        // marge déjà voulue par la feuille de style : on la laisse
        if (a && !(c.__marges && a[0] in c.__marges) && px(s.getPropertyValue(a[0]))) a = null;
        if (b && !(c.__marges && b[0] in c.__marges) && px(s.getPropertyValue(b[0]))) b = null;
      }
      var veut = {};
      if (a) veut[a[0]] = a[1];
      if (b) veut[b[0]] = b[1];
      var avant = c.__marges || {}, k;
      for (k in avant) if (!(k in veut)) ecrire.push([c, k, '']);
      for (k in veut) if (avant[k] !== veut[k]) ecrire.push([c, k, veut[k] + 'px']);
      c.__marges = a || b ? veut : null;
    }
    el.__espace = !!(gl || gc);
    if (el.__espace && espaceDeja) ecrire.push([el, 'gap', '0px']);
  }
  function contenances() {
    aContient.forEach(function (x, k) {
      try {
        Array.prototype.forEach.call(document.querySelectorAll(x.hote), function (el) {
          var oui = !!el.querySelector(x.contenu.charAt(0) === '>' ? ':scope ' + x.contenu : x.contenu), c = 'a-has-' + k;
          if (el.classList.contains(c) !== oui) el.classList.toggle(c, oui); // ne toucher que si ça change
        });
      } catch (e) { /* sélecteur que ce navigateur ne connaît pas */ }
    });
  }
  var tousRatios = '';
  function proportions() {
    if (!ratios.length) return;
    if (!tousRatios) {
      ratios = ratios.filter(function (x) { try { document.querySelector(x.sel); return true; } catch (e) { return false; } });
      tousRatios = ratios.map(function (x) { return x.sel; }).join(',');
    }
    var liste = document.querySelectorAll(tousRatios), refaire = [], i, el, w, h;
    for (i = 0; i < liste.length; i++) {
      el = liste[i]; w = el.offsetWidth; h = el.offsetHeight;
      if (el.__vu && el.__vu[0] === w && el.__vu[1] === h) continue; // même taille qu'au dernier passage
      if (!w && !h) continue; // caché
      refaire.push(el);
    }
    if (!refaire.length) return;
    refaire.forEach(function (e) { if (e.__ratio) { e.style.removeProperty(e.__ratio); e.__ratio = null; } });
    var mis = refaire.map(function (e) {
      var r = 0, w = e.offsetWidth, h = e.offsetHeight;
      for (var k = 0; k < ratios.length; k++) if (e.matches(ratios[k].sel)) r = ratios[k].r; // la dernière règle gagne
      if (w && h < w / r - 1) return ['height', w / r];
      if (h && !w) return ['width', h * r];
      return null;
    });
    refaire.forEach(function (e, n) { if (mis[n]) { e.style[mis[n][0]] = mis[n][1] + 'px'; e.__ratio = mis[n][0]; } });
    refaire.forEach(function (e) { e.__vu = [e.offsetWidth, e.offsetHeight]; });
  }
  function ajuster() {
    prevu = false;
    var liste = aFaire; aFaire = [];
    var vus = new Set(), boites = [];
    function voir(el) {
      if (vus.has(el)) return;
      vus.add(el);
      if (el.firstElementChild && el.style) boites.push(el);
    }
    // Les dessins (SVG : personnages, icônes) n'ont pas de boîtes flex : on n'y entre pas.
    function descendre(el) {
      if (el.namespaceURI === SVG) return;
      voir(el);
      for (var c = el.firstElementChild; c; c = c.nextElementSibling) descendre(c);
    }
    if (enfantsChanges) { enfantsChanges = false; contenances(); }
    liste.forEach(function (x) { if (x.el.isConnected && x.el.namespaceURI !== SVG) { if (x.tout) descendre(x.el); else voir(x.el); } });
    if (saitEspacer()) boites.forEach(function (el) { if (el.__espace) el.style.removeProperty('gap'); });
    var ecrire = [];
    boites.forEach(function (el) { lireEspaces(el, ecrire); });
    ecrire.forEach(function (e) { if (e[2]) e[0].style.setProperty(e[1], e[2]); else e[0].style.removeProperty(e[1]); });
    proportions();
  }

  // Un changement de classe ne compte que si une règle de mise en page parle de cette classe (la plupart ne changent
  // qu'une couleur ou une animation) : 1 = elle-même et son parent, 2 = aussi ce qu'il y a dedans.
  function porteeClasses(avant, apres) {
    var a = (avant || '').split(/\s+/), b = (apres || '').split(/\s+/), n = 0;
    function voir(c) { if (c && portee[c] > n) n = portee[c]; }
    a.forEach(function (c) { if (b.indexOf(c) < 0) voir(c); });
    b.forEach(function (c) { if (a.indexOf(c) < 0) voir(c); });
    return n;
  }
  function unElement(liste) { for (var i = 0; i < liste.length; i++) if (liste[i].nodeType === 1) return true; return false; }

  Array.prototype.forEach.call(document.querySelectorAll('link[rel="stylesheet"]'), reprendre);
  new MutationObserver(function (liste) {
    liste.forEach(function (m) {
      var el = m.target;
      if (el === document.head || el.namespaceURI === SVG) {
        Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.tagName === 'LINK' && n.rel === 'stylesheet') reprendre(n); });
        return;
      }
      if (m.type === 'attributes') {
        var n = m.attributeName === 'hidden' ? 1 : porteeClasses(m.oldValue, el.getAttribute('class'));
        if (!n) return;
        plusTard(el, n === 2);
        if (el.parentElement) plusTard(el.parentElement);
        return;
      }
      if (!unElement(m.addedNodes) && !unElement(m.removedNodes)) return; // un texte qui change
      enfantsChanges = true;
      Array.prototype.forEach.call(m.addedNodes, function (n) { if (n.nodeType === 1) plusTard(n, true); });
      plusTard(el);
    });
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['class', 'hidden'] });
  var attente = 0;
  window.addEventListener('resize', function () {
    clearTimeout(attente);
    attente = setTimeout(function () { feuilles.forEach(appliquer); plusTard(document.documentElement, true); }, 300);
  });
  window.__vieux = { convertir: convertir };
})();
