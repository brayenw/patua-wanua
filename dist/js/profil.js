const profileSearch = document.querySelector('#cari-profil');
const profileProgram = document.querySelector('#program-profil');
const profileCards = [...document.querySelectorAll('#daftar-profil .profile-card')];
const profileReset = document.querySelector('#reset-profil');
const cleanText = value => value.toLocaleLowerCase('id').replace(/\s+/g, ' ').trim();
const profileText = profileCards.map(card => cleanText(card.textContent));

function filterProfiles() {
  const terms = cleanText(profileSearch.value).split(' ').filter(Boolean);
  let count = 0;
  profileCards.forEach((card, index) => {
    card.hidden = Boolean(profileProgram.value && card.dataset.program !== profileProgram.value) ||
      !terms.every(term => profileText[index].includes(term));
    if (!card.hidden) count++;
  });
  document.querySelector('#jumlah-profil').textContent = count ? count + ' profil ditampilkan' :
    profileCards.length ? 'Tidak ada profil yang cocok.' : 'Belum ada profil.';
  profileReset.hidden = count > 0 || !profileCards.length;
}
profileSearch.addEventListener('input', filterProfiles);
profileProgram.addEventListener('change', filterProfiles);
profileReset.addEventListener('click', () => {
  profileSearch.value = '';
  profileProgram.value = '';
  filterProfiles();
  profileSearch.focus();
});
document.querySelector('#pencarian-profil').hidden = false;

// With more than four profiles the list becomes a row that slides left and right.
// On wide screens two rows of two cards show at once; on phones one card at a time.
const slideLimit = 4;
const profileList = document.querySelector('#daftar-profil');
const slideControls = document.createElement('div');
slideControls.className = 'info-controls profile-controls';
slideControls.hidden = true;
slideControls.innerHTML = `<span class="info-position"></span>
  <button type="button" aria-label="Geser profil ke kiri" aria-controls="daftar-profil">←</button>
  <button type="button" aria-label="Geser profil ke kanan" aria-controls="daftar-profil">→</button>`;
const [previousProfiles, nextProfiles] = slideControls.querySelectorAll('button');
const slidePosition = slideControls.querySelector('.info-position');
document.querySelector('#jumlah-profil').after(slideControls);

function updateSlides() {
  const shown = profileCards.filter(card => !card.hidden);
  const slides = shown.length > slideLimit;
  profileList.classList.toggle('profile-slider', slides);
  if (slides) {
    profileList.tabIndex = 0;
    profileList.setAttribute('aria-label', 'Daftar profil, geser ke kiri atau kanan');
  } else {
    profileList.removeAttribute('tabindex');
    profileList.removeAttribute('aria-label');
  }
  const maxScroll = profileList.scrollWidth - profileList.clientWidth;
  slideControls.hidden = !slides || maxScroll <= 1;
  if (slideControls.hidden) return;
  previousProfiles.disabled = profileList.scrollLeft <= 1;
  nextProfiles.disabled = profileList.scrollLeft >= maxScroll - 1;
  const bounds = profileList.getBoundingClientRect();
  const visible = shown.filter(card => {
    const rect = card.getBoundingClientRect();
    return Math.min(rect.right, bounds.right) - Math.max(rect.left, bounds.left) >= rect.width / 2;
  });
  if (!visible.length) return;
  const first = shown.indexOf(visible[0]) + 1;
  const last = shown.indexOf(visible.at(-1)) + 1;
  slidePosition.textContent = (first === last ? first : first + '–' + last) + ' dari ' + shown.length;
}

// One step is one column of cards.
function slideProfiles(direction) {
  const shown = profileCards.filter(card => !card.hidden);
  const left = shown[0].getBoundingClientRect().left;
  const next = shown.find(card => card.getBoundingClientRect().left > left + 1);
  if (next) profileList.scrollBy({ left: direction * (next.getBoundingClientRect().left - left) });
}
previousProfiles.addEventListener('click', () => slideProfiles(-1));
nextProfiles.addEventListener('click', () => slideProfiles(1));
profileList.addEventListener('keydown', event => {
  if (event.target !== profileList || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  slideProfiles(event.key === 'ArrowRight' ? 1 : -1);
});
profileList.addEventListener('scroll', updateSlides, { passive: true });
new ResizeObserver(updateSlides).observe(profileList);
// A new search starts at the first card.
for (const [control, type] of [[profileSearch, 'input'], [profileProgram, 'change'], [profileReset, 'click']]) {
  control.addEventListener(type, () => {
    profileList.scrollLeft = 0;
    updateSlides();
  });
}
filterProfiles();
updateSlides();

// Kartu profil bisa dibuka menjadi papan informasi yang lebih besar.
const profileGrid = document.querySelector('#daftar-profil');
const profileMotion = matchMedia('(prefers-reduced-motion: no-preference)');
const profileDialog = document.createElement('dialog');
profileDialog.className = 'info-dialog profile-dialog';
profileDialog.setAttribute('aria-labelledby', 'judul-papan-profil');
profileDialog.setAttribute('data-lenis-prevent', '');
const profileBoard = document.createElement('article');
const profileClose = document.createElement('button');
profileClose.type = 'button';
profileClose.className = 'info-dialog-close';
profileClose.setAttribute('aria-label', 'Tutup profil');
profileClose.textContent = '×';
profileDialog.append(profileBoard);
document.body.append(profileDialog);

let profileOpener;
let profileSource;
let profileClosing = false;

function growProfile(card, reverse = false) {
  if (!profileMotion.matches || !card) return Promise.resolve();
  const from = card.getBoundingClientRect();
  const to = profileBoard.getBoundingClientRect();
  if (!from.width || !to.width) return Promise.resolve();
  const dx = from.left + from.width / 2 - (to.left + to.width / 2);
  const dy = from.top + from.height / 2 - (to.top + to.height / 2);
  const scale = Math.min(from.width / to.width, 1);
  const frames = [
    { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0.4 },
    { transform: 'none', opacity: 1 }
  ];
  return profileBoard.animate(reverse ? frames.reverse() : frames, {
    duration: reverse ? 200 : 320, easing: 'cubic-bezier(.2, .8, .2, 1)', fill: reverse ? 'forwards' : 'none'
  }).finished.catch(() => {});
}

function openProfile(card) {
  const content = [profileClose];
  const photo = card.querySelector('.profile-photo');
  if (photo) {
    const large = photo.cloneNode(false);
    large.className = 'info-dialog-media';
    large.loading = 'eager';
    content.push(large);
  }
  const body = card.querySelector('.profile-body').cloneNode(true);
  body.classList.add('info-dialog-body');
  const title = body.querySelector('h3');
  const heading = document.createElement('h2');
  heading.id = 'judul-papan-profil';
  heading.textContent = title.textContent;
  title.replaceWith(heading);
  body.querySelectorAll('img').forEach(image => { image.loading = 'eager'; });
  content.push(body);
  profileBoard.replaceChildren(...content);
  profileBoard.dataset.program = card.dataset.program || '';

  profileOpener = card.querySelector('.profile-open');
  profileSource = card;
  profileClosing = false;
  profileDialog.showModal();
  profileDialog.scrollTop = 0;
  window.watchBoard?.(profileDialog);
  profileClose.focus();
  growProfile(card);
}

async function shutProfile() {
  if (!profileDialog.open || profileClosing) return;
  profileClosing = true;
  await growProfile(profileSource, true);
  profileBoard.getAnimations().forEach(animation => animation.cancel());
  profileDialog.close();
}

profileDialog.addEventListener('close', () => {
  profileOpener?.focus({ preventScroll: true });
  profileClosing = false;
});
profileDialog.addEventListener('cancel', event => {
  event.preventDefault();
  shutProfile();
});
profileDialog.addEventListener('click', event => { if (event.target === profileDialog) shutProfile(); });
profileClose.addEventListener('click', shutProfile);

profileCards.forEach(card => {
  const title = card.querySelector('h3');
  if (!title) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'profile-open';
  button.setAttribute('aria-haspopup', 'dialog');
  button.textContent = title.textContent;
  title.replaceChildren(button);
  card.classList.add('profile-card-readable');
});
profileGrid.addEventListener('click', event => {
  const card = event.target.closest('.profile-card');
  // Tautan di dalam kartu (jika ada) tetap berjalan seperti biasa.
  if (!card || event.target.closest('a')) return;
  // Teks yang sedang diseleksi tidak membuka papan.
  if (String(getSelection()).trim()) return;
  openProfile(card);
});
