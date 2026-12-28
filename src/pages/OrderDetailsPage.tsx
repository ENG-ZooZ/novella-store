import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  Package,
  RefreshCw,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Order } from '../types';
import { useTranslation } from 'react-i18next';

const TRACKING_STEPS = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
] as const;

const POLL_INTERVAL_MS = 10_000;

const formatMoney = (value: unknown, currency: string) => {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat('en-EG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
};

const formatDate = (value: string, isArabic: boolean) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(isArabic ? 'ar-EG' : 'en-EG', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const formatDateTime = (value: Date, isArabic: boolean) =>
  value.toLocaleTimeString(isArabic ? 'ar-EG' : 'en-EG', {
    hour: '2-digit',
    minute: '2-digit',
  });

const statusLabel = (status: string, isArabic: boolean) => {
  const normalized = status.replace(/([a-z])([A-Z])/g, '$1 $2').trim();
  if (!isArabic) return normalized;
  const labels: Record<string, string> = {
    pending: 'قيد الانتظار', confirmed: 'تم التأكيد', processing: 'قيد التجهيز',
    shipped: 'تم الشحن', 'out for delivery': 'خرج للتوصيل', delivered: 'تم التوصيل',
    cancelled: 'ملغي', canceled: 'ملغي', returned: 'مرتجع', paid: 'تم الدفع',
    unpaid: 'لم يتم الدفع', 'payment pending': 'الدفع قيد الانتظار',
    refunded: 'تم رد المبلغ', 'partially refunded': 'تم رد جزء من المبلغ',
    Pending: 'قيد الانتظار', Confirmed: 'تم التأكيد',
    Processing: 'قيد التجهيز', Shipped: 'تم الشحن',
    'Out for Delivery': 'خرج للتوصيل', Delivered: 'تم التوصيل',
    Cancelled: 'ملغي', Canceled: 'ملغي', Returned: 'مرتجع',
    Paid: 'تم الدفع', Unpaid: 'لم يتم الدفع',
    'Payment Pending': 'الدفع قيد الانتظار',
    Refunded: 'تم رد المبلغ', 'Partially Refunded': 'تم رد جزء من المبلغ',
    'Not specified': 'غير محدد',
  };
  return labels[normalized] || labels[normalized.toLowerCase()] || normalized;
};

const translateError = (message: string, isArabic: boolean) => {
  if (!isArabic) return message;
  const known: Array<[RegExp, string]> = [
    [/order could not be found/i, 'لم نتمكن من العثور على الطلب.'],
    [/unable to retrieve this order/i, 'تعذر تحميل بيانات الطلب.'],
    [/not found/i, 'الطلب غير موجود.'],
    [/unauthorized|forbidden|access denied/i, 'ليس لديك صلاحية لعرض هذا الطلب.'],
    [/network|failed to fetch/i, 'تعذر الاتصال بالخادم. حاول مرة أخرى.'],
  ];
  const match = known.find(([pattern]) => pattern.test(message));
  return match ? match[1] : message;
};

export function OrderDetailsPage({ orderNumber }: { orderNumber: string }) {
  const { currentPath, apiFetch, navigate } = useStore();
  const { i18n } = useTranslation();
  const isArabic = i18n.language.toLowerCase().startsWith('ar');
  const t = (english: string, arabic: string) => isArabic ? arabic : english;
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [lookupEmail, setLookupEmail] = useState(() => {
    const qs = currentPath.includes('?') ? currentPath.split('?')[1] : '';
    return new URLSearchParams(qs).get('email') || '';
  });

  const loadOrder = useCallback(async (emailStr: string, silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
      setError('');
    }

    try {
      const qs = emailStr ? `?email=${encodeURIComponent(emailStr)}` : '';
      const data = await apiFetch<{ order: Order }>(
        `/api/orders/${encodeURIComponent(orderNumber)}${qs}`
      );

      if (!data?.order) {
        throw new Error(t('The order could not be found.', 'لم نتمكن من العثور على الطلب.'));
      }

      setOrder(data.order);
      setLastUpdated(new Date());
      if (!silent) setError('');
    } catch (err) {
      const message = err instanceof Error ? err.message : t('Unable to retrieve this order.', 'تعذر تحميل بيانات الطلب.');
      // A background refresh must not hide an order that is already on screen.
      if (!silent) {
        setOrder(null);
        setError(translateError(message, isArabic));
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiFetch, orderNumber, isArabic]);

  useEffect(() => {
    void loadOrder(lookupEmail);

    // Refresh the order from the server while the customer is viewing this page.
    // This reflects status/payment changes saved by the admin without requiring
    // the customer to reload the page.
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadOrder(lookupEmail, true);
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void loadOrder(lookupEmail, true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loadOrder, lookupEmail]);

  if (loading) {
    return (
      <main lang={isArabic ? "ar" : "en"} dir={isArabic ? "rtl" : "ltr"} className="grid min-h-[55vh] place-items-center bg-[#F8F5EF] px-6 py-24">
        <div className="text-center">
          <div className="mx-auto mb-5 h-9 w-9 animate-spin rounded-full border-2 border-[#D8CCBB] border-t-[#A88758]" />
          <p className="text-[10px] font-medium uppercase tracking-[0.24em] text-[#82796F]">
            {t('Retrieving your order', 'جارٍ تحميل طلبك')}
          </p>
        </div>
      </main>
    );
  }

  if (!order) {
    return (
      <main lang={isArabic ? "ar" : "en"} dir={isArabic ? "rtl" : "ltr"} className="min-h-[65vh] bg-[#F8F5EF] px-4 py-14 sm:px-6 sm:py-20">
        <div className="mx-auto max-w-[520px]">
          <button
            type="button"
            onClick={() => navigate('/account')}
            className="mb-8 inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.16em] text-[#82796F] transition hover:text-[#A88758]"
          >
            {isArabic ? <ArrowRight size={14} /> : <ArrowLeft size={14} />} {t('Back to account', 'العودة إلى حسابي')}
          </button>

          <section className="border border-[#D8CCBB] bg-white p-6 shadow-[0_18px_55px_rgba(33,29,25,0.05)] sm:p-10">
            <p className="text-[10px] uppercase tracking-[0.25em] text-[#A88758]">
              NOVELLA / {t('Order access', 'الوصول إلى الطلب')}
            </p>
            <h1 className="mt-3 font-display text-3xl text-[#211D19] sm:text-4xl">
              {t('Verify your order', 'تأكيد بيانات الطلب')}
            </h1>
            <p className="mt-3 text-sm leading-6 text-[#82796F]">
              {error ||
                t('Enter the email address used at checkout to view your order details and delivery progress.', 'أدخل البريد الإلكتروني المستخدم عند إتمام الشراء لعرض تفاصيل الطلب ومتابعة التوصيل.')}
            </p>

            <form
              onSubmit={(event) => {
                event.preventDefault();
                void loadOrder(lookupEmail);
              }}
              className="mt-7 space-y-4"
            >
              <label className="block">
                <span className="mb-2 block text-[10px] uppercase tracking-[0.16em] text-[#655D53]">
                  {t('Email address', 'البريد الإلكتروني')}
                </span>
                <input
                  type="email"
                  required
                  value={lookupEmail}
                  onChange={(event) => setLookupEmail(event.target.value)}
                  placeholder="you@example.com"
                  className="min-h-[48px] w-full border border-[#D8CCBB] bg-[#F8F5EF] px-4 text-sm text-[#211D19] outline-none transition focus:border-[#A88758]"
                />
              </label>
              <button
                type="submit"
                className="flex min-h-[50px] w-full items-center justify-center gap-2 bg-[#211D19] px-5 text-[10px] font-medium uppercase tracking-[0.2em] text-white transition hover:bg-[#A88758]"
              >
                {t('View order', 'عرض الطلب')} {isArabic ? <ArrowLeft size={15} /> : <ArrowRight size={15} />}
              </button>
            </form>
          </section>
        </div>
      </main>
    );
  }

  const currentStepIdx = TRACKING_STEPS.indexOf(
    order.status as (typeof TRACKING_STEPS)[number]
  );
  const isTerminalNegative = order.status === 'Cancelled' || order.status === 'Returned';
  const paymentMethodKey = String(order.payment_method || '').toLowerCase().replace(/[\s_-]+/g, '');
  const paymentMethodLabel =
    paymentMethodKey === 'cod' || paymentMethodKey === 'cashondelivery'
      ? t('Cash on Delivery', 'الدفع عند الاستلام')
      : paymentMethodKey === 'instapay' || paymentMethodKey === 'instapaytransfer'
        ? 'InstaPay'
        : paymentMethodKey === 'wallet' || paymentMethodKey === 'cashwallet' || paymentMethodKey === 'mobilewallet'
          ? t('Cash Wallet', 'المحفظة الإلكترونية')
          : statusLabel(String(order.payment_method || 'Not specified'), isArabic);

  // Older orders may still carry their original stored currency. Keep the display
  // faithful to the order record instead of relabelling an old USD amount as EGP.
  const storedCurrency =
    (order as Order & { currency?: string }).currency?.toUpperCase() || 'EGP';

  const isDelivered = order.status === 'Delivered';
  const statusTone = isTerminalNegative
    ? 'border-red-200 bg-red-50 text-red-800'
    : isDelivered
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : 'border-[#D8CCBB] bg-[#F8F5EF] text-[#51483D]';

  return (
    <main lang={isArabic ? "ar" : "en"} dir={isArabic ? "rtl" : "ltr"} className="min-h-screen bg-[#F8F5EF] px-4 py-9 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-[1040px]">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => navigate('/account')}
            className="inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.17em] text-[#82796F] transition hover:text-[#A88758]"
          >
            {isArabic ? <ArrowRight size={14} /> : <ArrowLeft size={14} />} {t('Account', 'حسابي')}
          </button>

          <div className="flex items-center gap-3 text-[10px] text-[#82796F]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" />
              {t('Live order updates', 'تحديثات الطلب المباشرة')}
            </span>
            <button
              type="button"
              onClick={() => void loadOrder(lookupEmail, true)}
              disabled={refreshing}
              aria-label={t("Refresh order status", "تحديث حالة الطلب")}
              title={t("Refresh order status", "تحديث حالة الطلب")}
              className="inline-flex h-9 w-9 items-center justify-center border border-[#D8CCBB] bg-white text-[#51483D] transition hover:border-[#A88758] hover:text-[#A88758] disabled:opacity-50"
            >
              <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        <section className="overflow-hidden border border-[#D8CCBB] bg-white shadow-[0_22px_65px_rgba(33,29,25,0.06)]">
          <header className="relative overflow-hidden border-b border-[#E8E0D5] bg-[#211D19] px-5 py-8 text-white sm:px-10 sm:py-10">
            <div className="pointer-events-none absolute -right-4 -top-12 select-none font-display text-[190px] leading-none text-white/[0.035]">
              N
            </div>
            <div className="relative">
              <p className="text-[9px] font-medium uppercase tracking-[0.32em] text-[#C6A15B]">
                NOVELLA / {t('Order details', 'تفاصيل الطلب')}
              </p>
              <div className="mt-3 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                <div className="min-w-0">
                  <h1 className="font-display text-3xl tracking-wide sm:text-4xl">
                    {t('Your order', 'طلبك')}
                  </h1>
                  <p className="mt-2 break-all text-xs tracking-[0.12em] text-white/60">
                    {order.order_number}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <span className={`inline-flex items-center gap-1.5 border px-3 py-2 text-[9px] font-medium uppercase tracking-[0.13em] ${statusTone}`}>
                    <Package size={13} />
                    {statusLabel(order.status, isArabic)}
                  </span>
                  <span className="inline-flex items-center gap-1.5 border border-white/20 bg-white/10 px-3 py-2 text-[9px] font-medium uppercase tracking-[0.13em] text-white">
                    <ShieldCheck size={13} />
                    {statusLabel(String(order.payment_status), isArabic)}
                  </span>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-[10px] text-white/55">
                <span>{t('Placed', 'تاريخ الطلب')} {formatDate(order.created_at, isArabic)}</span>
                {lastUpdated && <span>{t('Updated at', 'آخر تحديث')} {formatDateTime(lastUpdated, isArabic)}</span>}
              </div>
            </div>
          </header>

          <div className="space-y-9 px-5 py-7 sm:px-10 sm:py-9">
            <section>
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-[9px] font-medium uppercase tracking-[0.25em] text-[#A88758]">
                    {t('Order journey', 'مراحل الطلب')}
                  </p>
                  <h2 className="mt-1 font-display text-2xl text-[#211D19]">
                    {t('Delivery progress', 'حالة التوصيل')}
                  </h2>
                </div>
                <p className="text-[10px] text-[#82796F]">
                  {t('Status refreshes automatically', 'يتم تحديث الحالة تلقائيًا')}
                </p>
              </div>

              {isTerminalNegative ? (
                <div className="flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-800">
                  <Clock3 size={18} className="mt-0.5 shrink-0" />
                  <div>
                    <p className="font-semibold">{t('Order', 'الطلب')} {statusLabel(order.status, isArabic)}</p>
                    <p className="mt-1 text-xs leading-5">
                      {t('The order status has been updated by our team. Please contact customer support if you need assistance.', 'تم تحديث حالة الطلب من خلال فريقنا. يُرجى التواصل مع خدمة العملاء إذا كنت بحاجة إلى المساعدة.')}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {TRACKING_STEPS.map((step, index) => {
                    const reached = currentStepIdx >= index;
                    const active = currentStepIdx === index;
                    return (
                      <div
                        key={step}
                        className={`relative flex min-h-[88px] flex-col justify-between border p-3 transition-colors ${
                          active
                            ? 'border-[#211D19] bg-[#211D19] text-white'
                            : reached
                              ? 'border-[#C6A15B]/70 bg-[#F8F5EF] text-[#211D19]'
                              : 'border-[#E8E0D5] bg-white text-[#9A9186]'
                        }`}
                      >
                        <span className="text-[9px] uppercase tracking-[0.12em]">
                          {t('Step', 'الخطوة')} 0{index + 1}
                        </span>
                        <span className="mt-3 flex items-center gap-1.5 text-[10px] font-medium leading-4">
                          {reached && <CheckCircle2 size={13} className="shrink-0" />}
                          {step}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="grid gap-7 border-y border-[#E8E0D5] py-7 sm:grid-cols-2 sm:gap-10">
              <div className="min-w-0">
                <div className="mb-4 flex items-center gap-2 text-[#A88758]">
                  <Package size={16} />
                  <h2 className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#82796F]">
                    {t('Recipient', 'بيانات المستلم')}
                  </h2>
                </div>
                <p className="text-sm font-semibold text-[#211D19]">
                  {order.customer_name}
                </p>
                <p className="mt-1 break-all text-xs text-[#82796F]">
                  {order.customer_email}
                </p>
                <p className="mt-1 text-xs tabular-nums text-[#82796F]">
                  {order.customer_phone}
                </p>
              </div>

              <div className="min-w-0">
                <div className="mb-4 flex items-center gap-2 text-[#A88758]">
                  <Truck size={16} />
                  <h2 className="text-[9px] font-semibold uppercase tracking-[0.2em] text-[#82796F]">
                    {t('Delivery & payment', 'التوصيل والدفع')}
                  </h2>
                </div>
                <p className="break-words text-sm font-medium text-[#211D19]">
                  {order.shipping_address}, {order.city}
                </p>
                <p className="mt-2 text-xs leading-5 text-[#82796F]">
                  {paymentMethodLabel}
                </p>
                {order.notes && (
                  <p className="mt-2 break-words text-xs leading-5 text-[#82796F]">
                    {t('Note:', 'ملاحظات:')} {order.notes}
                  </p>
                )}
              </div>
            </section>

            <section>
              <div className="mb-4">
                <p className="text-[9px] font-medium uppercase tracking-[0.25em] text-[#A88758]">
                  {t('Your selection', 'اختياراتك')}
                </p>
                <h2 className="mt-1 font-display text-2xl text-[#211D19]">
                  {t('Fragrances ordered', 'العطور المطلوبة')}
                </h2>
              </div>

              <div className="divide-y divide-[#E8E0D5]">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-4 py-4"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium text-[#211D19]">
                        {item.product_name}
                      </p>
                      <p className="mt-1 text-[11px] text-[#82796F]">
                        {item.size_ml} ml <span className="px-1">·</span>
                        {t('Qty', 'الكمية')} {item.quantity} <span className="px-1">·</span>
                        {formatMoney(item.unit_price, storedCurrency)} {t('each', 'للقطعة')}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums text-[#211D19]">
                      {formatMoney(item.line_total, storedCurrency)}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <section className="bg-[#F8F5EF] p-5 sm:p-7">
              <h2 className="mb-5 text-[9px] font-semibold uppercase tracking-[0.2em] text-[#82796F]">
                {t('Order summary', 'ملخص الطلب')}
              </h2>
              <div className="space-y-3 text-xs">
                <div className="flex justify-between gap-4 text-[#82796F]">
                  <span>{t('Subtotal', 'المجموع الفرعي')}</span>
                  <span className="tabular-nums text-[#211D19]">
                    {formatMoney(order.subtotal, storedCurrency)}
                  </span>
                </div>
                {Number(order.discount_amount ?? 0) > 0 && (
                  <div className="flex justify-between gap-4 text-[#397451]">
                    <span>{t('Discount', 'الخصم')}{order.coupon_code ? ` (${order.coupon_code})` : ''}</span>
                    <span className="tabular-nums">
                      −{formatMoney(order.discount_amount, storedCurrency)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-4 text-[#82796F]">
                  <span>{t('Delivery fee', 'مصاريف التوصيل')}</span>
                  <span className="tabular-nums text-[#211D19]">
                    {Number(order.shipping_fee ?? 0) === 0
                      ? t('Complimentary', 'مجاني')
                      : formatMoney(order.shipping_fee, storedCurrency)}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between gap-4 border-t border-[#D8CCBB] pt-4 text-sm font-semibold text-[#211D19]">
                  <span>{t('Total', 'الإجمالي')}</span>
                  <span className="font-display text-2xl tabular-nums">
                    {formatMoney(order.total_amount, storedCurrency)}
                  </span>
                </div>
              </div>
            </section>

            <footer className="flex flex-col-reverse justify-between gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => navigate('/account')}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 border border-[#D8CCBB] px-5 text-[10px] font-medium uppercase tracking-[0.15em] text-[#51483D] transition hover:border-[#211D19] hover:text-[#211D19]"
              >
                {t('View order history', 'عرض سجل الطلبات')} {isArabic ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}
              </button>
              <button
                type="button"
                onClick={() => navigate('/perfumes')}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 bg-[#211D19] px-7 text-[10px] font-medium uppercase tracking-[0.17em] text-white transition hover:bg-[#A88758]"
              >
                {t('Continue exploring', 'تابع استكشاف المجموعة')} {isArabic ? <ArrowLeft size={14} /> : <ArrowRight size={14} />}
              </button>
            </footer>
          </div>
        </section>
      </div>
    </main>
  );
}
