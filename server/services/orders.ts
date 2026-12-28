import type { RowDataPacket } from 'mysql2/promise';
import { pool } from '../db.ts';

export const ALL_ORDER_STATUSES = [
  'Pending',
  'Confirmed',
  'Processing',
  'Shipped',
  'Out for Delivery',
  'Delivered',
  'Cancelled',
  'Returned',
] as const;

export type OrderStatus = (typeof ALL_ORDER_STATUSES)[number];

export interface OrderRow {
  id: number;
  order_number: string;
  user_id: number | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string;
  city: string;
  shipping_address: string;
  payment_method: 'cod' | 'online' | 'cash_on_delivery';
  payment_provider: 'cod' | 'paymob';
  payment_status: string;
  order_status: string;
  status: OrderStatus;
  subtotal: number;
  discount_amount: number;
  shipping_cost: number;
  shipping_fee: number;
  total_amount: number;
  currency: string | null;
  card_brand: string | null;
  idempotency_key: string | null;
  stock_restored: number;
  created_at: string;
  updated_at: string;
  [key: string]: unknown;
}

export function isValidOrderStatus(value: unknown): value is OrderStatus {
  return typeof value === 'string' && (ALL_ORDER_STATUSES as readonly string[]).includes(value);
}

export async function recordOrderAudit(params: {
  orderId: number;
  actorType: 'system' | 'customer' | 'admin' | 'webhook';
  actorId?: number | null;
  actorEmail?: string;
  action: string;
  oldStatus?: string | null;
  newStatus?: string | null;
  oldPaymentStatus?: string | null;
  newPaymentStatus?: string | null;
  note?: string;
}): Promise<void> {
  await pool.execute(
    `INSERT INTO order_audit_logs
     (order_id, actor_type, actor_id, actor_email, action,
      old_status, new_status, old_payment_status, new_payment_status, note)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.orderId,
      params.actorType,
      params.actorId ?? null,
      params.actorEmail ?? '',
      params.action,
      params.oldStatus ?? null,
      params.newStatus ?? null,
      params.oldPaymentStatus ?? null,
      params.newPaymentStatus ?? null,
      params.note ?? '',
    ]
  );
}

export async function transitionOrderStatus(params: {
  orderId: number;
  newStatus: OrderStatus;
  actorType: 'system' | 'customer' | 'admin' | 'webhook';
  actorId?: number | null;
  actorEmail?: string;
  note?: string;
}) {
  const statusMap: Record<OrderStatus, string> = {
    Pending: 'pending',
    Confirmed: 'confirmed',
    Processing: 'processing',
    Shipped: 'shipped',
    'Out for Delivery': 'out_for_delivery',
    Delivered: 'delivered',
    Cancelled: 'cancelled',
    Returned: 'returned',
  };
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [rows] = await connection.execute<RowDataPacket[]>(
      'SELECT * FROM orders WHERE id=? LIMIT 1',
      [params.orderId]
    );
    if (!rows.length) throw new Error('ORDER_NOT_FOUND');
    const order = rows[0];
    const oldStatusTitle: Record<string, string> = {
      pending: 'Pending',
      confirmed: 'Confirmed',
      processing: 'Processing',
      shipped: 'Shipped',
      out_for_delivery: 'Out for Delivery',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
      returned: 'Returned',
    };
    const oldStatus = oldStatusTitle[order.order_status] ?? 'Pending';
    let stockRestored = false;

    if ((params.newStatus === 'Cancelled' || params.newStatus === 'Returned') && Number(order.stock_restored) === 0) {
      const [items] = await connection.execute<RowDataPacket[]>(
        'SELECT variant_id, quantity FROM order_items WHERE order_id=?',
        [order.id]
      );
      for (const item of items) {
        if (!item.variant_id) continue;
        await connection.execute(
          'UPDATE product_variants SET stock_quantity=stock_quantity+? WHERE id=?',
          [item.quantity, item.variant_id]
        );
      }
      await connection.execute(
        'UPDATE orders SET stock_restored=1 WHERE id=?',
        [order.id]
      );
      stockRestored = true;
    }

    await connection.execute(
      'UPDATE orders SET order_status=?, updated_at=CURRENT_TIMESTAMP WHERE id=?',
      [statusMap[params.newStatus], order.id]
    );
    await connection.execute(
      `INSERT INTO order_audit_logs
       (order_id, actor_type, actor_id, actor_email, action,
        old_status, new_status, note)
       VALUES (?, ?, ?, ?, 'status_changed', ?, ?, ?)`,
      [
        order.id,
        params.actorType,
        params.actorId ?? null,
        params.actorEmail ?? '',
        oldStatus,
        params.newStatus,
        params.note ?? `Status changed to ${params.newStatus}`,
      ]
    );
    await connection.commit();
    const [freshRows] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM orders WHERE id=? LIMIT 1',
      [order.id]
    );
    return {
      order: { ...freshRows[0], status: params.newStatus },
      changed: oldStatus !== params.newStatus,
      oldStatus,
      stockRestored,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
