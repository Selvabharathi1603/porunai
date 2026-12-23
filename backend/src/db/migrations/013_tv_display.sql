-- 013_tv_display.sql
-- Seeds the Lobby TV / Projector Display configuration in cms_sections.

INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, updated_at)
VALUES (
  'tv_display',
  'config',
  $json${
    "boardTitle": "Porunai Sports & Recreation Club · Tirunelveli",
    "turfNote": "Football · Cricket · Volleyball · Non-marking shoes only",
    "poolNote": "Shower & proper swimwear compulsory",
    "bookingQrUrl": "https://example.com/porunai-booking-placeholder",
    "bookingQrLabel": "Scan to Book Online",
    "bookingQrSubtext": "Book Turf & Pool Slots Instantly",
    "services": {
      "turf": { "mode": "LIVE" },
      "pool": { "mode": "LIVE" },
      "coworking": {
        "mode": "COMING_SOON",
        "label": "Coming Soon",
        "note": "Premium desks, meeting rooms & high-speed Wi-Fi"
      },
      "banquet": {
        "mode": "COMING_SOON",
        "label": "Coming Soon",
        "note": "Grand events, private dining & acoustic hall"
      },
      "cafe": {
        "mode": "COMING_SOON",
        "label": "Coming Soon",
        "note": "Fresh menu, club lounge & viewing deck"
      }
    }
  }$json$::jsonb,
  true,
  NOW()
)
ON CONFLICT (page_key, section_key) DO NOTHING;
