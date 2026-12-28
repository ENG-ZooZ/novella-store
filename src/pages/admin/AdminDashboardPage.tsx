import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock3,
  Database,
  ExternalLink,
  FolderTree,
  LayoutDashboard,
  LineChart,
  LogOut,
  Menu,
  Moon,
  Package,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Sun,
  Trash2,
  Truck,
  Users,
  Warehouse,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from '../../context/StoreContext';
import type { Category, InventoryLog, Order, OrderStatus, Product, StoreSettings } from '../../types';
import { AdminOrderDossierModal } from './AdminOrderDossierModal';
import {
  AdminFinancialReportsPanel,
  AdminNotificationsPanel,
  type ChannelConfigStatus,
} from './AdminOperationsPanels';
import { AdminProductsPanel } from './AdminProductsPanel';

type AdminTab =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'customers'
  | 'notifications'
  | 'inventory'
  | 'reports'
  | 'settings';

type SettingsSubTab = 'brand' | 'channels' | 'coupons' | 'lists' | 'system';

interface AdminStats {
  totalRevenue: number;
  deliveredRevenue?: number;
  pendingCodAmount: number;
  onlinePaidAmount: number;
  codCollectedAmount: number;
  refundedAmount: number;
  failedTransactionsCount: number;
  failedNotificationsCount: number;
  totalOrders: number;
  totalProducts: number;
  totalCustomers: number;
  pendingOrders: number;
  lowStockCount: number;
  orderStatusBreakdown?: Array<{
    status: string;
    count: number;
  }>;
}

interface LowStockRow {
  size_id: number;
  size_ml: number;
  stock_quantity: number;
  sku: string;
  product_id: number;
  product_name: string;
}

interface CustomerRow {
  id: number;
  full_name: string;
  email: string;
  phone: string;
  is_active: number;
  created_at: string;
  order_count: number;
  total_spent: number;
}

interface InventoryRow {
  size_id: number;
  product_id: number;
  size_ml: number;
  price: number;
  sale_price: number | null;
  stock_quantity: number;
  sku: string;
  product_name: string;
  gender: string;
  season: string;
  is_active: number;
}

interface CouponRow {
  id: number;
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
  min_order_amount: number;
  expiry_date: string | null;
  status: number;
  used_count: number;
}

interface SubscriberRow {
  id: number;
  email: string;
  status: string;
  subscribed_at: string;
}

interface MessageRow {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

interface SystemHealthResponse {
  dbHealthy: boolean;
  migrationsApplied: Array<{ migration_name: string; applied_at: string }>;
  paymob: { configured: boolean; mode: string; missingEnv: string[]; currency: string; exchangeRate: number };
  notifications: ChannelConfigStatus;
  backups: Array<{ filename: string; sizeBytes: number; createdAt: string }>;
}

const ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
];

function formatEGP(value: unknown, fractionDigits: number = 2): string {
  const amount = Number(value ?? 0);
  return `EGP ${amount.toLocaleString('en-EG', {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  })}`;
}

function formatAdminDateTime(value: unknown): { date: string; time: string } {
  if (!value) return { date: 'Date unavailable', time: '—' };
  const parsed = new Date(String(value));
  if (Number.isNaN(parsed.getTime())) {
    const fallback = String(value).replace('T', ' ');
    return { date: fallback.slice(0, 10), time: fallback.slice(11, 16) || '—' };
  }

  return {
    date: new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(parsed),
    time: new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(parsed),
  };
}

function orderStatusMeta(status: string): {
  icon: React.ComponentType<{ className?: string }>;
  badge: string;
  select: string;
} {
  switch (status) {
    case 'Delivered':
      return {
        icon: PackageCheck,
        badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
        select: 'text-emerald-800 border-emerald-200 bg-emerald-50',
      };
    case 'Shipped':
    case 'Out for Delivery':
      return {
        icon: Truck,
        badge: 'bg-sky-50 text-sky-800 border-sky-200',
        select: 'text-sky-800 border-sky-200 bg-sky-50',
      };
    case 'Cancelled':
      return {
        icon: XCircle,
        badge: 'bg-red-50 text-red-800 border-red-200',
        select: 'text-red-800 border-red-200 bg-red-50',
      };
    case 'Returned':
      return {
        icon: RotateCcw,
        badge: 'bg-slate-100 text-slate-700 border-slate-300',
        select: 'text-slate-700 border-slate-300 bg-slate-50',
      };
    case 'Confirmed':
    case 'Processing':
      return {
        icon: CheckCircle2,
        badge: 'bg-blue-50 text-blue-800 border-blue-200',
        select: 'text-blue-800 border-blue-200 bg-blue-50',
      };
    default:
      return {
        icon: Clock3,
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
        select: 'text-amber-800 border-amber-200 bg-amber-50',
      };
  }
}

const TAB_TITLES: Record<AdminTab, { title: string; subtitle: string }> = {
  overview: { title: 'ADMIN Dashboard', subtitle: 'Real-time store performance & luxury analytics' },
  products: { title: 'Fragrance Catalog', subtitle: 'Manage perfumes, notes, pricing & bottle sizes' },
  inventory: { title: 'Inventory & Warehouse', subtitle: 'Track stock quantities & audit logs' },
  orders: { title: 'Orders & Fulfillment', subtitle: 'Process deliveries, status updates & invoices' },
  customers: { title: 'Clientele Directory', subtitle: 'Customer accounts, orders & lifetime value' },
  notifications: { title: 'Alerts & Dispatch', subtitle: 'WhatsApp, SMS & Email delivery logs' },
  categories: { title: 'Fragrance Categories', subtitle: 'Manage perfume types & product classifications' },
  reports: { title: 'Business Reports', subtitle: 'Sales performance, revenue & store analytics' },
  settings: { title: 'Settings & System', subtitle: 'Brand identity, coupons, backups & health' },
};

export function AdminDashboardPage() {
  const { adminUser, setAdminSession, apiFetch, navigate, refreshBootstrap, showToast } = useStore();
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('brand');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('novella_admin_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('novella_admin_theme', isDarkTheme ? 'dark' : 'light');
    } catch {
      /* Storage may be unavailable in private browsing. */
    }
  }, [isDarkTheme]);

  const [stats, setStats] = useState<AdminStats>({
    totalRevenue: 0,
    pendingCodAmount: 0,
    onlinePaidAmount: 0,
    codCollectedAmount: 0,
    refundedAmount: 0,
    failedTransactionsCount: 0,
    failedNotificationsCount: 0,
    totalOrders: 0,
    totalProducts: 0,
    totalCustomers: 0,
    pendingOrders: 0,
    lowStockCount: 0,
  });
  const [deliveredRevenue, setDeliveredRevenue] = useState(0);
  const [lowStockItems, setLowStockItems] = useState<LowStockRow[]>([]);
  const [orderStatusBreakdown, setOrderStatusBreakdown] = useState<
    Array<{ status: string; count: number }>
  >([]);
  const [recentOrders, setRecentOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);

  // Orders search, filter & pagination
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderStatusFilter, setOrderStatusFilter] = useState('');
  const [orderPage, setOrderPage] = useState(1);
  const [orderTotalPages, setOrderTotalPages] = useState(1);

  // Customers search, filter & pagination
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerStatusFilter, setCustomerStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [customerPage, setCustomerPage] = useState(1);
  const [customerTotalPages, setCustomerTotalPages] = useState(1);

  // Inventory & Logs
  const [inventory, setInventory] = useState<InventoryRow[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [stockEdits, setStockEdits] = useState<Record<number, string>>({});
  const [stockNotes, setStockNotes] = useState<Record<number, string>>({});
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryFilter, setInventoryFilter] = useState('all');

  // Settings, Coupons, Subscribers, Messages, System Health
  const [coupons, setCoupons] = useState<CouponRow[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [siteSettings, setSiteSettings] = useState<StoreSettings | null>(null);
  const [systemHealth, setSystemHealth] = useState<SystemHealthResponse | null>(null);
  const [creatingBackup, setCreatingBackup] = useState(false);

  // Modals & Confirmation
  const [dossierOrder, setDossierOrder] = useState<{ id: number; initial?: Order } | null>(null);
  const [selectedCustomerOrders, setSelectedCustomerOrders] = useState<{
    customer: CustomerRow;
    orders: Order[];
  } | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRow | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    dangerous?: boolean;
    onConfirm: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Category form
  const [catName, setCatName] = useState('');
  const [catGender, setCatGender] = useState<'men' | 'women' | 'unisex'>('men');
  const [catSeason, setCatSeason] = useState<'summer' | 'winter' | 'all_season' | 'womens_collection'>('all_season');
  const [catDesc, setCatDesc] = useState('');
  const [catImageUrl, setCatImageUrl] = useState('');
  const [editingCatId, setEditingCatId] = useState<number | null>(null);

  // Coupon form
  const [couponCode, setCouponCode] = useState('');
  const [couponPct, setCouponPct] = useState('15');
  const [couponMin, setCouponMin] = useState('100');
  const [couponExpiry, setCouponExpiry] = useState('');

  const loadOrders = useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(orderPage),
      limit: '25',
    });
    if (orderStatusFilter) qs.set('status', orderStatusFilter);
    const res = await apiFetch<{ orders: Order[]; totalPages: number }>(`/api/admin/orders?${qs.toString()}`, {
      useAdminAuth: true,
    });
    setOrders(res.orders);
    setOrderTotalPages(res.totalPages);
  }, [apiFetch, orderPage, orderStatusFilter]);

  const loadCustomers = useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(customerPage),
      limit: '25',
      status: customerStatusFilter,
    });
    if (customerSearch.trim()) qs.set('search', customerSearch.trim());
    const res = await apiFetch<{ customers: CustomerRow[]; totalPages: number }>(
      `/api/admin/customers?${qs.toString()}`,
      { useAdminAuth: true }
    );
    setCustomers(res.customers);
    setCustomerTotalPages(res.totalPages);
  }, [apiFetch, customerPage, customerSearch, customerStatusFilter]);

  const loadDeliveredRevenue = useCallback(async () => {
    const pageSize = 100;
    const firstPage = await apiFetch<{ orders: Order[]; totalPages: number }>(
      `/api/admin/orders?page=1&limit=${pageSize}&status=Delivered`,
      { useAdminAuth: true }
    );

    let revenue = (firstPage.orders ?? []).reduce(
      (sum, order) => sum + Number(order.total_amount ?? 0),
      0
    );

    const totalPages = Math.max(1, Number(firstPage.totalPages ?? 1));
    for (let page = 2; page <= totalPages; page += 1) {
      const pageResult = await apiFetch<{ orders: Order[]; totalPages: number }>(
        `/api/admin/orders?page=${page}&limit=${pageSize}&status=Delivered`,
        { useAdminAuth: true }
      );
      revenue += (pageResult.orders ?? []).reduce(
        (sum, order) => sum + Number(order.total_amount ?? 0),
        0
      );
    }

    setDeliveredRevenue(revenue);
  }, [apiFetch]);
  const loadProducts = useCallback(async () => {
  const response = await apiFetch<{ products: Product[] }>(
    '/api/admin/products',
    { useAdminAuth: true }
  );

  setProducts(response.products);
}, [apiFetch]);

  const loadAll = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const [statsRes, prodRes, catRes, invRes, invLogsRes, coupRes, setRes, subRes, msgRes, healthRes] =
        await Promise.all([
          apiFetch<{ stats: AdminStats; lowStockItems: LowStockRow[]; recentOrders: Order[] }>(
            '/api/admin/stats',
            { useAdminAuth: true }
          ),
          apiFetch<{ products: Product[] }>('/api/admin/products', { useAdminAuth: true }),
          apiFetch<{ categories: Category[] }>('/api/admin/categories', { useAdminAuth: true }),
          apiFetch<{ inventory: InventoryRow[] }>('/api/admin/inventory', { useAdminAuth: true }),
          apiFetch<{ logs: InventoryLog[] }>('/api/admin/inventory/logs?limit=60', { useAdminAuth: true }),
          apiFetch<{ coupons: CouponRow[] }>('/api/admin/coupons', { useAdminAuth: true }),
          apiFetch<{ settings: StoreSettings }>('/api/admin/settings', { useAdminAuth: true }),
          apiFetch<{ subscribers: SubscriberRow[] }>('/api/admin/subscribers', { useAdminAuth: true }),
          apiFetch<{ messages: MessageRow[] }>('/api/admin/messages', { useAdminAuth: true }),
          apiFetch<SystemHealthResponse>('/api/admin/system/health', { useAdminAuth: true }),
        ]);

      setDeliveredRevenue(Number(statsRes.stats?.deliveredRevenue ?? statsRes.stats?.totalRevenue ?? 0));
      setStats({
        totalRevenue: Number(statsRes.stats?.totalRevenue ?? 0),
        pendingCodAmount: Number(statsRes.stats?.pendingCodAmount ?? 0),
        onlinePaidAmount: Number(statsRes.stats?.onlinePaidAmount ?? 0),
        codCollectedAmount: Number(statsRes.stats?.codCollectedAmount ?? 0),
        refundedAmount: Number(statsRes.stats?.refundedAmount ?? 0),
        failedTransactionsCount: Number(statsRes.stats?.failedTransactionsCount ?? 0),
        failedNotificationsCount: Number(statsRes.stats?.failedNotificationsCount ?? 0),
        totalOrders: Number(statsRes.stats?.totalOrders ?? 0),
        totalProducts: Number(statsRes.stats?.totalProducts ?? 0),
        totalCustomers: Number(statsRes.stats?.totalCustomers ?? 0),
        pendingOrders: Number(statsRes.stats?.pendingOrders ?? 0),
        lowStockCount: Number(statsRes.stats?.lowStockCount ?? 0),
      });
      setLowStockItems(statsRes.lowStockItems ?? []);
      setOrderStatusBreakdown(statsRes.stats?.orderStatusBreakdown ?? []);
      setRecentOrders(statsRes.recentOrders ?? []);
      setProducts(prodRes.products);
      setCategories(catRes.categories);
      setInventory(Array.isArray(invRes.inventory) ? invRes.inventory : []);
      setInventoryLogs(Array.isArray(invLogsRes.logs) ? invLogsRes.logs : []);
      setCoupons(coupRes.coupons);
      setSiteSettings(setRes.settings);
      setSubscribers(subRes.subscribers);
      setMessages(msgRes.messages);
      setSystemHealth(healthRes);

      await Promise.all([loadOrders(), loadCustomers(), loadDeliveredRevenue()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to load admin console.', 'error');
    } finally {
      setIsRefreshing(false);
    }
  }, [apiFetch, loadCustomers, loadDeliveredRevenue, loadOrders, showToast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const runConfirmAction = async () => {
    if (!confirmDialog) return;
    setConfirmBusy(true);
    try {
      await confirmDialog.onConfirm();
      setConfirmDialog(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCatId) {
        await apiFetch(`/api/admin/categories/${editingCatId}`, {
          method: 'PUT',
          useAdminAuth: true,
          body: JSON.stringify({
            name: catName,
            gender: catGender,
            season: catSeason,
            description: catDesc,
            imageUrl: catImageUrl,
            isActive: true,
          }),
        });
        showToast('Category updated.');
      } else {
        await apiFetch('/api/admin/categories', {
          method: 'POST',
          useAdminAuth: true,
          body: JSON.stringify({
            name: catName,
            gender: catGender,
            season: catSeason,
            description: catDesc,
            imageUrl: catImageUrl,
            isActive: true,
          }),
        });
        showToast('Category created.');
      }
      setCatName('');
      setCatDesc('');
      setCatImageUrl('');
      setEditingCatId(null);
      await loadAll();
      await refreshBootstrap();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save category.', 'error');
    }
  };

  const handleDeleteCategory = (cat: Category) => {
    setConfirmDialog({
      title: 'Delete Category',
      message: `Confirm deletion of "${cat.name}"? Categories with linked fragrances must have products reassigned first.`,
      confirmLabel: 'Delete Category',
      dangerous: true,
      onConfirm: async () => {
        try {
          await apiFetch(`/api/admin/categories/${cat.id}`, { method: 'DELETE', useAdminAuth: true });
          showToast('Category deleted.');
          await loadAll();
          await refreshBootstrap();
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'Unable to delete category.', 'error');
        }
      },
    });
  };

  const executeOrderStatusChange = async (orderId: number, status: OrderStatus) => {
    try {
      await apiFetch(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        useAdminAuth: true,
        body: JSON.stringify({ status }),
      });
      showToast(`Order status updated to ${status}.`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update order status.', 'error');
    }
  };

  const handleOrderStatusSelect = (ord: Order, nextStatus: OrderStatus) => {
    if (ord.status === 'Cancelled' || ord.status === 'Returned') {
      showToast('Closed orders cannot be changed from this screen.', 'error');
      return;
    }
    if (nextStatus === ord.status) return;
    if (nextStatus === 'Cancelled' || nextStatus === 'Returned') {
      setConfirmDialog({
        title: `Confirm ${nextStatus}`,
        message: `Transition order ${ord.order_number} to ${nextStatus}? Stock will be restored automatically once if applicable.`,
        confirmLabel: `Confirm ${nextStatus}`,
        dangerous: true,
        onConfirm: () => executeOrderStatusChange(ord.id, nextStatus),
      });
      return;
    }
    void executeOrderStatusChange(ord.id, nextStatus);
  };

  const handleUpdateInventory = async (sizeId: number, fallbackQty: number) => {
    const raw = stockEdits[sizeId];
    const qty = raw !== undefined ? Number(raw) : fallbackQty;
    if (!Number.isInteger(qty) || qty < 0) {
      showToast('Stock quantity must be a whole number >= 0.', 'error');
      return;
    }
    try {
      await apiFetch(`/api/admin/inventory/${sizeId}`, {
        method: 'PATCH',
        useAdminAuth: true,
        body: JSON.stringify({
          stockQuantity: qty,
          note: stockNotes[sizeId]?.trim() || 'Manual inventory adjustment',
        }),
      });
      setStockNotes((prev) => ({ ...prev, [sizeId]: '' }));
      showToast('Inventory stock updated.');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update stock.', 'error');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/coupons', {
        method: 'POST',
        useAdminAuth: true,
        body: JSON.stringify({
          code: couponCode,
          discountPercent: Number(couponPct),
          minOrderAmount: Number(couponMin) || 0,
          expiresAt: couponExpiry || null,
          isActive: true,
        }),
      });
      setCouponCode('');
      showToast('Coupon created.');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create coupon.', 'error');
    }
  };

const handleToggleCoupon = async (c: CouponRow) => {
  try {
    await apiFetch(`/api/admin/coupons/${c.id}`, {
      method: 'PATCH',
      useAdminAuth: true,
      body: JSON.stringify({
        isActive: Number(c.status) !== 1,
      }),
    });

    await loadAll();
    showToast(
      Number(c.status) === 1
        ? 'Coupon disabled.'
        : 'Coupon enabled.'
    );
  } catch (err) {
    showToast(
      err instanceof Error ? err.message : 'Failed to toggle coupon.',
      'error'
    );
  }
};

  const handleDeleteCoupon = (c: CouponRow) => {
    setConfirmDialog({
      title: 'Delete Coupon Code',
      message: `Permanently delete coupon "${c.code}"?`,
      confirmLabel: 'Delete Coupon',
      dangerous: true,
      onConfirm: async () => {
        try {
          await apiFetch(`/api/admin/coupons/${c.id}`, { method: 'DELETE', useAdminAuth: true });
          showToast('Coupon deleted.');
          await loadAll();
        } catch {
          showToast('Failed to delete coupon.', 'error');
        }
      },
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteSettings) return;
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        useAdminAuth: true,
        body: JSON.stringify({ settings: siteSettings }),
      });
      await refreshBootstrap();
      await loadAll();
      showToast('Website settings published.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    }
  };

  const handleUpdateMessageStatus = async (id: number, status: 'read' | 'replied') => {
    try {
      await apiFetch(`/api/admin/messages/${id}`, {
        method: 'PATCH',
        useAdminAuth: true,
        body: JSON.stringify({ status }),
      });
      showToast(`Message marked as ${status}.`);
      await loadAll();
    } catch {
      showToast('Failed to update message status.', 'error');
    }
  };

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      await apiFetch('/api/admin/system/backup', { method: 'POST', useAdminAuth: true });
      showToast('Database backup created.');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup failed.', 'error');
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleViewCustomerOrders = async (c: CustomerRow) => {
    try {
      const res = await apiFetch<{ orders: Order[] }>(`/api/admin/customers/${c.id}/orders`, {
        useAdminAuth: true,
      });
      setSelectedCustomerOrders({ customer: c, orders: res.orders });
    } catch {
      showToast('Unable to load customer orders.', 'error');
    }
  };

  const handleSaveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCustomer) return;
    const submitEdit = async () => {
      try {
        await apiFetch(`/api/admin/customers/${editingCustomer.id}`, {
          method: 'PUT',
          useAdminAuth: true,
          body: JSON.stringify({
            fullName: editingCustomer.full_name,
            phone: editingCustomer.phone,
            isActive: Boolean(editingCustomer.is_active),
          }),
        });
        setEditingCustomer(null);
        showToast('Customer record updated.');
        await loadAll();
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to update customer.', 'error');
      }
    };

    if (!editingCustomer.is_active) {
      setConfirmDialog({
        title: 'Deactivate Customer Account',
        message: `Disable storefront login access for ${editingCustomer.email}? Past orders will remain preserved.`,
        confirmLabel: 'Deactivate Account',
        dangerous: true,
        onConfirm: submitEdit,
      });
      return;
    }
    await submitEdit();
  };

  // Luxury Grouped Navigation
  const navGroups: Array<{
    title: string;
    items: Array<{
      id: AdminTab;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
      badgeTone?: 'gold' | 'amber' | 'rose';
    }>;
  }> = [
      {
        title: 'Overview',
        items: [
          { id: 'overview', label: 'Dashboard', icon: LayoutDashboard },
        ],
      },
      {
        title: 'Catalog & Stock',
        items: [
          { id: 'products', label: 'Fragrances', icon: Package },
          {
            id: 'inventory',
            label: 'Inventory',
            icon: Warehouse,
            badge: stats.lowStockCount || undefined,
            badgeTone: 'amber',
          },
        ],
      },
      {
        title: 'Sales & Clients',
        items: [
          {
            id: 'orders',
            label: 'Orders',
            icon: ShoppingCart,
            badge: stats.pendingOrders || undefined,
            badgeTone: 'gold',
          },
          { id: 'customers', label: 'Customers', icon: Users },
          {
            id: 'notifications',
            label: 'Notifications',
            icon: Bell,
            badge: stats.failedNotificationsCount || undefined,
            badgeTone: 'rose',
          },
        ],
      },
      {
        title: 'System',
        items: [
          { id: 'settings', label: 'Settings & Brand', icon: Settings },
        ],
      },
    ];

  const openLiveStore = () => {
    window.open(`${window.location.origin}/`, '_blank', 'noopener,noreferrer');
  };

  const activeTabInfo = TAB_TITLES[activeTab];

  return (
    <div
      className={`admin-shell flex min-h-[100dvh] overflow-x-hidden bg-[#F5F0E8] text-[#211D19] ${isDarkTheme ? 'admin-theme-dark' : ''
        }`}
    >
      <style>{`
        .admin-shell {
          --admin-bg: #f4f1eb;
          --admin-surface: #ffffff;
          --admin-surface-soft: #faf8f4;
          --admin-text: #211d19;
          --admin-muted: #77736d;
          --admin-border: #e8e1d6;
          --admin-accent: #c6a15b;
          background: var(--admin-bg) !important;
          color: var(--admin-text);
          font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        }
        .overview-stat-card {
          isolation: isolate;
          transform: translateZ(0);
        }
        .overview-stat-card::after {
          content: "";
          position: absolute;
          inset: auto 18px 0;
          height: 2px;
          border-radius: 99px 99px 0 0;
          background: linear-gradient(90deg, transparent, rgba(198,161,91,.55), transparent);
          opacity: .7;
        }
        .overview-stat-card-revenue::after {
          background: linear-gradient(90deg, transparent, #C6A15B, transparent);
        }
        .admin-theme-dark .overview-stat-card {
          background: linear-gradient(145deg,#191b1d,#121416) !important;
          border-color: #34383b !important;
          color: #f4f1eb !important;
        }
        .admin-theme-dark .overview-stat-card-revenue {
          background: linear-gradient(145deg,#292317,#17150f) !important;
          border-color: rgba(198,161,91,.42) !important;
        }
        .admin-theme-dark .overview-stat-card:nth-child(4) {
          background: linear-gradient(145deg,#17221b,#121714) !important;
          border-color: #30483a !important;
        }
        .admin-theme-dark .overview-stat-card p:not([class*="text-\[#"]) {
          color: #f4f1eb !important;
        }
        .admin-theme-dark .overview-stat-card button { color: #f4f1eb !important; }
        /* Luxury Obsidian Sidebar */
        .admin-sidebar {
          background: radial-gradient(circle at 0% 0%, rgba(198,161,91,0.12) 0%, transparent 45%),
                      linear-gradient(180deg, #12100d 0%, #090807 100%) !important;
          border-right: 1px solid rgba(198,161,91,0.18);
          box-shadow: 18px 0 50px rgba(10,8,6,0.22);
        }
        .admin-sidebar::-webkit-scrollbar { width: 4px; }
        .admin-sidebar::-webkit-scrollbar-thumb {
          background: rgba(198,161,91,0.25);
          border-radius: 99px;
        }
        .sidebar-nav-btn {
          position: relative;
          transition: all 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .sidebar-nav-btn-active {
          background: linear-gradient(90deg, rgba(198,161,91,0.2) 0%, rgba(198,161,91,0.04) 100%);
          color: #f3d795 !important;
          box-shadow: inset 0 0 0 1px rgba(198,161,91,0.28);
        }
        .sidebar-nav-btn-active::before {
          content: "";
          position: absolute;
          left: 0;
          top: 20%;
          bottom: 20%;
          width: 3px;
          border-radius: 0 4px 4px 0;
          background: linear-gradient(180deg, #f3d795 0%, #c6a15b 100%);
          box-shadow: 0 0 12px rgba(198,161,91,0.8);
        }
        .admin-shell header {
          background: rgba(255,255,255,0.85) !important;
          border-color: var(--admin-border) !important;
          backdrop-filter: blur(18px);
          box-shadow: 0 4px 24px rgba(35,29,20,0.04);
        }
        .admin-shell main form,
        .admin-shell main section > div {
          border-radius: 18px !important;
          box-shadow: 0 8px 28px rgba(35,29,20,0.04);
        }
        .admin-shell main input:not([type="checkbox"]):not([type="radio"]),
        .admin-shell main select,
        .admin-shell main textarea {
          border-radius: 10px !important;
          border-color: #ded7cb !important;
          background: #fff !important;
          color: #211d19 !important;
          outline: none;
          transition: border-color 0.18s ease, box-shadow 0.18s ease;
        }
        .admin-shell main input:focus,
        .admin-shell main select:focus,
        .admin-shell main textarea:focus {
          border-color: #c6a15b !important;
          box-shadow: 0 0 0 3px rgba(198,161,91,0.16) !important;
        }
        .admin-shell main table { border-collapse: separate; border-spacing: 0; }
        .admin-shell main thead th {
          background: #f7f4ee;
          color: #746d62;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: 0.09em;
          text-transform: uppercase;
        }
        .admin-shell main tbody tr:hover { background: rgba(198,161,91,0.055); }
        .admin-shell .settings-hero {
          position: relative;
          overflow: hidden;
          border: 1px solid rgba(198,161,91,0.25);
          border-radius: 22px;
          background: radial-gradient(circle at 92% 0%, rgba(198,161,91,0.22), transparent 38%),
                      linear-gradient(125deg, #211d19, #100f0d 72%);
          color: #fff;
          box-shadow: 0 18px 45px rgba(20,17,13,0.15);
        }
        .admin-shell .settings-panel {
          border: 1px solid var(--admin-border);
          border-radius: 18px;
          background: var(--admin-surface);
          box-shadow: 0 8px 28px rgba(35,29,20,0.045);
        }
        .admin-shell .settings-tab {
          border-radius: 10px;
          min-height: 42px;
          padding: 10px 14px;
        }
        /* Dark Mode Refinement */
        .admin-shell.admin-theme-dark {
          --admin-bg: #0a0b0d;
          --admin-surface: #141619;
          --admin-surface-soft: #1a1d21;
          --admin-text: #f3f4f6;
          --admin-muted: #9ca3af;
          --admin-border: #2a2e33;
          background: var(--admin-bg) !important;
          color: var(--admin-text) !important;
          color-scheme: dark;
        }
        .admin-theme-dark header {
          background: rgba(18,20,23,0.88) !important;
          border-color: #2a2e33 !important;
        }
        .admin-theme-dark header [class*="bg-white"] { background: #171a1e !important; }
        .admin-theme-dark header [class*="text-[#211D19]"],
        .admin-theme-dark header [class*="text-slate-600"],
        .admin-theme-dark header [class*="text-slate-500"] { color: #e5e7eb !important; }
        .admin-theme-dark main { color: #f3f4f6 !important; }
        .admin-theme-dark main [class*="bg-white"],
        .admin-theme-dark main [class*="bg-[#FBF9F5]"],
        .admin-theme-dark main [class*="bg-[#FFFEFC]"],
        .admin-theme-dark main [class*="bg-[#FCFBF9]"],
        .admin-theme-dark main [class*="bg-[#F5F0E8]"],
        .admin-theme-dark main [class*="bg-[#FAF8F4]"],
        .admin-theme-dark main [class*="bg-slate-50"],
        .admin-theme-dark main [class*="bg-slate-100"] { background: #141619 !important; }
        .admin-theme-dark main [class*="border-[#E8E0D4]"],
        .admin-theme-dark main [class*="border-[#EEE9E1]"],
        .admin-theme-dark main [class*="border-[#E5DED3]"],
        .admin-theme-dark main [class*="border-slate-200"],
        .admin-theme-dark main [class*="border-slate-300"] { border-color: #2a2e33 !important; }
        .admin-theme-dark main [class*="text-[#211D19]"],
        .admin-theme-dark main [class*="text-slate-900"],
        .admin-theme-dark main [class*="text-slate-800"],
        .admin-theme-dark main [class*="text-slate-700"],
        .admin-theme-dark main [class*="text-slate-600"],
        .admin-theme-dark main [class*="text-slate-500"] { color: #d1d5db !important; }
        .admin-theme-dark main input:not([type="checkbox"]):not([type="radio"]),
        .admin-theme-dark main select,
        .admin-theme-dark main textarea {
          background: #0f1114 !important;
          color: #f3f4f6 !important;
          border-color: #32373e !important;
        }
        .admin-theme-dark main thead th,
        .admin-theme-dark main table thead {
          background: #1c1f24 !important;
          color: #c5cbd3 !important;
        }
        .admin-theme-dark main tbody tr { border-color: #2a2e33 !important; }
        .admin-theme-dark .settings-panel { background: #141619 !important; border-color: #2a2e33 !important; }
        .admin-theme-dark .settings-hero { border-color: rgba(198,161,91,0.3); }
        .admin-theme-dark .settings-tab:not(.settings-tab-active) { color: #cbd5e1 !important; }
        @media (max-width: 640px) {
          .admin-shell main { padding: 16px !important; }
          .admin-shell main form { padding: 18px !important; }
          .admin-shell .settings-hero { border-radius: 17px; }
        }
      `}</style>

      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="no-print fixed inset-0 z-30 bg-black/60 backdrop-blur-sm lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Luxury Sidebar */}
      <aside
        className={`admin-sidebar no-print fixed lg:sticky top-0 left-0 z-40 w-[280px] max-w-[85vw] h-[100dvh] overflow-y-auto pt-safe pb-safe text-white flex flex-col justify-between transition-transform duration-300 ease-out shrink-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
          }`}
      >
        <div>
          {/* Brand Header */}
          <div className="h-20 px-5 flex items-center justify-between border-b border-white/[0.08]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('overview');
                setSidebarOpen(false);
              }}
              className="flex items-center gap-3 text-left rounded-lg focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/50 group"
              aria-label="Open admin overview"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#D7B66F] via-[#C6A15B] to-[#8C6D32] text-[#11100E] shadow-[0_0_24px_rgba(198,161,91,0.35)] transition-transform duration-300 group-hover:scale-105">
                <Sparkles className="h-5 w-5" />
              </span>
              <div>
                <div className="text-sm font-bold tracking-[0.26em] text-white">
                  {siteSettings?.brand_name || 'NOVELLA'}
                </div>
                <div className="mt-0.5 text-[9px] font-medium uppercase tracking-[0.22em] text-[#D7B66F]/90">
                  Haute Parfumerie
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Close sidebar"
              className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-white/60 hover:text-white hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Grouped Navigation */}
          <nav className="px-3.5 py-5 space-y-6">
            {navGroups.map((group) => (
              <div key={group.title} className="space-y-1.5">
                <p className="px-3.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-white/35">
                  {group.title}
                </p>
                <div className="space-y-1">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    const badgeClasses =
                      item.badgeTone === 'rose'
                        ? 'bg-rose-500/20 text-rose-300 ring-rose-400/30'
                        : item.badgeTone === 'amber'
                          ? 'bg-amber-500/20 text-amber-300 ring-amber-400/30'
                          : 'bg-[#C6A15B]/20 text-[#F3D795] ring-[#C6A15B]/35';

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setSidebarOpen(false);
                        }}
                        className={`sidebar-nav-btn w-full flex items-center justify-between gap-2.5 min-h-[44px] px-3.5 py-2.5 text-[13px] font-medium rounded-xl ${active
                          ? 'sidebar-nav-btn-active'
                          : 'text-white/70 hover:bg-white/[0.06] hover:text-white'
                          }`}
                      >
                        <span className="flex items-center gap-3 min-w-0">
                          <Icon
                            className={`w-[18px] h-[18px] shrink-0 transition-colors ${active ? 'text-[#F3D795]' : 'text-white/50'
                              }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {item.badge !== undefined && item.badge > 0 && (
                          <span
                            className={`px-2 py-0.5 text-[10px] font-semibold rounded-full ring-1 ring-inset tabular-nums ${badgeClasses}`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Sidebar Footer: Quick Actions & Admin Profile */}
        <div className="p-3.5 border-t border-white/[0.08] space-y-2.5 bg-black/25">
          <button
            type="button"
            onClick={openLiveStore}
            className="w-full flex items-center justify-between min-h-[42px] px-3.5 py-2 text-xs font-medium text-[#E5C783] bg-[#C6A15B]/10 hover:bg-[#C6A15B]/20 border border-[#C6A15B]/25 rounded-xl transition-colors"
          >
            <span className="flex items-center gap-2.5">
              <ExternalLink className="w-4 h-4 shrink-0" />
              <span>Visit Live Store</span>
            </span>
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
          </button>

          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07]">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-[#C6A15B] to-[#8C6D32] text-xs font-bold text-[#11100E]">
              {(adminUser?.email?.[0] || 'A').toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">Admin Manager</p>
              <p className="text-[10px] text-white/50 truncate">{adminUser?.email || 'Administrator'}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setAdminSession(null, null);
                navigate('/admin/login');
              }}
              title="Logout"
              aria-label="Logout"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-rose-300/80 hover:text-rose-200 hover:bg-rose-500/15 transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Glass Header */}
        <header className="no-print sticky top-0 z-20 min-h-[72px] pt-safe border-b border-[#E8E0D4] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar"
              className="lg:hidden min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border border-[#E8E0D4] bg-white text-[#211D19] shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-[#A58A5A]">
                <span className="hidden sm:inline">NOVELLA Console</span>
                <span className="hidden sm:inline">/</span>
                <span className="truncate">{activeTab}</span>
              </div>
              <h1 className="text-base sm:text-lg font-semibold tracking-tight text-[#211D19] truncate">
                {activeTabInfo.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={isRefreshing}
              aria-label="Refresh dashboard data"
              title="Refresh data"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8E0D4] bg-white text-[#211D19] hover:border-[#C6A15B] hover:bg-[#FAF8F4] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin text-[#C6A15B]' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setIsDarkTheme((value) => !value)}
              aria-label={isDarkTheme ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDarkTheme ? 'Light theme' : 'Dark theme'}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E8E0D4] bg-white text-[#211D19] hover:border-[#C6A15B] hover:bg-[#FAF8F4] transition-colors"
            >
              {isDarkTheme ? <Sun className="h-4 w-4 text-[#D7B66F]" /> : <Moon className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className="hidden md:flex items-center gap-2 rounded-xl border border-[#E8E0D4] bg-white px-3.5 py-2 text-xs font-medium text-[#211D19] hover:border-[#C6A15B] hover:bg-[#FAF8F4] transition-colors"
            >
              <ShieldCheck className="h-4 w-4 text-[#C6A15B]" />
              <span className="max-w-[180px] truncate">{adminUser?.email ?? 'Admin account'}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-safe max-w-[1440px] w-full mx-auto space-y-6 sm:space-y-8 min-w-0">
          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6 sm:space-y-7">
              <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {/* Total products */}
                <article className="overview-stat-card group relative min-h-[205px] overflow-hidden rounded-2xl border border-[#E8E0D4] bg-white p-5 text-[#211D19] shadow-[0_8px_28px_rgba(33,29,25,0.055)] transition duration-300 hover:-translate-y-1 hover:border-[#C6A15B]/65 hover:shadow-[0_16px_34px_rgba(33,29,25,0.09)] sm:p-6">
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D8E8E8] bg-[#EFF7F6] text-[#4D8581]">
                      <Package className="h-7 w-7" />
                    </span>
                    <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#81796E]">Total products</p>
                    <p className="mt-2 text-4xl font-bold tracking-tight text-[#211D19] tabular-nums">
                      {stats.totalProducts.toLocaleString('en-EG')}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab('products')}
                      className="mt-5 inline-flex min-h-9 items-center gap-2 rounded-full border border-[#C8DDDA] px-5 text-xs font-semibold text-[#365F5B] transition hover:bg-[#EFF7F6]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> View products
                    </button>
                  </div>
                </article>

                {/* Total orders */}
                <article className="overview-stat-card group relative min-h-[205px] overflow-hidden rounded-2xl border border-[#E8E0D4] bg-white p-5 text-[#211D19] shadow-[0_8px_28px_rgba(33,29,25,0.055)] transition duration-300 hover:-translate-y-1 hover:border-[#C6A15B]/65 hover:shadow-[0_16px_34px_rgba(33,29,25,0.09)] sm:p-6">
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#F0DFE5] bg-[#FBF2F5] text-[#A96D82]">
                      <ShoppingCart className="h-7 w-7" />
                    </span>
                    <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#81796E]">Total orders</p>
                    <p className="mt-2 text-4xl font-bold tracking-tight text-[#211D19] tabular-nums">
                      {stats.totalOrders.toLocaleString('en-EG')}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOrderStatusFilter('');
                        setOrderPage(1);
                        setActiveTab('orders');
                      }}
                      className="mt-5 inline-flex min-h-9 items-center gap-2 rounded-full border border-[#D8C4CA] px-5 text-xs font-semibold text-[#211D19] transition hover:bg-[#C6A15B]/10"
                    >
                      <ExternalLink className="h-3.5 w-3.5" /> View orders
                    </button>
                  </div>
                </article>

                {/* Total revenue */}
                <article className="overview-stat-card overview-stat-card-revenue group relative min-h-[205px] overflow-hidden rounded-2xl border border-[#DCC99F] bg-[#FBF8F1] p-5 text-[#211D19] shadow-[0_8px_28px_rgba(33,29,25,0.055)] transition duration-300 hover:-translate-y-1 hover:border-[#C6A15B] hover:shadow-[0_16px_34px_rgba(33,29,25,0.09)] sm:p-6">
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#E4D5B6] bg-[#F2EAD9] text-[#9A773B]">
                      <LineChart className="h-7 w-7" />
                    </span>
                    <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#81796E]">Collected Revenue</p>
                    <p className="mt-2 break-words text-3xl font-bold tracking-tight text-[#211D19] tabular-nums sm:text-[2rem]">
                      {formatEGP(deliveredRevenue)}
                    </p>
                    <p className="mt-4 text-[10px] tracking-wide text-[#9A773B]">Revenue from delivered orders · EGP</p>
                  </div>
                </article>

                {/* Delivered orders */}
                <article className="overview-stat-card group relative min-h-[205px] overflow-hidden rounded-2xl border border-[#DCE8DE] bg-[#F7FAF7] p-5 text-[#211D19] shadow-[0_8px_28px_rgba(33,29,25,0.055)] transition duration-300 hover:-translate-y-1 hover:border-[#83A88B] hover:shadow-[0_16px_34px_rgba(33,29,25,0.09)] sm:p-6">
                  <div className="flex h-full flex-col items-center justify-center text-center">
                    <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#D7E8DA] bg-[#EAF3EC] text-[#5D8666]">
                      <PackageCheck className="h-7 w-7" />
                    </span>
                    <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[#81796E]">Delivered orders</p>
                    <p className="mt-2 text-4xl font-bold tracking-tight text-[#211D19] tabular-nums">
                      {(
                        orderStatusBreakdown.find((entry) => entry.status.trim().toLowerCase() === 'delivered')
                          ?.count ?? 0
                      ).toLocaleString('en-EG')}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setOrderStatusFilter('Delivered');
                        setOrderPage(1);
                        setActiveTab('orders');
                      }}
                      className="mt-5 inline-flex min-h-9 items-center gap-2 rounded-full border border-[#BFD5C3] px-5 text-xs font-semibold text-[#211D19] transition hover:bg-emerald-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> View delivered
                    </button>
                  </div>
                </article>
              </section>

              <div className="rounded-2xl border border-[#E8E0D4] bg-white p-5 shadow-[0_6px_22px_rgba(33,29,25,0.03)] sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.24em] text-[#A58A5A] font-semibold">
                      Order Analytics
                    </p>
                    <h2 className="text-base font-semibold text-[#211D19] mt-1">Order Status Overview</h2>
                    <p className="text-xs text-slate-500 mt-1">
                      Live distribution across all recorded orders
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <div className="text-2xl font-semibold text-[#211D19] font-mono-tabular">
                      {stats.totalOrders}
                    </div>
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Total Orders</div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {[
                    { status: 'Pending', color: '#C49A52' },
                    { status: 'Confirmed', color: '#9B8152' },
                    { status: 'Processing', color: '#B77935' },
                    { status: 'Shipped', color: '#64849A' },
                    { status: 'Out for Delivery', color: '#547D91' },
                    { status: 'Delivered', color: '#62836D' },
                    { status: 'Cancelled', color: '#A66B68' },
                    { status: 'Returned', color: '#887A83' },
                  ].map((item) => {
                    const count =
                      orderStatusBreakdown.find(
                        (entry) => entry.status.toLowerCase() === item.status.toLowerCase()
                      )?.count ?? 0;

                    const percentage =
                      stats.totalOrders > 0 ? Math.round((count / stats.totalOrders) * 100) : 0;

                    return (
                      <div
                        key={item.status}
                        className="rounded-xl border border-[#EEE9E1] bg-[#FFFEFC] p-3 sm:p-4 min-w-0"
                      >
                        <div className="flex items-center gap-2 mb-3">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: item.color }}
                          />
                          <span className="text-[10px] sm:text-xs text-slate-500 truncate">{item.status}</span>
                        </div>

                        <div className="text-xl sm:text-2xl font-semibold text-[#211D19] font-mono-tabular">
                          {count}
                        </div>

                        <div className="mt-3 h-1.5 rounded-full bg-[#F1EEE9] overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-500"
                            style={{
                              width: `${percentage}%`,
                              backgroundColor: item.color,
                            }}
                          />
                        </div>

                        <div className="mt-2 text-[10px] text-slate-400 font-mono-tabular">
                          {percentage}% of orders
                        </div>
                      </div>
                    );
                  })}
                </div>

                {orderStatusBreakdown.length === 0 && (
                  <p className="text-xs text-slate-400 text-center pt-2">
                    No order status data is available yet.
                  </p>
                )}
              </div>

              <div className={`grid grid-cols-1 ${lowStockItems.length > 0 ? 'lg:grid-cols-12' : ''} gap-6`}>
                <div
                  className={`${lowStockItems.length > 0 ? 'lg:col-span-7' : 'w-full'
                    } bg-white border border-[#E8E0D4] min-w-0 rounded-2xl shadow-[0_6px_22px_rgba(33,29,25,0.03)] overflow-hidden`}
                >
                </div>

                {lowStockItems.length > 0 && (
                  <div className="lg:col-span-5 bg-white border border-[#E8E0D4] min-w-0 rounded-2xl shadow-[0_6px_22px_rgba(33,29,25,0.03)] overflow-hidden">
                    <div className="px-4 sm:px-5 py-4 border-b border-[#E8E0D4] flex items-center justify-between gap-2">
                      <h2 className="text-sm font-semibold text-[#211D19] flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Low Stock Alerts</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => setActiveTab('inventory')}
                        className="min-h-[36px] px-3 text-[11px] font-semibold uppercase tracking-wider text-[#211D19] border border-[#E8E0D4] hover:border-[#C6A15B] hover:bg-[#FAF8F4] rounded-lg shrink-0"
                      >
                        Inventory
                      </button>
                    </div>
                    <div className="divide-y divide-[#EEE9E1] text-xs">
                      {lowStockItems.slice(0, 6).map((item) => (
                        <div key={item.size_id} className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-medium text-[#211D19] break-words">
                              {item.product_name} ({item.size_ml} ml)
                            </div>
                            <div className="text-slate-500 font-mono-tabular">{item.sku}</div>
                          </div>
                          <span className="font-mono-tabular font-semibold text-amber-700 shrink-0">
                            {item.stock_quantity} left
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. PRODUCTS */}
          {activeTab === 'products' && (
<AdminProductsPanel
  products={products}
  categories={categories}
  onRefresh={loadProducts}
/>          )}

          {/* 3. CATEGORIES */}
          {activeTab === 'categories' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-8 bg-white border border-[#E8E0D4] rounded-2xl overflow-x-auto min-w-0">
                <table className="w-full min-w-[540px] text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[#E8E0D4] bg-[#FAF8F4] text-xs uppercase text-slate-500">
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Gender</th>
                      <th className="py-3 px-4">Season</th>
                      <th className="py-3 px-4 text-right">Products</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {categories.map((c) => (
                      <tr key={c.id} className="hover:bg-[#FAF8F4]">
                        <td className="py-3 px-4 font-medium text-[#211D19]">{c.name}</td>
                        <td className="py-3 px-4 text-xs uppercase text-slate-600">{c.gender}</td>
                        <td className="py-3 px-4 text-xs uppercase text-slate-600">
                          {String(c.season ?? 'all_season').replace(/_/g, ' ')}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-xs text-slate-700">
                          {c.product_count ?? 0}
                        </td>
                        <td className="py-3 px-4 text-right space-x-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatId(c.id);
                              setCatName(c.name);
                              setCatGender(c.gender);
                              setCatSeason(c.season);
                              setCatDesc(c.description);
                              setCatImageUrl(c.image_url || '');
                            }}
                            className="min-h-[36px] px-1.5 text-xs text-slate-700 hover:text-[#211D19] underline"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteCategory(c)}
                            className="min-h-[36px] px-1.5 text-xs text-red-700 hover:underline"
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <form
                onSubmit={handleSaveCategory}
                className="lg:col-span-4 bg-white border border-[#E8E0D4] rounded-2xl p-5 sm:p-6 space-y-4 text-sm"
              >
                <h2 className="font-semibold text-[#211D19]">
                  {editingCatId ? 'Edit Category' : 'New Category'}
                </h2>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Category Name</label>
                  <input
                    type="text"
                    required
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 text-base sm:text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Gender</label>
                    <select
                      value={catGender}
                      onChange={(e) => setCatGender(e.target.value as 'men' | 'women' | 'unisex')}
                      className="w-full min-h-[44px] px-3 py-2 border border-slate-300 bg-white text-base sm:text-sm"
                    >
                      <option value="men">Men</option>
                      <option value="women">Women</option>
                      <option value="unisex">Unisex</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">Season</label>
                    <select
                      value={catSeason}
                      onChange={(e) =>
                        setCatSeason(
                          e.target.value as 'summer' | 'winter' | 'all_season' | 'womens_collection'
                        )
                      }
                      className="w-full min-h-[44px] px-3 py-2 border border-slate-300 bg-white text-base sm:text-sm"
                    >
                      <option value="summer">Summer</option>
                      <option value="winter">Winter</option>
                      <option value="all_season">All Season</option>
                      <option value="womens_collection">Women&apos;s Collection</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Description</label>
                  <textarea
                    rows={3}
                    value={catDesc}
                    onChange={(e) => setCatDesc(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 text-base sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Category Image URL</label>
                  <input
                    type="text"
                    value={catImageUrl}
                    onChange={(e) => setCatImageUrl(e.target.value)}
                    placeholder="/uploads/products/category-image.jpg"
                    className="w-full min-h-[44px] px-3 py-2 border border-slate-300 text-base sm:text-sm"
                  />
                  {catImageUrl && (
                    <img
                      src={catImageUrl}
                      alt="Category preview"
                      className="mt-3 h-24 w-full object-cover rounded-lg border border-[#E8E0D4]"
                    />
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    className="flex-1 min-h-[44px] rounded-xl py-2.5 bg-[#211D19] text-[#F5F0E8] text-xs uppercase tracking-wider font-medium hover:bg-[#342D26]"
                  >
                    {editingCatId ? 'Save Changes' : 'Create Category'}
                  </button>
                  {editingCatId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCatId(null);
                        setCatName('');
                        setCatDesc('');
                        setCatImageUrl('');
                      }}
                      className="min-h-[44px] rounded-xl px-4 py-2.5 border border-slate-300 text-xs"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            </div>
          )}

          {/* 4. ORDERS */}
          {activeTab === 'orders' && (
            <div className="space-y-5 sm:space-y-6">
              <section className="rounded-2xl border border-[#E8E0D4] bg-white p-3 sm:p-4 shadow-[0_3px_14px_rgba(33,29,25,0.035)]">
                <div className="flex items-center justify-end">
                  <select
                    value={orderStatusFilter}
                    onChange={(e) => {
                      setOrderStatusFilter(e.target.value);
                      setOrderPage(1);
                    }}
                    aria-label="Filter by order status"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5DED3] bg-[#FCFBF9] px-3 text-sm text-slate-700 outline-none focus:border-[#C6A15B] focus:ring-2 focus:ring-[#C6A15B]/15"
                  >
                    <option value="">All Order Statuses</option>
                    {ORDER_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </section>

              <section className="overflow-hidden rounded-2xl border border-[#E8E0D4] bg-white shadow-[0_4px_18px_rgba(33,29,25,0.04)]">
                <div className="flex flex-col gap-1 border-b border-[#EEE9E1] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                  <div className="text-sm font-semibold text-[#211D19]">Order Register</div>
                  <p className="text-[11px] text-slate-500">
                    {orders.length} orders on this page · EGP currency
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E8E0D4] bg-[#FAF8F4] text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                        <th className="px-4 py-3.5">Order & Date</th>
                        <th className="px-4 py-3.5">Customer</th>
                        <th className="px-4 py-3.5 text-right">Order Total</th>
                        <th className="px-4 py-3.5">Fulfillment Status</th>
                        <th className="px-4 py-3.5 text-right">Order File</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0ECE6]">
                      {orders.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="px-4 py-14 text-center">
                            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-[#F5F0E8] text-[#A58A5A]">
                              <ShoppingCart className="h-5 w-5" />
                            </div>
                            <p className="mt-3 text-sm font-medium text-[#211D19]">No orders found</p>
                            <p className="mt-1 text-xs text-slate-500">
                              Try adjusting your search or filters.
                            </p>
                          </td>
                        </tr>
                      ) : (
                        orders.map((ord) => {
                          const created = formatAdminDateTime(ord.created_at);
                          const statusMeta = orderStatusMeta(ord.status);
                          const StatusIcon = statusMeta.icon;
                          const closed = ord.status === 'Cancelled' || ord.status === 'Returned';

                          return (
                            <tr key={ord.id} className="group transition-colors hover:bg-[#FCFAF6]">
                              <td className="px-4 py-4 align-middle">
                                <button
                                  type="button"
                                  onClick={() => setDossierOrder({ id: ord.id, initial: ord })}
                                  className="font-mono-tabular text-xs font-semibold text-[#211D19] underline decoration-[#D9C9AC] underline-offset-4 transition hover:text-[#9A7A43]"
                                  title={`Open ${ord.order_number}`}
                                >
                                  {ord.order_number}
                                </button>
                                <div className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
                                  <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
                                  <span>{created.date}</span>
                                  <span className="text-slate-300">·</span>
                                  <Clock3 className="h-3.5 w-3.5 text-slate-400" />
                                  <span>{created.time}</span>
                                </div>
                              </td>
                              <td className="px-4 py-4 align-middle">
                                <div
                                  className="max-w-[210px] truncate text-sm font-medium text-[#211D19]"
                                  title={ord.customer_name}
                                >
                                  {ord.customer_name || 'Guest customer'}
                                </div>
                                <div className="mt-1 max-w-[220px] truncate text-[11px] text-slate-500">
                                  {[ord.customer_phone, ord.city].filter(Boolean).join(' · ') ||
                                    'Contact details unavailable'}
                                </div>
                              </td>
                              <td className="whitespace-nowrap px-4 py-4 text-right align-middle">
                                <div className="font-mono-tabular text-sm font-semibold text-[#211D19]">
                                  {formatEGP(ord.total_amount)}
                                </div>
                                <div className="mt-1 text-[10px] uppercase tracking-wider text-slate-400">
                                  Total Amount
                                </div>
                              </td>
                              <td className="px-4 py-4 align-middle">
                                <div className="flex flex-col items-start gap-2">
                                  <span
                                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold ${statusMeta.badge}`}
                                  >
                                    <StatusIcon className="h-3.5 w-3.5" />
                                    {ord.status}
                                  </span>
                                  <select
                                    value={ord.status}
                                    disabled={closed}
                                    onChange={(e) =>
                                      handleOrderStatusSelect(ord, e.target.value as OrderStatus)
                                    }
                                    aria-label={`Status for ${ord.order_number}`}
                                    title={
                                      closed
                                        ? 'Closed orders cannot be changed'
                                        : 'Update fulfillment status'
                                    }
                                    className={`min-h-[34px] max-w-[190px] rounded-md border px-2.5 py-1 text-xs outline-none transition focus:ring-2 focus:ring-[#C6A15B]/15 disabled:cursor-not-allowed disabled:opacity-55 ${statusMeta.select}`}
                                  >
                                    {ORDER_STATUSES.map((st) => (
                                      <option key={st} value={st}>
                                        {st}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              </td>
                              <td className="px-4 py-4 text-right align-middle">
                                <button
                                  type="button"
                                  onClick={() => setDossierOrder({ id: ord.id, initial: ord })}
                                  className="inline-flex min-h-[38px] items-center justify-center gap-2 rounded-lg border border-[#DCD2C2] bg-white px-3 text-[11px] font-semibold text-[#211D19] transition hover:border-[#C6A15B] hover:bg-[#F9F5ED]"
                                >
                                  <Package className="h-3.5 w-3.5 text-[#A58A5A]" />
                                  Dossier & Invoice
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {orderTotalPages > 1 && (
                <div className="flex flex-col gap-3 rounded-xl border border-[#E8E0D4] bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs text-slate-500">
                    Showing page <strong className="font-semibold text-[#211D19]">{orderPage}</strong> of{' '}
                    <strong className="font-semibold text-[#211D19]">{orderTotalPages}</strong>
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={orderPage <= 1}
                      onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                      className="min-h-[38px] rounded-lg border border-[#E5DED3] px-4 text-xs font-medium text-slate-700 transition hover:bg-[#FAF8F4] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={orderPage >= orderTotalPages}
                      onClick={() => setOrderPage((p) => Math.min(orderTotalPages, p + 1))}
                      className="min-h-[38px] rounded-lg border border-[#D6C7AD] bg-[#211D19] px-4 text-xs font-medium text-[#F5F0E8] transition hover:bg-[#342D26] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 5. CUSTOMERS */}
          {activeTab === 'customers' && (
            <div className="space-y-4">
              <div className="bg-white border border-[#E8E0D4] rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => {
                    setCustomerSearch(e.target.value);
                    setCustomerPage(1);
                  }}
                  placeholder="Search clients by name, email, or phone..."
                  className="w-full sm:w-80 min-h-[42px] px-3.5 py-2 border border-slate-300 text-sm"
                />
                <select
                  value={customerStatusFilter}
                  onChange={(e) => {
                    setCustomerStatusFilter(e.target.value as 'all' | 'active' | 'inactive');
                    setCustomerPage(1);
                  }}
                  className="min-h-[42px] px-3 border border-slate-300 bg-white text-xs"
                >
                  <option value="all">All Accounts</option>
                  <option value="active">Active Accounts</option>
                  <option value="inactive">Disabled Accounts</option>
                </select>
              </div>

              <div className="bg-white border border-[#E8E0D4] rounded-2xl overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm border-collapse">
                  <thead>
                    <tr className="border-b border-[#E8E0D4] bg-[#FAF8F4] text-xs uppercase text-slate-500">
                      <th className="py-3 px-4">Name</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Phone</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Orders</th>
                      <th className="py-3 px-4 text-right">Lifetime Value</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {customers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500 text-xs">
                          No registered customers match your filter.
                        </td>
                      </tr>
                    ) : (
                      customers.map((c) => (
                        <tr key={c.id} className="hover:bg-[#FAF8F4]">
                          <td className="py-3 px-4 font-medium text-[#211D19]">{c.full_name}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">{c.email}</td>
                          <td className="py-3 px-4 text-xs font-mono-tabular text-slate-600">
                            {c.phone || '—'}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <span
                              className={
                                c.is_active ? 'text-emerald-700 font-medium' : 'text-red-700 font-medium'
                              }
                            >
                              {c.is_active ? 'Active' : 'Disabled'}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono-tabular">{c.order_count}</td>
                          <td className="py-3 px-4 text-right font-mono-tabular">
                            {formatEGP(c.total_spent)}
                          </td>
                          <td className="py-3 px-4 text-right space-x-3 text-xs">
                            <button
                              type="button"
                              onClick={() => setEditingCustomer(c)}
                              className="min-h-[36px] px-1.5 text-slate-700 underline"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleViewCustomerOrders(c)}
                              className="min-h-[36px] px-1.5 text-[#211D19] underline"
                            >
                              Orders
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {customerTotalPages > 1 && (
                <div className="flex items-center justify-between text-xs bg-white border border-[#E8E0D4] rounded-xl px-4 py-3">
                  <span className="text-slate-500">
                    Page {customerPage} of {customerTotalPages}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={customerPage <= 1}
                      onClick={() => setCustomerPage((p) => Math.max(1, p - 1))}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-300 disabled:opacity-40"
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      disabled={customerPage >= customerTotalPages}
                      onClick={() => setCustomerPage((p) => Math.min(customerTotalPages, p + 1))}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-300 disabled:opacity-40"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. NOTIFICATIONS */}
          {activeTab === 'notifications' && (
            <AdminNotificationsPanel onOpenOrder={(id) => setDossierOrder({ id })} />
          )}


          {/* 7. INVENTORY */}
          {activeTab === 'inventory' && (
            <div className="space-y-6">

              {/*Inventory summary*/}
              <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-[#E8E0D4] bg-white p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500">
                    Active SKUs
                  </p>
                  <div className="mt-3 flex items-end justify-between">
                    <p className="text-3xl font-semibold tracking-tight text-[#211D19]">
                      {inventory.filter((row) => Number(row.is_active) === 1).length}
                    </p>
                    <span className="rounded-full bg-[#F5F0E8] px-2.5 py-1 text-[10px] font-semibold text-[#8B7044]">
                      Listed items
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Active product variants</p>
                </div>

                <div className="rounded-2xl border border-[#E8E0D4] bg-white p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500">
                    Total Units
                  </p>
                  <div className="mt-3 flex items-end justify-between">
                    <p className="text-3xl font-semibold tracking-tight text-[#211D19]">
                      {inventory
                        .filter((row) => Number(row.is_active) === 1)
                        .reduce(
                          (sum, row) => sum + Number(row.stock_quantity || 0),
                          0
                        )
                        .toLocaleString()}
                    </p>
                    <span className="rounded-full bg-[#F5F0E8] px-2.5 py-1 text-[10px] font-semibold text-[#8B7044]">
                      Bottles
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Available recorded quantities</p>
                </div>

                <div className="rounded-2xl border border-[#E8E0D4] bg-white p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500">
                    Low Stock
                  </p>
                  <div className="mt-3 flex items-end justify-between">
                    <p className="text-3xl font-semibold tracking-tight text-amber-700">
                      {inventory.filter(
                        (row) =>
                          Number(row.is_active) === 1 &&
                          Number(row.stock_quantity) > 0 &&
                          Number(row.stock_quantity) <=
                          Number(siteSettings?.low_stock_threshold ?? 8)
                      ).length}
                    </p>
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-700">
                      Attention
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    At or below {Number(siteSettings?.low_stock_threshold ?? 8)} units
                  </p>
                </div>

                <div className="rounded-2xl border border-[#E8E0D4] bg-white p-5">
                  <p className="text-[10px] font-semibold uppercase tracking-[.16em] text-slate-500">
                    Out of Stock
                  </p>
                  <div className="mt-3 flex items-end justify-between">
                    <p className="text-3xl font-semibold tracking-tight text-red-700">
                      {inventory.filter(
                        (row) =>
                          Number(row.is_active) === 1 &&
                          Number(row.stock_quantity) <= 0
                      ).length}
                    </p>
                    <span className="rounded-full bg-red-50 px-2.5 py-1 text-[10px] font-semibold text-red-700">
                      Unavailable
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Variants requiring restock</p>
                </div>
              </section>

              {/* Inventory table */}
              <section className="overflow-hidden rounded-2xl border border-[#E8E0D4] bg-white">
                <div className="border-b border-[#E8E0D4] p-5 sm:p-6">
                  <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#A48750]">
                        Stock control
                      </p>
                      <h3 className="mt-1 text-lg font-semibold text-[#211D19]">
                        Fragrance inventory
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Update quantities and add a note for every adjustment.
                      </p>
                    </div>

                    <div className="flex w-full flex-col gap-2 sm:flex-row lg:w-auto">
                      <input
                        type="search"
                        value={inventorySearch}
                        onChange={(e) => setInventorySearch(e.target.value)}
                        placeholder="Search fragrance or SKU..."
                        className="min-h-[42px] w-full rounded-xl border border-[#E8E0D4] bg-[#FAF8F4] px-3 text-sm text-[#211D19] outline-none transition placeholder:text-slate-400 focus:border-[#C6A15B] sm:w-64"
                      />

                      <select
                        value={inventoryFilter}
                        onChange={(e) => setInventoryFilter(e.target.value)}
                        className="min-h-[42px] rounded-xl border border-[#E8E0D4] bg-white px-3 text-xs text-[#211D19] outline-none focus:border-[#C6A15B]"
                      >
                        <option value="all">All stock</option>
                        <option value="healthy">Healthy</option>
                        <option value="low">Low stock</option>
                        <option value="out">Out of stock</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E8E0D4] bg-[#FAF8F4] text-[10px] font-semibold uppercase tracking-[.12em] text-slate-500">
                        <th className="px-5 py-4">Fragrance</th>
                        <th className="px-4 py-4">SKU</th>
                        <th className="px-4 py-4">Volume</th>
                        <th className="px-4 py-4">Availability</th>
                        <th className="px-4 py-4">Adjustment note</th>
                        <th className="px-4 py-4 text-right">Quantity</th>
                        <th className="px-5 py-4 text-right">Action</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#F0EBE3]">
                      {inventory.filter((row) => {
                        const query = inventorySearch.trim().toLowerCase();
                        const matchesSearch =
                          !query ||
                          String(row.product_name ?? '').toLowerCase().includes(query) ||
                          String(row.sku ?? '').toLowerCase().includes(query);

                        const qty = Number(row.stock_quantity ?? 0);
                        const threshold = Number(siteSettings?.low_stock_threshold ?? 8);
                        const isArchived = Number(row.is_active) !== 1;

                        const matchesFilter =
                          inventoryFilter === 'all' ||
                          (inventoryFilter === 'archived' && isArchived) ||
                          (!isArchived &&
                            ((inventoryFilter === 'out' && qty <= 0) ||
                              (inventoryFilter === 'low' &&
                                qty > 0 &&
                                qty <= threshold) ||
                              (inventoryFilter === 'healthy' && qty > threshold)));

                        return matchesSearch && matchesFilter;
                      }).length === 0 ? (
                        <tr>
                          <td colSpan={7} className="px-5 py-14 text-center">
                            <p className="text-sm font-medium text-[#211D19]">
                              No inventory items found
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Try another search term or stock filter.
                            </p>
                          </td>
                        </tr>
                      ) : (
                        inventory
                          .filter((row) => {
                            const query = inventorySearch.trim().toLowerCase();
                            const matchesSearch =
                              !query ||
                              String(row.product_name ?? '').toLowerCase().includes(query) ||
                              String(row.sku ?? '').toLowerCase().includes(query);

                            const qty = Number(row.stock_quantity ?? 0);
                            const threshold = Number(siteSettings?.low_stock_threshold ?? 8);
                            const isArchived = Number(row.is_active) !== 1;

                            const matchesFilter =
                              inventoryFilter === 'all' ||
                              (inventoryFilter === 'archived' && isArchived) ||
                              (!isArchived &&
                                ((inventoryFilter === 'out' && qty <= 0) ||
                                  (inventoryFilter === 'low' &&
                                    qty > 0 &&
                                    qty <= threshold) ||
                                  (inventoryFilter === 'healthy' && qty > threshold)));

                            return matchesSearch && matchesFilter;
                          })
                          .map((row) => {
                            const qty = Number(row.stock_quantity ?? 0);
                            const threshold = Number(siteSettings?.low_stock_threshold ?? 8);
                            const isArchived = Number(row.is_active) !== 1;
                            const isOut = qty <= 0;
                            const isLow = !isOut && qty <= threshold;

                            return (
                              <tr
                                key={row.size_id}
                                className={`transition hover:bg-[#FAF8F4]/80 ${isArchived ? 'bg-slate-50/60' : ''
                                  }`}
                              >
                                <td className="px-5 py-4">
                                  <p className="font-semibold text-[#211D19]">
                                    {row.product_name}
                                  </p>
                                  <p className="mt-1 text-[10px] uppercase tracking-wider text-slate-400">
                                    {isArchived ? 'Archived product' : 'Product variant'}
                                  </p>
                                </td>

                                <td className="px-4 py-4 font-mono-tabular text-xs text-slate-600">
                                  {row.sku || '—'}
                                </td>

                                <td className="px-4 py-4 text-xs font-medium text-[#211D19]">
                                  {row.size_ml} ml
                                </td>

                                <td className="px-4 py-4">
                                  {isArchived ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1.5 text-[10px] font-semibold text-slate-600">
                                      <span className="h-1.5 w-1.5 rounded-full bg-slate-500" />
                                      Archived
                                    </span>
                                  ) : isOut ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1.5 text-[10px] font-semibold text-red-700">
                                      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                                      Out of stock
                                    </span>
                                  ) : isLow ? (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1.5 text-[10px] font-semibold text-amber-700">
                                      <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                                      Low stock
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1.5 text-[10px] font-semibold text-emerald-700">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                      Healthy
                                    </span>
                                  )}
                                </td>

                                <td className="px-4 py-4">
                                  <input
                                    type="text"
                                    value={stockNotes[row.size_id] ?? ''}
                                    disabled={isArchived}
                                    onChange={(e) =>
                                      setStockNotes((prev) => ({
                                        ...prev,
                                        [row.size_id]: e.target.value,
                                      }))
                                    }
                                    placeholder={
                                      isArchived ? 'Archived product' : 'Restock / count note'
                                    }
                                    className="min-h-[38px] w-44 rounded-lg border border-[#E8E0D4] bg-[#FAF8F4] px-3 text-xs text-[#211D19] outline-none transition placeholder:text-slate-400 focus:border-[#C6A15B] disabled:cursor-not-allowed disabled:opacity-50"
                                  />
                                </td>

                                <td className="px-4 py-4 text-right">
                                  <input
                                    type="number"
                                    min={0}
                                    value={stockEdits[row.size_id] ?? String(row.stock_quantity)}
                                    disabled={isArchived}
                                    onChange={(e) =>
                                      setStockEdits((prev) => ({
                                        ...prev,
                                        [row.size_id]: e.target.value,
                                      }))
                                    }
                                    aria-label={`Stock for ${row.sku}`}
                                    className="min-h-[40px] w-24 rounded-lg border border-[#E8E0D4] bg-white px-3 text-right text-sm font-semibold text-[#211D19] outline-none transition focus:border-[#C6A15B] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-50"
                                  />
                                </td>

                                <td className="px-5 py-4 text-right">
                                  <button
                                    type="button"
                                    disabled={isArchived}
                                    onClick={() =>
                                      void handleUpdateInventory(row.size_id, row.stock_quantity)
                                    }
                                    className="min-h-[38px] rounded-lg bg-[#211D19] px-4 text-xs font-semibold text-[#F5F0E8] transition hover:bg-[#3A3027] disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    {isArchived ? 'Archived' : 'Update'}
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="flex flex-col gap-2 border-t border-[#E8E0D4] bg-[#FAF8F4] px-5 py-3 text-[11px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    Showing{' '}
                    {inventory.filter((row) => {
                      const query = inventorySearch.trim().toLowerCase();
                      const matchesSearch =
                        !query ||
                        String(row.product_name ?? '').toLowerCase().includes(query) ||
                        String(row.sku ?? '').toLowerCase().includes(query);

                      const qty = Number(row.stock_quantity ?? 0);
                      const threshold = Number(siteSettings?.low_stock_threshold ?? 8);
                      const isArchived = Number(row.is_active) !== 1;

                      const matchesFilter =
                        inventoryFilter === 'all' ||
                        (inventoryFilter === 'archived' && isArchived) ||
                        (!isArchived &&
                          ((inventoryFilter === 'out' && qty <= 0) ||
                            (inventoryFilter === 'low' &&
                              qty > 0 &&
                              qty <= threshold) ||
                            (inventoryFilter === 'healthy' && qty > threshold)));

                      return matchesSearch && matchesFilter;
                    }).length}{' '}
                    of {inventory.length} inventory items
                  </span>
                  <span>Stock changes are recorded in the movement audit log.</span>
                </div>
              </section>



              {/*Inventory movement history*/}
              <section className="overflow-hidden rounded-2xl border border-[#E8E0D4] bg-white">
                <div className="flex flex-col gap-2 border-b border-[#E8E0D4] p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-[.18em] text-[#A48750]">
                      Audit trail
                    </p>
                    <h3 className="mt-1 text-lg font-semibold text-[#211D19]">
                      Inventory movement history
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Historical adjustments and stock activity.
                    </p>
                  </div>
                  <span className="inline-flex w-fit rounded-full bg-[#F5F0E8] px-3 py-1.5 text-[10px] font-semibold text-[#8B7044]">
                    Latest {inventoryLogs.length} records
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-[#E8E0D4] bg-[#FAF8F4] text-[10px] font-semibold uppercase tracking-[.12em] text-slate-500">
                        <th className="px-5 py-3.5">Timestamp</th>
                        <th className="px-4 py-3.5">SKU / Product</th>
                        <th className="px-4 py-3.5">Reason</th>
                        <th className="px-4 py-3.5 text-right">Change</th>
                        <th className="px-4 py-3.5 text-right">Quantity trail</th>
                        <th className="px-5 py-3.5">Reference / Note</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#F0EBE3]">
                      {inventoryLogs.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-5 py-12 text-center">
                            <p className="font-medium text-[#211D19]">
                              No inventory movements recorded yet
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              Stock adjustments will appear here.
                            </p>
                          </td>
                        </tr>
                      ) : (
                        inventoryLogs.map((log) => (
                          <tr key={log.id} className="transition hover:bg-[#FAF8F4]">
                            <td className="whitespace-nowrap px-5 py-3.5 font-mono-tabular text-[11px] text-slate-500">
                              {String(log.created_at ?? '').slice(0, 16) || '—'}
                            </td>

                            <td className="px-4 py-3.5">
                              <p className="font-semibold text-[#211D19]">
                                {log.product_name || 'Archived product'}
                              </p>
                              <p className="mt-1 font-mono-tabular text-[10px] text-slate-400">
                                {log.sku || '—'}
                              </p>
                            </td>

                            <td className="px-4 py-3.5">
                              <span className="rounded-md bg-[#F5F0E8] px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-[#806943]">
                                {String(log.reason ?? 'unknown').replace(/_/g, ' ')}
                              </span>
                            </td>

                            <td
                              className={`px-4 py-3.5 text-right font-mono-tabular font-semibold ${log.change_qty > 0
                                ? 'text-emerald-700'
                                : log.change_qty < 0
                                  ? 'text-amber-700'
                                  : 'text-slate-500'
                                }`}
                            >
                              {log.change_qty > 0 ? `+${log.change_qty}` : log.change_qty}
                            </td>

                            <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono-tabular text-slate-600">
                              {log.previous_qty} → {log.new_qty}
                            </td>

                            <td className="max-w-[260px] px-5 py-3.5 text-slate-600">
                              <p className="break-words">
                                {log.order_number ? `${log.order_number} · ` : ''}
                                {log.note || '—'}
                              </p>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}



          {/* 9. SETTINGS */}
          {activeTab === 'settings' && siteSettings && (
            <div className="space-y-6">
              <section className="settings-hero p-6 sm:p-8">
                <div className="relative z-10 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
                  <div className="max-w-2xl">
                    <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#C6A15B]/35 bg-white/5 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[.2em] text-[#E5C783]">
                      <Settings className="h-3.5 w-3.5" /> Workspace preferences
                    </div>
                    <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                      Settings & preferences
                    </h1>
                    <p className="mt-2 max-w-xl text-sm leading-6 text-white/65">
                      Manage your administrator profile, NOVELLA brand identity and workspace appearance
                      from one place.
                    </p>
                  </div>
                  <div className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[.06] px-4 py-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#C6A15B] text-sm font-bold text-[#211D19]">
                      {(adminUser?.email?.[0] || 'A').toUpperCase()}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-[.16em] text-white/45">Signed in</p>
                      <p className="max-w-[220px] truncate text-sm font-medium text-white">
                        {adminUser?.email || 'Administrator'}
                      </p>
                    </div>
                    <ShieldCheck className="ml-2 h-4 w-4 shrink-0 text-[#D7B66F]" />
                  </div>
                </div>
              </section>

              <section className="grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_.85fr]">
                <div className="settings-panel p-5 sm:p-6">
                  <div className="mb-5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#211D19] text-[#D7B66F]">
                        <ShieldCheck className="h-5 w-5" />
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold text-[#211D19]">Administrator profile</h2>
                        <p className="mt-1 text-xs text-slate-500">
                          Account currently connected to this workspace
                        </p>
                      </div>
                    </div>
                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-emerald-700">
                      Active session
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-[#E8E0D4] bg-[#FBF9F5] p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-slate-500">
                        Account name
                      </p>
                      <p className="mt-2 break-words text-sm font-semibold text-[#211D19]">
                        {(adminUser as unknown as { fullName?: string; full_name?: string; name?: string; username?: string } | null)?.fullName ||
                          (adminUser as unknown as { full_name?: string } | null)?.full_name ||
                          (adminUser as unknown as { name?: string } | null)?.name ||
                          (adminUser as unknown as { username?: string } | null)?.username ||
                          (adminUser?.email ? adminUser.email.split('@')[0] : 'Administrator')}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E8E0D4] bg-[#FBF9F5] p-4">
                      <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-slate-500">
                        Email address
                      </p>
                      <p className="mt-2 break-all text-sm font-semibold text-[#211D19]">
                        {adminUser?.email || 'Not available'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E8E0D4] bg-[#FBF9F5] p-4 sm:col-span-2">
                      <p className="text-[10px] font-semibold uppercase tracking-[.14em] text-slate-500">
                        Store brand
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-3">
                        <p className="text-base font-semibold tracking-[.12em] text-[#211D19]">
                          {siteSettings.brand_name || 'NOVELLA'}
                        </p>
                        <span className="rounded-full bg-[#C6A15B]/15 px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9A773B]">
                          Brand identity
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="settings-panel p-5 sm:p-6">
                  <div className="mb-5 flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#C6A15B]/15 text-[#9A773B]">
                      {isDarkTheme ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-[#211D19]">Workspace appearance</h2>
                      <p className="mt-1 text-xs text-slate-500">
                        Choose the visual mode for your admin panel
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setIsDarkTheme(false)}
                      className={`group rounded-xl border p-3 text-left transition-all ${!isDarkTheme
                        ? 'border-[#C6A15B] bg-[#FBF9F5] ring-2 ring-[#C6A15B]/15'
                        : 'border-[#E8E0D4] bg-white hover:border-[#C6A15B]/50'
                        }`}
                    >
                      <span className="mb-3 flex h-16 overflow-hidden rounded-lg border border-slate-200 bg-[#F5F0E8] p-2">
                        <span className="w-1/4 rounded bg-[#211D19]" />
                        <span className="ml-2 flex-1 space-y-2">
                          <span className="block h-2 rounded bg-white" />
                          <span className="block h-5 rounded bg-white" />
                          <span className="block h-5 rounded bg-white" />
                        </span>
                      </span>
                      <span className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#211D19]">Light mode</span>
                        {!isDarkTheme && <CheckCircle2 className="h-4 w-4 text-[#A78343]" />}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsDarkTheme(true)}
                      className={`group rounded-xl border p-3 text-left transition-all ${isDarkTheme
                        ? 'border-[#C6A15B] bg-[#17191B] ring-2 ring-[#C6A15B]/15'
                        : 'border-[#E8E0D4] bg-white hover:border-[#C6A15B]/50'
                        }`}
                    >
                      <span className="mb-3 flex h-16 overflow-hidden rounded-lg border border-slate-700 bg-[#090a0b] p-2">
                        <span className="w-1/4 rounded bg-[#25292d]" />
                        <span className="ml-2 flex-1 space-y-2">
                          <span className="block h-2 rounded bg-[#343a40]" />
                          <span className="block h-5 rounded bg-[#202428]" />
                          <span className="block h-5 rounded bg-[#202428]" />
                        </span>
                      </span>
                      <span className="flex items-center justify-between">
                        <span className={`text-xs font-semibold ${isDarkTheme ? 'text-white' : 'text-[#211D19]'}`}>
                          Dark mode
                        </span>
                        {isDarkTheme && <CheckCircle2 className="h-4 w-4 text-[#D7B66F]" />}
                      </span>
                    </button>
                  </div>
                </div>
              </section>

              <div className="settings-panel flex flex-wrap gap-2 p-2.5 text-xs">
                {(
                  [
                    { id: 'coupons', label: `Coupons (${coupons.length})` },

                  ] as const
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSettingsSubTab(sub.id)}
                    className={`settings-tab min-h-[42px] px-4 py-2.5 font-semibold transition-colors ${settingsSubTab === sub.id
                      ? 'settings-tab-active bg-[#211D19] text-[#F5F0E8] shadow-sm'
                      : 'text-slate-600 hover:bg-[#F5F0E8] hover:text-[#211D19]'
                      }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              {settingsSubTab === 'coupons' && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-8 bg-white border border-[#E8E0D4] rounded-2xl overflow-x-auto min-w-0">
                    <table className="w-full min-w-[580px] text-left text-sm border-collapse">
                      <thead>
                        <tr className="border-b border-[#E8E0D4] bg-[#FAF8F4] text-xs uppercase text-slate-500">
                          <th className="py-3 px-4">Code</th>
                          <th className="py-3 px-4 text-right">Discount</th>
                          <th className="py-3 px-4 text-right">Min Order</th>
                          <th className="py-3 px-4">Expires</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
{coupons.map((c) => (
  <tr key={c.id} className="hover:bg-[#FAF8F4]">
    <td className="py-3 px-4 font-mono-tabular font-semibold text-[#211D19]">
      {c.code}
    </td>

    <td className="py-3 px-4 text-right font-mono-tabular">
      {c.discount_type === 'percentage'
        ? `${c.discount_value}%`
        : formatEGP(c.discount_value)}
    </td>

    <td className="py-3 px-4 text-right font-mono-tabular">
      {formatEGP(c.min_order_amount)}
    </td>

    <td className="py-3 px-4 text-xs text-slate-600 font-mono-tabular">
      {c.expiry_date
        ? String(c.expiry_date).slice(0, 10)
        : 'No Expiry'}
    </td>

    <td className="py-3 px-4 text-xs">
      <button
        type="button"
        onClick={() => void handleToggleCoupon(c)}
        className={`min-h-[36px] underline ${
          Number(c.status) === 1
            ? 'text-emerald-700 font-medium'
            : 'text-slate-500'
        }`}
      >
        {Number(c.status) === 1 ? 'Enabled' : 'Disabled'}
      </button>
    </td>

    <td className="py-3 px-4 text-right">
      <button
        type="button"
        onClick={() => handleDeleteCoupon(c)}
        aria-label={`Delete ${c.code}`}
        className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-500 hover:text-red-700"
      >
        <Trash2 className="w-4 h-4" />
      </button>
    </td>
  </tr>
))}
                      </tbody>
                    </table>
                  </div>

                  <form
                    onSubmit={handleCreateCoupon}
                    className="lg:col-span-4 bg-white border border-[#E8E0D4] rounded-2xl p-5 sm:p-6 space-y-4 text-sm"
                  >
                    <h2 className="font-semibold text-[#211D19]">Create Discount Code</h2>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">Coupon Code</label>
                      <input
                        type="text"
                        required
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        placeholder="NOVELLA25"
                        className="w-full min-h-[44px] px-3 py-2 border border-slate-300 font-mono-tabular uppercase text-base sm:text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">Discount %</label>
                        <input
                          type="number"
                          required
                          min={1}
                          max={90}
                          value={couponPct}
                          onChange={(e) => setCouponPct(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 border border-slate-300 font-mono-tabular text-base sm:text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">Min Order (EGP)</label>
                        <input
                          type="number"
                          min={0}
                          value={couponMin}
                          onChange={(e) => setCouponMin(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 border border-slate-300 font-mono-tabular text-base sm:text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-xs text-slate-600 mb-1">
                        Expiration Date (Optional)
                      </label>
                      <input
                        type="date"
                        value={couponExpiry}
                        onChange={(e) => setCouponExpiry(e.target.value)}
                        className="w-full min-h-[44px] px-3 py-2 border border-slate-300 text-base sm:text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full min-h-[44px] rounded-xl py-2.5 bg-[#211D19] text-[#F5F0E8] text-xs uppercase tracking-wider font-medium"
                    >
                      Create Coupon
                    </button>
                  </form>
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Order Dossier & Printable Invoice Modal */}
      {dossierOrder && (
        <AdminOrderDossierModal
          orderId={dossierOrder.id}
          initialOrder={dossierOrder.initial}
          onClose={() => setDossierOrder(null)}
          onUpdated={loadAll}
        />
      )}

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setEditingCustomer(null)} />
          <form
            onSubmit={handleSaveCustomer}
            className="relative z-10 w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white border border-slate-300 rounded-2xl p-5 sm:p-6 space-y-4 text-sm shadow-2xl"
          >
            <h3 className="text-lg font-semibold text-[#211D19]">Edit Customer</h3>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Full Name</label>
              <input
                type="text"
                required
                value={editingCustomer.full_name}
                onChange={(e) => setEditingCustomer({ ...editingCustomer, full_name: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 border border-slate-300 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Phone</label>
              <input
                type="text"
                value={editingCustomer.phone}
                onChange={(e) => setEditingCustomer({ ...editingCustomer, phone: e.target.value })}
                className="w-full min-h-[44px] px-3 py-2 border border-slate-300 text-base sm:text-sm"
              />
            </div>
            <label className="inline-flex items-center gap-2 min-h-[40px] text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(editingCustomer.is_active)}
                onChange={(e) =>
                  setEditingCustomer({ ...editingCustomer, is_active: e.target.checked ? 1 : 0 })
                }
                className="w-4 h-4"
              />
              <span>Account Active</span>
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="min-h-[44px] rounded-xl px-4 py-2 border border-slate-300 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl px-4 py-2 bg-[#211D19] text-[#F5F0E8] text-xs"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Customer Orders Modal */}
      {selectedCustomerOrders && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setSelectedCustomerOrders(null)}
          />
          <div className="relative z-10 w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white border border-slate-300 rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#E8E0D4] pb-3 gap-2">
              <h3 className="text-base font-semibold text-[#211D19] truncate">
                Orders for {selectedCustomerOrders.customer.full_name}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedCustomerOrders(null)}
                aria-label="Close customer orders"
                className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center text-slate-500 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {selectedCustomerOrders.orders.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">No orders placed by this client.</p>
            ) : (
              <div className="divide-y divide-slate-200 text-xs">
                {selectedCustomerOrders.orders.map((o) => (
                  <div key={o.id} className="py-3 flex justify-between items-center gap-3">
                    <div className="min-w-0">
                      <div className="font-mono-tabular font-semibold text-[#211D19] break-all">
                        {o.order_number}
                      </div>
                      <div className="text-slate-500">
                        {formatAdminDateTime(o.created_at).date} · {o.status}
                      </div>
                    </div>
                    <div className="font-mono-tabular font-semibold shrink-0">
                      {formatEGP(o.total_amount)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Global Confirmation Dialog */}
      {confirmDialog && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" onClick={() => setConfirmDialog(null)} />
          <div className="relative z-10 w-full max-w-md bg-white border border-slate-300 rounded-2xl shadow-2xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-[#211D19]">{confirmDialog.title}</h3>
            <p className="text-xs text-slate-600 leading-relaxed">{confirmDialog.message}</p>
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="min-h-[42px] rounded-xl px-4 border border-slate-300 text-xs text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void runConfirmAction()}
                className={`min-h-[42px] rounded-xl px-4 text-white text-xs font-medium disabled:opacity-50 ${confirmDialog.dangerous
                  ? 'bg-red-700 hover:bg-red-800'
                  : 'bg-slate-900 hover:bg-[#342D26]'
                  }`}
              >
                {confirmBusy ? 'Processing...' : confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}