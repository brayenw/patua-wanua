for (const image of document.querySelectorAll('img.info-photo, .profile-photo, .profile-logo')) {
  if (image.complete) continue;
  image.classList.add('is-loading');
  const finish = () => {
    image.classList.remove('is-loading');
    image.removeEventListener('load', finish);
    image.removeEventListener('error', finish);
  };
  image.addEventListener('load', finish);
  image.addEventListener('error', finish);
}
