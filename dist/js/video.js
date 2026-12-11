const video = document.querySelector('.hero-video');
const buffer = document.querySelector('.hero-buffer');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
function play() {
  const playback = video.play();
  showBuffer();
  playback.catch(() => {
    if (video.paused || video.error) clearBuffer();
  });
}
function showBuffer() {
  buffer.classList.toggle('is-loading', !video.paused && !video.ended && !video.error && video.readyState < HTMLMediaElement.HAVE_FUTURE_DATA);
}
function clearBuffer() {
  buffer.classList.remove('is-loading');
}
for (const event of ['play', 'waiting', 'seeking', 'stalled', 'seeked']) video.addEventListener(event, showBuffer);
for (const event of ['playing', 'canplay', 'pause', 'ended', 'error', 'abort', 'emptied']) video.addEventListener(event, clearBuffer);
let pageLoaded = document.readyState === 'complete';
let inView = !('IntersectionObserver' in window);
// On a slow mobile connection the poster image stays, so the page content loads first.
const slowConnection = () => navigator.connection?.saveData || ['slow-2g', '2g', '3g'].includes(navigator.connection?.effectiveType);
function updatePlayback() {
  if (pageLoaded && inView && !document.hidden && !motion.matches && !slowConnection()) play();
  else video.pause();
}
if (!pageLoaded) window.addEventListener('load', () => {
  pageLoaded = true;
  updatePlayback();
}, { once: true });
if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    updatePlayback();
  }).observe(video);
}
document.addEventListener('visibilitychange', updatePlayback);
motion.addEventListener('change', updatePlayback);
updatePlayback();
