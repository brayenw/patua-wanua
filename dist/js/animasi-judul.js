(() => {
  const { gsap, ScrollTrigger, SplitText } = window;
  if (!gsap || !ScrollTrigger || !SplitText) return;
  gsap.registerPlugin(ScrollTrigger, SplitText);

  const main = document.querySelector('main');
  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    const splits = [];
    main.classList.add('animasi-judul');
    for (const heading of main.querySelectorAll('h1, h2, h3')) {
      if (!heading.textContent.trim()) continue;
      const split = SplitText.create(heading, {
        type: 'words', tag: 'span', wordsClass: 'kata-judul', aria: 'auto'
      });
      splits.push(split);
      gsap.from(split.words, {
        opacity: 0, y: '0.38em', duration: 0.48, stagger: 0.07, ease: 'power2.out',
        scrollTrigger: {
          trigger: heading, start: 'top 96%', end: 'bottom top',
          toggleActions: 'restart none restart none'
        }
      });
    }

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
      splits.forEach(split => split.revert());
      main.classList.remove('animasi-judul');
    };
  });
})();
