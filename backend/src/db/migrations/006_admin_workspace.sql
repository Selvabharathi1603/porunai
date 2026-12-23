CREATE SCHEMA IF NOT EXISTS porunai_internal;
-- Existing sales remain in their original tables. No child is a second sale.
ALTER TABLE banquet_enquiries ADD COLUMN IF NOT EXISTS assigned_to text,
 ADD COLUMN IF NOT EXISTS follow_up date, ADD COLUMN IF NOT EXISTS staff_notes text DEFAULT '';
CREATE INDEX IF NOT EXISTS admin_activity_sale ON booking_group_activities(service_booking_id);
CREATE TABLE IF NOT EXISTS porunai_internal.admin_history (
 id bigserial PRIMARY KEY, actor text NOT NULL, action text NOT NULL,
 entity_type text NOT NULL, entity_id text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE OR REPLACE VIEW porunai_internal.admin_sales AS
SELECT s.id::text id,s.booking_reference ref,s.created_at,s.customer_name,s.customer_phone,s.source,
 'Single' kind,s.booking_status status,s.payment_status payment,s.payment_method method,
 s.total_amount amount,s.gst_amount tax,s.discount_amount discount,
 CASE WHEN s.payment_status IN ('PAID','REFUNDED','PARTIALLY_REFUNDED') THEN s.total_amount
 WHEN s.payment_status='PARTIALLY_PAID' THEN s.amount_paid_paise/100.0 ELSE 0 END paid,
 CASE WHEN s.refund_status='COMPLETED' THEN s.refund_amount ELSE 0 END refunded,
 s.refund_status refund_state,s.booking_notes notes
FROM service_bookings s WHERE NOT EXISTS (SELECT 1 FROM booking_group_activities a WHERE a.service_booking_id=s.id)
UNION ALL
SELECT 'group-'||g.id,g.group_reference,g.created_at,g.customer_name,g.customer_phone,g.source,
 CASE WHEN g.mode='SINGLE' THEN 'Single' ELSE 'Combo' END,g.booking_status,g.payment_status,
 CASE WHEN g.razorpay_payment_id IS NOT NULL THEN 'RAZORPAY' ELSE 'Unspecified' END,
 g.total_paise/100.0,g.tax_paise/100.0,g.discount_paise/100.0,
 CASE WHEN g.payment_status IN ('PAID','REFUNDED','PARTIALLY_REFUNDED') THEN g.total_paise/100.0 ELSE 0 END,
 COALESCE(a.done,0)/100.0,CASE WHEN a.done>0 THEN 'COMPLETED' WHEN a.pending>0 THEN 'REVIEW' ELSE 'NONE' END,g.notes
FROM booking_groups g LEFT JOIN LATERAL (
 SELECT sum(refund_paise) FILTER(WHERE fulfilment_status='REFUNDED' OR g.payment_status='REFUNDED') done,
 sum(refund_paise) pending FROM booking_group_activities WHERE group_id=g.id
) a ON true;
CREATE OR REPLACE VIEW porunai_internal.admin_visits AS
SELECT s.id::text id,s.service_slug facility,r.name resource,s.booking_date AS day,s.start_time AS starts,s.end_time AS ends,
 COALESCE(s.start_at,(s.booking_date+s.start_time::time) AT TIME ZONE 'Asia/Kolkata') at_time,
 s.guest_count guests,s.booking_status state,s.checked_in_at admission,s.total_amount price
FROM service_bookings s JOIN service_resources r ON r.id=s.resource_id
WHERE NOT EXISTS(SELECT 1 FROM booking_group_activities a WHERE a.service_booking_id=s.id)
UNION ALL
SELECT 'group-'||a.group_id,a.service_slug,COALESCE(r.name,a.activity_title),a.booking_date,a.start_time,a.end_time,
 COALESCE(a.start_at,(a.booking_date+a.start_time::time) AT TIME ZONE 'Asia/Kolkata'),
 a.participant_count,a.fulfilment_status,s.checked_in_at,a.total_paise/100.0
FROM booking_group_activities a LEFT JOIN service_resources r ON r.id=a.resource_id LEFT JOIN service_bookings s ON s.id=a.service_booking_id;


