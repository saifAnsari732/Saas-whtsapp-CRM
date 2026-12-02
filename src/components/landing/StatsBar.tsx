"use client";

import { useEffect, useState, useRef } from "react";
import { motion, useInView } from "framer-motion";
import { TrendingUp, MousePointerClick, Bot, ShieldCheck } from "lucide-react";

function Counter({ end, duration = 2 }: { end: number; duration?: number }) {
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLSpanElement>(null);
  const isInView = useInView(ref, { once: true, amount: 0.5 });

  useEffect(() => {
    if (!isInView) return;
    let startTime: number | null = null;
    const animate = (ts: number) => {
      if (!startTime) startTime = ts;
      const progress = Math.min((ts - startTime) / (duration * 1000), 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      setCount(Math.floor(eased * end));
      if (progress < 1) requestAnimationFrame(animate);
      else setCount(end);
    };
    requestAnimationFrame(animate);
  }, [isInView, end, duration]);

  return <span ref={ref}>{count}</span>;
}

export default function StatsBar() {
  const stats = [
    {
      icon: TrendingUp,
      display: (
        <>
          <Counter end={98} duration={1.6} />%
        </>
      ),
      label: "WhatsApp Open Rate",
      sub: "vs ~21% for email campaigns",
    },
    {
      icon: MousePointerClick,
      display: "45–60%",
      label: "Average Click-Through Rate",
      sub: "With interactive CTA buttons",
    },
    {
      icon: Bot,
      display: "24/7",
      label: "AI Chatbot & Follow-Ups",
      sub: "Included without ₹2,500 add-on",
    },
    {
      icon: ShieldCheck,
      display: (
        <>
          <Counter end={0} duration={1} />%
        </>
      ),
      label: "Meta Conversation Markup",
      sub: "Direct official Meta pricing",
    },
  ];

  return (
    <section className="relative bg-[#0B1F14] text-white py-16 lg:py-20 overflow-hidden z-20">
      {/* Subtle emerald atmospheric glow */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(3,207,101,0.14),_transparent_65%)] pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="inline-block px-3 py-1 rounded-full bg-[#03CF65]/15 border border-[#03CF65]/30 text-[#03CF65] text-[11px] font-extrabold uppercase tracking-widest mb-3">
            The WhatsApp Advantage
          </span>
          <h2 className="text-2xl sm:text-3xl font-heading font-extrabold tracking-tight text-white">
            Your customers won&apos;t open emails.{" "}
            <span className="text-[#03CF65]">They open WhatsApp.</span>
          </h2>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
          {stats.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{ duration: 0.45, delay: index * 0.08 }}
                className="rounded-2xl bg-white/[0.04] border border-white/10 hover:border-[#03CF65]/40 p-6 flex flex-col items-start transition-colors"
              >
                <div className="w-11 h-11 rounded-xl bg-[#03CF65]/15 border border-[#03CF65]/25 flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5 text-[#03CF65]" />
                </div>
                <div className="text-3xl sm:text-4xl font-heading font-extrabold text-white tracking-tight">
                  {stat.display}
                </div>
                <p className="mt-1.5 text-sm font-bold text-emerald-100">
                  {stat.label}
                </p>
                <p className="mt-0.5 text-xs text-slate-400">
                  {stat.sub}
                </p>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
