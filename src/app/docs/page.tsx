import type { Metadata } from "next";
import Link from "next/link";
import { Terminal, ShieldCheck, KeyRound, Webhook, ArrowRight, Code2 } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import FinalCTA from "@/components/landing/FinalCTA";
import WhatsAppFloatingButton from "@/components/landing/WhatsAppFloatingButton";
import { JsonLd } from "@/components/seo/json-ld";
import { buildBreadcrumbSchema } from "@/lib/seo/json-ld";

export const metadata: Metadata = {
  title: "Developer API Documentation — WhatsApp REST API, OTP & Webhooks",
  description:
    "Complete REST API docs for Techmine CRM. Send WhatsApp OTPs, templates, media, and Coexistence messages from Node.js, Python, PHP, or Laravel with webhook events.",
  alternates: {
    canonical: "/docs",
  },
};

const ENDPOINTS = [
  { method: "GET", path: "/api/v1/me", scope: "Valid API Key", desc: "Verify credentials, workspace identity, and active key scopes." },
  { method: "POST", path: "/api/v1/messages", scope: "messages:send", desc: "Send text, approved Meta templates, OTPs, media, or Coexistence QR messages." },
  { method: "GET", path: "/api/v1/contacts", scope: "contacts:read", desc: "List & search CRM contacts with cursor pagination and tag filters." },
  { method: "POST", path: "/api/v1/contacts", scope: "contacts:write", desc: "Create or upsert contacts with custom attributes and audience tags." },
  { method: "GET", path: "/api/v1/conversations", scope: "conversations:read", desc: "Retrieve inbox conversation threads with unread counts and status." },
  { method: "POST", path: "/api/v1/broadcasts", scope: "broadcasts:send", desc: "Trigger high-throughput WhatsApp template broadcasts up to 1,000 recipients/request." },
  { method: "POST", path: "/api/v1/webhooks", scope: "webhooks:manage", desc: "Subscribe to HMAC-SHA256 signed real-time message and status webhooks." },
];

export default function DocsPage() {
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "API Documentation", path: "/docs" },
  ]);

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans">
      <JsonLd data={breadcrumb} />
      <Navbar />

      <main className="pt-28 sm:pt-32">
        {/* Header */}
        <section className="bg-slate-950 text-white py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-5xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-xs font-bold mb-5">
              <Terminal className="w-3.5 h-3.5" />
              <span>REST API v1 • Production Ready</span>
            </div>
            <h1 className="text-3xl sm:text-5xl font-heading font-extrabold tracking-tight mb-4">
              Techmine CRM Developer API &amp; WhatsApp OTP Docs
            </h1>
            <p className="text-slate-300 text-base sm:text-lg max-w-3xl leading-relaxed mb-8">
              Integrate WhatsApp Cloud API and Coexistence messaging directly into Node.js, Next.js, Python, PHP, Laravel, Shopify, or custom ERP applications in minutes.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#00A884] hover:bg-[#008f70] text-white font-semibold text-sm transition-colors"
              >
                <span>Generate Your API Key</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/features/whatsapp-otp-api"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white/10 hover:bg-white/15 text-white border border-white/20 font-semibold text-sm transition-colors"
              >
                <span>Explore WhatsApp OTP API</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Quickstart & Security */}
        <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-14">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50/70">
              <KeyRound className="w-6 h-6 text-[#00A884] mb-3" />
              <h2 className="font-bold text-slate-900 mb-2">Bearer &amp; X-API-Key Auth</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Authenticate every call using <code className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-900 font-mono text-xs">Authorization: Bearer wacrm_live_...</code> or <code className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-900 font-mono text-xs">X-API-Key</code>.
              </p>
            </div>
            <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50/70">
              <ShieldCheck className="w-6 h-6 text-[#00A884] mb-3" />
              <h2 className="font-bold text-slate-900 mb-2">IP Allowlist &amp; Edge WAF</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Restrict secret API keys to specific server IPs with granular scopes, SHA-256 key hashing, rate limiting, and real-time WAF injection blocking.
              </p>
            </div>
            <div className="p-6 rounded-2xl border border-slate-200 bg-slate-50/70">
              <Webhook className="w-6 h-6 text-[#00A884] mb-3" />
              <h2 className="font-bold text-slate-900 mb-2">HMAC Signed Webhooks</h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                Receive instant webhooks for inbound customer replies and delivery receipts with cryptographic signature verification and SSRF protection.
              </p>
            </div>
          </div>

          {/* Code Sample */}
          <div>
            <div className="flex items-center gap-2 mb-4">
              <Code2 className="w-5 h-5 text-[#00A884]" />
              <h2 className="text-2xl font-heading font-extrabold text-slate-900">
                Quickstart: Send a WhatsApp OTP via REST API
              </h2>
            </div>
            <pre className="p-6 rounded-2xl bg-slate-950 text-emerald-300 text-xs sm:text-sm overflow-x-auto font-mono leading-relaxed border border-slate-800">
{`curl -X POST "https://www.techmine.online/api/v1/messages" \\
  -H "Authorization: Bearer wacrm_live_YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "to": "+919876543210",
    "channel": "auto",
    "type": "template",
    "template_name": "otp_verification",
    "otp_code": "849201"
  }'`}
            </pre>
          </div>

          {/* Endpoints Reference Table */}
          <div>
            <h2 className="text-2xl font-heading font-extrabold text-slate-900 mb-5">
              Core API Endpoints Reference
            </h2>
            <div className="overflow-x-auto rounded-2xl border border-slate-200">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-3.5 px-4 font-bold">Method</th>
                    <th className="py-3.5 px-4 font-bold">Endpoint</th>
                    <th className="py-3.5 px-4 font-bold">Scope</th>
                    <th className="py-3.5 px-4 font-bold">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ENDPOINTS.map((ep) => (
                    <tr key={`${ep.method}-${ep.path}`} className="hover:bg-slate-50/60">
                      <td className="py-3.5 px-4">
                        <span className={`px-2 py-0.5 rounded font-mono text-xs font-bold ${ep.method === "POST" ? "bg-emerald-100 text-emerald-800" : "bg-blue-100 text-blue-800"}`}>
                          {ep.method}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-900">{ep.path}</td>
                      <td className="py-3.5 px-4 font-mono text-xs text-slate-600">{ep.scope}</td>
                      <td className="py-3.5 px-4 text-slate-600 text-xs sm:text-sm">{ep.desc}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <FinalCTA />
      </main>

      <Footer />
      <WhatsAppFloatingButton phoneNumber="9511450914" />
    </div>
  );
}
