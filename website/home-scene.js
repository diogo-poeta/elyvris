// The loop shows the normalized Mie angular intensity of a 75 nm radius
// silicon sphere in air (Green 2008). The radius of the luminous outline
// encodes intensity above the sphere surface. Colour is illustrative.
(() => {
  'use strict';
  const video = document.getElementById('hero-scene');
  const controls = document.querySelector('.sweep');
  if (!video || !controls || !video.canPlayType('video/mp4')) return;
  const toggle = controls.querySelector('button');
  const slider = controls.querySelector('input');
  const reading = controls.querySelector('.wavelength');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const min = +slider.min, span = +slider.max - min;
  let enabled = !reduced.matches && !navigator.connection?.saveData;
  let visible = !('IntersectionObserver' in window);
  let frame = 0;
  let seekTo = null;

  function display(nm) {
    slider.value = nm;
    slider.setAttribute('aria-valuetext', nm + ' nanometres');
    reading.textContent = nm + ' nm';
  }
  function tick() {
    if (video.paused) return;
    if (video.duration) {
      // The film makes a cosine sweep from 659 to 565 nm and back.
      const phase = 2 * Math.PI * video.currentTime / video.duration;
      const nm = Math.round(min + span * (1 + Math.cos(phase)) / 2);
      if (nm !== slider.valueAsNumber) display(nm);
    }
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    const playing = !video.paused;
    toggle.classList.toggle('playing', playing);
    toggle.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' wavelength sweep');
    cancelAnimationFrame(frame);
    if (playing) tick();
  }
  function update() {
    if (!enabled || !visible || document.hidden) video.pause();
    else video.play().catch(error => {
      if (error.name !== 'AbortError') enabled = false;
      sync();
    });
  }
  function seek() {
    if (seekTo === null || !video.duration || video.seeking) return;
    const target = seekTo;
    seekTo = null;
    video.currentTime = target * video.duration;
  }
  function stop() {
    enabled = false;
    video.pause();
    sync();
  }
  slider.addEventListener('pointerdown', stop);
  slider.addEventListener('input', () => {
    stop();
    display(slider.valueAsNumber);
    // Seek on the descending half so playing again always continues the sweep.
    seekTo = Math.acos(2 * (slider.valueAsNumber - min) / span - 1) / (2 * Math.PI);
    if (video.networkState === video.NETWORK_EMPTY || video.preload === 'none' && !video.duration) {
      video.preload = 'auto';
      video.load();
    } else seek();
  });
  video.addEventListener('loadedmetadata', seek);
  video.addEventListener('seeked', seek);
  video.addEventListener('play', sync);
  video.addEventListener('pause', sync);
  video.addEventListener('error', () => {
    stop();
    controls.hidden = true;
  });
  toggle.addEventListener('click', () => {
    enabled = video.paused;
    update();
  });
  reduced.addEventListener('change', stop);
  document.addEventListener('visibilitychange', update);
  display(+slider.max);
  controls.hidden = false;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }).observe(video);
  } else update();
})();
