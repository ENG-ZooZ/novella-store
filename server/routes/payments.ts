import { Router } from 'express';
import type { RowDataPacket, ResultSetHeader } from 'mysql2/promise';
import { pool } from '../db.ts';
import {
  type AuthenticatedRequest,
  createRateLimiter,
  optionalCustomerAuth,
  resolvePublicBaseUrl,
} from '../security.ts';
import {
  createPaymobCardSession,
  getPaymobConfigurationStatus,
  normalizeCardBrand,
  verifyPaymobHmac,
} from '../services/paymob.ts';
import type { OrderRow } from '../services/orders.ts';

export const paymentsRouter = Router();
const webhookLimiter = createRateLimiter({ windowMs: 60 * 1000, max: 120, keyPrefix: 'paymob_webhook' });

async function getSettingsMap(): Promise<Record<string, string>> {
  const [rows] = await pool.execute<RowDataPacket[]>('SELECT setting_key, setting_value FROM settings');
  const map: Record<string, string> = {};
  for (const row of rows) map[row.setting_key] = row.setting_value;
  return map;
}

paymentsRouter.get('/config', async (_req, res) => {
  const settings = await getSettingsMap();
  const paymob = getPaymobConfigurationStatus();
  res.json({
    onlinePaymentEnabled: paymob.configured && settings.online_card_enabled !== 'false',
    codEnabled: settings.cod_enabled !== 'false',
    paymob,
  });
});

paymentsRouter.post('/paymob/session', webhookLimiter, optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const orderNumber = typeof req.body?.orderNumber === 'string' ? req.body.orderNumber.trim() : '';
  if (!orderNumber) {
    res.status(400).json({ error: 'Order number is required.' });
    return;
  }
  const [orders] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM orders WHERE order_number=? LIMIT 1',
    [orderNumber]
  );
  const order = orders[0];
  if (!order) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const isOwner =
    req.auth?.role === 'customer' &&
    String(order.user_id ?? '') === String(req.auth.sub);

  const emailMatches = typeof req.body?.email === 'string'
    && req.body.email.trim().toLowerCase() === String(order.customer_email ?? '').trim().toLowerCase();

  if (!isOwner && !emailMatches) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  if (
    order.payment_status === 'paid' ||
    ['cancelled', 'returned'].includes(String(order.order_status).toLowerCase())
  ) {
    res.status(409).json({ error: 'This order is not eligible for another payment attempt.' });
    return;
  }

  if (!['pending', 'failed', 'unpaid'].includes(String(order.payment_status).toLowerCase())) {
    res.status(409).json({ error: 'This order cannot be paid again.' });
    return;
  }
  const [items] = await pool.execute<RowDataPacket[]>(
    'SELECT product_name, size_ml, unit_price, quantity FROM order_items WHERE order_id=?',
    [order.id]
  );
  try {
    const session = await createPaymobCardSession({
      order: { ...order, status: 'Pending', order_number: order.order_number } as unknown as OrderRow,
      items: items.map((item) => ({
        product_name: item.product_name,
        size_ml: item.size_ml,
        unit_price: Number(item.unit_price),
        quantity: item.quantity,
      })),
      callbackBaseUrl: resolvePublicBaseUrl(req),
    });
    await pool.execute(
      `UPDATE orders
       SET payment_method='online', payment_provider='paymob',
           payment_status='pending', updated_at=CURRENT_TIMESTAMP
       WHERE id=?`,
      [order.id]
    );
    await pool.execute(
      `INSERT INTO payment_transactions
       (order_id, provider, method, amount, currency, status, merchant_order_id, provider_order_id)
       VALUES (?, 'paymob', 'card', ?, ?, 'initiated', ?, ?)`,
      [order.id, Number((session.amountCents / 100).toFixed(2)), session.currency, session.merchantOrderId, session.providerOrderId]
    );
    res.json({
      checkoutUrl: session.checkoutUrl,
      flow: session.flow,
      currency: session.currency,
      amountCents: session.amountCents,
    });
  } catch (error) {
    res.status(503).json({ error: error instanceof Error ? error.message : 'Paymob unavailable.' });
  }
});

paymentsRouter.post('/paymob/webhook', webhookLimiter, async (req, res) => {
  const body = (req.body ?? {}) as { obj?: Record<string, unknown>; hmac?: string };
  const obj = body.obj && typeof body.obj === 'object'
    ? body.obj
    : req.body as Record<string, unknown>;
  const hmac = typeof req.query.hmac === 'string'
    ? req.query.hmac
    : typeof body.hmac === 'string' ? body.hmac : '';
  if (!verifyPaymobHmac(obj, hmac)) {
    res.status(401).json({ error: 'Invalid Paymob HMAC.' });
    return;
  }

  const transactionId = obj.id !== undefined ? String(obj.id) : '';
  const orderObj = obj.order && typeof obj.order === 'object'
    ? obj.order as Record<string, unknown>
    : null;
  const merchantOrderId = typeof orderObj?.merchant_order_id === 'string'
    ? orderObj.merchant_order_id
    : '';
  const providerOrderId = orderObj?.id !== undefined ? String(orderObj.id) : '';
  let [orderRows] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM orders WHERE order_number=? LIMIT 1',
    [merchantOrderId]
  );
  if (!orderRows.length && providerOrderId) {
    const [txRows] = await pool.execute<RowDataPacket[]>(
      `SELECT order_id FROM payment_transactions
       WHERE provider_order_id=? ORDER BY id DESC LIMIT 1`,
      [providerOrderId]
    );
    if (txRows.length) {
      [orderRows] = await pool.execute<RowDataPacket[]>(
        'SELECT * FROM orders WHERE id=? LIMIT 1',
        [txRows[0].order_id]
      );
    }
  }
  if (!orderRows.length) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const order = orderRows[0];
  const isSuccess = obj.success === true || obj.success === 'true';
  const isPending = obj.pending === true || obj.pending === 'true';
  const isRefunded = obj.is_refunded === true || obj.is_refunded === 'true';
  const isVoided = obj.is_voided === true || obj.is_voided === 'true';
  const errorOccurred = obj.error_occured === true || obj.error_occured === 'true';
  const targetStatus = isRefunded
    ? 'refunded'
    : isVoided
      ? 'voided'
      : isSuccess && !isPending && !errorOccurred
        ? 'paid'
        : isPending
          ? 'pending'
          : 'failed';

  if (transactionId) {
    const [duplicates] = await pool.execute<RowDataPacket[]>(
      `SELECT id FROM payment_transactions
       WHERE provider_transaction_id=? AND status=? AND verified_via_webhook=1
       LIMIT 1`,
      [transactionId, targetStatus]
    );
    if (duplicates.length) {
      res.json({ received: true, duplicate: true, orderNumber: order.order_number, status: targetStatus });
      return;
    }
  }

  const source = obj.source_data && typeof obj.source_data === 'object'
    ? obj.source_data as Record<string, unknown>
    : {};
  const cardBrand = normalizeCardBrand(source.sub_type ?? obj['source_data.sub_type']);
  const amountCents = Number(obj.amount_cents || 0);
  const amount = amountCents > 0
    ? Number((amountCents / 100).toFixed(2))
    : Number(order.total_amount);
  const currency = typeof obj.currency === 'string' && obj.currency
    ? obj.currency.toUpperCase()
    : 'EGP';

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      `INSERT INTO payment_transactions
       (order_id, provider, method, card_brand, amount, currency, status,
        merchant_order_id, provider_order_id, provider_transaction_id,
        verified_via_webhook)
       VALUES (?, 'paymob', 'card', ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        order.id,
        cardBrand,
        amount,
        currency,
        targetStatus,
        order.order_number,
        providerOrderId || null,
        transactionId || null,
      ]
    );
    if (targetStatus === 'paid') {
      await connection.execute(
        `UPDATE orders
         SET payment_method='online', payment_provider='paymob', card_brand=?,
             payment_status='paid', payment_reference=?, paid_at=COALESCE(paid_at,CURRENT_TIMESTAMP),
             updated_at=CURRENT_TIMESTAMP
         WHERE id=?`,
        [cardBrand, transactionId || null, order.id]
      );
      if (order.order_status === 'pending') {
        await connection.execute(
          `UPDATE orders SET order_status='confirmed', updated_at=CURRENT_TIMESTAMP WHERE id=?`,
          [order.id]
        );
      }
    } else if (targetStatus === 'refunded' || targetStatus === 'voided') {
      await connection.execute(
        `UPDATE orders SET payment_status='refunded', updated_at=CURRENT_TIMESTAMP WHERE id=?`,
        [order.id]
      );
    } else if (targetStatus === 'pending') {
      if (order.payment_status !== 'paid') {
        await connection.execute(
          `UPDATE orders SET payment_status='pending', card_brand=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
          [cardBrand, order.id]
        );
      }
    } else {
      if (order.payment_status !== 'paid') {
        await connection.execute(
          `UPDATE orders SET payment_status='failed', card_brand=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`,
          [cardBrand, order.id]
        );
      }
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  res.json({ received: true, orderNumber: order.order_number, paymentStatus: targetStatus });
});

paymentsRouter.get('/status/:orderNumber', optionalCustomerAuth, async (req: AuthenticatedRequest, res) => {
  const [orders] = await pool.execute<RowDataPacket[]>(
    'SELECT * FROM orders WHERE order_number=? LIMIT 1',
    [req.params.orderNumber]
  );
  if (!orders.length) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }
  const order = orders[0];

  const authenticatedCustomerOwnsOrder =
    req.auth?.role === 'customer' &&
    String(order.user_id ?? '') === String(req.auth.sub);

  const suppliedEmail = typeof req.query.email === 'string'
    ? req.query.email.trim().toLowerCase()
    : '';

  const checkoutEmailMatches =
    !!suppliedEmail &&
    suppliedEmail === String(order.customer_email ?? '').trim().toLowerCase();

  if (!authenticatedCustomerOwnsOrder && !checkoutEmailMatches) {
    res.status(404).json({ error: 'Order not found.' });
    return;
  }

  const statusNames: Record<string, string> = {
    pending: 'Pending',
    confirmed: 'Confirmed',
    processing: 'Processing',
    shipped: 'Shipped',
    out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    returned: 'Returned',
  };
  res.json({
    paymentStatus: order.payment_status,
    orderStatus: statusNames[order.order_status] ?? order.order_status,
    cardBrand: order.card_brand,
  });
});
