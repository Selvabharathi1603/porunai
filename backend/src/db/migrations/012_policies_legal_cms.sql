-- 012_policies_legal_cms.sql
-- Seeds the global Terms & Conditions / Policies & Legal content into cms_sections.

INSERT INTO cms_sections (page_key, section_key, content_json, is_visible, updated_at)
VALUES (
  'global',
  'policies',
  $json${
    "title": "Terms & Conditions",
    "subtitle": "Porunai Sports & Recreation Club · Booking, Conduct, Refunds & Privacy",
    "closingNote": "By using this booking pass you agree to the terms above.",
    "sections": [
      {
        "id": "booking",
        "title": "BOOKING & ENTRY",
        "items": [
          "1. This booking is valid only for the facility, date, time and number of players/guests printed on this invoice. It is non-transferable.",
          "2. Please arrive 10 minutes early and carry a valid photo ID. Time lost due to late arrival is not extended or refunded.",
          "3. The entry QR pass is one-time use for this booking only. It must not be shared, copied or resold; a duplicated or reused pass will be refused.",
          "4. Entry is subject to club rules and staff discretion. Appropriate sports attire and footwear are required; the club may refuse entry to anyone under the influence of alcohol or drugs."
        ]
      },
      {
        "id": "refunds",
        "title": "PAYMENT, CANCELLATION & REFUNDS",
        "items": [
          "5. Prices include GST as shown. Any balance shown on this invoice must be paid at the venue before play or entry begins.",
          "6. Cancellations and refunds follow the club cancellation policy shown at the time of booking. Refunds, where due, go back to the original payment method.",
          "7. The club may reschedule or cancel a booking for safety, weather, maintenance or events beyond its control, and will then reschedule or refund the amount paid."
        ]
      },
      {
        "id": "safety",
        "title": "CONDUCT, SAFETY & LIABILITY",
        "items": [
          "8. Guests use the facilities at their own risk and must follow staff and lifeguard instructions. Children must be supervised by an adult at all times.",
          "9. Swimming pool: a shower before entry and proper swimwear are compulsory. Turf: only non-marking sports shoes are allowed; no metal studs.",
          "10. Smoking, alcohol, outside food and any unlawful activity are not allowed on the premises.",
          "11. The club is not responsible for loss of or damage to personal belongings or vehicles. Damage to club property caused by a guest may be charged to the booking holder.",
          "12. The club may use CCTV for safety. Photos or videos taken at the venue may be used for the club's promotion unless you tell staff otherwise."
        ]
      },
      {
        "id": "privacy",
        "title": "PRIVACY & GENERAL",
        "items": [
          "13. Your name and phone number are used only to manage this booking and to send booking updates. They are not sold to third parties.",
          "14. The club may update these terms from time to time. Disputes are subject to the jurisdiction of the courts in Tirunelveli, Tamil Nadu."
        ]
      }
    ]
  }$json$::jsonb,
  true,
  NOW()
)
ON CONFLICT (page_key, section_key) DO NOTHING;
