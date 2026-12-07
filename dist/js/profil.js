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
