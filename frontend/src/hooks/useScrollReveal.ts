import { useEffect } from 'react';

/**
 * Reveals every [data-reveal] element inside `ref` as it scrolls into view (see .reveal-on in index.css).
 * Elements rendered later, such as products that arrive after the catalog loads, are picked up too.
 * With reduced motion or no IntersectionObserver nothing is hidden in the first place.
 */
export function useScrollReveal(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = ref.current;
    if (!root || typeof IntersectionObserver === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.classList.add('is-revealed');
          io.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }
    );
    const watch = (scope: ParentNode) => {
      scope.querySelectorAll('[data-reveal]:not(.is-revealed)').forEach((el) => io.observe(el));
    };

    watch(root);
    root.classList.add('reveal-on');

    const mo = new MutationObserver((mutations) => {
      for (const m of mutations) {
        m.addedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement)) return;
          if (node.matches('[data-reveal]:not(.is-revealed)')) io.observe(node);
          watch(node);
        });
      }
    });
    mo.observe(root, { childList: true, subtree: true });

    return () => {
      mo.disconnect();
      io.disconnect();
      root.classList.remove('reveal-on');
    };
  }, [ref]);
}
