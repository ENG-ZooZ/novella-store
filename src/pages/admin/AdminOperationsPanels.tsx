import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Mail,
  MessageSquare,
  RefreshCw,
  RotateCcw,
  Smartphone,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { FinancialReport, OrderNotification, PaymentTransaction } from '../../types';

interface PendingCodOrder {
  id: number;
  order_number: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  status: string;
  payment_method: string;
  payment_status: string;
  total_amount: number;
  currency: string;
  created_at: string;
}

interface PaymobStatus {
  configured: boolean;
  mode: 'test' | 'live';
  flow: 'unified_intention' | 'classic_iframe' | 'unconfigured';
  missingVars: string[];
  currency: string;
  exchangeRate: number;
  hmacConfigured: boolean;
}

export interface ChannelConfigStatus {
  whatsapp: { configured: boolean; missingEnv: string[] };
  email: { configured: boolean; missingEnv: string[] };
  sms: { configured: boolean; provider: string; missingEnv: string[] };
}

function txStatusClass(status: string): string {
  switch (status) {
    case 'paid':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'failed':
      return 'bg-red-50 text-red-800 border-red-200';
    case 'refunded':
      return 'bg-slate-100 text-slate-700 border-slate-300';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

function notifStatusClass(status: string): string {
  switch (status) {
    case 'sent':
    case 'delivered':
    case 'read':
      return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    case 'failed':
      return 'bg-red-50 text-red-800 border-red-200';
    case 'skipped_unconfigured':
      return 'bg-amber-50 text-amber-800 border-amber-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-300';
  }
}

export function AdminPaymentsPanel({
  onOpenOrder,
  onDataChanged,
}: {
  onOpenOrder: (orderId: number) => void;
  onDataChanged: () => Promise<void>;
}) {
  const { apiFetch, showToast } = useStore();
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [pendingCodOrders, setPendingCodOrders] = useState<PendingCodOrder[]>([]);
  const [paymobStatus, setPaymobStatus] = useState<PaymobStatus | null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [providerFilter, setProviderFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [confirmCod, setConfirmCod] = useState<PendingCodOrder | null>(null);
  const [confirmRefund, setConfirmRefund] = useState<PaymentTransaction | null>(null);
  const [processing, setProcessing] = useState(false);

  const loadPayments = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '25',
      });
      if (statusFilter) qs.set('status', statusFilter);
      if (providerFilter) qs.set('provider', providerFilter);
      if (search.trim()) qs.set('search', search.trim());

      const res = await apiFetch<{
        transactions: PaymentTransaction[];
        pendingCodOrders: PendingCodOrder[];
        totalPages: number;
        paymobStatus?: unknown;
      }>(`/api/admin/payments?${qs.toString()}`, { useAdminAuth: true });

      setTransactions(Array.isArray(res.transactions) ? res.transactions : []);
      setPendingCodOrders(Array.isArray(res.pendingCodOrders) ? res.pendingCodOrders : []);
      setTotalPages(Math.max(1, Number(res.totalPages) || 1));

      const rawPaymob = res.paymobStatus;
      if (rawPaymob !== null && typeof rawPaymob === 'object') {
        const raw = rawPaymob as Record<string, unknown>;
        const rawFlow = raw.flow;

        const flow: PaymobStatus['flow'] =
          rawFlow === 'unified_intention' || rawFlow === 'classic_iframe'
            ? rawFlow
            : 'unconfigured';

        const rawMissing = raw.missingVars ?? raw.missingEnv;
        const exchangeRate = Number(raw.exchangeRate);

        setPaymobStatus({
          configured: Boolean(raw.configured),
          mode: raw.mode === 'live' ? 'live' : 'test',
          flow,
          missingVars: Array.isArray(rawMissing)
            ? rawMissing.map((item) => String(item))
            : [],
          currency: String(raw.currency ?? 'EGP'),
          exchangeRate:
            Number.isFinite(exchangeRate) && exchangeRate > 0
              ? exchangeRate
              : 1,
          hmacConfigured: Boolean(raw.hmacConfigured),
        });
      } else {
        setPaymobStatus(null);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load payments.', 'error');
    }
  }, [apiFetch, page, providerFilter, search, showToast, statusFilter]);

  useEffect(() => {
    void loadPayments();
  }, [loadPayments]);

  const handleCollectCod = async () => {
    if (!confirmCod) return;
    setProcessing(true);
    try {
      await apiFetch(`/api/admin/orders/${confirmCod.id}/collect-cod`, {
        method: 'POST',
        useAdminAuth: true,
        body: JSON.stringify({ note: 'Marked collected from Payments Console' }),
      });
      showToast(`COD collected for ${confirmCod.order_number}.`);
      setConfirmCod(null);
      await Promise.all([loadPayments(), onDataChanged()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to mark COD collected.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  const handleRefund = async () => {
    if (!confirmRefund) return;
    setProcessing(true);
    try {
      await apiFetch(`/api/admin/payments/${confirmRefund.order_id}/refund`, {
        method: 'POST',
        useAdminAuth: true,
        body: JSON.stringify({ note: 'Refund issued from Payments Console' }),
      });
      showToast(`Refund processed for order ${confirmRefund.order_number || confirmRefund.order_id}.`);
      setConfirmRefund(null);
      await Promise.all([loadPayments(), onDataChanged()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Refund failed.', 'error');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Paymob Egypt Readiness Banner */}
      {paymobStatus && (
        <div
          className={`border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
            paymobStatus.configured
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <CreditCard className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-semibold">
                Paymob Egypt Gateway:{' '}
                {paymobStatus.configured ? `Configured (${paymobStatus.mode.toUpperCase()} · ${paymobStatus.flow === 'unified_intention' ? 'Unified Intention' : 'Classic iframe'})` : 'Awaiting Environment Keys'}
              </div>
              {paymobStatus.configured ? (
                <div>
                  Live currency: <strong>{paymobStatus.currency}</strong> (exchange factor{' '}
                  {paymobStatus.exchangeRate}). Webhook HMAC-SHA512 signature enforcement is active.
                </div>
              ) : (
                <div>
                  Card payments require environment credentials ({paymobStatus.missingVars.join(', ')}) on the server.
                  Cash on Delivery remains fully operational.
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadPayments()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 bg-white border border-slate-300 text-slate-800 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      )}

      {/* Pending COD Collections Queue */}
      <div className="bg-white border border-slate-200 min-w-0">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Pending Cash on Delivery Reconciliation ({pendingCodOrders.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unpaid COD orders are excluded from Collected Revenue until verified here or in the Order Dossier.
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                <th className="py-2.5 px-4">Order</th>
                <th className="py-2.5 px-4">Client</th>
                <th className="py-2.5 px-4">Fulfillment</th>
                <th className="py-2.5 px-4 text-right">Amount Due</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {pendingCodOrders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    All active COD orders have been reconciled.
                  </td>
                </tr>
              ) : (
                pendingCodOrders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono-tabular">
                      <button
                        type="button"
                        onClick={() => onOpenOrder(ord.id)}
                        className="font-semibold text-slate-900 underline"
                      >
                        {ord.order_number}
                      </button>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="text-slate-900">{ord.customer_name}</div>
                      <div className="text-slate-500 font-mono-tabular">{ord.customer_phone}</div>
                    </td>
                    <td className="py-2.5 px-4 text-slate-700">{ord.status}</td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold">
                      ${ord.total_amount.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => setConfirmCod(ord)}
                        className="inline-flex items-center gap-1 min-h-[36px] px-3 bg-emerald-700 text-white hover:bg-emerald-800"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark Collected</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Transactions Log */}
      <div className="bg-white border border-slate-200 min-w-0">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Payment Transactions Ledger</h2>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Order #, customer, gateway ID..."
              className="min-h-[40px] px-3 py-1.5 border border-slate-300 text-xs w-56"
            />
            <select
              value={providerFilter}
              onChange={(e) => {
                setProviderFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-[40px] px-3 py-1.5 border border-slate-300 bg-white text-xs"
            >
              <option value="">All Providers</option>
              <option value="paymob">Paymob (Visa / Mastercard)</option>
              <option value="cod">Cash on Delivery</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-[40px] px-3 py-1.5 border border-slate-300 bg-white text-xs"
            >
              <option value="">All Statuses</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                <th className="py-2.5 px-4">Order</th>
                <th className="py-2.5 px-4">Customer</th>
                <th className="py-2.5 px-4">Provider / Card</th>
                <th className="py-2.5 px-4 text-right">Amount</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4">Verification</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {transactions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No payment transactions match the current filter.
                  </td>
                </tr>
              ) : (
                transactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono-tabular">
                      <button
                        type="button"
                        onClick={() => onOpenOrder(tx.order_id)}
                        className="font-semibold text-slate-900 underline"
                      >
                        {tx.order_number || `#${tx.order_id}`}
                      </button>
                      <div className="text-[11px] text-slate-400">{tx.created_at.slice(0, 16)}</div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="text-slate-900">{tx.customer_name || 'Client'}</div>
                      <div className="text-slate-500">{tx.customer_email || ''}</div>
                    </td>
                    <td className="py-2.5 px-4 uppercase">
                      <span className="font-medium text-slate-800">{tx.provider}</span>
                      {tx.card_brand && <span className="ml-1 text-slate-500">· {tx.card_brand}</span>}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-medium">
                      {tx.currency} {tx.amount.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-4">
                      <span className={`px-2 py-0.5 border text-[11px] uppercase ${txStatusClass(tx.status)}`}>
                        {tx.status}
                      </span>
                      {tx.error_message && (
                        <div className="text-[11px] text-red-700 mt-1 max-w-[200px] truncate" title={tx.error_message}>
                          {tx.error_message}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {tx.verified_via_webhook ? 'HMAC Verified' : 'Direct / Admin'}
                      {tx.provider_transaction_id && (
                        <div className="text-[11px] font-mono-tabular text-slate-400">#{tx.provider_transaction_id}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {tx.status === 'paid' && tx.order_payment_status === 'paid' && (
                        <button
                          type="button"
                          onClick={() => setConfirmRefund(tx)}
                          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 border border-red-300 text-red-700 hover:bg-red-50"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Refund</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[36px] px-3 border border-slate-300 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[36px] px-3 border border-slate-300 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Confirmation Dialogs */}
      {confirmCod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setConfirmCod(null)} />
          <div className="relative z-10 w-full max-w-md bg-white border border-slate-300 p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Confirm COD Collection</h3>
            <p className="text-xs text-slate-600">
              Mark <strong>{confirmCod.order_number}</strong> (${confirmCod.total_amount.toFixed(2)}) as cash
              collected? This will record the funds inside Collected Revenue.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmCod(null)}
                className="min-h-[40px] px-4 border border-slate-300 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => void handleCollectCod()}
                className="min-h-[40px] px-4 bg-emerald-700 text-white text-xs font-medium disabled:opacity-50"
              >
                {processing ? 'Saving...' : 'Confirm Collected'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmRefund && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setConfirmRefund(null)} />
          <div className="relative z-10 w-full max-w-md bg-white border border-slate-300 p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900">Confirm Payment Refund</h3>
            <p className="text-xs text-slate-600">
              Issue a full refund for order <strong>{confirmRefund.order_number}</strong> ({confirmRefund.currency}{' '}
              {confirmRefund.amount.toFixed(2)})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmRefund(null)}
                className="min-h-[40px] px-4 border border-slate-300 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => void handleRefund()}
                className="min-h-[40px] px-4 bg-red-700 text-white text-xs font-medium disabled:opacity-50"
              >
                {processing ? 'Processing...' : 'Confirm Refund'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminNotificationsPanel({ onOpenOrder }: { onOpenOrder: (orderId: number) => void }) {
  const { apiFetch, showToast } = useStore();
  const [notifications, setNotifications] = useState<OrderNotification[]>([]);
  const [channelConfig, setChannelConfig] = useState<ChannelConfigStatus | null>(null);
  const [channelFilter, setChannelFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [inspecting, setInspecting] = useState<OrderNotification | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: '30',
      });
      if (channelFilter) qs.set('channel', channelFilter);
      if (statusFilter) qs.set('deliveryStatus', statusFilter);
      if (search.trim()) qs.set('search', search.trim());

      const res = await apiFetch<{
        notifications: OrderNotification[];
        totalPages: number;
        channelConfig?: unknown;
      }>(`/api/admin/notifications?${qs.toString()}`, { useAdminAuth: true });

      setNotifications(Array.isArray(res.notifications) ? res.notifications : []);
      setTotalPages(Math.max(1, Number(res.totalPages) || 1));

      const rawConfig = (res.channelConfig ?? {}) as unknown as Record<string, unknown>;

      const normalizeChannel = (value: unknown) => {
        const channel =
          value !== null && typeof value === 'object'
            ? value as Record<string, unknown>
            : {};

        const missing = channel.missingEnv ?? channel.missingVars;

        return {
          configured: typeof value === 'boolean' ? value : Boolean(channel.configured),
          missingEnv: Array.isArray(missing) ? missing.map((item) => String(item)) : [],
        };
      };

      const rawSms = rawConfig.sms;
      const smsObject =
        rawSms !== null && typeof rawSms === 'object'
          ? rawSms as Record<string, unknown>
          : null;

      setChannelConfig({
        whatsapp: normalizeChannel(rawConfig.whatsapp),
        email: normalizeChannel(rawConfig.email),
        sms: {
          ...normalizeChannel(rawSms),
          provider: String(
            smsObject?.provider ?? (rawSms === true ? 'Configured' : 'Not configured')
          ),
        },
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load notifications.', 'error');
    }
  }, [apiFetch, channelFilter, page, search, showToast, statusFilter]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleRetry = async (id: number) => {
    try {
      await apiFetch(`/api/admin/notifications/retry/${id}`, {
        method: 'POST',
        useAdminAuth: true,
      });
      showToast('Retry recorded; delivery remains skipped until a provider is configured.', 'info');
      await loadNotifications();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Retry failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Real Provider Configuration Status Cards */}
      {channelConfig && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div
            className={`border p-4 space-y-1 ${
              channelConfig.whatsapp.configured ? 'bg-emerald-50/70 border-emerald-200' : 'bg-amber-50 border-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <MessageSquare className="w-4 h-4" />
              <span>WhatsApp Business Cloud API</span>
            </div>
            <div className="text-slate-700">
              {channelConfig.whatsapp.configured
                ? 'Active — Automatic WhatsApp status updates enabled.'
                : `Unconfigured — missing ${channelConfig.whatsapp.missingEnv.join(', ')}`}
            </div>
          </div>

          <div
            className={`border p-4 space-y-1 ${
              channelConfig.email.configured ? 'bg-emerald-50/70 border-emerald-200' : 'bg-amber-50 border-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Mail className="w-4 h-4" />
              <span>SMTP Email Notifications</span>
            </div>
            <div className="text-slate-700">
              {channelConfig.email.configured
                ? 'Active — Transactional luxury HTML emails enabled.'
                : `Unconfigured — missing ${channelConfig.email.missingEnv.join(', ')}`}
            </div>
          </div>

          <div
            className={`border p-4 space-y-1 ${
              channelConfig.sms.configured ? 'bg-emerald-50/70 border-emerald-200' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Smartphone className="w-4 h-4" />
              <span>SMS Gateway ({channelConfig.sms.provider})</span>
            </div>
            <div className="text-slate-700">
              {channelConfig.sms.configured
                ? 'Active — SMS alerts enabled.'
                : `Unconfigured — missing ${channelConfig.sms.missingEnv.join(', ')}`}
            </div>
          </div>
        </div>
      )}

      {/* Notification Delivery History */}
      <div className="bg-white border border-slate-200 min-w-0">
        <div className="px-4 sm:px-5 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">Order Notification Dispatch Logs</h2>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Order #, customer, recipient..."
              className="min-h-[40px] px-3 py-1.5 border border-slate-300 text-xs w-52"
            />
            <select
              value={channelFilter}
              onChange={(e) => {
                setChannelFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-[40px] px-3 py-1.5 border border-slate-300 bg-white text-xs"
            >
              <option value="">All Channels</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="email">Email</option>
              <option value="sms">SMS</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-[40px] px-3 py-1.5 border border-slate-300 bg-white text-xs"
            >
              <option value="">All Delivery Statuses</option>
              <option value="sent">Sent</option>
              <option value="delivered">Delivered</option>
              <option value="read">Read</option>
              <option value="failed">Failed</option>
              <option value="skipped_unconfigured">Skipped (Unconfigured)</option>
              <option value="skipped_no_consent">Skipped (No Consent)</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                <th className="py-2.5 px-4">Order</th>
                <th className="py-2.5 px-4">Channel</th>
                <th className="py-2.5 px-4">Recipient</th>
                <th className="py-2.5 px-4">Trigger</th>
                <th className="py-2.5 px-4">Delivery Status</th>
                <th className="py-2.5 px-4">Details</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {notifications.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    No notification logs recorded yet.
                  </td>
                </tr>
              ) : (
                notifications.map((n) => (
                  <tr key={n.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono-tabular">
                      <button
                        type="button"
                        onClick={() => onOpenOrder(n.order_id)}
                        className="font-semibold text-slate-900 underline"
                      >
                        {n.order_number || `#${n.order_id}`}
                      </button>
                      <div className="text-[11px] text-slate-400">{String(n.created_at ?? '').slice(0, 16) || '—'}</div>
                    </td>
                    <td className="py-2.5 px-4 uppercase font-medium text-slate-800">{n.channel}</td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-700">{n.recipient || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-700">{n.status_trigger}</td>
                    <td className="py-2.5 px-4">
                      <span className={`px-2 py-0.5 border text-[11px] ${notifStatusClass(n.delivery_status)}`}>
                        {n.delivery_status}
                      </span>
                      <span className="ml-1.5 text-slate-400 font-mono-tabular">x{n.attempt_count}</span>
                    </td>
                    <td className="py-2.5 px-4 max-w-[240px]">
                      <div className="truncate text-slate-600" title={n.error_details || n.message_body}>
                        {n.error_details || n.message_body}
                      </div>
                    </td>
                    <td className="py-2.5 px-4 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => setInspecting(n)}
                        className="min-h-[34px] px-2 text-slate-700 underline"
                      >
                        View
                      </button>
                      {(n.delivery_status === 'failed' || n.delivery_status === 'skipped_unconfigured') && (
                        <button
                          type="button"
                          onClick={() => void handleRetry(n.id)}
                          className="inline-flex items-center gap-1 min-h-[34px] px-2.5 border border-slate-300 text-slate-800 hover:bg-slate-100"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs">
            <span className="text-slate-500">
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[36px] px-3 border border-slate-300 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="min-h-[36px] px-3 border border-slate-300 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {inspecting && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60" onClick={() => setInspecting(null)} />
          <div className="relative z-10 w-full max-w-lg bg-white border border-slate-300 p-6 space-y-4 text-xs">
            <div className="flex justify-between items-center border-b border-slate-200 pb-3">
              <h3 className="text-sm font-semibold text-slate-900">
                {inspecting.channel.toUpperCase()} Notification · {inspecting.order_number}
              </h3>
              <button type="button" onClick={() => setInspecting(null)} className="underline text-slate-500">
                Close
              </button>
            </div>
            <div className="space-y-1 text-slate-600">
              <div>
                <strong>Recipient:</strong> {inspecting.recipient}
              </div>
              <div>
                <strong>Status Trigger:</strong> {inspecting.status_trigger} ({inspecting.delivery_status})
              </div>
              {inspecting.error_details && (
                <div className="text-amber-800">
                  <strong>Provider Notice:</strong> {inspecting.error_details}
                </div>
              )}
            </div>
            <pre className="whitespace-pre-wrap bg-slate-50 border border-slate-200 p-3 font-sans text-slate-800">
              {inspecting.message_body}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminFinancialReportsPanel() {
  const { apiFetch, showToast } = useStore();
  const [range, setRange] = useState<'today' | '7d' | '30d' | 'all' | 'custom'>('30d');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [report, setReport] = useState<Partial<FinancialReport> | null>(null);
  const [loading, setLoading] = useState(false);

  const formatReportMoney = (value: unknown): string => {
    if (value === null || value === undefined || value === '') return '—';
    const amount = Number(value);
    return Number.isFinite(amount) ? `$${amount.toFixed(2)}` : '—';
  };

  const formatReportCount = (value: unknown): string => {
    if (value === null || value === undefined || value === '') return '—';
    const amount = Number(value);
    return Number.isFinite(amount) ? String(amount) : '—';
  };

  const bestSellingProducts = Array.isArray(report?.bestSellingProducts)
    ? report.bestSellingProducts
    : null;

  const lowStockProducts = Array.isArray(report?.lowStockProducts)
    ? report.lowStockProducts
    : null;

  const loadReport = useCallback(async () => {
    if (range === 'custom' && (!startDate || !endDate)) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ range });
      if (range === 'custom') {
        qs.set('startDate', startDate);
        qs.set('endDate', endDate);
      }
      const res = await apiFetch<{ report?: Partial<FinancialReport> | null }>(
        `/api/admin/reports/financial?${qs.toString()}`,
        { useAdminAuth: true }
      );

      setReport(
        res.report !== null && typeof res.report === 'object'
          ? res.report
          : {}
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to generate financial report.', 'error');
    } finally {
      setLoading(false);
    }
  }, [apiFetch, endDate, range, showToast, startDate]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  return (
    <div className="space-y-6">
      {/* Range Selector */}
      <div className="bg-white border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'today', label: 'Today' },
              { id: '7d', label: 'Last 7 Days' },
              { id: '30d', label: 'Last 30 Days' },
              { id: 'all', label: 'All Time' },
              { id: 'custom', label: 'Custom Dates' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`min-h-[38px] px-3.5 py-1.5 border font-medium ${
                range === opt.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {range === 'custom' && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="min-h-[38px] px-2.5 border border-slate-300 text-xs"
            />
            <span className="text-slate-400">to</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="min-h-[38px] px-2.5 border border-slate-300 text-xs"
            />
            <button
              type="button"
              onClick={() => void loadReport()}
              className="min-h-[38px] px-4 bg-slate-900 text-white font-medium"
            >
              Run
            </button>
          </div>
        )}
      </div>

      {loading && !report ? (
        <div className="py-12 text-center text-xs text-slate-500">Calculating ledger metrics...</div>
      ) : report ? (
        <>
          {/* Revenue Accountability Highlight */}
          <div className="bg-[#0F172A] text-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-xs uppercase tracking-[0.2em] text-amber-400">Net Collected Revenue</div>
              <div className="text-3xl font-semibold font-mono-tabular">
                {formatReportMoney(report.collectedRevenue)}
              </div>
              <p className="text-xs text-slate-300">
                Strictly counts verified Paymob card settlements + explicitly collected COD orders, excluding unpaid,
                cancelled, returned, and refunded transactions.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs border-t md:border-t-0 md:border-l border-slate-700 pt-3 md:pt-0 md:pl-6 shrink-0">
              <div>
                <div className="text-slate-400">Online Paid</div>
                <div className="font-mono-tabular text-base font-semibold text-emerald-400">
                  {formatReportMoney(report.onlinePaidAmount)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">COD Collected</div>
                <div className="font-mono-tabular text-base font-semibold text-emerald-400">
                  {formatReportMoney(report.codCollectedAmount)}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Refunded</div>
                <div className="font-mono-tabular text-base font-semibold text-red-300">
                  {formatReportMoney(report.refundedAmount)}
                </div>
              </div>
            </div>
          </div>

          {/* KPI Matrix */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 text-xs">
            {[
              { label: 'Total Orders', value: formatReportCount(report.totalOrders) },
              { label: 'Confirmed / Active', value: formatReportCount(report.confirmedOrders) },
              { label: 'Delivered Orders', value: formatReportCount(report.deliveredOrders) },
              { label: 'Cancelled / Returned', value: `${formatReportCount(report.cancelledOrders)} / ${formatReportCount(report.returnedOrders)}` },
              { label: 'Pending COD Collection', value: formatReportMoney(report.pendingCodAmount), warn: Number(report.pendingCodAmount ?? 0) > 0 },
              { label: 'Pending Online Checkout', value: formatReportMoney(report.pendingOnlineAmount) },
              { label: 'Visa Card Volume', value: formatReportMoney(report.visaRevenue) },
              { label: 'Mastercard Volume', value: formatReportMoney(report.mastercardRevenue) },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-slate-200 p-4 space-y-1">
                <div className="text-slate-500">{item.label}</div>
                <div
                  className={`text-lg font-semibold font-mono-tabular ${
                    item.warn ? 'text-amber-700' : 'text-slate-900'
                  }`}
                >
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          {Number(report.failedTransactionsCount ?? 0) > 0 && (
            <div className="bg-red-50 border border-red-200 p-4 flex items-center gap-2 text-xs text-red-800">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong>{formatReportCount(report.failedTransactionsCount)}</strong> failed card transaction(s) recorded in this window.
                Inspect the Payments ledger for declined gateway reasons.
              </span>
            </div>
          )}

          {/* Best Sellers & Low Stock */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200">
              <div className="px-4 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
                Best-Selling Fragrances
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                      <th className="py-2.5 px-4">Product</th>
                      <th className="py-2.5 px-4 text-right">Units</th>
                      <th className="py-2.5 px-4 text-right">Order Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                                        {bestSellingProducts === null ? (
                      <tr>
                        <td colSpan={3} className="py-8 text-center text-slate-500">
                          This list is not provided by the current report endpoint.
                        </td>
                      </tr>
                    ) : bestSellingProducts.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-8 text-center text-slate-500">
                          No qualifying product sales in this period.
                        </td>
                      </tr>
                    ) : (
                      bestSellingProducts.map((item, idx) => (
                        <tr key={`${item.product_name}-${idx}`}>
                          <td className="py-2.5 px-4 font-medium text-slate-900">{item.product_name}</td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular">{item.units_sold}</td>
                          <td className="py-2.5 px-4 text-right font-mono-tabular">
                            ${Number(item.gross_sales).toFixed(2)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-slate-200">
              <div className="px-4 py-3.5 border-b border-slate-200 text-sm font-semibold text-slate-900">
                Low-Stock Attention List ({lowStockProducts === null ? '—' : lowStockProducts.length})
              </div>
              <div className="divide-y divide-slate-200 text-xs max-h-80 overflow-y-auto">
                                {lowStockProducts === null ? (
                  <div className="p-8 text-center text-slate-500">
                    This list is not provided by the current report endpoint.
                  </div>
                ) : lowStockProducts.length === 0 ? (
                  <div className="p-8 text-center text-slate-500">All SKUs meet inventory threshold.</div>
                ) : (
                  lowStockProducts.map((item) => (
                    <div key={item.size_id} className="px-4 py-3 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-slate-900">
                          {item.product_name} ({item.size_ml} ml)
                        </div>
                        <div className="text-slate-500 font-mono-tabular">{item.sku}</div>
                      </div>
                      <span
                        className={`font-mono-tabular font-semibold ${
                          item.stock_quantity === 0 ? 'text-red-700' : 'text-amber-700'
                        }`}
                      >
                        {item.stock_quantity} left
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
