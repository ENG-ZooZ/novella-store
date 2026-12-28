
import React, { useState } from 'react';
import { ArrowRight, Minus, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useStore } from '../context/StoreContext';

export function CartPage() {
  const {
    cart,
    updateCartQty,
    removeCartItem,
    applyCoupon,
    removeCoupon,
    navigate,
  } = useStore();

  const { t, i18n } = useTranslation();
  const isArabic = i18n.language.startsWith('ar');

  const [couponCode, setCouponCode] = useState('');
  const [couponError, setCouponError] = useState('');

  const formatMoney = (value: number) =>
    `${Number(value || 0).toFixed(2)} EGP`;

  const handleCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setCouponError('');

    const res = await applyCoupon(couponCode);

    if (res.ok) {
      setCouponCode('');
    } else if (res.error) {
      setCouponError(res.error);
    }
  };

  return (
    <div
      dir={isArabic ? 'rtl' : 'ltr'}
      className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 lg:py-20"
    >
      <div className="pb-8 sm:pb-10 border-b border-[#C7B49D]/50 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.22em] uppercase text-[#82796F]">
            {t('cart.selection')}
          </p>

          <h1 className="font-display text-3xl sm:text-4xl text-[#211D19] mt-2">
            {t('cart.title')}
          </h1>
        </div>

        <span className="text-xs text-[#82796F] tabular-nums">
          {cart.itemCount}{' '}
          {cart.itemCount === 1
            ? t('cart.item')
            : t('cart.items')}
        </span>
      </div>

      {cart.items.length === 0 ? (
        <div className="bg-[#FFFFFF] border border-[#C7B49D]/45 p-8 sm:p-16 mt-8 sm:mt-10 text-center space-y-5">
          <h2 className="font-display text-2xl sm:text-3xl text-[#211D19]">
            {t('cart.empty')}
          </h2>

          <p className="text-sm text-[#82796F] max-w-md mx-auto">
            {t('cart.emptyDescription')}
          </p>

          <button
            type="button"
            onClick={() => navigate('/perfumes')}
            className="min-h-[48px] px-8 py-4 bg-[#211D19] text-[#FFFFFF] text-xs tracking-[0.18em] uppercase hover:bg-[#C6A15B] hover:text-[#211D19] transition-colors"
          >
            {t('cart.explore')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 pt-8 sm:pt-10 items-start">
          {/* Items List */}
          <div className="lg:col-span-8 space-y-4">
            {cart.items.map((item) => (
              <div
                key={item.id}
                className="bg-[#FFFFFF] border border-[#C7B49D]/45 p-4 sm:p-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4 sm:gap-5"
              >
                <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                  <a
                    href={`/perfume/${item.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/perfume/${item.slug}`);
                    }}
                    className="w-20 h-20 sm:w-24 sm:h-24 bg-[#EDE6DA] shrink-0 overflow-hidden border border-[#C7B49D]/40"
                  >
                    {item.image_url ? (
                      <img
                        src={item.image_url}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[#82796F]">
                        NOVELLA
                      </div>
                    )}
                  </a>

                  <div className="space-y-1 min-w-0">
                    <h3 className="font-display text-lg sm:text-xl text-[#211D19] break-words">
                      <a
                        href={`/perfume/${item.slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(`/perfume/${item.slug}`);
                        }}
                        className="hover:text-[#C6A15B] transition-colors"
                      >
                        {item.name}
                      </a>
                    </h3>

                    <p className="text-xs text-[#82796F] tabular-nums">
                      {item.size_ml} ml Eau de Parfum · {formatMoney(item.unit_price)}{' '}
                      {t('cart.each')}
                    </p>

                    <p className="text-xs text-[#82796F] tabular-nums">
                      {item.stock_quantity}{' '}
                      {t('cart.bottlesInStock')}
                    </p>
                  </div>
                </div>

                <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-3 sm:gap-5 pt-3 sm:pt-0 border-t sm:border-t-0 border-[#C7B49D]/30">
                  <div className="inline-flex items-center border border-[#C7B49D] bg-[#F5F0E8]">
                    <button
                      type="button"
                      onClick={() => void updateCartQty(item.id, item.quantity - 1)}
                      aria-label={t('cart.decreaseQuantity')}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#211D19] hover:text-[#C6A15B]"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>

                    <span className="px-3 text-sm font-medium tabular-nums">
                      {item.quantity}
                    </span>

                    <button
                      type="button"
                      onClick={() => void updateCartQty(item.id, item.quantity + 1)}
                      aria-label={t('cart.increaseQuantity')}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#211D19] hover:text-[#C6A15B]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 sm:gap-4">
                    <div className="sm:w-24 text-right font-semibold text-base tabular-nums text-[#211D19]">
                      {formatMoney(item.line_total)}
                    </div>

                    <button
                      type="button"
                      onClick={() => void removeCartItem(item.id)}
                      aria-label={`${t('cart.removeItem')} ${item.name}`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#82796F] hover:text-[#991B1B] transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-4 bg-[#FFFFFF] border border-[#C7B49D]/55 p-5 sm:p-7 space-y-6 lg:sticky lg:top-24">
            <h2 className="font-display text-2xl text-[#211D19] pb-4 border-b border-[#C7B49D]/40">
              {t('cart.orderSummary')}
            </h2>

            {cart.coupon ? (
              <div className="flex items-center justify-between gap-2 text-xs py-2 px-3.5 bg-[#F5F0E8] border border-[#C6A15B]/50">
                <span>
                  {t('cart.privilegeCode')}{' '}
                  <strong>{cart.coupon.code}</strong> (
                  {cart.coupon.discount_percent}%{' '}
                  {t('cart.off')})
                </span>

                <button
                  type="button"
                  onClick={() => void removeCoupon()}
                  className="min-h-[44px] px-2 text-[#82796F] hover:text-[#211D19] underline shrink-0"
                >
                  {t('cart.remove')}
                </button>
              </div>
            ) : (
              <form onSubmit={handleCoupon} className="space-y-2">
                <label className="block text-xs tracking-[0.14em] uppercase text-[#82796F]">
                  {t('cart.privilegeCode')}
                </label>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value)}
                    placeholder="NOVELLA15"
                    className="flex-1 min-w-0 min-h-[44px] px-3 py-2.5 bg-[#F5F0E8]/60 border border-[#C7B49D] text-base sm:text-xs text-[#211D19] focus:outline-none focus:border-[#C6A15B]"
                  />

                  <button
                    type="submit"
                    className="min-h-[44px] px-4 py-2.5 bg-[#211D19] text-[#FFFFFF] text-xs tracking-[0.12em] uppercase hover:bg-[#C6A15B] hover:text-[#211D19] transition-colors shrink-0"
                  >
                    {t('cart.apply')}
                  </button>
                </div>

                {couponError && (
                  <p className="text-xs text-[#991B1B]">{couponError}</p>
                )}
              </form>
            )}

            <div className="space-y-3 text-sm pt-2 border-t border-[#C7B49D]/40">
              <div className="flex justify-between text-[#82796F]">
                <span>{t('cart.subtotal')}</span>
                <span className="tabular-nums text-[#211D19]">
                  {formatMoney(cart.subtotal)}
                </span>
              </div>

              {cart.discountAmount > 0 && (
                <div className="flex justify-between text-[#211D19]">
                  <span>{t('cart.discount')}</span>
                  <span className="tabular-nums">
                    -{formatMoney(cart.discountAmount)}
                  </span>
                </div>
              )}

              <div className="flex justify-between items-center text-[#82796F]">
                <span>{t('cart.delivery')}</span>

                <span className="tabular-nums text-[#211D19] flex items-center gap-2">
                  {cart.shippingFee === 0 ? (
                    <>
                      <span className="line-through text-[#A69B8E]">
                        {formatMoney(50)}
                      </span>

                      <span className="text-[#C6A15B] font-semibold">
                        {t('cart.complimentary')}
                      </span>
                    </>
                  ) : (
                    formatMoney(cart.shippingFee)
                  )}
                </span>
              </div>

              <div className="flex justify-between pt-4 border-t border-[#C7B49D]/50 text-lg font-semibold text-[#211D19]">
                <span>{t('cart.total')}</span>
                <span className="tabular-nums">
                  {formatMoney(cart.total)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate('/checkout')}
              className="w-full min-h-[48px] py-4 bg-[#211D19] text-[#FFFFFF] text-xs tracking-[0.18em] uppercase font-medium hover:bg-[#C6A15B] hover:text-[#211D19] transition-colors inline-flex items-center justify-center gap-2.5"
            >
              <span>{t('cart.checkout')}</span>

              <ArrowRight
                className={`w-4 h-4 ${isArabic ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
