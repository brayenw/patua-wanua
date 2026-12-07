const headerMenu = document.querySelector('.header-menu');
document.addEventListener('click', event => {
  if (!headerMenu.contains(event.target) || event.target.closest('a')) headerMenu.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && headerMenu.open) {
    headerMenu.open = false;
    headerMenu.querySelector('summary').focus();
  }
});
