# ChatFlyr CRM - System Architecture, Features & Roles Documentation (Contaxt.md)

---

## 1. Project Overview & Platform Identity

- **Application Name**: **ChatFlyr CRM** (formerly WaCRM / Botify.ai CRM)
- **Architecture**: Multi-tenant WhatsApp CRM & Marketing Automation SaaS
- **Core Stack**:
  - **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Framer Motion, Lucide Icons, Shadcn UI
  - **Database & Primary Backend**: **Firebase Firestore & Firebase Authentication** (migrated from Supabase for optimized SaaS scalability & cost efficiency)
  - **Database Backup & Fallback**: Complete Supabase data backup maintained locally (`supabase_backup/`) with dual ENV configurations
  - **WhatsApp Engines**: Dual connectivity (Official Meta Cloud API + Baileys Coexistence QR Engine)
  - **Billing & Subscriptions**: Razorpay integration, 5-day auto-trial system, tiered SaaS plans
  - **Internationalization**: `next-intl` (Multi-language support: English, Hindi, etc.)

---

## 2. Advanced Role-Based Access Control (RBAC) & Plan Feature Matrix

The system enforces a clean, strict separation between **Platform Admin (Super Admin)** and **Regular Users (Tenants/Customers)**.

### A. Platform Admin (Super Admin)
- **Identification**: Any account where `profiles.role = 'admin'` or the user's email matches designated platform admin emails (`ansarisaifuddin732@gmail.com`, `kisandeveloper2@gmail.com`, or configured via `ADMIN_EMAILS` / `NEXT_PUBLIC_ADMIN_EMAILS`).
- **All-Power Full Access**:
  - **No Subscription Restrictions**: Admin accounts are automatically granted `status: 'active'`, `plan: 'enterprise'`, `daysRemaining: 99999`, and unlimited quotas (`currentPlanLimits: { messages: -1, contacts: -1, users: -1 }`).
  - **No Buy / Upgrade Prompts**: Admin never sees the "Trial Banner", "Trial Expired", or "Upgrade Plan" buttons anywhere.
  - **Gating Bypass**: Admin bypasses all middleware gates and frontend `SubscriptionGate` checks unconditionally.
  - **Admin Navigation**: The purple **Admin** button is rendered in the sidebar and Command Menu (`Ctrl+K`) exclusively for platform admins.
  - **Admin Control Panel (`/admin`)**:
    - **Platform Overview Stats**: Total Registered Users, Active Subscriptions, 5-Day Trial Users, Total Revenue.
    - **Users Management Tab**: View all platform users, their role (`User` vs `Admin`), status, current plan, trial expiry date, change plan directly from a dropdown, grant +7 days trial, or block/unblock.
    - **Customer Payments Tab**: Live audit log of all customer Razorpay transactions, customer names, emails, amounts in INR (`₹`), plan bought, and reference IDs.

### B. Regular Users (Tenants / Businesses)
- **Role Assignment**: All new signups automatically receive `profiles.role = 'user'`.
- **5-Day Free Trial (ALL FEATURES 100% UNLOCKED)**:
  - Automatically receives 5 full days of free trial starting from account registration time (`created_at + 5 days`).
  - **Every single feature is unlocked during the trial**: Meta Cloud API, QR Coexistence, Bulk Broadcasts, Automations, Flow Builder, AI Chatbot Assistant, Shared Inbox, and CRM Pipelines.
  - **Top Red UI Countdown Banner**: Displays live ticking countdown boxes: `[XXd] : [XXh] : [XXm] : [XXs]`.
- **Post-Trial Expiration & Automatic Billing Redirect**:
  - Once the 5 days end without an active subscription:
    - **Strict Gating**: All operational routes (`/dashboard`, `/inbox`, `/broadcasts`, `/automations`, `/contacts`, `/pipelines`, `/flows`, `/agents`) and send action buttons are completely blocked.
    - **Auto-Redirect to Billing**: Attempting to access any protected action or page immediately redirects the user directly to `/billing?expired=true`.
    - **Exempt Pages**: Only `/billing`, `/settings`, and `/profile` remain accessible so the user can upgrade.

---

## 3. Tiered Plan Feature & Access Matrix

| Plan Tier | Price | Messaging Quota | Contacts | Agents | Allowed Features | Excluded Features |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **5-Day Free Trial** | Free | 5,000 | 2,500 | 3 | **ALL FEATURES 100% ENABLED** (Cloud API, QR Coexistence, Broadcasts, Automations, Flows, AI Reply, CRM Pipelines) | None |
| **Coexistence (QR Only)** | ₹499 / mo | 10,000 | 5,000 | 2 | **WhatsApp Phone QR Coexistence Engine**, Phone + Web Simultaneous Usage, Direct Number & Group Broadcasts, Live Shared Inbox (2 Agents) | Cloud API Templates, No-Code Flow Builder, AI Automation |
| **Essential** | ₹699 / mo | 15,000 | 15,000 | 5 | Cloud API, QR Coexistence, Live Shared Inbox, Bulk Broadcasts, No-Code Flow Builder, CRM Pipelines | AI Automation Suite, Developer API |
| **Growth (Most Popular)** | ₹2,499 / mo | 50,000 | Unlimited | 15 | Cloud API, QR Coexistence, Broadcasts, Automations, Visual Flow Builder, AI Auto-Reply, Pipelines, **Developer REST API Integration, Instant WhatsApp OTP Send System** | None |
| **All-In-One Enterprise** | ₹2,999 / mo | Unlimited | Unlimited | Unlimited | Unlimited Everything, Dedicated Manager, Custom Integrations, **Full Developer API + Webhooks, High-Priority OTP & Transactional Speed**, Mobile App Support | None |
| **Platform Super Admin** | Free | Unlimited | Unlimited | Unlimited | Unrestricted master access to all features and admin console | None |

---

## 4. Payment Tracking & Details

### A. On User Billing & Profile Page (`/billing`, `/profile`)
- **Active Plan & Permissions Card**:
  - Displays current plan name, active status, days remaining or expiration date.
  - Shows visual status tags for each feature (e.g., "Meta Cloud API: Enabled", "QR Coexistence: Enabled", "Bulk Broadcasts: Enabled", "AI Smart Reply: Enabled").
  - Displays quota meters (Messages used vs limit, Contacts vs limit).
- **Payment & Transaction History Table**:
  - Displays complete historical record of payments: Date & Time, Description (e.g. `Plan: GROWTH (Monthly)`), Amount in INR (`₹`), Razorpay Reference ID (`pay_XXXX`), and Status (`Success`).

### B. On Admin Control Panel (`/admin`)
- **Customer Payments Audit Table**:
  - Full visibility into every payment made by any user on the platform.
  - Customer Name & Email (e.g. `KISAN CHOICE - ecokisanchoice@gmail.com`).
  - Account Name.
  - Description & Plan Purchased.
  - Exact Amount Paid in Rupees.
  - Razorpay Payment Reference ID.
  - Real-time timestamps and payment status (`Success (Paid)`).

---

## 5. Core Features & Working Details

### 1. Dual WhatsApp Connectivity Engine
- **Meta Official Cloud API (WABA)**: Direct integration with Meta Graph API (v19.0+). Handles business-initiated broadcast messages using Meta-approved templates. Webhook processing with HMAC-SHA256 signature verification.
- **Coexistence QR Engine (Baileys)**: Multi-device pairing via QR code scanner. Allows businesses to use their existing WhatsApp phone application simultaneously with the web CRM without losing mobile access.

### 2. Live Shared Team Inbox (`/inbox`)
- Real-time chat sync with multi-agent assignments, tag filtering, templates, quick replies, and unread badges.

### 3. Broadcasts & Campaign Manager (`/broadcasts`)
- Send WhatsApp bulk messages to hundreds or thousands of contacts. Meta template variable replacements, contact audience targeting, anti-ban pacing delays, and live delivery status tracking (Sent, Delivered, Read, Failed).

### 4. Visual Automation Builder (`/automations`, `/flows`)
- Visual node-based workflow canvas. Triggers: keyword matches, new contact, incoming message. Actions: message dispatch, agent routing, condition branches, and delay timers.

### 5. AI Chatbot & Smart Auto-Reply (`/settings?tab=ai`)
- Bring-Your-Own-Key (BYOK) architecture for OpenAI and Anthropic. Configurable system persona, prompt instructions, and contextual automated replies.

### 6. CRM Contacts & Pipelines (`/contacts`, `/pipelines`)
- Contact profiles, custom fields, tags, CSV import/export. Kanban sales deal pipeline with configurable stages, drag-and-drop movement, and deal values.

### 7. Razorpay Payments & Subscriptions (`/billing`)
- Direct integration with Razorpay checkout. Webhook verification, automatic wallet credits, subscription renewal, and invoice generation.

---

## 6. Layout & Navigation Structure

```
ChatFlyr CRM
├── Header (Top Navigation)
│   ├── Trial Countdown Banner (Top Red UI - 5 Days live countdown or Expired block)
│   ├── Global Command Search (Ctrl+K)
│   ├── Language Locale Selector (EN / HI)
│   ├── Dark / Light Mode Switcher
│   └── User Avatar & Quick Menu
│
├── Sidebar Navigation
│   ├── Brand Logo ("ChatFlyr")
│   ├── Quick Action Bar:
│   │   ├── Primary Button: "+ New Campaign" (Emerald Green)
│   │   ├── Pill: "Cloud API" (Meta configuration link)
│   │   └── Pill: "QR Scan" (Baileys Coexistence QR link)
│   ├── Main Navigation Links:
│   │   ├── Dashboard (/dashboard)
│   │   ├── Chats (/dashboard/chats)
│   │   ├── Coexistence (/dashboard/coexistence)
│   │   ├── Inbox (/inbox)
│   │   ├── Notifications (/notifications)
│   │   ├── Contacts (/contacts)
│   │   ├── Pipelines (/pipelines)
│   │   ├── Bulk Messages (/broadcasts)
│   │   ├── Automations (/automations)
│   │   ├── Flows [Beta] (/flows)
│   │   ├── Keyword Flow (/keyword-flows)
│   │   ├── Billing & Plans (/billing)
│   │   └── AI Agents (/agents)
│   ├── Bottom Utility Links:
│   │   ├── Settings (/settings)
│   │   ├── Admin (Exclusive to Platform Super Admins only)
│   │   └── Profile (/profile)
│   └── User Footer (Avatar, User Name, Email & Role Chip)
```

---

## 7. Firebase Migration & Database Protection (Zero Data Loss)

### A. Firebase Primary Architecture
- **Firebase Project ID**: `whatsapp-saas-7ab44`
- **Auth Domain**: `whatsapp-saas-7ab44.firebaseapp.com`
- **Storage Bucket**: `whatsapp-saas-7ab44.firebasestorage.app`
- **App ID**: `1:636788413828:web:485159899275395362b9d1`
- **Measurement ID**: `G-C9RF03BW2H`
- **Client SDK**: Configured via `src/lib/firebase/client.ts`
- **Admin SDK**: Configured via `src/lib/firebase/admin.ts` for privileged backend operations

### B. 100% Zero-Loss Database Audit & Backup
All live data from Supabase was thoroughly audited and exported into structured JSON collections (`supabase_backup/`):
- `contacts.json`: 1,988 records
- `broadcast_recipients.json`: 3,452 records
- `messages.json`: 216 records
- `conversations.json`: 66 records
- `broadcasts.json`: 45 records
- `ai_usage_log.json`: 31 records
- `pipeline_stages.json`: 15 records
- `contact_tags.json`: 10 records
- `flow_nodes.json`: 7 records
- `accounts.json`: 4 records
- `profiles.json`: 4 records
- `message_templates.json`: 4 records
- `pipelines.json`: 3 records
- `keyword_flows.json`: 2 records
- `tags.json`: 2 records
- `automations.json`: 1 record
- `automation_steps.json`: 1 record
- `deals.json`: 1 record
- `flows.json`: 1 record
- `quick_replies.json`: 1 record
- `whatsapp_config.json`: 1 record
- `contact_notes.json`: 1 record
- `ai_configs.json`: 1 record
- **Grand Total Data Preserved**: **5,857 records**

### C. Security & Credentials
- All Firebase client and admin configurations are stored securely in `.env.local`.
- Supabase credentials remain preserved as an inactive fallback to guarantee business continuity.
- Tokens and secrets continue to use AES-256-GCM encryption with `ENCRYPTION_KEY`.

---

## 8. Recent Working Features Added (September 24–25, 2026)

### 1. Coexistence Session Auto-Adoption & Connection Stability
- **Global Mutex Connection Locking**: Implemented `global.waConnectionLocks` in Baileys service to prevent race conditions during concurrent socket initialization.
- **Companion Pairing Fix**: Corrected credential validation by checking `creds.me.id` alongside `creds.registered`, preventing automatic disconnection on page refresh for linked multi-device WhatsApp companion sessions.
- **Session Folder Auto-Adoption**: Server automatically scans and adopts existing registered session folders on disk upon startup or reconnect.
- **Direct Contacts & Group Fetching**: Optimized `/api/whatsapp/baileys/chats` to fetch all 1,988 contacts directly from Firestore as well as active WhatsApp groups for complete conversation listing.

### 2. Primary Database Activation (Firebase Firestore & Auth) & 100% Data Sync
- **Primary Backend Shift**: Full transition to **Firebase Firestore** (`whatsapp-saas-7ab44`, region `asia-south2`) and Firebase Auth for all CRUD operations and user session management.
- **100% Zero-Loss Migration**: Successfully exported, validated, and synchronized 5,857 records across 24 database collections (1,988 contacts, 3,452 broadcast recipients, 216 messages, 66 conversations, 45 broadcasts, 15 pipeline stages, 4 profiles, 4 accounts, etc.).
- **Dual Config Continuity**: Supabase backup database maintained locally as an offline fallback while Firestore handles 100% of live traffic.

### 3. AI Chatbot Studio & Multi-Step Automated Follow-Up Engine
- **AI Chatbot Studio (`/dashboard/chatbot`)**: Built visual management interface for AI auto-reply rules and personas (Sales Representative, Customer Support, Lead Qualifier, Custom Prompt).
- **Automated Follow-Up Runner (`src/lib/chatbot/*`)**: Multi-step sequential follow-ups triggered after initial contact, featuring customizable typing delays, retry limits, and status tracking.
- **Keyword & Intent Matching**: Flexible triggers for inbound messages based on exact, partial, or regex keyword rules.

### 4. Pricing Plan Restructuring & 5% OFF Yearly Billing Discount
- **Removal of ₹10 Starter Plan**: Removed the legacy ₹10 testing plan from the Landing Page (`PricingSection.tsx`), Billing Page (`billing/page.tsx`), Admin Page (`admin/page.tsx`), `plan-features.ts`, and Razorpay order creation endpoints. Baseline paid tier set to Essential (₹999/mo).
- **5% OFF Yearly Billing**: Updated yearly billing logic with a prominent `(Save 5% OFF)` badge and accurate annual price calculation (`monthlyPrice * 0.95 * 12`): Essential (₹949/mo billed annually), Growth (₹1,899/mo), and Enterprise (₹3,799/mo).

### 5. Platform Admin Coupon Management Console & User Checkout Coupon System
- **Admin Coupon Management (`/admin` - Coupons Tab)**: Platform admins can create discount promo codes with percentage (`%`) or fixed (`₹`) discounts, set maximum usage limits, select expiry dates, toggle coupon status (`Active`/`Inactive`/`Expired`), and delete coupons.
- **User Checkout Coupon Validation**: Integrated "Have a Promo or Coupon Code?" widget on `/billing` page with real-time validation via `/api/billing/coupons/apply`.
- **Server-Side Razorpay Discount Engine**: Discount calculation enforced on the server within `/api/billing/razorpay/create-order` endpoint, updating coupon `used_count` directly in the Firestore `coupons` collection.

### 6. Shared Team Inbox & UI Usability Enhancements
- **Tab & Button UI Optimization**: Increased button sizes, improved active tab visual contrast, and made section tab bars scrollable for seamless navigation across responsive viewports.
- **Enhanced Chat & Group Display**: Consolidated direct customer contacts and group chats into a single unified inbox search and filter view.

### 7. Meta WhatsApp Cloud API Live Dashboard Verification & Auto-Redirect
- **Live Connected Hero Banner**: Replaced generic welcome banner with a real-time **Meta Cloud API Live & Verified Status Hero Banner** on `/dashboard`, displaying the verified business name, live display phone number, quality rating, webhook sync indicator (200 OK), and direct action links (Open Inbox, Send Campaign, AI Auto-Reply, API Settings).
- **Embedded Signup 1-Click Auto-Save**: Enhanced the Facebook OAuth exchange pipeline in `whatsapp-config.tsx` to automatically persist credentials and redirect directly to `/dashboard` upon completion without requiring manual re-saving.
- **Resilient Webhook Verification**: Updated `/api/whatsapp/webhook` GET verification handler with environment variable fallback (`META_VERIFY_TOKEN`) to guarantee immediate Meta developer console webhook verification.

### 8. Meta Cloud API Messaging Limits Guide & One-Click Disconnect
- **Live Limits & Account Tier Breakdown**: Added expandable guide in `whatsapp-live-guide.tsx` on `/dashboard` showcasing Meta messaging tiers: Tier 1 (1k/day standard), Tier 2 (10k/day growth), Tier 3 (100k/day pro), and Tier 4 (unlimited enterprise), with 3 concrete steps to level up account tiers.
- **Confirmation Disconnect Modal**: Integrated a clean confirmation dialog allowing users to invoke `DELETE /api/whatsapp/config` to safely unbind Cloud API credentials without losing local customer chat records or history.

### 9. Fast Coexistence Architecture Guide & SaaS UI Overhaul
- **Comprehensive Coexistence Guide Component (`src/components/dashboard/coexistence-guide.tsx`)**: Placed directly below the QR connect interface on `/dashboard/coexistence`. Features:
  - Clear explanation in bilingual Hinglish/Hindi & English explaining what Coexistence is (*"Phone bhi chalega + CRM bhi chalega"*).
  - 3-step visual workflow architecture: 1-Click QR Scan, Real-Time Bi-Directional Sync, and Supercharged Automations.
  - Side-by-side SaaS comparison matrix: Coexistence (Phone QR) vs Official Meta Cloud API (phone app usage, group broadcasts, template approval, per-message costs, suitability).
  - Key Superpowers breakdown: WhatsApp Group Broadcaster, 24/7 AI Auto-Reply Studio, Scheduled Group Reminders, Direct Number Bulk Dispatch, Shared Team Inbox, Anti-Ban Protection Buffer.
  - Safe usage & anti-ban guidelines (safe warmup, volume pacing, personal chat activity).
  - Interactive FAQ accordion addressing phone battery/internet, safety, and simultaneous app usage.
- **SaaS-Grade UI & Color Scheme Upgrade**: Redesigned header with animated pulse status indicator, high-tech emerald-to-teal glass gradient cards, jewel-toned feature chips, and modern gradient buttons with micro-interactions.

### 10. Persistent Meta Cloud Storage & Permanent Multi-Session Anti-Disconnect
- **Automatic Long-Lived Token Upgrades**: Updated `/api/whatsapp/auth/callback` and `/api/whatsapp/auth/exchange` to automatically exchange short-lived OAuth tokens (1-2 hour lifetime) for 60-day long-lived access tokens via `grant_type=fb_exchange_token`.
- **System User Permanent Token Auto-Healing**: Wired up environment permanent token (`permanent_token` / `PERMANENT_TOKEN`). If an OAuth token expires or needs refresh, the system verifies and auto-heals the encrypted database token with the permanent token.
- **Complete Account Details Database Persistence**: Added migration `047_whatsapp_config_metadata.sql` and dual-write to Firebase Firestore (`whatsapp_configs` collection) storing verified business name, display phone number, and quality rating.
- **Fail-Safe Next-Day Session Preservation**: Enhanced `GET /api/whatsapp/config` so accounts previously connected will never be falsely kicked into disconnected state during temporary Meta network timeouts or rate limits. Only explicit user disconnect (`DELETE /api/whatsapp/config`) marks the account as disconnected.

---

## 9. Developer REST API, External Integrations & Meta Multi-Tenant Billing Architecture (November 2026)

### 1. Developer REST API Gateway (`/api/v1/*`)
- **Purpose**: Enables external platforms (E-commerce websites, Shopify, WooCommerce, ERP software, custom Python/Node.js backends, OTP microservices) to programmatically send WhatsApp messages and manage contacts through the client's CRM workspace without opening the CRM UI.
- **Dedicated Developer Hub UI (`/developer` & `/settings?tab=api`)**:
  - **API Key Management**: Create, view, copy, and immediately revoke scoped API keys with optional IP allowlists (`allowed_ips`) and customizable expiration (30 days, 90 days, 1 year, Never).
  - **Granular Scopes**: Support for `messages:send`, `messages:read`, `contacts:write`, `contacts:read`, `webhooks:manage`, etc.
  - **Cryptographic Key Storage**: Keys are generated using standard `wacrm_live_...` prefix with secure random bytes. Only SHA-256 hashes are persisted in Firestore; raw keys are revealed strictly once upon creation.
  - **Interactive Live Playground**: Allows clients to test sending live WhatsApp messages directly from the dashboard UI with auto-generated code snippets in **cURL**, **Node.js (fetch)**, **Python (requests)**, and **PHP (curl)**.
  - **Live Request Audit Logs**: Displays real-time API logs (`accounts/{accountId}/api_logs`) capturing endpoint, HTTP status code (200/201/400/403/500), latency duration in ms, recipient phone number, and error messages.

### 2. Bidirectional Outbound Webhooks & HMAC-SHA256 Signatures
- **Real-Time Event Dispatch (`/api/v1/webhooks`)**: Clients can register secure HTTPS webhook endpoints to receive instant event dispatches:
  - `message.sent`: Fired immediately when an outbound message is sent via API.
  - `message.received`: Fired when a customer sends an inbound message.
  - `message.status_updated`: Fired when message delivery status updates (`delivered`, `read`, `failed`).
- **Security & Integrity**:
  - Deliveries are signed using HMAC-SHA256 headers (`X-Wacrm-Signature`) so client backends can cryptographically verify payload integrity.
  - Strict SSRF protection blocks webhooks targeting non-routable, loopback, or private internal IP ranges.

### 3. Automatic CRM Sync & Contact Self-Healing
- **Instant CRM Contact & Conversation Auto-Provisioning**:
  - When an external system dispatches a message via `/api/v1/messages`, the CRM automatically checks if the recipient exists. If not, it provisions a new Contact and Conversation thread on-the-fly (`contactCreated: true`).
  - The dispatched message is mirrored immediately to the Live Shared Inbox (`accounts/{accountId}/conversations/{convId}/messages`), allowing human agents to seamlessly take over the conversation from the CRM interface.
- **Fail-Safe Account Context Self-Healing**:
  - `getCurrentAccount()` and route handlers accept direct token extraction from both `Authorization: Bearer <idToken>` and cookies, with automatic profile and account creation if missing in Firestore.

### 4. Meta Multi-Tenant Cloud API Billing & Cost Deduction Model
- **100% Client-Side Cost Deduction**:
  - Every client connects via Meta OAuth / Embedded Signup under their own Meta Business Manager.
  - Messages sent through the Developer API or Bulk Broadcasts use the **client's own WABA (WhatsApp Business Account) and Phone Number ID**.
  - **Meta deducts conversation costs directly from the CLIENT'S own Credit/Debit card or line of credit** registered in their Meta Business Manager. **Zero financial liability or per-message deduction occurs on the Platform Admin's account**.
- **Official Meta Cloud API Conversation Rates (24-Hour Rolling Window)**:
  - **Service (Customer-Initiated)**: 1,000 free conversations per month for every WABA.
  - **Authentication (OTP)**: ~₹0.11 / conversation (India).
  - **Utility (Order confirmations, delivery tracking)**: ~₹0.11 / conversation (India).
  - **Marketing (Promotional broadcasts)**: ~₹0.78 / conversation (India).
  - Within any active 24-hour conversation window, subsequent messages in the same category incur no additional Meta charges.

### 5. Meta Payment Method Guard & Bulk Messaging Safeguards
- **Unverified Account Free Tier**:
  - Meta permits up to **250 unique business-initiated conversations per rolling 24-hour period** on unverified numbers without adding a payment card.
- **Automatic Payment Method Detection (`/api/whatsapp/config`)**:
  - Real-time Graph API inspection checks `primary_funding_id` and `currency` on the client's WABA.
  - If no credit/debit card is linked in Meta Business Manager, the Settings dashboard surfaces a prominent amber alert:
    > *"Meta Payment Method Not Added (Credit/Debit Card Required for Bulk)"*
    with a direct one-click action button: **"Add Card in Meta Billing Hub"**.
- **Actionable Error Interception**:
  - If a client exceeds the 250 free limit without a payment card, the system intercepts Meta's raw error code `131042` in both `send-message.ts` and `broadcast-runner.ts`, presenting clear, human-readable instructions explaining that a payment card must be added in Meta Business Manager to unlock higher volume tiers.
