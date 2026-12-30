
import assert from 'node:assert/strict';
import http from 'node:http';
import test, { after, before } from 'node:test';

// ============================================================
// TEST DATABASE SAFETY
// These variables MUST be set before importing server.ts/db.ts.
// Tests must NEVER connect to the real novella_store database.
// ============================================================

process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'novella_test';

process.env.NOVELLA_NO_LISTEN = 'true';
process.env.DISABLE_RATE_LIMIT = 'true';
process.env.PAYMOB_HMAC_SECRET = 'test_paymob_hmac_secret_12345';
process.env.ADMIN_PASSCODE = 'test_admin_passcode_123';

const TEST_PRODUCT_A = 'novella-test-cart-product';
const TEST_PRODUCT_B = 'novella-test-paymob-product';

// Use one unique customer email throughout this test run.
const TEST_CUSTOMER_EMAIL = `layla-${Date.now()}-${Math.random()
  .toString(36)
  .slice(2, 8)}@example.com`;

let server: http.Server;
let baseUrl = '';
let adminToken = '';
let customerToken = '';

type TestProduct = {
  id: number;
  name: string;
  slug?: string;
  is_active?: number;
  sizes: Array<{
    size_ml: number;
    stock_quantity: number;
  }>;
};

type FinancialReport = {
  collectedRevenue: number;
  onlinePaidAmount: number;
  codCollectedAmount: number;
  visaRevenue: number;
  pendingCodAmount: number;
  refundedAmount: number;
};

async function api<T = Record<string, unknown>>(
  pathname: string,
  options: {
    method?: string;
    token?: string;
    sessionKey?: string;
    body?: unknown;
  } = {}
): Promise<{ status: number; data: T }> {
  const headers: Record<string, string> = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  if (options.sessionKey) {
    headers['X-Session-Token'] = options.sessionKey;
  }

  const res = await fetch(`${baseUrl}${pathname}`, {
    method: options.method ?? 'GET',
    headers,
    body:
      options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });

  const data = (await res.json().catch(() => ({}))) as T;

  return {
    status: res.status,
    data,
  };
}

// ============================================================
// TEST FIXTURE RECOVERY
// Restore the dedicated cart fixture if a previous interrupted
// test run left it archived. Never touches real store products.
// ============================================================

async function findPublicTestProduct(
  slug: string
): Promise<TestProduct> {
  // Find the fixture through the admin endpoint first.
  const adminResponse = await api<{
    products: TestProduct[];
  }>('/api/admin/products', {
    token: adminToken,
  });

  assert.equal(
    adminResponse.status,
    200,
    `Admin products request failed: ${JSON.stringify(
      adminResponse.data
    )}`
  );

  const adminProduct = adminResponse.data.products.find(
    (item) => item.slug === slug
  );

  assert.ok(
    adminProduct,
    `Test product "${slug}" was not found in the admin product list.`
  );

  // Recover the fixture if a previous test run left it inactive.
  if (adminProduct.is_active !== 1) {
    const restoreResponse = await api<{
      restored: boolean;
    }>(`/api/admin/products/${adminProduct.id}/restore`, {
      method: 'POST',
      token: adminToken,
    });

    assert.equal(
      restoreResponse.status,
      200,
      `Could not restore test product "${slug}": ${JSON.stringify(
        restoreResponse.data
      )}`
    );

    assert.equal(restoreResponse.data.restored, true);
  }

  // Retrieve the fixture from the public store after restoration.
  const response = await api<{
    products: TestProduct[];
  }>('/api/products');

  assert.equal(response.status, 200);

  const product = response.data.products.find(
    (item) => item.slug === slug
  );

  assert.ok(
    product,
    `Test product "${slug}" was not found in the public product list after restoration.`
  );

  return product;
}

async function findAdminTestProduct(
  slug: string
): Promise<TestProduct> {
  const response = await api<{
    products: TestProduct[];
  }>('/api/admin/products', {
    token: adminToken,
  });

  assert.equal(response.status, 200);

  const product = response.data.products.find(
    (item) => item.slug === slug
  );

  assert.ok(
    product,
    `Test product "${slug}" was not found in the admin product list.`
  );

  assert.equal(product.is_active, 1);

  return product;
}

async function getFinancialReport(): Promise<FinancialReport> {
  const response = await api<{
    report: FinancialReport;
  }>('/api/admin/reports/financial?range=all', {
    token: adminToken,
  });

  assert.equal(
    response.status,
    200,
    `Financial report request failed: ${JSON.stringify(response.data)}`
  );

  return response.data.report;
}

before(async () => {
  // Import only AFTER setting NODE_ENV and DB_NAME.
  const { createNovellaApp } = await import('../novella-server.ts');

  const app = await createNovellaApp({
    skipFrontend: true,
  });

  await new Promise<void>((resolve, reject) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();

      if (!addr || typeof addr === 'string') {
        reject(new Error('Could not determine test server address.'));
        return;
      }

      baseUrl = `http://127.0.0.1:${addr.port}`;

      resolve();
    });

    server.once('error', reject);
  });
});

after(async () => {
  if (server) {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });
  }

  // Always close the MySQL pool.
  const { closeDatabase } = await import('../server/db.ts');

  await closeDatabase();
});

test('1. Admin first-run setup, auth enforcement, and RBAC boundary', async () => {
  const unauthRes = await api('/api/admin/stats');

  assert.equal(unauthRes.status, 401);

  const statusRes = await api<{
    needsSetup: boolean;
  }>('/api/admin/auth/status');

  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.needsSetup, false);

  const loginRes = await api<{
    token: string;
    admin: {
      email: string;
      role: string;
    };
  }>('/api/admin/auth/login', {
    method: 'POST',
    body: {
      email: 'test-admin@novella.local',
      password: 'test_admin_passcode_123',
    },
  });

  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.data.token);
  assert.equal(loginRes.data.admin.role, 'super_admin');

  adminToken = loginRes.data.token;

  const secondClaim = await api('/api/admin/auth/setup', {
    method: 'POST',
    body: {
      fullName: 'Attacker',
      email: 'hack@test.com',
      password: 'StrongPassword123!',
    },
  });

  assert.equal(secondClaim.status, 403);
});

test('2. Customer registration validation, login, and notification opt-in profile', async () => {
  const badReg = await api<{ error: string }>(
    '/api/auth/register',
    {
      method: 'POST',
      body: {
        fullName: 'Layla Mansour',
        email: TEST_CUSTOMER_EMAIL,
        phone: '123',
        password: 'Password123!',
      },
    }
  );

  assert.equal(badReg.status, 400);

  const goodReg = await api<{
    token: string;
    user: {
      email: string;
      whatsappOptIn: boolean;
    };
  }>('/api/auth/register', {
    method: 'POST',
    body: {
      fullName: 'Layla Mansour',
      email: TEST_CUSTOMER_EMAIL,
      phone: '+20 100 555 0199',
      password: 'Password123!',
    },
  });

  assert.equal(
    goodReg.status,
    201,
    `Customer registration failed: ${JSON.stringify(goodReg.data)}`
  );

  assert.ok(goodReg.data.token);
  assert.equal(goodReg.data.user.email, TEST_CUSTOMER_EMAIL);

  customerToken = goodReg.data.token;

  const customerToAdmin = await api('/api/admin/orders', {
    token: customerToken,
  });

  assert.equal(customerToAdmin.status, 403);

  const profRes = await api<{
    user: {
      whatsappOptIn: boolean;
      smsOptIn: boolean;
    };
  }>('/api/auth/profile', {
    method: 'PUT',
    token: customerToken,
    body: {
      fullName: 'Layla Mansour',
      phone: '+201005550199',
      whatsappOptIn: true,
      smsOptIn: false,
      emailOptIn: true,
    },
  });

  assert.equal(profRes.status, 200);
  assert.equal(profRes.data.user.whatsappOptIn, true);
  assert.equal(profRes.data.user.smsOptIn, false);
});

test('3. Product CRUD validation rejects negative/invalid prices and safely deletes unreferenced products', async () => {
  const invalidSale = await api<{ error: string }>(
    '/api/admin/products',
    {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Invalid Fragrance',
        description: 'Should fail sale price validation',
        price: 100,
        salePrice: 120,
        gender: 'unisex',
        season: 'all_season',
      },
    }
  );

  assert.equal(invalidSale.status, 400);

  const invalidStock = await api<{ error: string }>(
    '/api/admin/products',
    {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Invalid Stock Fragrance',
        description: 'Should fail stock validation',
        price: 150,
        gender: 'men',
        season: 'winter',
        sizes: [
          {
            size_ml: 50,
            price: 150,
            sale_price: null,
            stock_quantity: -3,
          },
        ],
      },
    }
  );

  assert.equal(invalidStock.status, 400);

  const created = await api<{ id: number }>(
    '/api/admin/products',
    {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Saffron Reserve Extrait',
        description:
          'Deep smoky saffron and dark labdanum extrait de parfum.',
        price: 220,
        salePrice: 195,
        gender: 'unisex',
        season: 'winter',
        fragranceFamily: 'Amber',
        sizes: [
          {
            size_ml: 30,
            price: 140,
            sale_price: null,
            stock_quantity: 5,
          },
          {
            size_ml: 50,
            price: 220,
            sale_price: 195,
            stock_quantity: 4,
          },
          {
            size_ml: 100,
            price: 310,
            sale_price: null,
            stock_quantity: 2,
          },
        ],
      },
    }
  );

  assert.equal(
    created.status,
    201,
    `Product creation failed: ${JSON.stringify(created.data)}`
  );

  const newProductId = created.data.id;

  const unreferencedDelete = await api<{
    deleted: boolean;
    archived: boolean;
  }>(`/api/admin/products/${newProductId}`, {
    method: 'DELETE',
    token: adminToken,
  });

  assert.equal(unreferencedDelete.status, 200);
  assert.equal(unreferencedDelete.data.deleted, true);
});

test('4. Cart, overselling rejection, COD checkout, state machine, stock restoration and notifications', async () => {
  const sessionKey = 'test_session_cart_001';

  // Use a dedicated test fixture, never the first real store product.
  // The helper restores it if a previous interrupted run archived it.
  const product = await findPublicTestProduct(TEST_PRODUCT_A);

  const size50 = product.sizes.find(
    (size) => size.size_ml === 50
  );

  assert.ok(size50, 'Test cart product must have a 50ml variant.');

  const initialStock = size50.stock_quantity;

  assert.ok(
    initialStock >= 2,
    'Test cart product must have at least 2 bottles in stock.'
  );

  const oversell = await api<{ error: string }>(
    '/api/cart/items',
    {
      method: 'POST',
      sessionKey,
      body: {
        productId: product.id,
        sizeMl: 50,
        quantity: initialStock + 50,
      },
    }
  );

  assert.equal(oversell.status, 400);

  const added = await api<{
    itemCount: number;
    total: number;
  }>('/api/cart/items', {
    method: 'POST',
    sessionKey,
    body: {
      productId: product.id,
      sizeMl: 50,
      quantity: 2,
    },
  });

  assert.equal(added.status, 200);
  assert.equal(added.data.itemCount, 2);

  const unconfiguredOnline = await api<{ error: string }>(
    '/api/checkout',
    {
      method: 'POST',
      token: customerToken,
      sessionKey,
      body: {
        fullName: 'Layla Mansour',
        phone: '+201005550199',
        email: TEST_CUSTOMER_EMAIL,
        city: 'Cairo',
        address: '12 Zamalek Corniche, Cairo',
        paymentMethod: 'online',
        whatsappOptIn: true,
        emailOptIn: true,
      },
    }
  );

  assert.equal(unconfiguredOnline.status, 400);

  const checkoutRes = await api<{
    order: {
      id: number;
      order_number: string;
      status: string;
      payment_status: string;
      total_amount: number;
    };
  }>('/api/checkout', {
    method: 'POST',
    token: customerToken,
    sessionKey,
    body: {
      fullName: 'Layla Mansour',
      phone: '+201005550199',
      email: TEST_CUSTOMER_EMAIL,
      city: 'Cairo',
      address: '12 Zamalek Corniche, Cairo',
      paymentMethod: 'cod',
      whatsappOptIn: true,
      emailOptIn: true,
      smsOptIn: false,
    },
  });

  assert.equal(checkoutRes.status, 201);

  const order = checkoutRes.data.order;

  assert.equal(order.status, 'Pending');
  assert.equal(order.payment_status, 'unpaid');

  const afterStockRes = await api<{
    products: TestProduct[];
  }>('/api/products');

  const updatedProd = afterStockRes.data.products.find(
    (item) => item.id === product.id
  );

  assert.ok(updatedProd);

  assert.equal(
    updatedProd.sizes.find((size) => size.size_ml === 50)!
      .stock_quantity,
    initialStock - 2
  );

  for (const status of [
    'Confirmed',
    'Processing',
    'Shipped',
    'Out for Delivery',
    'Delivered',
  ] as const) {
    const transition = await api<{
      status: string;
      changed: boolean;
    }>(`/api/admin/orders/${order.id}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: {
        status,
      },
    });

    assert.equal(transition.status, 200);
    assert.equal(transition.data.status, status);
    assert.equal(transition.data.changed, true);
  }

  const dossierDelivered = await api<{
    order: {
      payment_status: string;
    };
    notifications: Array<{
      status_trigger: string;
      delivery_status: string;
    }>;
  }>(`/api/admin/orders/${order.id}`, {
    token: adminToken,
  });

  assert.equal(
    dossierDelivered.data.order.payment_status,
    'unpaid'
  );

  assert.ok(
    dossierDelivered.data.notifications.some(
      (notification) =>
        notification.status_trigger === 'Delivered'
    )
  );

  assert.ok(
    dossierDelivered.data.notifications.every(
      (notification) =>
        notification.delivery_status === 'skipped_unconfigured'
    )
  );

  const previewRes = await api<{
    messageBody: string;
  }>('/api/admin/notifications/preview', {
    method: 'POST',
    token: adminToken,
    body: {
      orderId: order.id,
      status: 'Out for Delivery',
    },
  });

  assert.equal(previewRes.status, 200);

  assert.ok(
    previewRes.data.messageBody.includes(order.order_number)
  );

  const unpaidReport = await api<{
    report: {
      collectedRevenue: number;
      pendingCodAmount: number;
    };
  }>('/api/admin/reports/financial?range=all', {
    token: adminToken,
  });

  assert.equal(unpaidReport.status, 200);

  assert.equal(
    Number(unpaidReport.data.report.collectedRevenue),
    0
  );

  assert.equal(
    Number(unpaidReport.data.report.pendingCodAmount),
    Number(order.total_amount)
  );

  const returnRes = await api<{
    status: string;
    stockRestored: boolean;
  }>(`/api/admin/orders/${order.id}/status`, {
    method: 'PATCH',
    token: adminToken,
    body: {
      status: 'Returned',
      note: 'Customer unopened seal return',
    },
  });

  assert.equal(returnRes.status, 200);
  assert.equal(returnRes.data.stockRestored, true);

  const invalidRes = await api<{ error: string }>(
    `/api/admin/orders/${order.id}/status`,
    {
      method: 'PATCH',
      token: adminToken,
      body: {
        status: 'Delivered',
      },
    }
  );

  assert.equal(invalidRes.status, 400);

  const restoredStock = await api<{
    products: TestProduct[];
  }>('/api/products');

  const restoredProduct = restoredStock.data.products.find(
    (item) => item.id === product.id
  );

  assert.ok(restoredProduct);

  assert.equal(
    restoredProduct.sizes.find((size) => size.size_ml === 50)!
      .stock_quantity,
    initialStock
  );

  // This archives only the dedicated test product.
  const archiveAttempt = await api<{
    deleted: boolean;
    archived: boolean;
  }>(`/api/admin/products/${product.id}`, {
    method: 'DELETE',
    token: adminToken,
  });

  assert.equal(archiveAttempt.status, 200);
  assert.equal(archiveAttempt.data.deleted, false);
  assert.equal(archiveAttempt.data.archived, true);

  // Restore the dedicated fixture so the next test run can reuse it.
  const restoreAttempt = await api<{
    restored: boolean;
  }>(`/api/admin/products/${product.id}/restore`, {
    method: 'POST',
    token: adminToken,
  });

  assert.equal(
    restoreAttempt.status,
    200,
    `Test product restore failed: ${JSON.stringify(restoreAttempt.data)}`
  );

  assert.equal(restoreAttempt.data.restored, true);
});

test('5. COD-only checkout, online payment rejection, COD collection and Financial Reports accuracy', async () => {
  const sessionKey = 'test_session_cod_only_002';

  // Capture existing test database totals before creating a new order.
  // This prevents old test orders/refunds from breaking repeated runs.
  const baseline = await getFinancialReport();

  const activeProd = await findAdminTestProduct(TEST_PRODUCT_B);

  const size50 = activeProd.sizes.find(
    (size) => size.size_ml === 50
  );

  assert.ok(size50, 'Test product needs a 50ml variant.');
  assert.ok(size50.stock_quantity >= 1);

  const cartAdd = await api('/api/cart/items', {
    method: 'POST',
    sessionKey,
    body: {
      productId: activeProd.id,
      sizeMl: 50,
      quantity: 1,
    },
  });

  assert.equal(cartAdd.status, 200);

  // Online payment must remain disabled while NOVELLA is COD-only.
  const onlineCheckout = await api<{
    error: string;
  }>('/api/checkout', {
    method: 'POST',
    token: customerToken,
    sessionKey,
    body: {
      fullName: 'Layla Mansour',
      phone: '+201005550199',
      email: TEST_CUSTOMER_EMAIL,
      city: 'Alexandria',
      address: '45 Stanley Corniche',
      paymentMethod: 'online',
    },
  });

  assert.equal(onlineCheckout.status, 400);
  assert.match(
    onlineCheckout.data.error,
    /Cash on Delivery/i
  );

  // The same cart should still be available for COD checkout.
  const codCheckout = await api<{
    order: {
      id: number;
      total_amount: number;
    };
  }>('/api/checkout', {
    method: 'POST',
    token: customerToken,
    sessionKey,
    body: {
      fullName: 'Layla Mansour',
      phone: '+201005550199',
      email: TEST_CUSTOMER_EMAIL,
      city: 'Giza',
      address: '88 Haram Plaza, Giza',
      paymentMethod: 'cod',
    },
  });

  assert.equal(
    codCheckout.status,
    201,
    `COD checkout failed: ${JSON.stringify(codCheckout.data)}`
  );

  const codOrder = codCheckout.data.order;

  assert.ok(codOrder.id);
  assert.ok(codOrder.total_amount > 0);

  // Revenue must not be collected before the COD order is collected.
  const collectRes = await api<{
    collected: boolean;
  }>(`/api/admin/orders/${codOrder.id}/collect-cod`, {
    method: 'POST',
    token: adminToken,
    body: {
      note: 'Collected by test courier',
    },
  });

  assert.equal(collectRes.status, 200);
  assert.equal(collectRes.data.collected, true);

  const financeRes = await api<{
    report: FinancialReport;
  }>('/api/admin/reports/financial?range=all', {
    token: adminToken,
  });

  assert.equal(financeRes.status, 200);

  // Online and Visa revenue must not increase in a COD-only store.
  assert.equal(
    Number(financeRes.data.report.onlinePaidAmount),
    Number(baseline.onlinePaidAmount)
  );

  assert.equal(
    Number(financeRes.data.report.visaRevenue),
    Number(baseline.visaRevenue)
  );

  // Only this newly collected COD order should increase these totals.
  assert.equal(
    Number(financeRes.data.report.codCollectedAmount),
    Number(baseline.codCollectedAmount) +
      Number(codOrder.total_amount)
  );

  assert.equal(
    Number(financeRes.data.report.collectedRevenue),
    Number(baseline.collectedRevenue) +
      Number(codOrder.total_amount)
  );

  // This order was collected immediately, so pending COD stays unchanged.
  assert.equal(
    Number(financeRes.data.report.pendingCodAmount),
    Number(baseline.pendingCodAmount)
  );

  // Refunding the collected COD order must remove its contribution
  // from collected revenue and add it to refunded amount.
  const refundRes = await api<{
    refunded: boolean;
  }>(`/api/admin/payments/${codOrder.id}/refund`, {
    method: 'POST',
    token: adminToken,
    body: {
      note: 'Cash refund issued',
    },
  });

  assert.equal(refundRes.status, 200);
  assert.equal(refundRes.data.refunded, true);

  const afterRefundFinance = await api<{
    report: {
      collectedRevenue: number;
      refundedAmount: number;
    };
  }>('/api/admin/reports/financial?range=all', {
    token: adminToken,
  });

  assert.equal(afterRefundFinance.status, 200);

  assert.equal(
    Number(afterRefundFinance.data.report.collectedRevenue),
    Number(baseline.collectedRevenue)
  );

  assert.equal(
    Number(afterRefundFinance.data.report.refundedAmount),
    Number(baseline.refundedAmount) +
      Number(codOrder.total_amount)
  );
});
