// Research reader: on wider screens a click on a work opens its PDF in a full-screen dark dialog.
// On phones, without a PDF viewer, or without <dialog>, every work stays a plain link to the PDF.
(function () {
  'use strict';
  const reader = document.getElementById('reader');
  if (!reader || typeof reader.showModal !== 'function') return;
  const frame = document.getElementById('reader-frame');
  const cards = Array.from(document.querySelectorAll('a.paper'));
  const wide = window.matchMedia('(min-width: 760px)');
  // navigator.pdfViewerEnabled is false when the browser would only download the file.
  const canShowPdf = () => wide.matches && navigator.pdfViewerEnabled !== false;
  const text = (card, selector) => (card.querySelector(selector) || {}).textContent || '';
  let opener = null;

  function open(card) {
    const pdf = card.getAttribute('href');
    const thesis = /thesis/i.test(card.dataset.cite || '');
    document.getElementById('reader-kicker').textContent = [text(card, '.p-year'), text(card, '.p-venue')].filter(Boolean).join(' · ');
    document.getElementById('reader-title').textContent = text(card, '.p-title');
    document.getElementById('reader-cite').textContent = card.dataset.cite;
    document.getElementById('reader-open').href = pdf;
    const doi = document.getElementById('reader-doi');
    doi.href = card.dataset.doi;
    doi.textContent = thesis ? 'Thesis record' : 'Journal page';
    document.getElementById('reader-notice').textContent = card.dataset.notice;
    const link = document.getElementById('reader-notice-link');
    link.href = card.dataset.doi;
    link.textContent = card.dataset.doi;
    frame.src = pdf + '#view=FitH';
    cards.forEach((c) => c.removeAttribute('aria-current'));
    card.setAttribute('aria-current', 'true');
    opener = card;
    if (!reader.open) reader.showModal();
    document.getElementById('reader-close').focus();
  }

  // Runs however the dialog closes: the Close button, Esc, or the browser.
  reader.addEventListener('close', () => {
    frame.removeAttribute('src');
    cards.forEach((c) => c.removeAttribute('aria-current'));
    history.replaceState(null, '', location.pathname);
    if (opener) opener.focus({ preventScroll: true });
    opener = null;
  });

  cards.forEach((card) => {
    card.addEventListener('click', (event) => {
      if (!canShowPdf() || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      history.replaceState(null, '', '#' + card.parentElement.id);
      open(card);
    });
  });
  document.getElementById('reader-close').addEventListener('click', () => reader.close());

  const target = location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  const fromLink = target && target.querySelector(':scope > a.paper');
  if (fromLink && canShowPdf()) {
    fromLink.scrollIntoView({ block: 'center' });
    open(fromLink);
  }
})();
