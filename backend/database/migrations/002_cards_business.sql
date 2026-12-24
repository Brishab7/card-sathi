-- Card Sathi Phase 3-4 core: businesses, cards, dynamic QR, catalogue,
-- enquiries, analytics, plans/subscriptions. MySQL 8 / MariaDB 10.4+, InnoDB.
-- Tenant rule: every tenant table carries organization_id and
-- UNIQUE(organization_id,id) so child rows use COMPOSITE foreign keys
-- (organization_id,parent_id) -> parent(organization_id,id). A row can
-- therefore never point at another tenant's parent, even if app code errs.
-- Nullable composite FKs: MySQL skips the check when any column is NULL,
-- which is exactly the optional-parent case (e.g. card without business).
-- SET NULL is never used on composite FKs (it would null organization_id);
-- app code soft-archives instead of hard-deleting, category/card hard
-- deletes are RESTRICT-ed where history (products/enquiries) must survive.

-- ---------------------------------------------------------------- plans
CREATE TABLE IF NOT EXISTS plans (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  slug VARCHAR(50) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL,
  price_monthly DECIMAL(12,2) NULL, price_yearly DECIMAL(12,2) NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NPR',
  max_businesses INT UNSIGNED NULL, max_cards INT UNSIGNED NULL,
  max_products INT UNSIGNED NULL, max_qr_codes INT UNSIGNED NULL,
  features JSON NULL, is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;
-- Prices for paid tiers are intentionally NULL (set by owner, never invented).
INSERT IGNORE INTO plans(slug,name,price_monthly,price_yearly,max_businesses,max_cards,max_products,max_qr_codes,sort_order) VALUES
 ('free','Free',0,0,1,1,20,1,0),
 ('pro','Pro',NULL,NULL,3,10,200,10,1),
 ('business','Business',NULL,NULL,NULL,NULL,NULL,NULL,2);

CREATE TABLE IF NOT EXISTS subscriptions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL, plan_id BIGINT UNSIGNED NOT NULL,
  status ENUM('trialing','active','past_due','cancelled','expired') NOT NULL DEFAULT 'active',
  billing_cycle ENUM('monthly','yearly','free') NOT NULL DEFAULT 'free',
  current_period_start DATETIME NULL, current_period_end DATETIME NULL,
  cancel_at_period_end TINYINT(1) NOT NULL DEFAULT 0,
  provider VARCHAR(50) NULL, provider_ref VARCHAR(190) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_id (organization_id,id),
  KEY idx_sub_org_status (organization_id,status),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES plans(id)
) ENGINE=InnoDB;

-- ------------------------------------------------------------ businesses
CREATE TABLE IF NOT EXISTS businesses (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(160) NOT NULL, slug VARCHAR(100) NOT NULL,
  category VARCHAR(100) NULL, tagline VARCHAR(190) NULL, description TEXT NULL,
  phone VARCHAR(32) NULL, whatsapp VARCHAR(32) NULL, email VARCHAR(190) NULL,
  website VARCHAR(500) NULL, address VARCHAR(255) NULL, city VARCHAR(100) NULL,
  province VARCHAR(100) NULL, map_url VARCHAR(500) NULL,
  logo_url VARCHAR(500) NULL, cover_url VARCHAR(500) NULL,
  google_review_url VARCHAR(500) NULL, registration_no VARCHAR(80) NULL,
  timezone VARCHAR(60) NOT NULL DEFAULT 'Asia/Kathmandu',
  currency CHAR(3) NOT NULL DEFAULT 'NPR',
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  status ENUM('draft','published','suspended','archived') NOT NULL DEFAULT 'draft',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_id (organization_id,id),
  UNIQUE KEY uq_org_slug (organization_id,slug),
  KEY idx_biz_org_status (organization_id,status),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ----------------------------------------------------------------- cards
CREATE TABLE IF NOT EXISTS cards (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL, business_id BIGINT UNSIGNED NULL,
  display_name VARCHAR(160) NOT NULL, title VARCHAR(160) NULL, slug VARCHAR(100) NOT NULL UNIQUE,
  bio TEXT NULL, phone VARCHAR(32) NULL, whatsapp VARCHAR(32) NULL, email VARCHAR(190) NULL,
  website VARCHAR(500) NULL, address VARCHAR(255) NULL,
  avatar_url VARCHAR(500) NULL, cover_url VARCHAR(500) NULL,
  template VARCHAR(50) NOT NULL DEFAULT 'classic', theme_color CHAR(7) NOT NULL DEFAULT '#087F8C',
  is_primary TINYINT(1) NOT NULL DEFAULT 0, sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','suspended','archived') NOT NULL DEFAULT 'draft',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_id (organization_id,id),
  KEY idx_card_org_status (organization_id,status),
  KEY idx_card_org_business (organization_id,business_id),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,business_id) REFERENCES businesses(organization_id,id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS card_social_links (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL, card_id BIGINT UNSIGNED NOT NULL,
  platform VARCHAR(40) NOT NULL, label VARCHAR(80) NULL, url VARCHAR(500) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0, is_visible TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_id (organization_id,id),
  KEY idx_social_card (organization_id,card_id,sort_order),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,card_id) REFERENCES cards(organization_id,id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------ dynamic QR
-- token is the printed, public code (not a credential): stored plain so the
-- owner can re-display/reprint the same QR. Destination can change/revoke.
CREATE TABLE IF NOT EXISTS qr_codes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL,
  business_id BIGINT UNSIGNED NULL, card_id BIGINT UNSIGNED NULL,
  token VARCHAR(64) NOT NULL UNIQUE, label VARCHAR(120) NULL,
  destination_type ENUM('card','business','url','google_review','whatsapp') NOT NULL DEFAULT 'card',
  destination_url VARCHAR(500) NULL,
  status ENUM('active','paused','revoked') NOT NULL DEFAULT 'active',
  expires_at DATETIME NULL, scan_count BIGINT UNSIGNED NOT NULL DEFAULT 0,
  last_scanned_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_id (organization_id,id),
  KEY idx_qr_org_status (organization_id,status),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,business_id) REFERENCES businesses(organization_id,id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,card_id) REFERENCES cards(organization_id,id) ON DELETE CASCADE,
  CHECK (destination_type <> 'url' OR destination_url IS NOT NULL)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS qr_scans (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL, qr_code_id BIGINT UNSIGNED NOT NULL,
  ip_hash CHAR(64) NULL, user_agent VARCHAR(500) NULL, referer VARCHAR(500) NULL,
  device_type ENUM('mobile','tablet','desktop','bot','unknown') NOT NULL DEFAULT 'unknown',
  scanned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_id (organization_id,id),
  KEY idx_scan_qr_time (organization_id,qr_code_id,scanned_at),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,qr_code_id) REFERENCES qr_codes(organization_id,id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------- hours/catalogue
CREATE TABLE IF NOT EXISTS business_hours (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL, business_id BIGINT UNSIGNED NOT NULL,
  weekday TINYINT UNSIGNED NOT NULL, -- 0=Sunday .. 6=Saturday
  opens_at TIME NULL, closes_at TIME NULL,
  is_closed TINYINT(1) NOT NULL DEFAULT 0, note VARCHAR(120) NULL,
  UNIQUE KEY uq_org_id (organization_id,id),
  UNIQUE KEY uq_hours_day (organization_id,business_id,weekday),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,business_id) REFERENCES businesses(organization_id,id) ON DELETE CASCADE,
  CHECK (weekday <= 6),
  CHECK (is_closed = 1 OR (opens_at IS NOT NULL AND closes_at IS NOT NULL AND opens_at < closes_at))
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS product_categories (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL, business_id BIGINT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL, slug VARCHAR(100) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  status ENUM('active','archived') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_id (organization_id,id),
  UNIQUE KEY uq_cat_slug (organization_id,business_id,slug),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,business_id) REFERENCES businesses(organization_id,id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL, business_id BIGINT UNSIGNED NOT NULL,
  category_id BIGINT UNSIGNED NULL,
  name VARCHAR(190) NOT NULL, slug VARCHAR(120) NOT NULL, description TEXT NULL,
  price DECIMAL(12,2) NULL, compare_at_price DECIMAL(12,2) NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NPR', sku VARCHAR(80) NULL,
  image_url VARCHAR(500) NULL,
  stock_status ENUM('in_stock','out_of_stock','preorder') NOT NULL DEFAULT 'in_stock',
  is_featured TINYINT(1) NOT NULL DEFAULT 0, sort_order INT NOT NULL DEFAULT 0,
  status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_id (organization_id,id),
  UNIQUE KEY uq_product_slug (organization_id,business_id,slug),
  KEY idx_product_biz (organization_id,business_id,status,sort_order),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,business_id) REFERENCES businesses(organization_id,id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,category_id) REFERENCES product_categories(organization_id,id) ON DELETE RESTRICT,
  CHECK (price IS NULL OR price >= 0)
) ENGINE=InnoDB;

-- ----------------------------------------------------- enquiries/analytics
CREATE TABLE IF NOT EXISTS enquiries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL, business_id BIGINT UNSIGNED NOT NULL,
  card_id BIGINT UNSIGNED NULL,
  name VARCHAR(120) NOT NULL, phone VARCHAR(32) NULL, email VARCHAR(190) NULL,
  subject VARCHAR(190) NULL, message TEXT NOT NULL,
  source VARCHAR(40) NOT NULL DEFAULT 'card',
  status ENUM('new','read','replied','archived','spam') NOT NULL DEFAULT 'new',
  ip_hash CHAR(64) NULL, user_agent VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_id (organization_id,id),
  KEY idx_enquiry_inbox (organization_id,status,created_at),
  KEY idx_enquiry_rate (business_id,ip_hash,created_at),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,business_id) REFERENCES businesses(organization_id,id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,card_id) REFERENCES cards(organization_id,id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS analytics_events (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  organization_id BIGINT UNSIGNED NOT NULL,
  business_id BIGINT UNSIGNED NULL, card_id BIGINT UNSIGNED NULL, qr_code_id BIGINT UNSIGNED NULL,
  event_type VARCHAR(50) NOT NULL, path VARCHAR(500) NULL, referer VARCHAR(500) NULL,
  ip_hash CHAR(64) NULL, user_agent VARCHAR(500) NULL,
  device_type ENUM('mobile','tablet','desktop','bot','unknown') NOT NULL DEFAULT 'unknown',
  meta JSON NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_id (organization_id,id),
  KEY idx_analytics_org_event (organization_id,event_type,created_at),
  KEY idx_analytics_card (organization_id,card_id,created_at),
  FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,business_id) REFERENCES businesses(organization_id,id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,card_id) REFERENCES cards(organization_id,id) ON DELETE CASCADE,
  FOREIGN KEY (organization_id,qr_code_id) REFERENCES qr_codes(organization_id,id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ------------------------------------------------------------- permissions
INSERT IGNORE INTO permissions(slug,name) VALUES
 ('products.manage','Manage products'),('qr.manage','Manage QR codes'),
 ('enquiries.view','View enquiries'),('enquiries.manage','Manage enquiries'),
 ('analytics.view','View analytics');
INSERT IGNORE INTO role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.slug IN ('owner','admin');
INSERT IGNORE INTO role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM roles r JOIN permissions p
   ON p.slug IN ('products.manage','qr.manage','enquiries.view','enquiries.manage','analytics.view')
 WHERE r.slug='manager';
INSERT IGNORE INTO role_permissions(role_id,permission_id)
 SELECT r.id,p.id FROM roles r JOIN permissions p
   ON p.slug IN ('qr.manage','enquiries.view') WHERE r.slug='staff';
