import React, { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, RefreshCw } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface PaymentStatusResult {
  orderNumber: string;
  orderStatus: string;
  paymentMethod: string;
  paymentProvider: string;
  paymentStatus: 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded' | 'partially_refunded';
  cardBrand: string | null;
  paymentReference: string | null;
  paidAt: string | null;
  totalAmount: number;
  currency: string;
  latestTransaction: {
    error_message?: string;
    verified_via_webhook?: number;
  } | null;
}

export function PaymentCallbackPage() {
  const { currentPath, apiFetch, navigate, showToast } = useStore();

  const qs = currentPath.includes('?') ? currentPath.split('?')[1] : '';
  const urlParams = new URLSearchParams(qs);
  const initialOrderNumber =
    urlParams.get('order') || urlParams.get('merchant_order_id') || '';

  const [orderNumber, setOrderNumber] = useState(initialOrderNumber);
  const [email, setEmail] = useState(() => {
    try {
      const saved = window.sessionStorage.getItem('novella_pending_payment');
      if (saved) {
        const parsed = JSON.parse(saved) as { orderNumber?: string; email?: string };
        if (parsed.orderNumber && !initialOrderNumber) {
          setOrderNumber(parsed.orderNumber);
        }
        return parsed.email || '';
      }
    } catch {
      // Ignore
    }
    return '';
  });

  const [statusData, setStatusData] = useState<PaymentStatusResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [retrying, setRetrying] = useState(false);

  const checkVerifiedStatus = useCallback(
    async (ord: string, em: string) => {
      if (!ord.trim()) {
        setLoading(false);
        setErrorMsg('Order reference is missing from callback.');
        return;
      }
      setLoading(true);
      setErrorMsg('');
      try {
        const query = em.trim() ? `?email=${encodeURIComponent(em.trim())}` : '';
        const res = await apiFetch<PaymentStatusResult>(
          `/api/payments/status/${encodeURIComponent(ord.trim())}${query}`
        );
        setStatusData(res);
      } catch (err) {
        setStatusData(null);
        setErrorMsg(err instanceof Error ? err.message : 'Unable to verify payment status.');
      } finally {
        setLoading(false);
      }
    },
    [apiFetch]
  );

  useEffect(() => {
    void checkVerifiedStatus(orderNumber, email);
  }, [checkVerifiedStatus, email, orderNumber]);

  const handleRetryPayment = async () => {
    if (!statusData) return;
    setRetrying(true);
    try {
      const session = await apiFetch<{ checkoutUrl: string }>('/api/payments/paymob/session', {
        method: 'POST',
        body: JSON.stringify({ orderNumber: statusData.orderNumber, email }),
      });
      window.location.href = session.checkoutUrl;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to restart payment.', 'error');
      setRetrying(false);
    }
  };

  return (
    <div className="max-w-[680px] mx-auto px-4 sm:px-6 py-14 sm:py-20">
      <div className="bg-[#FFFFFF] border border-[#C7B49D]/55 p-6 sm:p-10 space-y-6">
        <p className="text-xs tracking-[0.22em] uppercase text-[#82796F]">Paymob Egypt Verification</p>

        {loading ? (
          <div className="py-10 text-center space-y-3">
            <Clock className="w-8 h-8 text-[#C6A15B] mx-auto animate-pulse" />
            <h1 className="font-display text-2xl text-[#211D19]">Verifying Payment with Server...</h1>
            <p className="text-xs text-[#82796F]">
              Confirming cryptographic Paymob transaction signature. Redirect query parameters are never trusted without server confirmation.
            </p>
          </div>
        ) : !statusData ? (
          <div className="space-y-5">
            <h1 className="font-display text-3xl text-[#211D19]">Verify Order Payment Status</h1>
            <p className="text-sm text-[#82796F]">{errorMsg}</p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void checkVerifiedStatus(orderNumber, email);
              }}
              className="space-y-4"
            >
              <input
                type="text"
                required
                value={orderNumber}
                onChange={(e) => setOrderNumber(e.target.value)}
                placeholder="Order Number (e.g. NOV-...)"
                className="w-full min-h-[44px] px-4 py-3 bg-[#F5F0E8]/60 border border-[#C7B49D] text-sm"
              />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Checkout Email Address"
                className="w-full min-h-[44px] px-4 py-3 bg-[#F5F0E8]/60 border border-[#C7B49D] text-sm"
              />
              <button
                type="submit"
                className="w-full min-h-[48px] py-3 bg-[#211D19] text-white text-xs tracking-[0.16em] uppercase"
              >
                Check Verified Status
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {statusData.paymentStatus === 'paid' ? (
              <div className="flex items-start gap-4">
                <CheckCircle2 className="w-8 h-8 text-emerald-700 shrink-0 mt-1" />
                <div>
                  <h1 className="font-display text-3xl text-[#211D19]">Payment Confirmed</h1>
                  <p className="text-sm text-[#82796F] mt-1">
                    Your {statusData.cardBrand ? statusData.cardBrand.toUpperCase() : 'card'} payment has been verified for order{' '}
                    <strong className="text-[#211D19]">{statusData.orderNumber}</strong>.
                  </p>
                </div>
              </div>
            ) : statusData.paymentStatus === 'pending' ? (
              <div className="flex items-start gap-4">
                <Clock className="w-8 h-8 text-amber-600 shrink-0 mt-1" />
                <div>
                  <h1 className="font-display text-3xl text-[#211D19]">Awaiting Gateway Confirmation</h1>
                  <p className="text-sm text-[#82796F] mt-1">
                    Order <strong className="text-[#211D19]">{statusData.orderNumber}</strong> is currently marked as pending confirmation from Paymob.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-4">
                <AlertCircle className="w-8 h-8 text-[#991B1B] shrink-0 mt-1" />
                <div>
                  <h1 className="font-display text-3xl text-[#211D19]">Payment Not Completed</h1>
                  <p className="text-sm text-[#82796F] mt-1">
                    {statusData.latestTransaction?.error_message ||
                      'Your card transaction was declined or cancelled before completion.'}
                  </p>
                </div>
              </div>
            )}

            <div className="bg-[#F5F0E8] p-5 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#82796F]">Order Number</span>
                <span className="font-medium tabular-nums text-[#211D19]">{statusData.orderNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#82796F]">Order Status</span>
                <span className="font-medium text-[#211D19]">{statusData.orderStatus}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#82796F]">Payment Status</span>
                <span className="font-medium uppercase text-[#211D19]">{statusData.paymentStatus}</span>
              </div>
              {statusData.paymentReference && (
                <div className="flex justify-between">
                  <span className="text-[#82796F]">Transaction Reference</span>
                  <span className="font-medium tabular-nums text-[#211D19]">{statusData.paymentReference}</span>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              {statusData.paymentStatus !== 'paid' && (
                <>
                  <button
                    type="button"
                    onClick={() => void checkVerifiedStatus(statusData.orderNumber, email)}
                    className="min-h-[48px] px-5 py-3 border border-[#C7B49D] text-xs tracking-[0.14em] uppercase text-[#211D19] inline-flex items-center justify-center gap-2"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Refresh Status</span>
                  </button>
                  <button
                    type="button"
                    disabled={retrying}
                    onClick={() => void handleRetryPayment()}
                    className="min-h-[48px] px-6 py-3 bg-[#C6A15B] text-[#211D19] text-xs tracking-[0.16em] uppercase font-medium"
                  >
                    {retrying ? 'Redirecting...' : 'Retry Card Payment'}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/order/${encodeURIComponent(statusData.orderNumber)}${
                      email ? `?email=${encodeURIComponent(email)}` : ''
                    }`
                  )
                }
                className="min-h-[48px] px-7 py-3 bg-[#211D19] text-white text-xs tracking-[0.16em] uppercase"
              >
                View Order Receipt
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
