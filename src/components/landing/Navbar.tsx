"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";

const NAV_ITEMS = [
  { label: "Home", href: "/" },
  { label: "WhatsApp API", href: "/features/whatsapp-business-api" },
  { label: "AI Chatbot", href: "/features/whatsapp-ai-chatbot" },
  { label: "Pricing", href: "/pricing" },
  { label: "API Docs", href: "/docs" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

export default function Navbar() {
  const pathname = usePathname();
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 10);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 w-full z-50 transition-all duration-300 ${
        isScrolled
          ? "bg-white/95 backdrop-blur-md shadow-xs border-b border-gray-100 py-3"
          : "bg-white/85 backdrop-blur-sm py-4 sm:py-5"
      }`}
    >
      <div className="max-w-screen-2xl mx-auto px-4 sm:px-6 lg:px-10">
        <div className="flex justify-between items-center h-16 sm:h-20">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 py-1" aria-label="Techmine CRM Home">
            <Image
              src="/techmine-logo.png"
              alt="Techmine CRM — Official WhatsApp Business API Platform"
              width={320}
              height={90}
              priority
              className="h-14 sm:h-18 md:h-20 max-h-20 w-auto object-contain transition-all hover:scale-105 duration-200"
            />
          </Link>

          {/* Nav Links */}
          <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-6 xl:gap-7">
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={
                    isActive
                      ? "text-[#00A884] font-semibold text-sm relative pb-1 after:absolute after:bottom-0 after:left-0 after:w-full after:h-[2px] after:bg-[#00A884] after:rounded-full"
                      : "text-slate-600 hover:text-slate-900 font-medium text-sm transition-colors"
                  }
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right Action Buttons */}
          <div className="hidden md:flex items-center gap-3">
            <Link
              href="/login"
              className="px-5 py-2 rounded-full text-slate-700 hover:text-slate-950 font-medium text-sm border border-slate-200 hover:border-slate-300 transition-colors"
            >
              Login
            </Link>
            <Link
              href="/signup"
              className="px-5 py-2.5 rounded-full bg-[#00A884] hover:bg-[#008f70] text-white font-semibold text-sm transition-all shadow-xs flex items-center gap-1.5"
            >
              <span>Get Started Free</span>
              <span className="text-base leading-none">→</span>
            </Link>
          </div>

          {/* Mobile Menu Button */}
          <button
            type="button"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            className="lg:hidden p-2 text-slate-700"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-b border-gray-100 px-6 py-5 shadow-lg space-y-3.5">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              className="block text-slate-700 hover:text-[#00A884] font-medium text-sm"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-3 border-t border-gray-100 flex flex-col gap-2">
            <Link
              href="/login"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2.5 rounded-full text-slate-700 font-medium text-sm border border-slate-200"
            >
              Login
            </Link>
            <Link
              href="/signup"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full text-center py-2.5 rounded-full bg-[#00A884] text-white font-semibold text-sm"
            >
              Get Started Free →
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
