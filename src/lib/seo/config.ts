/**
 * Centralized Technical SEO Configuration for Techmine CRM
 * Ensures consistent canonical URLs, brand entity metadata,
 * structured data, and high-intent feature pages across the entire app.
 */

const PRODUCTION_FALLBACK_URL = 'https://www.techmine.online';

/**
 * Resolves the canonical production site URL while strictly blocking
 * placeholder domains (e.g. crm.example.com) or localhost from leaking
 * into sitemaps, robots.txt, OpenGraph URLs, or canonical tags.
 */
export function getSiteUrl(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.NEXT_PUBLIC_APP_URL,
  ];

  for (const raw of candidates) {
    if (!raw) continue;
    const trimmed = raw.trim().replace(/\/+$/, '');
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host.endsWith('.example.com') ||
        host === 'example.com' ||
        host.endsWith('.local')
      ) {
        continue;
      }
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return trimmed;
      }
    } catch {
      continue;
    }
  }

  return PRODUCTION_FALLBACK_URL;
}

export const BRAND_INFO = {
  name: 'Techmine CRM',
  legalName: 'Techmine CRM Solutions',
  tagline: 'Official WhatsApp Business API, AI Chatbot & Coexistence CRM Platform',
  description:
    'Scale sales & support with Techmine CRM — Official Meta WhatsApp Business API, WhatsApp Coexistence (QR), AI Chatbots, Bulk Broadcasts & OTP Developer API.',
  phone: '+91-9511450914',
  phoneDisplay: '+91 9511450914',
  email: 'support@techmine.online',
  address: {
    streetAddress: 'Alambagh, In front of Apollo Hospital',
    addressLocality: 'Lucknow',
    addressRegion: 'Uttar Pradesh',
    postalCode: '226005',
    addressCountry: 'IN',
  },
  priceRange: '₹499 - ₹2,999/month',
  foundingDate: '2024',
} as const;

/**
 * Focused, high-intent SaaS keywords (clean & semantic — no city spam).
 */
export const CORE_SEO_KEYWORDS: string[] = [
  'Techmine CRM',
  'WhatsApp Business API',
  'WhatsApp CRM India',
  'Official Meta WhatsApp Cloud API',
  'WhatsApp AI Chatbot',
  'Bulk WhatsApp Broadcast Software',
  'WhatsApp Coexistence QR Engine',
  'WhatsApp Automation Platform',
  'WhatsApp OTP API',
  'Shared WhatsApp Team Inbox',
  'WhatsApp Marketing Software',
  'WhatsApp Follow-up Automation',
];

export interface LandingFaqItem {
  question: string;
  answer: string;
}

/**
 * Single source of truth for FAQs so visible HTML matches FAQPage JSON-LD 100%.
 */
export const LANDING_FAQS: LandingFaqItem[] = [
  {
    question: 'What is the Official WhatsApp Business API?',
    answer:
      "The WhatsApp Business API is Meta's official cloud platform designed for growing and enterprise businesses to communicate with customers at scale. Unlike the regular WhatsApp app, it supports multi-agent team inboxes, automated AI chatbots, verified templates, and REST API integrations.",
  },
  {
    question: 'Can I use WhatsApp CRM without paying Meta per-message fees?',
    answer:
      'Yes! Techmine CRM offers Dual-Engine connectivity. You can connect via the Official Meta Cloud API for high-volume templates & green tick verification, OR pair your existing phone via WhatsApp Coexistence (QR Scan) with zero Meta per-conversation charges.',
  },
  {
    question: 'How does the AI Chatbot & Automated Follow-up engine work?',
    answer:
      'You can configure separate AI Chatbots and multi-step follow-up sequences for both Coexistence and Cloud API channels. When a lead goes silent, Techmine CRM automatically sends timed follow-ups and cancels them immediately the moment the customer replies.',
  },
  {
    question: 'Can I send WhatsApp OTPs and alerts from my own app or website?',
    answer:
      'Yes! Techmine CRM includes a production-ready Developer REST API (/api/v1/messages) with secret API keys, IP allowlisting, OTP Copy-Code auto-binding, and real-time webhooks for Node.js, Python, PHP, Laravel, Shopify, and custom ERPs.',
  },
  {
    question: 'How many WhatsApp messages can I broadcast per day?',
    answer:
      'With Official Cloud API, message limits scale from 1,000 business-initiated conversations per 24 hours up to 10K, 100K, and unlimited tiers based on Meta quality ratings. Our smart delivery pacing ensures high inbox delivery rates.',
  },
  {
    question: 'Is my business and customer data secure?',
    answer:
      'Absolutely. All messages use end-to-end encrypted transport, API keys are SHA-256 hashed, tokens are AES-256 encrypted, and every endpoint is protected by an Edge Web Application Firewall (WAF) against SQLi, XSS, and SSRF attacks.',
  },
];

export interface SeoFeaturePage {
  slug: string;
  title: string;
  metaTitle: string;
  metaDescription: string;
  badge: string;
  heroHeadline: string;
  heroSubheadline: string;
  keywords: string[];
  highlights: { title: string; description: string }[];
  useCases: string[];
  faqs: LandingFaqItem[];
}

export const SEO_FEATURE_PAGES: SeoFeaturePage[] = [
  {
    slug: 'whatsapp-business-api',
    title: 'Official WhatsApp Business API Platform',
    metaTitle: 'Official WhatsApp Business API Platform & Cloud API CRM',
    metaDescription:
      'Connect Official Meta WhatsApp Business Cloud API in minutes. Send approved templates, automate replies, manage shared team inboxes & scale customer engagement.',
    badge: 'Official Meta Cloud API',
    heroHeadline: 'Official WhatsApp Business API Platform Built for High-Growth Teams',
    heroSubheadline:
      'Onboard via Meta Embedded Signup in under 5 minutes. Unlock verified business profiles, high-throughput template messaging, multi-agent CRM inbox, and real-time analytics.',
    keywords: [
      'Official WhatsApp Business API',
      'Meta WhatsApp Cloud API Provider',
      'WhatsApp Business API India',
      'WhatsApp CRM Software',
      'Meta Embedded Signup WhatsApp',
    ],
    highlights: [
      {
        title: '5-Minute Meta Embedded Signup',
        description:
          'Connect your Facebook Business Manager and WhatsApp Business Account (WABA) directly inside Techmine CRM without complex manual webhook setup.',
      },
      {
        title: 'Interactive Templates & Catalogs',
        description:
          'Submit and sync Meta-approved marketing, utility, and authentication templates with media headers, CTA URL buttons, quick replies, and copy-code OTP buttons.',
      },
      {
        title: 'Multi-Agent Shared Team Inbox',
        description:
          'Route incoming customer chats across sales and support agents with internal notes, lead pipelines, contact tags, and zero per-seat markup on Growth plans.',
      },
      {
        title: 'Enterprise Webhook & Analytics Engine',
        description:
          'Track real-time Sent, Delivered, Read, and Replied metrics for every conversation and broadcast campaign with sub-second status sync.',
      },
    ],
    useCases: [
      'E-commerce order confirmations, COD verification & abandoned cart recovery',
      'Real estate & education lead nurturing with automated brochure delivery',
      'Healthcare appointment reminders and diagnostic report sharing',
      'SaaS & Fintech customer onboarding and transactional alerts',
    ],
    faqs: [
      {
        question: 'How fast can I activate the Official WhatsApp Business API?',
        answer:
          'Using our Meta Embedded Signup flow, most businesses connect their number and send their first template message in under 5 minutes.',
      },
      {
        question: 'Does Techmine CRM charge extra markup on Meta conversation fees?',
        answer:
          'No hidden markup. You pay Meta directly for official conversation charges and only pay our transparent flat monthly/yearly platform subscription.',
      },
    ],
  },
  {
    slug: 'whatsapp-ai-chatbot',
    title: 'AI WhatsApp Chatbot & Automated Follow-ups',
    metaTitle: 'WhatsApp AI Chatbot & Automated Follow-Up Software',
    metaDescription:
      'Deploy 24/7 AI WhatsApp chatbots powered by Gemini, OpenAI & Claude. Combine keyword rules, knowledge base RAG & automatic lead follow-ups on Cloud API & QR.',
    badge: 'Dual-Channel AI Engine',
    heroHeadline: '24/7 AI WhatsApp Chatbot & Smart Automated Follow-up Sequences',
    heroSubheadline:
      'Convert inquiries into qualified leads while you sleep. Run independent AI sales closers, keyword triggers, and automated silence follow-ups on both Coexistence and Meta Cloud API.',
    keywords: [
      'WhatsApp AI Chatbot',
      'Automated WhatsApp Follow-up Software',
      'WhatsApp Auto Reply Bot',
      'AI Sales Agent WhatsApp',
      'No-Code WhatsApp Chatbot Builder',
    ],
    highlights: [
      {
        title: 'Hybrid AI + Keyword Routing',
        description:
          'Match instant pricing/FAQ keywords with zero latency, and let GPT/Gemini/Claude handle complex natural conversations grounded in your custom knowledge base.',
      },
      {
        title: 'Persistent Multi-Step Follow-Ups',
        description:
          'Automatically re-engage silent leads after 30 minutes, 24 hours, or 48 hours. The moment a lead replies, pending follow-ups auto-cancel intelligently.',
      },
      {
        title: 'Independent Dual Channels',
        description:
          'Configure separate personas, prompts, typing delays, and follow-up schedules for your Linked Phone (Coexistence) and Official Meta Cloud API.',
      },
      {
        title: 'Anti-Looping & Human Handoff',
        description:
          'Built-in turn-cap circuit breakers prevent infinite bot loops and seamlessly hand off complex inquiries to live agents in the Shared Inbox.',
      },
    ],
    useCases: [
      'Instant 24/7 lead qualification asking budget, timeline, and requirements',
      'Automated product recommendations and pricing quotes on WhatsApp',
      'Post-broadcast automated replies when prospects respond to a campaign',
      'Hands-free customer support FAQ resolution with human escalation',
    ],
    faqs: [
      {
        question: 'Which AI models work with Techmine CRM chatbots?',
        answer:
          'Techmine CRM supports Google Gemini, OpenAI (GPT-4o / GPT-4o-mini), and Anthropic Claude with your own API keys and custom business knowledge base.',
      },
      {
        question: 'Will the bot stop sending follow-ups when a customer replies?',
        answer:
          'Yes! Our follow-up scheduler automatically detects any inbound customer message and immediately cancels all remaining scheduled follow-up steps for that lead.',
      },
    ],
  },
  {
    slug: 'whatsapp-bulk-broadcast',
    title: 'Bulk WhatsApp Broadcast & Marketing Software',
    metaTitle: 'Bulk WhatsApp Broadcast & Campaign Marketing Software',
    metaDescription:
      'Send high-converting bulk WhatsApp broadcasts to thousands of opted-in contacts. Track live delivery, read & reply rates with smart audience segmentation.',
    badge: '98% Open Rate Campaigns',
    heroHeadline: 'Bulk WhatsApp Broadcast Software with Live Delivery & Reply Analytics',
    heroSubheadline:
      'Launch personalized WhatsApp marketing campaigns with rich images, PDFs, interactive buttons, and automated post-campaign replies — all tracked in real time.',
    keywords: [
      'Bulk WhatsApp Broadcast Software',
      'WhatsApp Bulk Messaging Platform',
      'WhatsApp Marketing Campaign Tool',
      'WhatsApp Promotional Messages API',
      'Bulk WhatsApp Sender India',
    ],
    highlights: [
      {
        title: 'Dynamic Variable Personalization',
        description:
          'Address every recipient by name, order ID, or custom CRM attribute automatically using CSV import or filtered CRM contact tags.',
      },
      {
        title: 'Live Read, Delivered & Reply Tracking',
        description:
          'Monitor campaign performance in real time with granular recipient statuses — Sent, Delivered, Read, Replied, and Failed — plus one-click CSV export.',
      },
      {
        title: 'Campaign Auto-Reply Triggers',
        description:
          'Attach an instant automated response when a recipient replies to your broadcast so hot leads get pricing or booking links immediately.',
      },
      {
        title: 'Scheduled & Paced Delivery',
        description:
          'Schedule festive offers, webinar reminders, and product launches in advance with built-in anti-ban smart pacing and Cloud API throughput.',
      },
    ],
    useCases: [
      'Festive sale announcements and exclusive coupon code broadcasts',
      'Webinar, workshop, and event attendance reminders',
      'New product catalog launches with interactive CTA buttons',
      'Re-engaging dormant CRM leads and past buyers',
    ],
    faqs: [
      {
        question: 'Can I import contacts from Excel or CSV for broadcasts?',
        answer:
          'Yes, you can upload CSV contact lists with custom fields and tags, deduplicate phone numbers automatically, and launch targeted broadcasts in seconds.',
      },
      {
        question: 'Can I broadcast to WhatsApp Groups as well?',
        answer:
          'Yes! Using our WhatsApp Coexistence (QR) channel, you can send scheduled announcements directly to your WhatsApp Groups and personal contacts.',
      },
    ],
  },
  {
    slug: 'whatsapp-coexistence',
    title: 'WhatsApp Coexistence (QR Engine & Dual-Device Sync)',
    metaTitle: 'WhatsApp Coexistence QR Engine — Zero Meta Fees CRM',
    metaDescription:
      'Pair your existing WhatsApp phone via QR scan in 10 seconds. Keep using WhatsApp on mobile while Techmine CRM runs 24/7 AI replies & broadcasts at ₹0 Meta fees.',
    badge: 'Zero Meta Per-Message Fees',
    heroHeadline: 'WhatsApp Coexistence — Keep Your Mobile App & Automate at ₹0 Meta Fees',
    heroSubheadline:
      'Scan a single QR code to link your personal or business WhatsApp number. Continue chatting normally on your phone while Techmine CRM powers AI auto-replies, shared inbox, and group broadcasts.',
    keywords: [
      'WhatsApp Coexistence CRM',
      'WhatsApp QR Code Automation',
      'WhatsApp CRM Without Meta Fees',
      'WhatsApp Group Broadcast Tool',
      'Dual Device WhatsApp CRM',
    ],
    highlights: [
      {
        title: '10-Second QR Code Pairing',
        description:
          'Link your existing WhatsApp or WhatsApp Business mobile app instantly via Linked Devices — no Meta Business verification or credit card required.',
      },
      {
        title: 'Simultaneous Mobile + CRM Usage',
        description:
          'Your mobile phone stays logged in with full chat history intact while your team replies, runs keyword flows, and tracks leads inside the CRM.',
      },
      {
        title: 'Direct WhatsApp Group Broadcasts',
        description:
          'Publish updates, flyers, and reminders directly into all your active WhatsApp Groups alongside 1-to-1 contact broadcasts.',
      },
      {
        title: 'Dedicated Coexistence AI Bot',
        description:
          'Run 24/7 AI replies, natural typing delays, keyword triggers, and automated follow-up sequences specifically tuned for your paired device.',
      },
    ],
    useCases: [
      'Small businesses & agencies starting WhatsApp automation at ₹499/month',
      'Coaching institutes & communities broadcasting daily updates to WhatsApp Groups',
      'Sales reps who want CRM auto-replies while still messaging clients on mobile',
      'Zero-cost transactional updates and follow-ups via Developer API',
    ],
    faqs: [
      {
        question: 'Will connecting via Coexistence log me out of my phone?',
        answer:
          'No! Coexistence uses WhatsApp Multi-Device Linked Devices protocol, so your mobile phone stays connected and synced at all times.',
      },
      {
        question: 'Can I upgrade to Official Cloud API later or use both together?',
        answer:
          'Yes! Techmine CRM lets you run Coexistence and Official Meta Cloud API side-by-side in the same workspace with independent bot configurations.',
      },
    ],
  },
  {
    slug: 'whatsapp-otp-api',
    title: 'WhatsApp OTP & External Developer REST API',
    metaTitle: 'WhatsApp OTP Verification & Developer REST API Gateway',
    metaDescription:
      'Integrate WhatsApp OTP verification, order alerts & CRM sync in any Node.js, Python, PHP or Laravel app. Secure REST API with IP allowlisting & real-time webhooks.',
    badge: 'Developer REST API v1',
    heroHeadline: 'Reliable WhatsApp OTP & Transactional Messaging REST API for Developers',
    heroSubheadline:
      'Deliver instant login OTPs with 1-tap Copy Code buttons, invoice PDFs, and automated order notifications directly from your backend — synced 100% to your CRM inbox.',
    keywords: [
      'WhatsApp OTP API',
      'WhatsApp REST API for Developers',
      'Send WhatsApp OTP Node.js Python PHP',
      'WhatsApp Transactional Messaging API',
      'WhatsApp Webhook API Integration',
    ],
    highlights: [
      {
        title: '1-Line OTP Auto-Binding',
        description:
          'Pass "otp_code": "849201" in POST /api/v1/messages and our gateway automatically binds both the template body and WhatsApp Copy Code button.',
      },
      {
        title: 'Smart Dual-Channel Routing',
        description:
          'Specify "channel": "cloud_api", "coexistence", or "auto" to route transactional messages through Meta WABA or your paired QR engine seamlessly.',
      },
      {
        title: 'Enterprise API Security',
        description:
          'Protected by SHA-256 hashed Bearer/X-API-Key authentication, granular scopes, per-key IP allowlists, rate limiting, and Edge WAF injection protection.',
      },
      {
        title: 'Live Playground & Multi-Language Snippets',
        description:
          'Test real API payloads directly in the Developer Hub and copy production-ready code for cURL, Node.js, Python, and PHP in one click.',
      },
    ],
    useCases: [
      'Instant WhatsApp login OTPs cheaper & faster than traditional SMS gateways',
      'Automated Shopify, WooCommerce, and custom e-commerce shipping alerts',
      'ERP invoice PDF delivery and payment receipt confirmations',
      'Two-way CRM contact sync and real-time inbound message webhooks',
    ],
    faqs: [
      {
        question: 'Which programming languages are supported?',
        answer:
          'Our standard JSON REST API works with any language or platform including Node.js, Next.js, Python, Django, FastAPI, PHP, Laravel, WordPress, Java, Go, and n8n/Zapier.',
      },
      {
        question: 'How are webhooks secured?',
        answer:
          'Every outbound webhook delivery is signed with an HMAC-SHA256 signature header and protected by strict SSRF guards blocking non-public IP targets.',
      },
    ],
  },
];

export function getFeaturePageBySlug(slug: string): SeoFeaturePage | undefined {
  return SEO_FEATURE_PAGES.find((p) => p.slug === slug);
}
