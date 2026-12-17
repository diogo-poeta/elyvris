// Research: the chosen work and the reader.
// Wide screens (1001 px and up): the list sits on the left and the chosen work, with its first page, on the right.
// A click chooses a work; a second click on it, or "Read", opens its PDF in a full-screen dark dialog.
// Medium screens: a click opens the reader at once. Phones, browsers without a PDF viewer or without <dialog>:
// every work stays a plain link to the PDF.
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const reader = $('reader'), view = $('papers-view'), main = $('main');
  const cards = Array.from(document.querySelectorAll('a.paper'));
  if (!cards.length) return;
  const hasDialog = !!reader && typeof reader.showModal === 'function';
  const frame = $('reader-frame');
  const wide = window.matchMedia('(min-width: 760px)');
  const room = window.matchMedia('(min-width: 1001px)');
  // navigator.pdfViewerEnabled is false when the browser would only download the file.
  const canShowPdf = () => hasDialog && wide.matches && navigator.pdfViewerEnabled !== false;
  const text = (card, selector) => (card.querySelector(selector) || {}).textContent || '';
  const isThesis = (card) => /thesis/i.test(card.dataset.cite || '');
  let opener = null, chosen = null;

  // ---- the reader ----
  function open(card) {
    const pdf = card.getAttribute('href');
    $('reader-kicker').textContent = [text(card, '.p-year'), text(card, '.p-venue')].filter(Boolean).join(' · ');
    $('reader-title').textContent = text(card, '.p-title');
    $('reader-cite').textContent = card.dataset.cite;
    $('reader-open').href = pdf;
    const doi = $('reader-doi');
    doi.href = card.dataset.doi;
    doi.textContent = isThesis(card) ? 'Thesis record' : 'Journal page';
    $('reader-notice').textContent = card.dataset.notice;
    const link = $('reader-notice-link');
    link.href = card.dataset.doi;
    link.textContent = card.dataset.doi;
    frame.src = pdf + '#view=FitH';
    mark(card);
    opener = card;
    history.replaceState(null, '', '#' + card.parentElement.id);
    if (!reader.open) reader.showModal();
    $('reader-close').focus();
  }

  // The lit row: the work being read, or, on wide screens, the chosen one.
  function mark(card) { cards.forEach((c) => (c === card ? c.setAttribute('aria-current', 'true') : c.removeAttribute('aria-current'))); }

  if (hasDialog) {
    // Runs however the dialog closes: the Close button, Esc, or the browser.
    reader.addEventListener('close', () => {
      frame.removeAttribute('src');
      mark(room.matches ? chosen : null);
      history.replaceState(null, '', location.pathname);
      const back = room.matches && view && !view.hidden ? $('view-read') : opener;
      if (back) back.focus({ preventScroll: true });
      opener = null;
    });
    $('reader-close').addEventListener('click', () => reader.close());
  }

  // ---- the chosen work (wide screens) ----
  function choose(card, animate) {
    chosen = card;
    mark(card);
    const title = text(card, '.p-title'), pdf = card.getAttribute('href');
    $('view-kicker').textContent = [text(card, '.p-year'), text(card, '.p-venue')].filter(Boolean).join(' · ');
    $('view-title').textContent = title;
    $('view-cite').textContent = card.dataset.cite;
    $('view-role').textContent = text(card, '.p-role');
    const fund = $('view-fund'), source = card.parentElement.querySelector(':scope > .p-fund');
    fund.replaceChildren(...(source ? Array.from(source.cloneNode(true).childNodes) : []));
    const img = $('view-img');
    img.src = card.dataset.page;
    img.alt = 'First page of ' + (isThesis(card) ? 'the thesis' : 'the article') + ': ' + title;
    $('view-read').href = pdf;
    const doi = $('view-doi');
    doi.href = card.dataset.doi;
    doi.textContent = isThesis(card) ? 'Thesis record' : 'Journal page';
    $('view-notice').textContent = card.dataset.notice;
    const link = $('view-notice-link');
    link.href = card.dataset.doi;
    link.textContent = card.dataset.doi;
    $('view-copy').textContent = 'Copy citation';
    if (animate) { view.classList.remove('is-new'); void view.offsetWidth; view.classList.add('is-new'); }
  }

  // Bring the chosen row into the list's view, without moving the page: centred when it is out of view,
  // or nudged just enough when it is cut at an edge (after a click).
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  function reveal(card, nudge) {
    const list = card.closest('.papers-list'), row = card.parentElement;
    if (!list || list.scrollHeight <= list.clientHeight) return;
    const top = row.offsetTop, bottom = top + row.offsetHeight, from = list.scrollTop, to = from + list.clientHeight;
    if (top >= from && bottom <= to) return;
    let y = top - (list.clientHeight - row.offsetHeight) / 2;
    if (nudge) y = top < from ? top : Math.min(top, bottom - list.clientHeight);
    list.scrollTo({ top: Math.max(0, y), behavior: nudge && !still.matches ? 'smooth' : 'auto' });
  }

  const visibleCards = () => cards.filter(card => !card.parentElement.hidden);
  const filters = document.querySelector('.paper-filters');
  filters.hidden = false;
  filters.addEventListener('click', event => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    const type = button.dataset.filter;
    for (const option of filters.children) option.setAttribute('aria-pressed', String(option === button));
    for (const card of cards) {
      card.parentElement.hidden = type !== 'all' && isThesis(card) !== (type === 'thesis');
    }
    $('in-progress').hidden = type !== 'all';
    if (chosen && chosen.parentElement.hidden) chosen = null;
    setRoom();
  });

  function setRoom() {
    const on = !!view && room.matches;
    if (view) view.hidden = !on;
    main.classList.toggle('has-view', on);
    if (on) { if (!chosen) choose(visibleCards()[0], false); else mark(chosen); requestAnimationFrame(() => reveal(chosen)); }
    else if (!(hasDialog && reader.open)) mark(null);
  }

  if (view) {
    $('view-read').addEventListener('click', (event) => {
      if (!chosen || !canShowPdf() || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      open(chosen);
    });
    $('view-copy').addEventListener('click', async () => {
      if (!chosen) return;
      const line = chosen.dataset.cite + '. ' + chosen.dataset.doi;
      const button = $('view-copy');
      try { await navigator.clipboard.writeText(line); button.textContent = 'Copied'; }
      catch (_) { button.textContent = 'Copy failed'; }
      setTimeout(() => { button.textContent = 'Copy citation'; }, 1600);
    });
    room.addEventListener('change', setRoom);
    setRoom();
  }

  cards.forEach(card => {
    card.addEventListener('click', (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      if (view && room.matches) {
        event.preventDefault();
        if (card === chosen && canShowPdf()) open(card);
        else if (card === chosen) location.href = card.getAttribute('href');
        else { choose(card, true); reveal(card, true); }
        return;
      }
      if (!canShowPdf()) return;
      event.preventDefault();
      open(card);
    });
    // In the list, the arrow keys move between works and choose them.
    card.addEventListener('keydown', (event) => {
      if (!(view && room.matches) || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
      const visible = visibleCards();
      const next = visible[visible.indexOf(card) + (event.key === 'ArrowDown' ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      next.focus({ preventScroll: true });
      choose(next, true);
      reveal(next);
    });
  });

  // A link to a work (research.html#ol-2024) chooses it and opens it.
  const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  const fromLink = target && target.querySelector(':scope > a.paper');
  if (fromLink) {
    const inRoom = view && room.matches;
    if (inRoom) {
      choose(fromLink, false);
      // The browser jumps to the row; on wide screens the whole room fits, so keep the page at the top
      // and scroll only the list.
      const settle = () => { window.scrollTo({ top: 0, behavior: 'instant' }); reveal(fromLink); };
      requestAnimationFrame(settle);
      window.addEventListener('load', settle, { once: true });
    }
    if (canShowPdf()) {
      if (!inRoom) fromLink.scrollIntoView({ block: 'center' });
      open(fromLink);
    }
  }
})();
