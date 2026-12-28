
import React, { useState } from 'react';
import { ArrowRight, ArrowLeft } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useTranslation } from 'react-i18next';

const FEATURED_COLLECTIONS = [
  {
    key: 'mensSummer',
    image: '/src/assets/images/summer.jpeg',
    href: '/perfumes?gender=men&season=summer',
  },
  {
    key: 'mensWinter',
    image: '/src/assets/images/winter.jpeg',
    href: '/perfumes?gender=men&season=winter',
  },
  {
    key: 'forHer',
    image: '/src/assets/images/Forher.jpeg',
    href: '/perfumes?gender=women',
  },
  {
    key: 'unisex',
    image: '/src/assets/images/AllSeason&Unisex.jpeg',
    href: '/perfumes?season=all_season',
  },
];

export function HomePage() {
  const { t, i18n } = useTranslation();
  const isArabic = i18n.language.startsWith('ar');
  const { settings, navigate } = useStore();

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubmitting, setNewsletterSubmitting] = useState(false);
  const [newsletterDone, setNewsletterDone] = useState(false);

  const DirectionArrow = isArabic ? ArrowLeft : ArrowRight;

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
  };

  return (
    <main dir={isArabic ? 'rtl' : 'ltr'}>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-[#211D19] text-white">
        <div className="absolute inset-1">
          <img
            src={
              settings.hero_image ||
              '/src/assets/images/hero_novella_perfume_1796703599371.jpg'
            }
            alt={t('home.heroAlt')}
            fetchPriority="high"
            decoding="async"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#211D19]/92 via-[#211D19]/65 to-[#211D19]/30" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#211D19]/80 via-transparent to-[#211D19]/30" />
        </div>

        <div className="relative z-10 mx-auto max-w-[1320px] px-4 py-20 sm:px-6 sm:py-32 lg:px-10 lg:py-44">
          <div className={`max-w-2xl space-y-5 sm:space-y-6 ${isArabic ? 'text-right' : 'text-left'}`}>
            <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#C6A15B] sm:text-xs sm:tracking-[0.28em]">
              {!isArabic && settings.hero_kicker
                ? settings.hero_kicker
                : t('home.heroKicker')}
            </p>

            <h1 className="font-display text-[clamp(2rem,5.5vw,3.75rem)] font-normal leading-[1.08] tracking-tight text-white [text-wrap:balance]">
              {!isArabic && settings.hero_heading
                ? settings.hero_heading
                : t('home.heroHeading')}
            </h1>

            <p className="max-w-lg text-sm font-light leading-relaxed text-[#F5F0E8]/90 sm:text-lg">
              {!isArabic && settings.hero_description
                ? settings.hero_description
                : t('home.heroDescription')}
            </p>

            <div className="pt-2 sm:pt-3">
              <button
                type="button"
                onClick={() => navigate('/perfumes')}
                className="inline-flex min-h-[48px] items-center justify-center gap-3 bg-[#C6A15B] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#211D19] transition-colors duration-200 hover:bg-white active:scale-[0.98] sm:px-8"
              >
                <span>
                  {!isArabic && settings.hero_cta
                    ? settings.hero_cta
                    : t('home.heroCta')}
                </span>
                <DirectionArrow className="h-4 w-4 shrink-0" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Collections */}
      <section className="relative overflow-hidden bg-[#F5F0E8] py-20 sm:py-24 lg:py-28">
        <div className="pointer-events-none absolute -right-40 top-20 h-96 w-96 rounded-full bg-[#C6A15B]/[0.045] blur-[100px]" />
        <div className="pointer-events-none absolute -left-40 bottom-0 h-96 w-96 rounded-full bg-[#C6A15B]/[0.04] blur-[100px]" />

        <div className="relative mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-14">
          {/* Section Header */}
          <div className="relative mb-12 flex flex-col items-center border-b border-[#C7B49D]/40 px-4 pb-10 pt-4 text-center sm:mb-14 sm:pb-12">
            <div className="mb-6 flex items-center justify-center gap-4">
              <span className="h-px w-9 bg-[#C6A15B]" />

              <p className="text-[10px] font-medium uppercase tracking-[0.35em] text-[#9B794B]">
                {t('home.world')}
              </p>

              <span className="h-px w-9 bg-[#C6A15B]" />
            </div>

            <h2 className="font-display text-3xl leading-tight tracking-[-0.025em] text-[#211D19] sm:text-5xl lg:text-[58px]">
              {t('home.signature')}
              <span className={`${isArabic ? 'mr-3' : 'ml-3'} italic text-[#A88758]`}>
                {t('home.collections')}
              </span>
            </h2>

            <p className="mt-5 max-w-xl text-[13px] leading-7 text-[#82796F] sm:text-sm">
              {t('home.collectionDescription')}
            </p>

            <div className="mt-7 flex items-center justify-center gap-2">
              <span className="h-px w-8 bg-[#C7B49D]" />
              <span className="h-1.5 w-1.5 rotate-45 bg-[#C6A15B]" />
              <span className="h-px w-8 bg-[#C7B49D]" />
            </div>
          </div>

          {/* Collections Grid */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 lg:gap-5">
            {FEATURED_COLLECTIONS.map((col, index) => {
              const collectionName = t(`home.${col.key}`);

              return (
                <article
                  key={col.key}
                  className="group relative flex flex-col"
                >
                  <button
                    type="button"
                    onClick={() => navigate(col.href)}
                    aria-label={t('home.exploreLabel', {
                      collection: collectionName,
                    })}
                    className="relative block w-full overflow-hidden bg-[#E8DFD2] text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#C6A15B]"
                  >
                    <div className="relative aspect-[3/4] overflow-hidden">
                      <img
                        src={col.image}
                        alt={collectionName}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-1000 ease-out group-hover:scale-[1.08]"
                      />

                      <div className="absolute inset-0 bg-gradient-to-t from-[#17120F]/85 via-[#17120F]/15 to-black/[0.04] opacity-90 transition-opacity duration-500 group-hover:opacity-100" />

                      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-5 sm:p-6">
                        <span className="text-[10px] tracking-[0.25em] text-white/75">
                          NOVELLA
                        </span>

                        <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/35 text-[10px] text-white backdrop-blur-sm transition-all duration-500 group-hover:border-[#C6A15B] group-hover:bg-[#C6A15B]">
                          0{index + 1}
                        </span>
                      </div>

                      <div className={`absolute inset-x-0 bottom-0 p-6 sm:p-7 ${isArabic ? 'text-right' : 'text-left'}`}>
                        <span className="mb-3 block text-[9px] uppercase tracking-[0.3em] text-[#D9BC8D]">
                          {t('home.explore')}
                        </span>

                        <h3 className="font-display text-[27px] leading-tight text-white sm:text-[29px]">
                          {collectionName}
                        </h3>

                        <div className="mt-5 flex items-center justify-between border-t border-white/30 pt-4">
                          <span className="text-[9px] uppercase tracking-[0.2em] text-white/80">
                            {t('home.discover')}
                          </span>

                          <span className="flex h-9 w-9 items-center justify-center rounded-full border border-white/50 text-white transition-all duration-300 group-hover:border-[#C6A15B] group-hover:bg-[#C6A15B] group-hover:text-white">
                            <DirectionArrow className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </button>

                  <div className="mt-4 flex items-center justify-between border-b border-[#C7B49D]/50 pb-3">
                    <span className="text-[5px] uppercase tracking-[0.10em] text-[#82796F]" />
                    <span className="h-px w-8 bg-[#C6A15B] transition-all duration-500 group-hover:w-14" />
                  </div>
                </article>
              );
            })}
          </div>

          {/* Bottom Statement */}
          <div className="mt-14 flex flex-col items-center justify-center gap-3 text-center sm:mt-20">
            <span className="h-px w-10 bg-[#C6A15B]" />

            <p className="font-display text-lg italic text-[#82796F] sm:text-xl">
              {t('home.statement')}
            </p>

            <span className="text-[9px] uppercase tracking-[0.3em] text-[#A88758]">
              {t('home.brandLine')}
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
