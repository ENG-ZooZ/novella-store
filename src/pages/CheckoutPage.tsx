import React, { useEffect, useMemo, useState } from 'react';
import {
  Lock,
  LogOut,
  ShieldCheck,
  Wallet,
  Smartphone,
  Landmark,
  MapPin,
  UserRound,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Order } from '../types';
import { useTranslation } from 'react-i18next';

type CheckoutProfile = {
  fullName?: string;
  email?: string;
  phone?: string;
};

const formatEGP = (amount: number) =>
  `${Number(amount ?? 0).toLocaleString('en-EG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} EGP`;

const inputClass =
  'w-full min-h-[48px] px-4 py-3 bg-[#FAF8F4] border border-[#D9CCBA] text-sm text-[#211D19] outline-none transition-all placeholder:text-[#A69B8E] focus:border-[#C6A15B] focus:bg-white focus:ring-2 focus:ring-[#C6A15B]/10 disabled:opacity-60 disabled:cursor-not-allowed';

const labelClass =
  'block text-[10px] font-semibold tracking-[0.16em] uppercase text-[#746B61] mb-2';

export function CheckoutPage() {
  const { i18n } = useTranslation();
  const isArabic = i18n.language.toLowerCase().startsWith('ar');

  const {
    cart,
    customer,
    customerToken,
    codEnabled,
    apiFetch,
    refreshCart,
    navigate,
    showToast,
    setCustomerSession,
  } = useStore();

  const [fullName, setFullName] = useState(customer?.fullName || '');
  const [phone, setPhone] = useState(customer?.phone || '');
  const [email, setEmail] = useState(customer?.email || '');

  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [notes, setNotes] = useState('');

  const [paymentMethod, setPaymentMethod] = useState<
    'cod' | 'instapay' | 'wallet'
  >('cod');

  const [submitting, setSubmitting] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const idempotencyKey = useMemo(
    () =>
      `chk_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 10)}`,
    []
  );

  // Guests must sign in before checkout.
  useEffect(() => {
    if (!customerToken) {
      navigate('/account?returnTo=%2Fcheckout');
    }
  }, [customerToken, navigate]);

  // Load authenticated customer profile.
  useEffect(() => {
    if (!customerToken) {
      setLoadingProfile(false);
      return;
    }

    let active = true;

    const loadProfile = async () => {
      setLoadingProfile(true);

      try {
        const data = await apiFetch<{
          user: CheckoutProfile;
        }>('/api/auth/me');

        if (!active) return;

        if (data.user) {
          setFullName(data.user.fullName || customer?.fullName || '');
          setEmail(data.user.email || customer?.email || '');
          setPhone(data.user.phone || customer?.phone || '');
        }
      } catch {
        if (!active) return;

        setFullName((prev) => prev || customer?.fullName || '');
        setEmail((prev) => prev || customer?.email || '');
        setPhone((prev) => prev || customer?.phone || '');
      } finally {
        if (active) {
          setLoadingProfile(false);
        }
      }
    };

    void loadProfile();

    return () => {
      active = false;
    };
  }, [apiFetch, customerToken]);

  // Sign out.
  const handleSignOut = () => {
    if (submitting) return;

    setCustomerSession(null, null);
    showToast(isArabic ? 'تم تسجيل خروجك بنجاح.' : 'You have been signed out.');
    navigate('/account?returnTo=%2Fcheckout');
  };

  // Place order.
  const handleSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (submitting) return;

    if (!customerToken) {
      showToast(isArabic ? 'من فضلك سجّل الدخول لإكمال الطلب.' : 'Please sign in to continue checkout.', 'error');
      navigate('/account?returnTo=%2Fcheckout');
      return;
    }

    setErrorMsg('');

    const normalizedName = fullName.trim();
    const normalizedPhone = phone.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedCity = city.trim();
    const normalizedAddress = address.trim();
    const normalizedNotes = notes.trim();

    if (normalizedName.length < 2) {
      setErrorMsg(isArabic ? 'من فضلك اكتب اسمك بالكامل.' : 'Please enter your full name.');
      return;
    }

    const phoneDigits = normalizedPhone.replace(/\D/g, '');

    if (phoneDigits.length < 8 || phoneDigits.length > 15) {
      setErrorMsg(
        isArabic ? 'من فضلك اكتب رقم هاتف أو واتساب صحيحًا (من 8 إلى 15 رقمًا).' : 'Please enter a valid phone or WhatsApp number (8-15 digits).'
      );
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(normalizedEmail)) {
      setErrorMsg(isArabic ? 'من فضلك اكتب بريدًا إلكترونيًا صحيحًا.' : 'Please enter a valid email address.');
      return;
    }

    if (normalizedCity.length < 2) {
      setErrorMsg(isArabic ? 'من فضلك اكتب المدينة أو المحافظة.' : 'Please enter your city or governorate.');
      return;
    }

    if (normalizedAddress.length < 5) {
      setErrorMsg(isArabic ? 'من فضلك اكتب عنوان التوصيل بالتفصيل.' : 'Please enter your complete delivery address.');
      return;
    }

    if (cart.items.length === 0) {
      setErrorMsg(isArabic ? 'سلة التسوق فارغة.' : 'Your shopping bag is empty.');
      return;
    }

    setSubmitting(true);

    try {
      const data = await apiFetch<{
        order: Order;
      }>('/api/checkout', {
        method: 'POST',
        body: JSON.stringify({
          fullName: normalizedName,
          phone: normalizedPhone,
          email: normalizedEmail,
          city: normalizedCity,
          address: normalizedAddress,
          notes: normalizedNotes,
          paymentMethod,
          idempotencyKey,
        }),
      });

      if (!data?.order?.order_number) {
        throw new Error(
          isArabic ? 'لم يصلنا تأكيد صحيح للطلب من الخادم.' : 'The server did not return a valid order confirmation.'
        );
      }

      // Order successfully created.
      try {
        await refreshCart();
      } catch {
        // Ignore cart refresh errors after order creation.
      }

      showToast(isArabic ? `تم تأكيد الطلب رقم ${data.order.order_number} بنجاح.` : `Order ${data.order.order_number} placed successfully.`);

      navigate(
        `/order/${encodeURIComponent(
          data.order.order_number
        )}?email=${encodeURIComponent(normalizedEmail)}`
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : '';

      if (/Please sign in before checkout/i.test(message)) {
        setCustomerSession(null, null);
        showToast(isArabic ? 'من فضلك سجّل الدخول لإكمال الطلب.' : 'Please sign in to continue checkout.');
        navigate('/account?returnTo=%2Fcheckout');
        return;
      }

      setErrorMsg(
        message || (isArabic ? 'تعذر تأكيد طلبك. حاول مرة أخرى من فضلك.' : 'Unable to place your order. Please try again.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Empty shopping bag.
  if (cart.items.length === 0) {
    return (
      <div lang={isArabic ? 'ar' : 'en'} dir={isArabic ? 'rtl' : 'ltr'} className="max-w-[780px] mx-auto px-4 sm:px-6 py-20 sm:py-24 text-center space-y-5">
        <div className="w-16 h-16 mx-auto flex items-center justify-center border border-[#C7B49D]/60 bg-[#F5F0E8]">
          <Wallet className="w-7 h-7 text-[#C6A15B]" />
        </div>

        <h1 className="font-display text-3xl sm:text-4xl text-[#211D19]">
          {isArabic ? 'سلة التسوق فارغة' : 'Your Shopping Bag is Empty'}
        </h1>

        <p className="text-sm text-[#82796F]">
          {isArabic ? 'اختار عطرًا واحدًا أو أكثر من NOVELLA قبل إتمام الطلب.' : 'Select one or more NOVELLA fragrances before proceeding to checkout.'}
        </p>

        <button
          type="button"
          onClick={() => navigate('/perfumes')}
          className="min-h-[48px] px-8 py-4 bg-[#211D19] text-white text-xs tracking-[0.18em] uppercase hover:bg-[#C6A15B] hover:text-[#211D19] transition-colors"
        >
          {isArabic ? 'تصفح العطور' : 'Browse Perfumes'}
        </button>
      </div>
    );
  }

  return (
    <div lang={isArabic ? 'ar' : 'en'} dir={isArabic ? 'rtl' : 'ltr'} className="max-w-[1320px] mx-auto px-4 sm:px-6 lg:px-10 py-10 sm:py-14 lg:py-20">
      {/* Page Header */}
      <div className="pb-8 sm:pb-10 border-b border-[#C7B49D]/50">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-5">
          <div>
            <p className="text-[10px] tracking-[0.24em] uppercase text-[#A88950] font-semibold">
              {isArabic ? 'خدمة عملاء NOVELLA الخاصة' : 'Private Client Dispatch'}
            </p>

            <h1 className="font-display text-3xl sm:text-4xl text-[#211D19] mt-2">
              {isArabic ? 'إتمام الطلب بأمان' : 'Secure Checkout'}
            </h1>

            <p className="text-sm text-[#82796F] mt-3 max-w-xl leading-6">
              {isArabic ? 'أكمل بيانات التوصيل وأكد طلبك من NOVELLA.' : 'Complete your delivery details and confirm your NOVELLA order.'}
            </p>
          </div>

          {customerToken && customer && (
            <div className="flex items-center justify-between sm:justify-end gap-4 p-3 sm:p-0 bg-[#F5F0E8]/70 sm:bg-transparent border border-[#C7B49D]/40 sm:border-0">
              <div className="min-w-0">
                <p className="text-[9px] tracking-[0.16em] uppercase text-[#A88950]">
                  {isArabic ? 'تم تسجيل الدخول باسم' : 'Signed in as'}
                </p>

                <p className="text-sm font-medium text-[#211D19] truncate max-w-[190px] mt-1">
                  {customer.fullName}
                </p>

                <p className="text-xs text-[#82796F] truncate max-w-[190px]">
                  {customer.email}
                </p>
              </div>

              <button
                type="button"
                onClick={handleSignOut}
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 min-h-[42px] px-3 sm:px-4 border border-[#C7B49D] text-[#51483E] text-[10px] tracking-[0.12em] uppercase hover:border-[#211D19] hover:text-[#211D19] disabled:opacity-50 transition-colors shrink-0"
              >
                <LogOut size={15} />
                <span>{isArabic ? 'تسجيل الخروج' : 'Sign Out'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 text-[10px] tracking-[0.12em] uppercase text-[#82796F]">
          <span className="inline-flex items-center gap-2">
            <ShieldCheck size={15} className="text-[#A88950]" />
            {isArabic ? 'إتمام الطلب بأمان' : 'Secure Checkout'}
          </span>

          <span className="text-[#C7B49D]">/</span>

          <span className="inline-flex items-center gap-2">
            <UserRound size={14} />
            {isArabic ? 'حساب العميل' : 'Customer Account'}
          </span>

          <span className="text-[#C7B49D]">/</span>

          <span className="inline-flex items-center gap-2">
            <MapPin size={14} />
            {isArabic ? 'بيانات التوصيل' : 'Delivery Details'}
          </span>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 pt-8 sm:pt-10 items-start"
      >
        {/* Left: Customer and Payment */}
        <div className="lg:col-span-7 space-y-6 sm:space-y-8">
          {/* Customer Details */}
          <section className="bg-white border border-[#C7B49D]/45 p-5 sm:p-9 space-y-5 sm:space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <p className="text-[10px] tracking-[0.18em] uppercase text-[#A88950] font-semibold">
                  {isArabic ? 'الخطوة ٠١' : 'Step 01'}
                </p>

                <h2 className="font-display text-2xl text-[#211D19] mt-1">
                  {isArabic ? 'بيانات العميل والتوصيل' : 'Client & Delivery Details'}
                </h2>

                <p className="text-xs text-[#82796F] mt-1">
                  {isArabic ? 'بياناتك مرتبطة بحسابك على NOVELLA.' : 'Your information is connected to your NOVELLA account.'}
                </p>
              </div>

              {loadingProfile && (
                <span className="text-[10px] tracking-[0.12em] uppercase text-[#A88950]">
                  {isArabic ? 'جارٍ تحميل الحساب...' : 'Loading account...'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
              <div>
                <label htmlFor="checkout-full-name" className={labelClass}>
                  {isArabic ? 'الاسم بالكامل *' : 'Full Name *'}
                </label>

                <input
                  id="checkout-full-name"
                  type="text"
                  required
                  minLength={2}
                  autoComplete="name"
                  value={fullName}
                  disabled={submitting}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={isArabic ? 'اكتب اسمك بالكامل' : 'Enter your full name'}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="checkout-phone" className={labelClass}>
                  {isArabic ? 'رقم الهاتف / واتساب *' : 'Phone / WhatsApp Number *'}
                </label>

                <input
                  id="checkout-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  value={phone}
                  disabled={submitting}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+20 100 123 4567"
                  className={inputClass}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-5">
              <div>
                <label htmlFor="checkout-email" className={labelClass}>
                  {isArabic ? 'البريد الإلكتروني *' : 'Email Address *'}
                </label>

                <input
                  id="checkout-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  disabled={submitting}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="checkout-city" className={labelClass}>
                  {isArabic ? 'المدينة / المحافظة *' : 'City / Governorate *'}
                </label>

                <input
                  id="checkout-city"
                  type="text"
                  required
                  minLength={2}
                  autoComplete="address-level1"
                  value={city}
                  disabled={submitting}
                  onChange={(e) => {
                    setCity(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder={isArabic ? 'اكتب المدينة أو المحافظة' : 'Your city or governorate'}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label htmlFor="checkout-street-address" className={labelClass}>
                {isArabic ? 'عنوان الشارع بالتفصيل *' : 'Street Address *'}
              </label>

              <textarea
                id="checkout-street-address"
                rows={4}
                required
                minLength={5}
                autoComplete="street-address"
                value={address}
                disabled={submitting}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setErrorMsg('');
                }}
                placeholder={isArabic ? 'رقم العقار، اسم الشارع، الشقة، الدور والمنطقة...' : 'Building number, street name, apartment, floor and area...'}
                className={`${inputClass} min-h-[120px] resize-y`}
              />

              <p className="text-[10px] text-[#A69B8E] mt-2">
                {isArabic ? 'اكتب تفاصيل كافية علشان مندوب التوصيل يقدر يوصل لك بسهولة.' : 'Please provide enough details to help our courier reach you.'}
              </p>
            </div>

            <div>
              <label htmlFor="checkout-notes" className={labelClass}>
                {isArabic ? 'ملاحظات التوصيل (اختياري)' : 'Delivery Notes (Optional)'}
              </label>

              <textarea
                id="checkout-notes"
                rows={2}
                value={notes}
                disabled={submitting}
                onChange={(e) => setNotes(e.target.value)}
                placeholder={isArabic ? 'أي تفاصيل خاصة بتغليف الهدية أو تعليمات لمندوب التوصيل...' : 'Gift packaging request or courier instructions...'}
                className={`${inputClass} resize-y`}
              />
            </div>
          </section>

          {/* Payment Method */}
          <section className="bg-white border border-[#C7B49D]/45 p-5 sm:p-9 space-y-5 sm:space-y-6">
            <div>
              <p className="text-[10px] tracking-[0.18em] uppercase text-[#A88950] font-semibold">
                {isArabic ? 'الخطوة ٠٢' : 'Step 02'}
              </p>

              <h2 className="font-display text-2xl text-[#211D19] mt-1">
                {isArabic ? 'طريقة الدفع' : 'Payment Method'}
              </h2>

              <p className="text-xs text-[#82796F] mt-1 leading-5">
                {isArabic ? 'اختار طريقة الدفع المناسبة لطلبك من NOVELLA.' : 'Choose how you would like to pay for your NOVELLA order.'}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {[
                {
                  value: 'cod' as const,
                  title: isArabic ? 'الدفع عند الاستلام' : 'Cash on Delivery',
                  description: isArabic ? 'ادفع نقدًا عند وصول طلبك.' : 'Pay in cash when your order arrives.',
                  icon: Wallet,
                  disabled: !codEnabled,
                },
                {
                  value: 'instapay' as const,
                  title: 'InstaPay',
                  description: isArabic ? 'حوّل إجمالي الطلب من خلال إنستاباي.' : 'Transfer the order total through InstaPay.',
                  icon: Smartphone,
                  disabled: false,
                },
                {
                  value: 'wallet' as const,
                  title: isArabic ? 'المحفظة الإلكترونية' : 'Cash Wallet',
                  description: isArabic ? 'حوّل إجمالي الطلب من خلال محفظتك الإلكترونية.' : 'Transfer the order total from your mobile wallet.',
                  icon: Landmark,
                  disabled: false,
                },
              ].map((method) => {
                const Icon = method.icon;
                const selected = paymentMethod === method.value;

                return (
                  <button
                    key={method.value}
                    type="button"
                    disabled={submitting || method.disabled}
                    onClick={() => {
                      setPaymentMethod(method.value);
                      setErrorMsg('');
                    }}
                    aria-pressed={selected}
                    className={`w-full flex items-start gap-3.5 p-4 sm:p-5 border ${isArabic ? 'text-right' : 'text-left'} transition-all disabled:opacity-40 disabled:cursor-not-allowed ${selected
                        ? 'border-[#211D19] bg-[#F5F0E8]/80 ring-1 ring-[#C6A15B]/50'
                        : 'border-[#C7B49D]/70 bg-white hover:border-[#C6A15B]'
                      }`}
                  >
                    <span
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center ${selected
                          ? 'bg-[#211D19] text-[#C6A15B]'
                          : 'bg-[#F5F0E8] text-[#82796F]'
                        }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-3">
                        <span className="text-sm font-semibold text-[#211D19]">
                          {method.title}
                        </span>

                        <span
                          className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${selected
                              ? 'border-[#211D19]'
                              : 'border-[#C7B49D]'
                            }`}
                        >
                          {selected && (
                            <span className="h-2 w-2 rounded-full bg-[#C6A15B]" />
                          )}
                        </span>
                      </span>

                      <span className="block text-xs text-[#82796F] mt-1 leading-5">
                        {method.description}
                      </span>

                      {method.disabled && (
                        <span className="block text-[10px] text-[#991B1B] mt-1">
                          {isArabic ? 'غير متاح حاليًا' : 'Currently unavailable'}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Transfer details */}
            {(paymentMethod === 'instapay' ||
              paymentMethod === 'wallet') && (
                <div className="border border-[#C6A15B]/60 bg-[#F5F0E8]/70 p-4 sm:p-5 space-y-4">
                  <div>
                    <p className="text-[10px] tracking-[0.16em] uppercase text-[#A88950] font-semibold">
                      {isArabic ? 'بيانات التحويل' : 'Transfer Details'}
                    </p>

                    <h3 className="font-display text-xl text-[#211D19] mt-1">
                      {paymentMethod === 'instapay'
                        ? (isArabic ? 'تحويل إنستاباي' : 'InstaPay Transfer')
                        : (isArabic ? 'تحويل من المحفظة الإلكترونية' : 'Cash Wallet Transfer')}
                    </h3>

                    <p className="text-xs text-[#82796F] mt-2 leading-5">
                      You can use the details below to transfer your payment.
                      Your order will be placed immediately after you confirm it.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="bg-white border border-[#C7B49D]/50 p-4">
                      <p className="text-[9px] tracking-[0.14em] uppercase text-[#82796F]">
                        {isArabic ? 'اسم صاحب الحساب' : 'Account Holder'}
                      </p>

                      <p className="text-sm font-semibold text-[#211D19] mt-2">
                        zyad m***
                      </p>
                    </div>

                    <div className="bg-white border border-[#C7B49D]/50 p-4">
                      <p className="text-[9px] tracking-[0.14em] uppercase text-[#82796F]">
                        {isArabic ? 'رقم التحويل' : 'Transfer Number'}
                      </p>

                      <p className="text-sm font-semibold text-[#211D19] mt-2 tabular-nums">
                        01033748811
                      </p>
                    </div>
                  </div>

                  {/* Supported Wallets */}
                  {paymentMethod === 'wallet' && (
                    <div className="bg-white border border-[#C7B49D]/50 p-4 sm:p-5 space-y-3">
                      <div>
                        <p className="text-[10px] tracking-[0.14em] uppercase text-[#A88950] font-semibold">
                          {isArabic ? 'المحافظ الإلكترونية المتاحة' : 'Supported Mobile Wallets'}
                        </p>

                        <p className="text-xs text-[#82796F] mt-1 leading-5">
                          {isArabic ? 'تقدر تحوّل قيمة طلبك باستخدام أي محفظة من المحافظ التالية.' : 'You can transfer your payment using any of the following mobile wallet services.'}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        {[
                          'Vodafone Cash',
                          'Etisalat Cash',
                          'Orange Cash',
                          'WE Pay',
                        ].map((wallet) => (
                          <div
                            key={wallet}
                            className="flex items-center gap-2.5 min-h-[48px] px-3 py-3 bg-[#FAF8F4] border border-[#D9CCBA]/70"
                          >
                            <span className="w-2 h-2 rounded-full bg-[#C6A15B] shrink-0" />

                            <span className="text-xs font-semibold text-[#211D19]">
                              {wallet}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
          </section>
        </div>

        {/* Right: Order Summary */}
        <aside className="lg:col-span-5 bg-white border border-[#C7B49D]/55 p-5 sm:p-9 space-y-6 lg:sticky lg:top-24">
          <div className="pb-4 border-b border-[#C7B49D]/40">
            <p className="text-[10px] tracking-[0.18em] uppercase text-[#A88950] font-semibold">
              {isArabic ? 'الخطوة ٠٣' : 'Step 03'}
            </p>

            <h2 className="font-display text-2xl text-[#211D19] mt-1">
              {isArabic ? 'ملخص الطلب' : 'Order Summary'}
            </h2>
          </div>

          {/* Items */}
          <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
            {cart.items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-4 text-sm"
              >
                <div className="min-w-0">
                  <div className="font-medium text-[#211D19] break-words">
                    {item.name}
                  </div>

                  <div className="text-xs text-[#82796F] tabular-nums mt-1">
                    {item.size_ml} ml × {item.quantity}
                  </div>
                </div>

                <div className="font-medium tabular-nums text-[#211D19] shrink-0">
                  {formatEGP(item.line_total)}
                </div>
              </div>
            ))}
          </div>

          {/* Totals */}
          <div className="space-y-3 text-sm pt-4 border-t border-[#C7B49D]/40">
            <div className="flex justify-between gap-3 text-[#82796F]">
              <span>{isArabic ? 'المجموع الفرعي' : 'Subtotal'}</span>

              <span className="tabular-nums text-[#211D19]">
                {formatEGP(cart.subtotal)}
              </span>
            </div>

            {cart.discountAmount > 0 && (
              <div className="flex justify-between gap-3 text-[#211D19]">
                <span>
                  Discount
                  {cart.coupon?.code ? ` (${cart.coupon.code})` : ''}
                </span>

                <span className="tabular-nums">
                  -{formatEGP(cart.discountAmount)}
                </span>
              </div>
            )}

            <div className="flex justify-between items-center gap-3 text-[#82796F]">
              <span>{isArabic ? 'التوصيل' : 'Delivery'}</span>

              <span className="tabular-nums text-[#211D19] flex items-center gap-2">
                {cart.shippingFee === 0 ? (
                  <>
                    <span className="line-through text-[#A69B8E]">
                      {formatEGP(50)}
                    </span>

                    <span className="text-[#C6A15B] font-semibold">
                      {isArabic ? 'مجاني' : 'Free'}
                    </span>
                  </>
                ) : (
                  formatEGP(cart.shippingFee)
                )}
              </span>
            </div>

            <div className="flex justify-between items-center gap-3 pt-4 border-t border-[#C7B49D]/50 text-lg font-semibold text-[#211D19]">
              <span>{isArabic ? 'الإجمالي' : 'Total'}</span>

              <span className="tabular-nums text-right">
                {formatEGP(cart.total)}
              </span>
            </div>

            <p className="text-[10px] text-[#A69B8E] text-right">
              {isArabic ? 'جميع الأسعار بالجنيه المصري (EGP).' : 'All prices are displayed in Egyptian Pounds (EGP).'}
            </p>
          </div>

          {/* Error */}
          {errorMsg && (
            <div
              role="alert"
              className="p-4 bg-[#991B1B]/5 border border-[#991B1B]/30 text-xs text-[#991B1B] leading-5"
            >
              {errorMsg}
            </div>
          )}

          {/* Confirm */}
          <button
            type="submit"
            disabled={
              submitting ||
              loadingProfile ||
              (paymentMethod === 'cod' && !codEnabled) ||
              !customerToken
            }
            className="w-full min-h-[52px] py-4 px-5 bg-[#211D19] text-white text-[10px] tracking-[0.18em] uppercase font-semibold hover:bg-[#C6A15B] hover:text-[#211D19] disabled:opacity-50 disabled:cursor-not-allowed transition-colors inline-flex items-center justify-center gap-3"
          >
            <ShieldCheck className="w-4 h-4" />

            <span>
              {submitting
                ? (isArabic ? 'جارٍ تأكيد الطلب...' : 'Confirming Order...')
                : loadingProfile
                  ? (isArabic ? 'جارٍ تحميل الحساب...' : 'Loading Account...')
                  : (isArabic ? 'تأكيد الطلب' : 'Confirm Order')}
            </span>
          </button>

          <div className="flex items-center justify-center gap-2 text-[11px] text-[#82796F]">
            <Lock className="w-3.5 h-3.5" />

            <span>{isArabic ? 'عملية طلب آمنة' : 'Secure order processing'}</span>
          </div>

          <div className="border-t border-[#C7B49D]/40 pt-5 text-center">
            <p className="text-[9px] tracking-[0.18em] uppercase text-[#A69B8E]">
              NOVELLA
            </p>

            <p className="text-[10px] text-[#82796F] mt-1">
              {isArabic ? 'فن العطور' : 'The Art of Fragrance'}
            </p>
          </div>
        </aside>
      </form>
    </div>
  );
}