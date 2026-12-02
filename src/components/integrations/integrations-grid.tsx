"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock } from "lucide-react";
import {
  INTEGRATION_CATEGORIES,
  INTEGRATIONS_CATALOG,
  type IntegrationCategory,
} from "@/lib/integrations/catalog";

interface IntegrationsGridProps {
  mode?: "public" | "dashboard";
  limit?: number;
}

export function IntegrationsGrid({
  mode = "public",
  limit,
}: IntegrationsGridProps) {
  const [selectedCategory, setSelectedCategory] = useState<
    "All" | IntegrationCategory
  >("All");

  const filtered =
    selectedCategory === "All"
      ? INTEGRATIONS_CATALOG
      : INTEGRATIONS_CATALOG.filter((i) => i.category === selectedCategory);

  const visibleItems = limit ? filtered.slice(0, limit) : filtered;

  return (
    <div>
      {/* Category Filter Pills (Only shown on full /integrations & dashboard hub) */}
      {!limit && (
        <div className="flex flex-wrap items-center justify-center gap-2 mb-10">
          {INTEGRATION_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer border ${
                  active
                    ? "bg-[#0B1F14] text-white border-[#0B1F14] shadow-xs"
                    : "bg-white text-[#444C54] border-[#E2E8F0] hover:border-[#03CF65] hover:text-[#0C1116]"
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      )}

      {/* 3-Column AiSensy-Style Clean Card Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {visibleItems.map((item) => {
          const isLive = item.status === "live";
          const targetHref =
            mode === "dashboard"
              ? `/dashboard/integrations/${item.slug}`
              : `/integrations/${item.slug}`;

          return (
            <Link
              key={item.slug}
              href={targetHref}
              className="group bg-white rounded-2xl border border-[#E2E8F0] p-6 shadow-[0_10px_30px_-14px_rgba(0,0,0,0.06)] hover:border-[#03CF65] hover:bg-[#F9FCFA] hover:shadow-[0_16px_36px_-14px_rgba(3,207,101,0.2)] hover:-translate-y-1 transition-all duration-200 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div
                    className={`w-12 h-12 rounded-xl flex items-center justify-center font-extrabold text-sm tracking-tight shrink-0 shadow-2xs ${item.iconBg} ${item.iconText}`}
                  >
                    {item.shortCode}
                  </div>

                  {isLive ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E3F6E9] text-[#157A39] text-[10px] font-bold uppercase tracking-wider">
                      <CheckCircle2 className="w-3 h-3 text-[#03CF65]" />
                      Live Now
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-bold uppercase tracking-wider">
                      <Clock className="w-3 h-3" />
                      Coming Soon
                    </span>
                  )}
                </div>

                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  {item.category}
                </div>
                <h3 className="text-[18px] font-bold text-[#0C1116] font-heading mb-2 group-hover:text-[#0A474C] transition-colors leading-snug">
                  {item.name}
                </h3>
                <p className="text-sm text-[#5A6B65] leading-relaxed mb-5">
                  {item.shortDesc}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0C1116] group-hover:text-[#157A39] transition-colors">
                  {isLive
                    ? mode === "dashboard"
                      ? "Open API Hub"
                      : "View API Docs"
                    : "Preview Integration"}
                  <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
                <span className="text-[10px] font-semibold text-slate-400">
                  {isLive ? "Ready to connect" : "In roadmap"}
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
