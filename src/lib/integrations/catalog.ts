export type IntegrationCategory =
  | "E-Commerce"
  | "Automation & API"
  | "Payments"
  | "CRM";

export type IntegrationStatus = "live" | "coming_soon";

export interface IntegrationItem {
  slug: string;
  name: string;
  category: IntegrationCategory;
  status: IntegrationStatus;
  shortDesc: string;
  triggers: string[];
  badgeColor: string;
  iconBg: string;
  iconText: string;
  shortCode: string;
  liveHref?: string;
}

export const INTEGRATION_CATEGORIES: readonly ("All" | IntegrationCategory)[] = [
  "All",
  "E-Commerce",
  "Automation & API",
  "Payments",
  "CRM",
];

export const INTEGRATIONS_CATALOG: IntegrationItem[] = [
  {
    slug: "rest-api-webhooks",
    name: "Developer REST API & Webhooks",
    category: "Automation & API",
    status: "live",
    shortDesc:
      "Connect any website, backend, or ERP to send WhatsApp OTPs, order alerts & receive 2-way reply webhooks.",
    triggers: [
      "Send OTP & Verification Codes",
      "Real-time Message Delivery Status",
      "Inbound Customer Reply Webhooks",
      "Dual-Channel Auto Routing",
    ],
    badgeColor: "bg-[#E3F6E9] text-[#157A39]",
    iconBg: "bg-[#0B1F14]",
    iconText: "text-[#03CF65]",
    shortCode: "API",
    liveHref: "/docs",
  },
  {
    slug: "shopify",
    name: "Shopify",
    category: "E-Commerce",
    status: "coming_soon",
    shortDesc:
      "Automate Shopify abandoned cart recovery, COD confirmation, order updates & shipping tracking on WhatsApp.",
    triggers: [
      "Abandoned Checkout Recovery",
      "Order Confirmation & COD Verify",
      "Shipment & Tracking Alerts",
      "Shopify Customer & Tag Sync",
    ],
    badgeColor: "bg-amber-50 text-amber-700 border border-amber-200",
    iconBg: "bg-emerald-50 border border-emerald-200",
    iconText: "text-emerald-700",
    shortCode: "SH",
  },
  {
    slug: "woocommerce",
    name: "WooCommerce",
    category: "E-Commerce",
    status: "coming_soon",
    shortDesc:
      "Connect your WordPress WooCommerce store via REST keys to trigger instant order & cart WhatsApp messages.",
    triggers: [
      "New Order Confirmation Template",
      "Order Fulfilled / Delivered Notice",
      "Abandoned Cart WhatsApp Reminder",
      "Refund & Cancellation Updates",
    ],
    badgeColor: "bg-amber-50 text-amber-700 border border-amber-200",
    iconBg: "bg-violet-50 border border-violet-200",
    iconText: "text-violet-700",
    shortCode: "WC",
  },
  {
    slug: "zoho-crm",
    name: "Zoho CRM",
    category: "CRM",
    status: "coming_soon",
    shortDesc:
      "2-way lead sync with Zoho CRM — trigger instant WhatsApp welcome templates and log customer replies in Deals.",
    triggers: [
      "Instant New Lead Welcome Message",
      "Deal Stage Change Notifications",
      "Two-Way WhatsApp Chat History Sync",
      "Automated Follow-up Drip Sequences",
    ],
    badgeColor: "bg-amber-50 text-amber-700 border border-amber-200",
    iconBg: "bg-blue-50 border border-blue-200",
    iconText: "text-blue-700",
    shortCode: "ZH",
  },
  {
    slug: "razorpay",
    name: "Razorpay Payment Alerts",
    category: "Payments",
    status: "coming_soon",
    shortDesc:
      "Send automated payment links, GST invoices, and instant payment confirmation receipts directly on WhatsApp.",
    triggers: [
      "Instant Payment Link Dispatch",
      "Payment Success Invoice Receipt",
      "Failed / Pending Payment Retry",
      "Subscription Renewal Reminders",
    ],
    badgeColor: "bg-amber-50 text-amber-700 border border-amber-200",
    iconBg: "bg-sky-50 border border-sky-200",
    iconText: "text-sky-700",
    shortCode: "RP",
  },
  {
    slug: "pabbly-connect",
    name: "Pabbly Connect",
    category: "Automation & API",
    status: "live",
    shortDesc:
      "Trigger automated WhatsApp messages from 1,000+ apps (Google Forms, Facebook Leads, Typeform) via Webhook API.",
    triggers: [
      "Google Forms / Typeform Lead Alert",
      "CRM Stage Triggered Broadcast",
      "Spreadsheet Row to WhatsApp Send",
      "Custom JSON Payload Routing",
    ],
    badgeColor: "bg-[#E3F6E9] text-[#157A39]",
    iconBg: "bg-[#E3F6E9] border border-[#03CF65]/30",
    iconText: "text-[#157A39]",
    shortCode: "PC",
    liveHref: "/docs",
  },
  {
    slug: "zapier",
    name: "Zapier",
    category: "Automation & API",
    status: "live",
    shortDesc:
      "Connect HubSpot, Calendly, Notion & 2,000+ workflows to Techmine CRM using our Developer REST API.",
    triggers: [
      "Calendly Booking Confirmations",
      "HubSpot / Pipedrive New Lead Ping",
      "Webhook Event Automations",
      "Multi-Step App Orchestration",
    ],
    badgeColor: "bg-[#E3F6E9] text-[#157A39]",
    iconBg: "bg-orange-50 border border-orange-200",
    iconText: "text-orange-600",
    shortCode: "ZP",
    liveHref: "/docs",
  },
  {
    slug: "google-sheets",
    name: "Google Sheets",
    category: "Automation & API",
    status: "coming_soon",
    shortDesc:
      "Send personalized WhatsApp templates automatically whenever a new customer row is added to your Google Sheet.",
    triggers: [
      "New Row Instant Template Send",
      "Scheduled Bulk Row Sync",
      "Two-Way Reply Status Logging",
      "Lead Qualification Export",
    ],
    badgeColor: "bg-amber-50 text-amber-700 border border-amber-200",
    iconBg: "bg-emerald-50 border border-emerald-200",
    iconText: "text-emerald-700",
    shortCode: "GS",
  },
  {
    slug: "leadsquared",
    name: "LeadSquared",
    category: "CRM",
    status: "coming_soon",
    shortDesc:
      "Sync LeadSquared sales pipelines with Techmine Shared Inbox and send automated WhatsApp follow-ups.",
    triggers: [
      "Lead Capture Auto-Greeting",
      "Agent Assignment Sync",
      "Activity Timeline Chat Sync",
      "Drip Re-engagement Templates",
    ],
    badgeColor: "bg-amber-50 text-amber-700 border border-amber-200",
    iconBg: "bg-indigo-50 border border-indigo-200",
    iconText: "text-indigo-700",
    shortCode: "LS",
  },
];

export function getIntegrationBySlug(slug: string): IntegrationItem | undefined {
  return INTEGRATIONS_CATALOG.find((item) => item.slug === slug);
}
