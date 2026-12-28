
import React, { useState } from 'react';
import {
  Minus,
  Plus,
  Trash2,
  X,
  ArrowRight,
  ShoppingBag,
  Truck,
  Tag,
  ShieldCheck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useTranslation } from 'react-i18next';

export function CartDrawer() {
  const {
    cart,
    cartDrawerOpen,
    setCartDrawerOpen,
    updateCartQty,
    removeCartItem,
    applyCoupon,
    removeCoupon,
    navigate,
  } = useStore();

  const { i18n } = useTranslation();
  const isArabic = i18n.language.toLowerCase().startsWith('ar');

  const [couponCode, setCouponCode] = useState('');
  const [couponError, setCouponError] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);

  if (!cartDrawerOpen) return null;

  const formatEGP = (amount: number) =>
    `${Number(amount || 0).toLocaleString('en-EG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} EGP`;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim() || couponLoading) return;

    setCouponError('');
    setCouponLoading(true);

    try {
      const res = await applyCoupon(couponCode.trim());

      if (res.ok) {
        setCouponCode('');
      } else if (res.error) {
        setCouponError(res.error);
      }
    } finally {
      setCouponLoading(false);
    }
  };

  const remainingForFreeShipping = Math.max(
    0,
    cart.freeShippingThreshold - (cart.subtotal - cart.discountAmount)
  );

  const shippingProgress =
    cart.freeShippingThreshold > 0
      ? Math.min(
          100,
          ((cart.subtotal - cart.discountAmount) /
            cart.freeShippingThreshold) *
            100
        )
      : 100;

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className="fixed inset-0 z-50 flex justify-end"
    >
      {/* Backdrop */}
      <button
        type="button"
        aria-label={isArabic ? 'إغلاق السلة' : 'Close cart'}
        onClick={() => setCartDrawerOpen(false)}
        className="fixed inset-0 bg-[#17130F]/65 backdrop-blur-[3px] animate-in fade-in duration-300"
      />

      {/* Drawer */}
      <aside
        aria-label={isArabic ? 'حقيبة التسوق' : 'Shopping bag'}
        className="relative z-10 w-full max-w-[480px] bg-[#F8F5EF] text-[#211D19] h-[100dvh] flex flex-col shadow-2xl border-l border-[#C6A15B]/25 animate-in slide-in-from-right duration-300"
      >
        {/* Header */}
        <div className="relative px-6 sm:px-8 pt-7 pb-6 bg-white border-b border-[#E8E0D4]">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-[#C6A15B] to-transparent" />

          <div className="flex items-center justify-between">
            <div>
              <p className="text-[9px] tracking-[0.35em] uppercase text-[#A88758] font-semibold mb-2">
                The Art of Fragrance
              </p>

              <h2 className="font-display text-2xl tracking-[0.04em] text-[#211D19]">
                {isArabic ? 'حقيبة التسوق' : 'YOUR BAG'}
              </h2>

              <p className="text-[11px] text-[#948A7E] mt-1 tracking-wide">
                {cart.itemCount}{' '}
                {isArabic
                  ? cart.itemCount === 1
                    ? 'منتج محدد'
                    : 'منتجات محددة'
                  : `${cart.itemCount} ${
                      cart.itemCount === 1 ? 'ITEM' : 'ITEMS'
                    } SELECTED`}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setCartDrawerOpen(false)}
              aria-label={isArabic ? 'إغلاق حقيبة التسوق' : 'Close shopping bag'}
              className="w-11 h-11 rounded-full border border-[#E8E0D4] flex items-center justify-center text-[#82796F] hover:bg-[#211D19] hover:text-white hover:border-[#211D19] transition-all duration-300"
            >
              <X className="w-[18px] h-[18px]" strokeWidth={1.5} />
            </button>
          </div>
        </div>

        {/* Free Shipping Progress */}
        {cart.items.length > 0 && (
          <div className="px-6 sm:px-8 py-5 bg-[#F0EBE2] border-b border-[#E5DCCE]">
            <div className="flex items-center gap-2 mb-3">
              <Truck className="w-4 h-4 text-[#A88758]" strokeWidth={1.5} />

              <p className="text-[10px] tracking-[0.13em] uppercase text-[#51483E]">
                {remainingForFreeShipping > 0 ? (
                  isArabic ? (
                    <>
                      متبقي{' '}
                      <strong className="text-[#211D19]">
                        {formatEGP(remainingForFreeShipping)}
                      </strong>{' '}
                      للحصول على توصيل مجاني
                    </>
                  ) : (
                    <>
                      You are{' '}
                      <strong className="text-[#211D19]">
                        {formatEGP(remainingForFreeShipping)}
                      </strong>{' '}
                      away from free delivery
                    </>
                  )
                ) : (
                  <strong className="text-[#211D19]">
                    {isArabic
                      ? 'مبروك! حصلت على توصيل مجاني'
                      : 'Complimentary delivery unlocked'}
                  </strong>
                )}
              </p>
            </div>

            <div
              className="h-[3px] bg-[#DCD3C5] overflow-hidden"
              role="progressbar"
              aria-valuenow={Math.round(shippingProgress)}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-gradient-to-r from-[#A88758] to-[#D8B875] transition-all duration-700"
                style={{ width: `${shippingProgress}%` }}
              />
            </div>
          </div>
        )}

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6">
          {cart.items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-5">
              <div className="w-20 h-20 rounded-full border border-[#DCCFBF] flex items-center justify-center mb-6">
                <ShoppingBag
                  className="w-8 h-8 text-[#A88758]"
                  strokeWidth={1}
                />
              </div>

              <p className="text-[9px] tracking-[0.3em] uppercase text-[#A88758] mb-3">
                NOVELLA
              </p>

              <h3 className="font-display text-2xl text-[#211D19] mb-3">
                {isArabic ? 'حقيبتك في انتظارك' : 'Your bag is waiting'}
              </h3>

              <p className="text-sm text-[#82796F] leading-7 max-w-[270px]">
                {isArabic
                  ? 'اكتشف عطرك المميز واعثر على الرائحة التي تعبّر عنك.'
                  : 'Discover your signature scent and find the fragrance that speaks to you.'}
              </p>

              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/perfumes');
                }}
                className="mt-8 min-h-[48px] px-8 bg-[#211D19] text-white text-[10px] tracking-[0.2em] uppercase hover:bg-[#C6A15B] hover:text-[#211D19] transition-all duration-300"
              >
                {isArabic ? 'اكتشف المجموعة' : 'DISCOVER THE COLLECTION'}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {cart.items.map((item) => (
                <div
                  key={item.id}
                  className="group flex gap-4 pb-6 border-b border-[#E5DCCE]"
                >
                  {/* Product Image */}
                  <div className="relative w-[108px] h-[126px] shrink-0 bg-[#EDE6DA] overflow-hidden">
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <span className="text-[10px] tracking-[0.2em] text-[#A88758]">
                          NOVELLA
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Product Details */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between py-1">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-[17px] leading-tight text-[#211D19] line-clamp-2">
                          {item.name}
                        </h3>

                        <button
                          type="button"
                          onClick={() => void removeCartItem(item.id)}
                          aria-label={
                            isArabic
                              ? `إزالة ${item.name}`
                              : `Remove ${item.name}`
                          }
                          className="w-8 h-8 -mt-1 -mr-1 shrink-0 flex items-center justify-center text-[#A49A8D] hover:text-red-700 transition-colors"
                        >
                          <Trash2
                            className="w-[15px] h-[15px]"
                            strokeWidth={1.5}
                          />
                        </button>
                      </div>

                      <p className="text-[10px] text-[#968A7B] tracking-[0.12em] uppercase mt-2">
                        Eau de Parfum
                      </p>

                      <p className="text-[11px] text-[#82796F] mt-1 tabular-nums">
                        {item.size_ml} ML
                        <span className="mx-2 text-[#C6A15B]">|</span>
                        {formatEGP(item.unit_price)}
                      </p>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-3">
                      {/* Quantity */}
                      <div className="flex items-center border border-[#D9CEBE] bg-white h-9">
                        <button
                          type="button"
                          onClick={() =>
                            void updateCartQty(item.id, item.quantity - 1)
                          }
                          aria-label={
                            isArabic ? 'تقليل الكمية' : 'Decrease quantity'
                          }
                          className="w-9 h-9 flex items-center justify-center text-[#51483E] hover:bg-[#F0EBE2] transition-colors"
                        >
                          <Minus className="w-3 h-3" strokeWidth={1.5} />
                        </button>

                        <span className="min-w-[24px] text-center text-xs tabular-nums text-[#211D19]">
                          {item.quantity}
                        </span>

                        <button
                          type="button"
                          onClick={() =>
                            void updateCartQty(item.id, item.quantity + 1)
                          }
                          aria-label={
                            isArabic ? 'زيادة الكمية' : 'Increase quantity'
                          }
                          className="w-9 h-9 flex items-center justify-center text-[#51483E] hover:bg-[#F0EBE2] transition-colors"
                        >
                          <Plus className="w-3 h-3" strokeWidth={1.5} />
                        </button>
                      </div>

                      <span className="text-sm font-semibold text-[#211D19] tabular-nums">
                        {formatEGP(item.line_total)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Summary */}
        {cart.items.length > 0 && (
          <div className="bg-white border-t border-[#E5DCCE] px-6 sm:px-8 pt-5 pb-6 space-y-5 shadow-[0_-8px_30px_rgba(33,29,25,0.04)]">
            {/* Coupon */}
            {cart.coupon ? (
              <div className="flex items-center justify-between gap-3 p-3 bg-[#F7F3EB] border border-[#DCCBAA]">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 bg-[#EAE0CD] flex items-center justify-center shrink-0">
                    <Tag
                      className="w-4 h-4 text-[#A88758]"
                      strokeWidth={1.5}
                    />
                  </div>

                  <div className="min-w-0">
                    <p className="text-[9px] tracking-[0.15em] uppercase text-[#968A7B]">
                      {isArabic ? 'تم تطبيق الخصم' : 'Discount applied'}
                    </p>
                    <p className="text-xs font-semibold text-[#211D19] mt-1 truncate">
                      {cart.coupon.code}
                      <span className="text-[#A88758] ml-2">
                        {cart.coupon.discount_percent}% OFF
                      </span>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void removeCoupon()}
                  className="text-[9px] tracking-[0.12em] uppercase underline text-[#82796F] hover:text-red-700 shrink-0"
                >
                  {isArabic ? 'إزالة' : 'Remove'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleApplyCoupon} className="space-y-2">
                <label className="text-[9px] tracking-[0.2em] uppercase text-[#82796F] block">
                  {isArabic ? 'هل لديك كود خصم؟' : 'Have a promo code?'}
                </label>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder={
                      isArabic ? 'أدخل كود الخصم' : 'Enter your code'
                    }
                    dir="ltr"
                    className="flex-1 min-w-0 h-11 px-3 bg-[#F8F5EF] border border-[#E2D8C9] text-xs tracking-[0.08em] text-[#211D19] placeholder:text-[#A49A8D] focus:outline-none focus:border-[#A88758] transition-colors"
                  />

                  <button
                    type="submit"
                    disabled={couponLoading || !couponCode.trim()}
                    className="h-11 px-5 bg-[#211D19] text-white text-[9px] tracking-[0.16em] uppercase hover:bg-[#A88758] hover:text-[#211D19] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    {couponLoading
                      ? '...'
                      : isArabic
                        ? 'تطبيق'
                        : 'Apply'}
                  </button>
                </div>

                {couponError && (
                  <p className="text-[11px] text-red-700">{couponError}</p>
                )}
              </form>
            )}

            {/* Price Breakdown */}
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#82796F]">
                  {isArabic ? 'المجموع الفرعي' : 'Subtotal'}
                </span>
                <span className="text-[#51483E] tabular-nums">
                  {formatEGP(cart.subtotal)}
                </span>
              </div>

              {cart.discountAmount > 0 && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#82796F]">
                    {isArabic ? 'الخصم' : 'Discount'}
                  </span>
                  <span className="text-[#8B7650] tabular-nums">
                    -{formatEGP(cart.discountAmount)}
                  </span>
                </div>
              )}

              {/* Delivery */}
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#82796F]">
                  {isArabic ? 'التوصيل' : 'Delivery'}
                </span>

                <span className="flex items-center gap-2 text-[#51483E] tabular-nums">
                  {cart.shippingFee === 0 ? (
                    <>
                      <span className="line-through text-[#A69A8D]">
                        {formatEGP(50)}
                      </span>

                      <span className="font-semibold text-[#A88758]">
                        {isArabic ? 'مجاني' : 'Free'}
                      </span>
                    </>
                  ) : (
                    formatEGP(cart.shippingFee)
                  )}
                </span>
              </div>

              <div className="pt-4 border-t border-[#E5DCCE] flex items-center justify-between">
                <div>
                  <p className="font-display text-lg text-[#211D19]">
                    {isArabic ? 'الإجمالي' : 'Total'}
                  </p>
                  <p className="text-[9px] text-[#A49A8D] tracking-[0.12em] uppercase mt-1">
                    {isArabic
                      ? 'شامل الرسوم المطبقة'
                      : 'Inclusive of applicable charges'}
                  </p>
                </div>

                <span className="font-display text-xl text-[#211D19] tabular-nums">
                  {formatEGP(cart.total)}
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/checkout');
                }}
                className="w-full min-h-[52px] px-5 bg-[#211D19] text-white flex items-center justify-center gap-3 text-[10px] tracking-[0.2em] uppercase hover:bg-[#A88758] hover:text-[#211D19] transition-all duration-300 group"
              >
                <span>
                  {isArabic ? 'إتمام الشراء' : 'Proceed to Checkout'}
                </span>
                <ArrowRight
                  className="w-4 h-4 transition-transform group-hover:translate-x-1"
                  strokeWidth={1.5}
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  setCartDrawerOpen(false);
                  navigate('/cart');
                }}
                className="w-full min-h-[42px] text-[9px] tracking-[0.18em] uppercase text-[#82796F] hover:text-[#A88758] transition-colors"
              >
                {isArabic ? 'متابعة التسوق' : 'Continue Shopping'}
              </button>
            </div>

            {/* Trust */}
            <div className="flex items-center justify-center gap-2 pt-1 text-[#A49A8D]">
              <ShieldCheck className="w-3.5 h-3.5" strokeWidth={1.4} />
              <span className="text-[8px] tracking-[0.17em] uppercase">
                {isArabic
                  ? 'تجربة مميزة من NOVELLA'
                  : 'A signature experience by NOVELLA'}
              </span>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}
