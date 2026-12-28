
import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown,
  Heart,
  Menu,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';

import { useStore } from '../context/StoreContext';
import { PWAInstallButton } from './PWAInstallButton';

const NAV_CONTENT = {
  brandName: 'NOVELLA',
  brandSubtitle: 'THE ART OF FRAGRANCE',

  menDropdown: {
    backgroundLetter: 'M',
    items: [
      {
        key: 'summer',
        link: '/perfumes?gender=men&season=summer',
      },
      {
        key: 'winter',
        link: '/perfumes?gender=men&season=winter',
      },
    ],
  },

  homeLink: '/',
  forHerLink: '/perfumes?gender=women',
  unisexLink: '/perfumes?season=all_season',
  wishlistLink: '/wishlist',
  accountLink: '/account',
};

export function Navbar() {
  const { t, i18n } = useTranslation();

  const isArabic = i18n.language.startsWith('ar');

  const toggleLanguage = () => {
    i18n.changeLanguage(isArabic ? 'en' : 'ar');
  };

  const {
    currentPath,
    navigate,
    settings,
    cart,
    setCartDrawerOpen,
    wishlist,
  } = useStore();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState(false);
  const [mobileAccordion, setMobileAccordion] = useState(false);

  const pathname = currentPath.split('?')[0];

  const handleLink = (to: string) => {
    setMobileOpen(false);
    setOpenMenu(false);
    setMobileAccordion(false);
    navigate(to);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setOpenMenu(false);
        setMobileAccordion(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const navLink = (path: string) => `
    relative flex h-full items-center
    whitespace-nowrap
    text-[10px] xl:text-[11px]
    font-medium tracking-[0.19em] uppercase
    transition-colors duration-300
    after:absolute after:bottom-0 after:left-0
    after:h-[1px] after:bg-[#A88758]
    after:transition-all after:duration-300
    ${pathname === path
      ? 'text-[#211D19] after:w-full'
      : 'text-[#777066] after:w-0 hover:text-[#211D19] hover:after:w-full'
    }
  `;

  const renderDropdown = () => {
    return (
      <div className="absolute left-0 top-full z-50 w-[270px] pt-5">
        <div className="border border-[#D8CCBB] bg-[#FBF9F5] shadow-[0_20px_50px_rgba(33,29,25,0.13)]">

          <div className="relative overflow-hidden border-b border-[#E6DED2] px-7 py-7">
            <span className="text-[9px] tracking-[0.3em] text-[#A88758]">
              {t('nav.menCollection')}
            </span>

            <h3 className="mt-3 font-display text-[25px] leading-tight text-[#211D19]">
              {t('nav.bold')}
            </h3>

            <span className="absolute -bottom-5 -right-2 font-display text-[95px] leading-none text-[#A88758]/[0.07]">
              {NAV_CONTENT.menDropdown.backgroundLetter}
            </span>
          </div>

          <div className="py-2">
            {NAV_CONTENT.menDropdown.items.map((item, index) => (
              <button
                key={item.link}
                type="button"
                onClick={() => handleLink(item.link)}
                className="group flex w-full items-center justify-between px-7 py-4 text-left transition-colors duration-300 hover:bg-[#F1EBE1]"
              >
                <span className="flex items-center gap-4">
                  <span className="text-[9px] tabular-nums text-[#B49A76]">
                    0{index + 1}
                  </span>

                  <span className="text-[10px] uppercase tracking-[0.14em] text-[#5F584F] transition-colors group-hover:text-[#211D19]">
                    {t(`nav.${item.key}`)}
                  </span>
                </span>

                <span className="translate-x-[-5px] text-[#A88758] opacity-0 transition-all duration-300 group-hover:translate-x-0 group-hover:opacity-100">
                  →
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderMobileAccordion = () => {
    return (
      <div className="space-y-1 pb-4 pl-4">
        {NAV_CONTENT.menDropdown.items.map((item) => (
          <button
            key={item.link}
            type="button"
            onClick={() => handleLink(item.link)}
            className="flex min-h-[42px] w-full items-center justify-between text-[10px] uppercase tracking-[0.12em] text-[#82796F] transition-colors hover:text-[#A88758]"
          >
            {t(`nav.${item.key}`)}
            <span className="pr-2">→</span>
          </button>
        ))}
      </div>
    );
  };

  return (
    <header className="sticky top-0 z-50 bg-[#F5F0E8] pt-safe">

      <div className="relative mx-auto grid h-[76px] max-w-[1500px] grid-cols-[1fr_auto_1fr] items-center border-b border-[#C7B49D]/40 px-4 sm:h-[88px] sm:px-8 lg:px-12">

        {/* LEFT NAVIGATION */}
        <div className="flex h-full items-center gap-3 lg:gap-8">

          <button
            type="button"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileOpen}
            className="flex h-10 w-10 items-center justify-start text-[#211D19] transition-colors hover:text-[#A88758] lg:hidden"
          >
            {mobileOpen ? (
              <X size={22} strokeWidth={1.4} />
            ) : (
              <Menu size={22} strokeWidth={1.4} />
            )}
          </button>

          <nav className="hidden h-full items-center gap-5 lg:flex xl:gap-8 2xl:gap-10">

            <a
              href={NAV_CONTENT.homeLink}
              onClick={(e) => {
                e.preventDefault();
                handleLink(NAV_CONTENT.homeLink);
              }}
              className={navLink(NAV_CONTENT.homeLink)}
            >
              {t('nav.home')}
            </a>

            <div
              className="relative flex h-full items-center"
              onMouseEnter={() => setOpenMenu(true)}
              onMouseLeave={() => setOpenMenu(false)}
            >
              <button
                type="button"
                onClick={() => setOpenMenu(!openMenu)}
                aria-expanded={openMenu}
                className={`flex h-full items-center gap-2 text-[10px] uppercase tracking-[0.19em] transition-colors xl:text-[11px] ${
                  openMenu
                    ? 'text-[#211D19]'
                    : 'text-[#777066] hover:text-[#211D19]'
                }`}
              >
                {t('nav.men')}

                <ChevronDown
                  size={12}
                  strokeWidth={1.5}
                  className={`transition-transform duration-300 ${
                    openMenu ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {openMenu && renderDropdown()}
            </div>

            <button
              type="button"
              onClick={() => handleLink(NAV_CONTENT.forHerLink)}
              className="flex h-full items-center whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.19em] text-[#777066] transition-colors duration-300 hover:text-[#A88758] xl:text-[11px]"
            >
              {t('nav.forHer')}
            </button>

            <button
              type="button"
              onClick={() => handleLink(NAV_CONTENT.unisexLink)}
              className="flex h-full items-center whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.13em] text-[#777066] transition-colors duration-300 hover:text-[#A88758] xl:text-[11px]"
            >
              {t('nav.unisex')}
            </button>
          </nav>
        </div>

        {/* CENTER BRAND */}
        <a
          href={NAV_CONTENT.homeLink}
          onClick={(e) => {
            e.preventDefault();
            handleLink(NAV_CONTENT.homeLink);
          }}
          className="group flex flex-col items-center justify-center text-center"
        >
          <span className="font-display text-[28px] font-medium leading-none tracking-[0.17em] text-[#211D19] transition-colors duration-300 group-hover:text-[#A88758] sm:text-[36px] sm:tracking-[0.22em] lg:text-[39px]">
            {settings.brand_name || NAV_CONTENT.brandName}
          </span>

          <span className="mt-2 text-[6px] font-medium tracking-[0.42em] text-[#A88758] sm:text-[8px]">
            {NAV_CONTENT.brandSubtitle}
          </span>
        </a>

        {/* RIGHT ACTIONS */}
        <div className="flex h-full items-center justify-end gap-1.5 sm:gap-3 lg:gap-5">

          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={isArabic ? 'Switch to English' : 'Switch to Arabic'}
            title={isArabic ? 'Switch to English' : 'Switch to Arabic'}
            className="flex h-10 min-w-[42px] shrink-0 items-center justify-center border border-[#C7B49D]/60 px-2 text-[10px] font-semibold tracking-wider text-[#A88758] transition-colors hover:border-[#A88758] hover:text-[#211D19]"
          >
            {isArabic ? 'EN' : 'عربي'}
          </button>

          <button
            type="button"
            onClick={() => handleLink(NAV_CONTENT.accountLink)}
            aria-label={t('nav.account')}
            title={t('nav.account')}
            className="group relative flex h-10 w-10 shrink-0 items-center justify-center text-[#211D19] transition-all duration-300 hover:text-[#A88758] focus-visible:outline-none"
          >
            <User size={22} strokeWidth={1.35} className="transition-all duration-300 group-hover:scale-110 group-active:scale-95" />
          </button>

          <button
            type="button"
            onClick={() => handleLink(NAV_CONTENT.wishlistLink)}
            aria-label={t('nav.wishlist')}
            title={t('nav.wishlist')}
            className="group relative flex h-10 w-10 shrink-0 items-center justify-center text-[#211D19] transition-all duration-300 hover:text-[#A88758] focus-visible:outline-none"
          >
            <Heart size={22} strokeWidth={1.35} className="transition-all duration-300 group-hover:scale-110 group-active:scale-95" />

            {wishlist.length > 0 && (
              <span className="absolute right-[3px] top-[3px] flex h-[14px] min-w-[14px] items-center justify-center rounded-full border border-[#F5F0E8] bg-[#A88758] px-1 text-[8px] font-medium text-white">
                {wishlist.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              setOpenMenu(false);
              setCartDrawerOpen(true);
            }}
            aria-label={`${t('nav.shoppingBag')}${cart.itemCount > 0 ? `, ${cart.itemCount} items` : ''}`}
            title={t('nav.shoppingBag')}
            className="group relative flex h-10 w-10 shrink-0 items-center justify-center text-[#211D19] transition-all duration-300 hover:text-[#A88758] focus-visible:outline-none"
          >
            <ShoppingBag size={22} strokeWidth={1.35} className="transition-all duration-300 group-hover:scale-110 group-active:scale-95" />

            {cart.itemCount > 0 && (
              <span className="absolute right-[1px] top-[1px] flex h-[14px] min-w-[14px] items-center justify-center rounded-full border border-[#F5F0E8] bg-[#A88758] px-1 text-[8px] font-medium leading-none text-white shadow-sm">
                {cart.itemCount > 99 ? '99+' : cart.itemCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* MOBILE DRAWER */}
      <div
        className={`absolute left-0 top-full z-40 w-full overflow-y-auto bg-[#F5F0E8] shadow-[0_20px_35px_rgba(33,29,25,0.08)] transition-all duration-300 lg:hidden ${
          mobileOpen
            ? 'max-h-[calc(100dvh-76px)] border-b border-[#C7B49D]/50 opacity-100'
            : 'pointer-events-none max-h-0 opacity-0'
        }`}
      >
        <nav className="px-6 pb-8 pt-5">

          <button
            type="button"
            onClick={() => handleLink(NAV_CONTENT.homeLink)}
            className="flex min-h-[52px] w-full items-center justify-between border-b border-[#C7B49D]/35 text-left"
          >
            <span className="text-[11px] uppercase tracking-[0.2em] text-[#211D19]">
              {t('nav.home')}
            </span>
          </button>

          <div className="border-b border-[#C7B49D]/35">
            <button
              type="button"
              onClick={() => setMobileAccordion(!mobileAccordion)}
              aria-expanded={mobileAccordion}
              className="flex min-h-[52px] w-full items-center justify-between"
            >
              <span className="text-[11px] uppercase tracking-[0.2em] text-[#211D19]">
                {t('nav.men')}
              </span>

              <ChevronDown
                size={16}
                className={`text-[#A88758] transition-transform duration-300 ${
                  mobileAccordion ? 'rotate-180' : ''
                }`}
              />
            </button>

            {mobileAccordion && renderMobileAccordion()}
          </div>

          <button
            type="button"
            onClick={() => handleLink(NAV_CONTENT.forHerLink)}
            className="flex min-h-[52px] w-full items-center justify-between border-b border-[#C7B49D]/35"
          >
            <span className="text-[11px] uppercase tracking-[0.2em] text-[#211D19]">
              {t('nav.forHer')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleLink(NAV_CONTENT.unisexLink)}
            className="flex min-h-[52px] w-full items-center justify-between border-b border-[#C7B49D]/35"
          >
            <span className="text-[11px] uppercase tracking-[0.16em] text-[#211D19]">
              {t('nav.unisex')}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleLink(NAV_CONTENT.accountLink)}
            className="flex min-h-[52px] w-full items-center justify-between border-b border-[#C7B49D]/35"
          >
            <span className="text-[11px] uppercase tracking-[0.2em] text-[#211D19]">
              {t('nav.account')}
            </span>
            <User size={17} strokeWidth={1.4} className="text-[#A88758]" />
          </button>

          <button
            type="button"
            onClick={() => handleLink(NAV_CONTENT.wishlistLink)}
            className="flex min-h-[52px] w-full items-center justify-between border-b border-[#C7B49D]/35"
          >
            <span className="text-[11px] uppercase tracking-[0.2em] text-[#211D19]">
              {t('nav.wishlist')}
            </span>

            <span className="text-[10px] text-[#A88758]">
              {wishlist.length}
            </span>
          </button>

          <div className="pt-6">
            <PWAInstallButton
              fullWidth
              onAction={() => setMobileOpen(false)}
            />
          </div>

          <div className="mt-8 flex items-center justify-center gap-3">
            <span className="h-px w-7 bg-[#C7B49D]" />

            <span className="font-display text-[15px] italic text-[#A88758]">
              {t('footer.brandLine')}
            </span>

            <span className="h-px w-7 bg-[#C7B49D]" />
          </div>
        </nav>
      </div>
    </header>
  );
}
