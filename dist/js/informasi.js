const infoTrack = document.querySelector('.info-track');
const infoControls = document.querySelector('.info-controls');
const [previousInfo, nextInfo] = infoControls.querySelectorAll('button');
const infoPosition = infoControls.querySelector('.info-position');

function updateInfoControls() {
  const maxScroll = infoTrack.scrollWidth - infoTrack.clientWidth;
  infoControls.hidden = maxScroll <= 1;
  previousInfo.disabled = infoTrack.scrollLeft <= 1;
  nextInfo.disabled = infoTrack.scrollLeft >= maxScroll - 1;
  if (infoControls.hidden) return;
  const bounds = infoTrack.getBoundingClientRect();
  const cards = [...infoTrack.children];
  const visible = cards.filter(card => {
    const rect = card.getBoundingClientRect();
    return Math.min(rect.right, bounds.right) - Math.max(rect.left, bounds.left) >= rect.width / 2;
  });
  if (visible.length) {
    const first = cards.indexOf(visible[0]) + 1;
    const last = first + visible.length - 1;
    infoPosition.textContent = (first === last ? first : first + '–' + last) + ' dari ' + cards.length;
  }
}

function scrollInfo(direction) {
  const [first, second] = infoTrack.children;
  if (!second) return;
  const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
  infoTrack.scrollBy({ left: direction * step });
}

// Auto-advance: one card every few seconds, back to the first card after the last one.
const autoplayButton = infoControls.querySelector('.info-autoplay');
const autoplayDelay = 5000;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let autoplayStopped = false;
let pointerInside = false;
let infoVisible = false;
let lastInteraction = Date.now();

function readerOpen() {
  return Boolean(document.querySelector('.info-dialog')?.open);
}

// Keyboard users keep the cards still while they move through them.
function keyboardFocusInside() {
  try {
    return infoTrack.matches(':focus-visible, :has(:focus-visible)');
  } catch {
    return infoTrack.matches(':focus-within');
  }
}

function canAutoplay() {
  return !autoplayStopped && !reducedMotion.matches && !infoControls.hidden && infoVisible && !document.hidden &&
    !pointerInside && !keyboardFocusInside() && !readerOpen() &&
    Date.now() - lastInteraction >= autoplayDelay;
}

function advanceInfo() {
  if (!canAutoplay()) return;
  const maxScroll = infoTrack.scrollWidth - infoTrack.clientWidth;
  if (infoTrack.scrollLeft >= maxScroll - 1) infoTrack.scrollTo({ left: 0 });
  else scrollInfo(1);
  lastInteraction = Date.now();
}

function updateAutoplayButton() {
  autoplayButton.hidden = reducedMotion.matches;
  autoplayButton.textContent = autoplayStopped ? '▶' : '❚❚';
  autoplayButton.setAttribute('aria-label', autoplayStopped ? 'Lanjutkan geser otomatis' : 'Jeda geser otomatis');
}

// Any visitor interaction restarts the countdown, so the cards never move while being used.
const noteInteraction = () => { lastInteraction = Date.now(); };
for (const type of ['pointerdown', 'wheel', 'touchstart', 'keydown']) {
  infoTrack.addEventListener(type, noteInteraction, { passive: true });
}
infoTrack.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') pointerInside = true; });
infoTrack.addEventListener('pointerleave', () => { pointerInside = false; noteInteraction(); });
autoplayButton.addEventListener('click', () => {
  autoplayStopped = !autoplayStopped;
  noteInteraction();
  updateAutoplayButton();
});
reducedMotion.addEventListener('change', updateAutoplayButton);
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    infoVisible = entry.isIntersecting;
    if (infoVisible) noteInteraction();
  }, { threshold: 0.4 }).observe(infoTrack);
} else {
  infoVisible = true;
}
updateAutoplayButton();
setInterval(advanceInfo, 500);

previousInfo.addEventListener('click', () => { noteInteraction(); scrollInfo(-1); });
nextInfo.addEventListener('click', () => { noteInteraction(); scrollInfo(1); });
infoTrack.addEventListener('keydown', event => {
  if (event.target !== infoTrack || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  scrollInfo(event.key === 'ArrowRight' ? 1 : -1);
});
infoTrack.addEventListener('scroll', updateInfoControls, { passive: true });
new ResizeObserver(updateInfoControls).observe(infoTrack);
updateInfoControls();
