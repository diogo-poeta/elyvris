// The support section on Home: when it comes into view, the layers of the mark open and light runs through them.
(() => {
  const section = document.getElementById('support');
  if (!section) return;
  if (!('IntersectionObserver' in window)) { section.classList.add('is-open'); return; }
  const seen = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    section.classList.add('is-open');
    seen.disconnect();
  }, { threshold: .35 });
  seen.observe(section);
})();
