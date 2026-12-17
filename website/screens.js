// Switch tools in place. Keep each editor mounted so drafts and selections survive.
(() => {
  const main = document.querySelector('#main');
  const buttons = [...main.querySelectorAll('[data-work]')];
  const panels = main.querySelectorAll('[data-pane]');
  const narrow = matchMedia('(max-width: 900px)');
  const preview = main.querySelector('[data-preview]');
  // Preview is the first mobile button in Studio, but can never occupy the editor column.
  const firstEditor = buttons.find(button => button !== preview);
  let editor = firstEditor.dataset.work;
  function show(view) {
    if (view === preview.dataset.work && !narrow.matches) view = editor;
    if (!buttons.some(button => button.dataset.work === view)) return;
    if (view !== preview.dataset.work) editor = view;
    main.dataset.view = view;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.work === view));
    for (const panel of panels) {
      const views = narrow.matches && panel.dataset.compact ? panel.dataset.compact : panel.dataset.pane;
      panel.hidden = !views.split(' ').includes(view);
    }
  }
  for (const button of buttons) button.addEventListener('click', () => show(button.dataset.work));
  const initial = buttons.find(button => '#' + button.getAttribute('aria-controls') === location.hash);
  const start = narrow.matches && preview.hasAttribute('data-first') ? preview : firstEditor;
  show((initial || start).dataset.work);
  const sync = () => show(main.dataset.view);
  narrow.addEventListener('change', sync);
  window.addEventListener('pageshow', sync);
  window.Workspace = { show };
})();
