// Kartu informasi bisa dibuka menjadi tampilan baca yang lebih besar.
import { newsCategory } from './foto-berita.js';

const track = document.querySelector('#kartu-informasi');
const motion = matchMedia('(prefers-reduced-motion: no-preference)');
const dialog = document.createElement('dialog');
dialog.className = 'info-dialog';
dialog.setAttribute('aria-labelledby', 'judul-baca-berita');
// Lenis must not take over wheel scrolling inside the reader.
dialog.setAttribute('data-lenis-prevent', '');
const article = document.createElement('article');
const close = document.createElement('button');
close.type = 'button';
close.className = 'info-dialog-close';
close.setAttribute('aria-label', 'Tutup berita');
close.textContent = '×';
dialog.append(article);
document.body.append(dialog);

let opener;
let sourceCard;
let closing = false;

function grow(card, reverse = false) {
  if (!motion.matches || !card) return Promise.resolve();
  const from = card.getBoundingClientRect();
  const to = article.getBoundingClientRect();
  if (!from.width || !to.width) return Promise.resolve();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const scale = Math.min(from.width / to.width, 1);
  const frames = [
    { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0.4 },
    { transform: 'none', opacity: 1 }
  ];
  return article.animate(reverse ? frames.reverse() : frames, {
    duration: reverse ? 200 : 320, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: reverse ? 'forwards' : 'none'
  }).finished.catch(() => {});
}

function open(card) {
  const media = card.querySelector('.info-photo');
  const title = card.querySelector('h3');
  const link = card.querySelector(':scope > a');
  card.querySelector('video')?.pause();

  const content = [close];
  if (media) {
    const large = media.cloneNode(false);
    large.className = 'info-dialog-media';
    if (large.tagName === 'IMG') {
      large.loading = 'eager';
      large.removeAttribute('width');
      large.removeAttribute('height');
    }
    content.push(large);
  }
  const body = document.createElement('div');
  body.className = 'info-dialog-body';
  const category = document.createElement('p');
  category.className = 'info-dialog-category';
  category.textContent = newsCategory(card.dataset.category).title;
  const heading = document.createElement('h2');
  heading.id = 'judul-baca-berita';
  heading.textContent = title.textContent;
  body.append(category, heading);
  const subtitle = card.querySelector('.info-subtitle');
  if (subtitle) {
    const sub = document.createElement('p');
    sub.className = 'info-dialog-subtitle';
    sub.textContent = subtitle.textContent;
    body.append(sub);
  }
  const text = document.createElement('p');
  text.className = 'info-dialog-text';
  // The card itself only shows a summary. The full text is kept hidden in the card.
  text.textContent = (card.querySelector('.info-full') ?? card.querySelector(':scope > p:not(.info-subtitle)')).textContent;
  body.append(text);
  if (link) {
    const action = link.cloneNode(true);
    action.className = 'info-dialog-link';
    // In-page links close the reader before jumping to their section.
    if (action.getAttribute('href').startsWith('#')) action.addEventListener('click', () => dialog.close());
    body.append(action);
  }
  content.push(body);
  article.replaceChildren(...content);
  article.dataset.category = card.dataset.category || '';

  opener = card.querySelector('.info-open');
  sourceCard = card;
  closing = false;
  dialog.showModal();
  dialog.scrollTop = 0;
  watchBoard(dialog);
  close.focus();
  grow(card);
}

async function shut() {
  if (!dialog.open || closing) return;
  closing = true;
  article.querySelector('video')?.pause();
  await grow(sourceCard, true);
  article.getAnimations().forEach(animation => animation.cancel());
  dialog.close();
}

dialog.addEventListener('close', () => {
  article.querySelector('video')?.pause();
  opener?.focus({ preventScroll: true });
  closing = false;
});
dialog.addEventListener('cancel', event => {
  event.preventDefault();
  shut();
});
// A click on the dimmed area outside the article closes the reader.
dialog.addEventListener('click', event => { if (event.target === dialog) shut(); });
close.addEventListener('click', shut);

function prepare(card) {
  const title = card.querySelector('h3');
  if (!title || title.querySelector('.info-open')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'info-open';
  button.setAttribute('aria-haspopup', 'dialog');
  button.textContent = title.textContent;
  title.replaceChildren(button);
  card.classList.add('info-card-readable');
}

// A long text scrolls inside the board, in this reader and in the profile board.
// The board fades out at the bottom while more text follows.
const boardSizes = new ResizeObserver(entries => entries.forEach(entry => markMore(entry.target)));
const watchedBoards = new Map();
function markMore(body) {
  body.classList.toggle('info-dialog-more', body.scrollHeight - body.scrollTop - body.clientHeight > 4);
}
document.addEventListener('scroll', event => {
  if (event.target instanceof Element && event.target.matches('.info-dialog-body')) markMore(event.target);
}, true);
// Called when a board opens. profil.js uses it through window.
function watchBoard(board) {
  const body = board.querySelector('.info-dialog-body');
  if (watchedBoards.has(board)) boardSizes.unobserve(watchedBoards.get(board));
  watchedBoards.set(board, body);
  boardSizes.observe(body);
  markMore(body);
}
window.watchBoard = watchBoard;

for (const card of track.children) prepare(card);
track.addEventListener('click', event => {
  const card = event.target.closest('#kartu-informasi > li');
  // Links and video controls keep their own behaviour.
  if (!card || event.target.closest('a, video')) return;
  open(card);
});
