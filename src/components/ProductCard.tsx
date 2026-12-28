
import React, { useState } from 'react';
import { Heart, ShoppingBag } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useStore } from '../context/StoreContext';
import type { Product } from '../types';

function toPriceNumber(value: unknown): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export function ProductCard({ product }: { product: Product }) {
  const { navigate, addToCart, isInWishlist, toggleWishlist } = useStore();
  const { t, i18n } = useTranslation();

  const isArabic = i18n.language.startsWith('ar');

  const [imgError, setImgError] = useState(false);

  const primaryImg = product.images?.[0]?.image_url || '';
  const inWishlist = isInWishlist(product.id);

  // Use the slug when available, otherwise fall back to the product ID.
  const productIdentifier =
    typeof product.slug === 'string' && product.slug.trim()
      ? product.slug.trim()
      : String(product.id);

  const productDetailsPath = `/perfume/${encodeURIComponent(productIdentifier)}`;

  const displaySize =
    product.sizes?.find((s) => Number(s.size_ml) === 50) ??
    product.sizes?.[0];

  const activePriceValue = displaySize
    ? displaySize.sale_price ?? displaySize.price
    : product.sale_price ?? product.price;

  const originalPriceValue = displaySize
    ? displaySize.price
    : product.price;

  const activePrice = toPriceNumber(activePriceValue);
  const originalPrice = toPriceNumber(originalPriceValue);

  const hasSale =
    activePriceValue !== null &&
    activePriceValue !== undefined &&
    activePrice < originalPrice;

  const outOfStock = Number(product.stock_quantity) <= 0;

  const formattedActivePrice = activePrice.toFixed(2);
  const formattedOriginalPrice = originalPrice.toFixed(2);

  const genderLabel: Record<string, string> = {
    men: t('productCard.gender.men'),
    women: t('productCard.gender.women'),
    unisex: t('productCard.gender.unisex'),
  };

  const seasonLabel: Record<string, string> = {
    summer: t('productCard.season.summer'),
    winter: t('productCard.season.winter'),
    all_season: t('productCard.season.allSeason'),
    'all-season': t('productCard.season.allSeason'),
  };

  const productStatus = outOfStock
    ? t('productCard.outOfStock')
    : product.is_new_arrival
      ? t('productCard.newArrival')
      : product.is_best_seller
        ? t('productCard.bestSeller')
        : t('productCard.sizeDescription', {
            size: displaySize?.size_ml ?? 50,
          });

  return (
    <article
      dir={isArabic ? 'rtl' : 'ltr'}
      className="group flex flex-col border border-[#C7B49D]/40 bg-white transition-all duration-200 hover:-translate-y-0.5 hover:border-[#C6A15B]"
    >
      {/* Product Image */}
      <div className="relative aspect-[4/3] overflow-hidden bg-[#EDE6DA]">
        <a
          href={productDetailsPath}
          onClick={(e) => {
            e.preventDefault();
            navigate(productDetailsPath);
          }}
          className="block h-full w-full"
        >
          {!imgError && primaryImg ? (
            <img
              src={primaryImg}
              alt={product.name}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#EDE6DA] to-[#DFD4C3] p-6 text-center">
              <span className="font-display text-xl tracking-[0.18em] text-[#211D19]">
                NOVELLA
              </span>

              <span className="mt-1 text-xs text-[#82796F]">
                {product.name}
              </span>
            </div>
          )}
        </a>

        {/* Wishlist */}
        <button
          type="button"
          onClick={() => void toggleWishlist(product.id)}
          aria-label={
            inWishlist
              ? t('productCard.removeWishlist', {
                  name: product.name,
                })
              : t('productCard.addWishlist', {
                  name: product.name,
                })
          }
          className={`absolute top-2.5 min-h-[44px] min-w-[44px] ${
            isArabic ? 'left-2.5' : 'right-2.5'
          } flex items-center justify-center border border-[#C7B49D]/50 bg-white/90 transition-colors active:scale-95 ${
            inWishlist
              ? 'text-[#C6A15B]'
              : 'text-[#211D19] hover:text-[#C6A15B]'
          }`}
        >
          <Heart
            className="h-4 w-4"
            fill={inWishlist ? 'currentColor' : 'none'}
            strokeWidth={1.6}
          />
        </button>
      </div>

      {/* Product Information */}
      <div className="flex flex-1 flex-col justify-between gap-4 p-4 sm:p-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5 text-[12px] tracking-[0.04em] text-[#82796F]">
            <span>
              {genderLabel[product.gender] ?? product.gender}
            </span>

            <span aria-hidden="true">·</span>

            <span>
              {seasonLabel[product.season] ?? product.season}
            </span>
          </div>

          <h3 className="font-display text-lg font-medium leading-snug text-[#211D19]">
            <a
              href={productDetailsPath}
              onClick={(e) => {
                e.preventDefault();
                navigate(productDetailsPath);
              }}
              className="inline-block py-0.5 transition-colors hover:text-[#C6A15B]"
            >
              {product.name}
            </a>
          </h3>

          <div className="text-[12px] text-[#82796F]">
            {productStatus}
          </div>
        </div>

        {/* Price and Cart */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[#C7B49D]/30 pt-3">
          <div className="flex flex-wrap items-baseline gap-2 tabular-nums">
            <span className="text-[15px] font-semibold text-[#211D19]">
              {formattedActivePrice} EGP
            </span>

            {hasSale && (
              <span className="text-xs text-[#82796F] line-through">
                {formattedOriginalPrice} EGP
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={outOfStock}
            onClick={() =>
              void addToCart(
                product.id,
                displaySize?.size_ml ?? 50,
                1,
                true
              )
            }
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 whitespace-nowrap bg-[#211D19] px-4 py-2 text-xs font-medium uppercase tracking-[0.12em] text-white transition-colors hover:bg-[#C6A15B] hover:text-[#211D19] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ShoppingBag className="h-3.5 w-3.5" />

            <span>
              {outOfStock
                ? t('productCard.soldOut')
                : t('productCard.addToBag')}
            </span>
          </button>
        </div>
      </div>
    </article>
  );
}
