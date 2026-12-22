// Atlas explorer (atlas.html): quiet text updates.
//
// Changed values fade in briefly (a CSS class); nothing moves when the visitor's system asks
// for reduced motion.

export const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Show a new value: the text is set at once and fades in softly (class "is-fresh" in atlas.css).
// The name is kept from the earlier glyph effect so that atlas.js needs no change in its calls.
export function decode(el, text) {
  if (el._target === text) return;
  el._target = text;
  el.textContent = text;
  if (reducedMotion()) return;
  el.classList.remove("is-fresh");
  void el.offsetWidth;            // restart the fade
  el.classList.add("is-fresh");
}
