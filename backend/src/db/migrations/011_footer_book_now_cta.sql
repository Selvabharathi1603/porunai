-- 011_footer_book_now_cta.sql
-- Points the footer "Book Your Visit" CTA button to /book-now.

UPDATE cms_sections
SET
  content_json = jsonb_set(content_json, '{ctaHref}', '"/book-now"'::jsonb, true),
  updated_at = NOW()
WHERE page_key = 'global'
  AND section_key = 'footer'
  AND COALESCE(content_json->>'ctaHref', '') IN ('', '/turf#book-slots');
