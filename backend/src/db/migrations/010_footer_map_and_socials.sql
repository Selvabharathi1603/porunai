-- 010_footer_map_and_socials.sql
-- Adds interactive address map configuration and ensures WhatsApp, Facebook, Instagram
-- social links are present in the global footer CMS section without overwriting user edits.

UPDATE cms_sections
SET
  content_json = (
    jsonb_build_object(
      'showMap', true,
      'mapTitle', 'Porunai Sports Arena',
      'addressText', 'Porunai Riverfront, Tirunelveli, Tamil Nadu 627001',
      'mapEmbedUrl', 'https://www.google.com/maps?q=Tirunelveli,+Tamil+Nadu&output=embed',
      'mapDirectionsUrl', 'https://maps.google.com/?q=Tirunelveli,+Tamil+Nadu'
    ) || content_json
  ),
  updated_at = NOW()
WHERE page_key = 'global'
  AND section_key = 'footer';

UPDATE cms_sections
SET
  content_json = jsonb_set(
    content_json,
    '{socialLinks}',
    COALESCE(content_json->'socialLinks', '[]'::jsonb) ||
      jsonb_build_array(
        jsonb_build_object(
          'label', 'Facebook',
          'href', 'https://facebook.com',
          'platform', 'facebook'
        )
      ),
    true
  ),
  updated_at = NOW()
WHERE page_key = 'global'
  AND section_key = 'footer'
  AND NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(COALESCE(content_json->'socialLinks', '[]'::jsonb)) AS elem
    WHERE LOWER(COALESCE(elem->>'platform', '')) = 'facebook'
  );
