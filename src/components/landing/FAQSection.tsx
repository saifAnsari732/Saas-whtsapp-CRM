"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { LANDING_FAQS } from "@/lib/seo/config";

export default function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section className="py-24 bg-gray-50" id="faq">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white text-[#075E54] text-sm font-medium mb-6 border border-gray-200">
              <span>❓</span> Frequently Asked Questions
            </div>
            <h2 className="text-3xl md:text-4xl font-bold text-[#1A1A2E] mb-6 font-heading tracking-tight">
              Got Questions? We&apos;ve Got Answers
            </h2>
            <p className="text-gray-600 mb-8 text-lg">
              Everything you need to know about Techmine CRM, WhatsApp Business API, Coexistence QR, and AI Chatbots.
            </p>
            <Link
              href="/contact"
              className="inline-flex items-center justify-center px-6 py-3 border border-gray-200 bg-white text-[#1A1A2E] rounded-xl font-medium hover:border-[#25D366] hover:text-[#25D366] transition-colors shadow-sm"
            >
              Contact us
            </Link>
          </div>

          <div className="lg:col-span-7 space-y-4">
            {LANDING_FAQS.map((faq, index) => {
              const isOpen = openIndex === index;
              return (
                <div
                  key={index}
                  className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : index)}
                    className="w-full flex items-center justify-between p-6 text-left focus:outline-none"
                  >
                    <h3 className="font-semibold text-[#1A1A2E] pr-8 text-base">{faq.question}</h3>
                    <motion.div
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: 0.2 }}
                      className="shrink-0"
                    >
                      <ChevronDown className={`w-5 h-5 ${isOpen ? "text-[#25D366]" : "text-gray-400"}`} />
                    </motion.div>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: "easeInOut" }}
                      >
                        <div className="px-6 pb-6 pt-0 text-gray-600 leading-relaxed border-t border-gray-50">
                          {faq.answer}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
