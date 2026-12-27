(() => {
  'use strict';
  document.querySelectorAll('[data-current-year]').forEach(node => { node.textContent = String(new Date().getFullYear()); });
  const backToTop = document.getElementById('back-to-top');
  if (backToTop) {
    const updateBackToTop = () => { backToTop.hidden = window.scrollY < 400; };
    window.addEventListener('scroll', updateBackToTop, { passive: true });
    window.addEventListener('pageshow', updateBackToTop);
    backToTop.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
    updateBackToTop();
  }
  const nav = document.getElementById('main-nav');
  const menu = document.querySelector('.menu-toggle');
  const activePage = document.body.dataset.page;
  const readerModule = document.getElementById('evandelje-reader-module');
  readerModule?.addEventListener('error', () => {
    document.getElementById('reader-loading').hidden = true;
    document.getElementById('reader-failure').hidden = false;
  });
  nav?.querySelectorAll('[data-nav]').forEach(link => { if (link.dataset.nav === activePage) link.setAttribute('aria-current', 'page'); });
  function closeMenu() { nav?.classList.remove('open'); menu?.setAttribute('aria-expanded', 'false'); menu?.setAttribute('aria-label', 'Otvori izbornik'); }
  menu?.addEventListener('click', () => { const open = menu.getAttribute('aria-expanded') !== 'true'; nav?.classList.toggle('open', open); menu.setAttribute('aria-expanded', String(open)); menu.setAttribute('aria-label', open ? 'Zatvori izbornik' : 'Otvori izbornik'); });
  document.addEventListener('click', event => { if (!event.target.closest('.header-right')) closeMenu(); });
  window.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });
  const media = window.matchMedia('(min-width: 761px)');
  media.addEventListener('change', event => { if (event.matches) closeMenu(); });

  let invoker = null;
  function openDialog(dialog, trigger) { if (!dialog || dialog.open) return; invoker = trigger || document.activeElement; dialog.showModal(); document.body.classList.add('modal-open'); }
  document.addEventListener('click', event => {
    const trigger = event.target.closest('[data-open-dialog]');
    if (trigger) { const dialog = document.getElementById(trigger.dataset.openDialog); openDialog(dialog, trigger); }
    const close = event.target.closest('[data-close-dialog]');
    if (close) close.closest('dialog')?.close();
  });
  document.querySelectorAll('dialog').forEach(dialog => {
    dialog.addEventListener('click', event => { if (event.target !== dialog) return; const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); });
    dialog.addEventListener('close', () => { if (!document.querySelector('dialog[open]')) document.body.classList.remove('modal-open'); invoker?.focus({ preventScroll: true }); });
  });
  const imageDialog = document.getElementById('image-dialog');
  const image = document.getElementById('dialog-image');
  const caption = document.getElementById('image-caption');
  const previous = document.getElementById('image-prev');
  const next = document.getElementById('image-next');
  const shots = [...document.querySelectorAll('[data-gallery]')];
  let current = 0;
  let single = false;
  function showImage(trigger) { if (!image || !imageDialog) return; image.src = trigger.dataset.image; image.alt = trigger.dataset.caption || 'Fotografija'; caption.textContent = trigger.dataset.caption || 'Fotografija'; previous.hidden = single; next.hidden = single; openDialog(imageDialog, trigger); }
  shots.forEach((shot, index) => shot.addEventListener('click', () => { single = false; current = index; showImage(shot); }));
  document.querySelectorAll('[data-single-image]').forEach(shot => shot.addEventListener('click', () => { single = true; showImage(shot); }));
  previous?.addEventListener('click', () => { if (single || !shots.length) return; current = (current - 1 + shots.length) % shots.length; showImage(shots[current]); });
  next?.addEventListener('click', () => { if (single || !shots.length) return; current = (current + 1) % shots.length; showImage(shots[current]); });
  imageDialog?.addEventListener('keydown', event => { if (event.key === 'ArrowLeft') previous.click(); if (event.key === 'ArrowRight') next.click(); });
  imageDialog?.addEventListener('close', () => image.removeAttribute('src'));

  // Preserve old public section links after moving these sections to their own page.
  if (activePage === 'mps' && ['#autori', '#izvor', '#kontakt'].includes(location.hash)) {
    const destination = nav?.querySelector('[data-nav="projekt"]');
    if (destination) location.replace(destination.href + location.hash);
  }
})();
