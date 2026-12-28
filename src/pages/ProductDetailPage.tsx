
import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Heart,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useStore } from '../context/StoreContext';
import type { Product } from '../types';

function toPriceNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toStockNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
}

export function ProductDetailPage({ slug }: { slug: string }) {
  const {
    apiFetch,
    addToCart,
    toggleWishlist,
    isInWishlist,
    navigate,
    settings,
  } = useStore();

  const { t, i18n } = useTranslation();
  const isArabic = i18n.language.startsWith('ar');

  // Local fallbacks keep this page bilingual even if a key is not yet
  // present in the shared translation file.
  const tr = (
    key: string,
    english: string,
    arabic: string,
    options?: Record<string, unknown>
  ) =>
    t(key, {
      ...options,
      defaultValue: isArabic ? arabic : english,
    });

  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedSizeMl, setSelectedSizeMl] = useState<number>(50);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    let active = true;

    const load = async () => {
      setLoading(true);

      try {
        const data = await apiFetch<{
          product?: Product;
        }>(`/api/products/${encodeURIComponent(slug)}`);

        if (!active) return;

        if (!data?.product) {
          setProduct(null);
          return;
        }

        const loadedProduct = data.product;
        const sizes = loadedProduct.sizes ?? [];

        setProduct(loadedProduct);
        setSelectedImageIdx(0);
        setQuantity(1);

        const preferredSize =
          sizes.find(
            (s) =>
              Number(s.size_ml) === 50 &&
              toStockNumber(s.stock_quantity) > 0
          ) ??
          sizes.find((s) => toStockNumber(s.stock_quantity) > 0) ??
          sizes[0];

        if (preferredSize) {
          setSelectedSizeMl(Number(preferredSize.size_ml));
        } else {
          setSelectedSizeMl(50);
        }
      } catch (error) {
        console.error('Product details loading failed:', error);

        if (active) {
          setProduct(null);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [apiFetch, slug]);

  if (loading) {
    return (
      <div
        dir={isArabic ? 'rtl' : 'ltr'}
        className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-12 sm:py-20"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          <div className="lg:col-span-6 aspect-[4/3] bg-[#EDE6DA] animate-pulse" />
          <div className="lg:col-span-6 space-y-4">
            <div className="h-8 w-2/3 bg-[#EDE6DA] animate-pulse" />
            <div className="h-24 w-full bg-[#EDE6DA] animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (!product) {
    return (
      <div
        dir={isArabic ? 'rtl' : 'ltr'}
        className="max-w-[820px] mx-auto px-4 sm:px-6 py-20 sm:py-24 text-center space-y-5"
      >
        <h1 className="font-display text-3xl sm:text-4xl text-[#211D19]">
          {tr('productDetail.notFound', 'Product not found', 'المنتج غير موجود')}
        </h1>

        <p className="text-sm text-[#82796F]">
          {tr('productDetail.unavailable', 'This fragrance is currently unavailable.', 'هذا العطر غير متاح حاليًا.')}
        </p>

        <button
          type="button"
          onClick={() => navigate('/perfumes')}
          className="min-h-[48px] px-7 py-3 bg-[#211D19] text-white text-xs tracking-[0.16em] uppercase"
        >
          {tr('productDetail.returnToCatalog', 'Return to collection', 'العودة إلى المجموعة')}
        </button>
      </div>
    );
  }

  const productSizes = product.sizes ?? [];
  const productImages = product.images ?? [];

  const activeSize =
    productSizes.find(
      (s) => Number(s.size_ml) === selectedSizeMl
    ) ?? productSizes[0];

  const displayPrice = toPriceNumber(
    activeSize
      ? activeSize.sale_price ?? activeSize.price
      : product.sale_price ?? product.price
  );

  const originalPrice = toPriceNumber(
    activeSize ? activeSize.price : product.price
  );

  const hasSale = displayPrice < originalPrice;

  const stockAvailable = toStockNumber(
    activeSize
      ? activeSize.stock_quantity
      : product.stock_quantity
  );

  const inWishlist = isInWishlist(product.id);

  const currentImg =
    productImages[selectedImageIdx]?.image_url ||
    productImages[0]?.image_url ||
    '';

  const fragranceNotes = product.fragrance_notes;
  const hasFragranceNotes = Boolean(
    fragranceNotes?.top?.length ||
    fragranceNotes?.heart?.length ||
    fragranceNotes?.base?.length
  );

  const shippingThreshold = toPriceNumber(
    settings.free_shipping_threshold || '600'
  );

  const genderLabels: Record<string, string> = {
    men: tr('productDetail.gender.men', 'For Him', 'للرجال'),
    women: tr('productDetail.gender.women', 'For Her', 'للنساء'),
    unisex: tr('productDetail.gender.unisex', 'Unisex', 'للجنسين'),
  };

  const seasonLabels: Record<string, string> = {
    summer: tr('productDetail.season.summer', 'Summer Collection', 'مجموعة الصيف'),
    winter: tr('productDetail.season.winter', 'Winter Collection', 'مجموعة الشتاء'),
    all_season: tr('productDetail.season.allSeason', 'All Season & Unisex', 'لكل المواسم والجنسين'),
    'all-season': tr('productDetail.season.allSeason', 'All Season & Unisex', 'لكل المواسم والجنسين'),
  };

  return (
    <main
      dir={isArabic ? 'rtl' : 'ltr'}
      className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-8 sm:py-12 lg:py-20"
    >
      <button
        type="button"
        onClick={() => navigate('/perfumes')}
        className="inline-flex items-center gap-2 min-h-[44px] text-xs tracking-[0.14em] uppercase text-[#82796F] hover:text-[#211D19] mb-6 sm:mb-10"
      >
        <ArrowLeft
          className={`w-4 h-4 ${isArabic ? 'rotate-180' : ''}`}
        />
        <span>{tr('productDetail.backToPerfumes', 'Back to perfumes', 'العودة إلى العطور')}</span>
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Product Image Gallery */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
          <div className="aspect-[4/3] bg-[#EDE6DA] border border-[#C7B49D]/40 overflow-hidden">
            {currentImg ? (
              <img
                src={currentImg}
                alt={product.name || 'NOVELLA fragrance'}
                fetchPriority="high"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center font-display text-2xl text-[#82796F]">
                NOVELLA
              </div>
            )}
          </div>

          {productImages.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {productImages.map((img, idx) => (
                <button
                  key={img.id ?? idx}
                  type="button"
                  onClick={() => setSelectedImageIdx(idx)}
                  aria-label={tr('productDetail.viewImage', 'View image', 'عرض الصورة', {
                    current: idx + 1,
                    total: productImages.length,
                    name: product.name,
                  })}
                  className={`min-h-[44px] aspect-[4/3] bg-[#EDE6DA] overflow-hidden border transition-colors ${selectedImageIdx === idx
                    ? 'border-[#C6A15B]'
                    : 'border-[#C7B49D]/40'
                    }`}
                >
                  <img
                    src={img.image_url}
                    alt={img.alt_text || product.name}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Purchase Module */}
        <div className="lg:col-span-6 space-y-6 sm:space-y-7 bg-white border border-[#C7B49D]/45 p-5 sm:p-10">
          <div className="space-y-3 border-b border-[#C7B49D]/40 pb-6">
            <div className="text-xs tracking-[0.16em] uppercase text-[#82796F] flex items-center gap-2 flex-wrap">
              <span>{product.brand || 'NOVELLA'}</span>

              <span aria-hidden="true">·</span>

              <span>
                {genderLabels[product.gender] ?? product.gender ?? tr('productDetail.gender.unisex', 'Unisex', 'للجنسين')}
              </span>

              <span aria-hidden="true">·</span>

              <span>
                {seasonLabels[product.season] ?? product.season?.replace(/_/g, ' ') ?? tr('productDetail.season.allSeason', 'All Season & Unisex', 'لكل المواسم والجنسين')}
              </span>

              {product.fragrance_family && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{product.fragrance_family}</span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl sm:text-4xl text-[#211D19]">
              {product.name}
            </h1>

            <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1 tabular-nums">
              <div className="flex items-baseline gap-3">
                <span className="text-2xl font-semibold text-[#211D19]">
                  {displayPrice.toFixed(2)} EGP
                </span>

                {hasSale && (
                  <span className="text-base text-[#82796F] line-through">
                    {originalPrice.toFixed(2)} EGP
                  </span>
                )}
              </div>

              <span className="text-xs text-[#82796F]" dir="ltr">
                SKU {activeSize?.sku || product.sku || 'N/A'}
              </span>
            </div>
          </div>

          <div className="relative overflow-hidden border border-[#C6A15B]/25 bg-gradient-to-br from-[#F8F5EF] via-white to-[#F0EBE2] px-5 py-4 shadow-[0_4px_20px_rgba(33,29,25,0.04)] group transition-all duration-500 hover:border-[#C6A15B]/50">

            {/* Decorative Gold Accent */}
            <div className="absolute top-0 left-0 w-[3px] h-full bg-gradient-to-b from-[#D8B875] via-[#A88758] to-transparent" />

            <div className="flex items-center gap-2 mb-3">
              <span className="w-5 h-[1px] bg-[#C6A15B]" />

              <p className="text-[10px] tracking-[0.3em] uppercase text-[#A88758] font-semibold">
                {isArabic ? 'العلامة التجارية' : 'BRAND'}
              </p>

              <span className="flex-1 h-[1px] bg-[#C6A15B]/20" />
            </div>
          <div className="mt-4">
            <p className="text-sm sm:text-base text-[#211D19]/85 leading-relaxed">
              {product.description ||
                tr(
                  'productDetail.defaultDescription',
                  'A distinctive fragrance crafted to leave a lasting impression.',
                  'عطر مميز صُمم ليترك أثرًا لا يُنسى.'
                )}
            </p>
          </div>

            <div className="mt-3 w-10 h-[2px] bg-gradient-to-r from-[#C6A15B] to-transparent transition-all duration-500 group-hover:w-20" />
          </div>



          {/* Olfactory Notes: render only notes saved for this fragrance */}
          {hasFragranceNotes && (
            <div className="space-y-3 py-5 border-y border-[#C7B49D]/40">
              <h2 className="text-xs tracking-[0.18em] uppercase text-[#82796F] font-medium">
                {tr('productDetail.olfactoryArchitecture', 'Olfactory Architecture', 'التكوين العطري')}
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                {fragranceNotes?.top?.length ? (
                  <div>
                    <div className="text-xs text-[#82796F] uppercase tracking-wider">
                      {tr('productDetail.topNotes', 'Top Notes', 'مقدمة العطر')}
                    </div>
                    <div className="text-[#211D19] mt-1">{fragranceNotes.top.join(', ')}</div>
                  </div>
                ) : null}

                {fragranceNotes?.heart?.length ? (
                  <div>
                    <div className="text-xs text-[#82796F] uppercase tracking-wider">
                      {tr('productDetail.heartNotes', 'Heart Notes', 'قلب العطر')}
                    </div>
                    <div className="text-[#211D19] mt-1">{fragranceNotes.heart.join(', ')}</div>
                  </div>
                ) : null}

                {fragranceNotes?.base?.length ? (
                  <div>
                    <div className="text-xs text-[#82796F] uppercase tracking-wider">
                      {tr('productDetail.baseNotes', 'Base Notes', 'قاعدة العطر')}
                    </div>
                    <div className="text-[#211D19] mt-1">{fragranceNotes.base.join(', ')}</div>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* Size Selector */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="tracking-[0.16em] uppercase text-[#82796F] font-medium">
                {tr('productDetail.selectVolume', 'Select Size', 'اختر الحجم')}
              </span>

              <span className="tabular-nums text-[#211D19]">
                {stockAvailable > 0
                  ? tr(
                    'productDetail.bottlesAvailable',
                    '{{count}} available',
                    '{{count}} متاح',
                    { count: stockAvailable }
                  )
                  : tr('productDetail.outOfStock', 'Out of Stock', 'نفد المخزون')}
              </span>
            </div>

            {productSizes.length > 0 ? (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                {productSizes.map((sz, idx) => {
                  const selected =
                    Number(sz.size_ml) === selectedSizeMl;

                  const sizePrice = toPriceNumber(
                    sz.sale_price ?? sz.price
                  );

                  return (
                    <button
                      key={sz.id ?? idx}
                      type="button"
                      onClick={() => {
                        setSelectedSizeMl(Number(sz.size_ml));
                        setQuantity(1);
                      }}
                      className={`min-h-[52px] py-3 px-2 sm:px-3 border text-center transition-colors ${selected
                        ? 'border-[#211D19] bg-[#211D19] text-white'
                        : 'border-[#C7B49D] bg-[#F5F0E8]/60 text-[#211D19] hover:border-[#211D19]'
                        }`}
                    >
                      <div className="text-xs font-semibold tabular-nums">
                        {sz.size_ml} ml
                      </div>

                      <div
                        className={`text-xs mt-0.5 tabular-nums ${selected ? 'text-[#C6A15B]' : 'text-[#82796F]'
                          }`}
                      >
                        {sizePrice.toFixed(0)} EGP
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[#82796F]">
                {tr('productDetail.standardSize', 'Standard size', 'الحجم القياسي')}
              </p>
            )}
          </div>

          {/* Quantity & Actions */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <div className="inline-flex items-center justify-between border border-[#C7B49D] bg-[#F5F0E8] px-1">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label={tr('productDetail.decreaseQuantity', 'Decrease quantity', 'تقليل الكمية')}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#211D19] hover:text-[#C6A15B]"
              >
                <Minus className="w-4 h-4" />
              </button>

              <span className="px-4 text-sm font-medium tabular-nums">
                {quantity}
              </span>

              <button
                type="button"
                onClick={() =>
                  setQuantity((q) =>
                    Math.min(Math.max(1, stockAvailable), q + 1)
                  )
                }
                aria-label={tr('productDetail.increaseQuantity', 'Increase quantity', 'زيادة الكمية')}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#211D19] hover:text-[#C6A15B]"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-1 gap-3">
              <button
                type="button"
                disabled={stockAvailable <= 0}
                onClick={() =>
                  void addToCart(
                    product.id,
                    activeSize ? Number(activeSize.size_ml) : selectedSizeMl,
                    quantity,
                    true
                  )
                }
                className="flex-1 min-h-[48px] py-3.5 px-5 bg-[#211D19] text-white text-xs tracking-[0.16em] uppercase font-medium hover:bg-[#C6A15B] hover:text-[#211D19] disabled:opacity-40 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-2.5"
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />

                <span>
                  {stockAvailable > 0
                    ? tr('productDetail.addToBag', 'Add to Bag', 'أضف إلى السلة')
                    : tr('productDetail.outOfStock', 'Out of Stock', 'نفد المخزون')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void toggleWishlist(product.id)}
                aria-label={
                  inWishlist
                    ? tr('productDetail.removeWishlist', 'Remove from wishlist', 'إزالة من المفضلة')
                    : tr('productDetail.addWishlist', 'Add to wishlist', 'أضف إلى المفضلة')
                }
                className={`min-w-[48px] min-h-[48px] px-4 border transition-colors inline-flex items-center justify-center shrink-0 ${inWishlist
                  ? 'border-[#C6A15B] bg-[#F5F0E8] text-[#C6A15B]'
                  : 'border-[#C7B49D] text-[#211D19] hover:border-[#211D19]'
                  }`}
              >
                <Heart
                  className="w-4 h-4"
                  fill={inWishlist ? 'currentColor' : 'none'}
                />
              </button>
            </div>
          </div>

          <div className="pt-4 border-t border-[#C7B49D]/40 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#82796F]">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-[#C6A15B] shrink-0" />
              <span>
                {tr(
                  'productDetail.freeShipping',
                  'Free shipping on orders over {{amount}} EGP',
                  'شحن مجاني للطلبات التي تتجاوز {{amount}} جنيه',
                  { amount: shippingThreshold.toFixed(0) }
                )}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C6A15B] shrink-0" />
              <span>{tr('productDetail.authenticity', 'Authenticity guaranteed', 'نضمن لك الأصالة')}</span>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
