-- NOVELLA Luxury Perfume E-Commerce Relational Schema Upgrade
-- Migration 002: Audit logs, payment transactions, customer notifications, inventory history, and operational indexes

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS migrations_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  migration_name TEXT NOT NULL UNIQUE,
  applied_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS order_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('system', 'customer', 'admin', 'webhook')),
  actor_id INTEGER DEFAULT NULL,
  actor_email TEXT DEFAULT '',
  action TEXT NOT NULL,
  old_status TEXT DEFAULT NULL,
  new_status TEXT DEFAULT NULL,
  old_payment_status TEXT DEFAULT NULL,
  new_payment_status TEXT DEFAULT NULL,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('cod', 'paymob')),
  method TEXT NOT NULL CHECK (method IN ('cod', 'card')),
  card_brand TEXT DEFAULT NULL,
  amount REAL NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'EGP',
  status TEXT NOT NULL DEFAULT 'initiated' CHECK (status IN ('initiated', 'pending', 'paid', 'failed', 'refunded', 'partially_refunded', 'voided')),
  merchant_order_id TEXT DEFAULT NULL,
  provider_order_id TEXT DEFAULT NULL,
  provider_transaction_id TEXT DEFAULT NULL,
  verified_via_webhook INTEGER NOT NULL DEFAULT 0,
  admin_id INTEGER DEFAULT NULL,
  error_message TEXT DEFAULT '',
  raw_payload_sanitized TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS order_notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('whatsapp', 'email', 'sms')),
  recipient TEXT NOT NULL DEFAULT '',
  status_trigger TEXT NOT NULL,
  template_name TEXT NOT NULL DEFAULT '',
  message_body TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT '',
  delivery_status TEXT NOT NULL DEFAULT 'queued' CHECK (delivery_status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'skipped_unconfigured', 'skipped_no_consent')),
  provider_message_id TEXT DEFAULT NULL,
  error_details TEXT DEFAULT '',
  attempt_count INTEGER NOT NULL DEFAULT 1,
  sent_at TEXT DEFAULT NULL,
  delivered_at TEXT DEFAULT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS inventory_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id INTEGER NOT NULL,
  size_id INTEGER DEFAULT NULL,
  sku TEXT NOT NULL DEFAULT '',
  change_qty INTEGER NOT NULL,
  previous_qty INTEGER NOT NULL,
  new_qty INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('order_placed', 'order_cancelled', 'order_returned', 'admin_adjustment', 'product_created')),
  reference_order_id INTEGER DEFAULT NULL,
  admin_id INTEGER DEFAULT NULL,
  note TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (size_id) REFERENCES product_sizes(id) ON DELETE SET NULL,
  FOREIGN KEY (reference_order_id) REFERENCES orders(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_order_audit_order ON order_audit_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_order ON payment_transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_provider_id ON payment_transactions(provider_transaction_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_merchant_order ON payment_transactions(merchant_order_id);
CREATE INDEX IF NOT EXISTS idx_notifications_order ON order_notifications(order_id);
CREATE INDEX IF NOT EXISTS idx_notifications_status ON order_notifications(delivery_status);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_product ON inventory_logs(product_id);
CREATE INDEX IF NOT EXISTS idx_inventory_logs_created ON inventory_logs(created_at);
