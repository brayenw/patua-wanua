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
motion.addEventListener('change', () => motion.matches ? video.pause() : play());
if (!motion.matches) play();
