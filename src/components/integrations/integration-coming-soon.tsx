import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Code2,
  Sparkles,
} from "lucide-react";
import type { IntegrationItem } from "@/lib/integrations/catalog";

interface IntegrationComingSoonProps {
  integration: IntegrationItem;
  backHref: string;
  apiHref: string;
  backLabel?: string;
}

export function IntegrationComingSoon({
  integration,
  backHref,
  apiHref,
  backLabel = "Back to Integrations",
}: IntegrationComingSoonProps) {
  return (
    <div className="max-w-4xl mx-auto font-sans">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A474C] hover:text-[#03CF65] transition-colors mb-5"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>{backLabel}</span>
      </Link>

      <div className="bg-white rounded-3xl border border-[#E2EFE7] shadow-[0_24px_60px_-20px_rgba(11,31,20,0.12)] overflow-hidden">
        {/* Large Hero COMING SOON Banner */}
        <div className="relative bg-[linear-gradient(135deg,_#0B1F14_0%,_#0A474C_55%,_#047857_100%)] text-white px-6 py-12 sm:px-12 sm:py-16 text-center overflow-hidden">
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[240px] bg-[#03CF65]/20 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col items-center">
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center font-extrabold text-lg tracking-tight shadow-lg mb-5 ${integration.iconBg} ${integration.iconText}`}
            >
              {integration.shortCode}
            </div>

            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 border border-white/20 text-[#03CF65] text-xs font-extrabold uppercase tracking-widest mb-4">
              <Clock className="w-3.5 h-3.5" />
              <span>{integration.category} Connector</span>
            </div>

            <h1 className="text-4xl sm:text-6xl font-heading font-extrabold tracking-tight text-white leading-none mb-4">
              COMING SOON
            </h1>

            <p className="text-lg sm:text-2xl font-bold text-emerald-200 mb-3">
              {integration.name} × Techmine CRM
            </p>

            <p className="text-sm sm:text-base text-slate-200/90 max-w-xl leading-relaxed">
              {integration.shortDesc}
            </p>
          </div>
        </div>

        {/* Lower Details & Planned Automations */}
        <div className="p-6 sm:p-10">
          <div className="rounded-2xl bg-[#F4F9F5] border border-[#E2EFE7] p-5 mb-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#157A39] mb-1">
                <Sparkles className="w-4 h-4 text-[#03CF65]" />
                <span>Native One-Click Integration In Progress</span>
              </div>
              <p className="text-xs sm:text-sm text-[#444C54]">
                Abhi aap <strong>Developer REST API &amp; Webhooks</strong> se kisi bhi store ya CRM ko live connect kar sakte hain.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-xs font-extrabold shrink-0 self-start sm:self-center">
              <Clock className="w-3.5 h-3.5" />
              Launching Soon
            </span>
          </div>

          <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 mb-3.5">
            Planned WhatsApp Automations
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8">
            {integration.triggers.map((trigger) => (
              <div
                key={trigger}
                className="flex items-center gap-3 rounded-xl border border-[#E2EFE7] bg-white px-4 py-3.5 text-xs sm:text-sm font-semibold text-[#0C1116] shadow-2xs"
              >
                <CheckCircle2 className="w-4 h-4 text-[#03CF65] shrink-0" />
                <span>{trigger}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-6 border-t border-slate-100">
            <Link
              href={apiHref}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#03CF65] hover:bg-[#02B659] text-white font-bold text-xs sm:text-sm transition-colors shadow-xs"
            >
              <Code2 className="w-4 h-4" />
              <span>Use Developer REST API Now</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href={backHref}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white hover:bg-slate-50 text-[#0C1116] border border-slate-200 font-bold text-xs sm:text-sm transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{backLabel}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
