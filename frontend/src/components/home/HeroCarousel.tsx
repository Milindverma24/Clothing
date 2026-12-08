import React, { useCallback, useEffect, useState } from 'react';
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

export const HeroCarousel: React.FC = () => {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  const [hovering, setHovering] = useState(false);

  const go = useCallback((next: number) => setIndex((next + SLIDES.length) % SLIDES.length), []);

  useEffect(() => {
    if (paused || hovering) return;
    const t = window.setTimeout(() => go(index + 1), INTERVAL);
    return () => window.clearTimeout(t);
  }, [index, paused, hovering, go]);

  const slide = SLIDES[index];

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Featured"
      className="relative"
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
      onFocusCapture={() => setHovering(true)}
      onBlurCapture={() => setHovering(false)}
    >
      <div className="relative h-[62vh] min-h-[380px] overflow-hidden bg-paper md:h-[min(84vh,820px)] md:min-h-[560px]">
        {SLIDES.map((s, i) => (
          <img
            key={s.id}
            src={s.image}
            alt={i === index ? s.alt : ''}
            aria-hidden={i !== index}
            fetchPriority={i === 0 ? 'high' : 'low'}
            loading={i === 0 ? 'eager' : 'lazy'}
            className={cn(
              'absolute inset-0 h-full w-full object-cover object-center transition-[opacity,transform] duration-[1200ms] ease-out-soft',
              i === index ? 'scale-100 opacity-100' : 'scale-[1.02] opacity-0'
            )}
          />
        ))}
        {/* Soft wash on the left so dark type stays legible over the light studio walls. */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 hidden w-3/5 bg-gradient-to-r from-white/70 via-white/25 to-transparent md:block"
          aria-hidden="true"
        />

        <div className="absolute inset-0 hidden md:block">
          <div className="mx-auto flex h-full max-w-[1440px] items-end px-6 pb-20 lg:px-8 lg:pb-24">
            <HeroCopy slide={slide} key={slide.id} />
          </div>
        </div>
      </div>

      {/* Mobile: copy sits under the photo so the image is not covered. */}
      <div className="px-4 pb-2 pt-6 md:hidden">
        <HeroCopy slide={slide} key={slide.id} />
      </div>

      <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-4 sm:px-6 md:absolute md:inset-x-0 md:bottom-0 md:py-6 lg:px-8">
        <div className="flex flex-1 items-center gap-2" role="tablist" aria-label="Choose slide">
          {SLIDES.map((s, i) => (
            <button
              key={s.id}
              role="tab"
              aria-selected={i === index}
              aria-label={`Slide ${i + 1}: ${s.title}`}
              onClick={() => go(i)}
              className="group flex h-11 flex-1 items-center md:max-w-24"
            >
              <span className="relative block h-px w-full overflow-hidden bg-ink/20">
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
        <div className="flex items-center gap-1">
          <span className="mr-2 text-xs tabular-nums text-body" aria-live="polite">
            {String(index + 1).padStart(2, '0')} / {String(SLIDES.length).padStart(2, '0')}
          </span>
          <button
            onClick={() => go(index - 1)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-white/70"
            aria-label="Previous slide"
          >
            <ChevronLeft className="h-5 w-5" strokeWidth={1.5} />
          </button>
          <button
            onClick={() => go(index + 1)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-white/70"
            aria-label="Next slide"
          >
            <ChevronRight className="h-5 w-5" strokeWidth={1.5} />
          </button>
          <button
            onClick={() => setPaused((p) => !p)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-ink hover:bg-white/70"
            aria-label={paused ? 'Play slideshow' : 'Pause slideshow'}
          >
            {paused ? <Play className="h-4 w-4" strokeWidth={1.5} /> : <Pause className="h-4 w-4" strokeWidth={1.5} />}
          </button>
        </div>
      </div>
    </section>
  );
};

const HeroCopy: React.FC<{ slide: HeroSlide }> = ({ slide }) => (
  <div className="max-w-xl motion-safe:animate-[hero-in_700ms_cubic-bezier(0.22,1,0.36,1)_both]">
    <p className="text-sm text-body">{slide.kicker}</p>
    <h1 className="mt-2 font-display text-[44px] leading-[1] text-ink sm:text-6xl lg:text-[84px]">{slide.title}</h1>
    <p className="mt-4 max-w-md text-[15px] leading-relaxed text-body md:text-base">{slide.body}</p>
    <div className="mt-7 flex flex-wrap gap-3">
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
