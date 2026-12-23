# Porunai Super Admin · local review

Branch `main` in PORUNAI NEW. No deployment or production database writes. The review uses an isolated PostgreSQL 17 cluster, Express at 4093 and a Next production build at 3193. All people, receipts and bookings in the evidence are test inputs. The two migrations have only run in the disposable cluster.

## Review by phase

| Phase | Result | Files and verification | Remaining work |
| --- | --- | --- | --- |
| 1 Navigation | Partial | layout/AdminCommandStudio, AdminSidebar, registry, Kit, workspace.css. Original glass lighting, logo, motion and Focus mode. Verified 280/82px spring, Ctrl+K, search, Back, mobile Escape and focus. | Confirm every legacy form tracks non-input edits and resets dirty state after saving. More keyboard testing of nested editors. |
| 2 Dashboard | Partial | layout/Desk, routes/adminOps, migration 006. Two date windows each showed 3 parent sales, 4 visits, ₹2,899 paid and ₹100 completed refunds. Checked visibility in another session, public services API and stale write rejection, then restored. | Reporting is by creation date. Payment event settlement dates and partial refunds on grouped sales need reconciliation. Service slot counts do not cover every specialised inventory. |
| 3 Daily operations | Partial | Desk, Panels, UnifiedDeskPanel, bookingEngine. Tested search by combo reference, directory filters and two concurrent gate requests for one booking. One admitted, second rejected. | Test checkout vs walk-in races, hold expiry, overnight reschedules, schedule exceptions, cancellation impacts and external sync. Calendar is an agenda. It preselects date and facility. Verify resource and time manually. |
| 4 Facilities | Partial | Existing turf and facility editors, new pool schedule, pricing, member list and enquiry tracking. Café integration tests passed in isolation. | Academy schedule edits do not automatically reserve lanes. Verify operational rates, academy capacity and all closures against each checkout. No live price changes. |
| 5 CMS | Partial | cms editors, Panels, managePool, migration 007. Verified pool draft isolation and 409 stale saves, café draft, restore and shared media protection. | All-page draft preview, uniform version history, global media replace/delete and all collection sizes outstanding. Several public pool sections still render hardcoded content. |
| 6 Customers and plans | Partial | Panels, BookNowAdminStudio. Date-filtered directory, phone lookup, plan and subscriber records, existing offers editor. | Test renewals, customer entitlements, redemptions, price snapshots and full combo eligibility. |
| 7 Accounts | Partial | Desk and adminOps. Sales and dashboard matched. Finance records have filters and CSV export, stored ledger invoices use separate view. | No production refund or settlement integration verified. Reconcile partials, failed webhooks, invoice links, large exports and adjustments before financial use. |
| 8 Access | Partial | staffFetch, StaffRbacPanel, middleware/adminAccess and staffAuth, staff routes. Verified anonymous rejection, CMS-only and reception scope, last admin protection, logout response. | Audit every legacy route and permission, separate granular facility/action grants, suspension and session revocation, full provider retry and failure history. Audit inserts are best effort. |
| 9 Responsive checks | Partial | Chromium exercised Dashboard, Bookings, Calendar, Homepage editor and Finance at 320, 360, 375, 390, 430, 768, 1024, 1366, 1440, 1920 and landscape 844. No document overflow detected. | 683px simulated a narrower viewport, not real 200% zoom. Physical devices, screen readers, offline, slow uploads, and all editor combinations remain unverified. |

## Access and ownership

Use /admin?module=overview. Current names, aliases and links are in frontend/src/components/admin/layout/registry.ts. The legacy turf-dashboard, turf-slots, turf-finance and pool-slots IDs resolve to turf, turf-settings, turf-pricing and pool respectively. Query tab and hash fallback are supported.

- Daily Operations uses overview for summary, bookings for cross-facility desk, customers, calendar and admission, banquet for enquiry management and cancel for privileged cancellation.
- Facility Management uses turf, pool, cowork, banquet and cafe. The existing CMS permission also enables café editing. Café remains visit-only.
- Business uses passes for plans, bookings for combo administration and finance for sales and invoices. Reports currently share the transactions view.
- Website Management uses cms for the page directory, home, about, shared footer, reviews, media and card visibility. Specific facility editors retain their facility scopes.
- Administration uses staff, integrations, activity and cms for settings. Review assignments before rollout. Existing accounts without new bookings, integrations or cancel grants do not receive those grants automatically. Super Admin has full access. Existing role names are preserved.

Backend routes under /api include GET admin/overview, admin/agenda, admin/bookings/:id, admin/archive, admin/activity-logs, admin/invoices, admin/media/library, admin/media/usage, admin/site, admin/plans, admin/requests, admin/academy and admin/pool/editor. POST admin/bookings/desk, admin/accounts, admin/directory and gate/lookup keep search details out of new UI URLs. PUT admin/facilities/:id/visibility uses the actual service card ID and version. PUT admin/requests/:id, admin/academy/:id and admin/pool/editor save changes. Retain existing /staff, /staff/me, /staff/login and /staff/logout.

The private admin_sales and admin_visits views use service_bookings and booking_groups linked by booking_group_activities. Linked children are visits only. bookings and pool_bookings remain separate archive sources. booking_slots holds operational locks, service_slots supports listed inventory, pool_slots and pool_academy_blocks are separate swimming records. banquet_enquiries owns follow-up. finance_ledger is the invoice source. pool_ledger is separate and excluded from the sales sum. No revenue from older records has been silently added to the new totals.

## Running and recovery

1. Back up the target database and confirm the environment. Use DATABASE_URL, APP_ENV, PORT, CORS_ORIGIN, JWT_SECRET or OTP_HMAC_SECRET, SUPER_ADMIN_KEY and NEXT_PUBLIC_API_URL. Configure the exact frontend origin for credentialed API requests. Set a persistent server signing secret. Do not reuse the disposable QA URLs. Test uploads are isolated in the OS temporary directory.
2. From backend run `npm run migrate` for 006_admin_workspace.sql and 007_pool_workspace.sql after the existing migrations. Use a database account allowed to create the private schema. Run `npm run typecheck`, then `npm run start`. Run `npm test` only against a disposable local database named porunai_club_test. The café test exercises published revisions in that test database.
3. From frontend run `npm run typecheck`, `npm run lint -- src/components/admin`, `npm run build` and `npm run start`. Rebuild using the intended API URL. The reviewed production build passed. Final pool editor request scheduling was type-checked and linted after that build. Admin lint passed with 20 warnings. Repository lint failed on pre-existing public component issues plus one pool editor error subsequently fixed. See logs.
4. For rollback restore the previous matched frontend and API builds. Keep additive database objects and migration bookkeeping intact to preserve staff history and drafts. Restore a verified snapshot to a separate database and reconcile newer writes before any database rollback. Avoid dropping active records.

## Staff shortcuts

- Find a reservation in Bookings by reference, name or phone. Select a reference for details. Use Check-in & QR for admission.
- Choose Dashboard → Block slot. Verify facility, resource, time and reason. Check the calendar after saving.
- Sports Turf → Hours & pricing opens the existing rates editor. Confirm day and overnight boundaries before publishing. Pool pricing is managed separately.
- Open CMS Studio, select the page, choose its section and upload a replacement image. Use the editor's draft and publish actions where available. Homepage service visibility under Settings changes immediately.
- Finance & GST → Refunds lists recorded refund states. Check the parent amount, visit breakdown and provider record before processing any adjustment. Export only the intended filters.

## Screenshots

| Page | Desktop | Phone |
| --- | --- | --- |
| overview | [1366px](overview-1366.png) | [390px](overview-390.png) |
| bookings | [1366px](bookings-1366.png) | [390px](bookings-390.png) |
| calendar | [1366px](calendar-1366.png) | [390px](calendar-390.png) |
| home-settings | [1366px](home-settings-1366.png) | [390px](home-settings-390.png) |
| finance | [1366px](finance-1366.png) | [390px](finance-390.png) |

[Watch the dashboard, booking drawer and calendar walkthrough](Porunai-admin.webm)
