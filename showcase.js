'use strict';

(() => {
  const gallery = document.querySelector('.showcase');
  const scroller = gallery.querySelector('.slides');
  const slides = [...scroller.querySelectorAll('figure')];
  const tabs = [...gallery.querySelectorAll('.slide-tabs [data-slide]')];
  const screenshotViewer = document.querySelector('.screenshot-viewer');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const slideDuration = 5000;

  let hovering = false;
  let timer;
  let scrollRaf;

  function currentIndex() {
    if (!scroller.clientWidth) return 0;
    return Math.max(0, Math.min(slides.length - 1, Math.round(scroller.scrollLeft / scroller.clientWidth)));
  }

  function syncTabs(activeIndex) {
    tabs.forEach((tab, index) => {
      tab.setAttribute('aria-selected', String(index === activeIndex));
    });
  }

  function show(index, behavior = 'smooth') {
    const next = (index + slides.length) % slides.length;
    const wrap = index !== next;
    scroller.scrollTo({
      left: slides[next].offsetLeft,
      behavior: reducedMotion.matches || wrap ? 'instant' : behavior,
    });
    syncTabs(next);
  }

  function scheduleRotation() {
    clearTimeout(timer);
    if (
      screenshotViewer?.open ||
      reducedMotion.matches ||
      hovering ||
      document.hidden ||
      gallery.querySelector(':focus-visible')
    ) {
      return;
    }

    timer = setTimeout(() => {
      if (screenshotViewer?.open) return;
      show(currentIndex() + 1);
      scheduleRotation();
    }, slideDuration);
  }

  reducedMotion.addEventListener('change', scheduleRotation);
  document.addEventListener('visibilitychange', scheduleRotation);
  screenshotViewer?.addEventListener('close', scheduleRotation);
  gallery.addEventListener('focusin', scheduleRotation);
  gallery.addEventListener('focusout', () => queueMicrotask(scheduleRotation));

  gallery.addEventListener('pointerenter', event => {
    if (event.pointerType !== 'mouse') return;
    hovering = true;
    scheduleRotation();
  });

  gallery.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'mouse') return;
    hovering = false;
    scheduleRotation();
  });

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      show(Number(tab.dataset.slide), 'smooth');
      scheduleRotation();
    });
  });

  scroller.addEventListener('scroll', () => {
    cancelAnimationFrame(scrollRaf);
    scrollRaf = requestAnimationFrame(() => syncTabs(currentIndex()));
  }, {passive: true});

  gallery.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const current = currentIndex();
    const positions = {ArrowLeft: current - 1, ArrowRight: current + 1, Home: 0, End: slides.length - 1};
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    show(positions[event.key], 'instant');
    scheduleRotation();
  });

  window.addEventListener('lockedin:sync-slide', event => {
    const index = Number(event.detail?.index);
    if (Number.isInteger(index) && index >= 0 && index < slides.length) {
      show(index, 'instant');
    }
  });

  const initialSlide = slides.findIndex(slide => '#' + slide.id === location.hash);
  if (initialSlide > 0) {
    show(initialSlide, 'instant');
  } else {
    syncTabs(0);
  }
  scheduleRotation();
})();
