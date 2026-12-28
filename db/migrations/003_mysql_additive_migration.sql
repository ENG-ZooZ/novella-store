CREATE TABLE IF NOT EXISTS migration_runs (
  id INT NOT NULL AUTO_INCREMENT,
  run_id CHAR(36) NOT NULL,
  source_name VARCHAR(50) NOT NULL,
  status ENUM('running','completed','failed','rolled_back') NOT NULL,
  started_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME NULL,
  summary_text TEXT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_migration_run_id (run_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS migration_id_map (
  source_system VARCHAR(20) NOT NULL,
  source_table VARCHAR(50) NOT NULL,
  source_id VARCHAR(100) NOT NULL,
  target_table VARCHAR(50) NOT NULL,
  target_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (source_system, source_table, source_id),
  UNIQUE KEY uq_migration_target (target_table, target_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS storefront_collections (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(120) NOT NULL,
  gender ENUM('men','women','unisex') NULL,
  season ENUM('summer','winter','all_season') NULL,
  description TEXT NULL,
  image_url VARCHAR(255) NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_storefront_collection_slug (slug),
  INDEX idx_storefront_collection_filter (is_active, gender, season, sort_order)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS guest_carts (
  id INT NOT NULL AUTO_INCREMENT,
  session_token VARCHAR(128) NOT NULL,
  coupon_code VARCHAR(50) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_guest_carts_session (session_token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS guest_cart_items (
  id INT NOT NULL AUTO_INCREMENT,
  guest_cart_id INT NOT NULL,
  variant_id INT NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_guest_cart_variant (guest_cart_id, variant_id),
  INDEX idx_guest_cart_variant_variant (variant_id),
  CONSTRAINT fk_guest_cart_items_cart FOREIGN KEY (guest_cart_id)
    REFERENCES guest_carts(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_guest_cart_items_variant FOREIGN KEY (variant_id)
    REFERENCES product_variants(id) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS guest_wishlists (
  id INT NOT NULL AUTO_INCREMENT,
  session_token VARCHAR(128) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_guest_wishlist_session (session_token)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS guest_wishlist_items (
  id INT NOT NULL AUTO_INCREMENT,
  guest_wishlist_id INT NOT NULL,
  product_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_guest_wishlist_product (guest_wishlist_id, product_id),
  INDEX idx_guest_wishlist_product (product_id),
  CONSTRAINT fk_guest_wishlist_items_wishlist FOREIGN KEY (guest_wishlist_id)
    REFERENCES guest_wishlists(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  CONSTRAINT fk_guest_wishlist_items_product FOREIGN KEY (product_id)
    REFERENCES products(id) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(120) NOT NULL,
  setting_value TEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id INT NOT NULL AUTO_INCREMENT,
  email VARCHAR(190) NOT NULL,
  status ENUM('active','unsubscribed') NULL DEFAULT NULL,
  subscribed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_newsletter_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS contact_messages (
  id INT NOT NULL AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(190) NOT NULL,
  subject VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  status ENUM('new','read','replied') NOT NULL DEFAULT 'new',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_contact_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS password_resets (
  id INT NOT NULL AUTO_INCREMENT,
  user_id INT NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_password_reset_token (token_hash),
  INDEX idx_password_reset_user (user_id),
  CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id)
    REFERENCES users(id) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_transactions (
  id INT NOT NULL AUTO_INCREMENT,
  order_id INT NOT NULL,
  provider ENUM('cod','paymob') NOT NULL,
  method ENUM('cod','card') NOT NULL,
  card_brand VARCHAR(30) NULL,
  amount DECIMAL(10,2) NOT NULL,
  currency VARCHAR(10) NOT NULL,
  status ENUM('initiated','pending','paid','failed','refunded','partially_refunded','voided') NOT NULL DEFAULT 'initiated',
  merchant_order_id VARCHAR(128) NULL,
  provider_order_id VARCHAR(128) NULL,
  provider_transaction_id VARCHAR(128) NULL,
  verified_via_webhook TINYINT(1) NOT NULL DEFAULT 0,
  admin_id INT NULL,
  error_message TEXT NULL,
  raw_payload_sanitized TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_payment_order (order_id),
  INDEX idx_payment_provider_order (provider_order_id),
  INDEX idx_payment_provider_transaction (provider_transaction_id),
  INDEX idx_payment_merchant_order (merchant_order_id),
  CONSTRAINT fk_payment_transaction_order FOREIGN KEY (order_id)
    REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_payment_transaction_admin FOREIGN KEY (admin_id)
    REFERENCES users(id) ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_audit_logs (
  id INT NOT NULL AUTO_INCREMENT,
  order_id INT NOT NULL,
  actor_type ENUM('system','customer','admin','webhook') NOT NULL,
  actor_id INT NULL,
  actor_email VARCHAR(190) NULL DEFAULT '',
  action VARCHAR(100) NOT NULL,
  old_status VARCHAR(40) NULL,
  new_status VARCHAR(40) NULL,
  old_payment_status VARCHAR(40) NULL,
  new_payment_status VARCHAR(40) NULL,
  note TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_order_audit_order (order_id),
  CONSTRAINT fk_order_audit_order FOREIGN KEY (order_id)
    REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_notifications (
  id INT NOT NULL AUTO_INCREMENT,
  order_id INT NOT NULL,
  channel ENUM('whatsapp','email','sms') NOT NULL,
  recipient VARCHAR(190) NOT NULL DEFAULT '',
  status_trigger VARCHAR(50) NOT NULL,
  template_name VARCHAR(100) NOT NULL DEFAULT '',
  message_body TEXT NOT NULL,
  provider VARCHAR(60) NOT NULL DEFAULT '',
  delivery_status ENUM('queued','sent','delivered','read','failed','skipped_unconfigured','skipped_no_consent') NOT NULL DEFAULT 'queued',
  provider_message_id VARCHAR(128) NULL,
  error_details TEXT NULL,
  attempt_count INT UNSIGNED NOT NULL DEFAULT 1,
  sent_at DATETIME NULL,
  delivered_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_order_notifications_order (order_id),
  INDEX idx_order_notifications_status (delivery_status),
  CONSTRAINT fk_order_notification_order FOREIGN KEY (order_id)
    REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS inventory_logs (
  id INT NOT NULL AUTO_INCREMENT,
  product_id INT NOT NULL,
  variant_id INT NULL,
  sku VARCHAR(100) NOT NULL DEFAULT '',
  change_qty INT NOT NULL,
  previous_qty INT UNSIGNED NOT NULL,
  new_qty INT UNSIGNED NOT NULL,
  reason ENUM('order_placed','order_cancelled','order_returned','admin_adjustment','product_created') NOT NULL,
  reference_order_id INT NULL,
  admin_id INT NULL,
  note TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  INDEX idx_inventory_product_created (product_id, created_at),
  INDEX idx_inventory_variant (variant_id),
  INDEX idx_inventory_reference_order (reference_order_id),
  CONSTRAINT fk_inventory_product FOREIGN KEY (product_id)
    REFERENCES products(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_inventory_variant FOREIGN KEY (variant_id)
    REFERENCES product_variants(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_inventory_order FOREIGN KEY (reference_order_id)
    REFERENCES orders(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  CONSTRAINT fk_inventory_admin FOREIGN KEY (admin_id)
    REFERENCES users(id) ON DELETE SET NULL ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
