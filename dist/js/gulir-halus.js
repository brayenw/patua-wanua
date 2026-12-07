(() => {
  const { Lenis, gsap, ScrollTrigger } = window;
  if (!Lenis || !gsap || !ScrollTrigger) return;

  gsap.matchMedia().add('(prefers-reduced-motion: no-preference)', () => {
    const lenis = new Lenis({
      anchors: true,
      lerp: 0.12,
      allowNestedScroll: true,
      // Let the browser convert Shift + wheel into horizontal scrolling.
      virtualScroll: ({ event }) => !event.shiftKey
    });
    const tick = seconds => lenis.raf(seconds * 1000);
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(tick);

    return () => {
      gsap.ticker.remove(tick);
      lenis.destroy();
    };
  });
})();
