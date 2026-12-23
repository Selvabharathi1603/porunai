# Customer Connect

Open Super Admin > Business > Customer Connect. Existing staff integrations permission applies.

Implemented
- Booking customer sync and phone deduplication
- Search, service audiences, last visit and consent records
- Consent evidence and opt-out audit log
- Approved Meta text templates and optional customer-name variable
- Campaign drafts, schedule, review, queue and cancel
- PostgreSQL sending queue with concurrency locking
- Consent recheck, one message per rolling seven days and 9 AM–8 PM India quiet hours
- Signed delivery webhooks and STOP unsubscribe
- Delivery totals, existing green/gold theme and reduced-motion support

The six connect_* tables have been created and verified. Sending is disabled.
Authenticated snapshot, unauthenticated rejection, missing-credential handling, TypeScript and frontend component ESLint checks passed. No messages sent.

Required backend environment variables
WHATSAPP_ACCESS_TOKEN (or WHATSAPP_API_TOKEN)
WHATSAPP_PHONE_NUMBER_ID
WHATSAPP_BUSINESS_ACCOUNT_ID
WHATSAPP_GRAPH_VERSION (a currently supported Graph version for your Meta app)
WHATSAPP_APP_SECRET
WHATSAPP_VERIFY_TOKEN

Configure Meta messages webhooks to the HTTPS backend URL ending /api/whatsapp/connect-webhook.
Credentials remain server-side. Load templates in Campaigns to verify account access.
Use approved text templates with static buttons. Only one optional positional BODY variable {{1}} is supported and is replaced with the customer name.
Import does not opt anyone in. Record actual permission evidence before subscribing customers.
Send only after reviewing the audience and preview. Enable sending separately in Settings.

A long-running backend worker runs every 15 seconds. For serverless deployment use a secure authenticated scheduler to POST /api/admin/customer-connect/process with the existing staff authentication.
Serverless intervals are not reliable. Configure scheduling before enabling sending.
Uncertain provider outcomes are not automatically retried, to avoid duplicate delivery.
Meta approval, delivery and live account operation are not verified until credentials are configured.

Still outside this first version
Automatic booking reminders, public subscription preference forms, media templates, a test-message workflow, per-message report drilldown, and friend invitation sharing.

Local files only. Not deployed.
