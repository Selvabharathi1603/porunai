-- Migration 001: Porunai Cafe CMS v2 Relational Schema, Revisions & Media Metadata
-- Idempotent, repeatable, preserves existing data.

CREATE TABLE IF NOT EXISTS schema_migrations (
  id SERIAL PRIMARY KEY,
  version VARCHAR(120) UNIQUE NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Extend cms_sections for revision tracking & concurrency control
ALTER TABLE cms_sections ADD COLUMN IF NOT EXISTS revision INT NOT NULL DEFAULT 1;
ALTER TABLE cms_sections ADD COLUMN IF NOT EXISTS updated_by_name VARCHAR(120) NULL;

-- Immutable publish / rollback revision snapshots
CREATE TABLE IF NOT EXISTS cms_revisions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  page_key VARCHAR(64) NOT NULL,
  revision_number INT NOT NULL,
  snapshot_json JSONB NOT NULL,
  summary VARCHAR(240) NOT NULL DEFAULT '',
  editor_name VARCHAR(120) NOT NULL DEFAULT 'Super Admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (page_key, revision_number)
);

CREATE INDEX IF NOT EXISTS idx_cms_revisions_lookup
  ON cms_revisions (page_key, revision_number DESC);

-- Audit trail for Cafe CMS edits, publishes, rollbacks & media changes
CREATE TABLE IF NOT EXISTS cafe_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor VARCHAR(120) NOT NULL DEFAULT 'Super Admin',
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(120) NULL,
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cafe_audit_logs_created
  ON cafe_audit_logs (created_at DESC);

-- Extend media_assets for SHA-256 deduplication, stable asset keys & dimensions
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS sha256 VARCHAR(64) NULL;
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS asset_key VARCHAR(180) NULL;
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS mime_type VARCHAR(80) NOT NULL DEFAULT 'image/png';
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS byte_size INT NOT NULL DEFAULT 0;
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS width INT NULL;
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS height INT NULL;
ALTER TABLE media_assets ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS idx_media_assets_asset_key
  ON media_assets (asset_key)
  WHERE asset_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_media_assets_sha256
  ON media_assets (sha256)
  WHERE sha256 IS NOT NULL;

-- Relational Cafe Menu Categories (DRAFT vs PUBLISHED isolation by scope)
CREATE TABLE IF NOT EXISTS cafe_categories (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  slug VARCHAR(80) NOT NULL,
  name_en VARCHAR(120) NOT NULL,
  name_ta VARCHAR(120) NOT NULL DEFAULT '',
  subtitle_en TEXT NOT NULL DEFAULT '',
  subtitle_ta TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT NOT NULL DEFAULT '',
  decor_image_url TEXT NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, scope),
  UNIQUE (scope, slug)
);

-- Relational Cafe Menu Items
CREATE TABLE IF NOT EXISTS cafe_items (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  category_id UUID NOT NULL,
  slug VARCHAR(100) NOT NULL,
  title_en VARCHAR(140) NOT NULL,
  title_ta VARCHAR(140) NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  description_ta TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  alt_text_en VARCHAR(255) NOT NULL DEFAULT '',
  alt_text_ta VARCHAR(255) NOT NULL DEFAULT '',
  dietary_tags JSONB NOT NULL DEFAULT '[]'::jsonb,
  allergens JSONB NOT NULL DEFAULT '[]'::jsonb,
  badge_en VARCHAR(80) NOT NULL DEFAULT '',
  badge_ta VARCHAR(80) NOT NULL DEFAULT '',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  is_combo BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, scope),
  UNIQUE (scope, slug),
  FOREIGN KEY (category_id, scope) REFERENCES cafe_categories(id, scope) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cafe_items_cat_scope
  ON cafe_items (scope, category_id, sort_order);

-- Relational Cafe Item Variants (price_paise NULL = unpriced, 0 + is_free = Free)
CREATE TABLE IF NOT EXISTS cafe_item_variants (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  item_id UUID NOT NULL,
  label_en VARCHAR(80) NOT NULL,
  label_ta VARCHAR(80) NOT NULL DEFAULT '',
  size_code VARCHAR(32) NOT NULL DEFAULT 'STD',
  price_paise INT NULL CHECK (price_paise IS NULL OR price_paise >= 0),
  is_free BOOLEAN NOT NULL DEFAULT FALSE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id, scope),
  FOREIGN KEY (item_id, scope) REFERENCES cafe_items(id, scope) ON DELETE CASCADE
);

-- Relational Cafe Customer Favourites
CREATE TABLE IF NOT EXISTS cafe_favourites (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  title_en VARCHAR(140) NOT NULL,
  title_ta VARCHAR(140) NOT NULL DEFAULT '',
  caption_en TEXT NOT NULL DEFAULT '',
  caption_ta TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  alt_text_en VARCHAR(255) NOT NULL DEFAULT '',
  alt_text_ta VARCHAR(255) NOT NULL DEFAULT '',
  badge_en VARCHAR(80) NOT NULL DEFAULT '',
  badge_ta VARCHAR(80) NOT NULL DEFAULT '',
  action_label_en VARCHAR(80) NOT NULL DEFAULT 'View in Menu',
  action_label_ta VARCHAR(80) NOT NULL DEFAULT '',
  combo_item_id UUID NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, scope),
  FOREIGN KEY (combo_item_id, scope) REFERENCES cafe_items(id, scope) ON DELETE SET NULL
);

-- Join table linking Favourites to one or more Menu Items (for single item or dual pairing)
CREATE TABLE IF NOT EXISTS cafe_favourite_items (
  favourite_id UUID NOT NULL,
  item_id UUID NOT NULL,
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (favourite_id, item_id, scope),
  FOREIGN KEY (favourite_id, scope) REFERENCES cafe_favourites(id, scope) ON DELETE CASCADE,
  FOREIGN KEY (item_id, scope) REFERENCES cafe_items(id, scope) ON DELETE CASCADE
);

-- Relational Cafe Gallery Entries
CREATE TABLE IF NOT EXISTS cafe_gallery_items (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  title_en VARCHAR(140) NOT NULL DEFAULT '',
  title_ta VARCHAR(140) NOT NULL DEFAULT '',
  caption_en TEXT NOT NULL DEFAULT '',
  caption_ta TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  alt_text_en VARCHAR(255) NOT NULL DEFAULT '',
  alt_text_ta VARCHAR(255) NOT NULL DEFAULT '',
  focal_x INT NOT NULL DEFAULT 50 CHECK (focal_x BETWEEN 0 AND 100),
  focal_y INT NOT NULL DEFAULT 50 CHECK (focal_y BETWEEN 0 AND 100),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id, scope)
);

-- Relational Cafe Operating Hours (per day of week, supports multiple periods)
CREATE TABLE IF NOT EXISTS cafe_operating_hours (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  day_of_week INT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  day_label_en VARCHAR(40) NOT NULL,
  day_label_ta VARCHAR(60) NOT NULL DEFAULT '',
  is_closed BOOLEAN NOT NULL DEFAULT FALSE,
  periods_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INT NOT NULL DEFAULT 0,
  PRIMARY KEY (id, scope),
  UNIQUE (scope, day_of_week)
);

-- Relational Cafe Closed Dates / Holiday Exceptions
CREATE TABLE IF NOT EXISTS cafe_closed_dates (
  id UUID NOT NULL DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  closed_date DATE NOT NULL,
  reason_en VARCHAR(180) NOT NULL DEFAULT '',
  reason_ta VARCHAR(180) NOT NULL DEFAULT '',
  PRIMARY KEY (id, scope),
  UNIQUE (scope, closed_date)
);
