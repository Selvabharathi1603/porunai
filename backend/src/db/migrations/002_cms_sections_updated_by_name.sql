-- Migration 002: Ensure cms_sections columns exist without altering legacy integer updated_by
ALTER TABLE cms_sections ADD COLUMN IF NOT EXISTS is_visible BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE cms_sections ADD COLUMN IF NOT EXISTS content_json JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE cms_sections ADD COLUMN IF NOT EXISTS revision INT NOT NULL DEFAULT 1;
ALTER TABLE cms_sections ADD COLUMN IF NOT EXISTS updated_by_name VARCHAR(120) NULL;
