import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '../../utils/cn';

interface HeroMessage {
  id: string;
  kicker: string;
  title: string;
  body: string;
  primary: { label: string; to: string };
  secondary: { label: string; to: string };
}

const MESSAGES: HeroMessage[] = [
  {
    id: 'tailoring',
    kicker: 'The new season',
    title: 'Tailoring, kept simple.',
    body: 'Shirts, trousers and outerwear that work as hard on a Monday as they do on a Saturday.',
    primary: { label: 'Shop women', to: '/shop/women' },
    secondary: { label: 'Shop men', to: '/shop/men' },
  },
  {
    id: 'essentials',
    kicker: 'Essentials',
    title: 'The everyday uniform.',
    body: 'T-shirts, sweatshirts and easy trousers you will reach for on repeat.',
    primary: { label: 'Shop essentials', to: '/collections/essentials' },
    secondary: { label: 'New in', to: '/collections/new-arrivals' },
  },
  {
    id: 'formal',
    kicker: 'Workwear',
    title: 'Sharp for the week ahead.',
    body: 'Formal shirts, trousers and shoes, in colours that go with everything else you own.',
    primary: { label: 'Shop formal', to: '/search?q=formal' },
    secondary: { label: 'All collections', to: '/collections' },
  },
  {
    id: 'monochrome',
    kicker: 'Monochrome',
    title: 'Black, white and everything between.',
    body: 'Our most-worn colours, across clothing, shoes and accessories.',
    primary: { label: 'Shop black', to: '/search?q=black' },
    secondary: { label: 'Shop white', to: '/search?q=white' },
  },
];

/** Campaign and editorial photography for the moving wall, with their real sizes so nothing is cropped. */
const PHOTO = {
  campaign: { src: '/images/hero-campaign.jpg', w: 1376, h: 768 },
  essentials: { src: '/images/hero-campaign-essentials.jpg', w: 1376, h: 768 },
  tailoring: { src: '/images/hero-campaign-tailoring.jpg', w: 1376, h: 768 },
  outerwear: { src: '/images/hero-campaign-outerwear.jpg', w: 1376, h: 768 },
  men: { src: '/images/category-men.jpg', w: 896, h: 1200 },
  women: { src: '/images/category-women.jpg', w: 896, h: 1200 },
  accessories: { src: '/images/category-accessories.jpg', w: 896, h: 1200 },
  colEssentials: { src: '/images/collection-essentials.jpg', w: 1200, h: 896 },
  colNew: { src: '/images/collection-new-arrivals.jpg', w: 1200, h: 896 },
  colStreet: { src: '/images/collection-streetwear.jpg', w: 1200, h: 896 },
  fabric: { src: '/images/lookbook-fabric.jpg', w: 1024, h: 1024 },
  street: { src: '/images/lookbook-street.jpg', w: 1024, h: 1024 },
  architectural: { src: '/images/editorial-architectural.jpg', w: 1376, h: 768 },
} as const;
type Photo = (typeof PHOTO)[keyof typeof PHOTO];

/** Each row drifts at its own pace; alternate rows run the other way. */
const ROWS: { photos: Photo[]; seconds: number }[] = [
  { photos: [PHOTO.campaign, PHOTO.women, PHOTO.colEssentials, PHOTO.fabric, PHOTO.tailoring], seconds: 70 },
  { photos: [PHOTO.men, PHOTO.essentials, PHOTO.street, PHOTO.architectural, PHOTO.accessories], seconds: 85 },
  { photos: [PHOTO.colNew, PHOTO.outerwear, PHOTO.women, PHOTO.colStreet, PHOTO.campaign], seconds: 65 },
  { photos: [PHOTO.tailoring, PHOTO.fabric, PHOTO.men, PHOTO.essentials, PHOTO.colEssentials], seconds: 90 },
];

const INTERVAL = 6000;
const INTRO_KEY = 'nova_hero_intro_seen';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/**
 * Writes --px/--py (mouse, -1..1) and --sp (scroll, 0..1) on the hero, eased in one animation-frame
 * loop, so the 3D wall can follow the visitor without React re-rendering.
 */
function useHeroDepth(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion()) return;
    const finePointer = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    const target = { x: 0, y: 0, s: 0 };
    const current = { x: 0, y: 0, s: 0 };
    let frame = 0;

    const tick = () => {
      frame = 0;
      current.x += (target.x - current.x) * 0.06;
      current.y += (target.y - current.y) * 0.06;
      current.s += (target.s - current.s) * 0.2;
      el.style.setProperty('--px', current.x.toFixed(4));
      el.style.setProperty('--py', current.y.toFixed(4));
      el.style.setProperty('--sp', current.s.toFixed(4));
      if (
        Math.abs(target.x - current.x) > 0.0005 ||
        Math.abs(target.y - current.y) > 0.0005 ||
        Math.abs(target.s - current.s) > 0.0005
      ) {
        frame = requestAnimationFrame(tick);
      }
    };
    const kick = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const onScroll = () => {
      target.s = Math.min(1, Math.max(0, window.scrollY / (el.offsetHeight || 1)));
      kick();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      const r = el.getBoundingClientRect();
      target.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1));
      target.y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height) * 2 - 1));
      kick();
    };
    const onLeave = () => {
      target.x = 0;
      target.y = 0;
      kick();
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    if (finePointer) {
      el.addEventListener('pointermove', onMove);
      el.addEventListener('pointerleave', onLeave);
    }
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
    };
  }, [ref]);
}

/**
 * Home hero: a wall of Nova's campaign and editorial photography, tilted in 3D, with every row
 * drifting on its own like a moving wallpaper. The headline rotates through the season's messages.
 * Photos are always shown whole (no zoom, no crop). One pause button stops all of the motion.
 */
export const HeroCarousel: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(0);
  const [paused] = useState(prefersReducedMotion);
  const [offscreen, setOffscreen] = useState(false);
  const [intro] = useState(() => {
    if (prefersReducedMotion()) return false;
    try {
      return !sessionStorage.getItem(INTRO_KEY);
    } catch {
      return true;
    }
  });
  const [firstMessage, setFirstMessage] = useState(true);

  useHeroDepth(sectionRef);

  useEffect(() => {
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {}
    const el = sectionRef.current;
    if (!el) return;
    // The wall stops drifting while it is scrolled out of view.
    const io = new IntersectionObserver(([entry]) => setOffscreen(!entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const go = useCallback((next: number) => {
    setFirstMessage(false);
    setIndex((next + MESSAGES.length) % MESSAGES.length);
  }, []);

  useEffect(() => {
    if (paused) return;
    const t = window.setTimeout(() => go(index + 1), INTERVAL + (firstMessage && intro ? 1200 : 0));
    return () => window.clearTimeout(t);
  }, [index, paused, go, firstMessage, intro]);

  const message = MESSAGES[index];
  const entrance = firstMessage && intro;
  const copyDelay = entrance ? 700 : firstMessage ? 150 : 80;

  return (
    <section
      ref={sectionRef}
      aria-roledescription="carousel"
      aria-label="Featured"
      className={cn(
        'relative isolate overflow-hidden bg-paper',
        intro && 'hero-intro',
        (paused || offscreen) && 'is-wall-paused'
      )}
    >
      {/* The moving 3D wall. Decorative: the shop links are in the copy. */}
      <div className="hero-wall-stage pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <div className="hero-wall">
          {ROWS.map((row, r) => (
            <div key={r} className="hero-row" style={{ '--i': r } as React.CSSProperties}>
              <div className="hero-row-track" style={{ animationDuration: `${row.seconds}s` }}>
                {[0, 1].map((copy) =>
                  row.photos.map((p, i) => (
                    <div key={`${copy}-${i}`} className="hero-tile shrink-0 pr-4">
                      <img
                        src={p.src}
                        width={p.w}
                        height={p.h}
                        alt=""
                        draggable={false}
                        loading={r < 2 ? 'eager' : 'lazy'}
                        className="h-full w-auto rounded-2xl object-contain shadow-[0_20px_40px_-24px_rgba(17,17,17,0.45)]"
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
      {/* A light veil so the wall reads as backdrop, not clutter. */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-paper/25" aria-hidden="true" />

      <div className="hero-copy-fade relative mx-auto flex min-h-[calc(100svh-96px)] max-w-[1440px] items-center justify-center px-4 py-12 sm:px-6 md:max-h-[920px] md:min-h-[min(calc(100svh-96px),920px)]">
        <div className="hero-card-stage w-full max-w-[640px]">
          {/* Dark glass card floating in front of the wall; it tilts with the mouse. */}
          <div
            className={cn(
              'hero-card relative overflow-hidden rounded-[28px] border border-white/10 bg-ink/80 px-7 py-9 text-center text-white backdrop-blur-xl sm:px-12 sm:py-12',
              intro && 'hero-card-in'
            )}
          >
            <span className="hero-card-sheen pointer-events-none absolute inset-0" aria-hidden="true" />
            <HeroCopy message={message} key={message.id} delay={copyDelay} entrance={entrance} />
          </div>
        </div>
      </div>
    </section>
  );
};

const HeroCopy: React.FC<{ message: HeroMessage; delay: number; entrance: boolean }> = ({ message, delay, entrance }) => {
  const words = message.title.split(' ');
  const step = entrance ? 85 : 55;
  const afterTitle = delay + words.length * step + (entrance ? 250 : 150);
  return (
    <div className="relative flex flex-col items-center">
      <p
        data-hero-anim
        className="hero-anim-rise flex items-center gap-2.5 text-[12px] uppercase tracking-[0.22em] text-white/65"
        style={{ animationDelay: `${Math.max(0, delay - 150)}ms` }}
      >
        <img src="/shirt.png" alt="" className="h-4 w-4 invert" aria-hidden="true" />
        Nova
        <span className="h-px w-6 bg-white/30" aria-hidden="true" />
        {message.kicker}
      </p>
      {/* Two lines are always reserved, so the card keeps its size as messages change. */}
      <h1 className="mt-5 flex min-h-[2em] items-center justify-center font-display text-[40px] leading-[1] text-white sm:text-[56px] lg:text-[64px]">
        <span className="sr-only">{message.title}</span>
        <span aria-hidden="true">
          {words.map((word, i) => (
            <React.Fragment key={`${word}-${i}`}>
              <span className="-mb-[0.14em] inline-block overflow-hidden pb-[0.14em] align-top">
                <span
                  data-hero-anim
                  className={cn('inline-block', entrance ? 'hero-anim-word-long' : 'hero-anim-word')}
                  style={{ animationDelay: `${delay + i * step}ms` }}
                >
                  {word}
                </span>
              </span>
              {i < words.length - 1 && ' '}
            </React.Fragment>
          ))}
        </span>
      </h1>
      <p
        data-hero-anim
        className="hero-anim-rise mt-4 min-h-[3.25em] max-w-sm text-[15px] leading-relaxed text-white/70"
        style={{ animationDelay: `${afterTitle}ms` }}
      >
        {message.body}
      </p>
      <div
        data-hero-anim
        className="hero-anim-rise mt-7 flex flex-wrap justify-center gap-3"
        style={{ animationDelay: `${afterTitle + 120}ms` }}
      >
        <Link
          to={message.primary.to}
          className="group inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-ink sm:px-7 transition-colors hover:bg-white/85"
        >
          {message.primary.label}
          <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" strokeWidth={1.5} />
        </Link>
        <Link
          to={message.secondary.to}
          className="inline-flex min-h-12 items-center rounded-full border border-white/30 px-5 text-sm sm:px-7 font-medium text-white transition-colors hover:border-white hover:bg-white/10"
        >
          {message.secondary.label}
        </Link>
      </div>
    </div>
  );
};
