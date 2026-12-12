'use strict';

const slideshow = document.querySelector('.hero-slideshow');
const slides = [...slideshow.querySelectorAll('.hero-slide')];
const controls = slideshow.querySelector('.hero-slideshow-controls');
const rotationButton = controls.querySelector('[data-slideshow-toggle]');
const position = slideshow.querySelector('#hero-slide-position');
const credit = slideshow.querySelector('#hero-photo-credit');
const caption = slideshow.querySelector('#hero-photo-description');
const status = slideshow.querySelector('#hero-slide-status');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let currentSlide = 0;
let requestedSlide = 0;
let selection = 0;
let rotationRequested = !reducedMotion.matches;
let pointerRotationRequested = false;
let pointerInside = false;
let visible = false;
let rotationTimer;

function showSlide(index, announce = false) {
  currentSlide = requestedSlide = index;
  slides.forEach((slide, slideIndex) => {
    slide.setAttribute('aria-hidden', String(slideIndex !== currentSlide));
    slide.setAttribute('aria-label', `${slideIndex + 1} of ${slides.length}`);
  });
  const active = slides[currentSlide];
  caption.textContent = active.dataset.caption;
  position.textContent = `${String(currentSlide + 1).padStart(2, '0')} / ${String(slides.length).padStart(2, '0')}`;
  const source = document.createElement(active.dataset.source ? 'a' : 'span');
  source.textContent = active.dataset.credit;
  if (active.dataset.source) {
    source.href = active.dataset.source;
    source.target = '_blank';
    source.rel = 'noopener';
    source.textContent += ' \u2197';
  }
  credit.replaceChildren(source);
  if (announce)
    status.textContent = `Photo ${currentSlide + 1} of ${slides.length}. ${active.querySelector('img').alt}`;
}

function wrapSlide(index) {
  return (index + slides.length) % slides.length;
}

async function loadSlide(index) {
  const image = slides[index].querySelector('img');
  if (!image.hasAttribute('src')) image.src = image.dataset.src;
  if (image.complete) return;
  try {
    await image.decode();
  } catch (error) {
    console.error(`Could not decode Pink slideshow photo: ${image.src}`, error);
  }
}

function syncRotation() {
  clearTimeout(rotationTimer);
  rotationTimer = undefined;
  const label = rotationRequested ? 'Pause photo slideshow' : 'Play photo slideshow';
  rotationButton.setAttribute('aria-label', label);
  rotationButton.title = label;
  rotationButton.querySelector('[data-pause-icon]').toggleAttribute('hidden', !rotationRequested);
  rotationButton.querySelector('[data-play-icon]').toggleAttribute('hidden', rotationRequested);
  if (
    rotationRequested &&
    requestedSlide === currentSlide &&
    !pointerInside &&
    visible &&
    !document.hidden &&
    !document.querySelector('dialog[open]')
  ) {
    const timer = setTimeout(async () => {
      const next = wrapSlide(currentSlide + 1);
      await loadSlide(next);
      if (rotationTimer !== timer) return;
      showSlide(next);
      syncRotation();
    }, 6000);
    rotationTimer = timer;
  }
}

async function selectSlide(index) {
  const request = ++selection;
  const next = (requestedSlide = wrapSlide(index));
  rotationRequested = false;
  syncRotation();
  await loadSlide(next);
  if (request === selection) {
    showSlide(next, true);
    syncRotation();
  }
}

controls.querySelector('[data-slide-previous]').addEventListener('click', () => selectSlide(requestedSlide - 1));
controls.querySelector('[data-slide-next]').addEventListener('click', () => selectSlide(requestedSlide + 1));
rotationButton.addEventListener('pointerdown', () => {
  // Capture the intended action before focus pauses rotation.
  pointerRotationRequested = rotationRequested;
});
rotationButton.addEventListener('click', (event) => {
  rotationRequested = !(event.detail > 0 ? pointerRotationRequested : rotationRequested);
  syncRotation();
});
slideshow.addEventListener('focusin', () => {
  rotationRequested = false;
  syncRotation();
});
slideshow.addEventListener('pointerenter', (event) => {
  if (event.pointerType === 'touch') return;
  pointerInside = true;
  syncRotation();
});
slideshow.addEventListener('pointerleave', (event) => {
  if (event.pointerType === 'touch') return;
  pointerInside = false;
  syncRotation();
});
controls.addEventListener('keydown', (event) => {
  const next = { ArrowLeft: requestedSlide - 1, ArrowRight: requestedSlide + 1, Home: 0, End: slides.length - 1 }[
    event.key
  ];
  if (next === undefined) return;
  event.preventDefault();
  selectSlide(next);
});
document.addEventListener('visibilitychange', syncRotation);
document.addEventListener(
  'toggle',
  (event) => {
    if (event.target.matches('dialog')) syncRotation();
  },
  true,
);
reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) rotationRequested = false;
  syncRotation();
});
new IntersectionObserver(
  ([entry]) => {
    visible = entry.intersectionRatio >= 0.15;
    syncRotation();
  },
  { threshold: 0.15 },
).observe(slideshow);
controls.hidden = slides.length < 2;
showSlide(0);
syncRotation();
