-- 003_cafe_visit_only_single_lang.sql
-- Enforces VISIT_ONLY capability for Porunai Café and archives legacy translations safely.

ALTER TABLE facility_schedules
  ADD COLUMN IF NOT EXISTS capability VARCHAR(32) NOT NULL DEFAULT 'RESERVABLE';

UPDATE facility_schedules
SET capability = 'VISIT_ONLY'
WHERE service_slug = 'cafe';

UPDATE facility_items
SET is_visible = FALSE
WHERE facility_key = 'cafe';

CREATE TABLE IF NOT EXISTS cafe_cms_translation_archive (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_table VARCHAR(80) NOT NULL,
  record_key VARCHAR(160) NOT NULL,
  archived_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DELETE FROM media_assets
WHERE asset_key IN ('cafe-hero-mascot', 'cafe-visit-mascot', 'cafe-menu-goat')
   OR lower(url) LIKE '%mascot%'
   OR lower(url) LIKE '%goat%';
