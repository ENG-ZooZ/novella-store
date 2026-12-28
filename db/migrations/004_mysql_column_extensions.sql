ALTER TABLE users
  ADD COLUMN updated_at TIMESTAMP NULL DEFAULT NULL,
  ADD COLUMN whatsapp_opt_in TINYINT(1) NULL DEFAULT NULL,
  ADD COLUMN sms_opt_in TINYINT(1) NULL DEFAULT NULL,
  ADD COLUMN email_opt_in TINYINT(1) NULL DEFAULT NULL,
  ADD COLUMN admin_role ENUM('super_admin','manager','editor') NULL DEFAULT NULL;

ALTER TABLE addresses
  ADD COLUMN label VARCHAR(60) NULL DEFAULT NULL,
  ADD COLUMN notes TEXT NULL;

ALTER TABLE products
  ADD COLUMN is_best_seller TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN sales_count INT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN collection_id INT NULL;

ALTER TABLE products
  ADD INDEX idx_products_collection (collection_id),
  ADD CONSTRAINT fk_products_collection
  FOREIGN KEY (collection_id) REFERENCES storefront_collections(id)
  ON DELETE SET NULL ON UPDATE RESTRICT;

ALTER TABLE product_images
  ADD COLUMN alt_text VARCHAR(255) NOT NULL DEFAULT '',
  ADD COLUMN sort_order INT UNSIGNED NOT NULL DEFAULT 0,
  ADD INDEX idx_product_images_sort (product_id, is_primary, sort_order);

ALTER TABLE orders
  ADD COLUMN customer_name VARCHAR(150) NULL,
  ADD COLUMN customer_phone VARCHAR(40) NULL,
  ADD COLUMN customer_email VARCHAR(190) NULL,
  ADD COLUMN city VARCHAR(100) NULL,
  ADD COLUMN shipping_address TEXT NULL,
  ADD COLUMN payment_provider ENUM('cod','paymob') NULL,
  ADD COLUMN card_brand VARCHAR(30) NULL,
  ADD COLUMN payment_reference VARCHAR(128) NULL,
  ADD COLUMN paid_at DATETIME NULL,
  ADD COLUMN cod_collected_by INT NULL,
  ADD COLUMN cod_collected_at DATETIME NULL,
  ADD COLUMN currency VARCHAR(10) NULL,
  ADD COLUMN coupon_code VARCHAR(60) NULL,
  ADD COLUMN idempotency_key VARCHAR(128) NULL,
  ADD COLUMN stock_restored TINYINT(1) NULL,
  ADD COLUMN whatsapp_opt_in TINYINT(1) NULL,
  ADD COLUMN sms_opt_in TINYINT(1) NULL,
  ADD COLUMN email_opt_in TINYINT(1) NULL,
  ADD COLUMN tracking_url VARCHAR(500) NULL,
  ADD INDEX idx_orders_customer_email (customer_email),
  ADD UNIQUE KEY uq_orders_idempotency (idempotency_key);

ALTER TABLE orders
  MODIFY COLUMN order_status ENUM(
    'pending',
    'confirmed',
    'processing',
    'shipped',
    'out_for_delivery',
    'delivered',
    'cancelled',
    'returned'
  ) NULL DEFAULT 'pending';
