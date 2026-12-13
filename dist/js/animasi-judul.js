(() => {
  const { gsap, ScrollTrigger, SplitText } = window;
  if (!gsap || !ScrollTrigger || !SplitText) return;
  gsap.registerPlugin(ScrollTrigger, SplitText);

  const main = document.querySelector('main');
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    let splits = [];
    let tweens = [];
    main.classList.add('animasi-judul');
    function build() {
      for (const heading of main.querySelectorAll('h1, h2, h3')) {
        if (!heading.textContent.trim()) continue;
        const split = SplitText.create(heading, {
          type: 'words', tag: 'span', wordsClass: 'kata-judul', aria: 'auto'
        });
        splits.push(split);
        tweens.push(gsap.from(split.words, {
          opacity: 0, y: '0.38em', duration: 0.48, stagger: 0.07, ease: 'power2.out',
          scrollTrigger: {
            trigger: heading, start: 'top 96%', end: 'bottom top',
            toggleActions: 'restart none restart none'
          }
        }));
      }
    }
    function clear() {
      tweens.forEach(tween => { tween.scrollTrigger?.kill(); tween.progress(1).kill(); });
      splits.forEach(split => split.revert());
      splits = [];
      tweens = [];
    }
    build();

    // Changing the language: whole headings are translated, then split again.
    const beforeLanguage = () => clear();
    const afterLanguage = () => { build(); ScrollTrigger.refresh(); };
    document.addEventListener('bahasa:sebelum', beforeLanguage);
    document.addEventListener('bahasa:sesudah', afterLanguage);

    // Filtering the directory moves headings farther down the page.
    let frame;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => ScrollTrigger.refresh());
    });
    observer.observe(main);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.removeEventListener('bahasa:sebelum', beforeLanguage);
      document.removeEventListener('bahasa:sesudah', afterLanguage);
      clear();
      main.classList.remove('animasi-judul');
    };
  });
})();
