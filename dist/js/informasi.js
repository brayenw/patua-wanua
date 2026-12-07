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

previousInfo.addEventListener('click', () => scrollInfo(-1));
nextInfo.addEventListener('click', () => scrollInfo(1));
infoTrack.addEventListener('keydown', event => {
  if (event.target !== infoTrack || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  scrollInfo(event.key === 'ArrowRight' ? 1 : -1);
});
infoTrack.addEventListener('scroll', updateInfoControls, { passive: true });
new ResizeObserver(updateInfoControls).observe(infoTrack);
updateInfoControls();
