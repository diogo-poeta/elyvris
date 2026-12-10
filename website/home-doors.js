// Home page doors: a light that follows the pointer, the drawing leaning toward it,
// and the drawings' motion paused while a door is off screen.
(() => {
  const doors = document.querySelectorAll('.door');
  if (!doors.length) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = matchMedia('(hover: hover) and (pointer: fine)');
  for (const door of doors) {
    let frame = 0, x = 0.5, y = 0.5;
    const paint = () => {
      frame = 0;
      door.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      door.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      if (!still.matches) {
        door.style.setProperty('--px', (x - 0.5).toFixed(3));
        door.style.setProperty('--py', (y - 0.5).toFixed(3));
      }
    };
    door.addEventListener('pointermove', e => {
      if (!pointer.matches) return;
      const r = door.getBoundingClientRect();
      x = (e.clientX - r.left) / r.width; y = (e.clientY - r.top) / r.height;
      if (!frame) frame = requestAnimationFrame(paint);
    });
    door.addEventListener('pointerleave', () => { x = 0.5; y = 0.5; if (!frame) frame = requestAnimationFrame(paint); });
  }
  if ('IntersectionObserver' in window) {
    const watch = new IntersectionObserver(entries => {
      for (const e of entries) e.target.classList.toggle('door-idle', !e.isIntersecting);
    }, { rootMargin: '120px 0px' });
    doors.forEach(d => watch.observe(d));
  }
})();
