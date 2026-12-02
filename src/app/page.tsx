import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Navbar from "@/components/landing/Navbar";
import HeroSection from "@/components/landing/HeroSection";
import StatsBar from "@/components/landing/StatsBar";
import FeaturesGrid from "@/components/landing/FeaturesGrid";
import HowItWorks from "@/components/landing/HowItWorks";
import TechServices from "@/components/landing/TechServices";
import EmbeddedSignup from "@/components/landing/EmbeddedSignup";
import IntegrationsSection from "@/components/landing/IntegrationsSection";
import PricingSection from "@/components/landing/PricingSection";
import Testimonials from "@/components/landing/Testimonials";
import FAQSection from "@/components/landing/FAQSection";
import ContactSection from "@/components/landing/ContactSection";
import FinalCTA from "@/components/landing/FinalCTA";
import Footer from "@/components/landing/Footer";
import CustomCursor from "@/components/landing/CustomCursor";
import WhatsAppFloatingButton from "@/components/landing/WhatsAppFloatingButton";
import { JsonLd } from "@/components/seo/json-ld";
import { LANDING_FAQS } from "@/lib/seo/config";
import { buildFaqSchema, buildSoftwareApplicationSchema } from "@/lib/seo/json-ld";

export const metadata: Metadata = {
  title: "Techmine CRM — Official WhatsApp Business API, AI Chatbot & Bulk Broadcast Platform",
  description:
    "Grow your business on WhatsApp with Techmine CRM. Official Meta Cloud API, zero-fee QR Coexistence, 24/7 AI Chatbots, Bulk Broadcasts, Shared Team Inbox & OTP REST API.",
  alternates: {
    canonical: "/",
  },
};

export default async function LandingPage() {
  let user: { uid: string; email?: string } | null = null;
  try {
    const cookieStore = await cookies();
    if (cookieStore.get("__session")?.value) {
      const { getCurrentUser } = await import("@/lib/firebase/session");
      user = await getCurrentUser();
    }
  } catch {
    user = null;
  }

  if (user) {
    redirect("/dashboard");
  }

  const landingSchemas = [
    buildSoftwareApplicationSchema(),
    buildFaqSchema(LANDING_FAQS),
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans selection:bg-[#25D366]/30 selection:text-slate-900 relative">
      <JsonLd data={landingSchemas} />
      <CustomCursor />
      <Navbar />
      <main className="w-full">
        <HeroSection />
        <StatsBar />
        <FeaturesGrid />
        <HowItWorks />
        <TechServices />
        <EmbeddedSignup />
        <IntegrationsSection />
        <PricingSection />
        <Testimonials />
        <FAQSection />
        <ContactSection />
        <FinalCTA />
      </main>
      <Footer />
      <WhatsAppFloatingButton phoneNumber="9511450914" />
    </div>
  );
}
