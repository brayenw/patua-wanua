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
filterProfiles();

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
