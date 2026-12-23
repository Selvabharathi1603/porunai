-- 004_book_now_platform.sql
-- Adds multi-activity booking groups, combo packages, rules, and audit logs
-- while preserving all existing single-facility booking tables and history.

ALTER TABLE facility_schedules
  ADD COLUMN IF NOT EXISTS booking_horizon_days INT NOT NULL DEFAULT 30,
  ADD COLUMN IF NOT EXISTS buffer_mins INT NOT NULL DEFAULT 15,
  ADD COLUMN IF NOT EXISTS min_lead_mins INT NOT NULL DEFAULT 15;

UPDATE facility_schedules
SET capability = 'ENQUIRY_ONLY'
WHERE service_slug = 'banquet';

CREATE TABLE IF NOT EXISTS combo_packages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(96) UNIQUE NOT NULL,
  title VARCHAR(160) NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  cover_image_url TEXT NOT NULL DEFAULT '',
  badge VARCHAR(64) NOT NULL DEFAULT '',
  discount_type VARCHAR(24) NOT NULL DEFAULT 'NONE',
  discount_value INT NOT NULL DEFAULT 0,
  max_discount_paise INT NULL,
  min_participants INT NOT NULL DEFAULT 1,
  max_participants INT NOT NULL DEFAULT 20,
  total_duration_mins INT NOT NULL DEFAULT 120,
  buffer_mins INT NOT NULL DEFAULT 15,
  allow_customise BOOLEAN NOT NULL DEFAULT TRUE,
  requires_approval BOOLEAN NOT NULL DEFAULT FALSE,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  is_paused BOOLEAN NOT NULL DEFAULT FALSE,
  is_archived BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0,
  revision INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS combo_package_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  package_id UUID NOT NULL REFERENCES combo_packages(id) ON DELETE CASCADE,
  service_slug VARCHAR(32) NOT NULL,
  resource_id UUID NULL REFERENCES service_resources(id) ON DELETE SET NULL,
  title VARCHAR(140) NOT NULL,
  default_duration_mins INT NOT NULL DEFAULT 60,
  min_participants INT NOT NULL DEFAULT 1,
  max_participants INT NOT NULL DEFAULT 12,
  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  allow_substitute BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS booking_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_reference VARCHAR(48) UNIQUE NOT NULL,
  user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
  customer_name VARCHAR(140) NOT NULL DEFAULT 'Porunai Guest',
  customer_phone VARCHAR(32) NOT NULL,
  customer_email VARCHAR(160) NULL,
  mode VARCHAR(24) NOT NULL DEFAULT 'SINGLE',
  source VARCHAR(24) NOT NULL DEFAULT 'WEBSITE',
  package_id UUID NULL REFERENCES combo_packages(id) ON DELETE SET NULL,
  package_revision INT NULL,
  currency VARCHAR(8) NOT NULL DEFAULT 'INR',
  subtotal_paise INT NOT NULL DEFAULT 0 CHECK (subtotal_paise >= 0),
  discount_paise INT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  tax_paise INT NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  fee_paise INT NOT NULL DEFAULT 0 CHECK (fee_paise >= 0),
  total_paise INT NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  booking_status VARCHAR(32) NOT NULL DEFAULT 'HOLD',
  payment_status VARCHAR(32) NOT NULL DEFAULT 'NONE',
  razorpay_order_id VARCHAR(120) UNIQUE NULL,
  razorpay_payment_id VARCHAR(120) UNIQUE NULL,
  idempotency_key VARCHAR(120) UNIQUE NULL,
  expires_at TIMESTAMPTZ NULL,
  version INT NOT NULL DEFAULT 1,
  notes TEXT NOT NULL DEFAULT '',
  staff_notes TEXT NOT NULL DEFAULT '',
  assigned_staff VARCHAR(120) NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_groups_phone_status
  ON booking_groups (customer_phone, booking_status, created_at DESC);

CREATE TABLE IF NOT EXISTS booking_group_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES booking_groups(id) ON DELETE CASCADE,
  service_slug VARCHAR(32) NOT NULL,
  resource_id UUID NULL REFERENCES service_resources(id) ON DELETE SET NULL,
  service_booking_id UUID NULL REFERENCES service_bookings(id) ON DELETE SET NULL,
  banquet_enquiry_id INT NULL,
  activity_title VARCHAR(160) NOT NULL,
  sport_slug VARCHAR(32) NULL,
  booking_date DATE NOT NULL,
  start_time VARCHAR(16) NOT NULL,
  end_time VARCHAR(16) NOT NULL,
  start_at TIMESTAMPTZ NULL,
  end_at TIMESTAMPTZ NULL,
  duration_mins INT NOT NULL DEFAULT 60,
  participant_count INT NOT NULL DEFAULT 1 CHECK (participant_count >= 1),
  subtotal_paise INT NOT NULL DEFAULT 0 CHECK (subtotal_paise >= 0),
  discount_paise INT NOT NULL DEFAULT 0 CHECK (discount_paise >= 0),
  tax_paise INT NOT NULL DEFAULT 0 CHECK (tax_paise >= 0),
  total_paise INT NOT NULL DEFAULT 0 CHECK (total_paise >= 0),
  fulfilment_status VARCHAR(32) NOT NULL DEFAULT 'HELD',
  refund_paise INT NOT NULL DEFAULT 0 CHECK (refund_paise >= 0),
  qr_token TEXT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_booking_group_activities_group
  ON booking_group_activities (group_id, sort_order ASC);

CREATE TABLE IF NOT EXISTS book_now_rules (
  id VARCHAR(32) PRIMARY KEY DEFAULT 'default',
  walking_buffer_mins INT NOT NULL DEFAULT 15,
  hold_duration_mins INT NOT NULL DEFAULT 10,
  max_discount_percent INT NOT NULL DEFAULT 25,
  allow_coupon_stacking BOOLEAN NOT NULL DEFAULT FALSE,
  cancellation_window_hours INT NOT NULL DEFAULT 4,
  questions_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  ranking_weights_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by VARCHAR(120) NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS booking_group_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NULL REFERENCES booking_groups(id) ON DELETE CASCADE,
  actor VARCHAR(120) NOT NULL DEFAULT 'System',
  action VARCHAR(64) NOT NULL,
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
