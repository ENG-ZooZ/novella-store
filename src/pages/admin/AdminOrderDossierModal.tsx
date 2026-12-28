import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowDownRight,
  Check,
  CheckCircle2,
  Clock3,
  FileCheck2,
  FileText,
  Hash,
  LockKeyhole,
  MapPin,
  Package,
  ShieldCheck,
  ShoppingBag,
  Truck,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type {
  Order,
  OrderAuditLog,
  OrderStatus,
} from '../../types';

const ALL_ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
];

const ORDER_STEPS: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

const FINAL_STATUSES = ['cancelled', 'returned'];

const formatEGP = (value: unknown): string =>
  `EGP ${Number(value ?? 0).toLocaleString('en-EG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const formatDate = (value?: string | null): string => {
  if (!value) return '—';

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
};

const statusStyle = (status: string): string => {
  switch (status) {
    case 'Delivered':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'Cancelled':
    case 'Returned':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'Shipped':
    case 'Out for Delivery':
      return 'border-sky-200 bg-sky-50 text-sky-700';
    case 'Processing':
      return 'border-violet-200 bg-violet-50 text-violet-700';
    case 'Confirmed':
      return 'border-blue-200 bg-blue-50 text-blue-700';
    default:
      return 'border-amber-200 bg-amber-50 text-amber-700';
  }
};

const SectionHeading = ({
  eyebrow,
  title,
  description,
  icon: Icon,
  action,
}: {
  eyebrow: string;
  title: string;
  description?: string;
  icon: React.ElementType;
  action?: React.ReactNode;
}) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <div className="flex min-w-0 items-center gap-3">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#211D19] text-[#C6A15B] shadow-sm sm:h-10 sm:w-10">
        <Icon className="h-[17px] w-[17px]" />
      </div>

      <div className="min-w-0">
        <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#A17D3F] sm:text-[9px]">
          {eyebrow}
        </p>

        <h3 className="mt-0.5 text-sm font-bold text-[#211D19] sm:text-base">
          {title}
        </h3>

        {description && (
          <p className="mt-1 text-[10px] leading-relaxed text-stone-500 sm:text-[11px]">
            {description}
          </p>
        )}
      </div>
    </div>

    {action}
  </div>
);

const InfoCard = ({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  detail?: React.ReactNode;
  icon: React.ElementType;
}) => (
  <div className="group min-w-0 rounded-xl border border-[#EAE4DA] bg-white p-3 transition duration-200 hover:border-[#C6A15B]/60 hover:shadow-md sm:p-4">
    <div className="flex items-center justify-between gap-2">
      <span className="text-[8px] font-bold uppercase tracking-[0.12em] text-stone-500 sm:text-[9px] sm:tracking-[0.15em]">
        {label}
      </span>

      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F7F3EB] text-[#A17D3F] transition group-hover:bg-[#211D19] group-hover:text-[#C6A15B] sm:h-8 sm:w-8">
        <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
      </div>
    </div>

    <div className="mt-2 break-words text-base font-bold text-[#211D19] sm:mt-3 sm:text-xl">
      {value}
    </div>

    {detail && (
      <div className="mt-1 break-words text-[9px] leading-relaxed text-stone-500 sm:text-[10px]">
        {detail}
      </div>
    )}
  </div>
);

const DetailItem = ({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: React.ReactNode;
  icon?: React.ElementType;
}) => (
  <div className="min-w-0">
    <p className="text-[8px] font-bold uppercase tracking-[0.12em] text-stone-400 sm:text-[9px] sm:tracking-[0.13em]">
      {label}
    </p>

    <div className="mt-1.5 flex min-w-0 items-start gap-2 text-[11px] font-medium text-[#211D19] sm:text-xs">
      {Icon && (
        <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#B28C4B]" />
      )}

      <span className="min-w-0 break-words">{value || 'Not provided'}</span>
    </div>
  </div>
);

interface Props {
  orderId: number;
  initialOrder?: Order | null;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export function AdminOrderDossierModal({
  orderId,
  initialOrder,
  onClose,
  onUpdated,
}: Props) {
  const { apiFetch, showToast } = useStore();

  const [order, setOrder] = useState<Order | null>(initialOrder ?? null);
  const [auditLogs, setAuditLogs] = useState<OrderAuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  const [targetStatus, setTargetStatus] = useState<OrderStatus>(
    initialOrder?.status ?? 'Pending',
  );

  const [statusNote, setStatusNote] = useState('');

  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [confirmMode, setConfirmMode] = useState<
    null | { type: 'status'; title: string; body: string }
  >(null);

  const isFinalOrderStatus = FINAL_STATUSES.includes(
    String(order?.status ?? '').trim().toLowerCase(),
  );


  const fetchDossier = useCallback(async () => {
    setLoading(true);

    try {
      const res = await apiFetch<{
        order: Order;
        auditLogs: OrderAuditLog[];
      }>(`/api/admin/orders/${orderId}`, {
        useAdminAuth: true,
      });

      setOrder(res.order);
      setTargetStatus(res.order.status);
      setAuditLogs(res.auditLogs ?? []);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to load order details.',
        'error',
      );
    } finally {
      setLoading(false);
    }
  }, [apiFetch, orderId, showToast]);

  useEffect(() => {
    void fetchDossier();
  }, [fetchDossier]);

  const executeStatusUpdate = async () => {
    if (!order) return;

    if (
      FINAL_STATUSES.includes(
        String(order.status ?? '').trim().toLowerCase(),
      )
    ) {
      showToast(
        'This order is already Cancelled or Returned and cannot be modified.',
        'error',
      );
      setTargetStatus(order.status);
      setConfirmMode(null);
      return;
    }

    if (targetStatus === order.status) return;

    setUpdatingStatus(true);

    try {
      await apiFetch(`/api/admin/orders/${order.id}/status`, {
        method: 'PATCH',
        useAdminAuth: true,
        body: JSON.stringify({
          status: targetStatus,
          note: statusNote.trim() || undefined,
        }),
      });

      showToast(`Order status updated to ${targetStatus}.`);

      setStatusNote('');
      setConfirmMode(null);

      await Promise.all([fetchDossier(), onUpdated()]);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Status update failed.',
        'error',
      );
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleStatusSubmit = () => {
    if (!order) return;

    if (
      FINAL_STATUSES.includes(
        String(order.status ?? '').trim().toLowerCase(),
      )
    ) {
      showToast(
        'This order is already Cancelled or Returned and cannot be modified.',
        'error',
      );
      setTargetStatus(order.status);
      return;
    }

    if (targetStatus === order.status) return;

    if (targetStatus === 'Cancelled' || targetStatus === 'Returned') {
      setConfirmMode({
        type: 'status',
        title: `Confirm ${targetStatus} Order`,
        body: `Are you sure you want to move ${order.order_number} to ${targetStatus}? Stock quantities will be restored according to the order processing rules.`,
      });

      return;
    }

    void executeStatusUpdate();
  };


  const orderTotal = Number(order?.total_amount ?? 0);
  const subtotal = Number(order?.subtotal ?? 0);
  const shipping = Number(order?.shipping_fee ?? 0);
  const discount = Number(order?.discount_amount ?? 0);
  const itemCount = order?.items?.length ?? 0;

  const currentStep = order ? ORDER_STEPS.indexOf(order.status) : -1;

  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-[#100E0C]/80 p-0 backdrop-blur-sm sm:items-center sm:p-4 md:p-5">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="Close order details"
        className="fixed inset-0 hidden sm:block"
        onClick={onClose}
      />

      {/* Main Dossier */}
      <div className="relative z-10 flex h-[100dvh] w-full max-w-6xl flex-col overflow-hidden border-0 border-[#C6A15B]/30 bg-[#F7F5F0] shadow-[0_25px_90px_rgba(0,0,0,0.35)] sm:h-auto sm:max-h-[94dvh] sm:rounded-2xl sm:border">
        {/* Mobile / Desktop Header */}
        <header className="relative z-20 shrink-0 overflow-hidden bg-[#211D19] px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))] text-white sm:px-7 sm:py-4">
          <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border border-[#C6A15B]/10" />
          <div className="pointer-events-none absolute -right-5 -top-14 h-48 w-48 rounded-full border border-[#C6A15B]/10" />
          <div className="absolute left-0 top-0 h-[2px] w-full bg-gradient-to-r from-transparent via-[#C6A15B] to-transparent" />

          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[8px] font-bold uppercase tracking-[0.22em] text-[#C6A15B]">
                <span className="h-px w-5 bg-[#C6A15B] sm:w-7" />
                NOVELLA / Management
              </div>

              <h2 className="mt-1 text-base font-light tracking-wide sm:mt-1.5 sm:text-xl">
                Dossier <span className="font-bold">& Invoice</span>
              </h2>

              <p className="mt-0.5 hidden text-[10px] text-white/50 sm:block">
                Order documentation and operational record.
              </p>

              <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5 sm:mt-2.5 sm:gap-2">
                <span className="inline-flex max-w-full items-center gap-1.5 rounded-md border border-[#C6A15B]/35 bg-[#C6A15B]/10 px-2 py-1.5 font-mono text-[9px] tracking-wide text-[#E8D5A9] sm:rounded-lg sm:px-3 sm:py-2 sm:text-xs">
                  <Hash className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" />
                  <span className="truncate">
                    {order?.order_number || `#${orderId}`}
                  </span>
                </span>

                {order && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-1.5 text-[8px] font-bold uppercase tracking-wider sm:rounded-lg sm:px-3 sm:py-2 sm:text-[9px] ${statusStyle(order.status)}`}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {order.status}
                  </span>
                )}
              </div>

              {order && (
                <p className="mt-1 text-[8px] text-white/45 sm:mt-1.5 sm:text-[9px]">
                  Created {formatDate(order.created_at)}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close order dossier"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white/80 transition hover:border-red-400/50 hover:bg-red-500/10 hover:text-red-300 active:scale-95 sm:h-8 sm:w-8 sm:rounded-lg"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="min-h-0 flex-1 overscroll-contain overflow-y-auto">
          {loading && !order ? (
            <div className="flex min-h-[350px] flex-col items-center justify-center px-5">
              <Activity className="mb-4 h-7 w-7 animate-pulse text-[#B28C4B]" />

              <p className="text-xs font-semibold text-stone-600">
                Loading order dossier...
              </p>

              <p className="mt-1 text-[10px] text-stone-400">
                Retrieving order details
              </p>
            </div>
          ) : order ? (
            <div className="space-y-6 p-3.5 sm:space-y-7 sm:p-7">
              {/* Summary */}
              <section>
                <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-[#A17D3F] sm:text-[9px] sm:tracking-[0.23em]">
                      Order Overview
                    </p>

                    <h3 className="mt-1 text-sm font-bold text-[#211D19] sm:text-base">
                      Performance Summary
                    </h3>
                  </div>

                  <span className="text-[9px] text-stone-400 sm:text-[10px]">
                    Record ID: #{order.id}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                  <InfoCard
                    label="Order Total"
                    value={formatEGP(orderTotal)}
                    detail="Total payable amount"
                    icon={Wallet}
                  />


                  <InfoCard
                    label="Items"
                    value={itemCount}
                    detail="Product line items"
                    icon={ShoppingBag}
                  />

                  <InfoCard
                    label="Fulfillment"
                    value={
                      <span className="text-sm sm:text-base">
                        {order.status}
                      </span>
                    }
                    detail="Current order stage"
                    icon={Truck}
                  />
                </div>
              </section>

              {/* Progress */}
              <section className="rounded-xl border border-[#EAE4DA] bg-white p-3.5 shadow-sm sm:p-5">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#A17D3F] sm:text-[9px] sm:tracking-[0.2em]">
                      Fulfillment Journey
                    </p>

                    <h3 className="mt-1 text-sm font-bold text-[#211D19]">
                      Order Progress
                    </h3>
                  </div>

                  <span
                    className={`rounded-lg border px-2.5 py-1.5 text-[8px] font-bold uppercase tracking-wider sm:px-3 sm:text-[9px] ${statusStyle(order.status)}`}
                  >
                    {order.status}
                  </span>
                </div>

                {isFinalOrderStatus ? (
                  <div className="flex items-center gap-3 rounded-xl border border-red-100 bg-red-50 p-3 sm:p-4">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 sm:h-10 sm:w-10">
                      <AlertCircle className="h-5 w-5" />
                    </div>

                    <div className="min-w-0">
                      <p className="text-xs font-bold text-red-800">
                        Order {order.status}
                      </p>

                      <p className="mt-1 text-[10px] leading-relaxed text-red-600">
                        This order is no longer in the active fulfillment flow.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-y-5 sm:grid-cols-6">
                    {ORDER_STEPS.map((step, index) => {
                      const completed = currentStep >= index;
                      const active = currentStep === index;

                      return (
                        <div
                          key={step}
                          className="relative flex flex-col items-center text-center"
                        >
                          {index !== 0 && (
                            <div
                              className={`absolute right-1/2 top-4 h-[2px] w-full ${
                                currentStep >= index
                                  ? 'bg-[#B28C4B]'
                                  : 'bg-[#EAE4DA]'
                              }`}
                            />
                          )}

                          <div
                            className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-full border text-[10px] font-bold transition sm:h-9 sm:w-9 ${
                              completed
                                ? 'border-[#B28C4B] bg-[#211D19] text-[#E8D5A9]'
                                : 'border-[#EAE4DA] bg-[#FAF8F4] text-stone-400'
                            } ${active ? 'ring-4 ring-[#C6A15B]/15' : ''}`}
                          >
                            {completed ? (
                              <Check className="h-4 w-4" />
                            ) : (
                              index + 1
                            )}
                          </div>

                          <span
                            className={`mt-2 max-w-[85px] text-[8px] leading-tight sm:max-w-[90px] sm:text-[9px] ${
                              completed
                                ? 'font-bold text-[#211D19]'
                                : 'text-stone-400'
                            }`}
                          >
                            {step}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Customer */}
              <section>
                <SectionHeading
                  eyebrow="Customer Record"
                  title="Customer & Delivery"
                  description="Customer contact details and delivery destination."
                  icon={UserRound}
                />

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="rounded-xl border border-[#EAE4DA] bg-white p-3.5 shadow-sm sm:p-5">
                    <div className="mb-4 flex items-center gap-2 border-b border-[#F0ECE5] pb-3">
                      <UserRound className="h-4 w-4 text-[#B28C4B]" />
                      <span className="text-[8px] font-bold uppercase tracking-[0.15em] text-[#211D19] sm:text-[9px] sm:tracking-[0.17em]">
                        Customer Details
                      </span>
                    </div>

                    <div className="grid gap-4">
                      <DetailItem
                        label="Full Name"
                        value={order.customer_name}
                        icon={UserRound}
                      />
                      <DetailItem
                        label="Email Address"
                        value={order.customer_email}
                      />
                      <DetailItem
                        label="Phone Number"
                        value={order.customer_phone}
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#EAE4DA] bg-white p-3.5 shadow-sm sm:p-5">
                    <div className="mb-4 flex items-center gap-2 border-b border-[#F0ECE5] pb-3">
                      <MapPin className="h-4 w-4 text-[#B28C4B]" />
                      <span className="text-[8px] font-bold uppercase tracking-[0.15em] text-[#211D19] sm:text-[9px] sm:tracking-[0.17em]">
                        Delivery Destination
                      </span>
                    </div>

                    <div className="grid gap-4">
                      <DetailItem
                        label="Shipping Address"
                        value={order.shipping_address}
                        icon={MapPin}
                      />
                      <DetailItem label="City" value={order.city} />

                      {order.notes && (
                        <div className="rounded-lg border-l-2 border-[#C6A15B] bg-[#FAF8F4] px-3 py-2">
                          <p className="text-[8px] font-bold uppercase tracking-wider text-stone-400 sm:text-[9px]">
                            Customer Note
                          </p>
                          <p className="mt-1 break-words text-[11px] leading-relaxed text-stone-700 sm:text-xs">
                            {order.notes}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </section>



              {/* Invoice */}
              <section className="space-y-4">
                <SectionHeading
                  eyebrow="Dossier & Invoice"
                  title="Order Invoice"
                  description="Complete itemized invoice and financial breakdown."
                  icon={FileCheck2}
                  action={
                    <span className="rounded-lg border border-[#EAE4DA] bg-white px-3 py-2 text-[9px] font-semibold text-stone-500 sm:text-[10px]">
                      {itemCount} Item(s)
                    </span>
                  }
                />

                <div className="relative overflow-hidden rounded-xl border border-[#DCD2C1] bg-white shadow-sm">
                  <div className="pointer-events-none absolute right-0 top-0 h-full w-1/3 bg-gradient-to-l from-[#C6A15B]/[0.07] to-transparent" />

                  <div className="relative flex flex-col justify-between gap-4 border-b border-[#EAE4DA] p-4 sm:flex-row sm:items-start sm:gap-5 sm:p-7">
                    <div>
                      <div className="flex items-center gap-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#211D19] text-[#C6A15B] sm:h-10 sm:w-10">
                          <FileText className="h-5 w-5" />
                        </div>

                        <div>
                          <p className="text-sm font-bold tracking-[0.2em] text-[#211D19]">
                            NOVELLA
                          </p>
                          <p className="text-[8px] font-semibold uppercase tracking-[0.2em] text-[#A17D3F]">
                            The Art of Fragrance
                          </p>
                        </div>
                      </div>

                      <h3 className="mt-4 text-lg font-bold text-[#211D19] sm:mt-6 sm:text-xl">
                        Order Invoice
                      </h3>
                      <p className="mt-1 text-[9px] text-stone-500 sm:text-[10px]">
                        Official administrative order record
                      </p>
                    </div>

                    <div className="min-w-0 sm:min-w-[180px] sm:text-right">
                      <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#A17D3F] sm:text-[9px]">
                        Invoice Reference
                      </p>

                      <p className="mt-1 break-all font-mono text-xs font-bold text-[#211D19] sm:mt-2 sm:text-sm">
                        {order.order_number || `#${order.id}`}
                      </p>

                      <p className="mt-1 text-[9px] text-stone-500 sm:mt-2 sm:text-[10px]">
                        {formatDate(order.created_at)}
                      </p>

                      <span
                        className={`mt-2 inline-flex rounded-lg border px-3 py-1.5 text-[8px] font-bold uppercase tracking-wider sm:mt-3 sm:text-[9px] ${statusStyle(order.status)}`}
                      >
                        {order.status}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 border-b border-[#EAE4DA] bg-[#FAF8F4] p-4 sm:grid-cols-2 sm:p-6">
                    <div className="min-w-0">
                      <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-[#A17D3F] sm:text-[9px]">
                        Billed To
                      </p>
                      <p className="mt-2 break-words text-xs font-bold text-[#211D19] sm:text-sm">
                        {order.customer_name || 'Customer'}
                      </p>
                      <p className="mt-1 break-all text-[9px] text-stone-500 sm:text-[10px]">
                        {order.customer_email || 'No email provided'}
                      </p>
                      <p className="mt-1 text-[9px] text-stone-500 sm:text-[10px]">
                        {order.customer_phone || 'No phone provided'}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-[#A17D3F] sm:text-[9px]">
                        Delivery To
                      </p>
                      <p className="mt-2 break-words text-[11px] font-semibold leading-relaxed text-[#211D19] sm:text-xs">
                        {order.shipping_address || 'No address provided'}
                      </p>
                      <p className="mt-1 text-[9px] text-stone-500 sm:text-[10px]">
                        {order.city || 'City not provided'}
                      </p>
                    </div>
                  </div>

                  {/* Responsive Invoice Table */}
                  <div className="overflow-x-auto overscroll-x-contain">
                    <table className="w-full min-w-[560px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#EAE4DA] bg-[#F3EFE7] text-[8px] uppercase tracking-[0.12em] text-stone-500 sm:text-[9px] sm:tracking-[0.14em]">
                          <th className="px-4 py-3 font-bold sm:px-5 sm:py-4">
                            Description
                          </th>
                          <th className="px-3 py-3 font-bold sm:px-4 sm:py-4">
                            Size
                          </th>
                          <th className="px-3 py-3 text-right font-bold sm:px-4 sm:py-4">
                            Qty
                          </th>
                          <th className="px-3 py-3 text-right font-bold sm:px-4 sm:py-4">
                            Unit Price
                          </th>
                          <th className="px-4 py-3 text-right font-bold sm:px-5 sm:py-4">
                            Total
                          </th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-[#F0ECE5]">
                        {(order.items ?? []).map((item) => (
                          <tr
                            key={item.id}
                            className="transition hover:bg-[#FCFAF6]"
                          >
                            <td className="px-4 py-3 sm:px-5 sm:py-4">
                              <div className="flex items-center gap-2.5">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F0E8] text-[#A17D3F] sm:h-9 sm:w-9">
                                  <Package className="h-4 w-4" />
                                </div>
                                <div className="min-w-0">
                                  <p className="max-w-[190px] break-words text-[10px] font-bold text-[#211D19] sm:text-xs">
                                    {item.product_name}
                                  </p>
                                  <p className="mt-1 text-[8px] text-stone-400 sm:text-[9px]">
                                    NOVELLA Fragrance
                                  </p>
                                </div>
                              </div>
                            </td>

                            <td className="whitespace-nowrap px-3 py-3 font-mono text-[10px] text-stone-600 sm:px-4 sm:py-4 sm:text-xs">
                              {item.size_ml} ml
                            </td>

                            <td className="px-3 py-3 text-right font-mono text-[10px] text-stone-600 sm:px-4 sm:py-4 sm:text-xs">
                              {item.quantity}
                            </td>

                            <td className="whitespace-nowrap px-3 py-3 text-right font-mono text-[10px] text-stone-600 sm:px-4 sm:py-4 sm:text-xs">
                              {formatEGP(item.unit_price)}
                            </td>

                            <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-[10px] font-bold text-[#211D19] sm:px-5 sm:py-4 sm:text-xs">
                              {formatEGP(item.line_total)}
                            </td>
                          </tr>
                        ))}

                        {itemCount === 0 && (
                          <tr>
                            <td
                              colSpan={5}
                              className="px-5 py-10 text-center text-xs text-stone-400"
                            >
                              No order items found.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Financial Summary */}
                  <div className="grid grid-cols-1 gap-5 border-t border-[#EAE4DA] bg-[#FCFBF8] p-4 sm:grid-cols-[1fr_320px] sm:p-6">
                    <div className="flex flex-col justify-between">
                      <div>
                        <p className="text-[8px] font-bold uppercase tracking-[0.16em] text-[#A17D3F] sm:text-[9px]">
                          Order Notes
                        </p>

                        <p className="mt-2 max-w-md text-[9px] leading-relaxed text-stone-500 sm:text-[10px]">
                          Thank you for choosing NOVELLA. This invoice reflects
                          the order information recorded by the store.
                        </p>

                        {order.notes && (
                          <div className="mt-3 rounded-lg border border-[#EAE4DA] bg-white p-3">
                            <p className="text-[8px] font-bold uppercase tracking-wider text-stone-400 sm:text-[9px]">
                              Customer Note
                            </p>
                            <p className="mt-1 break-words text-[9px] text-stone-600 sm:text-[10px]">
                              {order.notes}
                            </p>
                          </div>
                        )}
                      </div>

                      <div className="mt-5 flex items-center gap-2 text-[8px] font-semibold uppercase tracking-wider text-stone-400 sm:text-[9px]">
                        <ShieldCheck className="h-3.5 w-3.5 text-[#B28C4B]" />
                        NOVELLA Official Order Record
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#EAE4DA] bg-white p-4 sm:p-5">
                      <p className="mb-4 text-[8px] font-bold uppercase tracking-[0.18em] text-[#A17D3F] sm:text-[9px]">
                        Financial Summary
                      </p>

                      <div className="space-y-3 text-[11px] sm:text-xs">
                        <div className="flex items-center justify-between gap-3 text-stone-600">
                          <span>Subtotal</span>
                          <span className="whitespace-nowrap font-mono font-medium text-[#211D19]">
                            {formatEGP(subtotal)}
                          </span>
                        </div>

                        {discount > 0 && (
                          <div className="flex items-center justify-between gap-3 text-emerald-700">
                            <span className="flex min-w-0 items-center gap-1.5">
                              <ArrowDownRight className="h-3.5 w-3.5 shrink-0" />
                              <span className="break-words">
                                Discount
                                {order.coupon_code
                                  ? ` (${order.coupon_code})`
                                  : ''}
                              </span>
                            </span>
                            <span className="whitespace-nowrap font-mono font-semibold">
                              -{formatEGP(discount)}
                            </span>
                          </div>
                        )}

                        <div className="flex items-center justify-between gap-3 text-stone-600">
                          <span className="flex items-center gap-1.5">
                            <Truck className="h-3.5 w-3.5 text-[#B28C4B]" />
                            Shipping
                          </span>
                          <span className="whitespace-nowrap font-mono font-medium text-[#211D19]">
                            {formatEGP(shipping)}
                          </span>
                        </div>

                        <div className="border-t border-dashed border-[#DED6C9] pt-4">
                          <div className="flex items-end justify-between gap-3">
                            <div>
                              <p className="text-[8px] font-bold uppercase tracking-[0.15em] text-[#A17D3F] sm:text-[9px]">
                                Grand Total
                              </p>
                              <p className="mt-1 text-[8px] text-stone-400 sm:text-[9px]">
                                Total order amount
                              </p>
                            </div>
                            <span className="whitespace-nowrap text-base font-bold text-[#211D19] sm:text-lg">
                              {formatEGP(orderTotal)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between border-t border-[#F0ECE5] pt-3">
                          <span className="text-[8px] font-bold uppercase tracking-wider text-stone-400 sm:text-[9px]">
                            Currency
                          </span>
                          <span className="rounded-md bg-[#F5F0E8] px-2 py-1 text-[8px] font-bold text-[#211D19] sm:text-[9px]">
                            EGP · Egyptian Pound
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Admin Operations */}
              <section className="border-t border-[#DED6C9] pt-5 sm:pt-6">
                <SectionHeading
                  eyebrow="Order Management"
                  title="Administrative Controls"
                  description="Manage the order fulfillment process and update its current stage."
                  icon={ShieldCheck}
                />

                <div className="grid grid-cols-1 gap-3 sm:gap-4">
                  {/* Fulfillment Management */}
                  <div className="overflow-hidden rounded-xl border border-[#EAE4DA] bg-white shadow-sm">
                    <div className="flex items-center gap-3 bg-[#211D19] px-4 py-3.5 text-white sm:py-4">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#C6A15B]/10 text-[#C6A15B]">
                        <Truck className="h-4 w-4" />
                      </div>

                      <div className="min-w-0">
                        <p className="text-[8px] font-bold uppercase tracking-[0.15em] sm:text-[9px] sm:tracking-[0.17em]">
                          Fulfillment Management
                        </p>
                        <p className="mt-1 text-[9px] text-white/45 sm:text-[10px]">
                          Control the current order stage
                        </p>
                      </div>
                    </div>

                    <div className="space-y-4 p-3.5 sm:p-5">
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-[#EAE4DA] bg-[#FAF8F4] p-3">
                        <span className="text-[8px] font-bold uppercase tracking-wider text-stone-500 sm:text-[9px]">
                          Current Status
                        </span>

                        <span
                          className={`rounded-md border px-2.5 py-1.5 text-[8px] font-bold uppercase sm:text-[9px] ${statusStyle(order.status)}`}
                        >
                          {order.status}
                        </span>
                      </div>

                      {isFinalOrderStatus ? (
                        <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 sm:p-4">
                          <div className="flex items-start gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 sm:h-10 sm:w-10">
                              <LockKeyhole className="h-5 w-5" />
                            </div>

                            <div className="min-w-0">
                              <p className="text-xs font-bold text-red-800">
                                Order Permanently Locked
                              </p>

                              <p className="mt-1 text-[10px] leading-relaxed text-red-700">
                                This order has been {order.status.toLowerCase()}.
                                Its fulfillment status can no longer be changed.
                              </p>

                              <div className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-red-200 bg-white/70 px-2.5 py-1.5 text-[8px] font-bold uppercase tracking-wider text-red-700 sm:text-[9px]">
                                <LockKeyhole className="h-3 w-3" />
                                Final Status · Editing Disabled
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div>
                            <label className="mb-2 block text-[8px] font-bold uppercase tracking-wider text-stone-500 sm:text-[9px]">
                              Update Order Status
                            </label>

                            <select
                              value={targetStatus}
                              disabled={updatingStatus}
                              onChange={(event) =>
                                setTargetStatus(
                                  event.target.value as OrderStatus,
                                )
                              }
                              className="min-h-[44px] w-full rounded-lg border border-[#DED6C9] bg-[#FAF8F4] px-3 text-xs text-[#211D19] outline-none transition focus:border-[#B28C4B] focus:ring-2 focus:ring-[#C6A15B]/10 disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400"
                            >
                              {ALL_ORDER_STATUSES.map((status) => (
                                <option key={status} value={status}>
                                  {status}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="mb-2 block text-[8px] font-bold uppercase tracking-wider text-stone-500 sm:text-[9px]">
                              Internal Note
                            </label>

                            <input
                              type="text"
                              value={statusNote}
                              disabled={updatingStatus}
                              onChange={(event) =>
                                setStatusNote(event.target.value)
                              }
                              placeholder="Add an optional administrative note"
                              className="min-h-[44px] w-full rounded-lg border border-[#DED6C9] bg-white px-3 text-xs text-[#211D19] outline-none transition placeholder:text-stone-400 focus:border-[#B28C4B] disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400"
                            />
                          </div>

                          <button
                            type="button"
                            disabled={
                              updatingStatus ||
                              targetStatus === order.status
                            }
                            onClick={handleStatusSubmit}
                            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#211D19] px-4 text-[9px] font-bold uppercase tracking-[0.13em] text-white transition hover:bg-[#3A332B] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 sm:text-[10px] sm:tracking-[0.15em]"
                          >
                            {updatingStatus ? (
                              <Activity className="h-4 w-4 animate-pulse" />
                            ) : (
                              <CheckCircle2 className="h-4 w-4 text-[#C6A15B]" />
                            )}

                            {updatingStatus
                              ? 'Updating Order...'
                              : 'Apply Status Update'}
                          </button>

                          <p className="text-[9px] leading-relaxed text-stone-400 sm:text-[10px]">
                            Order fulfillment updates are recorded in the order history.
                          </p>
                        </>
                      )}
                    </div>
                  </div>


                </div>
              </section>

              {/* Audit Trail */}
              <section className="grid grid-cols-1 gap-3 sm:gap-4">
                {/* Audit */}
                <div className="overflow-hidden rounded-xl border border-[#EAE4DA] bg-white shadow-sm">
                  <div className="flex items-center justify-between gap-3 bg-[#211D19] px-4 py-3.5 text-white sm:py-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#C6A15B]/10 text-[#C6A15B]">
                        <Activity className="h-4 w-4" />
                      </div>

                      <div className="min-w-0">
                        <p className="text-[8px] font-bold uppercase tracking-[0.15em] sm:text-[9px] sm:tracking-[0.17em]">
                          Order Audit Trail
                        </p>
                        <p className="mt-1 text-[9px] text-white/45 sm:text-[10px]">
                          Administrative activity history
                        </p>
                      </div>
                    </div>

                    <span className="rounded-md border border-white/10 px-2.5 py-1 font-mono text-[9px] text-white/70 sm:text-[10px]">
                      {auditLogs.length}
                    </span>
                  </div>

                  <div className="p-3.5 sm:p-4">
                    {auditLogs.length === 0 ? (
                      <div className="py-7 text-center">
                        <Clock3 className="mx-auto mb-2 h-6 w-6 text-stone-300" />
                        <p className="text-[9px] text-stone-500 sm:text-[10px]">
                          No audit entries recorded yet.
                        </p>
                      </div>
                    ) : (
                      <div className="max-h-80 divide-y divide-[#F0ECE5] overflow-y-auto">
                        {auditLogs.map((log) => (
                          <div key={log.id} className="relative py-3 pl-5">
                            <span className="absolute left-0 top-4 h-2 w-2 rounded-full bg-[#C6A15B]" />

                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="break-words text-[9px] font-bold text-[#211D19] sm:text-[10px]">
                                {log.action}
                              </span>
                              <span className="font-mono text-[8px] text-stone-400 sm:text-[9px]">
                                {formatDate(log.created_at)}
                              </span>
                            </div>

                            <p className="mt-1.5 break-words text-[9px] leading-relaxed text-stone-600 sm:text-[10px]">
                              {log.note || 'No additional details.'}
                            </p>

                            <p className="mt-1.5 break-all text-[8px] text-stone-400 sm:text-[9px]">
                              Actor: {log.actor_type}
                              {log.actor_email ? ` · ${log.actor_email}` : ''}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </section>
            </div>
          ) : (
            <div className="flex min-h-[350px] flex-col items-center justify-center px-5 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#EAE4DA] bg-white text-stone-400">
                <Package className="h-6 w-6" />
              </div>

              <p className="mt-4 text-sm font-bold text-[#211D19]">
                Order Details Unavailable
              </p>

              <p className="mt-1 max-w-xs text-xs leading-relaxed text-stone-500">
                We could not retrieve this order record. Please close this
                window and open the order again.
              </p>

              <button
                type="button"
                onClick={onClose}
                className="mt-5 min-h-[42px] rounded-lg bg-[#211D19] px-5 text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-[#3A332B]"
              >
                Close
              </button>
            </div>
          )}
        </main>

        {/* Footer */}
        <footer className="relative z-20 flex shrink-0 items-center justify-between gap-3 border-t border-[#E8E1D6] bg-white px-4 py-2.5 pb-[max(10px,env(safe-area-inset-bottom))] sm:px-7 sm:py-3">
          <p className="text-[8px] font-bold uppercase tracking-[0.12em] text-[#A17D3F] sm:text-[9px] sm:tracking-[0.17em]">
            NOVELLA · The Art of Fragrance
          </p>
          <p className="text-right text-[8px] text-stone-400 sm:text-[9px]">
            Official Administrative Order Record
          </p>
        </footer>
      </div>

      {/* Confirmation Dialog */}
      {confirmMode && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-[#100E0C]/70 p-0 backdrop-blur-sm sm:items-center sm:p-4">
          <button
            type="button"
            aria-label="Close confirmation"
            className="absolute inset-0"
            onClick={() => setConfirmMode(null)}
          />

          <div className="relative z-10 w-full max-w-md overflow-hidden rounded-t-2xl border border-[#C6A15B]/40 bg-[#F8F5EF] shadow-2xl sm:rounded-2xl">
            <div className="h-[3px] bg-gradient-to-r from-transparent via-[#C6A15B] to-transparent" />

            <div className="flex items-center gap-3 bg-[#211D19] px-4 py-4 text-white sm:px-5 sm:py-5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#C6A15B]/40 bg-[#C6A15B]/10 text-[#C6A15B] sm:h-11 sm:w-11">
                <ShieldCheck className="h-5 w-5" />
              </div>

              <div className="min-w-0">
                <p className="text-[8px] font-bold uppercase tracking-[0.18em] text-[#C6A15B] sm:text-[9px] sm:tracking-[0.2em]">
                  Administrative Confirmation
                </p>
                <h4 className="mt-1 text-sm font-bold">
                  {confirmMode.title}
                </h4>
              </div>
            </div>

            <div className="space-y-5 p-4 pb-[max(18px,env(safe-area-inset-bottom))] sm:p-6">
              <p className="text-[11px] leading-relaxed text-stone-600 sm:text-xs">
                {confirmMode.body}
              </p>

              {confirmMode.type === 'status' && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-100 bg-amber-50 p-3">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                  <p className="text-[9px] leading-relaxed text-amber-800 sm:text-[10px]">
                    Please verify the order before confirming this status
                    change.
                  </p>
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-[#E8E1D6] pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={updatingStatus}
                  onClick={() => setConfirmMode(null)}
                  className="min-h-[44px] rounded-lg border border-[#DED6C9] px-5 text-[9px] font-bold uppercase tracking-wider text-[#211D19] transition hover:bg-[#EEE8DE] disabled:opacity-50 sm:text-[10px]"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  disabled={
                    updatingStatus ||
                    (confirmMode.type === 'status' && isFinalOrderStatus)
                  }
                  onClick={() => {
                    void executeStatusUpdate();
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#211D19] px-5 text-[9px] font-bold uppercase tracking-wider text-white transition hover:bg-[#3A332B] disabled:cursor-not-allowed disabled:opacity-50 sm:text-[10px]"
                >
                  {updatingStatus ? (
                    <Activity className="h-3.5 w-3.5 animate-pulse" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}

                  {updatingStatus
                    ? 'Processing...'
                    : 'Confirm Action'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}