"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { getClientAuth } from "@/lib/firebase/client";
import { signInWithEmailAndPassword } from "firebase/auth";
import { Input } from "@/components/ui/input";
import {
  AuthSplitShell,
  establishClientSession,
} from "@/components/auth/auth-split-shell";

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginPageInner />
    </Suspense>
  );
}

function formatAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : "Authentication failed";
  if (
    msg.includes("auth/invalid-credential") ||
    msg.includes("auth/wrong-password") ||
    msg.includes("auth/user-not-found")
  ) {
    return "Invalid email or password.";
  }
  if (msg.includes("auth/too-many-requests")) {
    return "Too many attempts. Please try again later.";
  }
  if (msg.includes("Failed to fetch") || msg.includes("network")) {
    return "Network error. Please check your internet connection.";
  }
  return msg;
}

function LoginPageInner() {
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("invite");
  const reason = searchParams.get("reason");
  const t = useTranslations("LoginPage");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const destination = inviteToken
    ? `/join/${encodeURIComponent(inviteToken)}`
    : "/dashboard";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const auth = getClientAuth();
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      await establishClientSession(userCredential.user);
      window.location.href = destination;
    } catch (err: unknown) {
      setError(formatAuthError(err));
      setLoading(false);
    }
  };

  const signupHref = inviteToken
    ? `/signup?invite=${encodeURIComponent(inviteToken)}`
    : "/signup";
  const canSubmit = email.trim().length > 0 && password.length > 0 && !loading;

  return (
    <AuthSplitShell
      topPrompt={t("noAccount")}
      topLinkLabel="Sign up"
      topLinkHref={signupHref}
      leftHeadline="Send personalized campaigns on WhatsApp"
    >
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 mb-1.5">
          WELCOME BACK
        </p>
        <h1 className="text-[24px] sm:text-[26px] font-extrabold text-[#0C1116] font-heading tracking-tight">
          {inviteToken ? t("titleAccept") : "Log in to Techmine"}
        </h1>
      </div>

      <form onSubmit={handleLogin} className="space-y-4">
        {reason === "device_limit" && !error && (
          <div className="rounded-md border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 font-semibold leading-relaxed">
            You were logged out because your account was signed in on another device (maximum 2 active devices allowed). Please log in again to continue.
          </div>
        )}
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-600 font-semibold">
            {error}
          </div>
        )}

        <div>
          <Input
            id="email"
            type="email"
            aria-label={t("emailLabel")}
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="h-12 rounded-md border-slate-400/70 bg-white text-[#0C1116] px-3.5 text-sm font-medium placeholder:text-slate-400 focus-visible:border-[#0A474C] focus-visible:ring-1 focus-visible:ring-[#0A474C]"
          />
        </div>

        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            aria-label={t("passwordLabel")}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="h-12 rounded-md border-slate-400/70 bg-white text-[#0C1116] pl-3.5 pr-11 text-sm font-medium placeholder:text-slate-400 focus-visible:border-[#0A474C] focus-visible:ring-1 focus-visible:ring-[#0A474C]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className={`w-full h-11 rounded-md text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            canSubmit
              ? "bg-[#03CF65] hover:bg-[#02B659] text-white shadow-xs"
              : "bg-slate-200 hover:bg-slate-300 text-slate-600"
          } disabled:opacity-60`}
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{loading ? t("signingIn") : "Continue"}</span>
        </button>
      </form>

      <div className="mt-5 text-center">
        <Link
          href="/forgot-password"
          className="text-xs font-semibold text-[#0A474C] hover:text-[#03CF65] transition-colors"
        >
          {t("forgotPassword")}
        </Link>
      </div>
    </AuthSplitShell>
  );
}
