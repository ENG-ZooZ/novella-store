export interface FragranceNotes {
  top: string[];
  heart: string[];
  base: string[];
}

export interface ProductImage {
  id: number;
  product_id: number;
  image_url: string;
  alt_text: string;
  is_primary: number;
  sort_order: number;
}

export interface ProductSize {
  id: number;
  product_id: number;
  size_ml: number;
  price: number;
  sale_price: number | null;
  stock_quantity: number;
  sku: string;
}

export interface Product {
  id: number;
  category_id: number | null;
  category_name?: string;
  category_slug?: string;
  name: string;
  slug: string;
  brand: string;
  description: string;
  price: number;
  sale_price: number | null;
  gender: 'men' | 'women' | 'unisex';
  season: 'summer' | 'winter' | 'all_season';
  fragrance_family: string;
  fragrance_notes: FragranceNotes;
  sku: string;
  stock_quantity: number;
  is_featured: number;
  is_best_seller: number;
  is_new_arrival: number;
  is_active: number;
  sales_count: number;
  created_at: string;
  images: ProductImage[];
  sizes: ProductSize[];
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  gender: 'men' | 'women' | 'unisex';
  season: 'summer' | 'winter' | 'all_season' | 'womens_collection';
  description: string;
  image_url: string;
  sort_order: number;
  is_active: number;
  product_count?: number;
}

export interface CartItem {
  id: number;
  product_id: number;
  name: string;
  slug: string;
  brand: string;
  size_ml: number;
  quantity: number;
  unit_price: number;
  original_price: number;
  line_total: number;
  stock_quantity: number;
  image_url: string | null;
}

export interface CartState {
  items: CartItem[];
  itemCount: number;
  subtotal: number;
  discountAmount: number;
  shippingFee: number;
  freeShippingThreshold: number;
  total: number;
  coupon: { code: string; discount_percent: number } | null;
}

export interface UserProfile {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  whatsappOptIn?: boolean;
  smsOptIn?: boolean;
  emailOptIn?: boolean;
  createdAt?: string;
}

export interface CustomerAddress {
  id: number;
  label: string;
  full_name: string;
  phone: string;
  city: string;
  street_address: string;
  notes: string;
  is_default: number;
}

export interface OrderItem {
  id: number;
  order_id: number;
  product_id: number | null;
  product_name: string;
  size_ml: number;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export type OrderStatus =
  | 'Pending'
  | 'Confirmed'
  | 'Processing'
  | 'Shipped'
  | 'Out for Delivery'
  | 'Delivered'
  | 'Cancelled'
  | 'Returned';

export type PaymentStatus =
  | 'unpaid'
  | 'pending'
  | 'paid'
  | 'failed'
  | 'refunded'
  | 'partially_refunded';

export interface OrderAuditLog {
  id: number;
  order_id: number;
  actor_type: 'system' | 'customer' | 'admin' | 'webhook';
  actor_id: number | null;
  actor_email: string;
  action: string;
  old_status: string | null;
  new_status: string | null;
  old_payment_status: string | null;
  new_payment_status: string | null;
  note: string;
  created_at: string;
}

export interface PaymentTransaction {
  id: number;
  order_id: number;
  order_number?: string;
  customer_name?: string;
  customer_email?: string;
  order_status?: string;
  order_payment_status?: string;
  provider: 'cod' | 'paymob';
  method: 'cod' | 'card';
  card_brand: string | null;
  amount: number;
  currency: string;
  status: string;
  merchant_order_id: string | null;
  provider_order_id: string | null;
  provider_transaction_id: string | null;
  verified_via_webhook: number;
  error_message: string;
  created_at: string;
}

export interface OrderNotification {
  id: number;
  order_id: number;
  order_number?: string;
  customer_name?: string;
  current_order_status?: string;
  channel: 'whatsapp' | 'email' | 'sms';
  recipient: string;
  status_trigger: string;
  template_name: string;
  message_body: string;
  provider: string;
  delivery_status:
    | 'queued'
    | 'sent'
    | 'delivered'
    | 'read'
    | 'failed'
    | 'skipped_unconfigured'
    | 'skipped_no_consent';
  provider_message_id: string | null;
  error_details: string;
  attempt_count: number;
  sent_at: string | null;
  delivered_at: string | null;
  created_at: string;
}

export interface InventoryLog {
  id: number;
  product_id: number;
  product_name?: string;
  size_id: number | null;
  sku: string;
  change_qty: number;
  previous_qty: number;
  new_qty: number;
  reason: string;
  reference_order_id: number | null;
  order_number?: string | null;
  admin_id: number | null;
  note: string;
  created_at: string;
}

export interface Order {
  id: number;
  order_number: string;
  user_id: number | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  city: string;
  shipping_address: string;
  notes: string;
  payment_method: 'cod' | 'online';
  payment_provider?: 'cod' | 'paymob';
  card_brand?: string | null;
  payment_status: PaymentStatus;
  payment_reference?: string | null;
  paid_at?: string | null;
  cod_collected_at?: string | null;
  status: OrderStatus;
  subtotal: number;
  discount_amount: number;
  shipping_fee: number;
  total_amount: number;
  currency?: string;
  coupon_code: string | null;
  whatsapp_opt_in?: number;
  sms_opt_in?: number;
  email_opt_in?: number;
  tracking_url?: string;
  created_at: string;
  updated_at?: string;
  items: OrderItem[];
  auditLogs?: OrderAuditLog[];
}

export interface FinancialReport {
  totalOrders: number;
  confirmedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  returnedOrders: number;
  collectedRevenue: number;
  codCollectedAmount: number;
  onlinePaidAmount: number;
  visaRevenue: number;
  mastercardRevenue: number;
  pendingCodAmount: number;
  pendingOnlineAmount: number;
  failedTransactionsCount: number;
  refundedAmount: number;
  bestSellingProducts: Array<{
    product_id: number | null;
    product_name: string;
    units_sold: number;
    gross_sales: number;
  }>;
  lowStockProducts: Array<{
    size_id: number;
    size_ml: number;
    stock_quantity: number;
    sku: string;
    product_id: number;
    product_name: string;
  }>;
}

export interface AdminUser {
  id: number;
  fullName?: string;
  email: string;
  role: string;
}

export interface StoreSettings {
  brand_name: string;
  brand_slogan: string;
  hero_kicker: string;
  hero_heading: string;
  hero_description: string;
  hero_cta: string;
  hero_image: string;
  contact_email: string;
  contact_phone: string;
  contact_address: string;
  free_shipping_threshold: string;
  shipping_fee: string;
  story_title: string;
  story_body: string;
  story_image: string;
  show_best_sellers: string;
  show_new_arrivals: string;
  show_newsletter: string;
  currency_code?: string;
  currency_symbol?: string;
  cod_enabled?: string;
  online_card_enabled?: string;
  whatsapp_notifications_enabled?: string;
  email_notifications_enabled?: string;
  sms_notifications_enabled?: string;
  low_stock_threshold?: string;
  store_public_url?: string;
  [key: string]: string | undefined;
}
