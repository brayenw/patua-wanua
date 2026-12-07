(() => {
  if (!window.Motion || !window.IntersectionObserver) return;
  const { animate, hover, inView } = window.Motion;
  const main = document.querySelector('main');
  const cards = [...main.querySelectorAll('.program, .profile-card, .info-track > li, .participant-cards > div')];
  const motionPreference = matchMedia('(prefers-reduced-motion: no-preference)');
  const transparentShadow = '0px 5px 14px rgba(18, 55, 70, 0)';
  const raisedShadow = '0px 5px 14px rgba(18, 55, 70, .16)';
  let cleanup;

  function configure() {
    cleanup?.();
    cleanup = undefined;
    if (!motionPreference.matches) return;

    main.classList.add('animasi-kartu');
    const reveals = new Map();
    const highlights = new Map();
    const stopObserving = inView(cards, card => {
      reveals.get(card)?.stop();
      reveals.set(card, animate(card, {
        opacity: [0.45, 1], transform: ['translateY(9px)', 'translateY(0px)']
      }, { duration: 0.36, ease: 'easeOut' }));
      return () => {
        if (card.matches(':focus-within')) return;
        reveals.get(card)?.stop();
        reveals.set(card, animate(card, { opacity: 0.65 }, { duration: 0.16 }));
      };
    }, { amount: 0.08 });

    function highlight(card, active) {
      highlights.get(card)?.stop();
      highlights.set(card, animate(card, {
        translate: active ? '0px -3px' : '0px 0px',
        boxShadow: active ? raisedShadow : transparentShadow
      }, { duration: 0.18, ease: 'easeOut' }));
    }
    const stopHover = hover(cards, card => {
      highlight(card, true);
      return () => highlight(card, false);
    });
    cleanup = () => {
      stopObserving();
      stopHover();
      for (const animation of [...reveals.values(), ...highlights.values()]) animation.stop();
      for (const card of cards) {
        for (const property of ['opacity', 'transform', 'translate', 'box-shadow']) card.style.removeProperty(property);
      }
      main.classList.remove('animasi-kartu');
    };
  }

  configure();
  motionPreference.addEventListener('change', configure);
})();
