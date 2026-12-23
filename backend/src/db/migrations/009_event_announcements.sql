-- One versioned board for the three public placements. Preserve existing events.
CREATE SCHEMA IF NOT EXISTS porunai_internal;
CREATE TABLE IF NOT EXISTS porunai_internal.event_board (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  home boolean NOT NULL DEFAULT false,
  booking boolean NOT NULL DEFAULT false,
  heading text NOT NULL DEFAULT 'Tournaments & Leagues',
  items jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(items) = 'array'),
  revision integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO porunai_internal.event_board (enabled,items)
SELECT is_visible,content_json->'items' FROM cms_sections
WHERE page_key='events' AND section_key='announcements' AND jsonb_typeof(content_json->'items')='array'
ON CONFLICT DO NOTHING;
INSERT INTO porunai_internal.event_board DEFAULT VALUES ON CONFLICT DO NOTHING;
REVOKE ALL ON porunai_internal.event_board FROM PUBLIC;
