// Runs in <head> before the page paints. Marks the document as scripted, and decides
// whether to play the short intro (once per session, never with reduced motion).
// Adds .ey-intro while it plays and .ey-done when the page is revealed.
(function () {
  'use strict';
  const root = document.documentElement;
  root.classList.remove('no-js');
  let seen = false;
  try {
    seen = !!sessionStorage.getItem('elyvris-intro-seen');
    if (!seen) sessionStorage.setItem('elyvris-intro-seen', '1');
  } catch (error) { /* storage unavailable: show the intro */ }
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (seen || reduced) { root.classList.add('ey-seen', 'ey-done'); return; }
  root.classList.add('ey-intro');

  let finished = false;
  function reveal() {
    if (finished) return;
    finished = true;
    root.classList.add('ey-done');
    document.dispatchEvent(new CustomEvent('ey-intro-done'));
  }
  // The stage starts to lift at 0.58 s; show the page under it from then on.
  setTimeout(reveal, 600);
})();
