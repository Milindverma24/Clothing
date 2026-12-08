import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { cn } from '../../utils/cn';

interface HeroSlide {
  id: string;
  kicker: string;
  title: string;
  body: string;
  primary: { label: string; to: string };
  secondary: { label: string; to: string };
  image: string;
  alt: string;
}

const SLIDES: HeroSlide[] = [
  {
    id: 'tailoring',
    kicker: 'The new season',
    title: 'Tailoring, kept simple.',
    body: 'Shirts, trousers and outerwear that work as hard on a Monday as they do on a Saturday.',
    primary: { label: 'Shop women', to: '/shop/women' },
    secondary: { label: 'Shop men', to: '/shop/men' },
    image: '/images/hero-campaign.jpg',
    alt: 'Two models in a white structured jacket and a long black coat',
  },
  {
    id: 'essentials',
    kicker: 'Essentials',
    title: 'The everyday uniform.',
    body: 'T-shirts, sweatshirts and easy trousers you will reach for on repeat.',
    primary: { label: 'Shop essentials', to: '/collections/essentials' },
    secondary: { label: 'New in', to: '/collections/new-arrivals' },
    image: '/images/hero-campaign-essentials.jpg',
    alt: 'Two models in a cream hoodie set and a black sweatshirt with trousers',
  },
  {
    id: 'formal',
    kicker: 'Workwear',
    title: 'Sharp for the week ahead.',
    body: 'Formal shirts, trousers and shoes, in colours that go with everything else you own.',
    primary: { label: 'Shop formal', to: '/search?q=formal' },
    secondary: { label: 'All collections', to: '/collections' },
    image: '/images/hero-campaign-tailoring.jpg',
    alt: 'Models wearing dark tailored coats and trousers',
  },
  {
    id: 'monochrome',
    kicker: 'Monochrome',
    title: 'Black, white and everything between.',
    body: 'Our most-worn colours, across clothing, shoes and accessories.',
    primary: { label: 'Shop black', to: '/search?q=black' },
    secondary: { label: 'Shop white', to: '/search?q=white' },
    image: '/images/hero-campaign-outerwear.jpg',
    alt: 'Models in black and white layered outfits',
  },
];

const INTERVAL = 7000;
const INTRO_KEY = 'nova_hero_intro_seen';

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/**
 * Drives the hero's depth: --px/--py follow the mouse (-1..1) and --sp follows scroll (0..1).
 * Values are eased in one animation frame loop and written as CSS variables, so React never re-renders.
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
      current.x += (target.x - current.x) * 0.07;
      current.y += (target.y - current.y) * 0.07;
      current.s += (target.s - current.s) * 0.22;
      el.style.setProperty('--px', current.x.toFixed(4));
      el.style.setProperty('--py', current.y.toFixed(4));
      el.style.setProperty('--sp', current.s.toFixed(4));
      const moving =
        Math.abs(target.x - current.x) > 0.0005 ||
        Math.abs(target.y - current.y) > 0.0005 ||
        Math.abs(target.s - current.s) > 0.0005;
      if (moving) frame = requestAnimationFrame(tick);
    };
    const kick = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };

    const onScroll = () => {
      const height = el.offsetHeight || 1;
      target.s = Math.min(1, Math.max(0, window.scrollY / height));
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

export const HeroCarousel: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [hovering, setHovering] = useState(false);
  // Full entrance on the first visit of a session; a shorter one after that.
  const [intro] = useState(() => {
    if (prefersReducedMotion()) return false;
    try {
      return !sessionStorage.getItem(INTRO_KEY);
    } catch {
      return true;
    }
  });
  // The entrance waits for the first photo, so it never plays over an empty frame.
  const [waiting, setWaiting] = useState(intro);
  // Slow push-in on the current photo starts after the first paint.
  const [zoomed, setZoomed] = useState(false);
  const [firstSlide, setFirstSlide] = useState(true);

  useHeroDepth(sectionRef);

  useEffect(() => {
    try {
      sessionStorage.setItem(INTRO_KEY, '1');
    } catch {}
    const raf = requestAnimationFrame(() => setZoomed(true));
    const fallback = window.setTimeout(() => setWaiting(false), 1500);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(fallback);
    };
  }, []);

  const go = useCallback((next: number) => {
    setFirstSlide(false);
    setIndex((next + SLIDES.length) % SLIDES.length);
  }, []);

  useEffect(() => {
    if (paused || hovering || waiting) return;
    const t = window.setTimeout(() => go(index + 1), INTERVAL + (firstSlide && intro ? 1400 : 0));
    return () => window.clearTimeout(t);
  }, [index, paused, hovering, waiting, go, firstSlide, intro]);

  const slide = SLIDES[index];
  // Delay before the copy starts, so it lands after the photo on the entrance.
  const copyDelay = firstSlide && intro ? 650 : firstSlide ? 150 : 80;

  const controls = (
    <HeroControls
      index={index}
      paused={paused}
      hovering={hovering || waiting}
      onGo={go}
      onTogglePause={() => setPaused((p) => !p)}
      delay={intro ? 1450 : 550}
    />
  );

  return (
    <section
      ref={sectionRef}
      aria-roledescription="carousel"
      aria-label="Featured"
      className={cn('relative', intro && 'hero-intro', waiting && 'hero-waiting')}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocusCapture={() => setHovering(true)}
      onBlurCapture={() => setHovering(false)}
    >
      <div className="hero-stage relative h-[62vh] min-h-[380px] overflow-hidden md:h-[min(84vh,820px)] md:min-h-[560px]">
        <div className="hero-3d hero-frame-wrap absolute inset-0">
          <div className="hero-3d hero-frame absolute inset-0">
            {/* Photo layer: the deepest plane. */}
            <div className="hero-clip bg-paper">
              <div className="hero-photo-depth absolute inset-0">
                <div className="hero-zoom absolute inset-0">
                  {SLIDES.map((s, i) => (
                    <img
                      key={s.id}
                      src={s.image}
                      alt={i === index ? s.alt : ''}
                      aria-hidden={i !== index}
                      fetchPriority={i === 0 ? 'high' : 'low'}
                      loading={i === 0 ? 'eager' : 'lazy'}
                      onLoad={i === 0 ? () => setWaiting(false) : undefined}
                      ref={
                        i === 0
                          ? (img) => {
                              if (img?.complete && img.naturalWidth) setWaiting(false);
                            }
                          : undefined
                      }
                      className={cn(
                        'absolute inset-0 h-full w-full object-cover object-center',
                        i === index
                          ? cn('opacity-100', zoomed && 'scale-[1.06]')
                          : 'scale-100 opacity-0'
                      )}
                      style={{
                        transition:
                          i === index
                            ? `opacity 1200ms cubic-bezier(0.22,1,0.36,1), transform ${INTERVAL + 2500}ms linear`
                            : 'opacity 1200ms cubic-bezier(0.22,1,0.36,1), transform 0s linear 1200ms',
                      }}
                    />
                  ))}
                </div>
              </div>
              {/* Soft wash on the left so dark type stays legible over the light studio walls. */}
              <div
                className="pointer-events-none absolute inset-y-0 left-0 hidden w-3/5 bg-gradient-to-r from-white/70 via-white/25 to-transparent md:block"
                aria-hidden="true"
              />
            </div>

            {/* Copy layer: sits in front of the photo, so it moves against it as the scene tilts. */}
            <div className="hero-copy-depth absolute inset-0 hidden md:block">
              <div className="mx-auto flex h-full max-w-[1440px] flex-col justify-end px-6 pb-8 lg:px-8 lg:pb-10">
                <HeroCopy slide={slide} key={slide.id} delay={copyDelay} entrance={firstSlide && intro} />
                <div className="mt-12 lg:mt-14">{controls}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile: copy sits under the photo so the image is not covered. */}
      <div className="px-4 pb-2 pt-6 md:hidden">
        <HeroCopy slide={slide} key={slide.id} delay={copyDelay} entrance={firstSlide && intro} />
        <div className="mt-4">{controls}</div>
      </div>
    </section>
  );
};

const HeroControls: React.FC<{
  index: number;
  paused: boolean;
  hovering: boolean;
  onGo: (i: number) => void;
  onTogglePause: () => void;
  delay: number;
}> = ({ index, paused, hovering, onGo, onTogglePause, delay }) => (
  // Kept on the left, clear of the chat button in the bottom-right corner.
  <div
    data-hero-anim
    className="hero-anim-rise flex max-w-xl items-center gap-4"
    style={{ animationDelay: `${delay}ms` }}
  >
    <div className="flex flex-1 items-center gap-2" role="tablist" aria-label="Choose slide">
      {SLIDES.map((s, i) => (
        <button
          key={s.id}
          role="tab"
          aria-selected={i === index}
          aria-label={`Slide ${i + 1}: ${s.title}`}
          onClick={() => onGo(i)}
          className="group flex h-11 flex-1 items-center md:max-w-20"
        >
          <span className="relative block h-px w-full overflow-hidden bg-ink/20 transition-[height] group-hover:h-[2px]">
            <span
              className={cn(
                'absolute inset-y-0 left-0 bg-ink',
                i < index && 'w-full',
                i > index && 'w-0',
                i === index && (paused || hovering ? 'w-full' : 'w-0 animate-[hero-progress_linear_forwards]')
              )}
              style={i === index && !(paused || hovering) ? { animationDuration: `${INTERVAL}ms` } : undefined}
            />
          </span>
        </button>
      ))}
    </div>
    <div className="flex items-center">
      <span className="mr-2 text-xs tabular-nums text-body" aria-live="polite">
        {String(index + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}
      </span>
      <button
        onClick={() => onGo(index - 1)}
        className="flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-white/70"
        aria-label="Previous slide"
      >
        <ChevronLeft className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <button
        onClick={() => onGo(index + 1)}
        className="flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-white/70"
        aria-label="Next slide"
      >
        <ChevronRight className="h-5 w-5" strokeWidth={1.5} />
      </button>
      <button
        onClick={onTogglePause}
        className="flex h-11 w-11 items-center justify-center rounded-full text-ink transition-colors hover:bg-white/70"
        aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
      >
        {paused ? <Play className="h-4 w-4" strokeWidth={1.5} /> : <Pause className="h-4 w-4" strokeWidth={1.5} />}
      </button>
    </div>
  </div>
);

const HeroCopy: React.FC<{ slide: HeroSlide; delay: number; entrance: boolean }> = ({ slide, delay, entrance }) => {
  const words = slide.title.split(' ');
  const step = entrance ? 85 : 55;
  const afterTitle = delay + words.length * step + (entrance ? 250 : 150);
  return (
    <div className="max-w-xl">
      <p data-hero-anim className="hero-anim-rise text-sm text-body" style={{ animationDelay: `${Math.max(0, delay - 150)}ms` }}>
        {slide.kicker}
      </p>
      <h1 className="mt-2 font-display text-[44px] leading-[1] text-ink sm:text-6xl lg:text-[84px]">
        <span className="sr-only">{slide.title}</span>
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
        className="hero-anim-rise mt-4 max-w-md text-[15px] leading-relaxed text-body md:text-base"
        style={{ animationDelay: `${afterTitle}ms` }}
      >
        {slide.body}
      </p>
      <div
        data-hero-anim
        className="hero-anim-rise mt-7 flex flex-wrap gap-3"
        style={{ animationDelay: `${afterTitle + 120}ms` }}
      >
        <Link
          to={slide.primary.to}
          className="inline-flex min-h-12 items-center rounded-full bg-ink px-7 text-sm font-medium text-white transition-colors hover:bg-[#2a2a2a]"
        >
          {slide.primary.label}
        </Link>
        <Link
          to={slide.secondary.to}
          className="inline-flex min-h-12 items-center rounded-full border border-ink/25 bg-white/60 px-7 text-sm font-medium text-ink backdrop-blur transition-colors hover:border-ink hover:bg-white"
        >
          {slide.secondary.label}
        </Link>
      </div>
    </div>
  );
};
