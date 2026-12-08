// Briques partagées par plusieurs jeux.
import { h, modal, chip, toast, setText } from './ui.js';
import { settings, saveSettings } from './store.js';
import { gameColors } from './themes.js';
import { sfx } from './sfx.js';
import { isSilent, SILENT_ADAPTED } from './silent.js';

/** Demande la confirmation 18+ une seule fois. */
export async function ensureAdult() {
  if (settings.adult) return true;
  const ok = await modal({
    title: '🔞 Contenu pour adultes',
    content: h('div', { class: 'col' },
      h('p', null, 'Ce niveau contient des questions coquines et du contenu réservé aux adultes.'),
      h('p', { class: 'muted small' }, 'En continuant, tu confirmes que tous les joueurs ont 18 ans ou plus et sont d\'accord pour jouer à ce niveau.')),
    actions: [{ label: 'Non', value: false }, { label: "J'ai 18 ans ou +", value: true, primary: true }],
  });
  if (ok) { settings.adult = true; saveSettings(); }
  return !!ok;
}

/** Confirmation supplémentaire pour le niveau Hot++ (très explicite). */
export async function ensureExplicit() {
  if (!(await ensureAdult())) return false;
  if (settings.explicit) return true;
  const ok = await modal({
    title: '😈 Niveau Hot++',
    content: h('div', { class: 'col' },
      h('p', null, 'Questions et défis très explicites, sans filtre : sexe, fantasmes, plans à plusieurs, défis physiques…'),
      h('p', null, h('b', null, 'Règle d\'or : '), 'tout le monde doit être d\'accord pour jouer à ce niveau, et chacun peut refuser une question ou un défi sans se justifier. Les défis à deux se font uniquement avec l\'accord de l\'autre.')),
    actions: [{ label: 'Annuler', value: false }, { label: 'On est tous partants', value: true, primary: true }],
  });
  if (ok) { settings.explicit = true; saveSettings(); }
  return !!ok;
}

/**
 * Sélecteur de niveaux (multi-sélection).
 * levels: [{id, name, emoji, desc, adult}]
 */
/**
 * Choix d'un thème en grandes cases : « Tout mélanger » (toute la largeur) puis un thème par case, avec le nombre
 * de questions (unit : « questions », « idées »…). themes = [{ id, emoji, name, n }], value = 'all' ou l'id du
 * thème ; onPick(valeur) à chaque choix.
 */
export function themeGrid(themes, value, onPick, unit = 'questions') {
  const total = themes.reduce((a, t) => a + (t.n || 0), 0);
  const items = [{ id: 'all', emoji: '🔀', name: 'Tout mélanger', n: total }, ...themes];
  const wrap = h('div', { class: 'theme-grid', role: 'radiogroup', 'aria-label': 'Thème' });
  const render = () => wrap.replaceChildren(...items.map((t) => h('button', {
    class: 'theme-tile' + (t.id === 'all' ? ' all' : '') + (t.id === value ? ' on' : ''), role: 'radio', 'aria-checked': t.id === value ? 'true' : 'false',
    onclick: () => { value = t.id; render(); onPick(t.id); },
  }, h('span', { class: 'th-emo' }, t.emoji), h('span', { class: 'th-txt' }, h('b', null, t.name), t.n ? h('small', null, `${t.n.toLocaleString('fr-FR')} ${unit}`) : null))));
  render();
  return wrap;
}

export function levelPicker(levels, selected, onChange) {
  const wrap = h('div', { class: 'col' });
  const desc = h('p', { class: 'muted small' });
  const chips = h('div', { class: 'chips' });
  function render() {
    chips.replaceChildren(...levels.map((l) => {
      const c = chip([l.emoji + ' ' + l.name, (l.extreme ? !settings.explicit : l.adult && !settings.adult) ? h('span', { class: 'lock' }, '🔒') : null], selected.has(l.id), async () => {
        if (selected.has(l.id)) {
          if (selected.size === 1) { toast('Garde au moins un niveau'); return; }
          selected.delete(l.id);
        } else {
          if (l.extreme ? !(await ensureExplicit()) : (l.adult && !(await ensureAdult()))) return;
          selected.add(l.id);
        }
        render();
        onChange(selected);
      });
      return c;
    }));
    const sel = levels.filter((l) => selected.has(l.id));
    setText(desc, sel.map((l) => `${l.emoji} ${l.desc}`).join('  ·  '));
  }
  render();
  wrap.append(chips, desc);
  return wrap;
}

/** Couleurs de niveau pour les badges. */
export function levelBadge(level) {
  return h('span', { class: 'badge lvl' }, `${level.emoji} ${level.name}`);
}

export const TEAM_COLORS = ['#ff4d8d', '#2ec5ff', '#ffc93c', '#22d39a', '#b07cff', '#ff7a45'];

// Podium de fin de partie (spectacle, sons et confettis) : js/podium.js.
export { podium, celebrate } from './podium.js';

// Points d'un dé (grille 3×3) pour chaque face.
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
/** Un dé dessiné en CSS. cls : 'md', 'xs', 'hl', 'dim'… */
export function dieFace(v, cls = '') {
  return h('div', { class: 'die ' + cls, 'aria-label': 'Dé : ' + v, 'data-v': String(v) }, Array.from({ length: 9 }, (_, i) => h('i', { class: PIPS[v] && PIPS[v].includes(i) ? 'on' : '' })));
}
function setPips(el, v) { [...el.children].forEach((p, i) => p.classList.toggle('on', !!PIPS[v] && PIPS[v].includes(i))); }
/**
 * Fait rouler un dé (créé par dieFace) : il tourne en l'air, ses faces défilent, puis il retombe sur sa valeur.
 * Chaque dé part avec un sens et une durée un peu différents, comme de vrais dés.
 */
export function tumble(el, ms = 520 + Math.random() * 260) {
  const v = Number(el.dataset.v);
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  el.style.setProperty('--spin', `${(Math.random() < 0.5 ? -1 : 1) * Math.round(200 + Math.random() * 220)}deg`);
  el.style.setProperty('--dur', `${Math.round(ms)}ms`);
  el.classList.remove('tumble', 'land');
  void el.offsetWidth;
  el.classList.add('tumble');
  const t0 = performance.now();
  let last = 0, face = v;
  const step = (now) => {
    if (now - t0 >= ms) { setPips(el, v); el.classList.remove('tumble'); el.classList.add('land'); return; }
    if (now - last > 70) { last = now; let f; do f = 1 + Math.floor(Math.random() * 6); while (f === face); face = f; setPips(el, f); }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/**
 * Petits « tic » synchronisés avec une rotation CSS en cours (roue des gages, bouteille) : on lit l'angle réel
 * à chaque image, et chaque fois qu'une case (n cases) passe, on joue un tic, on fait battre le pointeur et on
 * appelle onTick(numéro de la case visée). Renvoie une fonction pour arrêter.
 */
export function spinTicks(el, n, { pointer = null, ms = 4500, onTick = null } = {}) {
  const slice = 360 / n;
  let prev = null, cum = 0, seg = null, lastSound = 0, raf = 0;
  const t0 = performance.now();
  const angle = () => {
    const m = /matrix\(([^)]+)\)/.exec(getComputedStyle(el).transform || '');
    if (!m) return 0;
    const [a, b] = m[1].split(',').map(Number);
    return (Math.atan2(b, a) * 180) / Math.PI;
  };
  const step = (now) => {
    const a = angle();
    if (prev === null) cum = a;
    else { let d = a - prev; if (d > 180) d -= 360; if (d < -180) d += 360; cum += d; }
    prev = a;
    const k = Math.floor((cum + slice / 2) / slice);
    if (seg !== null && k !== seg) {
      if (now - lastSound > 30) { lastSound = now; sfx.tick(); }
      if (pointer) { pointer.classList.remove('flap'); void pointer.offsetWidth; pointer.classList.add('flap'); }
      if (onTick) onTick(((k % n) + n) % n);
    }
    seg = k;
    if (now - t0 < ms && el.isConnected) raf = requestAnimationFrame(step);
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

/** Bandeau « Jouer en ligne » pour les jeux qui ont aussi une version multijoueur. */
/**
 * Règles repliées derrière un petit bouton « Info » (écran de réglages d'un jeu) : elles ne s'affichent que si on le touche.
 * `title` (facultatif) : titre de section posé à gauche du bouton ; `extra` : éléments ajoutés à la fin des règles.
 */
export function rulesInfo(meta, title = '', ...extra) {
  const panel = h('div', { class: 'panel rules rules-info-panel', id: 'regles-' + (meta.id || 'jeu') },
    (meta.rules || [meta.desc]).map((r) => h('p', { html: r })), extra);
  panel.hidden = true;
  const btn = h('button', { class: 'chip rules-info-btn', type: 'button', 'aria-expanded': 'false', 'aria-controls': panel.id,
    onclick: () => {
      const open = panel.hidden;
      panel.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      btn.classList.toggle('on', open);
    } }, 'ℹ️ Info');
  return h('div', { class: 'rules-info' },
    h('div', { class: 'rules-info-head' }, title ? h('div', { class: 'section-title' }, title) : null, btn), panel);
}

export function onlineBanner(ctx, onlineId, { title = '🌐 En ligne (recommandé)', text = 'Chacun joue sur son propre téléphone, avec les points comptés automatiquement.', colors } = {}) {
  if (isSilent() && SILENT_ADAPTED.includes(onlineId)) {
    title = '🤫 En ligne, sans parler';
    text = 'Mode sans parler activé : en ligne, ce jeu se joue entièrement par écrit, chacun sur son téléphone.';
  }
  const c = colors || (ctx.meta && ctx.meta.colors ? gameColors(ctx.meta.id, ctx.meta.colors) : null) || ['#2a7bff', '#ff4d8d'];
  return h('div', { class: 'online-banner', style: { background: `linear-gradient(135deg, ${c[0]}, ${c[1]})` } },
    h('div', { class: 'deco' }, '📱'),
    h('h2', null, title),
    h('p', null, text),
    h('div', { class: 'row' },
      h('button', { class: 'btn grow', onclick: () => ctx.open('online', { create: true, game: onlineId }) }, 'Créer une partie'),
      h('button', { class: 'btn btn-ghost grow', onclick: () => ctx.open('online', { joinPrompt: true }) }, 'Rejoindre')));
}
