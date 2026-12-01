import Link from "next/link";
import Image from "next/image";

export default function Footer() {
  return (
    <footer className="bg-white border-t border-gray-100 pt-16 pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8 mb-12">
          <div className="col-span-2">
            <Link href="/" className="flex items-center gap-2 mb-4" aria-label="Techmine CRM">
              <Image
                src="/techmine-logo.png"
                alt="Techmine CRM — Official WhatsApp Business API Platform"
                width={280}
                height={75}
                className="h-16 sm:h-18 w-auto object-contain"
              />
            </Link>
            <p className="text-gray-600 text-sm mb-4 max-w-sm leading-relaxed">
              Official Meta WhatsApp Business API, Zero-Fee QR Coexistence, 24/7 AI Chatbots, Bulk Broadcasts &amp; OTP Developer REST API for growing teams.
            </p>
            <p className="text-xs text-gray-500">
              Lucknow, Uttar Pradesh, India • Support: +91 9511450914
            </p>
          </div>

          <div>
            <h4 className="font-semibold text-[#1A1A2E] mb-4">Solutions</h4>
            <ul className="space-y-3">
              <li>
                <Link href="/features/whatsapp-business-api" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  WhatsApp Business API
                </Link>
              </li>
              <li>
                <Link href="/features/whatsapp-ai-chatbot" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  AI Chatbot &amp; Follow-ups
                </Link>
              </li>
              <li>
                <Link href="/features/whatsapp-bulk-broadcast" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  Bulk Broadcasts
                </Link>
              </li>
              <li>
                <Link href="/features/whatsapp-coexistence" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  QR Coexistence
                </Link>
              </li>
              <li>
                <Link href="/features/whatsapp-otp-api" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  WhatsApp OTP API
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-[#1A1A2E] mb-4">Company</h4>
            <ul className="space-y-3">
              <li>
                <Link href="/about" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  About Techmine CRM
                </Link>
              </li>
              <li>
                <Link href="/pricing" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  Pricing &amp; Plans
                </Link>
              </li>
              <li>
                <Link href="/contact" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  Contact Sales
                </Link>
              </li>
              <li>
                <Link href="/signup" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  Start Free Trial
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-semibold text-[#1A1A2E] mb-4">Developers &amp; Legal</h4>
            <ul className="space-y-3">
              <li>
                <Link href="/docs" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  Developer API Docs
                </Link>
              </li>
              <li>
                <Link href="/#faq" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  FAQs &amp; Help
                </Link>
              </li>
              <li>
                <Link href="/privacy" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="text-gray-500 hover:text-[#25D366] transition-colors text-sm">
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-8 border-t border-gray-100 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-gray-500 text-sm">
            © {new Date().getFullYear()} Techmine CRM. All rights reserved.
          </p>
          <div className="flex items-center gap-6">
            <Link href="/privacy" className="text-gray-500 hover:text-[#25D366] text-sm">
              Privacy Policy
            </Link>
            <Link href="/terms" className="text-gray-500 hover:text-[#25D366] text-sm">
              Terms of Service
            </Link>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <span className="w-2 h-2 rounded-full bg-[#25D366]" />
              All systems operational
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
