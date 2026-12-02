"use client";

import Link from "next/link";
import { ArrowRight, Code2, PlugZap } from "lucide-react";
import { IntegrationsGrid } from "@/components/integrations/integrations-grid";

export default function DashboardIntegrationsPage() {
  return (
    <div className="space-y-6 font-sans">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white rounded-2xl border border-[#E2EFE7] p-6 shadow-2xs">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E3F6E9] text-[#157A39] text-[11px] font-extrabold uppercase tracking-wider mb-2">
            <PlugZap className="w-3.5 h-3.5 text-[#03CF65]" />
            <span>App Marketplace &amp; Connectors</span>
          </div>
          <h1 className="text-2xl font-extrabold font-heading text-[#0C1116]">
            Integrations Hub
          </h1>
          <p className="text-sm text-[#5A6B65] mt-1">
            Connect external stores &amp; CRMs via our live Developer REST API, or preview upcoming 1-click native connectors.
          </p>
        </div>

        <Link
          href="/developer"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#03CF65] hover:bg-[#02B659] text-white text-xs font-bold shadow-xs transition-colors shrink-0 self-start sm:self-auto"
        >
          <Code2 className="w-4 h-4" />
          <span>Open Developer API Hub</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <IntegrationsGrid mode="dashboard" />
    </div>
  );
}
