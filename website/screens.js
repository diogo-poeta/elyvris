// Workspace pages (Studio, Atlas, Coatings): one scroll moves between the first screen and the part below it.
// Only with a mouse wheel or touchpad, on windows where screens.css fits the first screen, and not with reduced
// motion. A wheel over something that scrolls by itself (the inspector, a list, a text box) scrolls that first.
(() => {
  const first = document.querySelector('.screen-1'), second = document.querySelector('.screen-2');
  if (!first || !second) return;
  const fits = matchMedia('screen and (min-width: 1001px) and (min-height: 560px)');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const DURATION = 650;
  let glide = null, lastWheel = 0;

  const padTop = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  // Layout position, not the drawn one: the arrival animation moves the second part while it comes in.
  const secondTop = () => {
    let y = 0;
    for (let el = second; el; el = el.offsetParent) y += el.offsetTop;
    return Math.max(0, Math.min(Math.round(y - padTop()), document.documentElement.scrollHeight - innerHeight));
  };
  const ease = t => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  // Is there an element under the pointer that can still scroll this way?
  function innerScroll(target, down) {
    for (let el = target; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
      if (el.scrollHeight <= el.clientHeight + 1) continue;
      const y = getComputedStyle(el).overflowY;
      if (y !== 'auto' && y !== 'scroll') continue;
      if (down ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
    }
    return false;
  }

  function go(to) {
    const from = scrollY, start = performance.now();
    glide = { to };
    const step = now => {
      if (!glide) return;
      const t = Math.min(1, (now - start) / DURATION);
      scrollTo({ top: from + (to - from) * ease(t), behavior: 'instant' });
      if (t < 1) glide.frame = requestAnimationFrame(step);
      else glide.done = true;
    };
    glide.frame = requestAnimationFrame(step);
  }
  const stop = () => { if (glide) { cancelAnimationFrame(glide.frame); glide = null; } };

  addEventListener('wheel', event => {
    if (!fits.matches || still.matches || event.ctrlKey || event.defaultPrevented) return;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || !event.deltaY) return;
    const now = performance.now(), gap = now - lastWheel;
    lastWheel = now;
    // While gliding, and while one touchpad swipe's tail is still arriving, the page does not scroll by itself.
    if (glide) {
      if (!glide.done || gap < 220) { event.preventDefault(); return; }
      glide = null;
    }
    const down = event.deltaY > 0, target = secondTop(), y = scrollY;
    if (target < 40 || innerScroll(event.target, down)) return;
    if (down && y < target - 8) { event.preventDefault(); go(target); }
    else if (!down && y > 0 && y <= target + 8) { event.preventDefault(); go(0); }
  }, { passive: false });

  // Any other way of moving the page takes over at once.
  for (const type of ['mousedown', 'keydown', 'touchstart']) addEventListener(type, stop, { passive: true });
})();
