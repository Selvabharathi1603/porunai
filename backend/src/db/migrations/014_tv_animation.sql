-- Preserve existing settings, including administrator overrides.
UPDATE cms_sections SET content_json =
  '{"animation":{"enabled":true,"url":"/tv-mascot.webm","seconds":18}}'::jsonb ||
  content_json ||
  CASE WHEN content_json->>'bookingQrUrl' = 'https://example.com/porunai-booking-placeholder'
    THEN '{"bookingQrUrl":"/book-now"}'::jsonb ELSE '{}'::jsonb END,
  updated_at=now()
WHERE page_key='tv_display' AND section_key='config';
