// Secousse d'écran : petit tremblement de la boîte de jeu sur un événement fort (kill, mort, level-up).
// Rien en animations réduites ni en mode allégé (`html.lite`). Web Animations : rien à nettoyer, la boîte revient seule.
const reduit = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Fait trembler `el`. force : 0 (rien) à 1 (gros choc). Un tremblement en cours est remplacé seulement
 * si le nouveau est plus fort (pas de cumul qui ferait « bouillir » l'écran).
 */
export function secouer(el, force = 0.5) {
  if (!el || !el.animate || force <= 0 || reduit() || document.documentElement.classList.contains('lite')) return;
  const f = Math.min(1, force);
  if (el.__secousse && el.__secousse.force > f && el.__secousse.anim.playState === 'running') return;
  const amp = 2 + 9 * f;            // px
  const dur = 160 + 240 * f;        // ms
  const pas = [];
  const n = 7;
  for (let i = 0; i <= n; i++) {
    const k = 1 - i / n;            // amplitude qui décroît
    const sg = i % 2 ? -1 : 1;
    pas.push({ transform: i === n ? 'translate(0, 0) scale(1)' : `translate(${(sg * amp * k).toFixed(1)}px, ${(-sg * amp * 0.6 * k).toFixed(1)}px) scale(${(1 + 0.025 * k).toFixed(3)})` });
  }
  if (el.__secousse) el.__secousse.anim.cancel();
  const anim = el.animate(pas, { duration: dur, easing: 'linear' });
  el.__secousse = { force: f, anim };
}

/** Vibration graduée : gravité 0 (tic) à 1 (long). Motifs courts pour ne pas fatiguer. */
export function motifVibration(force = 0.5) {
  if (force < 0.25) return 20;
  if (force < 0.5) return 45;
  if (force < 0.8) return [60, 30, 90];
  return [90, 40, 120, 40, 180];
}
