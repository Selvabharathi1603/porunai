-- Migration 005: Porunai About Us CMS Relational Schema & Audit Logs
-- Idempotent, repeatable, preserves existing data and shared founder_section.

CREATE TABLE IF NOT EXISTS about_stories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  slug VARCHAR(120) NOT NULL,
  tab_label VARCHAR(80) NOT NULL,
  title VARCHAR(180) NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  image_alt VARCHAR(240) NOT NULL DEFAULT '',
  caption VARCHAR(240) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  revision INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (scope, slug)
);

CREATE INDEX IF NOT EXISTS idx_about_stories_scope_order
  ON about_stories (scope, is_archived, is_visible, sort_order ASC);

CREATE TABLE IF NOT EXISTS about_benefits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  slug VARCHAR(120) NOT NULL,
  side VARCHAR(12) NOT NULL DEFAULT 'left' CHECK (side IN ('left', 'right')),
  title VARCHAR(160) NOT NULL,
  short_desc VARCHAR(320) NOT NULL DEFAULT '',
  reveal_image_url TEXT NOT NULL DEFAULT '',
  reveal_image_alt VARCHAR(240) NOT NULL DEFAULT '',
  badge_label VARCHAR(64) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  revision INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (scope, slug)
);

CREATE INDEX IF NOT EXISTS idx_about_benefits_scope_order
  ON about_benefits (scope, is_archived, is_visible, sort_order ASC);

CREATE TABLE IF NOT EXISTS about_leaders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  slug VARCHAR(120) NOT NULL,
  shared_founder_ref VARCHAR(80) NULL,
  name VARCHAR(160) NOT NULL DEFAULT '',
  role_title VARCHAR(160) NOT NULL DEFAULT '',
  quote TEXT NOT NULL DEFAULT '',
  bio TEXT NOT NULL DEFAULT '',
  portrait_url TEXT NOT NULL DEFAULT '',
  portrait_alt VARCHAR(240) NOT NULL DEFAULT '',
  backdrop_url TEXT NOT NULL DEFAULT '',
  signature_url TEXT NOT NULL DEFAULT '',
  location_text VARCHAR(180) NOT NULL DEFAULT '',
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  revision INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (scope, slug)
);

CREATE INDEX IF NOT EXISTS idx_about_leaders_scope_order
  ON about_leaders (scope, is_archived, is_visible, sort_order ASC);

CREATE TABLE IF NOT EXISTS about_gallery_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scope VARCHAR(16) NOT NULL CHECK (scope IN ('DRAFT', 'PUBLISHED')),
  slug VARCHAR(120) NOT NULL,
  title VARCHAR(160) NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  category VARCHAR(80) NOT NULL DEFAULT 'Moments',
  image_url TEXT NOT NULL DEFAULT '',
  image_alt VARCHAR(240) NOT NULL DEFAULT '',
  sort_order INT NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT TRUE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  revision INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (scope, slug)
);

CREATE INDEX IF NOT EXISTS idx_about_gallery_scope_order
  ON about_gallery_items (scope, is_archived, is_visible, sort_order ASC);

CREATE TABLE IF NOT EXISTS about_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor VARCHAR(120) NOT NULL DEFAULT 'Super Admin',
  action VARCHAR(64) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(120) NULL,
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_about_audit_logs_created
  ON about_audit_logs (created_at DESC);
