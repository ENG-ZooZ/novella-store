import crypto from 'crypto';
import type { OrderRow } from './orders.ts';

export interface PaymobConfigStatus {
  configured: boolean;
  mode: 'test' | 'live';
  flow: 'unified_intention' | 'classic_iframe' | 'unconfigured';
  currency: string;
  exchangeRate: number;
  hmacConfigured: boolean;
  missingVars: string[];
}

export function getPaymobConfigurationStatus(): PaymobConfigStatus {
  const mode = (process.env.PAYMOB_MODE ?? 'test').trim().toLowerCase() === 'live' ? 'live' : 'test';
  const currency = ((process.env.PAYMOB_CURRENCY ?? 'EGP').trim() || 'EGP').toUpperCase();
  const rateRaw = Number(process.env.PAYMOB_EXCHANGE_RATE || 1);
  const exchangeRate = Number.isFinite(rateRaw) && rateRaw > 0 ? rateRaw : 1;

  const apiKey = (process.env.PAYMOB_API_KEY ?? '').trim();
  const secretKey = (process.env.PAYMOB_SECRET_KEY ?? '').trim();
  const publicKey = (process.env.PAYMOB_PUBLIC_KEY ?? '').trim();
  const integrationId = (process.env.PAYMOB_INTEGRATION_ID_CARD ?? '').trim();
  const iframeId = (process.env.PAYMOB_IFRAME_ID ?? '').trim();
  const hmacSecret = (process.env.PAYMOB_HMAC_SECRET ?? '').trim();

  const hasIntention = Boolean(secretKey && publicKey && integrationId && hmacSecret);
  const hasClassic = Boolean(apiKey && integrationId && iframeId && hmacSecret);

  const missingVars: string[] = [];
  if (!integrationId) missingVars.push('PAYMOB_INTEGRATION_ID_CARD');
  if (!hmacSecret) missingVars.push('PAYMOB_HMAC_SECRET');

  if (!hasIntention && !hasClassic) {
    if (!apiKey && !secretKey) missingVars.push('PAYMOB_API_KEY or PAYMOB_SECRET_KEY');
    if (secretKey && !publicKey) missingVars.push('PAYMOB_PUBLIC_KEY');
    if (apiKey && !iframeId) missingVars.push('PAYMOB_IFRAME_ID');
  }

  return {
    configured: hasIntention || hasClassic,
    mode,
    flow: hasIntention ? 'unified_intention' : hasClassic ? 'classic_iframe' : 'unconfigured',
    currency,
    exchangeRate,
    hmacConfigured: Boolean(hmacSecret),
    missingVars: Array.from(new Set(missingVars)),
  };
}

export interface PaymobCheckoutSession {
  flow: 'unified_intention' | 'classic_iframe';
  checkoutUrl: string;
  amountCents: number;
  currency: string;
  merchantOrderId: string;
  providerOrderId: string | null;
}

function splitCustomerName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: 'NOVELLA', lastName: 'Client' };
  if (parts.length === 1) return { firstName: parts[0], lastName: 'Client' };
  return { firstName: parts[0], lastName: parts.slice(1).join(' ') };
}

export async function createPaymobCardSession(params: {
  order: OrderRow;
  items: Array<{ product_name: string; size_ml: number; unit_price: number; quantity: number }>;
  callbackBaseUrl: string;
}): Promise<PaymobCheckoutSession> {
  const cfg = getPaymobConfigurationStatus();
  if (!cfg.configured) {
    throw new Error(
      `Paymob Egypt gateway is not fully configured. Missing: ${cfg.missingVars.join(', ')}`
    );
  }

  const amountCents = Math.max(100, Math.round(params.order.total_amount * cfg.exchangeRate * 100));
  const merchantOrderId = params.order.order_number;
  const { firstName, lastName } = splitCustomerName(params.order.customer_name);
  const integrationId = Number((process.env.PAYMOB_INTEGRATION_ID_CARD ?? '').trim());
  const redirectUrl = `${params.callbackBaseUrl.replace(/\/+$/, '')}/payment/callback?order=${encodeURIComponent(
    params.order.order_number
  )}`;
  const notificationUrl = `${params.callbackBaseUrl.replace(/\/+$/, '')}/api/payments/paymob/webhook`;

  if (cfg.flow === 'unified_intention') {
    const secretKey = (process.env.PAYMOB_SECRET_KEY ?? '').trim();
    const publicKey = (process.env.PAYMOB_PUBLIC_KEY ?? '').trim();

    const resp = await fetch('https://accept.paymob.com/v1/intention/', {
      method: 'POST',
      headers: {
        Authorization: `Token ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountCents,
        currency: cfg.currency,
        payment_methods: [integrationId],
        items: params.items.map((it) => ({
          name: `${it.product_name} (${it.size_ml}ml)`,
          amount: Math.max(1, Math.round(it.unit_price * cfg.exchangeRate * 100)),
          quantity: it.quantity,
        })),
        billing_data: {
          apartment: 'NA',
          first_name: firstName,
          last_name: lastName,
          street: params.order.shipping_address.slice(0, 120) || 'NA',
          building: 'NA',
          phone_number: params.order.customer_phone,
          city: params.order.city || 'Cairo',
          country: 'EG',
          email: params.order.customer_email,
          floor: 'NA',
          state: params.order.city || 'Cairo',
        },
        special_reference: merchantOrderId,
        notification_url: notificationUrl,
        redirection_url: redirectUrl,
      }),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      client_secret?: string;
      id?: string | number;
      intention_order_id?: number;
      detail?: string;
      message?: string;
    };

    if (!resp.ok || !data.client_secret) {
      throw new Error(data.detail || data.message || `Paymob Intention API failed (HTTP ${resp.status}).`);
    }

    const checkoutUrl = `https://accept.paymob.com/unifiedcheckout/?publicKey=${encodeURIComponent(
      publicKey
    )}&clientSecret=${encodeURIComponent(data.client_secret)}`;

    return {
      flow: 'unified_intention',
      checkoutUrl,
      amountCents,
      currency: cfg.currency,
      merchantOrderId,
      providerOrderId: data.intention_order_id ? String(data.intention_order_id) : data.id ? String(data.id) : null,
    };
  }

  // Classic 3-step Accept Egypt API (Auth -> Order -> Payment Key -> Iframe)
  const apiKey = (process.env.PAYMOB_API_KEY ?? '').trim();
  const iframeId = (process.env.PAYMOB_IFRAME_ID ?? '').trim();

  const authResp = await fetch('https://accept.paymob.com/api/auth/tokens', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: apiKey }),
  });
  const authData = (await authResp.json().catch(() => ({}))) as { token?: string; detail?: string };
  if (!authResp.ok || !authData.token) {
    throw new Error(authData.detail || `Paymob auth failed (HTTP ${authResp.status}).`);
  }

  const orderResp = await fetch('https://accept.paymob.com/api/ecommerce/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_token: authData.token,
      delivery_needed: false,
      amount_cents: amountCents,
      currency: cfg.currency,
      merchant_order_id: merchantOrderId,
      items: params.items.map((it) => ({
        name: `${it.product_name} (${it.size_ml}ml)`,
        amount_cents: Math.max(1, Math.round(it.unit_price * cfg.exchangeRate * 100)),
        quantity: it.quantity,
      })),
    }),
  });
  const orderData = (await orderResp.json().catch(() => ({}))) as { id?: number; message?: string };
  if (!orderResp.ok || !orderData.id) {
    throw new Error(orderData.message || `Paymob order registration failed (HTTP ${orderResp.status}).`);
  }

  const keyResp = await fetch('https://accept.paymob.com/api/acceptance/payment_keys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      auth_token: authData.token,
      amount_cents: amountCents,
      expiration: 3600,
      order_id: orderData.id,
      billing_data: {
        apartment: 'NA',
        email: params.order.customer_email,
        floor: 'NA',
        first_name: firstName,
        street: params.order.shipping_address.slice(0, 120) || 'NA',
        building: 'NA',
        phone_number: params.order.customer_phone,
        shipping_method: 'PKG',
        postal_code: 'NA',
        city: params.order.city || 'Cairo',
        country: 'EG',
        last_name: lastName,
        state: params.order.city || 'Cairo',
      },
      currency: cfg.currency,
      integration_id: integrationId,
      lock_order_when_paid: true,
    }),
  });
  const keyData = (await keyResp.json().catch(() => ({}))) as { token?: string; message?: string };
  if (!keyResp.ok || !keyData.token) {
    throw new Error(keyData.message || `Paymob payment key generation failed (HTTP ${keyResp.status}).`);
  }

  return {
    flow: 'classic_iframe',
    checkoutUrl: `https://accept.paymob.com/api/acceptance/iframes/${encodeURIComponent(
      iframeId
    )}?payment_token=${encodeURIComponent(keyData.token)}`,
    amountCents,
    currency: cfg.currency,
    merchantOrderId,
    providerOrderId: String(orderData.id),
  };
}

function asString(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  return String(v);
}

/**
 * Computes official Paymob Accept HMAC-SHA512 concatenated payload string
 * across the 20 standard transaction fields in alphabetical key order.
 */
export function buildPaymobHmacString(obj: Record<string, unknown>): string {
  const orderObj = (obj.order && typeof obj.order === 'object' ? obj.order : null) as Record<
    string,
    unknown
  > | null;
  const sourceObj = (obj.source_data && typeof obj.source_data === 'object'
    ? obj.source_data
    : null) as Record<string, unknown> | null;

  const fields = [
    asString(obj.amount_cents),
    asString(obj.created_at),
    asString(obj.currency),
    asString(obj.error_occured),
    asString(obj.has_parent_transaction),
    asString(obj.id),
    asString(obj.integration_id),
    asString(obj.is_3d_secure),
    asString(obj.is_auth),
    asString(obj.is_capture),
    asString(obj.is_refunded),
    asString(obj.is_standalone_payment),
    asString(obj.is_voided),
    asString(orderObj ? orderObj.id : obj.order),
    asString(obj.owner),
    asString(obj.pending),
    asString(sourceObj ? sourceObj.pan : obj['source_data.pan']),
    asString(sourceObj ? sourceObj.sub_type : obj['source_data.sub_type']),
    asString(sourceObj ? sourceObj.type : obj['source_data.type']),
    asString(obj.success),
  ];

  return fields.join('');
}

export function computePaymobHmac(obj: Record<string, unknown>, hmacSecret: string): string {
  const payload = buildPaymobHmacString(obj);
  return crypto.createHmac('sha512', hmacSecret).update(payload).digest('hex').toLowerCase();
}

export function verifyPaymobHmac(
  obj: Record<string, unknown>,
  receivedHmac: string,
  secretOverride?: string
): boolean {
  const secret = (secretOverride ?? process.env.PAYMOB_HMAC_SECRET ?? '').trim();
  if (!secret || !receivedHmac) return false;
  const expected = computePaymobHmac(obj, secret);
  const a = Buffer.from(expected, 'utf-8');
  const b = Buffer.from(receivedHmac.trim().toLowerCase(), 'utf-8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function normalizeCardBrand(subType: unknown): 'visa' | 'mastercard' | 'other' {
  const val = String(subType ?? '').trim().toLowerCase();
  if (val.includes('visa')) return 'visa';
  if (val.includes('master')) return 'mastercard';
  return 'other';
}

export async function refundPaymobTransaction(params: {
  transactionId: string;
  amountCents: number;
}): Promise<{ ok: boolean; refundTransactionId?: string; error?: string }> {
  const apiKey = (process.env.PAYMOB_API_KEY ?? '').trim();
  if (!apiKey) {
    return {
      ok: false,
      error: 'PAYMOB_API_KEY is required on the server to initiate an automated Paymob gateway refund.',
    };
  }
  if (!params.transactionId) {
    return {
      ok: false,
      error: 'Original Paymob transaction ID is missing for this order.',
    };
  }

  try {
    const authResp = await fetch('https://accept.paymob.com/api/auth/tokens', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey }),
    });
    const authData = (await authResp.json().catch(() => ({}))) as { token?: string; detail?: string };
    if (!authResp.ok || !authData.token) {
      return { ok: false, error: authData.detail || `Paymob auth failed (HTTP ${authResp.status}).` };
    }

    const refundResp = await fetch('https://accept.paymob.com/api/acceptance/void_refund/refund', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_token: authData.token,
        transaction_id: Number(params.transactionId),
        amount_cents: Math.max(1, Math.round(params.amountCents)),
      }),
    });
    const refundData = (await refundResp.json().catch(() => ({}))) as {
      id?: number;
      success?: boolean;
      message?: string;
      detail?: string;
    };

    if (!refundResp.ok || refundData.success === false) {
      return {
        ok: false,
        error: refundData.message || refundData.detail || `Paymob refund failed (HTTP ${refundResp.status}).`,
      };
    }

    return {
      ok: true,
      refundTransactionId: refundData.id ? String(refundData.id) : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network error during Paymob refund.',
    };
  }
}
