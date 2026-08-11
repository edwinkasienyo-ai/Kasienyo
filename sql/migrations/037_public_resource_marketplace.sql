-- Public Resource Marketplace foundation
-- Aliases public_resource_customers / public_resource_orders for marketplace naming.
-- price_kes already lives on public_resource_library (see 035 + runtime ensureStoreSchema).

CREATE TABLE IF NOT EXISTS public_resource_users (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(255) NULL,
  mobile_number VARCHAR(30) NULL,
  email_verified TINYINT(1) NOT NULL DEFAULT 0,
  wallet_balance DECIMAL(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_pru_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS resource_purchases (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  resource_id BIGINT UNSIGNED NOT NULL,
  amount_kes DECIMAL(10,2) NOT NULL DEFAULT 0,
  status ENUM('pending','paid','failed','cancelled') NOT NULL DEFAULT 'pending',
  payment_method ENUM('mpesa','bank','wallet','free') NOT NULL DEFAULT 'mpesa',
  mpesa_receipt VARCHAR(64) NULL,
  bank_reference VARCHAR(64) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  paid_at DATETIME NULL,
  KEY idx_rp_user (user_id),
  KEY idx_rp_resource (resource_id),
  KEY idx_rp_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Backfill marketplace users from existing store customers when empty
INSERT INTO public_resource_users (id, email, password_hash, full_name, mobile_number, email_verified, wallet_balance, created_at)
SELECT c.id, c.email, c.password_hash, c.full_name, c.mobile_number, c.email_verified, c.wallet_balance, c.created_at
FROM public_resource_customers c
WHERE NOT EXISTS (SELECT 1 FROM public_resource_users LIMIT 1);

-- Backfill purchases from existing orders when empty
INSERT INTO resource_purchases (id, user_id, resource_id, amount_kes, status, payment_method, mpesa_receipt, bank_reference, created_at, paid_at)
SELECT o.id, o.customer_id, o.resource_id, o.amount_kes, o.status, o.payment_method, o.mpesa_receipt, o.bank_reference, o.created_at, o.paid_at
FROM public_resource_orders o
WHERE NOT EXISTS (SELECT 1 FROM resource_purchases LIMIT 1);
