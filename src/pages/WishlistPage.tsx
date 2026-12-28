
import React from 'react';
import { useTranslation } from 'react-i18next';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';

export function WishlistPage() {
  const { wishlist, navigate } = useStore();
  const { i18n } = useTranslation();

  const isArabic = i18n.language.toLowerCase().startsWith('ar');

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-16 lg:py-20"
    >
      <div className="pb-8 sm:pb-10 border-b border-[#C7B49D]/50 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.22em] uppercase text-[#82796F]">
            {isArabic ? 'اختياراتك المحفوظة' : 'Saved Selection'}
          </p>

          <h1 className="font-display text-3xl sm:text-4xl text-[#211D19] mt-2">
            {isArabic ? 'قائمة المفضلة' : 'Your Wishlist'}
          </h1>
        </div>

        <span className="text-xs text-[#82796F] tabular-nums">
          {isArabic
            ? `${wishlist.length} عطر محفوظ`
            : `${wishlist.length} fragrances saved`}
        </span>
      </div>

      {wishlist.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#C7B49D]/45 p-8 sm:p-14 mt-8 sm:mt-10 text-center space-y-5">
          <h2 className="font-display text-2xl text-[#211D19]">
            {isArabic
              ? 'قائمة المفضلة فارغة حاليًا'
              : 'Your wishlist is currently empty'}
          </h2>

          <p className="text-sm text-[#82796F] max-w-md mx-auto">
            {isArabic
              ? 'اختر علامة القلب على أي عطر من NOVELLA للاحتفاظ به في قائمة عطورك المفضلة.'
              : 'Select the heart icon on any NOVELLA composition to keep a personal fragrance edit here.'}
          </p>

          <button
            type="button"
            onClick={() => navigate('/perfumes')}
            className="min-h-[48px] px-7 py-3.5 bg-[#211D19] text-[#FFFFFF] text-xs tracking-[0.16em] uppercase hover:bg-[#C6A15B] hover:text-[#211D19] transition-colors"
          >
            {isArabic ? 'اكتشف العطور' : 'Discover Fragrances'}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7 pt-8 sm:pt-10">
          {wishlist.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
