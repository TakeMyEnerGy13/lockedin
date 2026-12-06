'use strict';

(() => {
  const dialog = document.querySelector('.screenshot-viewer');
  const viewport = dialog.querySelector('.viewer-viewport');
  const image = dialog.querySelector('.viewer-image');
  const zoomIn = dialog.querySelector('[data-zoom="in"]');
  const zoomOut = dialog.querySelector('[data-zoom="out"]');
  const zoomLevel = dialog.querySelector('.viewer-zoom-level');
  const titleEl = dialog.querySelector('.viewer-title');
  const counterEl = dialog.querySelector('.viewer-counter');
  const navButtons = [...dialog.querySelectorAll('[data-nav]')];
  const switcherButtons = [...dialog.querySelectorAll('[data-viewer-slide]')];
  const slideButtons = [...document.querySelectorAll('.slide-open')];

  const maxScale = 8;
  const zoomStep = 1.4;
  const pointers = new Map();

  let activeIndex = 0;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let fittedWidth = 0;
  let fittedHeight = 0;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function render() {
    const limitX = Math.max(0, (fittedWidth * scale - viewport.clientWidth) / 2);
    const limitY = Math.max(0, (fittedHeight * scale - viewport.clientHeight) / 2);
    offsetX = clamp(offsetX, -limitX, limitX);
    offsetY = clamp(offsetY, -limitY, limitY);
    image.style.transform = `translate(-50%, -50%) translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
    viewport.toggleAttribute('data-zoomed', scale > 1);
    zoomOut.setAttribute('aria-disabled', String(scale <= 1));
    zoomIn.setAttribute('aria-disabled', String(scale >= maxScale));
    if (zoomLevel) {
      zoomLevel.textContent = `${Math.round(scale * 100)}%`;
    }
  }

  function fitImage() {
    if (!dialog.open) return;
    const opener = slideButtons[activeIndex];
    const thumbnail = opener?.querySelector('img');
    const width = image.naturalWidth || thumbnail?.naturalWidth || thumbnail?.width || 1440;
    const height = image.naturalHeight || thumbnail?.naturalHeight || thumbnail?.height || 710;
    const ratio = Math.min(viewport.clientWidth / width, viewport.clientHeight / height, 1);
    fittedWidth = width * ratio;
    fittedHeight = height * ratio;
    image.style.width = fittedWidth + 'px';
    image.style.height = fittedHeight + 'px';
    render();
  }

  function viewportCenter() {
    const rect = viewport.getBoundingClientRect();
    return {x: rect.left + rect.width / 2, y: rect.top + rect.height / 2};
  }

  function transform(nextScale, from, to = from) {
    const center = viewportCenter();
    const anchor = from ?? center;
    const target = to ?? center;
    nextScale = clamp(nextScale, 1, maxScale);
    const ratio = nextScale / scale;

    offsetX = target.x - center.x - (anchor.x - center.x - offsetX) * ratio;
    offsetY = target.y - center.y - (anchor.y - center.y - offsetY) * ratio;
    scale = nextScale;
    render();
  }

  function gesture() {
    const [first, second] = pointers.values();
    if (!second) return {...first, distance: 0};
    return {
      x: (first.x + second.x) / 2,
      y: (first.y + second.y) / 2,
      distance: Math.hypot(first.x - second.x, first.y - second.y),
    };
  }

  function setSlide(index) {
    activeIndex = (index + slideButtons.length) % slideButtons.length;
    const button = slideButtons[activeIndex];
    const figure = button.closest('figure');
    const thumbnail = button.querySelector('img');

    image.src = thumbnail.currentSrc || thumbnail.src;
    image.alt = thumbnail.alt;
    pointers.clear();
    scale = 1;
    offsetX = 0;
    offsetY = 0;

    if (titleEl) {
      titleEl.textContent = figure?.dataset.title || '';
    }
    if (counterEl) {
      counterEl.textContent = `${activeIndex + 1} / ${slideButtons.length}`;
    }
    switcherButtons.forEach((btn, i) => {
      btn.setAttribute('aria-selected', String(i === activeIndex));
    });

    fitImage();
    window.dispatchEvent(new CustomEvent('lockedin:sync-slide', {detail: {index: activeIndex}}));
  }

  slideButtons.forEach((button, index) => {
    button.addEventListener('click', event => {
      if (event.defaultPrevented || dialog.open) return;
      dialog.showModal();
      setSlide(index);
    });
  });

  navButtons.forEach(button => {
    button.addEventListener('click', () => {
      setSlide(activeIndex + Number(button.dataset.nav));
    });
  });

  switcherButtons.forEach(button => {
    button.addEventListener('click', () => {
      setSlide(Number(button.dataset.viewerSlide));
    });
  });

  dialog.querySelector('.viewer-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    pointers.clear();
    slideButtons[activeIndex]?.focus({preventScroll: true});
  });

  new ResizeObserver(fitImage).observe(viewport);
  image.addEventListener('load', fitImage);
  zoomIn.addEventListener('click', () => transform(scale * zoomStep));
  zoomOut.addEventListener('click', () => transform(scale / zoomStep));

  viewport.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    viewport.setPointerCapture(event.pointerId);
  });
  viewport.addEventListener('pointermove', event => {
    if (!pointers.has(event.pointerId)) return;
    const before = gesture();
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    const after = gesture();
    const ratio = before.distance > 0 ? after.distance / before.distance : 1;
    transform(scale * ratio, before, after);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    viewport.addEventListener(type, event => pointers.delete(event.pointerId));
  }

  viewport.addEventListener('wheel', event => {
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport.clientHeight : 1;
    const delta = clamp(event.deltaY * unit, -100, 100);
    transform(scale * Math.exp(-delta * 0.01), {x: event.clientX, y: event.clientY});
  }, {passive: false});
  viewport.addEventListener('dblclick', event => {
    transform(scale > 1 ? 1 : 2, {x: event.clientX, y: event.clientY});
  });

  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;

    if (event.key === '+' || event.key === '=') {
      event.preventDefault();
      transform(scale * zoomStep);
      return;
    }
    if (event.key === '-' || event.key === '_') {
      event.preventDefault();
      transform(scale / zoomStep);
      return;
    }
    if (event.key === '0') {
      event.preventDefault();
      transform(1);
      return;
    }

    if (scale === 1) {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setSlide(activeIndex - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        setSlide(activeIndex + 1);
      }
      return;
    }

    const steps = {ArrowLeft: [48, 0], ArrowRight: [-48, 0], ArrowUp: [0, 48], ArrowDown: [0, -48]};
    if (!Object.hasOwn(steps, event.key)) return;
    event.preventDefault();
    const [dx, dy] = steps[event.key];
    const center = viewportCenter();
    transform(scale, center, {x: center.x + dx, y: center.y + dy});
  });
})();
